import json
import re
import tempfile
from io import BytesIO
from urllib.parse import parse_qs, urlencode, urlsplit
import zipfile

from django.contrib.auth import get_user_model
from django.core.files.base import ContentFile
from django.core.files.storage import FileSystemStorage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase, override_settings
from django.utils import timezone
from django.utils.html import escape

from documents.models import Document, DocumentLibrary, Folder, WorkspaceDocument
from documents.office_service import blank_file
from spaces.models import SpaceMembership
from spaces.testing import make_space
from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import scoped_workplace_app_path


class ReactDocumentTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model()
        cls.owner = users.objects.create_user(username='react-doc-owner', email='owner@example.test')
        cls.member = users.objects.create_user(username='react-doc-member', email='member@example.test')
        cls.outsider = users.objects.create_user(username='react-doc-outside', email='outside@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Dysk React')
        cls.other = create_workplace_for_user(cls.owner, 'Inny kontekst')
        WorkplaceMembership.objects.create(workplace=cls.workspace, user=cls.member)
        cls.library = DocumentLibrary.objects.create(owner=cls.owner, workplace=cls.workspace, name='Produkt', color='#123456', description='Pliki zespołu projektowego')
        cls.second = DocumentLibrary.objects.create(owner=cls.owner, workplace=cls.workspace, name='Klienci')
        cls.foreign = DocumentLibrary.objects.create(owner=cls.owner, workplace=cls.other, name='Poufny dysk')
        cls.folder = Folder.objects.create(owner=cls.owner, workplace=cls.workspace, library=cls.library, name='Umowy')
        cls.child = Folder.objects.create(owner=cls.owner, workplace=cls.workspace, library=cls.library, parent=cls.folder, name='Podfolder')
        cls.document = Document.objects.create(owner=cls.owner, workplace=cls.workspace, library=cls.library, folder=cls.child, title='Instrukcja', filename='instrukcja.txt', file_size=10)
        cls.text = WorkspaceDocument.objects.create(owner=cls.owner, workplace=cls.workspace, title='Dokument Ancore', content='<h2>Nagłówek</h2><p>Treść</p>')

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.storage = FileSystemStorage(directory.name)
        for model in (Document, WorkspaceDocument):
            field = model._meta.get_field('file')
            self.addCleanup(setattr, field, 'storage', field.storage)
            field.storage = self.storage
        self.document.file.save('instrukcja.txt', ContentFile('Tekst podglądu <script>nie wykonuj</script>'.encode()))
        self.login(self.member)

    def login(self, user, client=None):
        client = client or self.client
        client.force_login(user)
        session = client.session
        session['active_workplace_id'] = self.workspace.pk
        session.save()

    def path(self, app='documents', suffix=''):
        return scoped_workplace_app_path(self.workspace, app, suffix)

    def endpoint(self, target):
        return self.path('api', 'v1/page/') + '?' + urlencode({'url': target})

    def get(self, target, **headers):
        return self.client.get(self.endpoint(target), **headers)

    def post(self, target, values, **headers):
        return self.client.post(self.endpoint(target), values, **headers)

    def test_catalogs_bootstrap_json_for_plain_scoped_list_and_grid(self):
        for base in (self.path(), '/documents/', self.path('office'), '/office/'):
            for suffix in ('', '?display=grid'):
                with self.subTest(url=base+suffix):
                    response = self.get(base+suffix)
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.json()['type'], 'document-directory')
                    self.assertNotIn('html', response.json())
                    self.assertEqual(response['Cache-Control'], 'no-store')
                    self.assertContains(self.client.get(base+suffix, follow=True), 'data-react-root="page"')

    def test_file_names_in_list_grid_and_templates_preserve_titles_and_original_files(self):
        office = WorkspaceDocument.objects.create(
            owner=self.owner, workplace=self.workspace, kind='file', is_template=True,
            title='Budżet 2.1', filename='wzór.XLSX',
        )
        cases = [
            ('office', '', office, 'Budżet 2.1.XLSX'),
            ('documents', f'&library={self.library.pk}&folder={self.child.pk}', self.document, 'Instrukcja.txt'),
        ]
        for app, folder, item, name in cases:
            for base in (self.path(app), f'/{app}/'):
                for display in ('list', 'grid'):
                    url = f'{base}?display={display}{folder}'
                    with self.subTest(url=url):
                        rows = self.get(url).json()['data']['rows']
                        row = next(row for row in rows if row['id'] == str(item.pk))
                        self.assertEqual((row['name'], row['filename']), (name, item.filename))
                        self.assertContains(self.client.get(url, follow=True), f'class="app-file-name" title="{name}"')
            data = self.get(self.path(app, f'{item.pk}/')).json()['data']
            title = next(field for field in data['form']['fields'] if field['name'] == 'title')
            self.assertEqual(title['value'], item.title)
        fields = self.get(self.path('office', 'templates/create/')).json()['data']['form']['fields']
        templates = next(field for field in fields if field['name'] == 'template')
        self.assertIn({'value': str(office.pk), 'label': 'Budżet 2.1.XLSX'}, templates['choices'])

    def test_file_names_keep_existing_suffix_case_and_avoid_synthetic_extensions(self):
        cases = [
            (Document(title='Widok.JPG', filename='zdjęcie.jpg'), 'Widok.JPG'),
            (Document(title='Archiwum.tar', filename='plik.tar.gz'), 'Archiwum.tar.gz'),
            (Document(title='Instalator', filename='plik.exe'), 'Instalator.exe'),
            (Document(title='README', filename='README'), 'README'),
            (WorkspaceDocument(kind='file', title='Umowa.pdf', filename='plik.PDF'), 'Umowa.pdf'),
            (WorkspaceDocument(kind='file', title='Wzór', filename=''), 'Wzór'),
            (WorkspaceDocument(kind='board', title='Szkic'), 'Szkic.excalidraw'),
            (WorkspaceDocument(kind='text', title='Notatka'), 'Notatka'),
        ]
        for item, name in cases:
            with self.subTest(name=name):
                self.assertEqual(item.display_name, name)

    def test_catalog_contract_preserves_colors_recursive_totals_and_location(self):
        index = self.get(self.path()).json()['data']
        self.assertTrue(index['libraries'])
        self.assertEqual([row['id'] for row in index['rows']], [str(self.second.pk), str(self.library.pk)])
        library_row = index['rows'][1]
        self.assertEqual(library_row['url'], self.path() + f'?library={self.library.pk}')
        self.assertEqual(library_row['description'], self.library.description)
        self.assertEqual(library_row['color'], '#123456')
        row = next(row for row in index['sidebar'] if row['id'] == str(self.library.pk))
        self.assertEqual(row['color'], '#123456')
        files = self.get(self.path() + f'?library={self.library.pk}').json()['data']
        self.assertEqual(files['rows'][0]['row_kind'], 'folder')
        self.assertTrue(files['rows'][0]['has_files'])
        self.assertEqual(files['rows'][0]['size'], '10\xa0bajtów')
        self.assertEqual(files['rows'][0]['location'], f'library:{self.library.pk}')
        nested = self.get(self.path()+f'?library={self.library.pk}&folder={self.child.pk}').json()['data']
        self.assertEqual([crumb['name'] for crumb in nested['breadcrumbs']], ['Produkt', 'Umowy', 'Podfolder'])
        self.assertEqual(nested['rows'][0]['variant'], 'text')
        encoded = json.dumps(nested)
        self.assertNotIn(self.storage.location, encoded)
        self.assertNotIn(self.document.file.name, encoded)

    def test_library_index_lists_accessible_drives_with_shared_toolbar(self):
        private = DocumentLibrary.objects.create(
            owner=self.owner, workplace=self.workspace, created_by=self.owner,
            name='Ukryty dysk projektu', visibility=DocumentLibrary.Visibility.PRIVATE,
        )
        expected = [str(self.second.pk), str(self.library.pk)]
        for base in (self.path(), '/documents/'):
            target = base + '?documents=no&display=grid&page=2'
            with self.subTest(target=target):
                data = self.get(target).json()['data']
                self.assertTrue(data['libraries'])
                self.assertEqual([row['id'] for row in data['rows']], expected)
                self.assertEqual((data['window']['count'], data['window']['next_url']), (2, ''))
                self.assertEqual((data['query'], data['active_filters'], data['display_options']), ('', 0, []))
                self.assertEqual({field['param'] for field in data['filters']}, {'name', 'description', 'modified'})
                self.assertEqual([row['id'] for row in data['sidebar']], expected)
                response = self.client.get(target, follow=True)
                self.assertContains(response, 'aria-label="Lista dysków"', count=1)
                table = response.content.decode().split('aria-label="Lista dysków"', 1)[1].split('</table>', 1)[0]
                self.assertIn(self.library.description, table)
                checkboxes = re.findall(r'<input\b[^>]*type="checkbox"[^>]*>', table)
                self.assertEqual(len(checkboxes), len(expected) + 1)
                self.assertIn('data-document-select-all', checkboxes[0])
                self.assertIn('aria-label="Zaznacz wszystkie wczytane dyski"', checkboxes[0])
                for row, checkbox in zip(data['rows'], checkboxes[1:]):
                    with self.subTest(drive=row['name']):
                        self.assertIn(f'href="{row["url"]}"', table)
                        self.assertIn(f'aria-label="Zaznacz dysk {row["name"]}"', checkbox)
                        self.assertIn(f'data-document-edit-url="{escape(row["edit_url"])}"', checkbox)
                        self.assertIn(f'data-document-remove-url="{escape(row["delete_url"])}"', checkbox)
                self.assertNotContains(response, '<h2>Wybierz dysk</h2>', html=True)
                self.assertContains(response, 'data-document-open-sidebar', count=1)
                self.assertContains(response, '<span>Nowy dysk</span>', html=True)
                self.assertNotContains(response, 'Dyski — kafelki')
                self.assertContains(response, 'Dyski (<span data-toolbar-list-count-value>2</span>)')
                self.assertContains(response, 'data-toolbar-selection-count hidden>Zaznaczono')
                self.assertContains(response, 'data-document-selection-actions')
                self.assertContains(response, 'data-project-filter-builder-toggle')
                self.assertContains(response, 'data-project-sort-toggle')
                self.assertContains(response, 'aria-label="Szukaj dysków"')
                self.assertNotContains(response, private.name)
                self.assertNotContains(response, self.foreign.name)

    def test_empty_library_landing_keeps_first_drive_and_create_form(self):
        self.workspace = create_workplace_for_user(self.owner, 'Pusty dysk')
        self.login(self.owner)
        base = self.path()
        data = self.get(base + '?q=Nieistniejący&display=grid').json()['data']
        self.assertEqual((data['rows'], data['sidebar'], data['sidebar_window']['count']), ([], [], 0))
        response = self.client.get(base + '?q=Nieistniejący')
        self.assertContains(response, 'Utwórz pierwszy dysk')
        self.assertNotContains(response, 'tasks-empty-state__illustration--drives')
        self.assertContains(self.client.get(base), 'tasks-empty-state__illustration--drives')
        self.assertContains(response, 'Brak dysków w tym Workspace.')
        self.assertNotContains(response, 'aria-label="Lista dysków"')
        self.assertNotContains(response, 'data-document-select-all')
        self.assertContains(response, 'Dyski (<span data-toolbar-list-count-value>0</span>)')
        self.assertNotContains(response, 'data-document-selection-actions')
        self.assertNotContains(response, 'data-document-open-sidebar')
        response = self.client.get(base + 'libraries/create/')
        self.assertContains(response, 'name="name"')
        self.assertContains(response, 'name="visibility"')
        self.assertContains(response, 'app-modal-panel tasks-form-modal documents-modal')
        self.assertContains(response, 'data-documents-sidebar', count=1)
        self.assertContains(response, 'data-project-filter-builder-toggle')

    def test_empty_document_catalogs_skip_illustrations_for_queries_and_filters(self):
        WorkplaceMembership.objects.filter(workplace=self.workspace, user=self.member).update(role='guest')
        for app, params in (
            ('documents', {'library': self.second.pk}),
            ('documents', {'view': 'trash'}),
            ('office', {'view': 'trash'}),
            ('office', {'view': 'templates'}),
        ):
            with self.subTest(app=app, params=params):
                response = self.client.get(self.path(app), params)
                self.assertContains(response, 'tasks-empty-state__illustration--documents')
                self.assertNotContains(response, 'Prześlij pliki lub utwórz folder')
                self.assertNotContains(response, 'Twórz dokumenty, arkusze')
                for field in ('q', 'name'):
                    filtered = self.client.get(self.path(app), {**params, field: 'Nieistniejący'})
                    self.assertContains(filtered, 'tasks-empty-state--text-only')
                    self.assertNotContains(filtered, 'tasks-empty-state__illustration--documents')

    def test_every_drive_directory_uses_one_global_library_sidebar(self):
        suffixes = ('', f'?library={self.library.pk}', f'?library={self.library.pk}&folder={self.child.pk}',
                    '?view=all', '?view=recent', '?view=starred', '?view=trash')
        for base in ('/documents/', self.path()):
            for suffix in suffixes:
                with self.subTest(target=base + suffix):
                    data = self.get(base + suffix).json()['data']
                    self.assertEqual([row['id'] for row in data['sidebar']], [str(self.second.pk), str(self.library.pk)])
                    self.assertEqual(data['sidebar_window']['count'], 2)
                    self.assertEqual(data['sidebar'][1]['color'], '#123456')
                    response = self.client.get(base + suffix, follow=True)
                    self.assertContains(response, 'data-documents-sidebar', count=1)
                    self.assertContains(response, 'documents-sidebar--global', count=1)
                    self.assertNotContains(response, 'data-today-sidebar')
                    self.assertNotContains(response, 'data-documents-sidebar-toggle')
                    self.assertNotContains(response, 'data-documents-sidebar-close')
                    self.assertNotContains(response, 'data-documents-sidebar-backdrop')
                    self.assertNotContains(response, 'class="documents-layout"')
                    self.assertNotContains(response, self.foreign.name)
                    html = response.content.decode()
                    self.assertGreater(html.index('data-documents-sidebar'), html.index('id="app-right-sidebar-content"'))
                    panel = html.split('data-documents-sidebar', 1)[1].split('</section>', 1)[0]
                    links = re.findall(r'<a\b[^>]*>', panel.split('class="app-sidebar-navigation__list"', 1)[1])
                    self.assertEqual(len(links), 3)
                    self.assertIn('title="Wszystkie dyski"', links[0])
                    self.assertIn(f'href="{self.path()}"', links[0])
                    self.assertEqual('aria-current="page"' in links[0], not suffix)
                    self.assertNotIn('data-document-drop', links[0])
                    script = re.search(r'<script[^>]+id="ancore-global-panels-data"[^>]*>(.*?)</script>', html, re.S)
                    self.assertEqual(json.loads(script.group(1))['shell']['sidebar_url'], '')

    def test_drive_and_office_toolbars_keep_filter_sort_and_search(self):
        for office, drive in (('/office/', '/documents/'), (self.path('office'), self.path())):
            for target, search_label in (
                (drive, 'Szukaj dysków'),
                (office, 'Szukaj dokumentów'),
                (f'{drive}?library={self.library.pk}', 'Szukaj na dysku'),
                (f'{drive}?view=all', 'Szukaj plików'),
            ):
                with self.subTest(target=target):
                    response = self.client.get(target, follow=True)
                    self.assertNotContains(response, 'class="documents-display-switch"')
                    self.assertNotContains(response, 'documents-view-selector')
                    self.assertNotContains(response, 'id="office-views-menu"')
                    self.assertContains(response, 'data-project-filter-builder-toggle')
                    self.assertContains(response, 'data-project-sort-toggle')
                    self.assertContains(response, f'aria-label="{search_label}"')
                    toolbar = response.content.decode().split('documents-filterbar"', 1)[1].split('<section class="documents-main"', 1)[0]
                    self.assertLess(toolbar.index('data-toolbar-selection-count'), toolbar.index('data-toolbar-selection-actions'))
                    selection = toolbar.split('data-document-selection-actions', 1)[1].split('</form>', 1)[0]
                    self.assertIn('name="csrfmiddlewaretoken"', selection)
                    self.assertIn('class="tasks-filter-button" data-document-selection-edit hidden', selection)
                    self.assertIn('class="tasks-filter-button" data-document-selection-edit-disabled disabled', selection)
                    self.assertIn('type="submit" class="tasks-filter-button" data-document-selection-remove', selection)
                    self.assertLess(selection.rindex('Edytuj'), selection.index('Usuń'))

    def test_office_create_and_upload_are_in_the_global_sidebar(self):
        base = self.path('office')
        expected_urls = [base + 'create/?type=' + kind for kind in ('word', 'cell', 'slide', 'pdf', 'form', 'board')]
        expected_urls.append(base + 'upload/')
        for route in ('/office/', base):
            for suffix in ('', '?display=grid', '?view=starred'):
                target = route + suffix
                with self.subTest(target=target):
                    response = self.client.get(target, follow=True)
                    self.assertNotContains(response, 'data-today-sidebar')
                    self.assertNotContains(response, 'data-documents-sidebar')
                    html = response.content.decode()
                    panel = html.split('id="app-right-sidebar-content"', 1)[1].split('</aside>', 1)[0]
                    self.assertContains(response, 'aria-controls="office-quick-create"', count=1)
                    toolbar = html.split('class="app-toolbar__actions" data-toolbar-normal-actions', 1)[1].split('</div>', 1)[0]
                    self.assertIn('Utwórz dokument', toolbar)
                    links = re.findall(r'class="documents-card office-create-card" href="([^"]+)"', panel)
                    self.assertEqual(links, expected_urls)
                    navigation = self.client.get(self.path('api', 'v1/navigation/'), {'url': target})
                    self.assertEqual(navigation.status_code, 200)
                    payload = navigation.json()
                    self.assertEqual(payload['shell']['sidebar_url'], '')
                    self.assertIsNone(payload['page']['data']['sidebar_window'])

    def test_office_create_panel_is_inactive_for_trash_and_read_only_catalogs(self):
        for base in ('/office/', self.path('office')):
            with self.subTest(base=base):
                response = self.client.get(base + '?view=trash', follow=True)
                self.assertNotContains(response, 'office-create-card')
                self.assertNotContains(response, 'aria-controls="office-quick-create"')
                self.assertNotContains(response, 'data-today-sidebar')
        WorkplaceMembership.objects.filter(workplace=self.workspace, user=self.member).update(role='guest')
        for base in ('/office/', self.path('office')):
            with self.subTest(base=base):
                response = self.client.get(base, follow=True)
                self.assertNotContains(response, 'office-create-card')
                self.assertNotContains(response, 'aria-controls="office-quick-create"')
                self.assertNotContains(response, 'data-today-sidebar')
                payload = self.get(base).json()
                self.assertTrue(payload['read_only'])
                self.assertEqual((payload['data']['create_url'], payload['data']['upload_url']), ('', ''))

    def test_office_direct_forms_keep_the_create_sidebar_in_the_background(self):
        for base in ('/office/', self.path('office')):
            for suffix, marker in (('create/?type=word', 'data-office-create'), ('upload/', 'data-document-upload-form')):
                with self.subTest(target=base + suffix):
                    response = self.client.get(base + suffix, follow=True)
                    self.assertContains(response, marker, count=1)
                    if marker == 'data-office-create':
                        self.assertContains(response, 'app-modal-panel--compact tasks-form-modal documents-modal')
                    else:
                        self.assertNotContains(response, 'app-modal-panel--compact tasks-form-modal documents-modal')
                    self.assertContains(response, 'class="documents-card office-create-card"', count=7)
                    self.assertNotContains(response, 'data-today-sidebar')
                    self.assertContains(response, '"sidebar_url": ""')

    def test_library_sidebar_load_more_is_independent_and_retains_main_directory_state(self):
        for index in range(25):
            DocumentLibrary.objects.create(owner=self.owner, workplace=self.workspace, name=f'Raport {index:02}')
        for params in (
            {'q': 'Produkt', 'sort': 'name_desc', 'limit': '40'},
            {'library': str(self.library.pk), 'folder': str(self.child.pk), 'q': 'Instrukcja',
             'sort': 'name_desc', 'display': 'grid', 'limit': '40'},
        ):
            with self.subTest(params=params):
                data = self.get(self.path() + '?' + urlencode(params)).json()['data']
                self.assertEqual(len(data['sidebar']), 20)
                self.assertEqual(data['sidebar_window']['count'], 27)
                self.assertEqual(len(data['rows']), 1)
                next_url = data['sidebar_window']['next_url']
                self.assertEqual(urlsplit(next_url).path, self.path())
                query = parse_qs(urlsplit(next_url).query)
                for key, value in params.items():
                    self.assertEqual(query[key], [value])
                self.assertEqual(query['sidebar_library_limit'], ['27'])
                loaded = self.get(next_url).json()['data']
                self.assertEqual(len(loaded['sidebar']), 27)
                self.assertEqual(len({row['id'] for row in loaded['sidebar']}), 27)
                self.assertEqual([row['id'] for row in loaded['rows']], [row['id'] for row in data['rows']])
                self.assertFalse(loaded['sidebar_window']['has_next'])
                self.assertEqual(loaded['sidebar_window']['next_url'], '')
        initial = self.get(self.path() + '?page=2').json()['data']
        self.assertEqual((len(initial['rows']), len(initial['sidebar'])), (20, 20))
        self.assertEqual((initial['window']['count'], initial['sidebar_window']['count']), (27, 27))
        self.assertEqual(parse_qs(urlsplit(initial['window']['next_url']).query), {'limit': ['27']})
        response = self.client.get(self.path())
        self.assertContains(response, 'aria-label="Pokaż więcej: Dyski na liście (20 / 27)"')
        self.assertContains(response, 'aria-label="Pokaż więcej: Dyski w panelu (20 / 27)"')
        expanded_main = self.get(initial['window']['next_url']).json()['data']
        self.assertEqual(len(expanded_main['rows']), 27)
        initial_ids = [row['id'] for row in initial['rows']]
        self.assertEqual([row['id'] for row in expanded_main['rows'][:20]], initial_ids)
        self.assertEqual(expanded_main['sidebar'], initial['sidebar'])

        expanded_sidebar = self.get(self.path() + '?sidebar_library_limit=27').json()['data']
        self.assertEqual(len(expanded_sidebar['sidebar']), 27)
        self.assertEqual([row['id'] for row in expanded_sidebar['rows']], initial_ids)
        next_query = parse_qs(urlsplit(expanded_sidebar['window']['next_url']).query)
        self.assertEqual(next_query, {'limit': ['27'], 'sidebar_library_limit': ['27']})
        legacy_sidebar = self.get(self.path() + '?sidebar_library_page=2').json()['data']
        self.assertEqual(legacy_sidebar['sidebar'], expanded_sidebar['sidebar'])
        self.assertEqual([row['id'] for row in legacy_sidebar['rows']], initial_ids)

        filtered = self.get(self.path() + '?q=Raport&sort=name_desc').json()['data']
        self.assertEqual((len(filtered['rows']), filtered['window']['count']), (20, 25))
        self.assertEqual(filtered['rows'][0]['name'], 'Raport 24')
        filtered_next = filtered['window']['next_url']
        self.assertEqual(parse_qs(urlsplit(filtered_next).query), {'q': ['Raport'], 'sort': ['name_desc'], 'limit': ['25']})
        loaded_filtered = self.get(filtered_next).json()['data']
        self.assertEqual(loaded_filtered['rows'][-1]['name'], 'Raport 00')
        self.assertEqual(loaded_filtered['sidebar'], initial['sidebar'])

    def test_sidebar_expands_through_active_library_beyond_first_window(self):
        for index in range(45):
            DocumentLibrary.objects.create(owner=self.owner, workplace=self.workspace, name=f'Raport {index:02}')
        active = DocumentLibrary.objects.get(owner=self.owner, workplace=self.workspace, name='Raport 24')
        initial = self.get(self.path()).json()['data']
        self.assertEqual(len(initial['sidebar']), 20)
        data = self.get(self.path() + f'?library={active.pk}').json()['data']
        self.assertEqual(len(data['sidebar']), 40)
        self.assertIn(str(active.pk), [row['id'] for row in data['sidebar']])
        self.assertEqual(data['library']['id'], str(active.pk))
        self.assertEqual(data['sidebar_window']['count'], 47)
        response = self.client.get(self.path() + f'?library={active.pk}')
        self.assertContains(response, 'documents-sidebar-library-link is-active')
        self.assertContains(response, f'aria-current="page" title="{active.name}"')

    def test_global_drive_sidebar_keeps_guest_scope_and_direct_form_fallback(self):
        response = self.client.get(self.path('documents', 'libraries/create/'))
        self.assertContains(response, 'data-documents-sidebar', count=1)
        self.assertNotContains(response, 'data-today-sidebar')
        self.assertContains(response, '"sidebar_url": ""')
        self.assertContains(response, 'Nowy dysk')
        WorkplaceMembership.objects.filter(workplace=self.workspace, user=self.member).update(role='guest')
        data = self.get(self.path()).json()
        self.assertTrue(data['read_only'])
        self.assertEqual([row['id'] for row in data['data']['sidebar']], [str(self.second.pk), str(self.library.pk)])
        self.assertEqual([row['id'] for row in data['data']['rows']], [str(self.second.pk), str(self.library.pk)])
        self.assertTrue(all(not (row['can_write'] or row['edit_url'] or row['delete_url']) for row in data['data']['rows']))
        response = self.client.get(self.path())
        self.assertContains(response, 'data-documents-sidebar', count=1)
        self.assertNotContains(response, 'aria-label="Dodaj dysk"')
        self.assertNotContains(response, '<span>Nowy dysk</span>')
        self.assertContains(response, 'aria-label="Zaznacz wszystkie wczytane dyski"', count=1)
        self.assertNotContains(response, 'data-document-edit-url=')
        self.assertNotContains(response, 'data-document-remove-url=')
        self.assertEqual(self.post(self.path('documents', 'libraries/create/'), {'name': 'Nie'}).status_code, 403)

    def test_search_filters_sort_pagination_and_display_session(self):
        Document.objects.bulk_create([Document(owner=self.owner, workplace=self.workspace, library=self.library, title=f'Raport {i:02}', filename=f'raport{i}.txt') for i in range(51)])
        base = self.path() + f'?library={self.library.pk}'
        data = self.get(base + '&q=Raport&page_size=10&page=2&sort=name_desc&display=grid').json()['data']
        self.assertEqual((len(data['rows']), data['window']['page'], data['display']), (40, 2, 'grid'))
        self.assertIn('q=Raport', data['window']['next_url'])
        self.assertEqual(self.get(base).json()['data']['display'], 'grid')
        target = self.path()+f'?library={self.library.pk}&name_op=is_not_empty&file_type=.txt&sort=size_desc'
        data = self.get(target).json()['data']
        self.assertEqual(data['rows'][0]['id'], str(self.document.pk))
        self.assertEqual(data['active_filters'], 2)
        self.assertEqual(data['sort'], 'size_desc')
        self.assertEqual(self.get(self.path()+f'?library={self.library.pk}&name=brak').json()['data']['rows'], [])

    def test_library_and_folder_forms_validate_duplicates_and_keep_color(self):
        create = self.path('documents', 'libraries/create/')
        form = self.get(create, HTTP_X_DOCUMENT_MODAL='true').json()
        self.assertEqual(form['type'], 'document-form')
        self.assertEqual(form['data']['color_kind'], 'library')
        self.assertFalse(form['data']['form']['compact'])
        invalid = self.post(create, {'name': 'produkt', 'color': '#aabbcc', 'description': 'Szkic'})
        self.assertEqual(invalid.status_code, 400)
        invalid_form = invalid.json()['data']['form']
        self.assertFalse(invalid_form['compact'])
        fields = {field['name']: field for field in invalid_form['fields']}
        self.assertTrue(fields['name']['errors'])
        self.assertEqual(fields['color']['value'], '#aabbcc')
        self.assertEqual(self.post(create, {'name': 'Nowy dysk', 'color': '#aabbcc'}).status_code, 200)
        library = DocumentLibrary.objects.get(name='Nowy dysk')
        self.assertEqual((library.owner_id, library.workplace_id, library.color), (self.owner.pk, self.workspace.pk, '#aabbcc'))
        edit = self.path('documents', f'libraries/{library.pk}/edit/')
        self.assertFalse(self.get(edit).json()['data']['form']['compact'])
        self.assertContains(self.client.get(edit, HTTP_X_DOCUMENT_MODAL='true'),
                            'app-modal-panel tasks-form-modal documents-modal')
        create = self.path('documents', 'folders/create/')+f'?library={library.pk}'
        self.assertEqual(self.post(create, {'name': '../Nie', 'color': '#ffd855'}).status_code, 400)
        self.assertEqual(self.post(create, {'name': 'Nowy folder', 'color': '#654321'}).status_code, 200)
        folder = Folder.objects.get(name='Nowy folder')
        self.assertEqual((folder.owner_id, folder.library_id, folder.color), (self.owner.pk, library.pk, '#654321'))

    def test_library_catalog_actions_return_to_the_same_window(self):
        window = {'limit': '40', 'sidebar_library_limit': '20', 'q': 'dysk', 'sort': 'name_desc'}
        catalog = self.path() + '?' + urlencode(window)
        space = make_space(user=self.owner, workplace=self.workspace, name='Przestrzeń z dyskiem')
        SpaceMembership.objects.create(space=space, user=self.member, role='member')
        for use_api, base in ((True, self.path()), (False, '/documents/')):
            with self.subTest(base=base):
                library = DocumentLibrary.objects.create(
                    owner=self.owner, workplace=self.workspace, name='Dysk do zmiany z katalogu',
                )
                data = self.get(base + '?' + urlencode(window)).json()['data']
                row = next(row for row in data['rows'] if row['id'] == str(library.pk))
                space_row = next(row for row in data['rows'] if row['id'] == str(space.drive.pk))
                self.assertTrue(space_row['can_write'])
                self.assertTrue(space_row['space_linked'])
                self.assertFalse(space_row['space_settings_url'])
                self.assertEqual((space_row['edit_url'], space_row['delete_url']), ('', ''))
                settings_url = self.path('settings') + f'?section=drives&drive={library.pk}'
                self.assertURLEqual(row['edit_url'], settings_url)
                delete = urlsplit(row['delete_url'])
                self.assertEqual(delete.path, self.path('documents', f'libraries/{library.pk}/delete/'))
                self.assertEqual(parse_qs(delete.query), {'from_catalog': ['1'], **{key: [value] for key, value in window.items()}})
                direct_form = self.client.get(row['edit_url'])
                self.assertContains(direct_form, f'Ustawienia dysku · {library.name}')
                self.assertNotContains(direct_form, 'data-document-dialog')

                changes = {'name': 'Zmieniony dysk z katalogu'}
                legacy_edit = self.path('documents', f'libraries/{library.pk}/edit/?{delete.query}')
                if use_api:
                    edited = self.post(legacy_edit, changes)
                    self.assertEqual(edited.status_code, 200)
                    self.assertURLEqual(edited.json()['redirect'], catalog)
                else:
                    self.assertRedirects(self.client.post(legacy_edit, changes), catalog)
                library.refresh_from_db()
                self.assertEqual(library.name, changes['name'])

                if use_api:
                    deleted = self.post(row['delete_url'], {})
                    self.assertEqual(deleted.status_code, 200)
                    self.assertURLEqual(deleted.json()['redirect'], catalog)
                else:
                    self.assertRedirects(self.client.post(row['delete_url']), catalog)
                self.assertFalse(DocumentLibrary.objects.filter(pk=library.pk).exists())

        self.login(self.owner)
        owner_index = self.get(self.path()).json()['data']['rows']
        owner_space_row = next(row for row in owner_index if row['id'] == str(space.drive.pk))
        self.assertTrue(owner_space_row['space_linked'])
        settings_url = urlsplit(owner_space_row['space_settings_url'])
        self.assertEqual(settings_url.path, self.path('settings'))
        self.assertEqual(parse_qs(settings_url.query), {'section': ['spaces'], 'space': [space.slug]})
        self.assertEqual((owner_space_row['edit_url'], owner_space_row['delete_url']), ('', ''))
        response = self.client.get(self.path())
        self.assertContains(response, f'data-document-space-settings-url="{escape(owner_space_row["space_settings_url"])}"')

    def test_drive_and_office_require_a_valid_batch_and_save_every_file(self):
        for app, model, query in (
            ('documents', Document, f'?library={self.library.pk}&folder={self.folder.pk}'),
            ('office', WorkspaceDocument, ''),
        ):
            for base, count in ((f'/{app}/', 2), (self.path(app), 20)):
                target = f'{base}upload/{query}'
                with self.subTest(target=target):
                    modal = self.get(target).json()['data']
                    self.assertEqual(modal['max_files'], 20)
                    field = modal['form']['fields'][0]
                    self.assertEqual(field['name'], 'files')
                    self.assertTrue(field['multiple'])
                    self.assertTrue(field['required'])
                    before = model.objects.count()
                    for files in ([], [SimpleUploadedFile(f'{i}.txt', b'OK') for i in range(21)]):
                        response = self.post(target, {'files': files})
                        self.assertEqual(response.status_code, 400)
                        self.assertTrue(response.json()['data']['form']['fields'][0]['errors'])
                        self.assertEqual(model.objects.count(), before)

                    invalid = self.post(target, {'files': [
                        SimpleUploadedFile('ok.txt', b'OK'),
                        SimpleUploadedFile('zly.pdf', b'not a PDF'),
                        SimpleUploadedFile('pusty.txt', b''),
                    ]})
                    self.assertEqual(invalid.status_code, 400)
                    errors = invalid.json()['data']['form']['fields'][0]['errors']
                    self.assertEqual(len(errors), 2)
                    self.assertIn('zly.pdf', errors[0])
                    self.assertIn('pusty.txt', errors[1])
                    self.assertEqual(model.objects.count(), before)

                    names = [f'partia-{count}-{i}.txt' for i in range(count)]
                    response = self.post(target, {'files': [SimpleUploadedFile(name, b'OK') for name in names]})
                    self.assertEqual(response.status_code, 200)
                    uploaded = model.objects.filter(owner=self.owner, workplace=self.workspace, filename__in=names)
                    self.assertCountEqual(uploaded.values_list('filename', flat=True), names)

    def test_upload_uses_original_signature_limits_and_private_storage(self):
        target = self.path('documents', 'upload/')+f'?library={self.library.pk}&folder={self.folder.pk}'
        invalid = self.post(target, {'files': SimpleUploadedFile('zly.png', b'not an image')})
        self.assertEqual(invalid.status_code, 400)
        self.assertTrue(invalid.json()['data']['upload'])
        before = Document.objects.count()
        self.assertEqual(self.post(target, {'files': [SimpleUploadedFile(f'{i}.txt', b'QA') for i in range(21)]}).status_code, 400)
        self.assertEqual(Document.objects.count(), before)
        response = self.post(target, {'files': [SimpleUploadedFile('pierwszy.txt', b'QA'), SimpleUploadedFile('drugi.txt', b'Drugi')]})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(Document.objects.filter(folder=self.folder).count(), 2)
        item = Document.objects.get(filename='pierwszy.txt')
        self.assertEqual(item.owner_id, self.owner.pk)
        self.assertTrue(self.storage.exists(item.file.name))
        download = self.client.get(self.path('documents', f'{item.pk}/download/'))
        self.assertEqual(b''.join(download.streaming_content), b'QA')
        self.assertEqual(download['Cache-Control'], 'private, no-store')

    def test_move_keeps_domain_subtree_guards_and_current_return_location(self):
        target = self.path('documents', f'folders/{self.folder.pk}/move/')
        options = self.get(target).json()['data']['form']['fields'][0]['choices']
        self.assertNotIn(f'folder:{self.child.pk}', [option['value'] for option in options])
        invalid = self.post(target, {'target': f'folder:{self.child.pk}'}, HTTP_X_DOCUMENT_MOVE='true')
        self.assertEqual(invalid.status_code, 400)
        self.assertIn('podfolderu', invalid.json()['data']['form']['fields'][0]['errors'][0])
        self.assertEqual(self.post(target, {'target': f'library:{self.second.pk}'}).status_code, 200)
        self.document.refresh_from_db()
        self.child.refresh_from_db()
        self.assertEqual((self.document.library_id, self.child.library_id), (self.second.pk, self.second.pk))
        self.assertEqual(self.document.revision, 2)

    def test_metadata_cannot_select_foreign_library_or_overwrite_editor_revision(self):
        target = self.path('documents', f'{self.document.pk}/')
        data = self.get(target).json()['data']
        self.assertFalse(any(field['name'] in {'owner', 'workplace', 'file', 'tags', 'revision'} for field in data['form']['fields']))
        self.assertEqual(self.post(target, {'title': 'X', 'folder': '99999'}).status_code, 400)
        Document.objects.filter(pk=self.document.pk).update(revision=7)
        self.assertEqual(self.post(target, {'title': 'Nowa nazwa', 'description': 'Opis', 'folder': self.folder.pk}).status_code, 200)
        self.document.refresh_from_db()
        self.assertEqual((self.document.revision, self.document.folder_id), (7, self.folder.pk))

    def test_preview_is_bounded_data_with_controlled_urls_and_archive_entries(self):
        data = self.get(self.path('documents', f'{self.document.pk}/preview/')).json()['data']
        self.assertEqual(data['title'], 'Instrukcja.txt')
        self.assertEqual(data['preview']['kind'], 'text')
        self.assertIn('<script>nie wykonuj</script>', data['preview']['text'])
        self.assertNotIn('html', data)
        buffer = BytesIO()
        with zipfile.ZipFile(buffer, 'w') as archive:
            archive.writestr('instrukcja.txt', 'Zawartość')
        self.document.filename = 'archiwum.zip'
        self.document.file.save('archiwum.zip', ContentFile(buffer.getvalue()))
        result = self.get(self.path('documents', f'{self.document.pk}/preview/')).json()['data']
        self.assertEqual(result['title'], 'Instrukcja.zip')
        self.assertEqual(result['preview']['kind'], 'archive')
        self.assertEqual(result['preview']['entries'][0]['name'], 'instrukcja.txt')

    def test_star_trash_restore_preserve_filters_and_invalidate_office_session(self):
        values = {'scope': 'workspace', 'view': 'starred', 'name': 'Instr', 'name_op': 'contains', 'display': 'grid', 'page_size': 25}
        response = self.post(self.path('documents', f'{self.document.pk}/star/'), values)
        self.assertIn('name=Instr', response.json()['redirect'])
        self.assertNotIn('library=', response.json()['redirect'])
        self.document.refresh_from_db()
        self.assertTrue(self.document.favorited_by.filter(pk=self.member.pk).exists())
        key = self.document.office_key
        self.assertEqual(self.post(self.path('documents', f'{self.document.pk}/trash/'), values).status_code, 200)
        self.assertEqual(self.get(self.path('documents', f'{self.document.pk}/preview/')).status_code, 404)
        self.document.refresh_from_db()
        self.assertNotEqual(self.document.office_key, key)
        trash = self.get(self.path()+'?scope=workspace&view=trash').json()['data']
        row = next(row for row in trash['rows'] if row['id'] == str(self.document.pk))
        self.assertEqual(row['name'], 'Instrukcja.txt')
        self.assertTrue(row['restore_url'])
        self.assertTrue(all(not row[name] for name in ('edit_url', 'preview_url', 'editor_url', 'download_url', 'star_url', 'trash_url', 'move_url')))
        self.assertEqual(self.post(self.path('documents', f'{self.document.pk}/restore/'), {'view': 'trash'}).status_code, 200)
        self.document.refresh_from_db()
        self.assertIsNone(self.document.deleted_at)

    def test_drive_and_office_trash_dates_navigation_and_restore(self):
        deleted = timezone.now().replace(year=2025, month=1, day=10, hour=12)
        for app, item, title in (('documents', self.document, 'Dysk'), ('office', self.text, 'Dokumenty')):
            type(item).objects.filter(pk=item.pk).update(deleted_at=deleted)
            for base in (self.path(app), f'/{app}/'):
                landing = self.get(base).json()['data']
                self.assertEqual(landing['trash_view_url'], self.path(app) + '?view=trash')
                self.assertContains(self.client.get(base, follow=True), f'href="{landing["trash_view_url"]}"')
                for display in ('list', 'grid'):
                    url = f'{base}?view=trash&display={display}'
                    with self.subTest(url=url):
                        page = self.get(url).json()
                        data = page['data']
                        self.assertEqual(page['title'], f'Kosz · {title}')
                        self.assertEqual(data['folder_url'], self.path(app))
                        self.assertEqual(data['view'], 'trash')
                        self.assertEqual(data['display'], display)
                        row, = data['rows']
                        self.assertEqual(row['deleted'], '10.01.2025')
                        self.assertEqual(row['restore_url'], self.path(app, f'{item.pk}/restore/'))
                        response = self.client.get(url, follow=True)
                        self.assertContains(response, 'Wróć')
                        self.assertContains(response, 'Szukaj w koszu')
                        self.assertContains(response, 'Usunięto')
                        self.assertContains(response, row['deleted'])
                        self.assertContains(response, f'data-document-restore-url="{row["restore_url"]}"')
                        self.assertContains(response, 'data-document-selection-restore')
                        self.assertNotContains(response, 'data-document-selection-remove')
            restored = self.post(row['restore_url'], data['return_values'])
            self.assertEqual(restored.status_code, 200)
            target = urlsplit(restored.json()['redirect'])
            self.assertEqual(target.path, self.path(app))
            self.assertEqual(parse_qs(target.query)['view'], ['trash'])
            self.assertEqual(parse_qs(target.query)['display'], ['grid'])
            item.refresh_from_db()
            self.assertIsNone(item.deleted_at)

    def test_drive_and_office_trash_never_offer_restore_to_workspace_guests(self):
        WorkplaceMembership.objects.filter(workplace=self.workspace, user=self.member).update(role='guest')
        for app, item in (('documents', self.document), ('office', self.text)):
            with self.subTest(app=app):
                type(item).objects.filter(pk=item.pk).update(deleted_at=timezone.now())
                url = self.path(app) + '?view=trash'
                page = self.get(url).json()
                self.assertTrue(page['read_only'])
                self.assertFalse(page['data']['rows'][0]['restore_url'])
                self.assertNotContains(self.client.get(url), 'data-document-restore-url=')
                self.assertEqual(self.post(self.path(app, f'{item.pk}/restore/'), {}).status_code, 403)
                item.refresh_from_db()
                self.assertIsNotNone(item.deleted_at)

    def test_nonempty_drive_and_folder_deletion_keep_all_content(self):
        self.assertEqual(self.post(self.path('documents', f'libraries/{self.library.pk}/delete/'), {}).status_code, 200)
        response = self.post(self.path('documents', f'libraries/{self.library.pk}/delete/?from_catalog=1'), {})
        self.assertEqual(response.status_code, 409)
        self.assertIn('Można usunąć tylko pusty dysk.', response.json()['message'])
        self.assertEqual(self.post(self.path('documents', f'folders/{self.folder.pk}/delete/'), {}).status_code, 200)
        self.assertTrue(DocumentLibrary.objects.filter(pk=self.library.pk).exists())
        self.assertTrue(Folder.objects.filter(pk=self.folder.pk).exists())
        self.assertTrue(Document.objects.filter(pk=self.document.pk).exists())

    def test_office_create_all_types_returns_editor_separately_without_duplicate_storage(self):
        for kind, extension in (('word', 'DOCX'), ('cell', 'XLSX'), ('slide', 'PPTX'),
                                ('pdf', 'PDF'), ('form', 'PDF'), ('board', 'BOARD')):
            with self.subTest(kind=kind):
                target = self.path('office', f'create/?type={kind}')
                data = self.get(target).json()['data']
                self.assertEqual(data['action'], target)
                self.assertTrue(data['form']['compact'])
                self.assertEqual([(field['name'], field['label']) for field in data['form']['fields']],
                                 [('title', 'Nazwa pliku')])
                response = self.post(data['action'], {'title': f'Nowy {kind}'}, HTTP_X_DOCUMENT_MODAL='true')
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()['redirect'], self.path('office'))
                item = WorkspaceDocument.objects.get(title=f'Nowy {kind}')
                self.assertEqual((item.owner_id, item.extension, item.is_pdf_form),
                                 (self.owner.pk, extension, kind == 'form'))
                self.assertEqual(response.json()['editor_url'], self.path('office', f'{item.pk}/editor/'))
                if kind != 'board':
                    self.assertTrue(self.storage.exists(item.file.name))

    def test_office_create_preserves_selected_format_after_invalid_name(self):
        target = '/office/create/?type=cell'
        response = self.post(target, {'title': ' '})
        self.assertEqual(response.status_code, 400)
        data = response.json()['data']
        self.assertEqual(data['action'], target)
        self.assertTrue(data['form']['compact'])
        self.assertTrue(data['form']['fields'][0]['errors'])
        response = self.post(data['action'], {'title': 'Nowy arkusz', 'kind': 'word'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(WorkspaceDocument.objects.get(title='Nowy arkusz').filename, 'Nowy arkusz.xlsx')

    def test_document_edit_matches_template_checkbox_and_file_controls_in_both_renderers(self):
        upload = SimpleUploadedFile('Plan.docx', blank_file('word').read())
        self.assertEqual(self.post(self.path('office', 'upload/'), {'files': upload}).status_code, 200)
        document = WorkspaceDocument.objects.get(filename='Plan.docx')
        target = self.path('office', f'{document.pk}/')
        self.assertEqual(self.post(target, {
            'title': 'Plan', 'revision': document.revision, 'is_template': 'on',
        }).status_code, 200)
        fields = self.get(target).json()['data']['form']['fields']
        self.assertEqual([(field['name'], field['type']) for field in fields if not field['hidden']],
                         [('title', 'text'), ('is_template', 'checkbox'), ('replacement', 'file')])
        self.assertTrue(next(field for field in fields if field['name'] == 'is_template')['checked'])
        html = self.client.get(target, HTTP_X_DOCUMENT_MODAL='true').content.decode()
        self.assertRegex(html, r'<input type="checkbox" name="is_template"[^>]*class="tasks-row-checkbox"[^>]*checked')
        self.assertRegex(html, r'app-form-field app-form-wide">\s*<label for="id_replacement">')

    def test_office_upload_templates_and_copy_are_independent(self):
        upload = SimpleUploadedFile('Wzor.docx', blank_file('word').read())
        self.assertEqual(self.post(self.path('office', 'upload/'), {'files': upload}).status_code, 200)
        item = WorkspaceDocument.objects.get(filename='Wzor.docx')
        self.assertEqual(self.post(self.path('office', f'{item.pk}/template/'), {'return_query': 'view=templates&q=Wzor'}).status_code, 200)
        form = self.get(self.path('office', 'templates/create/')).json()['data']['form']
        self.assertTrue(form['compact'])
        template = next(field for field in form['fields'] if field['name'] == 'template')
        self.assertEqual(template['choices'][0], {'value': '', 'label': 'Wybierz szablon'})
        original = self.storage.open(item.file.name).read()
        response = self.post(self.path('office', 'templates/create/'), {'template': item.pk, 'title': 'Kopia szablonu'})
        self.assertEqual(response.status_code, 200)
        copy = WorkspaceDocument.objects.get(title='Kopia szablonu')
        self.assertNotEqual((copy.pk, copy.office_key, copy.file.name), (item.pk, item.office_key, item.file.name))
        self.assertFalse(copy.is_template)
        self.assertEqual(self.storage.open(copy.file.name).read(), original)
        self.assertIn('editor_url', response.json())
        WorkspaceDocument.objects.filter(pk=item.pk).update(revision=item.revision + 1)
        stale = self.post(self.path('office', f'{item.pk}/'), {'title': 'Stary szkic', 'revision': item.revision})
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.json()['type'], 'document-form')
        self.assertTrue(stale.json()['data']['form']['errors'])
        item.refresh_from_db()
        self.assertEqual(item.title, 'Wzor.docx')
        invalid = self.post(self.path('office', 'templates/create/'), {'template': self.document.pk, 'title': 'Nie'})
        self.assertEqual(invalid.status_code, 400)

    def test_legacy_text_saves_clean_content_and_rejects_stale_revision(self):
        target = self.path('office', f'{self.text.pk}/')
        self.assertEqual(self.get(target).json()['type'], 'office-text')
        result = self.post(target, {'title': 'React tekst', 'content': '<p onclick="x()"><b>Treść</b></p><script>x()</script>', 'revision': 1})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()['revision'], 2)
        self.text.refresh_from_db()
        self.assertIn('<strong>Treść</strong>', self.text.content)
        self.assertNotIn('onclick', self.text.content)
        self.assertNotIn('<script>', self.text.content)
        conflict = self.post(target, {'title': 'Stary szkic', 'content': '<p>Stara treść</p>', 'revision': 1})
        self.assertEqual(conflict.status_code, 409)
        self.assertIn('__all__', conflict.json()['errors'])
        self.text.refresh_from_db()
        self.assertEqual(self.text.title, 'React tekst')
        self.assertEqual(self.get(self.path('office', 'create/text/')).json()['type'], 'office-text')

    @override_settings(ONLYOFFICE_URL='', ONLYOFFICE_JWT_SECRET='')
    def test_suite_unavailable_board_and_rename_keep_file_and_revision(self):
        self.post(self.path('office', 'create/'), {'kind': 'word', 'title': 'Edytor'})
        item = WorkspaceDocument.objects.get(title='Edytor')
        data = self.get(self.path('office', f'{item.pk}/editor/')).json()['data']
        self.assertIsNone(data['editor_config'])
        self.assertFalse(data['drive'])
        key, revision, filename = item.office_key, item.revision, item.filename
        self.assertEqual(self.post(self.path('office', f'{item.pk}/rename/'), {'title': 'Nowa nazwa'}).json()['title'], 'Nowa nazwa')
        item.refresh_from_db()
        self.assertEqual((item.office_key, item.revision, item.filename), (key, revision, filename))
        self.assertEqual(self.post(self.path('office', f'{item.pk}/rename/'), {'title': ''}).status_code, 400)
        self.post(self.path('office', 'create/'), {'kind': 'board', 'title': 'Tablica'})
        board = WorkspaceDocument.objects.get(title='Tablica')
        self.assertEqual(self.get(self.path('office', f'{board.pk}/editor/')).json()['data']['board_url'], self.path('office', f'{board.pk}/board/'))
        self.document.filename = 'plik.docx'
        self.document.save()
        drive = self.get(self.path('documents', f'{self.document.pk}/editor/')).json()['data']
        self.assertTrue(drive['drive'])
        self.assertIn(f'folder={self.child.pk}', drive['back_url'])

    def test_member_scope_revocation_auth_csrf_methods_and_protected_downloads(self):
        encoded = json.dumps(self.get(self.path()).json(), ensure_ascii=False)
        self.assertNotIn(self.foreign.name, encoded)
        for target in (self.path()+f'?library={self.foreign.pk}', self.path('documents', f'libraries/{self.foreign.pk}/edit/')):
            self.assertEqual(self.get(target).status_code, 404)
        foreign_path = scoped_workplace_app_path(self.other, 'documents')
        self.assertEqual(self.get(foreign_path).status_code, 403)
        guarded = Client(enforce_csrf_checks=True)
        self.login(self.member, guarded)
        self.assertEqual(guarded.post(self.endpoint(self.path('documents', 'libraries/create/')), {'name': 'Nie'}).status_code, 403)
        self.assertEqual(self.get(self.path('documents', f'{self.document.pk}/trash/')).status_code, 405)
        self.assertEqual(self.get(self.path('documents', f'{self.document.pk}/download/')).status_code, 404)
        self.assertEqual(self.get(self.path('documents', f'{self.document.pk}/history/')).status_code, 404)
        self.assertEqual(self.get(self.path('office', f'{self.text.pk}/board/save/')).status_code, 404)
        WorkplaceMembership.objects.filter(workplace=self.workspace, user=self.member).delete()
        self.assertEqual(self.get(self.path()).status_code, 403)
        self.assertEqual(self.client.get(self.path('documents', f'{self.document.pk}/download/')).status_code, 302)
        self.client.logout()
        self.assertEqual(self.get(self.path()).status_code, 401)
