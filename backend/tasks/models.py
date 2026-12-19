"""Tags and tag notes belonging to current Spaces."""
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models, router, transaction

from core.i18n import lazy_t, t
from core.catalog_keys import available_catalog_key
from workplaces.models import Workplace


class TaskTag(models.Model):
    CATEGORY_CHOICES = [
        ('general', lazy_t('Ogólny')),
        ('priority', lazy_t('Priorytet')),
        ('area', lazy_t('Obszar')),
        ('client', lazy_t('Klient')),
        ('stage', lazy_t('Etap')),
        ('risk', lazy_t('Ryzyko')),
        ('work_type', lazy_t('Typ pracy')),
    ]
    PRIORITY_CHOICES = [
        ('none', lazy_t('Brak')),
        ('low', lazy_t('Niski')),
        ('medium', lazy_t('Średni')),
        ('high', lazy_t('Wysoki')),
        ('urgent', lazy_t('Krytyczny')),
    ]
    SCOPE_CHOICES = [
        ('tasks', lazy_t('Zadania')),
        ('projects', lazy_t('Projekty')),
        ('clients', lazy_t('Klienci')),
        ('documents', lazy_t('Dokumenty')),
        ('all', lazy_t('Wszystko')),
    ]
    STATUS_CHOICES = [
        ('active', lazy_t('Aktywny')),
        ('archived', lazy_t('Archiwalny')),
    ]
    ICON_CHOICES = [
        ('tag', 'Tag'),
        ('flag', lazy_t('Flaga')),
        ('alert-triangle', lazy_t('Ryzyko')),
        ('briefcase', lazy_t('Praca')),
        ('building-2', lazy_t('Firma')),
        ('clock', lazy_t('Czas')),
        ('layers', lazy_t('Etap')),
        ('shield-alert', lazy_t('Blokada')),
        ('user-round', lazy_t('Osoba')),
        ('workflow', lazy_t('Proces')),
    ]

    name = models.CharField(max_length=80)
    description = models.TextField(blank=True)
    # Keep the original column and capacity for existing T-XXXXXXXX codes.
    code = models.CharField(max_length=20, blank=True)
    category = models.CharField(max_length=20, choices=CATEGORY_CHOICES, default='general')
    color = models.CharField(max_length=7, default='#64748b', blank=True)
    icon = models.CharField(max_length=32, choices=ICON_CHOICES, default='tag', blank=True)
    priority = models.CharField(max_length=10, choices=PRIORITY_CHOICES, default='none', blank=True)
    scope = models.CharField(max_length=20, choices=SCOPE_CHOICES, default='tasks')
    owner_label = models.CharField(max_length=120, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='active')
    usage_notes = models.TextField(blank=True)
    automation_rules = models.TextField(blank=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='task_tags')
    workplace = models.ForeignKey('workplaces.Workplace', on_delete=models.CASCADE, related_name='task_tags', null=True, blank=True)
    space = models.ForeignKey('spaces.Space', on_delete=models.CASCADE, related_name='tags', null=True, blank=True)
    related_tags = models.ManyToManyField('self', blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name']
        constraints = [
            models.UniqueConstraint(fields=['user', 'workplace', 'name'], condition=models.Q(space__isnull=True), name='unique_task_tag_per_workplace'),
            models.UniqueConstraint(fields=['space', 'name'], condition=models.Q(space__isnull=False), name='unique_task_tag_per_space'),
            models.UniqueConstraint(fields=['workplace', 'code'], name='tasktag_workspace_code', nulls_distinct=False),
        ]

    def save(self, *args, **kwargs):
        update_fields = kwargs.get('update_fields')
        if update_fields is not None and 'code' not in update_fields:
            return super().save(*args, **kwargs)
        database = kwargs.get('using') or router.db_for_write(type(self), instance=self)
        with transaction.atomic(using=database):
            if self.workplace_id:
                Workplace.objects.using(database).only('pk').select_for_update().get(pk=self.workplace_id)
            if self.code:
                self.code = self.code.upper()
            else:
                siblings = type(self).objects.using(database).filter(workplace_id=self.workplace_id).exclude(pk=self.pk)
                self.code = available_catalog_key(self.name, siblings.order_by().values_list('code', flat=True), fallback='T')
                if self.code is None:
                    raise ValidationError({'code': t('Brak wolnego klucza o tej długości. Wpisz dłuższą nazwę.')})
            return super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class TaskTagNote(models.Model):
    tag = models.ForeignKey(TaskTag, on_delete=models.CASCADE, related_name='tag_notes')
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name='task_tag_notes',
        null=True,
        blank=True,
    )
    message = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    edited_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['created_at', 'id']
        indexes = [
            models.Index(fields=['tag', 'created_at', 'id'], name='tasktag_note_tag_idx'),
            models.Index(fields=['author', 'created_at'], name='tasktag_note_author_idx'),
        ]

    def __str__(self):
        return f'{self.tag} - {self.author or "System"}'
