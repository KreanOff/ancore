"""Readable dashboard and filter identifiers, unique within a Workspace."""
from django.core.exceptions import ValidationError
from django.urls.converters import SlugConverter
from django.utils.text import slugify

from core.i18n import t
from core.catalog_keys import available_catalog_key


RESERVED_SLUGS = {'default', 'manage', 'create', 'search', 'groups'}
SLUG_MAX_LENGTH = 170


class DashboardSlugConverter(SlugConverter):
    def to_python(self, value):
        if value in RESERVED_SLUGS or value.isdecimal():
            raise ValueError
        return value

    def to_url(self, value):
        return self.to_python(str(value))


def lock_catalog_workspace(workplace_id, *, database=None):
    from workplaces.models import Workplace
    Workplace.objects.using(database).only('pk').select_for_update().get(pk=workplace_id)


def assign_catalog_key(item, siblings, *, fallback):
    key = available_catalog_key(
        item.name, siblings.order_by().values_list('key', flat=True), fallback=fallback,
        minimum_name_length=False,
    )
    if key is None:
        raise ValidationError({'key': t('Brak dostępnego klucza. Wpisz dłuższą nazwę.')})
    item.key = key


def unique_dashboard_slug(queryset, name):
    base = slugify(name.translate(str.maketrans({'ł': 'l', 'Ł': 'L'}))) or 'pulpit'
    if base in RESERVED_SLUGS or base.isdecimal():
        base = 'pulpit-' + base
    base = base[:SLUG_MAX_LENGTH].rstrip('-')
    candidate = base
    number = 2
    while queryset.filter(slug=candidate).exists():
        suffix = f'-{number}'
        candidate = base[:SLUG_MAX_LENGTH - len(suffix)].rstrip('-') + suffix
        number += 1
    return candidate
