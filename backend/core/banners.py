"""Header artwork shared by spaces and dashboards."""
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

from .upload_validation import DEFAULT_IMAGE_MAX_SIZE, validate_image_upload


PRESETS = {
    'kanban': ('Terminal transportowy', 'img/banners/kanban.webp'),
    'scrum': ('Pierścień orbitalny', 'img/banners/scrum.webp'),
    'tasks': ('Stacja przekaźnikowa', 'img/banners/tasks.webp'),
    'marketing': ('Żagle na wietrze', 'img/banners/marketing.webp'),
    'recruitment': ('Załoga stacji', 'img/banners/recruitment.webp'),
    'service': ('Impuls sygnałowy', 'img/banners/service.webp'),
    'station': ('Stacja kosmiczna', 'img/marathon/stacja.webp'),
    'eclipse': ('Zaćmienie', 'img/banners/profile-eclipse.webp'),
    'tide': ('Przypływ', 'img/banners/profile-tide.webp'),
    'echo': ('Echo', 'img/banners/profile-echo.webp'),
    'summit': ('Szczyt', 'img/banners/profile-summit.webp'),
    'orbit': ('Orbita', 'img/banners/profile-orbit.webp'),
    'launch': ('Start', 'img/banners/launch.webp'),
    'reservoir': ('Zalew', 'img/banners/reservoir.webp'),
    'optics': ('Optyka', 'img/banners/optics.webp'),
    'freighter': ('Frachtowiec', 'img/banners/freighter.webp'),
    'terraces': ('Tarasy', 'img/banners/terraces.webp'),
    'velocity': ('Prędkość', 'img/banners/velocity.webp'),
    'docks': ('Doki', 'img/banners/docks.webp'),
    'mycelium': ('Grzybnia', 'img/banners/mycelium.webp'),
    'elevator': ('Winda orbitalna', 'img/banners/elevator.webp'),
    'foundry': ('Odlewnia', 'img/banners/foundry.webp'),
    'balloon': ('Stratosfera', 'img/banners/balloon.webp'),
    'spectrum': ('Widmo', 'img/banners/spectrum.webp'),
    'citadel': ('Cytadela', 'img/banners/citadel.webp'),
    'hydroponics': ('Szklarnia', 'img/banners/hydroponics.webp'),
    'jets': ('Formacja', 'img/banners/jets.webp'),
    'flux': ('Strumień', 'img/banners/flux.webp'),
    'harvest': ('Żniwa', 'img/banners/harvest.webp'),
    'cavern': ('Jaskinia', 'img/banners/cavern.webp'),
    'gears': ('Przekładnia', 'img/banners/gears.webp'),
    'outpost': ('Posterunek', 'img/banners/outpost.webp'),
    'plasma': ('Plazma', 'img/banners/plasma.webp'),
    'valley': ('Dolina', 'img/banners/valley.webp'),
    'matrix': ('Matryca', 'img/banners/matrix.webp'),
    'fjord': ('Fiord', 'img/banners/fjord.webp'),
    'rotor': ('Turbina', 'img/banners/rotor.webp'),
    'skylight': ('Świetlik', 'img/banners/skylight.webp'),
    'corona': ('Korona', 'img/banners/corona.webp'),
    'coast': ('Klify', 'img/banners/coast.webp'),
    'lab': ('Laboratorium', 'img/banners/lab.webp'),
    'fold': ('Załamanie', 'img/banners/fold.webp'),
    'tundra': ('Tundra', 'img/banners/tundra.webp'),
    'afterglow': ('Poświata', 'img/banners/afterglow.webp'),
    'canyon': ('Kanion', 'img/banners/canyon.webp'),
    'circuits': ('Układ scalony', 'img/banners/circuits.webp'),
    'shelter': ('Schronienie', 'img/banners/shelter.webp'),
    'telescope': ('Teleskop', 'img/banners/telescope.webp'),
    'archipelago': ('Archipelag', 'img/banners/archipelago.webp'),
    'solstice': ('Przesilenie', 'img/banners/solstice.webp'),
}


def banner_upload_path(instance, filename):
    return f'banners/{instance._meta.model_name}/{uuid4().hex}{Path(filename).suffix.lower()}'


def banner_url(instance, default, file_url):
    if instance.banner_image:
        # A new upload must also change the URL of an already mounted preview.
        return f'{file_url}?v={Path(instance.banner_image.name).stem}'
    key = instance.banner_preset or default
    return static(PRESETS.get(key, PRESETS['tasks'])[1])


def add_banner_fields(form, instance, default):
    """Only add these to settings forms, never to the creation wizard."""
    default = default if default in PRESETS else 'tasks'
    selected = instance.banner_choice
    choices = [('', 'Domyślny')]
    choices.extend((key, label) for key, (label, _) in PRESETS.items())
    if instance.banner_image or form.files.get('banner_file'):
        choices.append(('custom', 'Własny obraz'))
    form.fields['banner_choice'] = forms.ChoiceField(
        label='Baner', choices=choices, initial=selected, required=False,
        widget=forms.Select(attrs={'class': 'form-select'}),
        error_messages={'invalid_choice': 'Wybierz dostępny baner lub wgraj obraz.'},
    )
    form.fields['banner_file'] = forms.FileField(
        label='Własny obraz', required=False, validators=[validate_image_upload],
        widget=forms.FileInput(attrs={'accept': 'image/png,image/jpeg,image/webp'}),
    )
    form.banner = {
        'url': instance.banner_url, 'selected': selected, 'default': default,
        'max_size': DEFAULT_IMAGE_MAX_SIZE,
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
def deleted_banner(sender, instance, using, **kwargs):
    if instance.banner_image:
        _delete_after_commit(sender, instance.banner_image.storage, instance.banner_image.name, using)


@contextmanager
def banner_transaction():
    """Track one banner change through the resource lock, save and database commit."""
    new_file = None

    def apply_banner(instance, form):
        nonlocal new_file
        upload = form.cleaned_data.get('banner_file')
        choice = form.cleaned_data.get('banner_choice')
        if not upload and (choice in (None, 'custom') or 'banner_choice' not in form.data):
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
