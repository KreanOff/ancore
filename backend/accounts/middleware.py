from django.http import HttpResponseNotFound

from core.api import is_notification_poll

from .models import RegistrationSettings
from .presence import mark_user_seen, sync_stale_presence_statuses


PRESENCE_PING_PATH = '/accounts/presence/ping/'


class AdminSiteMiddleware:
    """Block the entire site, including login and POSTs, before slash redirects and CSRF."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path_info == '/admin' or request.path_info.startswith('/admin/'):
            if RegistrationSettings.objects.filter(admin_enabled=False).exists():
                return HttpResponseNotFound()
        return self.get_response(request)


class SingleAccountSessionMiddleware:
    """Discard retired switcher credentials without changing the active login."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request.session.pop('switch_account_user_ids', None)
        request.session.pop('switch_account_auth_hashes', None)
        return self.get_response(request)


class UserPresenceMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        user = getattr(request, 'user', None)
        was_authenticated = bool(getattr(user, 'is_authenticated', False))
        is_presence_ping = request.path == PRESENCE_PING_PATH

        if was_authenticated:
            sync_stale_presence_statuses()
            if not is_presence_ping and not is_notification_poll(request):
                mark_user_seen(user)

        response = self.get_response(request)

        user = getattr(request, 'user', None)
        if not was_authenticated and getattr(user, 'is_authenticated', False):
            mark_user_seen(user, force=True)

        return response
