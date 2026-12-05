from django import forms

from core.widgets import VisualSelect
from .defaults import configuration_name_color, issue_type_icon, status_icon


class IssueTypeSelect(VisualSelect):
    """Use a type badge in the shared select and icons in the option menu."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.attrs['data-ancore-custom-select-issue-type'] = 'true'
        self.type_icons = {}
        self.type_colors = {}

    def option_visual(self, value):
        if not value:
            return {}
        icon = issue_type_icon(value, self.type_icons.get(str(value)))
        color = configuration_name_color('types', {'key': str(value), 'color': self.type_colors.get(str(value))})
        return {'icon': icon, 'template': 'spaces/type_option.html',
                'context': {'icon': icon, 'type_color': color}}


class TaskStatusSelect(VisualSelect):
    def __init__(self, *, statuses, choices):
        super().__init__(
            attrs={'data-ancore-custom-select-status': 'true'},
            choices=choices,
            visuals={status['key']: {
                'icon': status_icon(status),
                'template': 'core/includes/select_status.html',
                'context': {'category': status['category'], 'color': configuration_name_color('statuses', status)},
            } for status in statuses},
        )


class TaskVisibilitySelect(forms.Select):
    def create_option(self, name, value, label, selected, index, subindex=None, attrs=None):
        option = super().create_option(name, value, label, selected, index, subindex, attrs)
        option['attrs']['data-ancore-option-icon'] = 'lock' if value == 'private' else 'users'
        return option


class SpaceSelect(VisualSelect):
    def option_visual(self, value):
        space = getattr(value, 'instance', None)
        return {'template': 'spaces/avatar.html', 'context': {'space': space}} if space else {'icon': 'layers'}


class SpaceSelectMultiple(SpaceSelect, forms.SelectMultiple):
    """Use the same space avatars for multiple and single selection."""
