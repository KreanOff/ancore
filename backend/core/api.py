"""Session-authenticated JSON endpoints for the incrementally migrated UI."""
import json
from functools import wraps

from core.i18n import t
from django.core.exceptions import PermissionDenied
from django.http import Http404, JsonResponse, QueryDict
from django.urls import reverse


def is_api_request(request):
    return '/api/v1/' in request.path_info


def is_notification_poll(request):
    """Recognize the passive badge refresh before the page API delegates the GET."""
    if request.method != 'GET' or not request.META.get('QUERY_STRING'):
        return False
    if request.path_info.endswith('/api/v1/page/'):
        path, _, query = request.GET.get('url', '').partition('#')[0].partition('?')
        return path == reverse('notifications') and QueryDict(query).get('summary') == '1'
    return request.GET.get('summary') == '1' and request.path_info == reverse('notifications')


def api_error(message, status, **extra):
    response = JsonResponse({'message': message, **extra}, status=status)
    response['Cache-Control'] = 'no-store'
    return response


def api_view(methods):
    def decorate(view):
        @wraps(view)
        def wrapped(request, *args, **kwargs):
            if not request.user.is_authenticated:
                return api_error(t('Sesja wygasła. Zaloguj się ponownie.'), 401)
            if request.method not in methods:
                response = api_error(t('Ta metoda żądania nie jest obsługiwana.'), 405)
                response['Allow'] = ', '.join(methods)
                return response
            try:
                response = view(request, *args, **kwargs)
            except Http404:
                response = api_error(t('Nie znaleziono elementu.'), 404)
            except PermissionDenied:
                response = api_error(t('Nie masz dostępu do tych danych.'), 403)
            response['Cache-Control'] = 'no-store'
            return response
        return wrapped
    return decorate


def json_object(request):
    if request.content_type != 'application/json':
        raise ValueError(t('Wyślij dane w formacie JSON.'))
    try:
        data = json.loads(request.body)
    except (ValueError, UnicodeDecodeError) as error:
        raise ValueError(t('Nieprawidłowe dane JSON.')) from error
    if not isinstance(data, dict) or any(isinstance(value, (dict, list)) for value in data.values()):
        raise ValueError(t('Oczekiwano obiektu z wartościami pól formularza.'))
    return {key: '' if value is None else value for key, value in data.items()}
