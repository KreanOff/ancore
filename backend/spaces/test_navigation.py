from .testing import make_space
from django.contrib.auth import get_user_model
from django.test import Client, TestCase
from django.utils.html import escape

from .models import SpaceMembership
from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import scoped_workplace_app_path


class SpaceNavigationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.owner = get_user_model().objects.create_user(username='space-nav-owner', email='space-nav-owner@example.test')
        cls.member = get_user_model().objects.create_user(username='space-nav-member', email='space-nav-member@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Nawigacja')
        WorkplaceMembership.objects.create(workplace=cls.workspace, user=cls.member)
        cls.first = make_space(user=cls.owner, workplace=cls.workspace, name='Pierwsza')
        cls.second = make_space(user=cls.owner, workplace=cls.workspace, name='Druga')
        cls.private = make_space(user=cls.owner, workplace=cls.workspace, name='Prywatna', visibility='private', private_owner=cls.owner)
        cls.other_workspace = create_workplace_for_user(cls.owner, 'Inny Workspace')
        cls.foreign = make_space(user=cls.owner, workplace=cls.other_workspace, name='Obca')

    def setUp(self):
        self.login(self.owner)

    def login(self, user):
        self.client.force_login(user)
        session = self.client.session
        session['active_workplace_id'] = self.workspace.pk
        session.save()

    def url(self, project=None, suffix=''):
        return scoped_workplace_app_path(self.workspace, 'space', f'{project.slug}/{suffix}') if project else scoped_workplace_app_path(self.workspace, 'spaces', suffix)

    def project_ids(self, response, group):
        return [space.pk for space in response.context[f'navigation_{group}_spaces']]

    def test_visits_move_space_to_top_immediately_in_plain_and_scoped_routes(self):
        for url in [f'/space/{self.first.slug}/', self.url(self.second), self.url(self.first, '?view=list')]:
            response = self.client.get(url)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(self.project_ids(response, 'recent')[0], response.context['space'].pk)
        response = self.client.get(self.url())
        self.assertEqual(self.project_ids(response, 'recent')[:2], [self.first.pk, self.second.pk])

    def test_personal_starred_group_and_limit_have_no_duplicates(self):
        self.first.favorited_by.add(self.owner)
        for number in range(8):
            make_space(user=self.owner, workplace=self.workspace, name=f'Dodatkowa {number}')
        self.client.get(self.url(self.first))
        response = self.client.get(self.url())
        self.assertEqual(self.project_ids(response, 'starred'), [self.first.pk])
        self.assertNotIn(self.first.pk, self.project_ids(response, 'recent'))
        self.assertEqual(len(response.context['navigation_spaces']), 6)
        self.login(self.member)
        self.assertEqual(self.project_ids(self.client.get(self.url()), 'starred'), [])

    def test_history_and_favorites_recheck_access_and_workspace(self):
        self.login(self.member)
        self.first.favorited_by.add(self.member)
        self.client.get(self.url(self.second))
        self.second.visibility, self.second.private_owner = 'private', self.owner
        self.second.save()
        self.first.visibility, self.first.private_owner = 'private', self.owner
        self.first.save()
        self.foreign.favorited_by.add(self.member)
        response = self.client.get(self.url())
        self.assertEqual(response.context['navigation_spaces'], [])
        self.assertNotContains(response, 'id="sidebar-spaces-recent-title"')
        self.assertNotContains(response, 'id="sidebar-spaces-starred-title"')
        self.assertContains(response, 'Więcej przestrzeni')
        self.assertEqual(self.client.post(self.url(self.first, 'favorite/'), HTTP_X_SPACE_NAVIGATION='true').status_code, 404)

    def test_menu_actions_follow_project_management_roles(self):
        SpaceMembership.objects.create(space=self.private, user=self.member, role='observer')
        self.login(self.member)
        response = self.client.get(self.url())
        self.assertNotContains(response, '>Dodaj osoby</span>')
        self.assertContains(response, 'Ustawienia przestrzeni</span>')
        self.assertEqual(self.client.get(self.url(self.private, 'members/')).status_code, 403)
        self.assertEqual(self.client.get(self.url(self.private, '?view=settings')).status_code, 200)
        SpaceMembership.objects.filter(space=self.private, user=self.member).update(role='admin')
        self.assertNotContains(self.client.get(self.url()), '>Dodaj osoby</span>')
        self.assertEqual(self.client.get(self.url(self.private, 'members/')).status_code, 200)
        SpaceMembership.objects.filter(space=self.private, user=self.member).delete()
        self.assertNotContains(self.client.get(self.url()), 'Prywatna')

    def test_header_actions_offer_personal_star_on_space_and_tags(self):
        self.private.favorited_by.add(self.owner)
        SpaceMembership.objects.create(space=self.private, user=self.member, role='observer')
        self.login(self.member)
        api = scoped_workplace_app_path(self.workspace, 'api', 'v1/page/')
        menu_id = f'space-header-actions-{self.private.pk}'
        favorite_url = self.url(self.private, 'favorite/')
        settings_url = scoped_workplace_app_path(self.workspace, 'settings', query_string=f'section=spaces&space={self.private.slug}')
        for path, kind, favorite in (
            (f'/space/{self.private.slug}/', 'space-detail', False),
            (self.url(self.private, '?view=tags'), 'space-tags', True),
        ):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertContains(response, f'popovertarget="{menu_id}"')
                header = response.content.decode().split(f'id="{menu_id}"', 1)[1].split('</header>', 1)[0]
                self.assertIn(f'action="{favorite_url}"', header)
                self.assertIn(f'href="{escape(settings_url)}"', header)
                self.assertIn(f'aria-pressed="{str(favorite).lower()}"', header)
                tabs = header.split('aria-label="Widoki przestrzeni"', 1)[1].split('</nav>', 1)[0]
                self.assertNotIn(f'href="{escape(settings_url)}"', tabs)
                page = self.client.get(api, {'url': path}).json()
                self.assertEqual(page['type'], kind)
                self.assertNotIn('settings', [tab['key'] for tab in page['data']['navigation']])
                self.assertIs(page['data']['space']['favorite'], favorite)
                self.assertEqual(page['data']['space']['favorite_url'], favorite_url)
                self.assertEqual(page['data']['space']['settings_url'], settings_url)
                self.assertFalse(page['data']['can_edit'])
                if favorite:
                    result = self.client.post(api, {'next': path}, QUERY_STRING=f'url={favorite_url}')
                    self.assertEqual(result.json(), {'redirect': path, 'favorite': False})
                else:
                    result = self.client.post(favorite_url, {'next': path})
                    self.assertRedirects(result, path, fetch_redirect_response=False)
        self.assertNotContains(self.client.get(settings_url), f'popovertarget="{menu_id}"')
        self.assertTrue(self.private.favorited_by.filter(pk=self.owner.pk).exists())
        self.assertFalse(self.private.favorited_by.filter(pk=self.member.pk).exists())

    def test_favorite_ajax_updates_same_personal_relation_and_groups(self):
        self.login(self.member)
        url = self.url(self.first, 'favorite/')
        response = self.client.post(url, HTTP_X_SPACE_NAVIGATION='true')
        self.assertEqual(response.json(), {'saved': True})
        self.assertTrue(self.first.favorited_by.filter(pk=self.member.pk).exists())
        self.assertFalse(self.first.favorited_by.filter(pk=self.owner.pk).exists())
        self.assertEqual(self.project_ids(self.client.get(self.url()), 'starred'), [self.first.pk])
        self.client.post(url, HTTP_X_SPACE_NAVIGATION='true')
        self.assertEqual(self.project_ids(self.client.get(self.url()), 'starred'), [])
        self.assertEqual(self.client.get(url).status_code, 405)

    def test_favorite_csrf_and_safe_return_without_javascript(self):
        secure = Client(enforce_csrf_checks=True)
        secure.force_login(self.owner)
        session = secure.session
        session['active_workplace_id'] = self.workspace.pk
        session.save()
        self.assertEqual(secure.post(self.url(self.first, 'favorite/'), HTTP_X_SPACE_NAVIGATION='true').status_code, 403)
        target = self.url(self.first, '?view=board')
        response = self.client.post(self.url(self.first, 'favorite/'), {'next': target})
        self.assertRedirects(response, target, fetch_redirect_response=False)
        for target in ['https://example.com/', '//example.com/']:
            response = self.client.post(self.url(self.first, 'favorite/'), {'next': target})
            self.assertRedirects(response, self.url(), fetch_redirect_response=False)
