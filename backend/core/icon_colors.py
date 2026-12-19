"""Shared color validation, preview and defaults for catalog icons."""

from core.i18n import lazy_t
from django import forms
from django.core.validators import RegexValidator


DEFAULT_ICON_COLOR = '#4285d4'
icon_color_validator = RegexValidator(r'^#[0-9a-fA-F]{6}\Z', lazy_t('Podaj kolor w formacie #RRGGBB.'))


class IconColorForm(forms.ModelForm):
    color = forms.CharField(label=lazy_t('Kolor ikony'), max_length=7, required=False,
        validators=[icon_color_validator], widget=forms.TextInput(attrs={
            'type': 'color', 'class': 'documents-color-input', 'data-document-color-input': '',
        }))
    color_icon_template = 'core/includes/catalog_icon.html'

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.initial.setdefault('color', self.instance.color)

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
