"""Trusted server console, Django admin switch and administrator protections."""
from concurrent.futures import ThreadPoolExecutor
from io import StringIO
import json
from threading import Barrier
from unittest.mock import patch

from django.contrib.auth import authenticate
from django.core.management import call_command
from django.db import DatabaseError, connections
from django.test import Client, TestCase, TransactionTestCase, override_settings
from django.urls import reverse

from .models import RegistrationSettings, User


PASSWORD = '  Złożone-hasło-57-test!  '
CREATE = {
    'action': 'create', 'email': 'new-admin@example.test', 'username': 'new-admin',
    'first_name': 'Łucja', 'last_name': 'Nowak', 'password': PASSWORD, 'confirmation': PASSWORD,
}


def request_admin(data):
    source = data if isinstance(data, str) else json.dumps(data)
    stdout, stderr = StringIO(), StringIO()
    try:
        call_command('server_admin', stdin=StringIO(source), stdout=stdout, stderr=stderr)
    except SystemExit as error:
        code = error.code
    else:
        code = 0
    return code, stdout.getvalue(), stderr.getvalue()


@override_settings(PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'])
class ServerAdminTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.flags, _ = RegistrationSettings.objects.get_or_create(pk=1)
        cls.admin = User.objects.create_superuser(
            username='operator', email='operator@example.test', password=PASSWORD,
            first_name='Jan', middle_name='Piotr', last_name='Kowalski',
        )

    def run_request(self, data, *, ok=True):
        code, stdout, stderr = request_admin(data)
        self.assertEqual(stderr, '')
        self.assertEqual(len(stdout.splitlines()), 1)
        payload = json.loads(stdout)
        self.assertEqual(code, 0 if ok else 1)
        self.assertIs(payload['ok'], ok)
        self.assertNotIn(PASSWORD, str(payload))
        self.assertNotIn(self.admin.password, str(payload))
        if not ok:
            self.assertEqual(set(payload), {'ok', 'error'})
            self.assertTrue(payload['error'])
        return payload

    @override_settings(DEBUG=True)
    def test_status_lists_only_staff_superusers_and_no_password_data(self):
        for username, flags in (
            ('ordinary', {}), ('staff', {'is_staff': True}), ('nonstaff', {'is_superuser': True}),
        ):
            User.objects.create_user(username=username, email=f'{username}@example.test', **flags)
        inactive = User.objects.create_superuser(
            username='inactive', email='inactive@example.test', password=None, is_active=False,
        )
        self.assertEqual(self.run_request({'action': 'status'}), {
            'ok': True, 'registration': True, 'admin_site': True, 'debug': True,
            'admins': [
                {'id': self.admin.pk, 'email': self.admin.email, 'username': 'operator',
                 'name': 'Jan Piotr Kowalski', 'active': True},
                {'id': inactive.pk, 'email': inactive.email, 'username': 'inactive', 'name': '', 'active': False},
            ],
        })

    def test_registration_and_admin_switches_are_independent_and_reversible(self):
        settings_url = reverse('admin:accounts_registrationsettings_change', args=[self.flags.pk])
        self.client.force_login(self.admin)
        self.assertNotContains(self.client.get(settings_url), 'admin_enabled')
        self.assertEqual(self.client.post(settings_url, {'admin_enabled': '', '_save': 'Zapisz'}).status_code, 302)
        response = self.run_request({'action': 'status'})
        self.assertFalse(response['registration'])
        self.assertTrue(response['admin_site'])
        self.assertEqual(Client().get(reverse('register')).status_code, 403)

        response = self.run_request({'action': 'admin_site', 'enabled': False})
        self.assertFalse(response['admin_site'])
        self.assertFalse(response['registration'])
        anonymous = Client(enforce_csrf_checks=True)
        for debug in (False, True):
            with self.settings(DEBUG=debug):
                for client in (anonymous, self.client):
                    for url in ('/admin', '/admin/', '/admin/login/', settings_url, '/admin/accounts/user/'):
                        with self.subTest(debug=debug, url=url, client=client):
                            self.assertEqual(client.get(url).status_code, 404)
                            self.assertEqual(client.post(url, {'enabled': 'on', '_save': 'Zapisz'}).status_code, 404)
        self.assertFalse(RegistrationSettings.is_enabled())
        self.assertEqual(anonymous.get(reverse('login')).status_code, 200)
        response = self.run_request({'action': 'registration', 'enabled': True})
        self.assertTrue(response['registration'])
        self.assertFalse(response['admin_site'])
        self.assertEqual(anonymous.get(reverse('register')).status_code, 200)
        self.assertEqual(anonymous.get('/admin/login/').status_code, 404)
        self.run_request({'action': 'admin_site', 'enabled': True})
        self.assertEqual(anonymous.get('/admin/login/').status_code, 200)
        self.assertEqual(self.client.get(settings_url).status_code, 200)

    def test_create_additional_admin_and_reset_password_without_changing_activation(self):
        self.run_request({'action': 'admin_site', 'enabled': False})
        result = self.run_request(CREATE)
        self.assertFalse(result['admin_site'])
        self.assertEqual(len(result['admins']), 2)
        user = User.objects.get(email=CREATE['email'])
        self.assertEqual(user.get_full_name(), 'Łucja Nowak')
        self.assertTrue(user.is_active and user.is_staff and user.is_superuser)
        self.assertEqual(authenticate(email=user.email, password=PASSWORD), user)
        self.run_request({'action': 'active', 'id': user.pk, 'enabled': False})
        new_password = 'Private-token-85-change!'
        result = self.run_request({
            'action': 'password', 'id': user.pk, 'password': new_password, 'confirmation': new_password,
        })
        self.assertNotIn(new_password, str(result))
        self.assertFalse(result['admins'][1]['active'])
        user.refresh_from_db()
        self.assertTrue(user.check_password(new_password))
        self.assertFalse(user.check_password(PASSWORD))
        self.run_request({'action': 'active', 'id': user.pk, 'enabled': True})
        self.assertEqual(authenticate(email=user.email, password=new_password), user)
        self.run_request({'action': 'active', 'id': self.admin.pk, 'enabled': False})

    def test_rejects_bad_identity_duplicate_accounts_and_weak_or_mismatched_passwords(self):
        ordinary = User.objects.create_user(username='ordinary', email='ordinary@example.test')
        before = list(User.objects.order_by('pk').values())
        for fields in (
            {'email': 'invalid'}, {'username': 'bad username'}, {'first_name': '  '}, {'last_name': ''},
            {'email': ordinary.email.upper()}, {'username': ordinary.username}, {'email': self.admin.email},
        ):
            self.run_request({**CREATE, **fields}, ok=False)
        for action in (CREATE, {'action': 'password', 'id': self.admin.pk}):
            for password, confirmation in ((PASSWORD, 'wrong'), ('123456789012', '123456789012'), ('abc', 'abc')):
                error = self.run_request({**action, 'password': password, 'confirmation': confirmation}, ok=False)
                self.assertNotIn(password, error['error'])
                self.assertNotIn(confirmation, error['error'])
        self.assertEqual(list(User.objects.order_by('pk').values()), before)

    def test_never_targets_other_users_or_disables_last_usable_administrator(self):
        for username, flags in (
            ('ordinary', {}), ('staff', {'is_staff': True}), ('nonstaff', {'is_superuser': True}),
        ):
            user = User.objects.create_user(username=username, email=f'{username}@example.test', password=PASSWORD, **flags)
            self.run_request({'action': 'active', 'id': user.pk, 'enabled': False}, ok=False)
            self.run_request({'action': 'password', 'id': user.pk, 'password': PASSWORD, 'confirmation': PASSWORD}, ok=False)
        for username, password, active in (('unusable', None, True), ('blank', None, True), ('inactive', PASSWORD, False)):
            user = User.objects.create_superuser(
                username=username, email=f'{username}@example.test', password=password, is_active=active,
            )
            if username == 'blank':
                User.objects.filter(pk=user.pk).update(password='')
        error = self.run_request({'action': 'active', 'id': self.admin.pk, 'enabled': False}, ok=False)
        self.assertIn('ostatniego', error['error'])
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.is_active)

    def test_rejects_malformed_or_ambiguous_requests_without_echoing_input(self):
        for data in (
            '', '[]', '{}{}', '{"action":"status","action":"registration","enabled":false}',
            {'action': []}, {'action': 'unknown'}, {'action': 'status', 'password': PASSWORD},
            {'action': 'registration', 'enabled': 'false'}, {'action': 'admin_site', 'enabled': 0},
            {'action': 'active', 'id': True, 'enabled': False}, {'action': 'active', 'id': -1, 'enabled': True},
            {**CREATE, 'confirmation': None}, {**CREATE, 'first_name': 'test\nname'},
            {**CREATE, 'password': 'x' * 4097, 'confirmation': 'x' * 4097}, ' ' * 131073 + '{"action":"status"}',
        ):
            self.run_request(data, ok=False)
        self.assertEqual(User.objects.count(), 1)
        self.flags.refresh_from_db()
        self.assertTrue(self.flags.enabled and self.flags.admin_enabled)

    def test_failed_status_read_rolls_back_write_and_hides_internal_errors(self):
        with patch('accounts.management.commands.server_admin.administrators', side_effect=DatabaseError(PASSWORD)):
            self.run_request({'action': 'registration', 'enabled': False}, ok=False)
        self.assertTrue(RegistrationSettings.is_enabled())


@override_settings(PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'])
class ConcurrentAdminTests(TransactionTestCase):
    def test_simultaneous_deactivation_cannot_disable_both_admins(self):
        admins = [
            User.objects.create_superuser(username=name, email=f'{name}@example.test', password=PASSWORD)
            for name in ('one', 'two')
        ]
        barrier = Barrier(2)

        def disable(user):
            try:
                barrier.wait(timeout=10)
                return request_admin({'action': 'active', 'id': user.pk, 'enabled': False})
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = sorted(pool.map(disable, admins))
        self.assertEqual([code for code, _, _ in results], [0, 1])
        self.assertIn('ostatniego', json.loads(results[1][1])['error'])
        self.assertEqual(User.objects.filter(is_active=True, is_staff=True, is_superuser=True).count(), 1)
