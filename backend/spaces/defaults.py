from copy import deepcopy
from functools import lru_cache
import re

from django.utils.translation import get_language

from core.catalog_keys import available_catalog_key
from core.i18n import lazy_t, t


KINDS = [('software', lazy_t('Programistyczna')), ('business', lazy_t('Biznesowa')), ('service', lazy_t('Obsługowa'))]
MANAGEMENT = [('team', lazy_t('Zarządzana przez zespół')), ('company', lazy_t('Zarządzana przez organizację'))]
TASK_CATEGORY_CHOICES = [('general', 'Ogólne'), ('call', 'Telefon'), ('email', 'E-mail'), ('meeting', 'Spotkanie'), ('offer', 'Oferta'), ('invoice', 'Faktura'), ('complaint', 'Reklamacja'), ('onboarding', 'Onboarding'), ('internal', 'Wewnętrzne')]


def classification_options(settings, section):
    """Read task dictionaries also for configurations saved before they existed."""
    fallback = [{'key': key, 'label': label} for key, label in TASK_CATEGORY_CHOICES] if section == 'categories' else []
    return settings.get(section, fallback)


def classification_label(settings, section, key, *, template=None):
    rows = display_options(settings, section, template)
    if section == 'categories':
        fallback = dict(TASK_CATEGORY_CHOICES).get(key, key)
    else:
        fallback = key or (t('Brak grupy') if template else 'Brak grupy')
    return next((row['label'] for row in rows if row['key'] == key), fallback)


def classification_key(rows, role):
    """Older configurations use their original keys to identify special rows."""
    return next((row['key'] for row in rows if row.get('role', row['key']) == role), None)


TEMPLATES = {
    'kanban': {'label': 'Kanban', 'kind': 'software', 'description': lazy_t('Ciągły przepływ pracy na tablicy i w backlogu.')},
    'scrum': {'label': 'Scrum', 'kind': 'software', 'description': lazy_t('Backlog, sprinty, epiki i estymacje.')},
    'tasks': {'label': lazy_t('Zarządzanie zadaniami'), 'kind': 'business', 'description': lazy_t('Lista, tablica i terminy pracy zespołu.')},
    'marketing': {'label': 'Marketing', 'kind': 'business', 'description': lazy_t('Planowanie kampanii i przygotowanie materiałów.')},
    'recruitment': {'label': lazy_t('Rekrutacja'), 'kind': 'business', 'description': lazy_t('Zgłoszenia, rozmowy i decyzje rekrutacyjne.')},
    'service': {'label': lazy_t('Obsługa zgłoszeń'), 'kind': 'service', 'description': lazy_t('Kolejka zgłoszeń i śledzenie ich rozwiązania.')},
}

ISSUE_TYPES = [
    {'key': 'task', 'label': 'Zadanie'},
    {'key': 'bug', 'label': 'Błąd'},
    {'key': 'story', 'label': 'Historyjka'},
    {'key': 'epic', 'label': 'Epik'},
]
ISSUE_TYPE_ICONS = {
    'task': 'square-check', 'bug': 'circle-alert', 'story': 'book-open', 'epic': 'zap',
    'campaign': 'megaphone', 'content': 'file-text', 'candidate': 'user-round',
    'interview': 'messages-square', 'request': 'ticket', 'incident': 'siren',
}
ISSUE_TYPE_ICON_CHOICES = [
    ('square-check', lazy_t('Zadanie')), ('circle-alert', lazy_t('Błąd')), ('book-open', lazy_t('Historyjka')),
    ('zap', lazy_t('Epik')), ('megaphone', lazy_t('Kampania')), ('file-text', lazy_t('Materiał')),
    ('user-round', lazy_t('Osoba')), ('messages-square', lazy_t('Rozmowa')), ('ticket', lazy_t('Zgłoszenie')),
    ('siren', lazy_t('Incydent')), ('shapes', lazy_t('Kształty')), ('lightbulb', lazy_t('Pomysł')),
    ('target', lazy_t('Cel')), ('rocket', lazy_t('Wdrożenie')), ('wrench', lazy_t('Usprawnienie')),
    ('flask-conical', lazy_t('Eksperyment')), ('shield-check', lazy_t('Bezpieczeństwo')),
    ('list-checks', lazy_t('Lista kontrolna')), ('calendar', lazy_t('Wydarzenie')),
    ('flag', lazy_t('Kamień milowy')), ('briefcase', lazy_t('Sprawa')), ('palette', lazy_t('Projekt graficzny')),
    ('chart-column', lazy_t('Raport')), ('settings', lazy_t('Konfiguracja')),
    ('bell', lazy_t('Powiadomienie')), ('bookmark', lazy_t('Zakładka')), ('building', lazy_t('Biuro')), ('calculator', lazy_t('Obliczenia')),
    ('chart-no-axes-combined', lazy_t('Analiza')), ('database', lazy_t('Baza danych')), ('file-image', lazy_t('Grafika')),
    ('file-spreadsheet', lazy_t('Arkusz')), ('folder', 'Folder'), ('globe', lazy_t('Strona internetowa')),
    ('graduation-cap', lazy_t('Szkolenie')), ('laptop', lazy_t('Sprzęt IT')), ('leaf', lazy_t('Środowisko')), ('mail', 'E-mail'),
    ('map-pin', lazy_t('Lokalizacja')), ('newspaper', lazy_t('Publikacja')), ('package', lazy_t('Paczka')), ('paperclip', lazy_t('Załącznik')),
    ('phone', lazy_t('Telefon')), ('puzzle', lazy_t('Integracja')), ('receipt', lazy_t('Faktura')), ('shopping-cart', lazy_t('Zakupy')),
    ('store', lazy_t('Sklep')), ('truck', lazy_t('Dostawa')), ('wallet', lazy_t('Budżet')), ('wifi', lazy_t('Łączność')),
]
ISSUE_TYPE_ICON_VALUES = frozenset(icon for icon, _ in ISSUE_TYPE_ICON_CHOICES)


def issue_type_icon(key, configured_icon=None):
    """Resolve a type's optional icon through the shared, trusted icon catalog."""
    if isinstance(configured_icon, str) and configured_icon in ISSUE_TYPE_ICON_VALUES:
        return configured_icon
    return ISSUE_TYPE_ICONS.get(key, 'shapes') if isinstance(key, str) else 'shapes'


FLOW_STAGES = [('queue', lazy_t('Kolejka')), ('active', lazy_t('Praca w toku')), ('done', lazy_t('Zakończone'))]
STATUS_ICONS = {
    'new': 'circle-dashed', 'in_progress': 'clock', 'resolved': 'circle-check',
    'closed': 'circle-x', 'reopened': 'circle-minus',
}
STATUS_ICON_CHOICES = [
    ('circle-dashed', lazy_t('Nowe')), ('layout-list', lazy_t('W kolejce')),
    ('circle-dot', lazy_t('Gotowe do rozpoczęcia')), ('calendar-clock', lazy_t('Zaplanowane')),
    ('clock', lazy_t('W toku')), ('loader-circle', lazy_t('W realizacji')),
    ('hourglass', lazy_t('Oczekiwanie')), ('circle-minus', lazy_t('Wstrzymane')),
    ('ban', lazy_t('Zablokowane')), ('clock-alert', lazy_t('Opóźnione')),
    ('eye', lazy_t('Do sprawdzenia')), ('refresh-cw', lazy_t('Do poprawy')),
    ('circle-check', lazy_t('Zakończone')), ('circle-x', lazy_t('Zamknięte')),
    ('rotate-ccw', lazy_t('Ponownie otwarte')), ('archive', lazy_t('Zarchiwizowane')),
    ('activity', lazy_t('Aktywne')), ('timer', lazy_t('Pomiar czasu')),
    ('calendar-day', lazy_t('Na dziś')), ('calendar-range', lazy_t('Plan tygodnia')),
    ('arrow-right', lazy_t('Przekazane')), ('send', lazy_t('Wysłane')),
    ('download', lazy_t('Odebrane')), ('cloud-upload', lazy_t('Przesłane')),
    ('scan-search', lazy_t('W weryfikacji')), ('eye-off', lazy_t('Ukryte')),
    ('circle-help', lazy_t('Wymaga wyjaśnienia')), ('info', lazy_t('Do wiadomości')),
    ('triangle-alert', lazy_t('Wymaga uwagi')), ('shield-alert', lazy_t('Ryzyko')),
    ('lock', lazy_t('Dostęp ograniczony')), ('lock-open', lazy_t('Odblokowane')),
    ('user-round-check', lazy_t('Przypisane')), ('user-round-alert', lazy_t('Wymaga reakcji')),
    ('users', lazy_t('Do uzgodnienia')), ('notebook-pen', lazy_t('W opracowaniu')),
    ('pencil', lazy_t('Do edycji')), ('sticky-note', lazy_t('Do uzupełnienia')),
    ('filter', lazy_t('Do selekcji')), ('layers', lazy_t('Podzielone na części')),
    ('network', lazy_t('Zależności')), ('workflow', lazy_t('W obiegu')),
    ('route', lazy_t('W drodze')), ('milestone', lazy_t('Punkt kontrolny')),
    ('construction', lazy_t('W budowie')), ('gauge', lazy_t('Monitorowanie')),
    ('star', lazy_t('Priorytet')), ('pin', lazy_t('Przypięte')),
    ('award', lazy_t('Wyróżnione')), ('trophy', lazy_t('Sukces')),
]
STATUS_ICON_VALUES = frozenset(icon for icon, _ in STATUS_ICON_CHOICES)

# Reuse the existing type/status palette for names without a custom color.
CONFIGURATION_NAME_COLORS = {
    'types': {'task': '#2563eb', 'bug': '#dc4b3e', 'story': '#4f8f63', 'epic': '#5b5fc7'},
    'statuses': {'new': '#2563eb', 'in_progress': '#c18a34', 'resolved': '#759d42',
                 'closed': '#8a909a', 'reopened': '#7c6bd0'},
}


def configuration_name_color(section, row):
    color = row.get('color')
    if isinstance(color, str) and re.fullmatch(r'#[0-9a-fA-F]{6}', color):
        return color.lower()
    key = row.get('category' if section == 'statuses' else 'key')
    return CONFIGURATION_NAME_COLORS.get(section, {}).get(key, '#64748b')


def status_appearance(status):
    """Resolve the shared stage color without changing persisted configuration."""
    return {**status, 'color': configuration_name_color('statuses', status)}


def status_icon(status):
    """Resolve status icons, retaining icons saved before the catalogs split."""
    icon = status.get('icon')
    if isinstance(icon, str) and (icon in STATUS_ICON_VALUES or icon in ISSUE_TYPE_ICON_VALUES):
        return icon
    return STATUS_ICONS.get(status.get('category'), 'clock')


def status_flow_stage(status):
    """Read the flow boundary also for configurations saved before Kanban fields."""
    return status.get('flow_stage') or {'new': 'queue', 'closed': 'done'}.get(status.get('category'), 'active')


def template_definitions(template='tasks'):
    """Named template entries, also the shape stored in older configurations."""
    labels = {
        'marketing': ['Pomysły', 'W przygotowaniu', 'Do akceptacji', 'Opublikowane', 'Do poprawy'],
        'recruitment': ['Nowe zgłoszenia', 'Rozmowy', 'Decyzja', 'Zakończone', 'Ponowny kontakt'],
        'service': ['Nowe zgłoszenia', 'W obsłudze', 'Rozwiązane', 'Zamknięte', 'Ponownie otwarte'],
    }.get(template, ['Do zrobienia', 'W toku', 'Do sprawdzenia', 'Gotowe', 'Ponownie otwarte'])
    keys = ['new', 'in_progress', 'resolved', 'closed', 'reopened']
    transitions = {
        'new': ['in_progress'], 'in_progress': ['resolved'], 'resolved': ['closed'],
        'closed': ['reopened'], 'reopened': ['in_progress'],
    }
    types = deepcopy(ISSUE_TYPES)
    if template == 'marketing':
        types += [{'key': 'campaign', 'label': 'Kampania'}, {'key': 'content', 'label': 'Materiał'}]
    elif template == 'recruitment':
        types = [{'key': 'candidate', 'label': 'Kandydatura'}, {'key': 'interview', 'label': 'Rozmowa'}] + types
    elif template == 'service':
        types = [{'key': 'request', 'label': 'Zgłoszenie'}, {'key': 'incident', 'label': 'Incydent'}] + types
    fields = []
    if template == 'recruitment':
        fields = [{'key': 'position', 'label': 'Stanowisko', 'type': 'text', 'required': False}]
    if template == 'marketing':
        fields = [{'key': 'channel', 'label': 'Kanał publikacji', 'type': 'text', 'required': False}]
    return deepcopy({'statuses': [
        {'key': key, 'label': label, 'category': key, 'transitions': transitions[key],
         'flow_stage': status_flow_stage({'category': key}), 'wip_limit': None, 'policy': ''}
        for key, label in zip(keys, labels)
    ], 'types': types, 'fields': fields,
        'categories': classification_options({}, 'categories'), 'groups': []})


def template_settings(template='tasks'):
    """Assign catalog keys only when instantiating a fresh space configuration."""
    settings = template_definitions(template)
    for section, rows in settings.items():
        keys = {}
        for row in rows:
            original = row['key']
            key = available_catalog_key(row['label'], keys.values())
            if not key:
                raise ValueError(f'Cannot assign a key for {template}.{section}.{original}')
            keys[original] = key
            if section == 'types':
                row['icon'] = issue_type_icon(original)
                row['color'] = configuration_name_color(section, row)
            if original in {'epic', 'general'}:
                row['role'] = original
            row['key'] = key
        if section == 'statuses':
            for row in rows:
                row['transitions'] = [keys[target] for target in row['transitions']]
    return settings


@lru_cache(maxsize=len(TEMPLATES))
def _default_labels(template):
    # Older spaces use semantic keys, new ones use generated catalog keys.
    # Cache only the immutable source data, never a request's translations.
    return frozenset(
        (section, row['key'], row['label'])
        for config in (template_definitions(template), template_settings(template))
        for section, rows in config.items()
        for row in rows
    )


def display_options(settings, section, template):
    """Translate untouched defaults without changing editable configuration."""
    rows = classification_options(settings, section)
    if get_language() != 'en' or not rows or template not in TEMPLATES:
        return rows
    defaults = _default_labels(template)
    return [
        {**row, 'label': t(row['label'])}
        if (section, row['key'], row['label']) in defaults else row
        for row in rows
    ]
