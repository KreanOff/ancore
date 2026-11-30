from urllib.parse import urlencode

from django.contrib.auth import SESSION_KEY, get_user_model
from django.contrib.auth.models import Permission
from django.test import Client, TestCase
from django.urls import reverse

from workplaces.models import (
    Workplace,
    WorkplaceInviteLink,
    WorkplaceMembership,
    create_workplace_for_user,
)
from workplaces.services import scoped_workplace_app_path

from .models import RegistrationSettings


class RegistrationSettingsTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.registration, _ = RegistrationSettings.objects.get_or_create(pk=1)
        cls.password = 'Existing-account-test-84!'
        users = get_user_model().objects
        cls.owner = users.create_user(username='registration-owner', email='registration-owner@example.test')
        cls.existing = users.create_user(
            username='registration-existing', email='registration-existing@example.test', password=cls.password,
        )
        cls.staff = users.create_user(
            username='registration-staff', email='registration-staff@example.test', is_staff=True,
        )
        cls.workplace = create_workplace_for_user(cls.owner, 'Workspace z zaproszeniem')
        cls.invitation = WorkplaceInviteLink.objects.create(workplace=cls.workplace, role='member')
        cls.join_url = reverse('workplaces:join-link', args=[cls.invitation.token])
        cls.settings_url = reverse('admin:accounts_registrationsettings_change', args=[cls.registration.pk])
        cls.register_url = reverse('register')
        cls.signup = {
            'first_name': 'Anna',
            'last_name': 'Kowalska',
            'email': 'registration-new@example.test',
            'password1': 'New-account-test-86!',
            'password2': 'New-account-test-86!',
        }

    def account_api_url(self, page_url):
        return reverse('accounts-api') + '?' + urlencode({'url': page_url})

    def assert_signup_links(self, *, enabled):
        for page_url in (reverse('login'), self.join_url):
            with self.subTest(page_url=page_url, enabled=enabled):
                html = self.client.get(page_url)
                api = self.client.get(self.account_api_url(page_url))
                self.assertEqual(api.status_code, 200)
                self.assertEqual('register' in api.json()['data']['urls'], enabled)
                if enabled:
                    self.assertContains(html, f'href="{self.register_url}"')
                else:
                    self.assertNotContains(html, f'href="{self.register_url}"')

    def test_admin_can_close_and_reopen_registration(self):
        permission = Permission.objects.get(
            content_type__app_label='accounts', codename='change_registrationsettings',
        )
        self.staff.user_permissions.add(permission)
        admin_client = Client()
        admin_client.force_login(self.staff)
        self.assertContains(admin_client.get(reverse('admin:accounts_registrationsettings_changelist')), self.settings_url)
        self.assert_signup_links(enabled=True)

        self.assertEqual(admin_client.post(self.settings_url, {'_save': 'Zapisz'}).status_code, 302)
        self.registration.refresh_from_db()
        self.assertFalse(self.registration.enabled)
        self.assert_signup_links(enabled=False)

        message = 'Rejestracja nowych kont jest obecnie wyłączona.'
        for response in (
            self.client.get(self.register_url),
            self.client.post(self.register_url, self.signup),
        ):
            self.assertContains(response, message, status_code=403)
            self.assertNotContains(response, 'name="password1"', status_code=403)
        api_url = self.account_api_url(self.register_url)
        for response in (
            self.client.get(api_url),
            self.client.post(api_url, self.signup, content_type='application/json'),
        ):
            self.assertEqual(response.status_code, 403)
            self.assertEqual(response.json()['message'], message)
        self.assertFalse(get_user_model().objects.filter(email=self.signup['email']).exists())
        self.assertNotIn(SESSION_KEY, self.client.session)

        self.assertEqual(admin_client.post(self.settings_url, {'enabled': 'on', '_save': 'Zapisz'}).status_code, 302)
        self.registration.refresh_from_db()
        self.assertTrue(self.registration.enabled)
        self.assert_signup_links(enabled=True)
        self.assertEqual(self.client.post(api_url, self.signup, content_type='application/json').json(),
                         {'redirect': self.join_url})
        account = get_user_model().objects.get(email=self.signup['email'])
        self.assertEqual(self.client.session[SESSION_KEY], str(account.pk))

    def test_only_authorized_staff_can_edit_and_admin_cannot_add_or_delete_setting(self):
        WorkplaceMembership.objects.create(workplace=self.workplace, user=self.existing, role='admin')
        for user, status in ((self.staff, 403), (self.existing, 302)):
            with self.subTest(user=user.username):
                self.client.force_login(user)
                self.assertEqual(self.client.post(self.settings_url, {}).status_code, status)
                self.registration.refresh_from_db()
                self.assertTrue(self.registration.enabled)

        admin = get_user_model().objects.create_superuser(
            username='registration-admin', email='registration-admin@example.test', password=self.password,
        )
        self.client.force_login(admin)
        self.assertEqual(self.client.post(reverse('admin:accounts_registrationsettings_add'), {}).status_code, 403)
        self.assertEqual(self.client.post(
            reverse('admin:accounts_registrationsettings_delete', args=[self.registration.pk]), {'post': 'yes'},
        ).status_code, 403)
        self.registration.refresh_from_db()
        self.assertTrue(self.registration.enabled)

    def test_existing_account_can_log_in_accept_invitation_and_create_workspace(self):
        self.registration.enabled = False
        self.registration.save(update_fields=['enabled'])
        self.client.get(self.join_url)

        response = self.client.post(reverse('login'), {'username': self.existing.email, 'password': self.password})
        self.assertRedirects(response, self.join_url, fetch_redirect_response=False)
        response = self.client.post(self.join_url)
        self.assertRedirects(response, scoped_workplace_app_path(self.workplace, 'for-you'), fetch_redirect_response=False)
        self.assertTrue(WorkplaceMembership.objects.filter(workplace=self.workplace, user=self.existing).exists())

        response = self.client.post(reverse('register_workspace'), {'name': 'Mój Workspace', 'create_another': '1'})
        workplace = Workplace.objects.get(owner=self.existing, name='Mój Workspace')
        self.assertRedirects(response, scoped_workplace_app_path(workplace, 'for-you'), fetch_redirect_response=False)
