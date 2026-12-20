"""Typed current-account data. Credentials stay server-side."""
from django.contrib.auth import get_user_model
from django.templatetags.static import static
from django.urls import reverse
from django.utils import timezone

from core.i18n import t
from core.frontend import form_payload
from workplaces.templatetags.workplace_avatar import workplace_avatar
from .avatar import account_avatar
from .forms import PROFILE_BANNER_MAX_SIZE, PROFILE_BANNER_PRESETS, profile_banner_path


def _form(form):
    schema = form_payload(form)
    for field, bound in zip(schema['fields'], form):
        # PasswordInput.format_value alone does not implement render_value=False.
        if field['type'] == 'password':
            field['value'] = ''
        for key in ('autocomplete', 'spellcheck', 'aria-describedby'):
            if key in bound.field.widget.attrs:
                field['attrs'][key] = str(bound.field.widget.attrs[key])
    return schema


def _auth_page(context, mode, title, *, registration_enabled=True):
    urls = {name: reverse(name) for name in ('login', 'profile', 'home')}
    if registration_enabled:
        urls['register'] = reverse('register')
    return {'type': 'account-auth', 'title': title, 'api_url': reverse('accounts-api'), 'data': {
        'mode': mode, 'form': _form(context['form']),
        'urls': urls,
        'logo': static('img/marathon/znak-limonka.svg'),
    }}


def login_page(request, context):
    return _auth_page(context, 'login', t('Logowanie'), registration_enabled=context['registration_enabled'])


def register_page(request, context):
    return _auth_page(context, 'register', t('Rejestracja'))


def register_workspace_page(request, context):
    page = _auth_page(context, 'workspace', t('Utwórz Workspace'))
    page['data']['has_workspaces'] = context['has_workspaces']
    page['data']['urls']['select_workspace'] = reverse('select_workspace')
    return page


def select_workspace_page(request, context):
    return {'type': 'account-workspace-picker', 'title': t('Wybierz Workspace'),
            'api_url': reverse('accounts-api'), 'data': {
        'pagination': context['pagination'],
        'workspaces': [{
            'id': str(workplace.pk), 'name': workplace.name,
            'avatar': workplace_avatar(workplace),
            'switch_url': reverse('workplaces:switch', args=[workplace.pk]),
        } for workplace in context['workspaces']],
        'urls': {'home': reverse('home'), 'create': reverse('register_workspace'), 'logout': reverse('logout')},
    }}


def _date(value):
    return timezone.localtime(value).strftime('%d.%m.%Y, %H:%M') if value else t('Brak danych')


def profile_page(request, context):
    # A bound ModelForm can mutate its instance before validation succeeds.
    # The summary always shows persisted data; only the editor shows the draft.
    user = get_user_model().objects.get(pk=request.user.pk)
    context['form'].current_avatar = account_avatar(user)
    schema = _form(context['form'])
    schema.update(automatic_avatar=context['form'].automatic_avatar, current_avatar=account_avatar(user))
    default_banner = static(profile_banner_path('eclipse'))
    return {'type': 'account-profile', 'title': t('Profil'), 'api_url': reverse('accounts-api'), 'data': {
        'user': {
            'name': user.get_full_name() or user.email, 'first_name': user.first_name,
            'middle_name': user.middle_name, 'last_name': user.last_name, 'email': user.email,
            'username': user.username, 'phone_number': user.phone_number,
            'job_title': user.job_title, 'bio': user.bio, 'avatar': account_avatar(user),
            'presence_status': user.presence_status,
            'active': user.is_active,
            'role': 'Administrator' if user.is_superuser else t('Pracownik') if user.is_staff else t('Użytkownik'),
            'joined': _date(user.date_joined), 'last_login': _date(user.last_login),
        },
        'form': schema,
        'banner': {
            'url': user.profile_banner.url if user.profile_banner else default_banner,
            'default_url': default_banner,
            'custom': bool(user.profile_banner),
            'max_size': PROFILE_BANNER_MAX_SIZE,
            'crop': {'x': user.profile_banner_x, 'y': user.profile_banner_y, 'zoom': user.profile_banner_zoom},
        },
        'banner_presets': [
            {'key': key, 'label': label, 'url': static(profile_banner_path(key))}
            for key, label in PROFILE_BANNER_PRESETS.items()
        ],
        'banner_form': _form(context['banner_form']),
        'urls': {name: reverse(name) for name in (
            'profile', 'update_profile_banner', 'update_presence_status', 'logout',
        )},
    }}
