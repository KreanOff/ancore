import base64
import tempfile
from datetime import timedelta
from urllib.parse import urlencode

from django.contrib.auth import get_user_model
from django.core.files.storage import FileSystemStorage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase
from django.urls import reverse
from django.utils import timezone

from documents.models import WorkspaceDocument
from workplaces.models import Workplace, WorkplaceInviteLink, WorkplaceMembership, create_workplace_for_user
from workplaces.services import scoped_workplace_app_path

PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=')


class ReactWorkspaceTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model()
        cls.owner = users.objects.create_user(username='react-ws-owner', email='owner@example.test')
        cls.admin = users.objects.create_user(username='react-ws-admin', email='admin@example.test')
        cls.member = users.objects.create_user(username='react-ws-member', email='member@example.test')
        cls.outside = users.objects.create_user(username='react-ws-outside', email='outside@example.test', first_name='<Osoba>')
        cls.active = create_workplace_for_user(cls.owner, 'Aktywny')
        cls.selected = create_workplace_for_user(cls.owner, 'Wybrany')
        cls.foreign = create_workplace_for_user(cls.outside, 'Niedostępny')
        cls.administrator = WorkplaceMembership.objects.create(workplace=cls.selected, user=cls.admin, role='admin')
        cls.membership = WorkplaceMembership.objects.create(workplace=cls.selected, user=cls.member)
        cls.base = reverse('workplaces:workplaces')

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        storage = FileSystemStorage(directory.name)
        field = Workplace._meta.get_field('workplace_photo')
        self.addCleanup(setattr, field, 'storage', field.storage)
        field.storage = storage
        self.login(self.owner)

    def login(self, user):
        self.client.force_login(user)
        session = self.client.session
        session['active_workplace_id'] = self.active.pk if user == self.owner else self.selected.pk
        session.save()

    def target(self, name, *args):
        return reverse('workplaces:'+name, args=args)

    def endpoint(self, target, scoped=False):
        base = scoped_workplace_app_path(self.active, 'api', 'v1/page/') if scoped else '/api/v1/page/'
        return base+'?'+urlencode({'url': target})

    def get(self, target=None, **headers):
        return self.client.get(self.endpoint(target or self.base), follow=True, **headers)

    def post(self, target, values):
        return self.client.post(self.endpoint(target), values)

    def test_workspace_pages_filter_before_slicing_and_keep_current_workspace_outside_page(self):
        for number in range(52):
            Workplace.objects.create(owner=self.owner, name=f'Dział {number:02}')
        for scoped in (False, True):
            with self.subTest(scoped=scoped):
                target = self.base + '?status=available&sort=-name&q=Dzia%C5%82'
                first = self.client.get(self.endpoint(target, scoped), follow=True).json()['data']
                self.assertEqual(len(first['rows']), 50)
                self.assertEqual(first['pagination']['count'], 52)
                self.assertEqual(first['rows'][0]['name'], 'Dział 51')
                second = self.client.get(self.endpoint(first['pagination']['next'], scoped), follow=True).json()['data']
                self.assertEqual([row['name'] for row in second['rows']], ['Dział 01', 'Dział 00'])
                self.assertEqual(second['pagination']['start'], 51)
                settings = self.get(second['rows'][0]['edit_url']).json()['data']
                self.assertURLEqual(settings['settings_parent_url'], first['pagination']['next'])
                self.assertIn('page=2', settings['team']['update_url'])
                self.assertTrue(all(row['can_delete'] for row in second['rows']))
                self.assertEqual(second['criteria'], {'q': 'Dział', 'sort': '-name', 'filter': 'available'})
                self.assertEqual(self.client.session['active_workplace_id'], self.active.pk)
                self.assertEqual(self.get(self.base + '?status=active&page=2').json()['data']['pagination']['page'], 1)
        self.assertContains(self.client.get(self.base), 'aria-label="Następna strona"')
        self.assertEqual(len(self.get(self.base + '?q=W%C5%82a%C5%9Bciciel').json()['data']['rows']), 50)

    def test_team_and_invitation_pages_are_independent_and_limited_to_accessible_records(self):
        users = get_user_model().objects.bulk_create([
            get_user_model()(username=f'team-{number:02}', email=f'team-{number:02}@example.test')
            for number in range(52)
        ])
        WorkplaceMembership.objects.bulk_create([WorkplaceMembership(user=user, workplace=self.selected) for user in users])
        links = WorkplaceInviteLink.objects.bulk_create([WorkplaceInviteLink(workplace=self.selected) for _ in users])
        target = self.base + f'?workspace={self.selected.pk}&members_q=team-&members_role=member&members_sort=-name'
        data = self.get(target).json()['data']['team']
        self.assertEqual(len(data['members']), 50)
        self.assertEqual(data['members_pagination']['count'], 52)
        second = self.get(data['members_pagination']['next']).json()['data']['team']
        self.assertEqual([row['name'] for row in second['members']], ['team-01', 'team-00'])
        self.assertEqual(len(second['invite_links']), 50)
        data = self.get(target + '&view=links&links_sort=oldest').json()['data']['team']
        self.assertEqual(data['invite_links'][0]['id'], str(links[0].pk))
        second = self.get(data['links_pagination']['next']).json()['data']['team']
        self.assertEqual(len(second['invite_links']), 2)
        self.assertEqual(second['invite_links'][1]['id'], str(links[-1].pk))
        self.assertEqual(len(second['members']), 50)
        self.assertEqual(self.client.session['active_workplace_id'], self.active.pk)

    def test_bootstrap_catalog_has_typed_rows_and_explicit_management_context(self):
        for endpoint in (self.endpoint(self.base), self.endpoint(self.base, scoped=True)):
            response = self.client.get(endpoint)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()['type'], 'workspace-directory')
            self.assertEqual(response['Cache-Control'], 'no-store')
            rows = response.json()['data']['rows']
            self.assertEqual(rows[0]['id'], str(self.active.pk))
            self.assertEqual(rows[0]['role'], 'Właściciel')
            self.assertNotIn(self.foreign.name, str(rows))
        self.assertContains(self.client.get(self.base), 'data-react-root="page"')
        data = self.get(self.base+f'?workspace={self.selected.pk}&tab=main').json()['data']
        self.assertEqual(data['team']['name'], 'Wybrany')
        self.assertTrue(data['edit_open'])
        self.assertEqual(data['tab'], 'main')
        self.assertEqual(self.client.session['active_workplace_id'], self.active.pk)

    def test_creation_enters_new_context_and_keeps_immutable_code(self):
        result = self.post(self.base, {'name': ' Powtarzalny  Workspace ', 'avatar': 'ship', 'code': 'evil', 'owner': self.outside.pk})
        self.assertEqual(result.status_code, 200)
        item = Workplace.objects.get(name='Powtarzalny Workspace')
        self.assertEqual(item.owner, self.owner)
        self.assertEqual(item.avatar, 'ship')
        self.assertNotEqual(item.code, 'evil')
        self.assertTrue(item.memberships.filter(user=self.owner, is_active=True).exists())
        self.assertEqual(result.json()['redirect'], scoped_workplace_app_path(item, 'for-you'))
        self.assertEqual(self.client.session['active_workplace_id'], item.pk)
        self.assertEqual(self.post(self.base, {'name': item.name}).status_code, 200)
        self.assertEqual(Workplace.objects.filter(name=item.name).count(), 2)

    def test_invalid_create_settings_and_upload_return_bound_schema(self):
        result = self.post(self.base, {'name': ' ', 'description': 'Szkic', 'avatar': 'rocket'})
        self.assertEqual(result.status_code, 400)
        data = result.json()['data']
        self.assertTrue(data['create_open'])
        self.assertTrue(next(f for f in data['create_form']['fields'] if f['name']=='name')['errors'])
        result = self.post(self.target('update', self.selected.pk), {'name': '', 'description': 'Opis'})
        self.assertEqual(result.status_code, 400)
        self.assertTrue(result.json()['data']['edit_open'])
        self.assertEqual(result.json()['data']['tab'], 'main')
        self.assertEqual(self.post(self.base, {'name': 'Błędny obraz', 'avatar': 'upload', 'workplace_photo': SimpleUploadedFile('zly.png', b'not image')}).status_code, 400)
        self.assertFalse(Workplace.objects.filter(name='Błędny obraz').exists())

    def test_photo_and_presets_keep_existing_validation_and_storage(self):
        target = self.target('update', self.selected.pk)
        result = self.post(target, {'name': 'Nowa nazwa', 'avatar': 'upload', 'workplace_photo_crop': 'data:image/png;base64,'+base64.b64encode(PNG).decode()})
        self.assertEqual(result.status_code, 200)
        self.selected.refresh_from_db()
        code, photo = self.selected.code, self.selected.workplace_photo.name
        self.assertTrue(self.selected.workplace_photo.storage.exists(photo))
        self.assertEqual(self.post(target, {'name': 'Jeszcze inna', 'code': 'zmieniony'}).status_code, 200)
        self.selected.refresh_from_db()
        self.assertEqual((self.selected.code, self.selected.workplace_photo.name), (code, photo))
        with self.captureOnCommitCallbacks(execute=True):
            self.post(target, {'name': 'Jeszcze inna', 'avatar': 'leaf'})
        self.selected.refresh_from_db()
        self.assertFalse(self.selected.workplace_photo.storage.exists(photo))
        self.assertEqual(self.selected.avatar, 'leaf')

    def test_member_cannot_read_links_or_write_settings(self):
        link = WorkplaceInviteLink.objects.create(workplace=self.selected)
        self.login(self.member)
        data = self.get(self.base+f'?workspace={self.selected.pk}&view=links').json()['data']
        self.assertFalse(data['team']['can_manage'])
        self.assertIsNone(data['team']['form'])
        self.assertIsNone(data['team']['add_form'])
        self.assertNotIn('invite_links', data['team'])
        self.assertNotIn(str(link.token), str(data))
        self.assertTrue(all(not person['change_url'] for person in data['team']['members']))
        self.assertEqual(self.post(self.target('update', self.selected.pk), {'name': 'Nie'}).status_code, 403)
        self.assertEqual(self.get(self.target('member-candidates', self.selected.pk)+'?q=Osoba').status_code, 403)

    def test_candidates_are_data_and_revalidated_on_manual_add(self):
        target = self.target('member-candidates', self.selected.pk)
        results = self.get(target+'?q=Osoba').json()['results']
        self.assertEqual((results[0]['name'], results[0]['id']), ('<Osoba>', str(self.outside.pk)))
        self.assertIn('avatar', results[0])
        self.assertNotIn('html', results[0])
        response = self.post(self.target('team', self.selected.pk), {'user_id': self.outside.pk, 'role': 'admin'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(WorkplaceMembership.objects.get(workplace=self.selected, user=self.outside).role, 'admin')
        self.assertEqual(self.get(target+'?q=Osoba').json()['results'], [])
        duplicate = self.post(self.target('team', self.selected.pk), {'user_id': self.outside.pk, 'role': 'member'})
        self.assertEqual(duplicate.status_code, 400)
        self.assertTrue(duplicate.json()['data']['add_open'])
        self.assertEqual(self.client.session['active_workplace_id'], self.active.pk)

    def test_scoped_add_batch_is_atomic_and_returns_the_bound_schema(self):
        endpoint = self.endpoint(self.target('team', self.selected.pk), scoped=True)
        other = get_user_model().objects.create_user(
            username='react-ws-other', email='other@example.test',
        )
        response = self.client.post(endpoint, {
            'user_id': [self.outside.pk, self.member.pk, other.pk], 'role': 'guest',
        })
        self.assertEqual(response.status_code, 400)
        data = response.json()['data']
        self.assertTrue(data['add_open'])
        self.assertEqual(data['team']['add_selected'], [str(self.outside.pk), str(other.pk)])
        self.assertNotContains(response, self.outside.email, status_code=400)
        self.assertNotContains(response, other.email, status_code=400)
        self.assertFalse(self.selected.memberships.filter(user__in=[self.outside, other]).exists())

        response = self.client.post(endpoint, {'user_id': [self.outside.pk, other.pk], 'role': 'guest'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['redirect'], f'{self.base}?workspace={self.selected.pk}')
        self.assertEqual(self.selected.memberships.filter(
            user__in=[self.outside, other], role='guest', is_active=True,
        ).count(), 2)
        self.assertEqual(self.client.session['active_workplace_id'], self.active.pk)

    def test_admin_cannot_add_or_promote_another_admin(self):
        self.login(self.admin)
        data = self.get(self.base+f'?workspace={self.selected.pk}').json()['data']['team']
        self.assertEqual([choice['value'] for field in data['add_form']['fields'] if field['name']=='role' for choice in field['choices']], ['member', 'guest'])
        self.assertFalse(next(person for person in data['members'] if person['id']==str(self.administrator.pk))['change_url'])
        self.assertEqual(self.post(self.target('member-update', self.selected.pk, self.membership.pk), {'action':'role','role':'admin'}).status_code, 403)
        self.assertEqual(self.post(self.target('team', self.selected.pk), {'user_id':self.outside.pk,'role':'admin'}).status_code, 400)

    def test_owner_role_and_removal_keep_domain_effects(self):
        target = self.target('member-update', self.selected.pk, self.membership.pk)
        self.assertEqual(self.post(target, {'action':'role','role':'admin'}).status_code, 200)
        self.membership.refresh_from_db()
        self.assertEqual(self.membership.role, 'admin')
        item = WorkspaceDocument.objects.create(owner=self.owner, workplace=self.selected, title='Tekst')
        key = item.office_key
        self.assertEqual(self.post(target, {'action':'remove'}).status_code, 200)
        self.assertFalse(WorkplaceMembership.objects.filter(pk=self.membership.pk).exists())
        item.refresh_from_db()
        self.assertNotEqual(key, item.office_key)
        self.assertEqual(self.client.session['active_workplace_id'], self.active.pk)

    def test_link_management_contract_keeps_current_context(self):
        link = WorkplaceInviteLink.objects.create(workplace=self.selected, role='guest')
        data = self.get(self.base+f'?workspace={self.selected.pk}&view=links').json()['data']
        self.assertEqual(data['tab'], 'links')
        self.assertTrue(data['edit_open'])
        self.assertNotIn('incoming', data)
        self.assertNotIn('invitations', data['team'])
        self.assertIn(str(link.token), data['team']['invite_links'][0]['url'])
        self.assertNotIn('email_domain', [field['name'] for field in data['team']['link_form']['fields']])
        self.assertEqual(self.client.session['active_workplace_id'], self.active.pk)

    def test_retired_email_operations_are_not_delegated(self):
        for target in ('/workplaces/invitations/1/respond/', '/workplaces/1/invitations/1/resend/', '/workplaces/1/invitations/1/cancel/', '/workplaces/invite/00000000-0000-0000-0000-000000000001/'):
            self.assertEqual(self.post(target, {'action':'accept'}).status_code, 404)
        data = self.get(self.base+'?invitation=1').json()['data']
        self.assertNotIn('incoming', data)
        self.assertNotIn('invite_open', data)

    def test_explicit_switch_delete_last_owner_guard_and_foreign_targets(self):
        self.assertEqual(self.post(self.target('switch', self.selected.pk), {}).status_code, 200)
        self.assertEqual(self.client.session['active_workplace_id'], self.selected.pk)
        self.assertEqual(self.get(self.base+f'?workspace={self.foreign.pk}').status_code, 404)
        self.assertEqual(self.post(self.target('update', self.foreign.pk), {'name':'Nie'}).status_code, 404)
        self.assertEqual(self.post(self.target('member-update', self.active.pk, self.membership.pk), {'action':'remove'}).status_code, 404)
        self.assertEqual(self.post(self.target('delete', self.active.pk), {}).status_code, 400)
        self.assertTrue(Workplace.objects.filter(pk=self.active.pk).exists())
        self.assertEqual(self.post(self.target('delete', self.active.pk), {'name': self.active.name}).status_code, 200)
        self.assertFalse(Workplace.objects.filter(pk=self.active.pk).exists())
        self.assertEqual(self.post(self.target('delete', self.selected.pk), {'name': self.selected.name}).status_code, 200)
        self.assertTrue(Workplace.objects.filter(pk=self.selected.pk).exists())

    def test_session_csrf_methods_and_revoked_membership(self):
        csrf = Client(enforce_csrf_checks=True)
        csrf.force_login(self.owner)
        self.assertEqual(csrf.post(self.endpoint(self.base), {'name':'Nie'}).status_code, 403)
        self.assertEqual(self.get(self.target('update', self.selected.pk)).status_code, 405)
        self.login(self.member)
        self.membership.delete()
        self.assertEqual(self.get(self.base+f'?workspace={self.selected.pk}').status_code, 404)
        self.client.logout()
        self.assertEqual(self.get().status_code, 401)
