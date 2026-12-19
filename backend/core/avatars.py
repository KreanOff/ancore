"""Shared illustrated presets for Spaces and Workspace."""

from core.i18n import lazy_t

# Retain automatic assignments when the selectable catalogue grows.
AUTOMATIC_AVATARS = (
    ('rocket', lazy_t('Rakieta')),
    ('compass', lazy_t('Kompas')),
    ('lightbulb', lazy_t('Pomysł')),
    ('leaf', lazy_t('Liść')),
    ('palette', lazy_t('Paleta')),
    ('globe', lazy_t('Globus')),
    ('flask-conical', lazy_t('Laboratorium')),
    ('target', lazy_t('Cel')),
    ('laptop', lazy_t('Komputer')),
    ('flag', lazy_t('Flaga')),
    ('puzzle', 'Puzzle'),
    ('cloud', lazy_t('Chmura')),
    ('plane', lazy_t('Samolot')),
    ('book-open', lazy_t('Książka')),
    ('heart', lazy_t('Serce')),
    ('zap', lazy_t('Błyskawica')),
    ('shield-check', lazy_t('Tarcza')),
    ('layers', lazy_t('Warstwy')),
    ('megaphone', lazy_t('Megafon')),
    ('trophy', lazy_t('Puchar')),
    ('wrench', lazy_t('Narzędzia')),
    ('star', lazy_t('Gwiazda')),
    ('ship', lazy_t('Statek')),
    ('smile', lazy_t('Uśmiech')),
)
AVATARS = AUTOMATIC_AVATARS + (
    ('camera', lazy_t('Aparat')),
    ('headphones', lazy_t('Słuchawki')),
    ('mountain', lazy_t('Góry')),
    ('gem', lazy_t('Diament')),
    ('coffee', lazy_t('Kawa')),
    ('hot-air-balloon', lazy_t('Balon')),
    ('robot', 'Robot'),
    ('satellite', lazy_t('Satelita')),
    ('gamepad', lazy_t('Kontroler')),
    ('helmet', lazy_t('Hełm astronauty')),
    ('cassette', lazy_t('Kaseta')),
    ('magnet', lazy_t('Magnes')),
    ('microscope', lazy_t('Mikroskop')),
    ('key', lazy_t('Klucz')),
    ('backpack', lazy_t('Plecak')),
    ('stopwatch', lazy_t('Stoper')),
    ('clapperboard', lazy_t('Klaps filmowy')),
    ('sneaker', lazy_t('But sportowy')),
    ('gear', lazy_t('Koło zębate')),
    ('train', lazy_t('Pociąg')),
    ('vinyl', lazy_t('Płyta winylowa')),
    ('battery', lazy_t('Bateria')),
    ('anchor', lazy_t('Kotwica')),
    ('city', lazy_t('Miasto')),
    ('gift', lazy_t('Prezent')),
    ('ufo', lazy_t('Latający spodek')),
)
AVATAR_CHOICES = [('auto', lazy_t('Automatyczny'))] + list(AVATARS) + [('upload', lazy_t('Własny obraz'))]


def preset_avatar(key='', seed=0):
    key, label = next((entry for entry in AVATARS if entry[0] == key), AUTOMATIC_AVATARS[seed % len(AUTOMATIC_AVATARS)])
    return {'key': key, 'label': label, 'preset_class': f'space-avatar-art--{key}'}
