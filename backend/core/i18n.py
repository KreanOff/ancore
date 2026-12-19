"""Translate interface messages, never arbitrary application data."""
from functools import cache
import json
from pathlib import Path

from django.conf import settings
from django.utils import translation
from django.utils.cache import patch_vary_headers
from django.utils.functional import lazy


@cache
def english_messages():
    messages = {}
    for path in sorted(Path(__file__).with_name('translations').glob('*.json')):
        messages.update(json.loads(path.read_text(encoding='utf-8')))
    return messages


def t(source, /, **values):
    message = str(source)
    if translation.get_language() == 'en':
        message = english_messages().get(message, message)
    return message.format(**values) if values else message


# Form classes and model choices can be imported before a request has a language.
lazy_t = lazy(t, str)


def browser_language(request):
    code = request.COOKIES.get(settings.LANGUAGE_COOKIE_NAME)
    return code if code in dict(settings.LANGUAGES) else ''


def language_middleware(get_response):
    def middleware(request):
        # Read the authenticated account on each request, including in an existing session.
        code = getattr(request.user, 'preferred_language', '')
        if code not in dict(settings.LANGUAGES):
            code = browser_language(request)
        request.LANGUAGE_CODE = code or settings.LANGUAGE_CODE
        with translation.override(request.LANGUAGE_CODE):
            response = get_response(request)
            response.setdefault('Content-Language', request.LANGUAGE_CODE)
            patch_vary_headers(response, ('Cookie',))
            return response

    return middleware
