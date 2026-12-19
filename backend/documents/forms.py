from pathlib import Path

from django import forms

from core.i18n import lazy_t, t
from accounts.widgets import UserSelectMultiple
from core.catalog_keys import CatalogKeyField, clean_catalog_key
from core.icon_colors import IconColorForm
from core.upload_validation import (
    ATTACHMENT_ALLOWED_EXTENSIONS, validate_attachment_upload,
)
from core.widgets import VisualSelect
from workplaces.services import workplace_people
from .models import Document, DocumentLibrary, Folder


class MultipleFileInput(forms.ClearableFileInput):
    allow_multiple_selected = True


def validate_drive_file(file):
    from .office_service import validate_ooxml
    validate_attachment_upload(file)
    validate_ooxml(file, Path(file.name).suffix.lstrip('.'))


class MultipleFileField(forms.FileField):
    widget = MultipleFileInput
    default_validators = [validate_drive_file]
    max_files = 20

    def clean(self, data, initial=None):
        files = data if isinstance(data, (list, tuple)) else [data]
        self.validate(files)
        if len(files) > self.max_files:
            raise forms.ValidationError(t('Prześlij jednocześnie maksymalnie {count} plików.', count=self.max_files))
        cleaned, errors = [], []
        for item in files:
            try:
                cleaned.append(super().clean(item, initial))
            except forms.ValidationError as exc:
                if len(files) == 1 or not getattr(item, 'name', None):
                    raise
                errors.extend(f'{item.name} — {message}' for message in exc.messages)
        if errors:
            raise forms.ValidationError(errors)
        return cleaned


class UploadForm(forms.Form):
    files = MultipleFileField(label=lazy_t('Pliki'), widget=MultipleFileInput(attrs={
        'class': 'form-input',
        'accept': ','.join(sorted(ATTACHMENT_ALLOWED_EXTENSIONS)),
    }))


class LibraryForm(IconColorForm):
    compact = True
    color_icon_template = 'documents/includes/drive_icon.html'
    key = CatalogKeyField(fallback='D')
    visibility = forms.ChoiceField(
        label=lazy_t('Widoczność'), required=False, choices=DocumentLibrary.Visibility.choices,
        help_text=lazy_t('Dysk prywatny widzisz Ty i wybrane osoby. Ustawienie obejmuje też jego foldery i pliki.'),
        widget=VisualSelect(attrs={'class': 'form-select'}, visuals={
            DocumentLibrary.Visibility.PRIVATE: {'icon': 'lock'},
            DocumentLibrary.Visibility.WORKSPACE: {'icon': 'building-2'},
        }),
    )

    class Meta:
        model = DocumentLibrary
        fields = ['name', 'key', 'color', 'description', 'visibility', 'shared_with']
        labels = {'name': lazy_t('Nazwa'), 'shared_with': lazy_t('Wybrane osoby')}
        widgets = {
            'name': forms.TextInput(attrs={'class': 'form-input tasks-inline-input'}),
            'description': forms.Textarea(attrs={'class': 'form-input', 'rows': 3}),
            'shared_with': UserSelectMultiple(attrs={
                'class': 'form-select',
                'data-ancore-custom-select-icon': 'users',
                'data-ancore-custom-select-empty-label': lazy_t('Wybierz osoby'),
            }),
        }

    def __init__(self, *args, actor, owner, workplace, separate_sharing=False, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields['key'].widget.attrs['class'] = 'form-input'
        self.owner, self.workplace = owner, workplace
        if self.instance.pk and actor.pk != (self.instance.created_by_id or owner.pk):
            self.fields.pop('visibility')
            self.fields.pop('shared_with')
            return

        self.compact = False
        if not self.instance.pk:
            self.initial['visibility'] = DocumentLibrary.Visibility.PRIVATE

        visibility_name = self.add_prefix('visibility')
        shared_with_name = self.add_prefix('shared_with')
        if separate_sharing and shared_with_name not in self.data:
            self.fields.pop('shared_with')
            return
        self.fields['shared_with'].required = False
        self.fields['shared_with'].queryset = workplace_people(workplace, actor).exclude(pk=actor.pk)
        self.fields['shared_with'].label_from_instance = lambda person: person.get_full_name() or person.email
        if (self.is_bound and shared_with_name in self.data
                and self.data.get(visibility_name) != DocumentLibrary.Visibility.PRIVATE):
            self.data = self.data.copy()
            self.data.pop(shared_with_name)

    def clean_visibility(self):
        return self.cleaned_data['visibility'] or self.instance.visibility

    def clean(self):
        data = super().clean()
        clean_catalog_key(self, queryset=DocumentLibrary.objects.filter(workplace=self.workplace),
                          instance=self.instance if self.instance.pk else None, fallback='D')
        # Older metadata submissions did not include visibility or sharing.
        if not self.data.get(self.add_prefix('visibility')):
            data.pop('shared_with', None)
        return data

    def clean_name(self):
        name = self.cleaned_data['name'].strip()
        duplicates = DocumentLibrary.objects.filter(
            owner=self.owner, workplace=self.workplace, space__isnull=True, name__iexact=name,
        )
        if self.instance.pk:
            duplicates = duplicates.exclude(pk=self.instance.pk)
        if duplicates.exists():
            raise forms.ValidationError(t('Dysk o tej nazwie już istnieje w tym Workspace.'))
        return name


class FolderForm(IconColorForm):
    color_icon_template = 'documents/includes/folder_icon.html'

    class Meta:
        model = Folder
        fields = ['name', 'color']
        widgets = {'name': forms.TextInput(attrs={'class': 'form-input tasks-inline-input'})}

    def __init__(self, *args, owner, workplace, library, parent=None, **kwargs):
        super().__init__(*args, **kwargs)
        self.owner, self.workplace, self.parent = owner, workplace, parent
        self.library = library

    def clean_name(self):
        name = self.cleaned_data['name'].strip()
        if not name or name in {'.', '..'} or '/' in name or '\\' in name:
            raise forms.ValidationError(t('Podaj nazwę folderu bez ukośników.'))
        duplicates = Folder.objects.filter(owner=self.owner, workplace=self.workplace, library=self.library, parent=self.parent, name__iexact=name)
        if self.instance.pk:
            duplicates = duplicates.exclude(pk=self.instance.pk)
        if duplicates.exists():
            raise forms.ValidationError(t('Folder o tej nazwie już istnieje w tym miejscu.'))
        return name


class DocumentForm(forms.ModelForm):
    class Meta:
        model = Document
        fields = ['title', 'description', 'folder']
        widgets = {
            'title': forms.TextInput(attrs={'class': 'form-input tasks-inline-input'}),
            'description': forms.Textarea(attrs={'class': 'form-input', 'rows': 3}),
            'folder': forms.Select(attrs={'class': 'form-select tasks-inline-select'}),
        }
        labels = {'title': lazy_t('Nazwa pliku'), 'folder': 'Folder'}

    def __init__(self, *args, owner, workplace, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields['folder'].queryset = Folder.objects.filter(owner=owner, workplace=workplace, library=self.instance.library)
        self.fields['folder'].empty_label = self.instance.library.name + ' ' + t('(folder główny)')
        folders = {folder.pk: folder for folder in self.fields['folder'].queryset}

        def folder_label(folder):
            parts = [folder.name]
            parent = folders.get(folder.parent_id)
            while parent:
                parts.append(parent.name)
                parent = folders.get(parent.parent_id)
            return ' / '.join(reversed(parts))

        self.fields['folder'].label_from_instance = folder_label
