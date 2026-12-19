"""Language preference, shared messages and page data across the two renderers."""
import json
from pathlib import Path
from string import Formatter

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import Client, SimpleTestCase, TestCase, override_settings
from django.urls import reverse
from django.utils.translation import override

from core.i18n import lazy_t, t
from spaces.testing import make_space
from workplaces.models import create_workplace_for_user
from workplaces.services import scoped_workplace_app_path


class CatalogueTests(SimpleTestCase):
    def test_catalogue_placeholders_are_consistent_and_keys_are_unique(self):
        def fields(text):
            return sorted(name for _, name, _, _ in Formatter().parse(text) if name is not None)

        keys = set()
        for path in Path(__file__).with_name('translations').glob('*.json'):
            for source, translation in json.loads(path.read_text(encoding='utf-8'), object_pairs_hook=list):
                with self.subTest(path=path.name, source=source):
                    self.assertTrue(translation.strip())
                    self.assertNotIn(source, keys)
                    self.assertEqual(fields(source), fields(translation))
                keys.add(source)

    def test_labels_are_lazy_and_values_are_interpolated_only_once(self):
        label = lazy_t('Zapisz')
        for code, text in [('pl', 'Zapisz'), ('en', 'Save'), ('pl', 'Zapisz')]:
            with override(code):
                self.assertEqual(str(label), text)
                self.assertEqual(t('Ancore'), 'Ancore')
                self.assertTrue(t('Profil użytkownika: {name}', name='Zapisz {name}').endswith('Zapisz {name}'))


class LanguagePreferenceTests(TestCase):
    def assert_language_menu(self, response, current):
        self.assertContains(response, '<details class="tasks-filter-dropdown language-picker">', count=1)
        for code, name in [('pl', 'Polski'), ('en', 'English')]:
            selected = ' class="is-selected" aria-current="true" disabled' if code == current else ''
            option = f'<button type="submit" name="language" value="{code}" lang="{code}"{selected}>'
            self.assertContains(response, option, count=1)
            content = response.content.decode().split(option, 1)[1].split('</button>', 1)[0]
            self.assertEqual(content.split('<', 1)[0].strip(), name)
            self.assertEqual('#circle-check' in content, code == current)

    def test_only_valid_csrf_protected_posts_set_a_persistent_language(self):
        client = Client(enforce_csrf_checks=True)
        page = reverse('login')
        switch = reverse('change_language')
        initial = client.get(page, HTTP_ACCEPT_LANGUAGE='en-GB')
        self.assertContains(initial, '<html lang="pl"')
        self.assertContains(initial, 'Witaj ponownie')
        self.assert_language_menu(initial, 'pl')
        self.assertNotContains(initial, '/frontend/english-')
        self.assertEqual(client.get(switch).status_code, 405)
        self.assertEqual(client.post(switch, {'language': 'en'}).status_code, 403)
        token = client.cookies[settings.CSRF_COOKIE_NAME].value
        invalid = client.post(switch, {'language': 'fr', 'csrfmiddlewaretoken': token})
        self.assertEqual(invalid.status_code, 400)
        self.assertNotIn(settings.LANGUAGE_COOKIE_NAME, client.cookies)
        response = client.post(switch, {'language': 'en', 'csrfmiddlewaretoken': token, 'next': page})
        self.assertRedirects(response, page, fetch_redirect_response=False)
        cookie = response.cookies[settings.LANGUAGE_COOKIE_NAME]
        self.assertEqual(cookie.value, 'en')
        self.assertEqual(cookie['max-age'], settings.LANGUAGE_COOKIE_AGE)
        self.assertTrue(cookie['httponly'])
        english = client.get(page)
        self.assertEqual(english['Content-Language'], 'en')
        self.assertIn('Cookie', english['Vary'])
        self.assertContains(english, '<html lang="en"')
        self.assertContains(english, 'Welcome back')
        self.assertContains(english, '/frontend/english-')
        self.assert_language_menu(english, 'en')
        self.assertContains(self.client.get(page), 'Witaj ponownie')
        failure = client.post(reverse('accounts-api') + '?url=' + page,
                              {'csrfmiddlewaretoken': token})
        self.assertContains(failure, 'This field is required.', status_code=400)
        back = client.post(switch, {'language': 'pl', 'csrfmiddlewaretoken': token,
                                    'next': 'https://other.example.test/path/'})
        self.assertEqual(back['Location'], '/')
        self.assertContains(client.get(page), 'Witaj ponownie')

    @override_settings(DEBUG=False)
    def test_errors_and_invalid_cookies(self):
        self.client.cookies[settings.LANGUAGE_COOKIE_NAME] = 'en'
        self.assertContains(self.client.get('/missing-page/'), 'Page not found', status_code=404)
        self.assertEqual(self.client.get(reverse('react-page')).json()['message'],
                         'Your session has expired. Sign in again.')
        self.client.cookies[settings.LANGUAGE_COOKIE_NAME] = 'unknown'
        self.assertContains(self.client.get('/missing-page/'), 'Nie znaleziono strony', status_code=404)

    def test_account_language_follows_login_and_existing_sessions_on_other_devices(self):
        password = 'account-language-test-63!'
        user = get_user_model().objects.create_user(
            username='@devices', email='devices@example.test', password=password,
        )
        switch = reverse('change_language')
        profile = reverse('profile')
        self.client.force_login(user)
        self.client.post(switch, {'language': 'en', 'next': profile})
        user.refresh_from_db()
        self.assertEqual(user.preferred_language, 'en')
        self.assertNotIn(settings.LANGUAGE_COOKIE_NAME, self.client.cookies)

        phone = Client()
        phone.post(switch, {'language': 'pl'})
        login = phone.post(reverse('accounts-api') + '?url=' + reverse('login'), {
            'username': user.email, 'password': password,
        })
        picker = phone.get(login.json()['redirect'])
        self.assertEqual(picker['Content-Language'], 'en')
        self.assert_language_menu(picker, 'en')
        self.assertEqual(phone.cookies[settings.LANGUAGE_COOKIE_NAME].value, 'pl')

        phone.post(switch, {'language': 'pl'})
        self.client.cookies[settings.LANGUAGE_COOKIE_NAME] = 'en'
        self.assert_language_menu(self.client.get(profile), 'pl')
        self.assertEqual(self.client.get(reverse('accounts-api'), {'url': profile})['Content-Language'], 'pl')
        user.refresh_from_db()
        self.assertEqual(user.preferred_language, 'pl')

    def test_login_imports_a_browser_choice_only_once_and_only_after_authentication(self):
        password = 'account-choice-test-72!'
        user = get_user_model().objects.create_user(
            username='@older', email='older@example.test', password=password,
        )
        self.client.post(reverse('change_language'), {'language': 'en'})
        self.client.post(reverse('login'), {'username': user.email, 'password': 'wrong'})
        user.refresh_from_db()
        self.assertEqual(user.preferred_language, '')
        for choice in ('en', 'pl'):
            with self.subTest(choice=choice):
                self.client.cookies[settings.LANGUAGE_COOKIE_NAME] = choice
                self.client.post(reverse('login'), {'username': user.email, 'password': password})
                user.refresh_from_db()
                self.assertEqual(user.preferred_language, 'en')
                self.assert_language_menu(self.client.get(reverse('profile')), 'en')
                self.client.logout()

    def test_registration_keeps_the_language_on_a_new_device(self):
        self.client.post(reverse('change_language'), {'language': 'en'})
        password = 'new-account-language-19!'
        response = self.client.post(reverse('accounts-api') + '?url=' + reverse('register'), {
            'first_name': 'Anna', 'last_name': 'Nowak', 'email': 'new-language@example.test',
            'password1': password, 'password2': password,
        })
        self.assertEqual(response.json()['redirect'], reverse('register_workspace'))
        user = get_user_model().objects.get(email='new-language@example.test')
        self.assertEqual(user.preferred_language, 'en')
        other = Client()
        other.force_login(user)
        self.assert_language_menu(other.get(reverse('register_workspace')), 'en')

    def test_only_the_signed_in_account_can_change_its_own_language(self):
        users = get_user_model().objects
        first = users.create_user(username='@first', email='first@example.test', preferred_language='pl')
        other = users.create_user(username='@other', email='other@example.test', preferred_language='pl')
        device = Client(enforce_csrf_checks=True)
        device.force_login(first)
        switch = reverse('change_language')
        self.assertEqual(device.post(switch, {'language': 'en'}).status_code, 403)
        device.get(reverse('profile'))
        token = device.cookies[settings.CSRF_COOKIE_NAME].value
        self.assertEqual(device.post(switch, {'language': 'fr', 'csrfmiddlewaretoken': token}).status_code, 400)
        first.refresh_from_db()
        self.assertEqual(first.preferred_language, 'pl')
        device.post(switch, {'language': 'en', 'user_id': other.pk, 'csrfmiddlewaretoken': token})
        self.assert_language_menu(device.get(reverse('profile')), 'en')
        device.logout()
        device.force_login(other)
        self.assert_language_menu(device.get(reverse('profile')), 'pl')
        other.refresh_from_db()
        self.assertEqual(other.preferred_language, 'pl')

    def test_workspace_shell_forms_and_user_content_after_switching(self):
        user = get_user_model().objects.create_user(username='@language', email='language@example.test',
                                                   first_name='Zapisz', bio='Dla ciebie')
        workspace = create_workplace_for_user(user, 'Kalendarz')
        make_space(user=user, workplace=workspace, name='Dokumenty', visibility='public')
        self.client.force_login(user)
        target = scoped_workplace_app_path(workspace, 'settings')
        api = scoped_workplace_app_path(workspace, 'api', 'v1/navigation/')
        builds = []
        for code, title, action, field in (('en', 'Spaces', 'Application language', 'First name'),
                                            ('pl', 'Przestrzenie', 'Język aplikacji', 'Imię')):
            response = self.client.post(reverse('change_language'), {'language': code, 'next': target})
            self.assertRedirects(response, target, fetch_redirect_response=False)
            settings_page = self.client.get(target)
            self.assertContains(settings_page, action)
            self.assert_language_menu(settings_page, code)
            self.assert_language_menu(self.client.get(reverse('profile')), code)
            payload = self.client.get(api, {'url': target}).json()
            shell = payload['shell']
            builds.append(shell['build_id'])
            self.assertEqual(shell['profile']['name'], 'Zapisz')
            self.assertEqual(shell['workplaces'][0]['name'], 'Kalendarz')
            self.assertIn(title, [group['label'] for group in shell['collections']])
            listing = self.client.get(scoped_workplace_app_path(workspace, 'api', 'v1/page/'), {
                'url': scoped_workplace_app_path(workspace, 'spaces'),
            }).json()
            self.assertEqual(listing['title'], title)
            self.assertIn('Dokumenty', json.dumps(listing['data']))
            profile = self.client.get(reverse('accounts-api'), {'url': reverse('profile')}).json()['data']
            self.assertEqual(profile['user']['bio'], 'Dla ciebie')
            first = next(item for item in profile['form']['fields'] if item['name'] == 'first_name')
            self.assertEqual(first['label'], field)
            self.assertEqual(first['value'], 'Zapisz')
        self.assertNotEqual(*builds)
