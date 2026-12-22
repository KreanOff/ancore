from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier
from urllib.parse import urlencode

from django.contrib.auth import get_user_model
from django.db import close_old_connections
from django.templatetags.static import static
from django.test import Client, TestCase, TransactionTestCase
from django.urls import reverse
from django.utils import timezone
from django.utils.html import escape

from dashboard.models import Dashboard, SavedTaskFilter
from documents.models import DocumentLibrary
from spaces.models import Space, SpaceConfiguration
from workplaces.models import Workplace, WorkplaceInviteLink, WorkplaceMembership
from workplaces.services import scoped_workplace_app_path, workplace_settings_url
from workplaces.sharing import sharing_url


class ResourceSharingTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        def account(name):
            return get_user_model().objects.create_user(
                username=name, email=f'{name}@example.test', password='sharing-test-password',
            )

        cls.owner = account('sharing-owner')
        cls.member = account('sharing-member')
        cls.recipient = account('sharing-recipient')
        cls.outside = account('sharing-outside')
        cls.workplace = Workplace.objects.create(owner=cls.owner, name='Workspace do testów dostępu')
        cls.other = Workplace.objects.create(owner=cls.owner, name='Osobny Workspace')
        WorkplaceMembership.objects.bulk_create([
            WorkplaceMembership(workplace=cls.workplace, user=cls.member, role='member'),
            WorkplaceMembership(workplace=cls.workplace, user=cls.recipient, role='member'),
            WorkplaceMembership(workplace=cls.other, user=cls.outside, role='member'),
        ])
        common = {'workplace': cls.workplace, 'owner': cls.owner, 'created_by': cls.owner}
        cls.space = Space.objects.create(
            name='Przestrzeń testowa', user=cls.owner, workplace=cls.workplace, visibility='private',
            private_owner=cls.owner, configuration=SpaceConfiguration.objects.create(workplace=cls.workplace, name='Proces'),
        )
        cls.library = DocumentLibrary.objects.create(name='Dysk testowy', visibility='private', **common)
        cls.dashboard = Dashboard.objects.create(name='Pulpit testowy', **common)
        cls.saved_filter = SavedTaskFilter.objects.create(name='Filtr testowy', **common)
        cls.targets = {'spaces': cls.space, 'documents': cls.library, 'dashboards': cls.dashboard, 'filters': cls.saved_filter}

    def setUp(self):
        self.client.force_login(self.owner)
        self.api = scoped_workplace_app_path(self.workplace, 'api', 'v1/page/')

    def action(self, kind, item, name, *args):
        return reverse(f'workplaces:resource-{name}', args=[self.workplace.slug, kind, item.pk, *args])

    def create_link(self, kind, item, **fields):
        response = self.client.post(self.action(kind, item, 'link-create'), {
            'role': 'observer', 'days': 7, 'max_uses': 3, **fields,
        })
        self.assertRedirects(response, sharing_url(self.workplace, kind, item.pk, 'links'))
        return item.invite_links.latest('pk')

    def test_space_sidebar_preserves_order_between_settings_and_sharing(self):
        settings_url = workplace_settings_url(self.workplace, f'section=spaces&space={self.space.slug}')
        members_url = sharing_url(self.workplace, 'spaces', self.space.pk)
        links_url = sharing_url(self.workplace, 'spaces', self.space.pk, 'links')
        navigation_url = scoped_workplace_app_path(self.workplace, 'api', 'v1/navigation/')
        owner_order = ['main', 'members', 'links', 'types', 'categories', 'groups', 'statuses']
        self.space.memberships.create(user=self.member, role='observer')

        for actor, expected_order, pages in (
            (self.owner, owner_order, [(settings_url, 'main'), (members_url, 'members'), (links_url, 'links')]),
            (self.member, ['main', 'members'], [(settings_url, 'main'), (members_url, 'members')]),
        ):
            self.client.force_login(actor)
            for url, tab in pages:
                with self.subTest(actor=actor.username, tab=tab):
                    menu = 'space_settings' if tab == 'main' else 'resource_sharing'
                    page = self.client.get(url)
                    self.assertEqual(page.status_code, 200)
                    nav = self.client.get(navigation_url, {'url': url})
                    self.assertEqual(nav.status_code, 200)
                    for sidebar in (page.context[f'{menu}_sidebar'], nav.json()['shell'][menu]):
                        self.assertEqual([item['key'] for item in sidebar['links']], expected_order)
                        self.assertEqual(sidebar['tab'], tab)

    def test_member_selection_toolbar_keeps_read_only_access(self):
        self.space.memberships.create(user=self.member, role='observer')
        url = sharing_url(self.workplace, 'spaces', self.space.pk)
        for actor in (self.owner, self.member):
            with self.subTest(actor=actor.username):
                self.client.force_login(actor)
                page = self.client.get(url)
                self.assertContains(page, 'app-toolbar--switch-on-selection')
                toolbar = page.content.decode().split('app-toolbar--switch-on-selection', 1)[1]
                toolbar = toolbar.split('data-team-selection', 1)[0]
                self.assertLess(toolbar.index('data-toolbar-selection-count'), toolbar.index('data-toolbar-selection-actions'))
                self.assertIn('title="Zmień rolę" disabled', toolbar)
                self.assertIn('title="Usuń dostęp wybranych osób" disabled', toolbar)
                self.assertEqual('data-toolbar-normal-actions' in toolbar, actor == self.owner)
                if actor == self.member:
                    self.assertNotContains(page, 'data-workplace-member-url=')

    def test_inherited_access_pages_in_sharing_and_native_settings(self):
        users = get_user_model().objects.bulk_create([
            get_user_model()(username=f'guest-{i:02}', email=f'guest-{i:02}@example.test')
            for i in range(52)
        ])
        WorkplaceMembership.objects.bulk_create([
            WorkplaceMembership(user=user, workplace=self.workplace) for user in users
        ])
        Space.objects.filter(pk=self.space.pk).update(visibility='public', private_owner=None)
        Dashboard.objects.filter(pk=self.dashboard.pk).update(visibility='workspace')
        SavedTaskFilter.objects.filter(pk=self.saved_filter.pk).update(visibility='workspace')
        for section in (
            f'section=spaces&space={self.space.slug}&tab=members',
            f'section=filters&filter={self.saved_filter.pk}&tab=members',
            f'section=pulpits&pulpit={self.dashboard.slug}&tab=access',
        ):
            with self.subTest(section=section):
                url = workplace_settings_url(self.workplace, section + '&members_q=guest-&members_sort=name')
                self.assertContains(self.client.get(url), 'data-settings-member-role=', count=50)
                second = self.client.get(url + '&members_page=2')
                self.assertContains(second, 'data-settings-member-role=', count=2)
                self.assertContains(second, 'data-local-directory-choice="name" aria-pressed="true"')
                self.assertContains(second, 'aria-label="Poprzednia strona"')

        url = sharing_url(self.workplace, 'spaces', self.space.pk) + '?members_role=observer&members_page=2'
        team = self.client.get(self.api, {'url': url}).json()['data']['team']
        self.assertEqual(len(team['members']), 4)
        self.assertEqual(team['members_pagination']['count'], 54)
        self.assertTrue(all(not row['change_url'] for row in team['members']))
        self.assertNotIn(self.outside.email, str(team))

    def test_resource_sharing_keeps_the_settings_directory_context(self):
        cases = (
            ('filters', 'filters', 'filter', self.saved_filter.pk, 'filter_settings', 'members',
             {'q': 'testowy', 'filter_visibility': 'private', 'sort': '-name', 'page': '2'}),
            ('dashboards', 'pulpits', 'pulpit', self.dashboard.slug, 'pulpit_settings', 'access',
             {'q': 'testowy', 'visibility': 'private', 'sort': '-name', 'page': '2'}),
            ('documents', 'drives', 'drive', self.library.pk, 'drive_settings', 'members',
             {'q': 'testowy', 'page': '2', 'visibility': 'private', 'sort': 'name_desc'}),
        )
        navigation = scoped_workplace_app_path(self.workplace, 'api', 'v1/navigation/')
        for kind, section, object_key, identifier, sidebar, members_key, filters in cases:
            with self.subTest(kind=kind):
                item = self.targets[kind]
                parent = workplace_settings_url(self.workplace, urlencode({'section': section, **filters}))
                settings = workplace_settings_url(
                    self.workplace, urlencode({'section': section, object_key: identifier, **filters}),
                )
                native = self.client.get(settings)
                self.assertEqual(native.status_code, 200)
                links = {item['key']: item['url'] for item in native.context[f'{sidebar}_sidebar']['links']}
                members_page = self.client.get(links[members_key])
                self.assertEqual(members_page.status_code, 200)
                self.assertEqual(members_page.context['settings_parent_url'], parent)
                self.assertContains(members_page, f'href="{escape(parent)}"')

                query = '?' + urlencode({'return_to': 'settings', **filters})
                members_url = sharing_url(self.workplace, kind, item.pk)
                links_url = sharing_url(self.workplace, kind, item.pk, 'links')
                self.assertEqual(links[members_key], members_url + query)
                self.assertEqual(links['links'], links_url + query)
                for endpoint in [reverse('react-navigation'), navigation]:
                    with self.subTest(endpoint=endpoint):
                        payload = self.client.get(endpoint, {'url': settings}, follow=True).json()
                        react_links = {item['key']: item['url'] for item in payload['shell'][sidebar]['links']}
                        self.assertEqual(react_links, links)
                        sharing = self.client.get(endpoint, {'url': links['links']}, follow=True).json()
                        self.assertEqual(sharing['shell']['settings_back']['url'], parent)
                        self.assertEqual(sharing['page']['data']['members_url'], members_url + query)
                        self.assertEqual(sharing['page']['data']['settings_url'], settings)

                links_page = self.client.get(members_page.context['links_url'])
                self.assertEqual(links_page.context['settings_parent_url'], parent)
                create = self.client.post(links_page.context['link_create_url'], {
                    'role': 'observer', 'days': 7, 'max_uses': 1,
                })
                self.assertRedirects(create, links_url + query)
                available = self.client.get(create.url).context['invite_links']
                self.assertEqual(len(available), 1)
                self.assertRedirects(self.client.post(available[0].revoke_url), links_url + query)
                direct = self.client.get(members_url, filters)
                self.assertEqual(direct.context['settings_parent_url'],
                                 workplace_settings_url(self.workplace, f'section={section}'))

        linked_drive = DocumentLibrary.objects.get(space=self.space)
        inherited = self.client.get(sharing_url(self.workplace, 'documents', linked_drive.pk))
        self.assertEqual(inherited.context['settings_parent_url'],
                         scoped_workplace_app_path(self.workplace, 'documents') + f'?library={linked_drive.pk}')
        space_sharing_url = sharing_url(self.workplace, 'spaces', self.space.pk)
        self.assertEqual(inherited.context['sharing_target'].notice_url, space_sharing_url)
        self.assertContains(inherited, (
            '<div class="app-toolbar__context" role="status">Dysk dziedziczy dostęp z Przestrzeni. '
            f'<a href="{space_sharing_url}">Udostępnienia Przestrzeni</a></div>'
        ), html=True, count=1)
        self.assertFalse(inherited.context['can_manage_team'])
        self.assertEqual(inherited.context['links_url'], '')

    def test_empty_invite_links_have_illustrations_for_drives_spaces_and_dashboards(self):
        drive_image = static('img/empty-states/drive-invite-links-empty.webp')
        shared_image = static('img/empty-states/invite-links-empty.webp')
        drive_links = sharing_url(self.workplace, 'documents', self.library.pk, 'links')
        drive_members = sharing_url(self.workplace, 'documents', self.library.pk)
        space_links = sharing_url(self.workplace, 'spaces', self.space.pk, 'links')
        dashboard_links = sharing_url(self.workplace, 'dashboards', self.dashboard.pk, 'links')
        filter_links = sharing_url(self.workplace, 'filters', self.saved_filter.pk, 'links')

        def check_illustration(url, expected, *, active_links=()):
            page = self.client.get(url)
            if expected:
                self.assertContains(page, f'src="{expected}"')
            else:
                self.assertNotContains(page, 'tasks-empty-state__illustration')
            api = self.client.get(self.api, {'url': url})
            self.assertEqual(api.status_code, 200)
            team = api.json()['data']['team']
            self.assertEqual(team['invite_empty_illustration'], expected)
            self.assertEqual([link['id'] for link in team['invite_links']], [str(link.pk) for link in active_links])
            return page

        expired = self.library.invite_links.create(expires_at=timezone.now() - timedelta(days=1))
        exhausted = self.library.invite_links.create(max_uses=1, uses=1)
        check_illustration(drive_links, drive_image)
        check_illustration(space_links, shared_image)
        check_illustration(dashboard_links, shared_image)
        check_illustration(drive_members, '')
        check_illustration(filter_links, '')
        link = self.create_link('documents', self.library)
        active_page = check_illustration(drive_links, '', active_links=[link])
        self.assertContains(active_page, str(link.token))
        self.assertNotContains(active_page, str(exhausted.token))
        self.assertNotContains(active_page, str(expired.token))
        link.revoked_at = timezone.now()
        link.save(update_fields=['revoked_at'])
        check_illustration(drive_links, drive_image)

    def test_member_and_join_lifecycle_in_all_resource_types(self):
        for kind, item in self.targets.items():
            with self.subTest(kind=kind):
                self.client.force_login(self.owner)
                members_url = sharing_url(self.workplace, kind, item.pk)
                self.assertContains(self.client.get(members_url), 'Udostępnienia')
                data = self.client.get(self.api, {'url': members_url}).json()['data']
                self.assertEqual(data['team']['members'][0]['role'], 'owner')
                role_field = next(field for field in data['team']['add_form']['fields'] if field['name'] == 'role')
                self.assertEqual(role_field['value'], ['member'])
                search = self.action(kind, item, 'candidates')
                results = self.client.get(search, {'q': 'sharing'}).json()['results']
                self.assertIn(str(self.member.pk), {result['id'] for result in results})
                self.assertNotIn(str(self.outside.pk), {result['id'] for result in results})
                self.assertEqual(self.client.get(search, {'q': 's'}).json()['results'], [])
                add = self.action(kind, item, 'add')
                response = self.client.post(add, {'user_id': [self.member.pk, self.outside.pk], 'role': 'member'})
                self.assertContains(response, 'aktywnych członków tego Workspace', status_code=400)
                self.assertFalse(item.memberships.exists())
                response = self.client.post(add, {'user_id': [self.member.pk, self.recipient.pk], 'role': 'member'})
                self.assertRedirects(response, members_url)
                self.assertEqual(item.memberships.count(), 2)
                member = item.memberships.get(user=self.member)
                member_url = self.action(kind, item, 'member', member.pk)
                self.assertRedirects(self.client.post(member_url, {'action': 'role', 'role': 'admin'}), members_url)
                link = self.create_link(kind, item)
                join_url = reverse('workplaces:resource-join-link', args=[link.token])
                self.client.force_login(self.member)
                self.assertEqual(self.client.post(join_url).status_code, 302)
                link.refresh_from_db()
                member.refresh_from_db()
                self.assertEqual((link.uses, member.role), (0, 'admin'))
                self.client.force_login(self.owner)
                recipient = item.memberships.get(user=self.recipient)
                self.client.post(self.action(kind, item, 'member', recipient.pk), {'action': 'remove'})
                self.client.force_login(self.recipient)
                self.assertEqual(self.client.get(members_url).status_code, 404)
                response = self.client.get(join_url)
                self.assertContains(response, item.name)
                self.assertEqual(response.headers['Referrer-Policy'], 'no-referrer')
                self.assertFalse(item.memberships.filter(user=self.recipient).exists())
                response = self.client.post(f"{reverse('accounts-api')}?url={join_url}")
                self.assertEqual(response.status_code, 200)
                self.assertEqual(self.client.get(response.json()['redirect']).status_code, 200)
                self.assertEqual(item.memberships.get(user=self.recipient).role, 'observer')
                link.refresh_from_db()
                self.assertEqual((link.uses, link.redemptions.count()), (1, 2))
                self.assertEqual(self.client.get(members_url).status_code, 200)
                self.assertEqual(self.client.get(sharing_url(self.workplace, kind, item.pk, 'links')).status_code, 403)
                self.client.force_login(self.owner)
                recipient = item.memberships.get(user=self.recipient)
                self.client.post(self.action(kind, item, 'member', recipient.pk), {'action': 'remove'})
                self.client.force_login(self.recipient)
                self.assertContains(self.client.post(join_url), 'Ten link został już wykorzystany', status_code=400)
                self.assertFalse(item.memberships.filter(user=self.recipient).exists())

    def test_requires_existing_workspace_and_rejects_exhausted_expired_and_revoked_links(self):
        link = self.create_link('spaces', self.space, max_uses=1)
        address = reverse('workplaces:resource-join-link', args=[link.token])
        self.client.force_login(self.outside)
        self.assertContains(self.client.post(address), 'potrzebujesz dostępu do Workspace', status_code=400)
        self.assertFalse(WorkplaceMembership.objects.filter(workplace=self.workplace, user=self.outside).exists())
        self.assertFalse(self.space.memberships.exists())
        self.client.force_login(self.recipient)
        self.assertEqual(self.client.post(address).status_code, 302)
        self.client.force_login(self.member)
        self.assertContains(self.client.post(address), 'Zaproszenie jest już niedostępne', status_code=400)
        self.client.force_login(self.owner)
        valid = self.create_link('spaces', self.space)
        response = self.client.post(self.action('spaces', self.space, 'link-revoke', valid.pk))
        self.assertRedirects(response, sharing_url(self.workplace, 'spaces', self.space.pk, 'links'))
        expired = self.space.invite_links.create(expires_at=timezone.now() - timedelta(seconds=1))
        self.client.force_login(self.member)
        for link in (valid, expired):
            address = reverse('workplaces:resource-join-link', args=[link.token])
            self.assertContains(self.client.post(address), 'Zaproszenie jest już niedostępne', status_code=400)
        self.assertFalse(self.space.memberships.filter(user=self.member).exists())
        self.assertFalse(WorkplaceInviteLink.objects.exists())

    def test_anonymous_login_preserves_join_and_mutations_require_csrf(self):
        link = self.create_link('documents', self.library)
        address = reverse('workplaces:resource-join-link', args=[link.token])
        client = Client(enforce_csrf_checks=True)
        self.assertContains(client.get(address), 'Dołącz do Dysku')
        self.assertFalse(self.library.memberships.exists())
        login_url = reverse('login')
        client.get(login_url)
        token = client.cookies['csrftoken'].value
        response = client.post(login_url, {
            'username': self.member.email, 'password': 'sharing-test-password', 'csrfmiddlewaretoken': token,
        })
        self.assertRedirects(response, address)
        self.assertEqual(client.post(address).status_code, 403)
        token = client.cookies['csrftoken'].value
        self.assertEqual(client.post(address, {'csrfmiddlewaretoken': token}).status_code, 302)

    def test_admin_cannot_promote_and_api_rejects_wrong_workspace_or_disabled_module(self):
        self.space.memberships.create(user=self.member, role='admin')
        self.client.force_login(self.member)
        self.assertEqual(self.client.post(self.action('spaces', self.space, 'add'), {
            'user_id': self.recipient.pk, 'role': 'admin',
        }).status_code, 400)
        self.assertFalse(self.space.memberships.filter(user=self.recipient).exists())
        self.assertEqual(self.client.post(self.action('spaces', self.space, 'link-create'), {
            'role': 'admin', 'days': 1, 'max_uses': 1,
        }).status_code, 400)
        self.client.force_login(self.owner)
        cross = sharing_url(self.other, 'spaces', self.space.pk)
        self.assertEqual(self.client.get(cross).status_code, 404)
        self.assertEqual(self.client.get(self.api, {'url': cross}).status_code, 403)
        self.workplace.disabled_modules = ['spaces']
        self.workplace.save(update_fields=['disabled_modules'])
        proper = sharing_url(self.workplace, 'spaces', self.space.pk)
        self.assertEqual(self.client.get(proper).status_code, 404)
        self.assertEqual(self.client.get(self.api, {'url': proper}).status_code, 404)

    def test_manager_sees_inherited_members_and_link_notice_without_mutations(self):
        self.library.visibility = DocumentLibrary.Visibility.WORKSPACE
        self.library.save(update_fields=['visibility'])
        notice = '<div class="app-toolbar__context" role="status">Dysk dziedziczy dostęp z Workspace.</div>'
        response = self.client.get(sharing_url(self.workplace, 'documents', self.library.pk))
        self.assertContains(response, notice, html=True, count=1)
        self.assertContains(response, 'Dostęp z Workspace')
        self.assertNotContains(response, 'Dodaj osoby')
        links_url = sharing_url(self.workplace, 'documents', self.library.pk, 'links')
        response = self.client.get(links_url)
        self.assertContains(response, notice, html=True, count=1)
        self.assertContains(response, 'Tworzenie linków jest niedostępne przy dziedziczonym dostępie.')
        self.assertNotContains(response, 'Utwórz link, aby zaprosić inne osoby.')
        self.assertNotContains(response, 'Utwórz link do dołączenia')
        team = self.client.get(self.api, {'url': links_url}).json()['data']['team']
        self.assertFalse(team['can_manage'])
        self.assertFalse(team['link_create_url'])
        self.assertEqual(self.client.post(self.action('documents', self.library, 'link-create'), {
            'role': 'member', 'days': 1, 'max_uses': 1,
        }).status_code, 403)


class ResourceLinkRaceTests(TransactionTestCase):
    def test_only_one_account_can_redeem_the_last_use(self):
        accounts = get_user_model().objects
        owner = accounts.create_user(username='owner', email='owner@example.test')
        workplace = Workplace.objects.create(owner=owner, name='Workspace współbieżny')
        library = DocumentLibrary.objects.create(name='Dysk współbieżny', workplace=workplace,
                                                 owner=owner, created_by=owner, visibility='private')
        link = library.invite_links.create(max_uses=1, role='observer')
        address = reverse('workplaces:resource-join-link', args=[link.token])
        recipients = [accounts.create_user(username=f'user-{index}', email=f'user-{index}@example.test')
                      for index in range(2)]
        WorkplaceMembership.objects.bulk_create([
            WorkplaceMembership(workplace=workplace, user=user) for user in recipients
        ])
        start = Barrier(2)

        def join(user):
            close_old_connections()
            try:
                client = Client()
                client.force_login(user)
                start.wait(timeout=10)
                return client.post(address).status_code
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as pool:
            statuses = list(pool.map(join, recipients, timeout=20))
        self.assertCountEqual(statuses, [302, 400])
        self.assertEqual(library.memberships.count(), 1)
        self.assertEqual(link.redemptions.count(), 1)
        link.refresh_from_db()
        self.assertEqual(link.uses, 1)
