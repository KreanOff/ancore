from pathlib import Path
import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import FileExtensionValidator
from django.db import models, router, transaction
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver
from django.utils import timezone

from core.i18n import lazy_t, t
from core.catalog_keys import MAX_KEY_LENGTH, available_catalog_key, catalog_name_length
from core.file_icons import file_icon_variant
from core.file_storage import private_storage
from core.icon_colors import DEFAULT_ICON_COLOR, icon_color_validator
from workplaces.models import Workplace


def document_storage():
    # Document files and library photos use authenticated views, outside MEDIA_ROOT.
    return private_storage()


def document_upload_path(instance, filename):
    return f'{instance.workplace_id}/{uuid.uuid4().hex}{Path(filename).suffix.lower()}'


def library_photo_upload_path(instance, filename):
    return f'library_photos/{instance.workplace_id}/{uuid.uuid4().hex}{Path(filename).suffix.lower()}'


def _file_display_name(title, suffix):
    """Keep the editable title intact and show the actual file suffix once."""
    if not suffix or suffix == '.' or title.casefold().endswith(suffix.casefold()):
        return title
    return title + suffix


class DocumentLibrary(models.Model):
    class Visibility(models.TextChoices):
        PRIVATE = 'private', lazy_t('Prywatny — wybrane osoby')
        WORKSPACE = 'workspace', lazy_t('Cały Workspace')

    name = models.CharField(lazy_t('Nazwa biblioteki'), max_length=120)
    key = models.CharField(lazy_t('Klucz'), max_length=MAX_KEY_LENGTH)
    color = models.CharField(lazy_t('Kolor ikony'), max_length=7, default=DEFAULT_ICON_COLOR, validators=[icon_color_validator])
    description = models.TextField(lazy_t('Opis'), blank=True, max_length=2000)
    photo = models.FileField(
        lazy_t('Zdjęcie biblioteki'), blank=True, storage=document_storage,
        upload_to=library_photo_upload_path,
        validators=[FileExtensionValidator(['jpg', 'jpeg', 'png', 'webp'])],
    )
    workplace = models.ForeignKey('workplaces.Workplace', on_delete=models.CASCADE, related_name='document_libraries')
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='document_libraries')
    space = models.OneToOneField('spaces.Space', on_delete=models.CASCADE, null=True, blank=True,
                                 related_name='drive', editable=False)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name='created_document_libraries')
    visibility = models.CharField(lazy_t('Widoczność'), max_length=9, choices=Visibility.choices, default=Visibility.WORKSPACE)
    shared_with = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name='shared_document_libraries',
                                         through='DocumentLibraryMembership')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name', 'pk']
        constraints = [
            models.UniqueConstraint(fields=['workplace', 'owner', 'name'], condition=models.Q(space__isnull=True),
                                    name='documents_unique_library_name'),
            models.UniqueConstraint(fields=['workplace', 'key'], name='documents_library_workspace_key'),
            models.CheckConstraint(condition=models.Q(key__regex=r'^[A-Z]{1,5}$'), name='documents_library_key_format'),
        ]

    def save(self, *args, **kwargs):
        update_fields = kwargs.get('update_fields')
        if self.key or (update_fields is not None and 'key' not in update_fields):
            return super().save(*args, **kwargs)
        database = kwargs.get('using') or router.db_for_write(type(self), instance=self)
        with transaction.atomic(using=database):
            Workplace.objects.using(database).select_for_update().get(pk=self.workplace_id)
            self.key = self.available_key(self.name, database, minimum_name_length=catalog_name_length(self.name) >= 2)
            if self.key is None:
                message = t('Brak wolnego klucza dysku dla tej nazwy. Wpisz dłuższą nazwę.')
                raise ValidationError({'__all__': message} if self.space_id else message)
            return super().save(*args, **kwargs)

    def available_key(self, name, database, *, minimum_name_length=True):
        occupied = type(self).objects.using(database).filter(workplace_id=self.workplace_id).exclude(pk=self.pk)
        return available_catalog_key(name, occupied.values_list('key', flat=True), fallback='D',
                                     minimum_name_length=minimum_name_length)

    def __str__(self):
        return self.name


class DocumentLibraryMembership(models.Model):
    class Role(models.TextChoices):
        ADMIN = 'admin', 'Administrator'
        MEMBER = 'member', lazy_t('Członek')
        OBSERVER = 'observer', lazy_t('Obserwator')

    documentlibrary = models.ForeignKey(DocumentLibrary, on_delete=models.CASCADE, related_name='memberships')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='document_library_memberships')
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.MEMBER, db_default=Role.MEMBER)
    created_at = models.DateTimeField(blank=True, default=timezone.now, null=True)

    class Meta:
        db_table = 'documents_documentlibrary_shared_with'
        unique_together = (('documentlibrary', 'user'),)
        constraints = [models.CheckConstraint(condition=models.Q(role__in=['admin', 'member', 'observer']),
                                              name='document_library_member_role_valid')]


@receiver(post_delete, sender='workplaces.WorkplaceMembership')
def removed_library_recipient(sender, instance, using, **kwargs):
    DocumentLibraryMembership.objects.using(using).filter(
        documentlibrary__workplace_id=instance.workplace_id, user_id=instance.user_id,
    ).delete()


@receiver(post_save, sender='workplaces.WorkplaceMembership')
def disabled_library_recipient(sender, instance, using, raw=False, **kwargs):
    if not raw and (not instance.is_active or instance.role not in {'owner', 'admin', 'member', 'guest'}):
        removed_library_recipient(sender, instance, using)


@receiver(post_save, sender='spaces.Space')
def sync_space_drive(sender, instance, created, raw, using, update_fields, **kwargs):
    if raw:
        return
    libraries = DocumentLibrary.objects.using(using)
    if created:
        libraries.get_or_create(space=instance, defaults={
            'workplace_id': instance.workplace_id, 'owner_id': instance.user_id, 'name': instance.name,
        })
    elif update_fields is None or 'name' in update_fields:
        with transaction.atomic(using=using):
            Workplace.objects.using(using).select_for_update().get(pk=instance.workplace_id)
            drive = libraries.filter(space=instance).exclude(name=instance.name).first()
            if drive:
                drive.name = instance.name
                if 2 <= catalog_name_length(drive.name) <= len(drive.key):
                    drive.key = drive.available_key(drive.name, using)
                    if drive.key is None:
                        raise ValidationError({'__all__': t('Brak wolnego klucza dysku dla tej nazwy. Wpisz dłuższą nazwę.')})
                drive.save(using=using, update_fields=['name', 'key'])


@receiver(post_delete, sender=DocumentLibrary)
def delete_library_photo(sender, instance, using, **kwargs):
    if instance.photo:
        storage, name = instance.photo.storage, instance.photo.name
        transaction.on_commit(lambda: storage.delete(name), using=using, robust=True)


class Folder(models.Model):
    name = models.CharField(lazy_t('Nazwa folderu'), max_length=120)
    color = models.CharField(lazy_t('Kolor ikony'), max_length=7, default='#ffd855', validators=[icon_color_validator])
    library = models.ForeignKey(DocumentLibrary, on_delete=models.RESTRICT, related_name='folders')
    parent = models.ForeignKey('self', on_delete=models.RESTRICT, null=True, blank=True, related_name='children')
    workplace = models.ForeignKey('workplaces.Workplace', on_delete=models.CASCADE, related_name='document_folders')
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='document_folders')
    favorited_by = models.ManyToManyField(settings.AUTH_USER_MODEL, related_name='favorite_drive_folders', blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name', 'pk']
        constraints = [
            models.UniqueConstraint(fields=['library', 'parent', 'name'], condition=models.Q(parent__isnull=False), name='documents_unique_child_folder'),
            models.UniqueConstraint(fields=['library', 'name'], condition=models.Q(parent__isnull=True), name='documents_unique_root_folder'),
        ]

    def __str__(self):
        return self.name


class Document(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(lazy_t('Nazwa dokumentu'), max_length=255)
    library = models.ForeignKey(DocumentLibrary, on_delete=models.RESTRICT, related_name='documents')
    description = models.TextField(lazy_t('Opis'), blank=True, max_length=5000)
    file = models.FileField(storage=document_storage, upload_to=document_upload_path, max_length=400)
    filename = models.CharField(max_length=255)
    file_size = models.PositiveBigIntegerField(default=0)
    revision = models.PositiveIntegerField(default=1)
    office_key = models.UUIDField(default=uuid.uuid4, editable=False)
    office_save_error = models.BooleanField(default=False, editable=False)
    folder = models.ForeignKey(Folder, on_delete=models.RESTRICT, null=True, blank=True, related_name='documents')
    workplace = models.ForeignKey('workplaces.Workplace', on_delete=models.CASCADE, related_name='documents')
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='documents')
    # Legacy relation retained for existing data; not used by Drive or Documents.
    tags = models.ManyToManyField('tasks.TaskTag', blank=True, related_name='documents', verbose_name=lazy_t('Tagi'))
    favorited_by = models.ManyToManyField(settings.AUTH_USER_MODEL, related_name='favorite_drive_documents', blank=True)
    deleted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at', 'title', 'pk']
        indexes = [models.Index(fields=['workplace', 'owner', 'deleted_at'], name='documents_workspace_status_idx')]

    @property
    def display_name(self):
        return _file_display_name(self.title, Path(self.filename).suffix)

    @property
    def extension(self):
        return Path(self.filename).suffix.lstrip('.').upper() or 'PLIK'

    @property
    def icon_variant(self):
        return file_icon_variant(self.extension)

    @property
    def office_type(self):
        return {'DOCX': 'word', 'XLSX': 'cell', 'PPTX': 'slide', 'PDF': 'pdf'}.get(self.extension, '')

    @property
    def icon(self):
        extension = self.extension.lower()
        if extension in {'jpg', 'jpeg', 'png', 'gif', 'webp'}:
            return 'file-image'
        if extension in {'xls', 'xlsx', 'csv'}:
            return 'file-spreadsheet'
        if extension in {'zip', 'rar', '7z', 'gz', 'tar'}:
            return 'file-archive'
        return 'file-text'

    def __str__(self):
        return self.title


@receiver(post_delete, sender=Document)
def delete_drive_document_file(sender, instance, using, **kwargs):
    if instance.file:
        storage, name = instance.file.storage, instance.file.name
        transaction.on_commit(lambda: storage.delete(name), using=using, robust=True)


class WorkspaceDocumentFolder(models.Model):
    """Folders of the Dokumenty module, independent from drives."""
    name = models.CharField(lazy_t('Nazwa folderu'), max_length=120)
    color = models.CharField(lazy_t('Kolor ikony'), max_length=7, default='#ffd855', validators=[icon_color_validator])
    parent = models.ForeignKey('self', on_delete=models.RESTRICT, null=True, blank=True, related_name='children')
    workplace = models.ForeignKey('workplaces.Workplace', on_delete=models.CASCADE, related_name='office_folders')
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='office_folders')
    is_starred = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name', 'pk']
        constraints = [
            models.UniqueConstraint(fields=['owner', 'workplace', 'parent', 'name'], condition=models.Q(parent__isnull=False), name='office_unique_child_folder'),
            models.UniqueConstraint(fields=['owner', 'workplace', 'name'], condition=models.Q(parent__isnull=True), name='office_unique_root_folder'),
        ]

    def __str__(self):
        return self.name


class WorkspaceDocument(models.Model):
    class Kind(models.TextChoices):
        TEXT = 'text', lazy_t('Dokument Ancore')
        FILE = 'file', lazy_t('Przesłany dokument')
        BOARD = 'board', lazy_t('Tablica')

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(lazy_t('Nazwa dokumentu'), max_length=255)
    kind = models.CharField(max_length=8, choices=Kind.choices, default=Kind.TEXT)
    content = models.TextField(lazy_t('Treść'), blank=True)
    is_template = models.BooleanField(lazy_t('Używaj jako szablonu'), default=False)
    is_pdf_form = models.BooleanField(default=False, editable=False)
    revision = models.PositiveIntegerField(default=1)
    office_key = models.UUIDField(default=uuid.uuid4, editable=False)
    office_save_error = models.BooleanField(default=False, editable=False)
    file = models.FileField(storage=document_storage, upload_to=document_upload_path, max_length=400, blank=True)
    filename = models.CharField(max_length=255, blank=True)
    file_size = models.PositiveBigIntegerField(default=0)
    folder = models.ForeignKey(WorkspaceDocumentFolder, on_delete=models.RESTRICT, null=True, blank=True, related_name='documents')
    workplace = models.ForeignKey('workplaces.Workplace', on_delete=models.CASCADE, related_name='office_documents')
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='office_documents')
    # Legacy relation retained for existing data; not used by Drive or Documents.
    tags = models.ManyToManyField('tasks.TaskTag', blank=True, related_name='office_documents', verbose_name=lazy_t('Tagi'))
    favorited_by = models.ManyToManyField(settings.AUTH_USER_MODEL, related_name='favorite_workspace_documents', blank=True)
    deleted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at', 'title', 'pk']
        indexes = [models.Index(fields=['workplace', 'owner', 'deleted_at'], name='office_workspace_status_idx')]

    @property
    def display_name(self):
        if self.kind == self.Kind.TEXT:
            return self.title
        suffix = '.excalidraw' if self.kind == self.Kind.BOARD else Path(self.filename).suffix
        return _file_display_name(self.title, suffix)

    @property
    def extension(self):
        if self.kind == self.Kind.TEXT:
            return 'ANCORE'
        if self.kind == self.Kind.BOARD:
            return 'BOARD'
        return Path(self.filename).suffix.lstrip('.').upper()

    @property
    def icon_variant(self):
        if self.is_pdf_form and self.extension == 'PDF':
            return 'form'
        return file_icon_variant(self.extension)

    @property
    def office_type(self):
        return {'DOCX': 'word', 'XLSX': 'cell', 'PPTX': 'slide', 'PDF': 'pdf'}.get(self.extension, '')

    @property
    def has_full_editor(self):
        return self.kind == self.Kind.BOARD or bool(self.office_type)

    @property
    def icon(self):
        if self.kind == self.Kind.BOARD:
            return 'layout-grid'
        if self.office_type == 'cell':
            return 'file-spreadsheet'
        if self.office_type == 'slide':
            return 'monitor'
        return 'file-text'

    def __str__(self):
        return self.title


@receiver(post_delete, sender=WorkspaceDocument)
def delete_workspace_document_file(sender, instance, using, **kwargs):
    if instance.file:
        storage, name = instance.file.storage, instance.file.name
        transaction.on_commit(lambda: storage.delete(name), using=using, robust=True)


class OfficeSaveReceipt(models.Model):
    """Deduplicate signed callbacks, including retries after closing an editor."""
    document = models.ForeignKey(WorkspaceDocument, on_delete=models.CASCADE, related_name='save_receipts')
    digest = models.CharField(max_length=64, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)


class DriveOfficeSaveReceipt(models.Model):
    """Deduplicate editor callbacks for files stored on drives."""
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name='save_receipts')
    digest = models.CharField(max_length=64, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)


class DocumentVersion(models.Model):
    """Immutable previous file; access always goes through its scoped parent."""
    document = models.ForeignKey(WorkspaceDocument, null=True, blank=True, on_delete=models.CASCADE, related_name='versions')
    drive_document = models.ForeignKey(Document, null=True, blank=True, on_delete=models.CASCADE, related_name='versions')
    revision = models.PositiveIntegerField()
    file = models.FileField(storage=document_storage, upload_to=document_upload_path, max_length=400)
    filename = models.CharField(max_length=255)
    file_size = models.PositiveBigIntegerField()
    is_pdf_form = models.BooleanField(default=False)
    saved_at = models.DateTimeField()
    archived_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-revision']
        constraints = [
            models.CheckConstraint(condition=(models.Q(document__isnull=False, drive_document__isnull=True)
                                              | models.Q(document__isnull=True, drive_document__isnull=False)), name='version_one_document'),
            models.UniqueConstraint(fields=['document', 'revision'], name='office_unique_version'),
            models.UniqueConstraint(fields=['drive_document', 'revision'], name='drive_unique_version'),
        ]


@receiver(post_delete, sender=DocumentVersion)
def delete_document_version_file(sender, instance, using, **kwargs):
    if instance.file:
        storage, name = instance.file.storage, instance.file.name
        transaction.on_commit(lambda: storage.delete(name), using=using, robust=True)
