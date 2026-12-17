import codecs
from types import SimpleNamespace

from django.contrib.auth.models import AnonymousUser
from django.contrib.staticfiles import finders
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.template.loader import render_to_string
from django.templatetags.static import static
from django.test import SimpleTestCase, override_settings

from workplaces.navigation import SIDEBAR_FAVORITE_DEFINITIONS

from .upload_validation import validate_attachment_upload, validate_image_upload


class FaviconTests(SimpleTestCase):
    @override_settings(ALLOW_IP_HOSTS=False, SECURE_SSL_REDIRECT=False)
    def test_browser_fallback_redirects_to_ancore_icon(self):
        icon = 'img/marathon/favicon.svg'
        self.assertTrue(finders.find(icon))
        for request in (self.client.get, self.client.head):
            self.assertRedirects(request('/favicon.ico'), static(icon), fetch_redirect_response=False)
        self.assertEqual(self.client.post('/favicon.ico').status_code, 405)


class UploadValidationTests(SimpleTestCase):
    def test_accepts_plain_text_attachment(self):
        uploaded_file = SimpleUploadedFile('notatka.txt', b'tresc', content_type='text/plain')

        self.assertIs(validate_attachment_upload(uploaded_file), uploaded_file)

    def test_accepts_utf8_and_bom_marked_utf16_text_attachments(self):
        text = 'Nazwa;Opis\r\nPrzykład;Zażółć gęślą jaźń 🙂\r\n'
        contents = [text.encode('utf-8'), text.encode('utf-8-sig'),
                    codecs.BOM_UTF16_LE + text.encode('utf-16-le'),
                    codecs.BOM_UTF16_BE + text.encode('utf-16-be')]
        for extension in ('txt', 'csv'):
            for content in contents:
                with self.subTest(extension=extension, prefix=content[:4]):
                    uploaded = SimpleUploadedFile(f'example.{extension}', content)
                    uploaded.seek(7)
                    self.assertIs(validate_attachment_upload(uploaded), uploaded)
                    self.assertEqual(uploaded.tell(), 7)

    def test_rejects_binary_null_and_incomplete_text_attachments(self):
        contents = [b'text\x00content', b'\xff\xfe\x00\x00', b'\xff\xff\xff\xff',
                    b'\xff\xfea', b'\xff\xfe\x00\xd8', b'\xfe\xff\xd8\x00',
                    b'incomplete\xc4', b'invalid\xc4a']
        for extension in ('txt', 'csv'):
            for content in contents:
                with self.subTest(extension=extension, content=content):
                    with self.assertRaises(ValidationError):
                        validate_attachment_upload(SimpleUploadedFile(f'example.{extension}', content))

    def test_text_sample_may_end_inside_a_character(self):
        contents = [b'a' * 4095 + 'ż'.encode('utf-8') + b'end',
                    codecs.BOM_UTF16_LE + ('a' * 2046 + '🙂end').encode('utf-16-le'),
                    codecs.BOM_UTF16_BE + ('a' * 2046 + '🙂end').encode('utf-16-be')]
        for content in contents:
            with self.subTest(prefix=content[:4]):
                uploaded = SimpleUploadedFile('example.txt', content)
                self.assertIs(validate_attachment_upload(uploaded), uploaded)

    def test_rejects_disallowed_svg_attachment(self):
        uploaded_file = SimpleUploadedFile(
            'payload.svg',
            b'<svg><script>alert(1)</script></svg>',
            content_type='image/svg+xml',
        )

        with self.assertRaises(ValidationError):
            validate_attachment_upload(uploaded_file)

    def test_rejects_spoofed_image_upload(self):
        uploaded_file = SimpleUploadedFile(
            'avatar.png',
            b'<svg><script>alert(1)</script></svg>',
            content_type='image/png',
        )

        with self.assertRaises(ValidationError):
            validate_image_upload(uploaded_file)


class SidebarActiveStateTests(SimpleTestCase):
    @staticmethod
    def _sidebar_link_html(html, label):
        label_start = html.index(f'>{label}</span>')
        link_start = html.rfind('<a ', 0, label_start)
        link_end = html.index('>', link_start) + 1
        return html[link_start:link_end]

    def test_topbar_collection_menus_use_native_disclosures(self):
        request = SimpleNamespace(resolver_match=SimpleNamespace(app_name='', view_name=''), user=AnonymousUser())
        html = render_to_string('core/base.html', {'request': request})
        topbar = html.split('<header class="app-topbar"', 1)[1].split('</header>', 1)[0]
        self.assertEqual(topbar.count('data-sidebar-group-toggle'), 3)
        for key, label, action in (
            ('pulpits', 'Pulpity', 'Utwórz pulpit'),
            ('spaces', 'Przestrzenie', 'Utwórz przestrzeń'),
            ('filters', 'Filtry', 'Utwórz filtr'),
        ):
            with self.subTest(group=key):
                marker = f'<details class="app-topnav__group" name="topnav" data-sidebar-group="{key}"'
                self.assertIn(marker, topbar)
                group = topbar.split(marker, 1)[1].split('</details>', 1)[0]
                toggle, panel = group.split('</summary>', 1)
                self.assertIn('<summary', toggle)
                self.assertIn(f'>{label}</span>', toggle)
                self.assertIn(f'data-sidebar-source-item="{key}"', toggle)
                self.assertIn(f'data-sidebar-picker-toggle="{key}"', panel)
                self.assertIn(f'>{action}</span>', panel)

    def test_retired_task_directories_are_absent_from_sidebar(self):
        request = SimpleNamespace(resolver_match=SimpleNamespace(app_name='filters', url_name='search'), user=AnonymousUser(), GET={})
        html = render_to_string('core/base.html', {'request': request})
        for label in ('Projekty', 'Grupy', 'Zadania', 'Ulubione projekty', 'Szablony projektów', 'Starsze widoki'):
            self.assertNotIn(f'>{label}</span>', html)
        self.assertNotIn('data-sidebar-group="legacy"', html)
        self.assertNotIn('href="/tasks/', html)
        self.assertNotIn('data-sidebar-source-item="tasks-all"', html)
        search_link = self._sidebar_link_html(html, 'Wszystkie zadania')
        self.assertIn(' active', search_link)
        self.assertIn('href="/filters/search/"', search_link)
        favorites = {item['key']: item for item in SIDEBAR_FAVORITE_DEFINITIONS}
        self.assertEqual(favorites['tasks-projects']['app'], 'spaces')
        self.assertNotIn('tasks-all', favorites)
        self.assertNotIn('tasks-groups', favorites)
        self.assertNotIn('tasks-my', favorites)

    def test_retired_contact_directories_are_absent_from_sidebar(self):
        request = SimpleNamespace(
            resolver_match=SimpleNamespace(app_name='tasks', url_name='tasks'),
            user=AnonymousUser(),
            GET={},
        )
        html = render_to_string('core/base.html', {'request': request})
        for label in ('Kontakty', 'Firmy', 'Użytkownicy', 'Goście', 'Zasoby', 'Zespoły'):
            self.assertNotIn(f'>{label}</span>', html)
        self.assertNotIn('/contacts/', html)
        for label in ('Przestrzenie', 'Wszystkie zadania'):
            self.assertIn(f'>{label}</span>', html)

    def test_topbar_has_no_favorites_menu_or_drop_targets(self):
        request = SimpleNamespace(resolver_match=SimpleNamespace(app_name='', view_name=''), user=AnonymousUser())
        html = render_to_string('core/base.html', {'request': request})
        topbar = html.split('<header class="app-topbar"', 1)[1].split('</header>', 1)[0]
        self.assertIn('data-sidebar-source-item="for-you"', topbar)
        for marker in ('Ulubione', 'Dodaj skrót', 'Przeciągnij tutaj elementy menu',
                       'app-topnav__shortcuts', 'sidebar-favorite', 'dropzone', 'draggable="true"'):
            with self.subTest(marker=marker):
                self.assertNotIn(marker, topbar)

    def test_navigation_and_global_tools_share_the_topbar(self):
        request = SimpleNamespace(resolver_match=SimpleNamespace(app_name='', view_name=''), user=AnonymousUser())
        html = render_to_string('core/base.html', {'request': request})
        topbar = html.split('<header class="app-topbar"', 1)[1].split('</header>', 1)[0]
        for marker in ('data-sidebar-navigation="workspace"', 'data-global-search-toggle', 'data-global-search-input',
                       'data-notifications-toggle', 'data-sticky-note-toggle',
                       'aria-label="Ustawienia Ancore"', 'title="Profil użytkownika"'):
            with self.subTest(control=marker):
                self.assertIn(marker, topbar)
                self.assertEqual(html.count(marker), 1)
        self.assertLess(topbar.index('app-topbar__brand'), topbar.index('app-topnav'))
        self.assertLess(topbar.index('app-topnav'), topbar.index('data-global-search-toggle'))
        self.assertIn('data-sticky-note-toggle', topbar.split('class="app-topbar__actions"', 1)[1])
        self.assertIn('aria-controls="app-sticky-note"', topbar)
        self.assertIn('data-notifications-url="/notifications/"', html)
        self.assertIn('aria-controls="global-search-panel"', topbar)
        self.assertIn('aria-controls="notifications-panel"', topbar)

    def test_only_the_right_panel_has_an_edge_toggle(self):
        request = SimpleNamespace(resolver_match=SimpleNamespace(app_name='', view_name=''), user=AnonymousUser())
        html = render_to_string('core/base.html', {'request': request})
        for obsolete in ('id="app-sidebar"', 'id="sidebar-backdrop"', 'id="sidebar-collapsed-flyout"',
                         'data-sidebar-resizer', 'data-sidebar-collapse-toggle', 'left-sidebar-edge-toggle',
                         'ancoreSidebarWidth', 'ancoreSidebarCollapsed'):
            with self.subTest(marker=obsolete):
                self.assertNotIn(obsolete, html)
        self.assertEqual(html.count('data-right-sidebar-toggle'), 1)
        self.assertIn('class="sidebar-edge-toggle right-sidebar-edge-toggle"', html)
        self.assertIn('aria-controls="app-right-sidebar"', html)
        self.assertIn('id="app-right-sidebar"', html)

    def test_topbar_search_starts_with_only_the_magnifier(self):
        request = SimpleNamespace(resolver_match=SimpleNamespace(app_name='', view_name=''), user=AnonymousUser())
        html = render_to_string('core/base.html', {'request': request})
        search = html.split('data-global-search-form>', 1)[1].split('</form>', 1)[0]
        self.assertInHTML('''
            <button type="button" class="tasks-icon-button app-topbar__action global-search-form__toggle"
                    data-global-search-toggle aria-label="Szukaj" aria-expanded="false"
                    aria-controls="global-search-panel" aria-haspopup="dialog" aria-keyshortcuts="Control+k Meta+k /" title="Szukaj">
                <i data-icon="search" aria-hidden="true"></i>
            </button>
        ''', search, count=1)
        field = search.split('<label for="global-search-input" hidden>', 1)[1].split('</label>', 1)[0]
        self.assertIn('data-global-search-input', field)
        self.assertIn('role="combobox" aria-label="Globalne wyszukiwanie"', field)
        self.assertIn('aria-controls="global-search-panel" aria-expanded="false"', field)
        self.assertIn('Szukaj zadań, przestrzeni, dokumentów…', field)
        self.assertNotIn('global-search-form__shortcut', search)
        self.assertNotIn('data-global-search-clear', search)
        self.assertNotIn('data-icon="circle-x"', field)
        self.assertIn('data-global-search-close hidden>Zamknij</button>', search)
        self.assertIn('id="global-search-panel"', search)
        self.assertIn('data-search-url="/global-search/" hidden>', search)
        self.assertNotIn('id="sidebar-quick-search"', html)

    def test_topbar_direct_links_keep_accessible_names(self):
        request = SimpleNamespace(resolver_match=SimpleNamespace(app_name='', view_name='', url_name=''), user=AnonymousUser())
        html = render_to_string('core/base.html', {'request': request})
        navigation = html.split('data-sidebar-navigation="workspace"', 1)[1].split('</nav>', 1)[0]
        for label in ('Dla ciebie', 'Kalendarz', 'Dysk', 'Dokumenty'):
            with self.subTest(label=label):
                link_html = self._sidebar_link_html(navigation, label)
                self.assertIn(f'aria-label="{label}"', link_html)
                self.assertIn(f'title="{label}"', link_html)
