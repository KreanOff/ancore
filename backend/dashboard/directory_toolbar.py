from urllib.parse import urlencode

from core.i18n import lazy_t, t
from core.list_window import directory_query_choices


DIRECTORY_SORTS = {
    'name': (lazy_t('Nazwa A-Z'), ('name', 'pk')),
    '-name': (lazy_t('Nazwa Z-A'), ('-name', 'pk')),
    'newest': (lazy_t('Najnowsze'), ('-created_at', '-pk')),
    'oldest': (lazy_t('Najstarsze'), ('created_at', 'pk')),
}


def directory_toolbar(base, parameters, visibility, visibility_choices, sort, filter_label, sort_label, *, visibility_param='visibility'):
    params = {key: value for key, value in (parameters | {visibility_param: visibility, 'sort': sort}).items() if value}

    def choices(param, current, options):
        return directory_query_choices(
            options, current, lambda value: base + '?' + urlencode(params | {param: value}),
        )

    return {
        'filter': {
            'label': filter_label,
            'field': t('Widoczność'),
            'active': bool(visibility),
            'choices': choices(visibility_param, visibility, [('', t('Każda widoczność')), *visibility_choices]),
        },
        'sort': {
            'label': sort_label,
            'current': DIRECTORY_SORTS[sort][0],
            'choices': choices('sort', sort, [(key, label) for key, (label, _) in DIRECTORY_SORTS.items()]),
        },
    }
