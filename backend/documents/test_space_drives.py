"""A Space and its Drive expose the same files through the Space's live ACL."""

from tempfile import TemporaryDirectory
from urllib.parse import parse_qs, urlencode, urlsplit

from django.contrib.auth import get_user_model
from django.core.files.storage import FileSystemStorage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TestCase, TransactionTestCase
from django.urls import reverse
from django.utils import timezone
from django.utils.html import escape

from spaces.models import Space, SpaceMembership
from spaces.testing import make_space
from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import scoped_workplace_app_path, workplace_settings_url
from workplaces.sharing import sharing_url

from . import office_service
from .models import Document, DocumentLibrary, Folder


class SpaceDriveTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model()
        cls.owner = users.objects.create_user(username='space-drive-owner', email='space-drive-owner@example.test')
        cls.member = users.objects.create_user(username='space-drive-member', email='space-drive-member@example.test')
        cls.observer = users.objects.create_user(username='space-drive-observer', email='space-drive-observer@example.test')
        cls.uninvited = users.objects.create_user(username='space-drive-uninvited', email='space-drive-uninvited@example.test')
        cls.guest = users.objects.create_user(username='space-drive-guest', email='space-drive-guest@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Dyski Przestrzeni')
        for user in (cls.member, cls.observer, cls.uninvited, cls.guest):
            WorkplaceMembership.objects.create(
                workplace=cls.workspace, user=user, role='guest' if user == cls.guest else 'member',
            )
        cls.regular = DocumentLibrary.objects.create(
            owner=cls.owner, workplace=cls.workspace, name='Wspólny dysk',
        )
        cls.space = make_space(
            user=cls.owner, workplace=cls.workspace, name='Poufna przestrzeń',
            visibility='private', private_owner=cls.owner,
        )
        cls.public_space = make_space(user=cls.owner, workplace=cls.workspace, name='Wspólny dysk')
        SpaceMembership.objects.create(space=cls.space, user=cls.member, role='member')
        SpaceMembership.objects.create(space=cls.space, user=cls.observer, role='observer')
        SpaceMembership.objects.create(space=cls.space, user=cls.guest, role='member')
        cls.drive = DocumentLibrary.objects.get(space=cls.space)

    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        file_field = Document._meta.get_field('file')
        self.addCleanup(setattr, file_field, 'storage', file_field.storage)
        file_field.storage = FileSystemStorage(directory.name)
        self.login(self.member)

    def login(self, user):
        self.client.force_login(user)
        session = self.client.session
        session['active_workplace_id'] = self.workspace.pk
        session.save()

    def drive_url(self, scoped=True):
        return scoped_workplace_app_path(self.workspace, 'documents') if scoped else '/documents/'

    def space_url(self, scoped=True, *, space=None, **params):
        suffix = f'{(space or self.space).slug}/'
        path = scoped_workplace_app_path(self.workspace, 'space', suffix) if scoped else f'/space/{suffix}'
        return f'{path}?{urlencode({"view": "documents", **params})}'

    def api_url(self, scoped=True):
        return scoped_workplace_app_path(self.workspace, 'api', 'v1/page/') if scoped else '/api/v1/page/'

    def page(self, url, *, scoped=True):
        result = self.client.get(self.api_url(scoped), {'url': url}, follow=True)
        self.assertEqual(result.status_code, 200)
        return result.json()

    def create_folder(self, url, name):
        response = self.client.post(self.api_url(), {'name': name}, query_params={'url': url})
        self.assertEqual(response.status_code, 200)
        return response.json()['redirect']

    def test_space_creation_provisions_a_separate_drive_visible_from_both_routes(self):
        shared_drive = DocumentLibrary.objects.get(space=self.public_space)
        self.assertNotEqual(shared_drive.pk, self.regular.pk)
        self.assertEqual((self.drive.workplace, self.drive.owner), (self.workspace, self.owner))
        for scoped in (True, False):
            with self.subTest(scoped=scoped):
                route = self.space_url(scoped)
                page = self.page(route, scoped=scoped)
                self.assertEqual(page['type'], 'document-directory')
                self.assertEqual(str(page['data']['library']['id']), str(self.drive.pk))
                self.assertEqual(page['data']['rows'], [])
                self.assertIn('documents', {tab['key'] for tab in page['data']['space']['navigation']})
                self.assertContains(self.client.get(route, follow=True), 'Dokumenty')
                index = self.page(self.drive_url(scoped), scoped=scoped)['data']
                self.assertEqual({str(item['id']) for item in index['sidebar']}, {
                    str(self.regular.pk), str(self.drive.pk), str(shared_drive.pk),
                })
        self.assertEqual(DocumentLibrary.objects.filter(space=self.space).count(), 1)

    def test_space_documents_share_one_header_menu_and_keep_trash_separate(self):
        sharing = sharing_url(self.workspace, 'documents', self.drive.pk)

        def header_actions(url):
            response = self.client.get(url, follow=True)
            self.assertEqual(response.status_code, 200)
            actions = response.content.decode().partition('class="tasks-titlebar-actions"')[2].partition('</header>')[0]
            self.assertEqual(actions.count('data-icon="ellipsis"'), 1)
            self.assertEqual(actions.count(f'href="{sharing}"'), 1)
            self.assertIn('Udostępnienia dysku', actions)
            return actions

        self.login(self.observer)
        trash = self.space_url(document_view='trash')
        settings = workplace_settings_url(self.workspace, f'section=spaces&space={self.space.slug}')
        favorite = scoped_workplace_app_path(self.workspace, 'space', f'{self.space.slug}/favorite/')
        for url, label, target in ((self.space_url(False), 'Kosz', trash), (trash, 'Wróć', self.space_url())):
            with self.subTest(url=url):
                actions = header_actions(url)
                links, _, menu = actions.partition(f'id="space-header-actions-{self.space.pk}"')
                self.assertIn(f'<span>{label}</span>', links)
                self.assertIn(f'href="{escape(target)}"', links)
                self.assertIn(f'action="{favorite}"', menu)
                self.assertIn(f'href="{escape(settings)}"', menu)
                self.assertIn(f'href="{sharing}"', menu)

        drive = header_actions(f'{self.drive_url()}?library={self.drive.pk}')
        self.assertIn('data-section-menu-toggle', drive)
        self.assertNotIn('space-header-actions-', drive)

    def test_space_tab_creates_nested_folders_and_uploads_to_the_same_drive(self):
        drive_url = self.drive_url()
        space_root = self.page(self.space_url())['data']
        returned = self.create_folder(space_root['folder_create_url'], 'Materiały')
        self.assertEqual(parse_qs(urlsplit(returned).query).get('view'), ['documents'])
        root_folder = Folder.objects.get(library=self.drive, name='Materiały', parent=None)
        folder_page = self.page(self.space_url(folder=root_folder.pk))['data']
        self.create_folder(folder_page['folder_create_url'], 'Podfolder')
        nested = Folder.objects.get(library=self.drive, parent=root_folder, name='Podfolder')
        nested_page = self.page(self.space_url(folder=nested.pk))['data']
        content = b'Tresc instrukcji zespolu'
        uploaded = self.client.post(
            self.api_url(), {'files': SimpleUploadedFile('instrukcja.txt', content)},
            query_params={'url': nested_page['upload_url']},
        )
        self.assertEqual(uploaded.status_code, 200)
        returned = uploaded.json()['redirect']
        self.assertEqual(parse_qs(urlsplit(returned).query).get('view'), ['documents'])
        self.assertEqual(parse_qs(urlsplit(returned).query).get('folder'), [str(nested.pk)])
        item = Document.objects.get(library=self.drive, folder=nested, owner=self.owner, workplace=self.workspace)
        drive = self.page(f'{drive_url}?library={self.drive.pk}&folder={nested.pk}')['data']
        self.assertEqual([row['id'] for row in drive['rows']], [str(item.pk)])
        space = self.page(returned)['data']
        self.assertEqual([row['id'] for row in space['rows']], [str(item.pk)])
        self.assertEqual(space['rows'][0]['name'], 'instrukcja.txt')
        item.title = 'Instrukcja 2.0'
        item.save(update_fields=['title'])
        for route in (returned, f'{drive_url}?library={self.drive.pk}&folder={nested.pk}'):
            row = self.page(route)['data']['rows'][0]
            self.assertEqual((row['name'], row['filename']), ('Instrukcja 2.0.txt', 'instrukcja.txt'))
            self.assertContains(self.client.get(route), 'aria-label="Zaznacz plik Instrukcja 2.0.txt"')
        unrelated = Folder.objects.create(owner=self.owner, workplace=self.workspace, library=self.regular, name='Inny folder')
        self.assertEqual(self.client.get(self.space_url(folder=unrelated.pk)).status_code, 404)
        download = self.client.get(drive['rows'][0]['download_url'], follow=True)
        self.assertEqual(download.status_code, 200)
        self.assertEqual(b''.join(download.streaming_content), content)
        self.assertEqual(download['Cache-Control'], 'private, no-store')

    def test_space_visibility_applies_to_both_catalogs_download_search_and_office(self):
        folder = Folder.objects.create(owner=self.owner, workplace=self.workspace, library=self.drive, name='Poufny folder')
        item = Document.objects.create(
            owner=self.owner, workplace=self.workspace, library=self.drive, folder=folder,
            title='Poufny plik', filename='plan.txt', file=SimpleUploadedFile('plan.txt', b'Plan'), file_size=4,
        )
        member_source = office_service.capability(item, 'source', self.member)
        member_callback = office_service.capability(item, 'callback', self.member)
        self.assertTrue(office_service.check_capability(item, member_source, 'source'))
        self.assertTrue(office_service.check_capability(item, member_callback, 'callback'))
        SpaceMembership.objects.filter(space=self.space, user=self.member).delete()
        self.assertFalse(office_service.check_capability(item, member_source, 'source'))
        self.assertFalse(office_service.check_capability(item, member_callback, 'callback'))

        for user in (self.member, self.uninvited):
            self.login(user)
            for scoped in (True, False):
                with self.subTest(user=user.username, scoped=scoped):
                    drive_url = self.drive_url(scoped)
                    urls = (
                        self.space_url(scoped, folder=folder.pk),
                        f'{drive_url}?library={self.drive.pk}&folder={folder.pk}',
                        f'{drive_url}folders/{folder.pk}/download/',
                        f'{drive_url}{item.pk}/preview/',
                        f'{drive_url}{item.pk}/download/',
                    )
                    for url in urls:
                        self.assertEqual(self.client.get(url, follow=True).status_code, 404, url)
                    sidebar = self.page(drive_url, scoped=scoped)['data']['sidebar']
                    self.assertNotIn(str(self.drive.pk), {str(entry['id']) for entry in sidebar})
            result = self.client.get(reverse('global_search'), {'q': 'Poufn'}).json()
            titles = {row['title'] for group in result['groups'] for row in group['results']}
            self.assertTrue({item.title, item.display_name, folder.name, self.drive.name}.isdisjoint(titles))

    def test_space_observer_and_workspace_guest_can_read_but_cannot_change_contents(self):
        folder = Folder.objects.create(owner=self.owner, workplace=self.workspace, library=self.drive, name='Prywatny folder')
        item = Document.objects.create(
            owner=self.owner, workplace=self.workspace, library=self.drive, folder=folder,
            title='Prywatny plik', filename='plan.txt', file=SimpleUploadedFile('plan.txt', b'Plan'), file_size=4,
        )
        for user in (self.observer, self.guest):
            with self.subTest(user=user.username):
                self.login(user)
                directory = self.page(self.space_url(folder=folder.pk))['data']
                self.assertFalse(directory['can_write'])
                self.assertFalse(directory['folder_create_url'])
                self.assertFalse(directory['upload_url'])
                self.assertFalse(directory['rows'][0]['edit_url'])
                base = self.drive_url()
                self.assertEqual(self.client.get(f'{base}{item.pk}/preview/').status_code, 200)
                for url, data in (
                    (f'{base}folders/create/?library={self.drive.pk}', {'name': 'Nowy folder'}),
                    (f'{base}upload/?library={self.drive.pk}', {'files': SimpleUploadedFile('nowy.txt', b'Plan')}),
                    (f'{base}folders/{folder.pk}/delete/', {}),
                    (f'{base}{item.pk}/rename/', {'title': 'Inna nazwa'}),
                    (f'{base}{item.pk}/trash/', {}),
                ):
                    self.assertEqual(self.client.post(url, data).status_code, 403, url)
                source = office_service.capability(item, 'source', user)
                callback = office_service.capability(item, 'callback', user)
                self.assertTrue(office_service.check_capability(item, source, 'source'))
                self.assertFalse(office_service.check_capability(item, callback, 'callback'))
        self.assertEqual(Folder.objects.filter(library=self.drive).count(), 1)
        self.assertEqual(Document.objects.filter(library=self.drive, deleted_at=None).count(), 1)

    def test_space_trash_keeps_the_documents_tab_folder_and_live_restore_access(self):
        folder = Folder.objects.create(owner=self.owner, workplace=self.workspace, library=self.drive, name='Źródło')
        item = Document.objects.create(
            owner=self.owner, workplace=self.workspace, library=self.drive, folder=folder,
            title='Oferta', filename='oferta.txt', deleted_at=timezone.now(),
        )
        for scoped in (True, False):
            with self.subTest(scoped=scoped):
                source = self.space_url(scoped, folder=folder.pk)
                trash = self.page(source, scoped=scoped)['data']['trash_view_url']
                parsed = urlsplit(trash)
                self.assertEqual(parsed.path, urlsplit(self.space_url()).path)
                self.assertEqual(parse_qs(parsed.query), {
                    'view': ['documents'], 'document_view': ['trash'], 'folder': [str(folder.pk)],
                })
                data = self.page(self.space_url(scoped, folder=folder.pk, document_view='trash'), scoped=scoped)['data']
                self.assertEqual(data['view'], 'trash')
                self.assertEqual(data['folder_url'], self.space_url(folder=folder.pk))
                self.assertEqual(data['clear_url'], trash)
                self.assertEqual(parse_qs(urlsplit(data['directory_url']).query)['document_view'], ['trash'])
                restore = data['rows'][0]['restore_url']
                self.assertEqual(restore, f'{self.drive_url()}{item.pk}/restore/?space_documents=1')
                self.assertContains(self.client.get(trash), f'data-document-restore-url="{restore}"')
        self.login(self.observer)
        self.assertFalse(self.page(trash)['data']['rows'][0]['restore_url'])
        self.assertNotContains(self.client.get(trash), 'data-document-restore-url=')
        self.assertEqual(self.client.post(restore, data['return_values']).status_code, 403)
        self.login(self.member)
        restored = self.client.post(self.api_url(), data['return_values'], query_params={'url': restore})
        self.assertEqual(restored.status_code, 200)
        target = urlsplit(restored.json()['redirect'])
        self.assertEqual(target.path, parsed.path)
        for key, value in parse_qs(parsed.query).items():
            self.assertEqual(parse_qs(target.query)[key], value)
        self.assertEqual(self.page(self.space_url(folder=folder.pk))['data']['rows'][0]['id'], str(item.pk))

    def test_move_cannot_target_a_drive_that_the_space_observer_only_reads(self):
        item = Document.objects.create(
            owner=self.owner, workplace=self.workspace, library=self.regular,
            title='Przenoszony plik', filename='plan.txt',
        )
        self.login(self.observer)
        move = f'{self.drive_url()}{item.pk}/move/'
        response = self.client.post(move, {'target': f'library:{self.drive.pk}'}, headers={'X-Document-Move': 'true'})
        self.assertEqual(response.status_code, 400)
        item.refresh_from_db()
        self.assertEqual(item.library_id, self.regular.pk)

    def test_space_drive_sharing_and_removal_are_managed_by_the_space(self):
        self.login(self.owner)
        base = f'{self.drive_url()}libraries/{self.drive.pk}/'
        for suffix, data in (
            ('edit/', {'name': 'Zmieniony dysk', 'visibility': 'workspace'}),
            ('delete/', {}),
        ):
            with self.subTest(action=suffix):
                response = self.client.post(base + suffix, data)
                self.assertIn(response.status_code, (403, 404))
        self.drive.refresh_from_db()
        self.assertEqual(self.drive.space_id, self.space.pk)
        self.assertNotEqual(self.drive.name, 'Zmieniony dysk')

    def test_deleting_a_space_preserves_its_files_and_only_removes_an_empty_linked_drive(self):
        self.login(self.owner)
        folder = Folder.objects.create(owner=self.owner, workplace=self.workspace, library=self.drive, name='Ważny folder')
        delete = f'{urlsplit(self.space_url()).path}delete/'
        response = self.client.post(delete, {'name': self.space.name})
        self.assertContains(response, 'Dysk przestrzeni zawiera foldery lub pliki', status_code=400)
        self.assertTrue(Space.objects.filter(pk=self.space.pk).exists())
        self.assertTrue(Folder.objects.filter(pk=folder.pk, library=self.drive).exists())

        folder.delete()
        response = self.client.post(delete, {'name': self.space.name})
        self.assertEqual(response.status_code, 302)
        self.assertFalse(Space.objects.filter(pk=self.space.pk).exists())
        self.assertFalse(DocumentLibrary.objects.filter(pk=self.drive.pk).exists())
        self.assertTrue(DocumentLibrary.objects.filter(pk=self.regular.pk).exists())


class SpaceDriveMigrationTests(TransactionTestCase):
    def test_existing_drive_shares_keep_their_ids_and_write_access(self):
        users = get_user_model()
        owner = users.objects.create_user(username='legacy-drive-owner', email='legacy-drive-owner@example.test')
        reader = users.objects.create_user(username='legacy-drive-reader', email='legacy-drive-reader@example.test')
        workspace = create_workplace_for_user(owner, 'Workspace starszego dysku')
        WorkplaceMembership.objects.create(workplace=workspace, user=reader, role='member')
        drive = DocumentLibrary.objects.create(
            owner=owner, workplace=workspace, created_by=owner, name='Starszy dysk', visibility='private',
        )
        document = Document.objects.create(
            owner=owner, workplace=workspace, library=drive, title='Plik starszego dysku', filename='plan.txt',
        )
        executor = MigrationExecutor(connection)
        latest = executor.loader.graph.leaf_nodes()
        old = [('documents', '0007_document_library_keys')]
        self.addCleanup(lambda: MigrationExecutor(connection).migrate(latest))
        executor.migrate(old)
        old_drive = executor.loader.project_state(old).apps.get_model('documents', 'DocumentLibrary')
        share = old_drive.shared_with.through.objects.create(documentlibrary_id=drive.pk, user_id=reader.pk)
        MigrationExecutor(connection).migrate(latest)

        membership = drive.memberships.get(user=reader)
        self.assertEqual((membership.pk, membership.role, membership.created_at), (share.pk, 'member', None))
        self.assertTrue(office_service.editor_can_write(document, reader))

    def test_upgrade_adds_a_drive_without_reusing_an_existing_drive_of_the_same_name(self):
        owner = get_user_model().objects.create_user(username='legacy-space-drive', email='legacy-space-drive@example.test')
        workspace = create_workplace_for_user(owner, 'Workspace migracji')
        space = make_space(user=owner, workplace=workspace, name='Dotychczasowa przestrzeń')
        regular = DocumentLibrary.objects.create(owner=owner, workplace=workspace, name=space.name)
        document = Document.objects.create(
            owner=owner, workplace=workspace, library=regular, title='Zachowany plik', filename='plan.txt',
        )
        executor = MigrationExecutor(connection)
        latest = executor.loader.graph.leaf_nodes()
        self.addCleanup(lambda: MigrationExecutor(connection).migrate(latest))
        executor.migrate([('documents', '0004_drive_visibility')])
        MigrationExecutor(connection).migrate(latest)

        drive = DocumentLibrary.objects.get(space=space)
        self.assertEqual(drive.name, space.name)
        self.assertNotEqual(drive.pk, regular.pk)
        regular.refresh_from_db()
        document.refresh_from_db()
        self.assertIsNone(regular.space_id)
        self.assertEqual(document.library_id, regular.pk)
        self.assertEqual(regular.key, 'DP')
        self.assertNotEqual(drive.key, regular.key)
        self.assertRegex(drive.key, r'^[A-Z]{1,5}$')
        self.assertLess(len(drive.key), len(drive.name))
