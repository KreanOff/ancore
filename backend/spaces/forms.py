import re
from copy import deepcopy

from django import forms
from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.db.models import Q
from django.templatetags.static import static
from django.utils import timezone

from core.i18n import lazy_t, t
from accounts.widgets import UserChoiceField
from core.banners import add_banner_fields
from core.catalog_keys import CatalogKeyField, available_catalog_key, clean_catalog_key, validate_catalog_key
from core.upload_validation import validate_image_crop, validate_image_upload
from core.widgets import VisualSelect
from documents.models import DocumentLibrary
from .access import editable_to
from tasks.models import TaskTag
from core.work_logs import TimeLogForm
from .models import SpaceTask, SpaceTaskWorkLog
from workplaces.policy import module_enabled
from workplaces.services import can_manage_team, workplace_people, workspace_owner
from .defaults import FLOW_STAGES, KINDS, MANAGEMENT, TEMPLATES, ISSUE_TYPE_ICON_CHOICES, STATUS_ICON_CHOICES, classification_key, classification_options, configuration_name_color, issue_type_icon, status_flow_stage, status_icon
from .avatars import AVATARS, AVATAR_CHOICES, preset_avatar, space_avatar
from .models import Space, SpaceConfiguration, SpaceKeyAlias, Sprint, WorkItem
from .services import transition_allowed, visible_items
from .schedule import ScheduleDateTimeField, validate_range
from .widgets import IssueTypeSelect, TaskStatusSelect, TaskVisibilitySelect


class StyledForm(forms.Form):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.style()

    def style(self):
        for field in self.fields.values():
            field.widget.attrs['class'] = 'form-select' if isinstance(field.widget, forms.Select) else 'form-input'
            if isinstance(field.widget, forms.CheckboxInput):
                field.widget.attrs['class'] = 'tasks-row-checkbox'


class SpaceAvatarForm(StyledForm):
    avatar = forms.ChoiceField(label=lazy_t('Awatar przestrzeni'), choices=AVATAR_CHOICES, widget=forms.RadioSelect)
    avatar_photo = forms.FileField(
        label=lazy_t('Własny obraz'), required=False,
        widget=forms.FileInput(attrs={'accept': 'image/png,image/jpeg,image/webp', 'data-space-avatar-file': ''}),
        validators=[validate_image_upload],
    )
    compact = True
    avatar_photo_crop = forms.CharField(label=lazy_t('Przycięty awatar'), required=False, widget=forms.HiddenInput)
    avatar_photo_remove = forms.CharField(label=lazy_t('Usuń obraz'), required=False, widget=forms.HiddenInput)

    def __init__(self, *args, space=None, **kwargs):
        self.space = space
        if space:
            kwargs.setdefault('initial', {}).update(avatar='upload' if space.avatar_photo else space.avatar or 'auto')
        super().__init__(*args, **kwargs)
        if space:
            self.current_avatar = space_avatar(space)
            self.automatic_avatar = preset_avatar(seed=space.pk)
            self.avatar_options = [preset_avatar(key) for key, _ in AVATARS]
        else:
            for name in ('avatar', 'avatar_photo', 'avatar_photo_crop', 'avatar_photo_remove'):
                self.fields.pop(name, None)

    def clean_avatar_photo_crop(self):
        return validate_image_crop(self.cleaned_data.get('avatar_photo_crop'))

    def clean(self):
        data = super().clean()
        if not self.space:
            return data
        crop = data.get('avatar_photo_crop')
        if crop:
            data['avatar_photo'] = ContentFile(crop['content'], name='avatar.' + crop['extension'])
        if data.get('avatar_photo'):
            data['avatar'] = 'upload'
        elif data.get('avatar_photo_remove') and data.get('avatar') == 'upload':
            data['avatar'] = 'auto'
        if data.get('avatar') == 'upload' and not data.get('avatar_photo') and not self.space.avatar_photo and not self.errors.get('avatar_photo'):
            self.add_error('avatar_photo', t('Wybierz obraz do przesłania.'))
        return data


class SpaceForm(SpaceAvatarForm):
    compact = False
    name = forms.CharField(label=lazy_t('Nazwa przestrzeni'), max_length=120)
    key = CatalogKeyField(label=lazy_t('Klucz przestrzeni'), fallback='S')
    drive_key = CatalogKeyField(label=lazy_t('Klucz dysku'), fallback='D', name_field='name')
    description = forms.CharField(label=lazy_t('Opis'), required=False, widget=forms.Textarea(attrs={'rows': 3}))
    kind = forms.ChoiceField(label=lazy_t('Rodzaj przestrzeni'), choices=KINDS)
    template = forms.ChoiceField(label=lazy_t('Szablon'), choices=[(k, v['label']) for k, v in TEMPLATES.items()])
    management = forms.ChoiceField(label=lazy_t('Sposób zarządzania'), choices=MANAGEMENT)
    configuration = forms.ModelChoiceField(label=lazy_t('Wspólna konfiguracja'), queryset=SpaceConfiguration.objects.none(), required=False, empty_label=lazy_t('Utwórz nową konfigurację'))
    visibility = forms.ChoiceField(label=lazy_t('Widoczność'), choices=[('private', lazy_t('Prywatna — wybrane osoby')), ('public', lazy_t('Publiczna — cały Workspace'))])

    def __init__(self, *args, request, space=None, **kwargs):
        self.request, self.space = request, space
        if space:
            kwargs['initial'] = {'name': space.name, 'description': space.description, 'key': space.key, 'kind': space.kind, 'template': space.template, 'management': space.management, 'configuration': space.configuration_id if space.configuration.shared else None, 'visibility': space.visibility}
        super().__init__(*args, space=space, **kwargs)
        self.drive = None
        if space and module_enabled(request.workplace, 'documents'):
            self.drive = DocumentLibrary.objects.filter(space=space, workplace=request.workplace, owner_id=space.user_id).first()
        if self.drive:
            self.initial['drive_key'] = self.drive.key
        else:
            self.fields.pop('drive_key')
        self.fields['key'].help_text += t(' Klucz jest prefiksem nowych zadań, np. ANC-1.')
        if not space:
            self.template_options = [
                {
                    'key': key, **template, 'kind_label': dict(KINDS)[template['kind']],
                    'image': static(f'img/space-templates/{key}.webp'),
                }
                for key, template in TEMPLATES.items()
            ]
            self.selected_template = next(
                (template for template in self.template_options if template['key'] == self['template'].value()),
                None,
            )
            self.fields['kind'].widget = forms.HiddenInput()
            self.fields['template'].widget = forms.HiddenInput()
        self.fields['configuration'].queryset = SpaceConfiguration.objects.filter(workplace=request.workplace, shared=True)
        if not space and not can_manage_team(request.user, request.workplace):
            self.fields['management'].choices = [MANAGEMENT[0]]
            self.fields['configuration'].queryset = SpaceConfiguration.objects.none()
        if space:
            self.inline_avatar = True
            self.fields['avatar'].required = False
            # Changing templates/configuration requires an explicit migration of active work.
            for field in ('kind', 'template', 'management', 'configuration'):
                self.fields[field].disabled = True
            if space.visibility == 'private' and space.private_owner_id != request.user.pk:
                self.fields['visibility'].disabled = True
            add_banner_fields(self, space, space.template)

    def clean_avatar(self):
        if 'avatar' not in self.data:
            return self.initial.get('avatar', 'auto')
        return self.cleaned_data.get('avatar') or 'auto'

    def clean(self):
        data = super().clean()
        clean_catalog_key(
            self, queryset=Space.objects.filter(workplace=self.request.workplace), instance=self.space, fallback='S',
            reserved=SpaceKeyAlias.reserved(self.request.workplace.pk, self.space.pk if self.space else None),
        )
        if self.space:
            if self.drive and self.add_prefix('drive_key') in self.data:
                clean_catalog_key(self, queryset=DocumentLibrary.objects.filter(workplace=self.request.workplace),
                                  instance=self.drive, field_name='drive_key')
            else:
                data.pop('drive_key', None)
            return data
        if data.get('template') in TEMPLATES and data.get('kind') != TEMPLATES[data['template']]['kind']:
            self.add_error('template', t('Wybierz szablon pasujący do rodzaju przestrzeni.'))
        if data.get('management') == 'team' and data.get('configuration'):
            self.add_error('configuration', t('Przestrzeń zespołu ma niezależną konfigurację.'))
        return data


class SpaceDeleteForm(StyledForm):
    name = forms.CharField(label=lazy_t('Nazwa przestrzeni'), max_length=120)
    compact = True
    submit_label = lazy_t('Usuń przestrzeń')

    def __init__(self, *args, space, **kwargs):
        self.space = space
        super().__init__(*args, **kwargs)
        self.fields['name'].help_text = t('Wpisz „{name}”, aby potwierdzić.', name=space.name)
        self.confirmation_message = (
            t('Usunięcie przestrzeni „{name}” trwale usunie jej zadania, podzadania, historię, załączniki, sprinty, tagi, udostępnienia i powiązane gadżety. Tej operacji nie można cofnąć.', name=space.name)
        )

    def clean_name(self):
        if self.cleaned_data['name'] != self.space.name:
            raise ValidationError(t('Wpisz dokładną nazwę przestrzeni.'))
        return self.cleaned_data['name']


class ItemForm(StyledForm):
    editable_subtask_status = True
    title = forms.CharField(label=lazy_t('Tytuł'), max_length=255)
    description = forms.CharField(label=lazy_t('Opis'), required=False, widget=forms.Textarea(attrs={'rows': 3}))
    work_type = forms.ChoiceField(label=lazy_t('Typ zgłoszenia'), widget=IssueTypeSelect)
    priority = forms.ChoiceField(label=lazy_t('Priorytet'), choices=SpaceTask.PRIORITY_CHOICES, initial='medium')
    tags = forms.ModelMultipleChoiceField(label=lazy_t('Tagi'), queryset=TaskTag.objects.none(), required=False, widget=forms.SelectMultiple(attrs={
        'data-ancore-custom-select-search': 'true', 'data-ancore-custom-select-search-placeholder': lazy_t('Szukaj tagów'),
    }))
    assignee = UserChoiceField(label=lazy_t('Wykonawca'), queryset=None, required=False, empty_label=lazy_t('Brak osoby'))
    in_backlog = forms.BooleanField(label=lazy_t('Umieść w backlogu'), required=False)
    sprint = forms.ModelChoiceField(label='Sprint', queryset=Sprint.objects.none(), required=False, empty_label=lazy_t('Brak sprintu'))
    epic = forms.ModelChoiceField(label=lazy_t('Epik'), queryset=WorkItem.objects.none(), required=False, empty_label=lazy_t('Brak epika'))
    points = forms.IntegerField(label=lazy_t('Estymacja (punkty)'), min_value=0, max_value=10000, required=False)
    start_at = ScheduleDateTimeField(label=lazy_t('Data rozpoczęcia'), required=False, widget=forms.DateTimeInput(format='%Y-%m-%dT%H:%M', attrs={'type': 'datetime-local'}))
    task_type = forms.ChoiceField(label=lazy_t('Kategoria'), required=False, initial='general')
    task_group = forms.ChoiceField(label=lazy_t('Grupa'), required=False)
    reminder_at = forms.DateTimeField(label=lazy_t('Przypomnienie'), required=False, widget=forms.DateTimeInput(format='%Y-%m-%dT%H:%M', attrs={'type': 'datetime-local', 'title': lazy_t('Powiadomienie w aplikacji dla wykonawcy, a bez wykonawcy — właściciela zadania lub przestrzeni.')}))
    due_at = ScheduleDateTimeField(label=lazy_t('Termin zakończenia'), required=False, widget=forms.DateTimeInput(format='%Y-%m-%dT%H:%M', attrs={'type': 'datetime-local'}))

    def __init__(self, *args, request, space, item=None, initial_status=None, **kwargs):
        self.request, self.space, self.item = request, space, item
        if item:
            kwargs['initial'] = {**{key: getattr(item, key) for key in ('work_type', 'sprint', 'epic', 'points', 'in_backlog', 'start_at')}, **{key: getattr(item.task, key) for key in ('title', 'description', 'priority', 'assignee', 'due_at', 'task_type', 'task_group', 'reminder_at')}}
            if item.task.parent_id:
                kwargs.setdefault('auto_id', f'subtask-{item.pk}-%s')
        super().__init__(*args, **kwargs)
        config = space.configuration.settings
        categories = space.display_options('categories')
        for name, options in (('task_type', categories), ('task_group', classification_options(config, 'groups'))):
            self.fields[name].choices = ([('', t('Brak grupy'))] if name == 'task_group' else []) + [(row['key'], row['label']) for row in options]
        self.default_task_type = classification_key(categories, 'general') or (categories[0]['key'] if categories else 'general')
        if not item:
            self.initial['task_type'] = self.default_task_type
        if item:
            for name, value in (('source_status', item.status), ('source_in_backlog', str(item.in_backlog).lower())):
                self.fields[name] = forms.CharField(required=False, widget=forms.HiddenInput)
                self.initial[name] = value
        if not item and initial_status is not None:
            choices = [(status['key'], status['label']) for status in space.display_statuses]
            self.fields['status'] = forms.ChoiceField(label='Status', choices=choices,
                                                     widget=TaskStatusSelect(statuses=space.statuses, choices=choices))
            default_status = next((status['key'] for status in space.statuses if status_flow_stage(status) == 'queue'), space.statuses[0]['key'])
            self.initial['status'] = initial_status if initial_status in dict(choices) else default_status
            self.order_fields(['title', 'description', 'status'])
        if item and item.task.parent_id and self.editable_subtask_status:
            self.fields['status'] = forms.ChoiceField(label='Status', required=False, choices=[
                (status['key'], status['label']) for status in space.display_statuses
                if transition_allowed(item, status['key'])
            ])
            self.initial['status'] = item.status
            self.order_fields(['title', 'description', 'status'])
        from tasks.tagging import tags_in_scope
        self.fields['tags'].queryset = tags_in_scope(workspace_owner(request), request.workplace, space)
        if item:
            self.initial['tags'] = item.task.tags.all()
        self.fields['work_type'].choices = [(row['key'], row['label']) for row in space.display_options('types')]
        self.fields['work_type'].widget.type_icons = {t['key']: t.get('icon') for t in config['types']}
        self.fields['work_type'].widget.type_colors = {t['key']: configuration_name_color('types', t) for t in config['types']}
        self.fields['assignee'].queryset = workplace_people(request.workplace)
        self.fields['sprint'].queryset = Sprint.objects.filter(space=space).filter(~Q(state='closed') | Q(pk=getattr(item, 'sprint_id', None)))
        self.epic_type = classification_key(config['types'], 'epic')
        if self.epic_type:
            self.fields['epic'].queryset = visible_items(request).filter(space=space, work_type=self.epic_type).exclude(pk=getattr(item, 'pk', None))
            self.fields['epic'].label_from_instance = lambda epic: f'{epic.key} · {epic.task.title}'
        else:
            del self.fields['epic']
        if space.template != 'scrum':
            del self.fields['sprint']
            del self.fields['points']
        if space.template not in {'scrum', 'kanban'}:
            del self.fields['in_backlog']
        for field in space.display_options('fields'):
            field_class = {'text': forms.CharField, 'number': forms.DecimalField, 'date': forms.DateField}[field['type']]
            options = {'label': field['label'], 'required': field.get('required', False)}
            if field['type'] == 'date':
                options['widget'] = forms.DateInput(format='%Y-%m-%d', attrs={'type': 'date'})
            self.fields['custom_' + field['key']] = field_class(**options)
            if item:
                self.initial['custom_' + field['key']] = item.custom_values.get(field['key'])
        self.style()

    @property
    def field_sections(self):
        """Group visible task controls for both renderers without changing validation order."""
        remaining = {field.name: field for field in self.visible_fields()
                     if field.name not in ('title', 'visibility', 'description')}
        details = ('status', 'work_type', 'priority', 'assignee', 'task_type', 'task_group',
                   'tags', 'epic', 'sprint', 'points', 'in_backlog')
        dates = ('start_at', 'due_at', 'reminder_at')
        sections = [[remaining.pop(name) for name in group if name in remaining]
                    for group in (details, dates)]
        sections.append(list(remaining.values()))
        return [section for section in sections if section]

    def clean_status(self):
        # Older edit forms did not submit status; keep their current value.
        return self.cleaned_data.get('status') or self.item.status

    def clean_task_type(self):
        return self.cleaned_data.get('task_type') or (self.item.task.task_type if self.item else self.default_task_type)

    def clean_task_group(self):
        if self.item and self.add_prefix('task_group') not in self.data:
            return self.item.task.task_group
        return self.cleaned_data.get('task_group') or ''

    def clean(self):
        data = super().clean()
        if data.get('sprint'):
            data['in_backlog'] = False
        if data.get('work_type') == self.epic_type and data.get('epic'):
            self.add_error('epic', t('Epik nie może należeć do innego epika.'))
        if self.item and self.item.epic_items.exists() and data.get('work_type') != self.epic_type:
            self.add_error('work_type', t('Najpierw odłącz zadania należące do tego epika.'))
        try:
            validate_range(data.get('start_at'), data.get('due_at'))
        except ValidationError as error:
            self.add_error('due_at', error)
        return data


class TaskEditForm(ItemForm):
    """Editable properties, allowed stages and unchanged planning values."""
    editable_subtask_status = False
    status = forms.ChoiceField(label=lazy_t('Etap zadania'))
    visibility = forms.ChoiceField(label=lazy_t('Widoczność'), required=False, choices=[('private', lazy_t('Prywatne — wybrane osoby')), ('public', lazy_t('Publiczne — dostęp odziedziczony'))], widget=TaskVisibilitySelect)

    def __init__(self, *args, changed_fields=None, **kwargs):
        super().__init__(*args, **kwargs)
        from .services import manage_space
        task = self.item.task
        self.initial['visibility'] = task.visibility
        owner = task.private_owner_id == self.request.user.pk if task.visibility == 'private' else manage_space(self.request, self.space)
        self.fields['visibility'].disabled = not owner
        # Unedited values come from the locked task.
        # They may no longer be selectable (e.g. a former assignee or private epic).
        self.unchanged_relations = {
            name: self.initial.get(name) for name, field in self.fields.items()
            if changed_fields is not None and name not in changed_fields
            and isinstance(field, forms.ModelChoiceField)
        }
        statuses = [status for status in self.space.display_statuses if transition_allowed(self.item, status['key'])]
        choices = [(status['key'], status['label']) for status in statuses]
        self.fields['status'].choices = choices
        self.fields['status'].widget = TaskStatusSelect(statuses=statuses, choices=choices)
        self.initial['status'] = self.item.status
        self.order_fields(['title', 'visibility', 'description', 'status'])
        self.complete_fields = self.fields
        self.style()

    def full_clean(self):
        self.fields = {name: field for name, field in self.complete_fields.items()
                       if name not in self.unchanged_relations}
        try:
            super().full_clean()
        finally:
            self.fields = self.complete_fields

    def clean(self):
        # Restore the schema before cross-field validation can add field errors.
        self.fields = self.complete_fields
        self.cleaned_data.update(self.unchanged_relations)
        return super().clean()

    def clean_visibility(self):
        return self.cleaned_data.get('visibility') or self.item.task.visibility


class SubtaskForm(ItemForm):
    """Shared subtask properties, independent of the space's planning template."""
    field_order = ('title', 'description', 'status', 'priority', 'assignee', 'work_type', 'start_at', 'due_at', 'points')
    visibility = forms.ChoiceField(label=lazy_t('Widoczność'), required=False, choices=[('public', lazy_t('Publiczne — dostęp odziedziczony')), ('private', lazy_t('Prywatne — wybrane osoby'))], initial='private', widget=forms.HiddenInput)
    status = forms.ChoiceField(label='Status')

    def __init__(self, *args, request, space, item=None, **kwargs):
        super().__init__(*args, request=request, space=space, item=item, **kwargs)
        # ItemForm only exposes points for Scrum; subtasks use the same field
        # and validation in every template.
        if 'points' not in self.fields:
            self.fields['points'] = deepcopy(ItemForm.base_fields['points'])
        names = (*self.field_order, 'visibility') if item is None else (*self.field_order, 'source_status', 'source_in_backlog')
        self.fields = {name: self.fields[name] for name in names}
        if item is None:
            self.fields['status'].choices = [(status['key'], status['label']) for status in space.display_statuses]
            self.fields['status'].initial = next((status['key'] for status in space.statuses if status_flow_stage(status) == 'queue'), space.statuses[0]['key'])
            self.fields['work_type'].initial = space.configuration.settings['types'][0]['key']
            if self.is_bound:
                # Older modal callers only sent the original subtask fields.
                # Missing new choices retain defaults; explicit empty/invalid
                # choices still go through the normal field validation.
                self.data = self.data.copy()
                for name in ('priority', 'work_type'):
                    self.data.setdefault(self.add_prefix(name), self.fields[name].initial)
        self.fields['status'].widget = TaskStatusSelect(statuses=space.statuses, choices=self.fields['status'].choices)
        self.fields['priority'].widget = VisualSelect(choices=self.fields['priority'].choices, visuals={
            key: {'template': 'core/includes/select_priority.html', 'context': {'priority': key}}
            for key, _ in SpaceTask.PRIORITY_CHOICES
        })
        self.fields['assignee'].widget.attrs['data-ancore-custom-select-icon'] = 'user-round'
        self.style()

    def clean_visibility(self):
        return self.cleaned_data.get('visibility') or 'private'

    def clean(self):
        data = super().clean()
        # The existing epic relation is not edited by this form. Keep it while
        # enforcing the same no-nested-epic rule as the full task form.
        if self.item and self.item.epic_id and data.get('work_type') == self.epic_type:
            self.add_error('work_type', t('Epik nie może należeć do innego epika.'))
        return data


class WorkLogForm(TimeLogForm):
    class Meta(TimeLogForm.Meta):
        model = SpaceTaskWorkLog


class SprintForm(StyledForm):
    name = forms.CharField(label=lazy_t('Nazwa sprintu'), max_length=120)
    goal = forms.CharField(label=lazy_t('Cel sprintu'), required=False, widget=forms.Textarea(attrs={'rows': 3}))
    start_on = forms.DateField(label=lazy_t('Początek'), widget=forms.DateInput(format='%Y-%m-%d', attrs={'type': 'date'}))
    end_on = forms.DateField(label=lazy_t('Koniec'), widget=forms.DateInput(format='%Y-%m-%d', attrs={'type': 'date'}))

    def clean(self):
        data = super().clean()
        if data.get('start_on') and data.get('end_on') and data['end_on'] < data['start_on']:
            self.add_error('end_on', t('Koniec nie może być wcześniejszy niż początek.'))
        return data


class SprintCloseForm(StyledForm):
    destination = forms.ModelChoiceField(label=lazy_t('Przenieś niezakończone zadania do'), queryset=Sprint.objects.none(), required=False, empty_label='Backlog')
    compact = True
    submit_label = lazy_t('Zakończ sprint')

    def __init__(self, *args, space, sprint, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields['destination'].queryset = space.sprints.filter(state='planned').exclude(pk=sprint.pk)
        self.fields['destination'].help_text = t('Zakończone zadania pozostaną w tym sprincie. Statusy zadań nie zmienią się.')


class MemberForm(StyledForm):
    person = forms.ModelChoiceField(label=lazy_t('Osoba'), queryset=None)
    role = forms.ChoiceField(label=lazy_t('Rola'), choices=[('member', lazy_t('Członek')), ('admin', 'Administrator'), ('observer', lazy_t('Obserwator'))])

    def __init__(self, *args, request, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields['person'].queryset = workplace_people(request.workplace)
        self.fields['person'].label_from_instance = lambda user: user.get_full_name() or user.email


class ConfigurationColorField(forms.CharField):
    def __init__(self):
        super().__init__(label=lazy_t('Kolor nazwy'), required=False, max_length=7,
                         help_text=lazy_t('Wybierz kolor lub wpisz #RRGGBB. Puste pole przywraca kolor domyślny.'),
                         widget=forms.TextInput(attrs={'pattern': '#?[0-9a-fA-F]{6}'}))

    def clean(self, value):
        value = super().clean(value)
        if not value:
            return ''
        if not re.fullmatch(r'#?[0-9a-fA-F]{6}', value):
            raise forms.ValidationError(t('Podaj kolor w formacie #RRGGBB.'))
        return '#' + value.lstrip('#').lower()


class ConfigurationFormSet(forms.BaseFormSet):
    """Reserve manual keys first, then allocate blanks within this section."""

    def get_form_kwargs(self, index):
        return {**super().get_form_kwargs(index), 'saved_rows': self.initial or []}

    def clean(self):
        super().clean()
        if any(self.errors):
            return
        rows = [form for form in self.forms if form.cleaned_data and not self._should_delete_form(form)]
        occupied = set()
        for form in rows:
            data = form.cleaned_data
            key = data['key'].upper()
            if not key:
                continue
            if key in occupied:
                form.add_error('key', t('Ten klucz jest już używany w tej sekcji.'))
            occupied.add(key)
        if any(self.errors):
            return
        for form in rows:
            data = form.cleaned_data
            if not data['key']:
                key = available_catalog_key(data['label'], occupied, fallback=form.fields['key'].fallback)
                if not key:
                    form.add_error('key', t('Brak wolnego klucza o tej długości. Wpisz dłuższą nazwę.'))
                    return
                data['key'] = key
                occupied.add(key)
        role = {'types': 'epic', 'categories': 'general'}.get(self.prefix)
        if role:
            # Roles are server-owned. Follow an existing key across reordering
            # and keep the role on its row when the key itself is edited.
            previous = classification_key(self.initial or [], role)
            if previous:
                target = next((form for form in rows if form.cleaned_data['key'] == previous), None)
                if target is None:
                    target = next((form for form in rows if form.initial.get('key') == previous), None)
                if target and target.cleaned_data['key'] != role:
                    target.cleaned_data['role'] = role
        if self.prefix == 'statuses':
            # Native forms can submit a renamed stage with its original incoming
            # transitions. React can also reference a new stage in the same draft.
            keys = {form.cleaned_data['key'] for form in rows}
            renamed = {}
            for form in rows:
                for source in (form.initial.get('key'), form.data.get(form.add_prefix('key'))):
                    if source and source not in keys:
                        renamed[source] = form.cleaned_data['key']
            for form in rows:
                data = form.cleaned_data
                data['transitions'] = [renamed.get(target, target) for target in data['transitions']]


class ConfigurationRowForm(StyledForm):
    def __init__(self, *args, saved_rows=(), **kwargs):
        super().__init__(*args, **kwargs)
        if self.is_bound:
            # Reordering a row must not uppercase its old key or change its role.
            key = self.data.get(self.add_prefix('key'), '').strip()
            if key:
                self.initial = next((row for row in saved_rows if row['key'] == key), self.initial)
                self.empty_permitted = False
        field = self.fields['key']
        field.preserved = self.initial.get('key')
        field.widget.attrs['data-catalog-key-name'] = 'label'

    def clean(self):
        data = super().clean()
        validate_catalog_key(self, name_field='label', previous_key=self.initial.get('key'),
                             previous_name=self.initial.get('label'))
        return data


class StatusForm(ConfigurationRowForm):
    key = CatalogKeyField(fallback='E')
    label = forms.CharField(label=lazy_t('Nazwa etapu'), max_length=80)
    color = ConfigurationColorField()
    category = forms.ChoiceField(label=lazy_t('Stan zadania'), choices=SpaceTask.STATUS_CHOICES, initial='in_progress')
    flow_stage = forms.ChoiceField(label=lazy_t('Etap przepływu'), choices=FLOW_STAGES, initial='active',
                                  help_text=lazy_t('Kolejka jest przed rozpoczęciem pracy; praca w toku trwa do zakończenia.'))
    wip_limit = forms.IntegerField(label=lazy_t('Limit pracy w toku (WIP)'), required=False, min_value=1,
                                  help_text=lazy_t('Maksymalna liczba zadań w tej kolumnie całej Przestrzeni. Puste pole oznacza brak limitu.'))
    policy = forms.CharField(label=lazy_t('Zasady wejścia i wyjścia'), required=False, max_length=1000,
                             widget=forms.Textarea(attrs={'rows': 3}))
    icon = forms.ChoiceField(label=lazy_t('Ikona'), required=False,
                             choices=[('', lazy_t('Domyślna dla etapu')), *STATUS_ICON_CHOICES],
                             widget=VisualSelect)
    transitions = forms.MultipleChoiceField(label=lazy_t('Dozwolone przejścia'), required=False)
    position_x = forms.IntegerField(label=lazy_t('Położenie poziome etapu'), required=False, min_value=-1000000, max_value=1000000,
                                    widget=forms.HiddenInput)
    position_y = forms.IntegerField(label=lazy_t('Położenie pionowe etapu'), required=False, min_value=-1000000, max_value=1000000,
                                    widget=forms.HiddenInput)

    def __init__(self, *args, statuses, **kwargs):
        if 'saved_rows' not in kwargs:
            kwargs['saved_rows'] = [status for status in statuses if 'category' in status]
        super().__init__(*args, **kwargs)
        self.initial = dict(self.initial)
        self.fields['key'].help_text += t(' Klucza etapu używanego przez zadania nie można zmienić.')
        self.fields['transitions'].choices = [(s['key'], s['label']) for s in statuses]
        if self.initial:
            self.initial.setdefault('flow_stage', status_flow_stage(self.initial))
            position = self.initial.get('position') or {}
            self.initial.update(position_x=position.get('x'), position_y=position.get('y'))
        saved = self.initial
        if self.is_bound:
            # Full formset submissions from older clients must retain metadata.
            self.data = self.data.copy()
            key = self.data.get(self.add_prefix('key'))
            saved = next((status for status in statuses if status['key'] == key and 'category' in status), self.initial)
            for name in ('category', 'flow_stage', 'wip_limit', 'policy', 'icon', 'color'):
                if self.add_prefix(name) not in self.data:
                    fallback = ('in_progress' if name == 'category' else
                                status_flow_stage({'category': self.data.get(self.add_prefix('category')), **saved})
                                if name == 'flow_stage' else '')
                    self.data[self.add_prefix(name)] = saved.get(name, fallback) or ''
            for axis in ('x', 'y'):
                name = self.add_prefix('position_' + axis)
                if name not in self.data:
                    self.data[name] = (saved.get('position') or {}).get(axis, '')
        # A previously saved type icon may stay on its own stage. It is not
        # offered to other stages or accepted as a new status icon.
        saved_icon = saved.get('icon')
        legacy_label = dict(ISSUE_TYPE_ICON_CHOICES).get(saved_icon) if isinstance(saved_icon, str) else None
        if legacy_label:
            self.fields['icon'].choices = [*self.fields['icon'].choices,
                                           (saved_icon, t('Dotychczasowa ikona: {legacy_label}', legacy_label=legacy_label))]
        category = self['category'].value()
        self.fields['color'].widget.attrs['placeholder'] = configuration_name_color('statuses', {'category': category})
        self.fields['icon'].widget.visuals = {
            '': {'icon': status_icon({'category': category})},
            **{icon: {'icon': icon} for icon, _ in self.fields['icon'].choices if icon},
        }
        if legacy_label:
            self.fields['icon'].widget.visuals[saved_icon]['preserve_only'] = True
        if self['flow_stage'].value() != 'active':
            self.fields['wip_limit'].widget.attrs['readonly'] = True
            self.fields['wip_limit'].help_text = t('Limit WIP jest dostępny wyłącznie dla etapów pracy w toku.')

    def clean(self):
        data = super().clean()
        category, stage = data.get('category'), data.get('flow_stage')
        if category and stage and (category == 'closed') != (stage == 'done'):
            self.add_error('flow_stage', t('Etap „Zakończone” wymaga stanu „Zamknięte”, a pozostałe stany wymagają kolejki lub pracy w toku.'))
        if data.get('wip_limit') is not None and stage != 'active':
            self.add_error('wip_limit', t('Limit WIP można ustawić wyłącznie dla pracy w toku.'))
        x, y = data.pop('position_x', None), data.pop('position_y', None)
        if (x is None) != (y is None):
            self.add_error(None, t('Położenie etapu wymaga obu współrzędnych tablicy.'))
        elif x is not None:
            data['position'] = {'x': x, 'y': y}
        if not data.get('icon'):
            data.pop('icon', None)
        if not data.get('color'):
            data.pop('color', None)
        return data


class ConfigurationLabelForm(ConfigurationRowForm):
    key = CatalogKeyField(label=lazy_t('Klucz typu'), fallback='T')
    label = forms.CharField(label=lazy_t('Nazwa typu'), max_length=80)


class TypeForm(ConfigurationLabelForm):
    color = ConfigurationColorField()
    icon = forms.ChoiceField(label=lazy_t('Ikona'), required=False,
                             choices=[('', lazy_t('Domyślna dla typu')), *ISSUE_TYPE_ICON_CHOICES],
                             widget=VisualSelect)
    description = forms.CharField(label=lazy_t('Opis'), required=False, max_length=500,
                                  widget=forms.Textarea(attrs={'rows': 3}),
                                  help_text=lazy_t('Wyjaśnij, kiedy używać tego typu zgłoszenia.'))

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if self.is_bound:
            # Older clients still submit only key/label. Explicit empty values
            # clear metadata; an omitted field keeps its previously saved value.
            self.data = self.data.copy()
            for name in ('icon', 'description', 'color'):
                if self.add_prefix(name) not in self.data and name in self.initial:
                    self.data[self.add_prefix(name)] = self.initial[name]
        key = self.data.get(self.add_prefix('key'), '') if self.is_bound else self.initial.get('key', '')
        self.fields['color'].widget.attrs['placeholder'] = configuration_name_color('types', {'key': key})
        self.fields['icon'].widget.visuals = {
            '': {'icon': issue_type_icon(key)},
            **{icon: {'icon': icon} for icon, _ in ISSUE_TYPE_ICON_CHOICES},
        }

    def clean(self):
        data = super().clean()
        # Keep old JSON rows unchanged when their optional metadata is empty.
        for name in ('icon', 'description', 'color'):
            if not data.get(name):
                data.pop(name, None)
        return data


class ClassificationForm(ConfigurationLabelForm):
    subject = 'grupy'
    description = forms.CharField(label=lazy_t('Opis'), required=False, max_length=500,
                                  widget=forms.Textarea(attrs={'rows': 3}))

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields['key'].label = t('Klucz kategorii') if self.subject == 'kategorii' else t('Klucz grupy')
        self.fields['label'].label = t('Nazwa kategorii') if self.subject == 'kategorii' else t('Nazwa grupy')
        self.fields['description'].help_text = (t('Wyjaśnij, kiedy używać tej kategorii.')
                                               if self.subject == 'kategorii' else t('Wyjaśnij, kiedy używać tej grupy.'))
        if self.is_bound and self.add_prefix('description') not in self.data and 'description' in self.initial:
            self.data = self.data.copy()
            self.data[self.add_prefix('description')] = self.initial['description']

    def clean(self):
        data = super().clean()
        if not data.get('description'):
            data.pop('description', None)
        # Appearance is no longer edited or displayed for classifications.
        # Keep earlier metadata in storage without accepting new appearance input.
        for name in ('icon', 'color'):
            if name in self.initial:
                data[name] = self.initial[name]
        return data


class CategoryForm(ClassificationForm):
    subject = 'kategorii'
    key = CatalogKeyField(label=lazy_t('Klucz kategorii'), fallback='K')


class GroupForm(ClassificationForm):
    key = CatalogKeyField(label=lazy_t('Klucz grupy'), fallback='G')


class CustomFieldForm(ConfigurationLabelForm):
    key = CatalogKeyField(label=lazy_t('Klucz pola'), fallback='P')
    type = forms.ChoiceField(label=lazy_t('Rodzaj pola'), choices=[('text', lazy_t('Tekst')), ('number', lazy_t('Liczba')), ('date', lazy_t('Data'))], initial='text')
    required = forms.BooleanField(label=lazy_t('Wymagane'), required=False)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields['key'].label = t('Klucz pola')
        self.fields['label'].label = t('Nazwa pola')
