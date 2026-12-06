from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier

from django.contrib.auth import get_user_model
from django.db import close_old_connections
from django.test import Client, TestCase, TransactionTestCase
from django.urls import reverse
from django.utils import timezone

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
        response = self.client.get(sharing_url(self.workplace, 'documents', self.library.pk))
        self.assertContains(response, 'Dostęp z Workspace')
        self.assertNotContains(response, 'Dodaj osoby')
        response = self.client.get(sharing_url(self.workplace, 'documents', self.library.pk, 'links'))
        self.assertContains(response, 'Dysk dziedziczy dostęp z Workspace')
        self.assertNotContains(response, 'Utwórz link do dołączenia')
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
