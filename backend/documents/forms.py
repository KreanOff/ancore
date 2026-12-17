from pathlib import Path

from django import forms

from accounts.widgets import UserSelectMultiple
from core.catalog_keys import CatalogKeyField, clean_catalog_key
from core.upload_validation import (
    ATTACHMENT_ALLOWED_EXTENSIONS, validate_attachment_upload,
)
from core.widgets import VisualSelect
from workplaces.services import workplace_people
from .models import Document, DocumentLibrary, Folder, icon_color_validator


class MultipleFileInput(forms.ClearableFileInput):
    allow_multiple_selected = True


class MultipleFileField(forms.FileField):
    widget = MultipleFileInput

    def clean(self, data, initial=None):
        files = data if isinstance(data, (list, tuple)) else [data]
        cleaned = [super(MultipleFileField, self).clean(item, initial) for item in files]
        if len(cleaned) > 20:
            raise forms.ValidationError('Prześlij jednocześnie maksymalnie 20 plików.')
        return [validate_attachment_upload(item) for item in cleaned]


class UploadForm(forms.Form):
    files = MultipleFileField(label='Pliki', widget=MultipleFileInput(attrs={
        'class': 'form-input',
        'accept': ','.join(sorted(ATTACHMENT_ALLOWED_EXTENSIONS)),
    }))

    def clean_files(self):
        from .office_service import validate_ooxml
        files = self.cleaned_data['files']
        for file in files:
            validate_ooxml(file, Path(file.name).suffix.lstrip('.'))
        return files


class IconColorForm(forms.ModelForm):
    color = forms.CharField(label='Kolor ikony', max_length=7, required=False,
        validators=[icon_color_validator], widget=forms.TextInput(attrs={
            'type': 'color', 'class': 'documents-color-input', 'data-document-color-input': '',
        }))
    color_icon_template = 'documents/includes/folder_icon.html'

    @property
    def default_color(self):
        return self.instance._meta.get_field('color').get_default()

    @property
    def preview_color(self):
        value = self['color'].value() or self.default_color
        try:
            icon_color_validator(value)
        except forms.ValidationError:
            return self.default_color
        return value.lower()

    def clean_color(self):
        # Older forms may omit this field; keep the saved color on a name-only edit.
        return (self.cleaned_data.get('color') or self.instance.color or self.default_color).lower()


class LibraryForm(IconColorForm):
    compact = True
    color_icon_template = 'documents/includes/drive_icon.html'
    key = CatalogKeyField(fallback='D')
    visibility = forms.ChoiceField(
        label='Widoczność', required=False, choices=DocumentLibrary.Visibility.choices,
        help_text='Dysk prywatny widzisz Ty i wybrane osoby. Ustawienie obejmuje też jego foldery i pliki.',
        widget=VisualSelect(attrs={'class': 'form-select'}, visuals={
            DocumentLibrary.Visibility.PRIVATE: {'icon': 'lock'},
            DocumentLibrary.Visibility.WORKSPACE: {'icon': 'building-2'},
        }),
    )

    class Meta:
        model = DocumentLibrary
        fields = ['name', 'key', 'color', 'description', 'visibility', 'shared_with']
        labels = {'name': 'Nazwa', 'shared_with': 'Wybrane osoby'}
        widgets = {
            'name': forms.TextInput(attrs={'class': 'form-input tasks-inline-input'}),
            'description': forms.Textarea(attrs={'class': 'form-input', 'rows': 3}),
            'shared_with': UserSelectMultiple(attrs={
                'class': 'form-select',
                'data-ancore-custom-select-icon': 'users',
                'data-ancore-custom-select-empty-label': 'Wybierz osoby',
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
            raise forms.ValidationError('Dysk o tej nazwie już istnieje w tym Workspace.')
        return name


class FolderForm(IconColorForm):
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
            raise forms.ValidationError('Podaj nazwę folderu bez ukośników.')
        duplicates = Folder.objects.filter(owner=self.owner, workplace=self.workplace, library=self.library, parent=self.parent, name__iexact=name)
        if self.instance.pk:
            duplicates = duplicates.exclude(pk=self.instance.pk)
        if duplicates.exists():
            raise forms.ValidationError('Folder o tej nazwie już istnieje w tym miejscu.')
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
        labels = {'title': 'Nazwa pliku', 'folder': 'Folder'}

    def __init__(self, *args, owner, workplace, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields['folder'].queryset = Folder.objects.filter(owner=owner, workplace=workplace, library=self.instance.library)
        self.fields['folder'].empty_label = f'{self.instance.library.name} (folder główny)'
        folders = {folder.pk: folder for folder in self.fields['folder'].queryset}

        def folder_label(folder):
            parts = [folder.name]
            parent = folders.get(folder.parent_id)
            while parent:
                parts.append(parent.name)
                parent = folders.get(parent.parent_id)
            return ' / '.join(reversed(parts))

        self.fields['folder'].label_from_instance = folder_label
