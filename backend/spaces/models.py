from datetime import UTC
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models, router, transaction
from django.db.models import Q
from django.utils import timezone
from core.i18n import lazy_t, t
from core import banners
from core.catalog_keys import available_catalog_key
from core.comment_images import comment_image_storage, AttachmentPresentation
from workplaces.services import scoped_workplace_app_path

from .defaults import KINDS, MANAGEMENT, TEMPLATES, TASK_CATEGORY_CHOICES, classification_key, classification_label, classification_options, configuration_name_color, display_options, issue_type_icon, template_settings
from .avatars import avatar_upload_path
from .identifiers import LEGACY_SPACE_KEY_MAX_LENGTH, SLUG_MAX_LENGTH, unique_space_slug


class SpaceConfiguration(models.Model):
    workplace = models.ForeignKey('workplaces.Workplace', on_delete=models.CASCADE)
    name = models.CharField(max_length=120)
    shared = models.BooleanField(default=False)
    settings = models.JSONField(default=template_settings)

    def __str__(self):
        return self.name


class Space(banners.BannerPresentation, models.Model):
    """Independent workspace space."""
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='owned_spaces')
    responsible_user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='responsible_spaces')
    visibility = models.CharField(max_length=7, choices=[('public', lazy_t('Publiczna')), ('private', lazy_t('Prywatna'))], default='public')
    private_owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='private_spaces')
    favorited_by = models.ManyToManyField(settings.AUTH_USER_MODEL, related_name='favorite_spaces', blank=True)
    workplace = models.ForeignKey('workplaces.Workplace', on_delete=models.CASCADE)
    key = models.CharField(max_length=LEGACY_SPACE_KEY_MAX_LENGTH)
    slug = models.SlugField(max_length=SLUG_MAX_LENGTH, editable=False)
    kind = models.CharField(max_length=12, choices=KINDS, default='business')
    template = models.CharField(max_length=20, choices=[(k, v['label']) for k, v in TEMPLATES.items()], default='tasks')
    management = models.CharField(max_length=8, choices=MANAGEMENT, default='team')
    configuration = models.ForeignKey(SpaceConfiguration, on_delete=models.RESTRICT, related_name='spaces')
    next_number = models.PositiveIntegerField(default=1)
    avatar = models.CharField(max_length=32, blank=True, default='')
    avatar_photo = models.FileField(upload_to=avatar_upload_path, storage=comment_image_storage, blank=True)
    banner_preset = models.CharField(max_length=32, blank=True, default='')
    banner_image = models.FileField(upload_to=banners.banner_upload_path, storage=comment_image_storage, blank=True)
    banner_x = models.FloatField(default=50, validators=[MinValueValidator(0), MaxValueValidator(100)])
    banner_y = models.FloatField(default=50, validators=[MinValueValidator(0), MaxValueValidator(100)])
    banner_zoom = models.FloatField(default=1, validators=[MinValueValidator(1), MaxValueValidator(banners.MAX_BANNER_ZOOM)])
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['workplace', 'key'], name='space_key_unique'),
            models.UniqueConstraint(fields=['workplace', 'slug'], name='space_workspace_slug'),
        ]

    @property
    def banner_url(self):
        image_url = scoped_workplace_app_path(self.workplace, 'space', f'{self.slug}/banner/') if self.banner_image else ''
        return banners.banner_url(self, self.template, image_url)

    def save(self, *args, **kwargs):
        update_fields = kwargs.get('update_fields')
        assign_slug = not self.slug and (update_fields is None or bool(update_fields))
        write_key = update_fields is None or 'key' in update_fields
        write_name = update_fields is None or 'name' in update_fields
        if not (assign_slug or write_key or write_name):
            return super().save(*args, **kwargs)
        database = kwargs.get('using') or router.db_for_write(type(self), instance=self)
        with transaction.atomic(using=database):
            from workplaces.models import Workplace
            Workplace.objects.using(database).select_for_update().get(pk=self.workplace_id)
            spaces = type(self).objects.using(database).filter(workplace_id=self.workplace_id)
            siblings = spaces.exclude(pk=self.pk)
            previous = None
            if write_key and not self._state.adding:
                previous = spaces.filter(pk=self.pk).values_list('key', flat=True).first()
            if write_key and (not self.key or self.key != previous):
                self._resolve_key(siblings, database)
            if assign_slug:
                self.slug = unique_space_slug(siblings, self.name)
                if update_fields is not None:
                    kwargs['update_fields'] = set(update_fields) | {'slug'}
            result = super().save(*args, **kwargs)
            if previous and previous != self.key:
                SpaceKeyAlias.objects.using(database).get_or_create(
                    workplace_id=self.workplace_id, space_id=self.pk, key=previous,
                )
            return result

    def _resolve_key(self, siblings, database):
        reserved = SpaceKeyAlias.reserved(self.workplace_id, self.pk, using=database)
        occupied = {key.upper() for key in siblings.values_list('key', flat=True)}
        occupied.update(key.upper() for key in reserved)
        if self.key and self.key.upper() not in occupied:
            return
        suggestion = available_catalog_key(self.name, occupied, fallback='S')
        if self.key:
            message = t('Ten klucz jest już używany w tym Workspace.')
            if suggestion:
                message += t(' Wolna propozycja: {suggestion}.', suggestion=suggestion)
            raise ValidationError({'key': message})
        if not suggestion:
            raise ValidationError({'key': t('Brak wolnego klucza. Wpisz inny klucz lub zmień nazwę.')})
        self.key = suggestion

    def __str__(self):
        return self.name

    @property
    def statuses(self):
        return self.configuration.settings['statuses']

    def display_options(self, section):
        return display_options(self.configuration.settings, section, self.template)

    @property
    def display_statuses(self):
        return self.display_options('statuses')


class SpaceKeyAlias(models.Model):
    """Previous space keys still accepted in saved filters."""
    workplace = models.ForeignKey('workplaces.Workplace', on_delete=models.CASCADE)
    space = models.ForeignKey(Space, on_delete=models.CASCADE, related_name='key_aliases')
    key = models.CharField(max_length=LEGACY_SPACE_KEY_MAX_LENGTH)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['workplace', 'key'], name='space_key_alias_unique')]

    @classmethod
    def reserved(cls, workplace_id, space_id, *, using=None):
        return (cls.objects.using(using).filter(workplace_id=workplace_id)
                .exclude(space_id=space_id).values_list('key', flat=True))


class SpaceMembership(models.Model):
    space = models.ForeignKey(Space, on_delete=models.CASCADE, related_name='memberships')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    role = models.CharField(max_length=20, choices=[('admin', 'Administrator'), ('member', lazy_t('Członek')), ('observer', lazy_t('Obserwator'))], default='member')
    created_at = models.DateTimeField(blank=True, default=timezone.now, null=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['space', 'user'], name='space_member_unique')]


class SpaceDashboardLayout(models.Model):
    """Personal arrangement of a Space's summary widgets."""
    space = models.ForeignKey(Space, on_delete=models.CASCADE, related_name='dashboard_layouts')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='space_dashboard_layouts')
    widgets = models.JSONField(default=list, blank=True)
    revision = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['space', 'user'], name='space_dashboard_layout_user')]


class SpaceReport(models.Model):
    """Personal report definition. Results are recomputed from visible tasks."""

    class Period(models.TextChoices):
        DAY = 'day', lazy_t('Dzień')
        TWO_DAYS = '2d', lazy_t('2 dni')
        THREE_DAYS = '3d', lazy_t('3 dni')
        SEVEN_DAYS = '7d', lazy_t('7 dni')
        FOURTEEN_DAYS = '14d', lazy_t('14 dni')
        THIRTY_DAYS = '30d', lazy_t('30 dni')
        WEEK = 'week', lazy_t('Tydzień kalendarzowy')
        MONTH = 'month', lazy_t('Miesiąc kalendarzowy')
        QUARTER = 'quarter', lazy_t('Kwartał')

    space = models.ForeignKey(Space, on_delete=models.CASCADE, related_name='saved_reports')
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='space_reports')
    name = models.CharField(max_length=120)
    metrics = models.JSONField(default=list, blank=True)
    statistics = models.JSONField(default=list, blank=True)
    collection_period = models.CharField(max_length=7, choices=Period.choices, default=Period.DAY)
    period_anchor = models.DateField(default=timezone.localdate)
    retention_count = models.PositiveSmallIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [models.Index(fields=['space', 'created_by', '-updated_at', '-id'], name='space_report_by_author')]
        constraints = [models.CheckConstraint(condition=Q(retention_count__lte=1000), name='space_report_retention_limit')]


class SpaceReportSnapshot(models.Model):
    """Period aggregates and labels as measured on the last recorded day."""
    report = models.ForeignKey(SpaceReport, on_delete=models.CASCADE, related_name='snapshots')
    day = models.DateField(db_index=True)
    period_start = models.DateField(null=True)
    collection_period = models.CharField(max_length=7, choices=SpaceReport.Period.choices, default=SpaceReport.Period.DAY)
    captured_at = models.DateTimeField()
    values = models.JSONField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['report', 'day'], name='space_report_snapshot_day')]


class SpaceTask(models.Model):
    """Task content owned by a space, without a legacy project or group."""
    PRIORITY_CHOICES = [('none', lazy_t('Brak priorytetu')), ('low', lazy_t('Niski')), ('medium', lazy_t('Średni')), ('high', lazy_t('Wysoki')), ('urgent', lazy_t('Pilny'))]
    STATUS_CHOICES = [('new', lazy_t('Nowe')), ('in_progress', lazy_t('Realizowane')), ('resolved', lazy_t('Rozwiązane')), ('closed', lazy_t('Zamknięte')), ('reopened', lazy_t('Ponownie otwarte'))]
    TASK_TYPE_CHOICES = TASK_CATEGORY_CHOICES
    task_type = models.CharField(max_length=20, default='general')
    task_group = models.CharField(max_length=40, blank=True, default='')
    reminder_at = models.DateTimeField(null=True, blank=True)
    space = models.ForeignKey(Space, on_delete=models.CASCADE, related_name='tasks')
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    priority = models.CharField(max_length=10, choices=PRIORITY_CHOICES, default='medium')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='new')
    is_completed = models.BooleanField(default=False)
    completion_date = models.DateTimeField(null=True, blank=True)
    blocked_reason = models.TextField(blank=True)
    blocked_at = models.DateTimeField(null=True, blank=True)
    blocked_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='blocked_space_tasks')
    blocked_responsible = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='space_task_blockers')
    blocked_revision = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='created_space_tasks')
    assignee = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='assigned_space_tasks')
    due_at = models.DateTimeField(null=True, blank=True)
    parent = models.ForeignKey('self', on_delete=models.CASCADE, null=True, blank=True, related_name='subtasks')
    tags = models.ManyToManyField('tasks.TaskTag', related_name='space_tasks', blank=True)
    favorited_by = models.ManyToManyField(settings.AUTH_USER_MODEL, related_name='favorite_space_tasks', blank=True)
    visibility = models.CharField(max_length=7, choices=[('public', lazy_t('Przestrzeń')), ('private', lazy_t('Wybrane osoby'))], default='public')
    private_owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='private_space_tasks')

    def __str__(self):
        return self.title

    def get_task_type_display(self, *, localized=True):
        return classification_label(self.space.configuration.settings, 'categories', self.task_type,
                                    template=self.space.template if localized else None)

    def get_task_group_display(self, *, localized=True):
        return classification_label(self.space.configuration.settings, 'groups', self.task_group,
                                    template=self.space.template if localized else None)

    def save(self, *args, **kwargs):
        if self._state.adding:
            from .workflow import initial_status
            selected = initial_status(self.space, self.status, getattr(self, '_initial_status', None))
            self.status, self._initial_status = selected['category'], selected['key']
        self.is_completed = self.status == 'closed'
        self.completion_date = (self.completion_date or timezone.now()) if self.is_completed else None
        if kwargs.get('update_fields'):
            kwargs['update_fields'] = set(kwargs['update_fields']) | {'is_completed', 'completion_date'}
        with transaction.atomic():
            locked_space = Space.objects.select_for_update(of=('self',)).select_related('configuration').get(pk=self.space_id)
            if self._state.adding:
                # A task can be created from an older in-memory Space. Resolve
                # its default only after serializing with dictionary writes.
                self.space = locked_space
                categories = classification_options(locked_space.configuration.settings, 'categories')
                if self.task_type == 'general' and categories:
                    self.task_type = classification_key(categories, 'general') or categories[0]['key']
            from django.core.exceptions import ValidationError
            if self.pk:
                original = type(self).objects.filter(pk=self.pk).values('space_id', 'parent_id').first()
                if original and original['space_id'] != self.space_id:
                    raise ValidationError(t('Zadanie musi pozostać w swojej przestrzeni.'))
                if original and original['parent_id'] != self.parent_id:
                    raise ValidationError(t('Nie można zmienić zadania nadrzędnego po nadaniu klucza.'))
            if self.parent_id and not type(self).objects.filter(pk=self.parent_id, space_id=self.space_id).exists():
                raise ValidationError(t('Podzadanie musi należeć do przestrzeni rodzica.'))
            parent_id = self.parent_id
            visited = {self.pk} if self.pk else set()
            while parent_id:
                if parent_id in visited:
                    raise ValidationError(t('Zadania nie mogą tworzyć cyklu podzadań.'))
                visited.add(parent_id)
                parent_id = type(self).objects.filter(pk=parent_id).values_list('parent_id', flat=True).first()
            super().save(*args, **kwargs)

    @property
    def due_urgency(self):
        return 'overdue' if self.due_at and self.due_at < timezone.now() and not self.is_completed else 'normal'


class SpaceTaskMembership(models.Model):
    created_at = models.DateTimeField(default=timezone.now)
    task = models.ForeignKey(SpaceTask, on_delete=models.CASCADE, related_name='memberships')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    role = models.CharField(max_length=20, choices=SpaceMembership._meta.get_field('role').choices, default='member')

    class Meta:
        constraints = [models.UniqueConstraint(fields=['task', 'user'], name='space_task_member_unique')]


class SpaceTaskActivity(models.Model):
    task = models.ForeignKey(SpaceTask, on_delete=models.CASCADE, related_name='activities')
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    kind = models.CharField(max_length=12, choices=[('system', lazy_t('Historia')), ('comment', lazy_t('Komentarz'))], default='system')
    action = models.CharField(max_length=32, default='updated')
    message = models.TextField(blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at', 'pk']

    @property
    def display_message(self):
        # History stores system messages in Polish. Comments are always verbatim.
        if self.kind != 'system':
            return self.message
        if self.action.startswith('work_log_'):
            description, _, duration = self.message.partition(' (')
            if duration:
                return f'{t(description)} ({duration}'
        if self.action == 'updated' and self.message.startswith('przeniósł zadanie do sprintu „') and self.message.endswith('”'):
            name = self.message.removeprefix('przeniósł zadanie do sprintu „')[:-1]
            return t('przeniósł zadanie do sprintu „{name}”', name=name)
        return t(self.message)

    @property
    def comment_parts(self):
        # Offsets are Unicode code points, and people can be picked out of text order.
        mentions = (self.metadata or {}).get('mentions')
        ranges = []
        if isinstance(mentions, list):
            for entry in mentions:
                if not isinstance(entry, dict):
                    continue
                start, end = entry.get('start'), entry.get('end')
                if type(start) is not int or type(end) is not int or not 0 <= start < end <= len(self.message):
                    continue
                if self.message[start] == '@' and self.message[start:end] == entry.get('text'):
                    ranges.append((start, end))

        cursor = 0
        for start, end in sorted(ranges):
            if start < cursor:
                continue
            if start > cursor:
                yield {'text': self.message[cursor:start], 'mention': False}
            yield {'text': self.message[start:end], 'mention': True}
            cursor = end
        if cursor < len(self.message):
            yield {'text': self.message[cursor:], 'mention': False}

    @property
    def display_changes(self):
        # Only priority and visibility use fixed choices. Other values can be
        # names, descriptions, people or labels configured by the workspace.
        for change in (self.metadata or {}).get('changes', []):
            field = change['field']
            row = {**change, 'field': t(field)}
            if field in ('priorytet', 'widoczność'):
                for key in ('from_label', 'to_label'):
                    if change.get(key):
                        row[key] = t(change[key])
            yield row

    def get_action_display(self):
        return {'created': t('Utworzono zadanie'), 'updated': t('Zaktualizowano zadanie'), 'status_changed': t('Zmieniono status'), 'commented': t('Dodano komentarz')}.get(self.action, self.display_message)


class SpaceTaskFile(AttachmentPresentation, models.Model):
    task = models.ForeignKey(SpaceTask, on_delete=models.CASCADE, related_name='attachments')
    activity = models.ForeignKey(SpaceTaskActivity, on_delete=models.CASCADE, null=True, blank=True, related_name='images')
    file = models.FileField(upload_to='space_task_files/', storage=comment_image_storage)
    filename = models.CharField(max_length=255)
    file_size = models.PositiveIntegerField(default=0)


    def get_url(self):
        from workplaces.services import scoped_workplace_app_path
        return scoped_workplace_app_path(self.task.space.workplace, 'space', f'{self.task.space.slug}/tasks/{self.task.work_item.key}/files/{self.pk}/')


class SpaceTaskReminder(models.Model):
    task = models.ForeignKey(SpaceTask, on_delete=models.CASCADE)
    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    scheduled_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["task", "recipient", "scheduled_at"], name="space_reminder_delivery_unique")]


class SpaceTaskWorkLog(models.Model):
    task = models.ForeignKey(SpaceTask, on_delete=models.CASCADE, related_name='work_logs')
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    started_at = models.DateTimeField(lazy_t('Data i godzina rozpoczęcia'))
    ended_at = models.DateTimeField(lazy_t('Data i godzina zakończenia'))
    description = models.TextField(lazy_t('Opis'), max_length=4000)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-started_at', '-pk']
        constraints = [models.CheckConstraint(condition=Q(ended_at__gt=models.F('started_at')), name='space_worklog_positive_time')]


    @property
    def duration_minutes(self):
        return int((self.ended_at.astimezone(UTC) - self.started_at.astimezone(UTC)).total_seconds() // 60)


class Sprint(models.Model):
    space = models.ForeignKey(Space, on_delete=models.CASCADE, related_name='sprints')
    name = models.CharField(max_length=120)
    goal = models.TextField(blank=True)
    start_on = models.DateField()
    end_on = models.DateField()
    state = models.CharField(max_length=10, choices=[('planned', lazy_t('Planowany')), ('active', lazy_t('Aktywny')), ('closed', lazy_t('Zakończony'))], default='planned')
    completed_at = models.DateTimeField(null=True, blank=True)
    result = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ['start_on', 'pk']
        constraints = [
            models.UniqueConstraint(fields=['space'], condition=Q(state='active'), name='space_one_active_sprint'),
            models.CheckConstraint(condition=Q(end_on__gte=models.F('start_on')), name='space_sprint_dates'),
        ]

    def __str__(self):
        return self.name


class WorkItem(models.Model):
    """Planning and stable space key for an independent SpaceTask."""
    task = models.OneToOneField(SpaceTask, on_delete=models.CASCADE, related_name='work_item', null=True, blank=True)
    space = models.ForeignKey(Space, on_delete=models.CASCADE, null=True, blank=True, related_name='items')
    # Space prefix plus two hyphens and up to ten digits per task number.
    key = models.CharField(max_length=LEGACY_SPACE_KEY_MAX_LENGTH + 22)
    legacy_key = models.CharField(max_length=32, null=True, editable=False)
    number = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=50, default='new')
    work_type = models.CharField(max_length=40, default='task')
    rank = models.PositiveIntegerField(default=0)
    in_backlog = models.BooleanField(default=False)
    sprint = models.ForeignKey(Sprint, on_delete=models.SET_NULL, null=True, blank=True, related_name='items')
    epic = models.ForeignKey('self', on_delete=models.SET_NULL, null=True, blank=True, related_name='epic_items')
    points = models.PositiveIntegerField(null=True, blank=True)
    start_at = models.DateTimeField(null=True, blank=True)
    custom_values = models.JSONField(default=dict, blank=True)
    status_entered_at = models.DateTimeField(null=True, blank=True)
    flow_started_at = models.DateTimeField(null=True, blank=True)
    flow_finished_at = models.DateTimeField(null=True, blank=True)

    def save(self, *args, direct_status_edit=False, **kwargs):
        from django.core.exceptions import ValidationError
        from .workflow import update_flow_times, validate_placement
        with transaction.atomic():
            if self.space_id:
                self.space = Space.objects.select_for_update(of=('self',)).select_related('configuration').get(pk=self.space_id)
            if self.task_id and not SpaceTask.objects.filter(pk=self.task_id, space_id=self.space_id).exists():
                raise ValidationError(t('Planowanie musi należeć do przestrzeni zadania.'))
            original = type(self).objects.filter(pk=self.pk).values(
                'space_id', 'task_id', 'key', 'legacy_key', 'number', 'status', 'in_backlog',
                'status_entered_at', 'flow_started_at', 'flow_finished_at').first() if self.pk else None
            if original and original['task_id'] and any(
                original[name] != getattr(self, name)
                for name in ('space_id', 'task_id', 'key', 'legacy_key', 'number')
            ):
                raise ValidationError(t('Klucz i przestrzeń zadania są stałe.'))
            if self.space_id and self.task_id:
                if original:
                    # update_fields writes only the named values. A stale rank
                    # object must never invent a status transition or old times.
                    for name in ('status', 'in_backlog'):
                        if kwargs.get('update_fields') and name not in kwargs['update_fields']:
                            setattr(self, name, original[name])
                    for name in ('status_entered_at', 'flow_started_at', 'flow_finished_at'):
                        setattr(self, name, original[name])
                validate_placement(self, original, direct_status_edit=direct_status_edit)
                update_flow_times(self, original)
                if kwargs.get('update_fields'):
                    kwargs['update_fields'] = set(kwargs['update_fields']) | {'status_entered_at', 'flow_started_at', 'flow_finished_at'}
            return super().save(*args, **kwargs)

    def get_work_type_display(self, *, localized=True):
        if self.space_id:
            types = self.space.display_options('types') if localized else self.space.configuration.settings['types']
        else:
            types = template_settings()['types']
        return next((row['label'] for row in types if row['key'] == self.work_type), self.work_type)

    @property
    def type_color(self):
        types = self.space.configuration.settings.get('types', []) if self.space_id else []
        definition = next((row for row in types if row['key'] == self.work_type), {'key': self.work_type})
        return configuration_name_color('types', definition)

    @property
    def type_icon(self):
        types = self.space.configuration.settings.get('types', []) if self.space_id else []
        configured = next((row.get('icon') for row in types if row['key'] == self.work_type), None)
        return issue_type_icon(self.work_type, configured)

    class Meta:
        ordering = ['rank', 'pk']
        constraints = [models.UniqueConstraint(fields=['space', 'number'], name='space_item_number_unique')]
