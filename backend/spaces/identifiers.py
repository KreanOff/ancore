"""Readable space identifiers, allocated once within a Workspace."""
import re
import unicodedata

from django.utils.text import slugify


SLUG_MAX_LENGTH = 170
SPACE_KEY_MAX_LENGTH = 12
POLISH_L_TRANSLATION = str.maketrans({'ł': 'l', 'Ł': 'L'})


def space_key_from_name(name):
    normalized = unicodedata.normalize('NFKD', name.translate(POLISH_L_TRANSLATION))
    unaccented = ''.join(char for char in normalized if not unicodedata.category(char).startswith('M'))
    key = re.sub(r'[^A-Z0-9]', '', unaccented.upper()).lstrip('0123456789')[:SPACE_KEY_MAX_LENGTH]
    if len(key) == 1:
        return key + '1'
    return key or 'SP'


def unique_space_slug(queryset, name):
    base = slugify(name.translate(POLISH_L_TRANSLATION)) or 'przestrzen'
    if base.isdecimal():
        base = 'przestrzen-' + base
    base = base[:SLUG_MAX_LENGTH].rstrip('-')
    candidate = base
    number = 2
    while queryset.filter(slug=candidate).exists():
        suffix = f'-{number}'
        candidate = base[:SLUG_MAX_LENGTH - len(suffix)].rstrip('-') + suffix
        number += 1
    return candidate
