"""Personal avatar illustrations, separate from Spaces and Workspace."""

from core.i18n import lazy_t
# Keep automatic avatars stable as the selectable collection grows.
AUTOMATIC_AVATARS = (
    ('fox', lazy_t('Lis')), ('cat', lazy_t('Kot')), ('panda', 'Panda'),
    ('koala', 'Koala'), ('rabbit', lazy_t('Królik')), ('bear', lazy_t('Niedźwiedź')),
    ('owl', lazy_t('Sowa')), ('penguin', lazy_t('Pingwin')), ('tiger', lazy_t('Tygrys')),
    ('lion', lazy_t('Lew')), ('dog', lazy_t('Pies')), ('raccoon', lazy_t('Szop')),
    ('red-panda', lazy_t('Panda ruda')), ('hedgehog', lazy_t('Jeż')), ('otter', lazy_t('Wydra')),
    ('frog', lazy_t('Żaba')), ('deer', lazy_t('Jeleń')), ('wolf', lazy_t('Wilk')),
    ('seal', lazy_t('Foka')), ('sloth', lazy_t('Leniwiec')), ('squirrel', lazy_t('Wiewiórka')),
    ('parrot', lazy_t('Papuga')), ('chameleon', lazy_t('Kameleon')), ('capybara', lazy_t('Kapibara')),
)
AVATARS = AUTOMATIC_AVATARS + (
    ('octopus', lazy_t('Ośmiornica')), ('whale', lazy_t('Wieloryb')), ('turtle', lazy_t('Żółw')),
    ('bat', lazy_t('Nietoperz')), ('bee', lazy_t('Pszczoła')), ('dinosaur', lazy_t('Dinozaur')),
    ('elephant', lazy_t('Słoń')), ('shark', lazy_t('Rekin')), ('toucan', lazy_t('Tukan')),
    ('zebra', 'Zebra'), ('gorilla', lazy_t('Goryl')), ('crocodile', lazy_t('Krokodyl')),
    ('rhino', lazy_t('Nosorożec')), ('butterfly', lazy_t('Motyl')), ('horse', lazy_t('Koń')),
    ('crab', lazy_t('Krab')), ('eagle', lazy_t('Orzeł')), ('sheep', lazy_t('Owca')),
    ('giraffe', lazy_t('Żyrafa')), ('walrus', lazy_t('Mors')), ('snail', lazy_t('Ślimak')),
    ('bull', lazy_t('Byk')), ('flamingo', lazy_t('Flaming')), ('axolotl', lazy_t('Aksolotl')),
    ('cobra', lazy_t('Kobra')), ('peacock', lazy_t('Paw')),
)
AVATAR_CHOICES = [('auto', lazy_t('Automatyczny'))] + list(AVATARS) + [('upload', lazy_t('Własny obraz'))]


def preset_avatar(key='', seed=0):
    key, label = next((entry for entry in AVATARS if entry[0] == key), AUTOMATIC_AVATARS[seed % len(AUTOMATIC_AVATARS)])
    return {'key': key, 'label': label, 'art_class': 'user-avatar-art', 'preset_class': f'user-avatar-art--{key}'}
