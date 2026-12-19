import secrets
import string
import uuid

from django.conf import settings
from django.core.validators import FileExtensionValidator, MaxValueValidator, MinValueValidator
from django.db import IntegrityError, models, router, transaction
from django.db.models.signals import post_delete
from django.dispatch import receiver
from django.urls import reverse
from django.utils import timezone
from datetime import timedelta

from core.i18n import lazy_t, t
from core import banners
from core.comment_images import comment_image_storage


def generate_workplace_code():
    return 'w_' + ''.join(secrets.choice(string.ascii_lowercase + string.digits) for _ in range(26))


class Workplace(banners.BannerPresentation, models.Model):
    DEFAULT_BANNER = 'station'

    name = models.CharField(max_length=140)
    description = models.TextField(blank=True)
    code = models.CharField(max_length=28, default=generate_workplace_code, editable=False)
    slug = models.SlugField(max_length=160, blank=True, unique=True, editable=False)
    legacy_slug = models.SlugField(max_length=160, blank=True, null=True, unique=True, editable=False)
    avatar = models.CharField(max_length=32, blank=True, default='')
    disabled_modules = models.JSONField(default=list, blank=True)
    workplace_photo = models.FileField(
        blank=True,
        upload_to='workplace_photos/',
        validators=[FileExtensionValidator(['jpg', 'jpeg', 'png', 'webp'])],
    )
    banner_preset = models.CharField(max_length=32, blank=True, default='')
    banner_image = models.FileField(upload_to=banners.banner_upload_path, storage=comment_image_storage, blank=True)
    banner_x = models.FloatField(default=50, validators=[MinValueValidator(0), MaxValueValidator(100)])
    banner_y = models.FloatField(default=50, validators=[MinValueValidator(0), MaxValueValidator(100)])
    banner_zoom = models.FloatField(default=1, validators=[MinValueValidator(1), MaxValueValidator(banners.MAX_BANNER_ZOOM)])
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='owned_workplaces',
    )
    members = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        through='WorkplaceMembership',
        related_name='workplaces',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name', 'id']
        constraints = [
            models.UniqueConstraint(fields=['code'], name='unique_workplace_code'),
        ]

    def save(self, *args, **kwargs):
        if not self.code:
            self.code = generate_workplace_code()
            if kwargs.get('update_fields') is not None:
                kwargs['update_fields'] = set(kwargs['update_fields']) | {'code'}
        if not self.slug:
            self.slug = self.code
            if kwargs.get('update_fields') is not None:
                kwargs['update_fields'] = set(kwargs['update_fields']) | {'slug'}
        if not self._state.adding:
            return super().save(*args, **kwargs)

        database = kwargs.get('using') or router.db_for_write(type(self), instance=self)
        for attempt in range(5):
            # Old URLs remain reserved, including after a Workspace is renamed.
            if Workplace.objects.using(database).filter(legacy_slug=self.code).exists():
                self.code = self.slug = generate_workplace_code()
                continue
            try:
                with transaction.atomic(using=database):
                    return super().save(*args, **kwargs)
            except IntegrityError as error:
                constraint = getattr(getattr(error.__cause__, 'diag', None), 'constraint_name', None)
                identifier_collision = constraint == 'unique_workplace_code' or (constraint or '').startswith(
                    f'{self._meta.db_table}_slug_',
                )
                if not identifier_collision or attempt == 4:
                    raise
                self.code = self.slug = generate_workplace_code()
        raise IntegrityError(t('Nie udało się wygenerować unikatowego kodu Workspace.'))

    @property
    def banner_url(self):
        image_url = reverse('workplaces:banner', args=[self.pk]) if self.banner_image else ''
        return banners.banner_url(self, self.DEFAULT_BANNER, image_url)

    @property
    def initials(self):
        words = [word for word in self.name.split() if word]
        initials = ''.join(word[:1] for word in words[:2])
        return initials.upper() or 'W'

    def ensure_owner_membership(self):
        return WorkplaceMembership.objects.get_or_create(
            workplace=self,
            user=self.owner,
            defaults={'role': WorkplaceMembership.Role.OWNER},
        )

    def __str__(self):
        return self.name


def delete_workplace_photo_after_commit(storage, name, using):
    if not name:
        return

    def cleanup():
        if not Workplace.objects.using(using).filter(workplace_photo=name).exists():
            storage.delete(name)

    transaction.on_commit(cleanup, using=using, robust=True)


@receiver(post_delete, sender=Workplace)
def deleted_workplace_photo(sender, instance, using, **kwargs):
    photo = instance.workplace_photo
    delete_workplace_photo_after_commit(photo.storage, photo.name, using)


class WorkplaceMembership(models.Model):
    class Role(models.TextChoices):
        OWNER = 'owner', lazy_t('Właściciel')
        ADMIN = 'admin', 'Administrator'
        MEMBER = 'member', lazy_t('Członek')
        GUEST = 'guest', lazy_t('Gość — tylko odczyt')

    workplace = models.ForeignKey(Workplace, on_delete=models.CASCADE, related_name='memberships')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='workplace_memberships')
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.MEMBER)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['workplace__name', 'user__email']
        constraints = [
            models.UniqueConstraint(fields=['workplace', 'user'], name='unique_workplace_membership'),
        ]

    def __str__(self):
        return f'{self.user} - {self.workplace}'


def invitation_expiry():
    return timezone.now() + timedelta(days=7)


class InviteLink(models.Model):
    token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    max_uses = models.PositiveIntegerField(default=10)
    uses = models.PositiveIntegerField(default=0)
    expires_at = models.DateTimeField(default=invitation_expiry)
    revoked_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        abstract = True

    @property
    def available(self):
        return not self.revoked_at and self.expires_at > timezone.now() and self.uses < self.max_uses


class WorkplaceInviteLink(InviteLink):
    workplace = models.ForeignKey(Workplace, on_delete=models.CASCADE, related_name='invite_links')
    role = models.CharField(max_length=20, choices=[('member', lazy_t('Członek')), ('guest', lazy_t('Gość — tylko odczyt'))], default='member')


class ResourceInviteLink(InviteLink):
    class Role(models.TextChoices):
        MEMBER = 'member', lazy_t('Członek')
        OBSERVER = 'observer', lazy_t('Obserwator')

    role = models.CharField(max_length=20, choices=Role.choices, default=Role.MEMBER)
    space = models.ForeignKey('spaces.Space', on_delete=models.CASCADE, related_name='invite_links', null=True)
    library = models.ForeignKey('documents.DocumentLibrary', on_delete=models.CASCADE, related_name='invite_links', null=True)
    dashboard = models.ForeignKey('dashboard.Dashboard', on_delete=models.CASCADE, related_name='invite_links', null=True)
    saved_filter = models.ForeignKey('dashboard.SavedTaskFilter', on_delete=models.CASCADE, related_name='invite_links', null=True)

    class Meta:
        constraints = [models.CheckConstraint(
            condition=(
                models.Q(space__isnull=False, library__isnull=True, dashboard__isnull=True, saved_filter__isnull=True)
                | models.Q(space__isnull=True, library__isnull=False, dashboard__isnull=True, saved_filter__isnull=True)
                | models.Q(space__isnull=True, library__isnull=True, dashboard__isnull=False, saved_filter__isnull=True)
                | models.Q(space__isnull=True, library__isnull=True, dashboard__isnull=True, saved_filter__isnull=False)
            ),
            name='resource_invite_exactly_one_target',
        )]


class ResourceInviteLinkUse(models.Model):
    link = models.ForeignKey(ResourceInviteLink, on_delete=models.CASCADE, related_name='redemptions')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['link', 'user'], name='unique_resource_link_user')]


class WorkplaceInviteLinkUse(models.Model):
    link = models.ForeignKey(WorkplaceInviteLink, on_delete=models.CASCADE, related_name='redemptions')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['link', 'user'], name='unique_workspace_link_user')]


class SidebarFavorite(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='sidebar_favorites',
    )
    workplace = models.ForeignKey(
        Workplace,
        on_delete=models.CASCADE,
        related_name='sidebar_favorites',
    )
    item_key = models.CharField(max_length=64)
    position = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['position', 'created_at', 'id']
        constraints = [
            models.UniqueConstraint(
                fields=['user', 'workplace', 'item_key'],
                name='unique_sidebar_favorite_per_workplace',
            ),
        ]

    def __str__(self):
        return f'{self.user} - {self.workplace} - {self.item_key}'


def create_workplace_for_user(user, name, workplace_photo=None, description='', avatar='', disabled_modules=None):
    with transaction.atomic():
        workplace_data = {
            'owner': user,
            'name': name,
            'description': description,
            'avatar': avatar,
            'disabled_modules': disabled_modules or [],
        }
        if workplace_photo:
            workplace_data['workplace_photo'] = workplace_photo
        workplace = Workplace.objects.create(**workplace_data)
        workplace.ensure_owner_membership()
        SidebarFavorite.objects.create(
            user=user,
            workplace=workplace,
            item_key='dashboard',
        )
        from dashboard.models import Dashboard, DashboardGadget
        dashboard = Dashboard.objects.create(
            owner=user, workplace=workplace, created_by=user,
            is_default=True, name='Pulpit domyślny',
        )
        DashboardGadget.objects.create(dashboard=dashboard, kind=DashboardGadget.Kind.PROGRESS)
    return workplace
