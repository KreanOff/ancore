"""Short human-readable keys for Workspace catalogs."""

import re
import unicodedata
from itertools import product
from string import ascii_uppercase

from core.i18n import t, lazy_t
from django import forms


MAX_KEY_LENGTH = 5
KEY_PATTERN = re.compile(r'[A-Z]{1,5}')
POLISH_L = str.maketrans({'ł': 'l', 'Ł': 'L'})
DIGIT_INITIALS = str.maketrans('0123456789', 'ZJDTCPSCOD')
KEY_HELP = (
    lazy_t('Podpowiadany z nazwy. Użyj od 1 do 5 wielkich liter A–Z. '
    'Klucz musi być krótszy od nazwy.')
)


def catalog_name_length(name):
    return len(unicodedata.normalize('NFC', name.strip()))


def _key_source(name, fallback):
    normalized = unicodedata.normalize('NFKD', name.translate(POLISH_L))
    plain = ''.join(char for char in normalized if not unicodedata.category(char).startswith('M'))
    words = re.findall(r'[A-Z]+', plain.upper())
    if len(words) > 1:
        initials = ''.join(word[0] for word in words)
        return initials, initials + ''.join(word[1:] for word in words)
    if words:
        return words[0][:3], words[0]
    digits = ''.join(re.findall(r'[0-9]', plain))
    letters = digits.translate(DIGIT_INITIALS) or fallback
    return letters[:3], letters


def catalog_key_candidates(name, *, fallback='X', minimum_name_length=True):
    """Prefer the name's acronym or prefix, then try other available letter keys."""
    limit = min(MAX_KEY_LENGTH, catalog_name_length(name) - 1)
    if limit < 1 and minimum_name_length:
        return
    limit = max(1, limit)
    base, source = _key_source(name, fallback)
    preferred = [base[:limit]]
    preferred.extend(source[:length] for length in range(len(base) + 1, min(limit, len(source)) + 1))
    yield from preferred
    maximum = limit if minimum_name_length else MAX_KEY_LENGTH
    base_length = len(preferred[0])
    lengths = [*range(base_length, limit + 1), *range(base_length - 1, 0, -1), *range(limit + 1, maximum + 1)]
    for length in lengths:
        if limit < length <= len(source):
            preferred.append(source[:length])
            yield preferred[-1]
        prefix = source[:length - 1] if len(source) >= length - 1 else None
        if prefix is not None:
            for letter in ascii_uppercase:
                candidate = prefix + letter
                if candidate not in preferred:
                    yield candidate
        for letters in product(ascii_uppercase, repeat=length):
            candidate = ''.join(letters)
            if (prefix is None or not candidate.startswith(prefix)) and candidate not in preferred:
                yield candidate


def available_catalog_key(name, occupied=(), *, fallback='X', minimum_name_length=True):
    taken = occupied if isinstance(occupied, (set, frozenset)) else set(occupied)
    return next(
        (key for key in catalog_key_candidates(name, fallback=fallback, minimum_name_length=minimum_name_length)
         if key not in taken),
        None,
    )


class CatalogKeyField(forms.CharField):
    def __init__(self, label=lazy_t('Klucz'), *, fallback='X', name_field=None):
        self.fallback = fallback
        self.preserved = None
        attrs = {'autocapitalize': 'characters', 'spellcheck': 'false', 'data-catalog-key': fallback}
        if name_field:
            attrs['data-catalog-key-name'] = name_field
        super().__init__(
            label=label, required=False, help_text=KEY_HELP,
            widget=forms.TextInput(attrs=attrs),
        )

    def to_python(self, value):
        value = super().to_python(value)
        return value if value == self.preserved else value.upper()

    def bound_data(self, data, initial):
        value = super().bound_data(data, initial)
        return self.to_python(value) if isinstance(value, str) else value


def validate_catalog_key(form, *, field_name='key', name_field='name', previous_key=None, previous_name=None):
    """Validate the format and return whether the key needs an availability check."""
    data = form.cleaned_data
    name = data.get(name_field)
    if not name or field_name not in data:
        return False
    if previous_key and form.add_prefix(field_name) not in form.data:
        data[field_name] = previous_key
    key = data[field_name]
    unchanged = bool(previous_key) and key == previous_key
    if unchanged and name == previous_name:
        return False
    name_length = catalog_name_length(name)
    if name_length < 2:
        form.add_error(name_field, t('Nazwa musi mieć co najmniej 2 znaki.'))
        return False
    if unchanged and not KEY_PATTERN.fullmatch(key):
        return False
    if key and len(key) >= name_length:
        form.add_error(field_name, t('Klucz musi być krótszy od nazwy.'))
        return False
    if key and not KEY_PATTERN.fullmatch(key):
        form.add_error(field_name, t('Wpisz od 1 do 5 wielkich liter A–Z.'))
        return False
    return not unchanged


def clean_catalog_key(form, *, queryset, instance=None, fallback=None, reserved=(), field_name='key', model_field='key'):
    """Leave automatic keys empty for allocation under the write lock."""
    existing = instance if instance is not None and instance.pk else None
    if not validate_catalog_key(form, field_name=field_name, previous_key=getattr(existing, model_field, None),
                                previous_name=getattr(existing, 'name', None)):
        return
    name = form.cleaned_data['name']
    key = form.cleaned_data[field_name]
    if existing is not None:
        queryset = queryset.exclude(pk=existing.pk)
    occupied = {value.upper() for value in queryset.order_by().values_list(model_field, flat=True)}
    occupied.update(value.upper() for value in reserved)
    if key and key not in occupied:
        return
    fallback = fallback or form.fields[field_name].fallback
    suggestion = available_catalog_key(name, occupied, fallback=fallback)
    if key:
        error = t('Ten klucz jest już używany w tym Workspace.')
        if suggestion:
            error += f' Wolna propozycja: {suggestion}.'
        form.add_error(field_name, error)
    elif suggestion is None:
        form.add_error(field_name, t('Brak wolnego klucza o tej długości. Wpisz dłuższą nazwę.'))
