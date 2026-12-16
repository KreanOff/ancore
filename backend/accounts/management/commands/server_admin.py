"""Handle one trusted server console request. Credentials travel only on stdin."""
import json
import sys

from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import DatabaseError, transaction

from accounts.models import RegistrationSettings, User

from ..administrators import IDENTITY_FIELDS, administrators, create_administrator, usable_administrator


REQUEST_FIELDS = {
    'status': set(),
    'registration': {'enabled'},
    'admin_site': {'enabled'},
    'create': {*IDENTITY_FIELDS, 'password', 'confirmation'},
    'password': {'id', 'password', 'confirmation'},
    'active': {'id', 'enabled'},
}
MAX_REQUEST_SIZE = 128 * 1024


def unique_fields(pairs):
    data = dict(pairs)
    if len(data) != len(pairs):
        raise ValueError
    return data


def read_request(stream):
    raw = stream.read(MAX_REQUEST_SIZE + 1)
    if len(raw) > MAX_REQUEST_SIZE:
        raise ValueError
    data = json.loads(raw, object_pairs_hook=unique_fields)
    if not isinstance(data, dict) or not isinstance(data.get('action'), str):
        raise ValueError
    if data.keys() - {'action'} != REQUEST_FIELDS.get(data['action']):
        raise ValueError
    if 'enabled' in data and not isinstance(data['enabled'], bool):
        raise ValueError
    if 'id' in data and (type(data['id']) is not int or not 0 < data['id'] < 2**63):
        raise ValueError
    for key in data.keys() - {'action', 'id', 'enabled'}:
        value = data[key]
        if not isinstance(value, str) or len(value) > 4096 or any(char in value for char in '\r\n\x00'):
            raise ValueError
    if 'password' in data and data['password'] != data['confirmation']:
        raise CommandError('Podane hasła nie są identyczne.')
    return data


def set_active(user_id, enabled):
    # Lock the same rows in the same order even when two operators pick different accounts.
    users = administrators().select_for_update().order_by('pk').only('password', 'is_active')
    by_id = {user.pk: user for user in users}
    if user_id not in by_id:
        raise CommandError('Nie znaleziono administratora.')
    user = by_id.pop(user_id)
    if not enabled and usable_administrator(user) and not any(map(usable_administrator, by_id.values())):
        raise CommandError('Nie można wyłączyć ostatniego aktywnego administratora z hasłem.')
    user.is_active = enabled
    user.save(update_fields=['is_active'])


def set_password(user_id, password):
    try:
        user = administrators().select_for_update().get(pk=user_id)
        validate_password(password, user)
    except User.DoesNotExist as error:
        raise CommandError('Nie znaleziono administratora.') from error
    except ValidationError as error:
        raise CommandError('Hasło nie spełnia wymagań bezpieczeństwa.') from error
    user.set_password(password)
    user.save(update_fields=['password'])


@transaction.atomic
def process_request(data):
    action = data['action']
    if action in ('registration', 'admin_site'):
        field = 'enabled' if action == 'registration' else 'admin_enabled'
        RegistrationSettings.objects.update_or_create(pk=1, defaults={field: data['enabled']})
    elif action == 'create':
        identity = {field: data[field].strip() for field in IDENTITY_FIELDS}
        create_administrator(identity, data['password'])
    elif action == 'password':
        set_password(data['id'], data['password'])
    elif action == 'active':
        set_active(data['id'], data['enabled'])

    flags = RegistrationSettings.objects.first() or RegistrationSettings()
    users = administrators().order_by('pk').only('email', 'username', 'first_name', 'middle_name', 'last_name', 'is_active')
    return {
        'ok': True,
        'registration': flags.enabled,
        'admin_site': flags.admin_enabled,
        'debug': settings.DEBUG,
        'admins': [
            {'id': user.pk, 'email': user.email, 'username': user.username,
             'name': user.get_full_name(), 'active': user.is_active}
            for user in users
        ],
    }


class Command(BaseCommand):
    help = 'Obsługuje pojedyncze polecenie administratora serwera z wejścia JSON.'
    stealth_options = ('stdin',)
    requires_system_checks = []

    def handle(self, *args, **options):
        try:
            response = process_request(read_request(options.get('stdin', sys.stdin)))
        except CommandError as error:
            message = str(error)
        except (ValueError, RecursionError, OSError):
            message = 'Nieprawidłowe dane polecenia administratora.'
        except DatabaseError:
            message = 'Błąd bazy danych. Sprawdź połączenie i migracje.'
        else:
            return json.dumps(response)

        self.stdout.write(json.dumps({'ok': False, 'error': message}))
        raise SystemExit(1)
