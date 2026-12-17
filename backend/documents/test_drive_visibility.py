"""Drive visibility applies to folders, files, search and signed editor sources."""
import tempfile
from urllib.parse import urlencode

from django.contrib.auth import get_user_model
from django.core.files.base import ContentFile
from django.core.files.storage import FileSystemStorage
from django.test import Client, TestCase, override_settings
from django.urls import reverse

from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import scoped_workplace_app_path
from . import office_service
from .models import Document, DocumentLibrary, Folder


class DriveVisibilityTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model()
        cls.owner = users.objects.create_user(username='drive-scope-owner', email='drive-scope-owner@example.test')
        cls.creator = users.objects.create_user(username='drive-scope-creator', email='drive-scope-creator@example.test')
        cls.member = users.objects.create_user(username='drive-scope-member', email='drive-scope-member@example.test')
        cls.guest = users.objects.create_user(username='drive-scope-guest', email='drive-scope-guest@example.test')
        cls.outside = users.objects.create_user(username='drive-scope-outside', email='drive-scope-outside@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Widoczność dysków')
        for user, role in ((cls.creator, 'member'), (cls.member, 'member'), (cls.guest, 'guest')):
            WorkplaceMembership.objects.create(workplace=cls.workspace, user=user, role=role)
        cls.base = scoped_workplace_app_path(cls.workspace, 'documents')
        cls.legacy = DocumentLibrary.objects.create(owner=cls.owner, workplace=cls.workspace, name='Wspólny dysk')
        cls.private = DocumentLibrary.objects.create(
            owner=cls.owner, workplace=cls.workspace, created_by=cls.creator,
            name='Poufna biblioteka', visibility='private',
        )
        cls.private.shared_with.add(cls.member, cls.guest)
        cls.folder = Folder.objects.create(
            owner=cls.owner, workplace=cls.workspace, library=cls.private, name='Poufna lokalizacja',
        )
        cls.document = Document.objects.create(
            owner=cls.owner, workplace=cls.workspace, library=cls.private, folder=cls.folder,
            title='Poufna instrukcja', filename='instrukcja.txt',
        )

    def client_for(self, user):
        client = Client()
        client.force_login(user)
        session = client.session
        session['active_workplace_id'] = self.workspace.pk
        session.save()
        return client

    def test_create_defaults_to_private_in_form_and_limits_selected_people_to_workspace(self):
        creator = self.client_for(self.creator)
        create = self.base + 'libraries/create/'
        api = scoped_workplace_app_path(self.workspace, 'api', 'v1/page/')
        response = creator.get(api, {'url': create})
        self.assertEqual(response.status_code, 200)
        fields = {field['name']: field for field in response.json()['data']['form']['fields']}
        self.assertEqual(fields['visibility']['value'], ['private'])
        visibility_icons = {choice['value']: choice['icon'] for choice in fields['visibility']['choices']}
        self.assertEqual(visibility_icons['private'], 'lock')
        self.assertNotIn(str(self.outside.pk), {choice['value'] for choice in fields['shared_with']['choices']})

        create_api = f'{api}?{urlencode({"url": create})}'
        denied = creator.post(create_api, {
            'name': 'Nowy prywatny dysk', 'visibility': 'private', 'shared_with': [self.member.pk, self.outside.pk],
        })
        self.assertEqual(denied.status_code, 400)
        self.assertFalse(DocumentLibrary.objects.filter(name='Nowy prywatny dysk').exists())
        created = creator.post(create_api, {
            'name': 'Nowy prywatny dysk', 'visibility': 'private', 'shared_with': [self.member.pk, self.guest.pk],
        })
        self.assertEqual(created.status_code, 200)
        drive = DocumentLibrary.objects.get(name='Nowy prywatny dysk')
        self.assertEqual((drive.owner, drive.created_by, drive.workplace, drive.visibility),
                         (self.owner, self.creator, self.workspace, 'private'))
        self.assertSetEqual(set(drive.shared_with.values_list('pk', flat=True)), {self.member.pk, self.guest.pk})

    def test_private_drive_and_contents_are_scoped_on_both_routes(self):
        for base in ('/documents/', self.base):
            for user, can_view in ((self.owner, False), (self.creator, True), (self.member, True), (self.guest, True)):
                with self.subTest(base=base, user=user.username):
                    client = self.client_for(user)
                    index = client.get(base, follow=True)
                    self.assertContains(index, self.legacy.name)
                    if can_view:
                        self.assertContains(index, self.private.name)
                    else:
                        self.assertNotContains(index, self.private.name)
                    expected = 200 if can_view else 404
                    folder = client.get(base, {'library': self.private.pk, 'folder': self.folder.pk}, follow=True)
                    self.assertEqual(folder.status_code, expected)
                    preview = client.get(f'{base}{self.document.pk}/preview/', follow=True)
                    self.assertEqual(preview.status_code, expected)
            rename = f'{base}{self.document.pk}/rename/'
            self.assertEqual(self.client_for(self.owner).post(rename, {'title': 'Niedozwolona zmiana'}).status_code, 404)
            self.assertEqual(self.client_for(self.guest).post(rename, {'title': 'Niedozwolona zmiana'}).status_code, 403)

    def test_global_search_returns_drive_folder_and_file_only_to_authorized_people(self):
        for user, expected in ((self.owner, set()), (self.member, {self.private.name, self.folder.name, 'Poufna instrukcja.txt'})):
            with self.subTest(user=user.username):
                response = self.client_for(user).get(reverse('global_search'), {'q': 'Poufna'})
                self.assertEqual(response.status_code, 200)
                titles = {
                    result['title'] for group in response.json()['groups']
                    if group['key'] in {'document-libraries', 'documents', 'document-folders'}
                    for result in group['results']
                }
                self.assertSetEqual(titles, expected)

    def test_move_requires_access_to_destination_and_expires_previous_editor_key(self):
        document = Document.objects.create(
            owner=self.owner, workplace=self.workspace, library=self.legacy,
            title='Przenoszony plik', filename='plik.docx',
        )
        key = document.office_key
        move = f'{self.base}{document.pk}/move/'
        target = {'target': f'library:{self.private.pk}'}
        response = self.client_for(self.owner).post(move, target, headers={'X-Document-Move': 'true'})
        self.assertEqual(response.status_code, 400)
        document.refresh_from_db()
        self.assertEqual((document.library_id, document.office_key), (self.legacy.pk, key))

        response = self.client_for(self.creator).post(move, target, headers={'X-Document-Move': 'true'})
        self.assertEqual(response.status_code, 200)
        document.refresh_from_db()
        self.assertEqual(document.library_id, self.private.pk)
        self.assertNotEqual(document.office_key, key)
        self.assertEqual(self.client_for(self.owner).get(f'{self.base}{document.pk}/state/').status_code, 404)

    def test_drive_sharing_role_preserves_read_access_and_invalidates_editor_keys(self):
        membership = self.private.memberships.get(user=self.member)
        edit_role = reverse('workplaces:resource-member', args=[
            self.workspace.slug, 'documents', self.private.pk, membership.pk,
        ])
        key = self.document.office_key
        self.assertTrue(office_service.editor_can_write(self.document, self.member))
        response = self.client_for(self.creator).post(edit_role, {'action': 'role', 'role': 'observer'})
        self.assertEqual(response.status_code, 302)

        self.document.refresh_from_db()
        self.assertNotEqual(self.document.office_key, key)
        self.assertFalse(office_service.editor_can_write(self.document, self.member))
        member = self.client_for(self.member)
        response = member.get(self.base, {'library': self.private.pk, 'folder': self.folder.pk})
        self.assertContains(response, self.document.title)
        self.assertEqual(member.post(f'{self.base}{self.document.pk}/rename/', {'title': 'Zmiana'}).status_code, 403)

        access = self.workspace.memberships.get(user=self.member)
        access.is_active = False
        access.save(update_fields=['is_active'])
        self.assertFalse(self.private.memberships.filter(user=self.member).exists())
        access.is_active = True
        access.save(update_fields=['is_active'])
        response = member.get(self.base, {'library': self.private.pk, 'folder': self.folder.pk})
        self.assertEqual(response.status_code, 404)

    def test_only_creator_can_change_sharing_and_legacy_posts_keep_workspace_visibility(self):
        edit = f'{self.base}libraries/{self.private.pk}/edit/'
        member = self.client_for(self.member)
        response = member.post(edit, {'name': self.private.name, 'description': 'Opis współpracownika'})
        self.assertEqual(response.status_code, 302)
        member.post(edit, {'name': self.private.name, 'description': 'Opis współpracownika',
                           'visibility': 'workspace', 'shared_with': [self.owner.pk]})
        self.private.refresh_from_db()
        self.assertEqual(self.private.description, 'Opis współpracownika')
        self.assertEqual(self.private.visibility, 'private')
        self.assertSetEqual(set(self.private.shared_with.values_list('pk', flat=True)), {self.member.pk, self.guest.pk})

        creator = self.client_for(self.creator)
        response = creator.post(edit, {'name': self.private.name, 'visibility': 'workspace'})
        self.assertEqual(response.status_code, 302)
        self.private.refresh_from_db()
        self.assertEqual(self.private.visibility, 'workspace')
        self.assertContains(self.client_for(self.owner).get(self.base), self.private.name)

        response = creator.post(self.base + 'libraries/create/', {'name': 'Dysk starszego formularza'})
        self.assertEqual(response.status_code, 302)
        drive = DocumentLibrary.objects.get(name='Dysk starszego formularza')
        self.assertEqual(drive.visibility, 'workspace')
        self.assertEqual(self.legacy.visibility, 'workspace')

    @override_settings(ONLYOFFICE_URL='http://office.test', ONLYOFFICE_ANCORE_URL='http://ancore.test',
                       ONLYOFFICE_JWT_SECRET='drive-visibility-test-' * 4)
    def test_signed_source_checks_live_drive_access(self):
        with tempfile.TemporaryDirectory() as directory:
            document_field = Document._meta.get_field('file')
            self.addCleanup(setattr, document_field, 'storage', document_field.storage)
            document_field.storage = FileSystemStorage(directory)
            self.document.file.storage = document_field.storage
            self.document.file.save('instrukcja.txt', ContentFile(b'Tresc dysku'))
            service = Client()
            member_source = office_service.service_url(self.document, 'source', self.member)
            owner_source = office_service.service_url(self.document, 'source', self.owner)
            allowed = service.get(member_source)
            self.assertEqual(allowed.status_code, 200)
            self.assertEqual(b''.join(allowed.streaming_content), b'Tresc dysku')
            self.assertEqual(service.get(owner_source).status_code, 404)

            edit = f'{self.base}libraries/{self.private.pk}/edit/'
            response = self.client_for(self.creator).post(edit, {
                'name': self.private.name, 'visibility': 'private', 'shared_with': [self.guest.pk],
            })
            self.assertEqual(response.status_code, 302)
            self.assertEqual(service.get(member_source).status_code, 404)
            self.assertEqual(self.client_for(self.member).get(f'{self.base}{self.document.pk}/preview/').status_code, 404)
