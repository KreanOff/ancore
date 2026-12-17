import json
import tempfile
from xml.etree import ElementTree

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.files.base import ContentFile
from django.core.files.storage import FileSystemStorage
from django.template import Context, Engine
from django.test import Client, SimpleTestCase, TestCase, override_settings
from django.utils import timezone

from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import scoped_workplace_app_path

from .editor_views import RECENT_DOCUMENTS_SESSION_KEY
from .models import Document as DriveFile
from .models import WorkspaceDocument as Document


class DocumentIconTemplateTests(SimpleTestCase):
    def test_catalog_symbols_cover_all_files_and_creation_shortcuts(self):
        sprite = ElementTree.parse(settings.BASE_DIR / 'static/img/documents/marathon.svg')
        symbols = {node.get('id') for node in sprite.findall('{*}symbol')}
        types = json.loads((settings.BASE_DIR / 'frontend/app/src/documents/fileIcons.json').read_text())
        self.assertEqual(symbols, set(types) | {'folder', 'folder-open', 'hard-drive'})
        ids = {node.get('id') for node in sprite.iter() if node.get('id')}
        for use in sprite.iterfind('.//{*}use'):
            self.assertIn(use.get('href').removeprefix('#'), ids)

    def test_file_icons_render_without_a_custom_tag_library(self):
        engine = Engine(
            dirs=[settings.BACKEND_DIR / 'documents' / 'templates'],
            libraries={'static': 'django.templatetags.static'},
        )
        template = engine.get_template('documents/includes/file_icon.html')
        cases = (
            (Document(kind=Document.Kind.TEXT), 'text'),
            (Document(kind=Document.Kind.BOARD), 'board'),
            (Document(kind=Document.Kind.FILE, filename='Wniosek.pdf', is_pdf_form=True), 'form'),
            (DriveFile(filename='Raport.PDF'), 'pdf'),
            (DriveFile(filename='Raport.docx'), 'word'),
            (DriveFile(filename='Dane.tsv'), 'excel'),
            (DriveFile(filename='Slajdy.pptx'), 'powerpoint'),
            (DriveFile(filename='Kadr.png'), 'image'),
            (DriveFile(filename='Kopia.zip'), 'archive'),
            (DriveFile(filename='Koncert.mp3'), 'audio'),
            (DriveFile(filename='Klip.mp4'), 'video'),
            (DriveFile(filename='Dane.json'), 'code'),
            (DriveFile(filename='Dane.unknown'), 'generic'),
            (object(), 'generic'),
        )
        for document, variant in cases:
            with self.subTest(variant=variant):
                icon = ElementTree.fromstring(template.render(Context({'document': document})))
                self.assertEqual(icon.tag, 'svg')
                self.assertEqual(icon.get('aria-hidden'), 'true')
                self.assertIn(f'documents-type-icon--{variant}', icon.get('class').split())
                self.assertTrue(icon.find('use').get('href').endswith(f'/img/documents/marathon.svg#{variant}'))


@override_settings(ONLYOFFICE_URL='')
class RecentOfficeDocumentsTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.owner = users.create_user(username='recent-office-owner', email='recent-office-owner@example.test')
        cls.guest = users.create_user(username='recent-office-guest', email='recent-office-guest@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Bieżący Workspace')
        cls.other = create_workplace_for_user(cls.owner, 'Inny Workspace')
        WorkplaceMembership.objects.create(workplace=cls.workspace, user=cls.guest, role='guest')

    def setUp(self):
        self.base = scoped_workplace_app_path(self.workspace, 'office')
        self.login(self.client, self.owner)

    def login(self, client, user):
        client.force_login(user)
        session = client.session
        session['active_workplace_id'] = self.workspace.pk
        session.save()

    def document(self, title, **overrides):
        return Document.objects.create(**{'owner': self.owner, 'workplace': self.workspace, 'title': title, **overrides})

    def page(self, target, client=None):
        api = scoped_workplace_app_path(self.workspace, 'api', 'v1/page/')
        return (client or self.client).get(api, {'url': target})

    def test_recent_pdf_and_form_icons_are_loaded_in_one_query(self):
        from django.test import RequestFactory

        from .editor_views import _recent_documents, _remember_document

        request = RequestFactory().get(self.base + 'recent/')
        request.user = self.owner
        request.workplace = self.workspace
        request.session = {}
        pdf = self.document('Raport', kind=Document.Kind.FILE, filename='Raport.pdf')
        form = self.document('Wniosek', kind=Document.Kind.FILE, filename='Wniosek.pdf', is_pdf_form=True)
        _remember_document(request, pdf)
        _remember_document(request, form)

        with self.assertNumQueries(1):
            items = _recent_documents(request)
        self.assertEqual([row['name'] for row in items], ['Wniosek.pdf', 'Raport.pdf'])
        self.assertEqual([(row['id'], row['variant']) for row in items], [
            (str(form.pk), 'form'), (str(pdf.pk), 'pdf'),
        ])

    def test_last_ten_opened_files_refresh_names_and_ignore_catalog_filters(self):
        opened = [self.document(f'Dokument {number}') for number in range(12)]
        self.document('Najnowszy nieotwarty dokument')
        self.assertEqual(self.client.get('/office/recent/', follow=True).json(), {'recent_documents': []})
        for item in opened:
            self.assertEqual(self.page(f'/office/{item.pk}/').status_code, 200)
        self.assertEqual(self.page(f'{self.base}{opened[0].pk}/').status_code, 200)
        Document.objects.filter(pk=opened[0].pk).update(title='Zmieniony tytuł')
        Document.objects.filter(pk=opened[-1].pk).update(deleted_at=timezone.now())
        opened[-2].delete()
        expected = [str(opened[0].pk), *(str(item.pk) for item in reversed(opened[1:-2]))]

        response = self.client.get(self.base + 'recent/')
        self.assertEqual(response['Cache-Control'], 'private, no-store')
        items = response.json()['recent_documents']
        self.assertEqual([row['id'] for row in items], expected)
        self.assertEqual(items[0], {
            'id': str(opened[0].pk), 'name': 'Zmieniony tytuł', 'variant': 'text',
            'url': f'{self.base}{opened[0].pk}/', 'full_editor': False, 'preview': False,
        })
        self.assertEqual(self.page('/office/recent/').json()['recent_documents'], items)
        catalog_url = self.base + '?q=Brak dopasowań&display=grid&view=starred'
        response = self.page(catalog_url)
        self.assertEqual(response['Cache-Control'], 'no-store')
        catalog = response.json()['data']
        self.assertEqual(catalog['rows'], [])
        self.assertEqual(catalog['recent_documents'], items)
        self.assertEqual(catalog['recent_url'], self.base + 'recent/')
        response = self.client.get(catalog_url)
        self.assertEqual(response['Cache-Control'], 'private, no-store')
        self.assertEqual(response.context['recent_documents'], items)
        self.assertEqual(self.page(self.base + '?view=trash').json()['data']['recent_documents'], [])
        self.assertEqual(self.client.post(self.base + 'recent/').status_code, 405)

    def test_records_preview_full_editor_and_download_after_successful_open(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        field = Document._meta.get_field('file')
        self.addCleanup(setattr, field, 'storage', field.storage)
        field.storage = FileSystemStorage(directory.name)
        document = self.document('Plik tekstowy', kind=Document.Kind.FILE, filename='plik.txt')
        document.file.save('plik.txt', ContentFile(b'Tresc testowa'))
        missing = self.document('Brak pliku', kind=Document.Kind.FILE, filename='brak.txt', file='brak.txt')
        board = self.document('Tablica', kind=Document.Kind.BOARD, content='{}')
        word = self.document('Dokument Word', kind=Document.Kind.FILE, filename='Word.docx')
        text = self.document('Dokument do pobrania')
        self.assertEqual(self.page(f'{self.base}{missing.pk}/preview/').status_code, 200)
        self.assertEqual(self.client.get(f'{self.base}{missing.pk}/download/').status_code, 404)
        self.assertEqual(self.client.get(f'{self.base}{board.pk}/board/').status_code, 200)
        self.assertEqual(self.client.get(f'{self.base}{board.pk}/preview/').status_code, 302)
        self.assertEqual(self.client.head(f'{self.base}{board.pk}/editor/').status_code, 405)
        self.assertEqual(self.client.get(self.base + 'recent/').json()['recent_documents'], [])

        self.assertEqual(self.page(f'{self.base}{document.pk}/preview/').status_code, 200)
        self.assertEqual(self.client.get(f'{self.base}{board.pk}/editor/').status_code, 200)
        self.assertEqual(self.page(f'{self.base}{word.pk}/editor/').status_code, 200)
        download = self.client.get(f'{self.base}{text.pk}/download/')
        self.assertEqual(download.status_code, 200)
        self.assertTrue(b''.join(download.streaming_content).startswith(b'PK'))
        items = self.client.get(self.base + 'recent/').json()['recent_documents']
        self.assertEqual([(row['id'], row['preview'], row['full_editor'], row['url']) for row in items], [
            (str(text.pk), False, False, f'{self.base}{text.pk}/'),
            (str(word.pk), False, True, f'{self.base}{word.pk}/editor/'),
            (str(board.pk), False, True, f'{self.base}{board.pk}/editor/'),
            (str(document.pk), True, False, f'{self.base}{document.pk}/preview/'),
        ])

    def test_uses_personal_workspace_history_and_resolves_current_access(self):
        member_document = self.document('Otwarty przez właściciela')
        guest_document = self.document('Otwarty przez gościa')
        other_document = self.document('Otwarty w innym Workspace', workplace=self.other)
        wrong_owner = self.document('Dokument innego właściciela', owner=self.guest)
        guest = Client()
        self.login(guest, self.guest)

        self.assertEqual(self.client.get(f'{self.base}{member_document.pk}/').status_code, 200)
        other = scoped_workplace_app_path(self.other, 'office')
        self.assertEqual(self.client.get(f'{other}{other_document.pk}/').status_code, 200)
        self.assertEqual(self.client.get(f'{self.base}{wrong_owner.pk}/').status_code, 404)
        # Persisted IDs alone never authorize returning another owner's current title or URL.
        session = self.client.session
        session[RECENT_DOCUMENTS_SESSION_KEY] = [
            *session[RECENT_DOCUMENTS_SESSION_KEY],
            {'identity': [self.owner.pk, self.workspace.pk, Document._meta.label_lower, str(wrong_owner.pk)]},
            {'identity': [self.owner.pk, self.workspace.pk, Document._meta.label_lower, str(other_document.pk)]},
        ]
        session.save()

        self.assertEqual(guest.get(self.base + 'recent/').json()['recent_documents'], [])
        self.assertEqual(self.page(f'{self.base}{guest_document.pk}/', client=guest).status_code, 200)
        guest_catalog = self.page(self.base, client=guest).json()
        self.assertTrue(guest_catalog['read_only'])
        self.assertEqual([row['id'] for row in guest_catalog['data']['recent_documents']], [str(guest_document.pk)])
        owner_items = self.client.get(self.base + 'recent/').json()['recent_documents']
        self.assertEqual([row['id'] for row in owner_items], [str(member_document.pk)])
        self.assertEqual([row['id'] for row in self.client.get(other + 'recent/').json()['recent_documents']], [str(other_document.pk)])
