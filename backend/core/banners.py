"""Banner zoom limit and shared artwork for spaces, dashboards and workspaces."""
import hashlib
import mimetypes
from contextlib import contextmanager
from pathlib import Path
from uuid import uuid4

from django import forms
from django.db import transaction
from django.db.models.signals import post_delete
from django.dispatch import receiver
from django.http import FileResponse, Http404
from django.templatetags.static import static

from core.i18n import t, lazy_t
from .upload_validation import DEFAULT_IMAGE_MAX_SIZE, validate_image_upload


MAX_BANNER_ZOOM = 4

PRESETS = {
    'kanban': (lazy_t('Terminal transportowy'), 'img/banners/kanban.webp'),
    'scrum': (lazy_t('Pierścień orbitalny'), 'img/banners/scrum.webp'),
    'tasks': (lazy_t('Stacja przekaźnikowa'), 'img/banners/tasks.webp'),
    'marketing': (lazy_t('Żagle na wietrze'), 'img/banners/marketing.webp'),
    'recruitment': (lazy_t('Załoga stacji'), 'img/banners/recruitment.webp'),
    'service': (lazy_t('Impuls sygnałowy'), 'img/banners/service.webp'),
    'station': (lazy_t('Stacja kosmiczna'), 'img/marathon/stacja.webp'),
    'eclipse': (lazy_t('Zaćmienie'), 'img/banners/profile-eclipse.webp'),
    'tide': (lazy_t('Przypływ'), 'img/banners/profile-tide.webp'),
    'echo': ('Echo', 'img/banners/profile-echo.webp'),
    'summit': (lazy_t('Szczyt'), 'img/banners/profile-summit.webp'),
    'orbit': (lazy_t('Orbita'), 'img/banners/profile-orbit.webp'),
    'launch': (lazy_t('Start'), 'img/banners/launch.webp'),
    'reservoir': (lazy_t('Zalew'), 'img/banners/reservoir.webp'),
    'optics': (lazy_t('Optyka'), 'img/banners/optics.webp'),
    'freighter': (lazy_t('Frachtowiec'), 'img/banners/freighter.webp'),
    'terraces': (lazy_t('Tarasy'), 'img/banners/terraces.webp'),
    'velocity': (lazy_t('Prędkość'), 'img/banners/velocity.webp'),
    'docks': (lazy_t('Doki'), 'img/banners/docks.webp'),
    'mycelium': (lazy_t('Grzybnia'), 'img/banners/mycelium.webp'),
    'elevator': (lazy_t('Winda orbitalna'), 'img/banners/elevator.webp'),
    'foundry': (lazy_t('Odlewnia'), 'img/banners/foundry.webp'),
    'balloon': (lazy_t('Stratosfera'), 'img/banners/balloon.webp'),
    'spectrum': (lazy_t('Widmo'), 'img/banners/spectrum.webp'),
    'citadel': (lazy_t('Cytadela'), 'img/banners/citadel.webp'),
    'hydroponics': (lazy_t('Szklarnia'), 'img/banners/hydroponics.webp'),
    'jets': (lazy_t('Formacja'), 'img/banners/jets.webp'),
    'flux': (lazy_t('Strumień'), 'img/banners/flux.webp'),
    'harvest': (lazy_t('Żniwa'), 'img/banners/harvest.webp'),
    'cavern': (lazy_t('Jaskinia'), 'img/banners/cavern.webp'),
    'gears': (lazy_t('Przekładnia'), 'img/banners/gears.webp'),
    'outpost': (lazy_t('Posterunek'), 'img/banners/outpost.webp'),
    'plasma': (lazy_t('Plazma'), 'img/banners/plasma.webp'),
    'valley': (lazy_t('Dolina'), 'img/banners/valley.webp'),
    'matrix': (lazy_t('Matryca'), 'img/banners/matrix.webp'),
    'fjord': (lazy_t('Fiord'), 'img/banners/fjord.webp'),
    'rotor': (lazy_t('Turbina'), 'img/banners/rotor.webp'),
    'skylight': (lazy_t('Świetlik'), 'img/banners/skylight.webp'),
    'corona': (lazy_t('Korona'), 'img/banners/corona.webp'),
    'coast': (lazy_t('Klify'), 'img/banners/coast.webp'),
    'lab': (lazy_t('Laboratorium'), 'img/banners/lab.webp'),
    'fold': (lazy_t('Załamanie'), 'img/banners/fold.webp'),
    'tundra': ('Tundra', 'img/banners/tundra.webp'),
    'afterglow': (lazy_t('Poświata'), 'img/banners/afterglow.webp'),
    'canyon': (lazy_t('Kanion'), 'img/banners/canyon.webp'),
    'circuits': (lazy_t('Układ scalony'), 'img/banners/circuits.webp'),
    'shelter': (lazy_t('Schronienie'), 'img/banners/shelter.webp'),
    'telescope': (lazy_t('Teleskop'), 'img/banners/telescope.webp'),
    'archipelago': (lazy_t('Archipelag'), 'img/banners/archipelago.webp'),
    'solstice': (lazy_t('Przesilenie'), 'img/banners/solstice.webp'),
}


CROP_FIELDS = {
    'banner_x': (lazy_t('Pozycja pozioma (%)'), 0, 100),
    'banner_y': (lazy_t('Pozycja pionowa (%)'), 0, 100),
    'banner_zoom': (lazy_t('Powiększenie'), 1, MAX_BANNER_ZOOM),
}


class BannerPresentation:
    @property
    def banner_choice(self):
        return 'custom' if self.banner_image else self.banner_preset

    @property
    def banner_crop(self):
        return {'x': self.banner_x, 'y': self.banner_y, 'zoom': self.banner_zoom}


def banner_upload_path(instance, filename):
    return f'banners/{instance._meta.model_name}/{uuid4().hex}{Path(filename).suffix.lower()}'


def banner_url(instance, default, file_url):
    if instance.banner_image:
        # A new upload must also change the URL of an already mounted preview.
        return f'{file_url}?v={Path(instance.banner_image.name).stem}'
    key = instance.banner_preset or default
    return static(PRESETS.get(key, PRESETS['tasks'])[1])


def _banner_version(instance):
    # FloatField defaults can be integers until the first database round-trip.
    image = instance.banner_image.name or instance.banner_url
    state = (instance._meta.label_lower, instance.pk, instance.banner_choice, image,
             *(float(getattr(instance, name)) for name in CROP_FIELDS))
    return hashlib.sha256(repr(state).encode()).hexdigest()


STALE_BANNER = lazy_t('Baner został zmieniony. Odśwież ustawienia i ponownie ustaw kadr.')


class _BannerChoiceField(forms.ChoiceField):
    default_error_messages = {'stale': STALE_BANNER}

    def __init__(self, *, stale, **kwargs):
        self.stale = stale
        super().__init__(**kwargs)

    def validate(self, value):
        # The default illustration is a valid empty choice, including on reset.
        if self.stale:
            raise forms.ValidationError(self.error_messages['stale'], code='stale')
        super().validate(value)


def add_banner_fields(form, instance, default):
    """Only add these to settings forms, never to the creation wizard."""
    default = default if default in PRESETS else 'tasks'
    selected = instance.banner_choice
    choices = [('', t('Domyślny'))]
    choices.extend((key, label) for key, (label, _) in PRESETS.items())
    upload = form.files.get('banner_file')
    if instance.banner_image or upload:
        choices.append(('custom', t('Własny obraz')))
    current = _banner_version(instance)
    has_crop = any(name in form.data for name in CROP_FIELDS)
    editing = upload or 'banner_choice' in form.data or has_crop
    # Old clients could send a crop for a preset after someone uploaded a file.
    # Never give that draft the newer file's version, even on a validation error.
    replaces_upload = instance.banner_image and not upload and form.data.get('banner_choice') not in (None, 'custom')
    version = form.data.get('banner_version', '' if replaces_upload and has_crop else current)
    form.fields['banner_choice'] = _BannerChoiceField(
        stale=bool(editing and version != current),
        label=t('Baner'), choices=choices, initial=selected, required=False,
        widget=forms.Select(attrs={'class': 'form-select'}),
        error_messages={'invalid_choice': t('Wybierz dostępny baner lub wgraj obraz.')},
    )
    form.fields['banner_file'] = forms.FileField(
        label=t('Własny obraz'), required=False, validators=[validate_image_upload],
        widget=forms.FileInput(attrs={'accept': 'image/png,image/jpeg,image/webp'}),
    )
    for name, (label, minimum, maximum) in CROP_FIELDS.items():
        form.fields[name] = forms.FloatField(
            label=label, required=False, initial=getattr(instance, name), min_value=minimum, max_value=maximum,
            widget=forms.NumberInput(attrs={'class': 'form-input', 'step': 'any'}),
        )
    form.banner = {
        'url': instance.banner_url, 'selected': selected, 'default': default, 'version': version,
        'crop': instance.banner_crop, 'max_size': DEFAULT_IMAGE_MAX_SIZE,
        'presets': [{'key': key, 'label': label, 'url': static(path)}
                    for key, (label, path) in PRESETS.items()],
    }


def _delete_unused(model, storage, name, using):
    if not model.objects.using(using).filter(banner_image=name).exists():
        storage.delete(name)


def _delete_after_commit(model, storage, name, using):
    transaction.on_commit(lambda: _delete_unused(model, storage, name, using), using=using, robust=True)


@receiver(post_delete, sender='spaces.Space')
@receiver(post_delete, sender='dashboard.Dashboard')
@receiver(post_delete, sender='workplaces.Workplace')
def deleted_banner(sender, instance, using, **kwargs):
    if instance.banner_image:
        _delete_after_commit(sender, instance.banner_image.storage, instance.banner_image.name, using)


@contextmanager
def banner_transaction():
    """Track one banner change through the resource lock, save and database commit."""
    new_file = None

    def apply_banner(instance, form):
        nonlocal new_file
        if 'banner_choice' not in form.fields:
            return
        upload = form.cleaned_data['banner_file']
        choice = form.cleaned_data['banner_choice'] if 'banner_choice' in form.data else None
        crop = {name: form.cleaned_data[name] for name in CROP_FIELDS if form.cleaned_data[name] is not None}
        if not upload and choice is None and not crop:
            return
        # A space may have changed between building the form and locking the row.
        if _banner_version(instance) != form.banner['version']:
            raise forms.ValidationError({'banner_choice': STALE_BANNER})
        replace = bool(upload) or (choice not in (None, 'custom') and choice != instance.banner_choice)
        # A crop-only edit keeps the file, URL and any omitted coordinates on the locked row.
        for name in CROP_FIELDS:
            if name in crop:
                setattr(instance, name, crop[name])
            elif replace:
                setattr(instance, name, instance._meta.get_field(name).get_default())
        if not replace:
            return
        old = instance.banner_image.name
        storage = instance.banner_image.storage
        if upload:
            instance.banner_image.save(upload.name, upload, save=False)
            new_file = (type(instance), storage, instance.banner_image.name, instance._state.db)
            instance.banner_preset = ''
        else:
            instance.banner_image = ''
            instance.banner_preset = choice
        if old and old != instance.banner_image.name:
            _delete_after_commit(type(instance), storage, old, instance._state.db)

    try:
        with transaction.atomic():
            yield apply_banner
    except Exception:
        if new_file:
            _delete_unused(*new_file)
        raise


def banner_response(instance):
    """The calling view checks access to the parent resource on every request."""
    if not instance.banner_image:
        raise Http404
    try:
        image = instance.banner_image.open('rb')
    except FileNotFoundError as error:
        raise Http404 from error
    response = FileResponse(image, content_type=mimetypes.guess_type(image.name)[0] or 'application/octet-stream')
    response['Cache-Control'] = 'private, no-store'
    response['X-Content-Type-Options'] = 'nosniff'
    return response
