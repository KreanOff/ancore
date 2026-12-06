import base64
import json
import tempfile
from urllib.parse import urlencode
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.urls import reverse

from spaces.testing import make_space
from .models import SidebarFavorite, WorkplaceMembership, create_workplace_for_user
from .services import scoped_workplace_app_path, workplace_management_url
from .templatetags.workplace_avatar import workplace_avatar


class WorkplaceSelectionTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username='@workplace.user',
            email='workplace@example.com',
            password='secret',
            first_name='Work',
            last_name='Place',
        )
        self.first_workplace = create_workplace_for_user(
            self.user,
            'Pierwszy Workplace',
            description='Miejsce pracy zespołu wdrożeniowego',
        )
        self.second_workplace = create_workplace_for_user(self.user, 'Drugi Workplace')

    def _activate(self, workplace):
        session = self.client.session
        session['active_workplace_id'] = workplace.pk
        session.save()

    def test_workplace_list_remains_available_for_management(self):
        other_user = get_user_model().objects.create_user(
            username='@other.owner',
            email='other@example.com',
            password='secret',
            first_name='Other',
            last_name='Owner',
        )
        shared_workplace = create_workplace_for_user(other_user, 'Nie moj Workplace')
        WorkplaceMembership.objects.create(
            workplace=shared_workplace,
            user=self.user,
            role=WorkplaceMembership.Role.MEMBER,
        )
        self.client.force_login(self.user)

        response = self.client.get(reverse('workplaces:workplaces'))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.context['sidebar_mode'], 'settings')
        self.assertEqual(response.context['settings_category'], 'workspace')
        self.assertNotContains(response, 'data-sidebar-navigation="settings" hidden')
        menu = response.content.decode().split('data-sidebar-navigation="settings"', 1)[1].split('</nav>', 1)[0]
        self.assertIn('data-settings-category="workspace" aria-current="page"', menu)
        self.assertNotIn('data-settings-category="all" aria-current="page"', menu)
        self.assertIn(f'href="{reverse("workplaces:workplaces")}"', menu)
        self.assertContains(response, 'workplaces-page workplaces-settings-page')
        self.assertContains(response, 'tasks-topbar tasks-topbar--directory tasks-topbar--project-directory workplaces-task-topbar')
        self.assertContains(response, 'id="workplaces-search-input"')
        self.assertContains(response, 'tasks-filterbar tasks-filterbar--directory tasks-filterbar--project-directory workplaces-management__toolbar')
        self.assertContains(response, 'data-workplace-create-open')
        self.assertContains(response, 'id="workplace-create-modal"')
        self.assertNotContains(response, 'aria-label="Zarządzanie Workspace"')
        self.assertContains(response, '<title>Workspace | ancore</title>', html=True)
        self.assertContains(response, '<h1 id="workplaces-page-title" class="u-sr-only">Workspace</h1>', html=True)
        self.assertNotContains(response, 'workplaces-management__views')
        self.assertNotContains(response, 'Miejsca pracy')
        settings_url = scoped_workplace_app_path(response.context['active_workplace'], 'settings')
        self.assertIn(f'href="{settings_url}"', menu)
        self.assertNotContains(response, 'workplaces-shell-header')
        self.assertNotContains(response, 'workplaces-console__toolbar')
        self.assertNotContains(response, 'dashboard-header workplaces-settings-header')
        self.assertNotContains(response, 'workplace-inspector')
        self.assertNotContains(response, 'data-workplace-inspector')
        self.assertNotContains(response, 'data-workplace-inspector-status')
        self.assertNotContains(response, 'is-inspected')
        self.assertContains(response, 'data-workplaces-select-all')
        self.assertContains(response, 'data-workplace-checkbox')
        self.assertEqual(len(response.context['workplaces']), 3)
        self.assertContains(response, 'Workspace (<span data-toolbar-list-count-value>3</span>)')
        self.assertNotContains(response, 'data-column="logo"')
        self.assertContains(response, 'workplace-row__avatar', count=3)
        self.assertContains(response, 'Kod miejsca pracy')
        self.assertContains(response, 'Opis')
        self.assertContains(response, self.first_workplace.code)
        self.assertContains(response, 'Miejsce pracy zespołu wdrożeniowego')
        self.assertContains(response, f'data-workplace-code="{self.first_workplace.code}"')
        self.assertContains(response, 'data-workplace-description="Miejsce pracy zespołu wdrożeniowego"')
        self.assertContains(response, f'data-workplace-code="{self.second_workplace.code}"')
        self.assertContains(response, 'data-icon="briefcase-business"')
        self.assertContains(response, 'data-icon="hash"')
        self.assertContains(response, 'data-icon="align-left"')
        self.assertContains(response, 'data-workplaces-load-more')
        self.assertNotContains(response, 'data-workplaces-page-size-toggle')
        self.assertNotContains(response, 'data-workplaces-pagination-summary')
        self.assertNotContains(response, 'aria-label="Strony miejsc pracy"')
        self.assertNotContains(response, 'data-column="slug"')
        self.assertNotContains(response, 'data-workplace-slug=')
        self.assertContains(response, 'Pierwszy Workplace')
        self.assertContains(response, 'Drugi Workplace')
        self.assertContains(response, 'Nie moj Workplace')

    def test_workplace_create_uses_shared_modal_and_automatic_identifier(self):
        self.client.force_login(self.user)
        response = self.client.get(reverse('workplaces:workplaces'))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'tasks-modal app-modal-panel tasks-project-modal tasks-project-create-modal tasks-issue-modal workplace-create-modal')
        self.assertContains(response, 'id="workplace-create-form"')
        self.assertContains(response, 'Nowe miejsce pracy')
        self.assertContains(response, 'Nazwa miejsca pracy')
        self.assertContains(response, 'Generowany automatycznie')
        self.assertContains(response, 'Unikatowy, losowy kod zostanie nadany przy tworzeniu Workspace i pozostanie stały.')
        self.assertContains(response, 'Po utworzeniu otworzymy panel zarządzania nowym Workspace.')
        fields = response.context['form'].fields
        self.assertTrue({'name', 'description'} <= fields.keys())
        self.assertNotIn('code', fields)
        self.assertNotIn('slug', fields)
        self.assertNotContains(response, 'Zostaw puste, aby wygenerować unikalny kod z nazwy.')

    def test_current_workplace_is_visually_and_semantically_distinguished(self):
        self.client.force_login(self.user)
        self._activate(self.second_workplace)
        response = self.client.get(reverse('workplaces:workplaces'))
        self.assertEqual(response.status_code, 200)
        rows = [part.split('</article>', 1)[0] for part in response.content.decode().split('<article class="workplace-row')[1:]]
        self.assertEqual(len(rows), 2)
        active = next(row for row in rows if f'data-workplace-name="{self.second_workplace.name}"' in row)
        inactive = next(row for row in rows if f'data-workplace-name="{self.first_workplace.name}"' in row)
        self.assertIn('aria-current="true"', active)
        self.assertNotIn('aria-current="true"', inactive)
        self.assertIn('data-workplace-current-badge', active)
        self.assertIn('data-workplace-current-action disabled', active)
        self.assertIn('aria-label="Drugi Workplace — bieżący workspace"', active)
        self.assertIn('aria-label="Przełącz na Pierwszy Workplace"', inactive)

    def test_current_workplace_is_always_the_first_table_row(self):
        self.client.force_login(self.user)
        self._activate(self.first_workplace)

        response = self.client.get(reverse('workplaces:workplaces'))

        workplace_ids = list(response.context['workplaces'].values_list('id', flat=True))
        self.assertEqual(workplace_ids, [self.first_workplace.pk, self.second_workplace.pk])

        content = response.content.decode()
        self.assertLess(
            content.index('data-workplace-name="Pierwszy Workplace"'),
            content.index('data-workplace-name="Drugi Workplace"'),
        )

    def test_workplace_avatar_uses_stable_workspace_illustrations(self):
        first_avatar = workplace_avatar(self.first_workplace)
        second_avatar = workplace_avatar(self.second_workplace)

        self.assertEqual(first_avatar['background_color'], workplace_avatar(self.first_workplace)['background_color'])
        self.assertNotEqual(first_avatar['background_color'], second_avatar['background_color'])

        self.client.force_login(self.user)
        response = self.client.get(reverse('workplaces:workplaces'))

        self.assertContains(response, first_avatar['color_style'])
        self.assertContains(response, second_avatar['color_style'])
        self.assertContains(
            response,
            first_avatar['preset_class'],
        )
        self.assertNotContains(response, 'data-icon="landmark"')

    def test_workplace_edit_renders_in_space_settings_page_shell(self):
        self.client.force_login(self.user)

        response = self.client.get(reverse('workplaces:workplaces'), {'workspace': self.first_workplace.pk, 'tab': 'main'})

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'data-workspace-settings-page', count=1)
        self.assertNotContains(response, 'data-workplace-edit-modal')
        self.assertNotContains(response, 'data-workplace-edit-open')
        self.assertContains(response, 'space-settings-page workspace-settings-page')
        self.assertContains(response, 'Ustawienia Workspace · ' + self.first_workplace.name)
        self.assertContains(response, f'value="{self.first_workplace.code}"')
        self.assertNotContains(response, 'name="code"')
        self.assertContains(response, 'name="description"')
        self.assertContains(response, 'class="tasks-form-field workplace-edit-modal__code-field app-form-field"')
        self.assertContains(response, 'name="workplace_photo_crop"', count=1)
        self.assertContains(response, 'data-profile-photo-save', count=1)
        self.assertContains(response, 'data-profile-photo-change', count=1)
        self.assertContains(response, 'data-profile-photo-remove>Usuń</button>', count=1)
        self.assertNotContains(response, '<span>Slug</span>', html=True)
        self.assertNotContains(response, 'class="workplace-settings workplace-settings--inspector"')
        self.assertNotContains(response, 'class="workplace-settings__form"')

    def test_sidebar_footer_button_stays_fixed_and_header_uses_workplace_photo(self):
        self.first_workplace.workplace_photo = 'workplace_photos/moje-miejsce.webp'
        self.first_workplace.save(update_fields=['workplace_photo'])
        self.client.force_login(self.user)
        self._activate(self.first_workplace)

        response = self.client.get(reverse('spaces:index'))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'class="sidebar-workspace-manage"')
        self.assertContains(response, workplace_avatar(self.second_workplace)['preset_class'])
        self.assertNotContains(response, 'sidebar-workplace__avatar')
        self.assertContains(response, 'sidebar-workspace-avatar')
        self.assertContains(response, '/media/workplace_photos/moje-miejsce.webp')
        self.assertEqual(workplace_avatar(self.first_workplace)['photo_url'], '/media/workplace_photos/moje-miejsce.webp')

    def test_sidebar_header_lists_workspaces_for_quick_switching(self):
        self.client.force_login(self.user)
        self._activate(self.first_workplace)

        response = self.client.get(reverse('spaces:index'))
        content = response.content.decode()

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'data-sidebar-workspace-switcher')
        self.assertContains(response, 'data-sidebar-workspace-toggle')
        self.assertContains(response, 'id="sidebar-workspace-menu"')
        self.assertContains(response, 'data-sidebar-workspace-search')
        self.assertContains(response, 'id="sidebar-workspace-search-input"')
        self.assertContains(response, 'placeholder="Szukaj Workspace"')
        self.assertContains(response, 'data-sidebar-workspace-item', count=2)
        self.assertContains(response, reverse('workplaces:switch', args=[self.first_workplace.pk]))
        self.assertContains(response, reverse('workplaces:switch', args=[self.second_workplace.pk]))
        self.assertContains(response, 'class="sidebar-workspace-option is-active"')
        self.assertLess(content.index('data-sidebar-workspace-search'), content.index('data-sidebar-workspace-item'))
        topbar = content[content.index('<header class="app-topbar"'):content.index('</header>')]
        sidebar = content[content.index('<aside class="sidebar"'):content.index('</aside>')]
        self.assertIn('data-sidebar-workspace-switcher', topbar)
        self.assertNotIn('data-sidebar-workspace-switcher', sidebar)
        self.assertLess(topbar.index('data-sidebar-workspace-switcher'), topbar.index('data-global-search-input'))

    def test_sidebar_favorite_can_be_added_and_removed_without_page_reload(self):
        self.client.force_login(self.user)
        self._activate(self.first_workplace)
        endpoint = reverse('workplaces:toggle-sidebar-favorite', args=[self.first_workplace.pk])

        response = self.client.post(
            endpoint,
            {
                'item_key': 'spaces',
                'favorite_action': 'add',
                'next': reverse('spaces:index'),
            },
            HTTP_X_REQUESTED_WITH='XMLHttpRequest',
        )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()['is_favorite'])
        self.assertIn('data-sidebar-favorite-item="spaces"', response.json()['html'])
        self.assertTrue(SidebarFavorite.objects.filter(
            user=self.user,
            workplace=self.first_workplace,
            item_key='spaces',
        ).exists())

        response = self.client.post(
            endpoint,
            {
                'item_key': 'spaces',
                'favorite_action': 'remove',
                'next': reverse('spaces:index'),
            },
            HTTP_X_REQUESTED_WITH='XMLHttpRequest',
        )

        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()['is_favorite'])
        self.assertIn('data-sidebar-favorite-item="dashboard"', response.json()['html'])
        self.assertFalse(SidebarFavorite.objects.filter(
            user=self.user,
            workplace=self.first_workplace,
            item_key='spaces',
        ).exists())

    def test_sidebar_favorite_is_idempotent_and_scoped_to_workplace(self):
        self.client.force_login(self.user)
        endpoint = reverse('workplaces:toggle-sidebar-favorite', args=[self.first_workplace.pk])
        payload = {
            'item_key': 'calendar',
            'favorite_action': 'add',
            'next': reverse('planner:index'),
        }

        self.client.post(endpoint, payload)
        self.client.post(endpoint, payload)

        self.assertEqual(SidebarFavorite.objects.filter(
            user=self.user,
            workplace=self.first_workplace,
            item_key='calendar',
        ).count(), 1)

        self._activate(self.second_workplace)
        response = self.client.get(reverse('spaces:index'))
        self.assertNotContains(response, 'data-sidebar-favorite-item="calendar"')

    def test_sidebar_favorites_can_be_reordered_and_keep_the_new_order(self):
        SidebarFavorite.objects.create(
            user=self.user,
            workplace=self.first_workplace,
            item_key='filters',
            position=1,
        )
        SidebarFavorite.objects.create(
            user=self.user,
            workplace=self.first_workplace,
            item_key='calendar',
            position=2,
        )
        self.client.force_login(self.user)
        self._activate(self.first_workplace)
        endpoint = reverse('workplaces:reorder-sidebar-favorites', args=[self.first_workplace.pk])

        response = self.client.post(
            endpoint,
            {'item_order': json.dumps(['calendar', 'dashboard', 'filters'])},
            HTTP_X_REQUESTED_WITH='XMLHttpRequest',
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            list(
                SidebarFavorite.objects.filter(user=self.user, workplace=self.first_workplace)
                .values_list('item_key', flat=True)
            ),
            ['calendar', 'dashboard', 'filters'],
        )
        page = self.client.get(scoped_workplace_app_path(self.first_workplace, 'filters', 'search/')).content.decode()
        self.assertLess(
            page.index('data-sidebar-favorite-item="calendar"'),
            page.index('data-sidebar-favorite-item="dashboard"'),
        )
        self.assertLess(
            page.index('data-sidebar-favorite-item="dashboard"'),
            page.index('data-sidebar-favorite-item="filters"'),
        )

    def test_sidebar_favorite_reorder_requires_the_complete_unique_item_set(self):
        SidebarFavorite.objects.create(
            user=self.user,
            workplace=self.first_workplace,
            item_key='filters',
            position=1,
        )
        self.client.force_login(self.user)
        endpoint = reverse('workplaces:reorder-sidebar-favorites', args=[self.first_workplace.pk])

        missing_response = self.client.post(
            endpoint,
            {'item_order': json.dumps(['dashboard'])},
            HTTP_X_REQUESTED_WITH='XMLHttpRequest',
        )
        duplicate_response = self.client.post(
            endpoint,
            {'item_order': json.dumps(['dashboard', 'dashboard'])},
            HTTP_X_REQUESTED_WITH='XMLHttpRequest',
        )

        self.assertEqual(missing_response.status_code, 400)
        self.assertEqual(duplicate_response.status_code, 400)
        self.assertEqual(
            list(
                SidebarFavorite.objects.filter(user=self.user, workplace=self.first_workplace)
                .values_list('item_key', flat=True)
            ),
            ['dashboard', 'filters'],
        )

    def test_sidebar_favorite_reorder_with_disabled_modules(self):
        favorites = SidebarFavorite.objects.filter(user=self.user, workplace=self.first_workplace)
        for key, position in [('calendar', 2), ('office', 4), ('for-you', 6), ('contacts-people', 7), ('pulpits', 8)]:
            favorites.create(user=self.user, workplace=self.first_workplace, item_key=key, position=position)
        self.first_workplace.disabled_modules = ['dashboards', 'office']
        self.first_workplace.save(update_fields=['disabled_modules'])
        self.client.force_login(self.user)
        self._activate(self.first_workplace)
        endpoint = reverse('workplaces:reorder-sidebar-favorites', args=[self.first_workplace.pk])
        api = scoped_workplace_app_path(self.first_workplace, 'api', 'v1/page/') + '?' + urlencode({'url': endpoint})
        page = scoped_workplace_app_path(self.first_workplace, 'for-you')
        shell = scoped_workplace_app_path(self.first_workplace, 'api', 'v1/shell/')
        original = list(favorites.values_list('item_key', 'position'))
        second = list(SidebarFavorite.objects.filter(workplace=self.second_workplace).values_list('item_key', 'position'))

        order = ['for-you', 'calendar']
        response = self.client.post(endpoint, {'item_order': json.dumps(order)}, HTTP_X_REQUESTED_WITH='XMLHttpRequest')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['item_order'], order)
        saved = [('dashboard', 0), ('for-you', 2), ('office', 4), ('calendar', 6), ('contacts-people', 7), ('pulpits', 8)]
        self.assertEqual(list(favorites.values_list('item_key', 'position')), saved)
        self.assertEqual([item['key'] for item in self.client.get(page).context['sidebar_favorites']], order)
        self.assertEqual([item['key'] for item in self.client.get(shell, {'url': page}).json()['favorites']], order)

        for invalid in [order[:1], ['calendar', 'calendar'], [*order, 'office'], [*order, 'dashboard'], [*order, 'contacts-people']]:
            with self.subTest(invalid=invalid):
                self.assertEqual(self.client.post(api, {'item_order': json.dumps(invalid)}).status_code, 400)
                self.assertEqual(list(favorites.values_list('item_key', 'position')), saved)

        response = self.client.post(api, {'item_order': json.dumps(order[::-1])})
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item['key'] for item in response.json()['favorites']], order[::-1])
        self.assertEqual(list(favorites.values_list('item_key', 'position')), original)
        self.assertEqual(list(SidebarFavorite.objects.filter(workplace=self.second_workplace).values_list('item_key', 'position')), second)

        self.first_workplace.disabled_modules = []
        self.first_workplace.save(update_fields=['disabled_modules'])
        restored = ['dashboard', 'calendar', 'office', 'for-you', 'pulpits']
        self.assertEqual([item['key'] for item in self.client.get(page).context['sidebar_favorites']], restored)
        self.assertEqual([item['key'] for item in self.client.get(shell, {'url': page}).json()['favorites']], restored)

    def test_sidebar_favorite_reorder_with_tied_positions(self):
        favorites = SidebarFavorite.objects.filter(user=self.user, workplace=self.first_workplace)
        for key in ('calendar', 'office', 'filters'):
            favorites.create(user=self.user, workplace=self.first_workplace, item_key=key)
        self.first_workplace.disabled_modules = ['office']
        self.first_workplace.save(update_fields=['disabled_modules'])
        self.client.force_login(self.user)
        endpoint = reverse('workplaces:reorder-sidebar-favorites', args=[self.first_workplace.pk])
        order = ['filters', 'dashboard', 'calendar']

        response = self.client.post(endpoint, {'item_order': json.dumps(order)}, HTTP_X_REQUESTED_WITH='XMLHttpRequest')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(list(favorites.values_list('item_key', flat=True)), ['filters', 'dashboard', 'office', 'calendar'])

    def test_new_sidebar_favorite_is_appended_after_reordered_items(self):
        SidebarFavorite.objects.create(
            user=self.user,
            workplace=self.first_workplace,
            item_key='filters',
            position=1,
        )
        self.client.force_login(self.user)
        reorder_endpoint = reverse('workplaces:reorder-sidebar-favorites', args=[self.first_workplace.pk])
        toggle_endpoint = reverse('workplaces:toggle-sidebar-favorite', args=[self.first_workplace.pk])
        self.client.post(
            reorder_endpoint,
            {'item_order': json.dumps(['filters', 'dashboard'])},
            HTTP_X_REQUESTED_WITH='XMLHttpRequest',
        )

        response = self.client.post(
            toggle_endpoint,
            {'item_key': 'calendar', 'favorite_action': 'add'},
            HTTP_X_REQUESTED_WITH='XMLHttpRequest',
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            list(
                SidebarFavorite.objects.filter(user=self.user, workplace=self.first_workplace)
                .values_list('item_key', flat=True)
            ),
            ['filters', 'dashboard', 'calendar'],
        )

    def test_removed_people_search_favorite_is_not_rendered(self):
        SidebarFavorite.objects.create(
            user=self.user,
            workplace=self.first_workplace,
            item_key='contacts-people',
        )
        self.client.force_login(self.user)
        self._activate(self.first_workplace)

        response = self.client.get(reverse('spaces:index'))

        self.assertEqual(response.status_code, 200)
        self.assertNotContains(response, 'data-sidebar-favorite-item="contacts-people"')
        self.assertNotContains(response, 'data-sidebar-source-item="contacts-people"')
        self.assertNotContains(response, '>Szukaj osób</span>')

    def test_sidebar_favorite_rejects_unknown_item_and_another_users_workplace(self):
        self.client.force_login(self.user)
        own_endpoint = reverse('workplaces:toggle-sidebar-favorite', args=[self.first_workplace.pk])

        invalid_response = self.client.post(
            own_endpoint,
            {'item_key': 'admin-secret', 'favorite_action': 'add'},
            HTTP_X_REQUESTED_WITH='XMLHttpRequest',
        )

        self.assertEqual(invalid_response.status_code, 400)
        self.assertFalse(SidebarFavorite.objects.filter(
            user=self.user,
            item_key='admin-secret',
        ).exists())

        other_user = get_user_model().objects.create_user(
            username='@favorite.other',
            email='favorite-other@example.com',
            password='secret',
            first_name='Other',
            last_name='Owner',
        )
        other_workplace = create_workplace_for_user(other_user, 'Cudzy Workspace')
        other_endpoint = reverse('workplaces:toggle-sidebar-favorite', args=[other_workplace.pk])

        forbidden_response = self.client.post(
            other_endpoint,
            {'item_key': 'calendar', 'favorite_action': 'add'},
        )

        self.assertEqual(forbidden_response.status_code, 404)
        self.assertFalse(SidebarFavorite.objects.filter(
            user=self.user,
            item_key='admin-secret',
        ).exists())

    def test_sidebar_renders_draggable_favorites_with_remove_dropzone(self):
        SidebarFavorite.objects.create(
            user=self.user,
            workplace=self.first_workplace,
            item_key='calendar',
        )
        self.client.force_login(self.user)
        self._activate(self.first_workplace)

        response = self.client.get(reverse('planner:index'))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'data-sidebar-favorite-item="dashboard"')
        self.assertContains(response, 'data-sidebar-favorite-item="calendar"')
        self.assertContains(response, 'data-sidebar-source-item="calendar"')
        self.assertContains(response, 'data-sidebar-favorites-dropzone')
        self.assertContains(response, 'data-sidebar-favorites-reorder-form')
        self.assertContains(response, 'data-sidebar-favorites-order')
        self.assertContains(response, 'data-sidebar-favorites-remove-dropzone')
        self.assertContains(response, 'Usuń z Favorites')
        self.assertNotContains(response, 'data-sidebar-workspace-dropzone')
        self.assertContains(response, 'data-sidebar-favorite-item="calendar" draggable="true"')
        self.assertNotContains(response, 'data-sidebar-favorite-drag-handle')
        self.assertNotContains(response, 'data-icon="grip-vertical"')
        self.assertContains(response, 'data-sidebar-source-item="calendar" draggable="true"')
        self.assertNotContains(response, 'data-sidebar-favorite-remove')
        self.assertContains(
            response,
            'class="sidebar-favorite-form sidebar-favorite-remove-form u-sr-only"',
            count=2,
        )
        self.assertContains(response, '>Usuń Kalendarz z Favorites</button>')
        self.assertNotContains(response, 'sidebar-pinnable-row')
        self.assertNotContains(response, 'sidebar-favorite-toggle')
        self.assertGreaterEqual(
            response.content.decode().count(f'/workplaces/{self.first_workplace.slug}/calendar/'),
            3,
        )

    def test_new_workplaces_have_dashboard_in_favorites_by_default(self):
        self.assertTrue(SidebarFavorite.objects.filter(
            user=self.user,
            workplace=self.first_workplace,
            item_key='dashboard',
        ).exists())
        self.assertTrue(SidebarFavorite.objects.filter(
            user=self.user,
            workplace=self.second_workplace,
            item_key='dashboard',
        ).exists())

        self.client.force_login(self.user)
        self._activate(self.first_workplace)
        response = self.client.get(reverse('spaces:index'))

        self.assertContains(response, 'data-sidebar-favorite-item="dashboard"')
        self.assertContains(response, 'data-sidebar-source-item="dashboard" draggable="true"')
        self.assertContains(response, '>Dashboard</span>')

    def test_workspace_management_sticker_and_settings_are_in_topbar(self):
        self.client.force_login(self.user)

        response = self.client.get(reverse('spaces:index'))
        content = response.content.decode()

        self.assertEqual(response.status_code, 200)
        topbar = content[content.index('<header class="app-topbar"'):content.index('<aside class="sidebar"')]
        self.assertIn('data-sticky-note-toggle', topbar)
        self.assertContains(response, 'data-sidebar-workspace-switcher')
        self.assertContains(response, 'data-sidebar-workspace-toggle')
        self.assertNotContains(response, 'class="nav-separator"')
        self.assertIn('class="sidebar-workspace-manage"', topbar)
        self.assertIn('aria-label="Ustawienia Ancore"', topbar)
        self.assertLess(content.index('class="sidebar-workspace-manage"'), content.index('data-sticky-note-toggle'))
        self.assertLess(content.index('class="sidebar-workspace-manage"'), content.index('aria-label="Ustawienia Ancore"'))

    def test_sidebar_workspace_management_link_has_settings_icon(self):
        self.client.force_login(self.user)
        self._activate(self.first_workplace)

        response = self.client.get(reverse('spaces:index'))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'class="sidebar-workspace-manage"')
        self.assertContains(
            response,
            '<i data-icon="settings-2" aria-hidden="true"></i>',
            html=True,
        )

    def test_base_layout_does_not_render_workplace_identity_strip(self):
        self.client.force_login(self.user)
        self._activate(self.second_workplace)

        response = self.client.get(reverse('spaces:index'))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'class="app-topbar"')
        self.assertNotContains(response, 'class="secondary-menu-workplace"')
        self.assertNotContains(response, 'title="Bieżące miejsce pracy: Drugi Workplace"')

    def test_tasks_projects_are_scoped_to_active_workplace(self):
        self.client.force_login(self.user)
        self._activate(self.first_workplace)
        make_space(
            name='Projekt w pierwszym',
            user=self.user,
            workplace=self.first_workplace,
        )
        make_space(
            name='Projekt w drugim',
            user=self.user,
            workplace=self.second_workplace,
        )

        response = self.client.get(reverse('spaces:index'))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Projekt w pierwszym')
        self.assertNotContains(response, 'Projekt w drugim')

    def test_switch_workplace_redirects_to_scoped_tasks_url(self):
        self.client.force_login(self.user)

        response = self.client.post(reverse('workplaces:switch', args=[self.second_workplace.pk]))

        self.assertRedirects(
            response,
            scoped_workplace_app_path(self.second_workplace, 'for-you'),
            fetch_redirect_response=False,
        )

    def test_create_workplace_enters_new_workspace(self):
        self.client.force_login(self.user)
        self._activate(self.first_workplace)

        response = self.client.post(reverse('workplaces:workplaces'), {'name': 'Nowy Workplace'})
        workplace = type(self.first_workplace).objects.get(owner=self.user, name='Nowy Workplace')

        self.assertRedirects(
            response,
            scoped_workplace_app_path(workplace, 'for-you'),
            fetch_redirect_response=False,
        )
        self.assertEqual(self.client.session['active_workplace_id'], workplace.pk)
        membership = workplace.memberships.get(user=self.user)
        self.assertEqual(membership.role, WorkplaceMembership.Role.OWNER)

    def test_create_workplace_normalizes_whitespace_in_name(self):
        self.client.force_login(self.user)

        response = self.client.post(reverse('workplaces:workplaces'), {'name': '  Zespół   wdrożeniowy  '})

        workplace = type(self.first_workplace).objects.get(owner=self.user, name='Zespół wdrożeniowy')
        self.assertRedirects(
            response,
            scoped_workplace_app_path(workplace, 'for-you'),
            fetch_redirect_response=False,
        )

    def test_create_workplace_saves_description_and_ignores_submitted_code(self):
        self.client.force_login(self.user)

        response = self.client.post(reverse('workplaces:workplaces'), {
            'name': 'Zespół produktowy',
            'code': '  product-01  ',
            'description': '  Rozwój głównego produktu  ',
        })

        workplace = type(self.first_workplace).objects.get(owner=self.user, name='Zespół produktowy')
        self.assertEqual(response.status_code, 302)
        self.assertRegex(workplace.code, r'^w_[a-z0-9]{26}$')
        self.assertEqual(workplace.slug, workplace.code)
        self.assertEqual(workplace.description, 'Rozwój głównego produktu')

    def test_create_workplace_generates_random_code_when_code_is_empty(self):
        self.client.force_login(self.user)

        response = self.client.post(reverse('workplaces:workplaces'), {
            'name': 'Zespół operacyjny 01',
            'code': '',
        })

        workplace = type(self.first_workplace).objects.get(owner=self.user, name='Zespół operacyjny 01')
        self.assertEqual(response.status_code, 302)
        self.assertRegex(workplace.code, r'^w_[a-z0-9]{26}$')

    def test_generated_workplace_codes_are_independent_of_names(self):
        first = create_workplace_for_user(self.user, 'Zespół A')
        second = create_workplace_for_user(self.user, 'Zespol A')

        self.assertRegex(first.code, r'^w_[a-z0-9]{26}$')
        self.assertRegex(second.code, r'^w_[a-z0-9]{26}$')
        self.assertNotEqual(first.code, second.code)

    def test_create_workplace_accepts_valid_logo(self):
        self.client.force_login(self.user)
        logo = SimpleUploadedFile(
            'logo.png',
            b'\x89PNG\r\n\x1a\n' + (b'0' * 32),
            content_type='image/png',
        )

        with tempfile.TemporaryDirectory() as media_root, self.settings(MEDIA_ROOT=media_root):
            response = self.client.post(
                reverse('workplaces:workplaces'),
                {'name': 'Zespół z logo', 'workplace_photo': logo},
            )

            workplace = type(self.first_workplace).objects.get(owner=self.user, name='Zespół z logo')
            self.assertEqual(response.status_code, 302)
            self.assertTrue(workplace.workplace_photo.name.startswith('workplace_photos/logo'))

    def test_create_workplace_saves_cropped_logo_from_profile_photo_editor(self):
        self.client.force_login(self.user)
        image_content = base64.b64decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII='
        )
        crop_data = f'data:image/png;base64,{base64.b64encode(image_content).decode()}'

        with tempfile.TemporaryDirectory() as media_root, self.settings(MEDIA_ROOT=media_root):
            response = self.client.post(reverse('workplaces:workplaces'), {
                'name': 'Zespół z kadrowanym logo',
                'workplace_photo_crop': crop_data,
            })

            workplace = type(self.first_workplace).objects.get(
                owner=self.user,
                name='Zespół z kadrowanym logo',
            )
            self.assertEqual(response.status_code, 302)
            self.assertTrue(workplace.workplace_photo.name.startswith('workplace_photos/workplace_'))
            with open(workplace.workplace_photo.path, 'rb') as photo_file:
                self.assertEqual(photo_file.read(), image_content)

    def test_create_workplace_rejects_file_with_invalid_image_content(self):
        self.client.force_login(self.user)
        fake_logo = SimpleUploadedFile('logo.png', b'not-an-image', content_type='image/png')

        response = self.client.post(
            reverse('workplaces:workplaces'),
            {'name': 'Nie powinno powstać', 'workplace_photo': fake_logo},
        )

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'workplace-create-modal is-open')
        self.assertContains(response, 'Plik obrazu ma nieprawidłową zawartość.')
        self.assertFalse(
            type(self.first_workplace).objects.filter(owner=self.user, name='Nie powinno powstać').exists()
        )

    def test_duplicate_create_is_allowed(self):
        self.client.force_login(self.user)

        response = self.client.post(reverse('workplaces:workplaces'), {'name': self.first_workplace.name})

        self.assertEqual(response.status_code, 302)
        workplaces = type(self.first_workplace).objects.filter(owner=self.user, name=self.first_workplace.name)
        self.assertEqual(workplaces.count(), 2)
        self.assertEqual(len(set(workplaces.values_list('code', flat=True))), 2)

    def test_duplicate_create_with_different_case_is_allowed(self):
        self.client.force_login(self.user)

        response = self.client.post(
            reverse('workplaces:workplaces'),
            {'name': self.first_workplace.name.swapcase()},
        )

        self.assertEqual(response.status_code, 302)
        self.assertEqual(type(self.first_workplace).objects.filter(owner=self.user).count(), 3)

    def test_submitted_duplicate_workplace_code_is_ignored(self):
        self.client.force_login(self.user)

        response = self.client.post(reverse('workplaces:workplaces'), {
            'name': 'Nowa nazwa',
            'code': self.first_workplace.code,
        })

        self.assertEqual(response.status_code, 302)
        workplace = type(self.first_workplace).objects.get(owner=self.user, name='Nowa nazwa')
        self.assertNotEqual(workplace.code, self.first_workplace.code)

    def test_scoped_tasks_url_sets_active_workplace_from_slug(self):
        self.client.force_login(self.user)
        make_space(
            name='Projekt w pierwszym',
            user=self.user,
            workplace=self.first_workplace,
        )
        make_space(
            name='Projekt w drugim',
            user=self.user,
            workplace=self.second_workplace,
        )

        response = self.client.get(scoped_workplace_app_path(self.second_workplace, 'spaces'))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Projekt w drugim')
        self.assertNotContains(response, 'Projekt w pierwszym')
        self.assertEqual(self.client.session['active_workplace_id'], self.second_workplace.pk)


    def test_owner_can_rename_workplace_from_settings(self):
        self.client.force_login(self.user)

        response = self.client.post(
            reverse('workplaces:update', args=[self.first_workplace.pk]),
            {'name': 'Nowa nazwa'},
        )

        self.assertRedirects(response, workplace_management_url(self.first_workplace))
        self.first_workplace.refresh_from_db()
        self.assertEqual(self.first_workplace.name, 'Nowa nazwa')

    def test_owner_can_update_description_but_cannot_change_code(self):
        self.client.force_login(self.user)
        original_code = self.first_workplace.code

        response = self.client.post(
            reverse('workplaces:update', args=[self.first_workplace.pk]),
            {
                'name': self.first_workplace.name,
                'code': '  delivery-02 ',
                'description': '  Obsługa wdrożeń klientów  ',
            },
        )

        self.assertRedirects(response, workplace_management_url(self.first_workplace))
        self.first_workplace.refresh_from_db()
        self.assertEqual(self.first_workplace.code, original_code)
        self.assertEqual(self.first_workplace.slug, original_code)
        self.assertEqual(self.first_workplace.description, 'Obsługa wdrożeń klientów')

    def test_owner_can_replace_and_remove_logo_with_profile_photo_editor_fields(self):
        self.client.force_login(self.user)
        image_content = base64.b64decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII='
        )
        crop_data = f'data:image/png;base64,{base64.b64encode(image_content).decode()}'

        with tempfile.TemporaryDirectory() as media_root, self.settings(MEDIA_ROOT=media_root):
            response = self.client.post(
                reverse('workplaces:update', args=[self.first_workplace.pk]),
                {
                    'name': self.first_workplace.name,
                    'code': self.first_workplace.code,
                    'description': self.first_workplace.description,
                    'workplace_photo_crop': crop_data,
                },
            )

            self.assertRedirects(response, workplace_management_url(self.first_workplace))
            self.first_workplace.refresh_from_db()
            self.assertTrue(self.first_workplace.workplace_photo.name.startswith('workplace_photos/workplace_'))

            response = self.client.get(reverse('workplaces:workplaces'), {'workspace': self.first_workplace.pk, 'tab': 'main'})
            self.assertContains(response, f'data-profile-photo-url="{self.first_workplace.workplace_photo.url}"')

            response = self.client.post(
                reverse('workplaces:update', args=[self.first_workplace.pk]),
                {
                    'name': self.first_workplace.name,
                    'code': self.first_workplace.code,
                    'description': self.first_workplace.description,
                    'workplace_photo_remove': '1',
                },
            )

            self.assertRedirects(response, workplace_management_url(self.first_workplace))
            self.first_workplace.refresh_from_db()
            self.assertFalse(self.first_workplace.workplace_photo)

    def test_owner_cannot_clear_workplace_code(self):
        self.client.force_login(self.user)
        original_code = self.first_workplace.code

        response = self.client.post(
            reverse('workplaces:update', args=[self.first_workplace.pk]),
            {
                'name': self.first_workplace.name,
                'code': '',
                'description': self.first_workplace.description,
            },
        )

        self.assertRedirects(response, workplace_management_url(self.first_workplace))
        self.first_workplace.refresh_from_db()
        self.assertEqual(self.first_workplace.code, original_code)

    def test_owner_can_rename_workplace_to_duplicate_name_without_changing_url(self):
        self.client.force_login(self.user)
        original_url = scoped_workplace_app_path(self.first_workplace, 'tasks')

        response = self.client.post(
            reverse('workplaces:update', args=[self.first_workplace.pk]),
            {'name': self.second_workplace.name},
        )

        self.assertEqual(response.status_code, 302)
        self.first_workplace.refresh_from_db()
        self.assertEqual(self.first_workplace.name, self.second_workplace.name)
        self.assertEqual(scoped_workplace_app_path(self.first_workplace, 'tasks'), original_url)

    def test_owner_can_delete_non_last_workplace(self):
        self.client.force_login(self.user)
        self._activate(self.first_workplace)

        response = self.client.post(reverse('workplaces:delete', args=[self.first_workplace.pk]), {'name': self.first_workplace.name})

        self.assertRedirects(response, reverse('workplaces:workplaces'))
        self.assertFalse(type(self.first_workplace).objects.filter(pk=self.first_workplace.pk).exists())
        self.assertEqual(self.client.session['active_workplace_id'], self.second_workplace.pk)

    def test_owner_cannot_delete_last_workplace(self):
        self.second_workplace.delete()
        self.client.force_login(self.user)

        response = self.client.post(reverse('workplaces:delete', args=[self.first_workplace.pk]), {'name': self.first_workplace.name})

        self.assertRedirects(response, reverse('workplaces:workplaces'))
        self.assertTrue(type(self.first_workplace).objects.filter(pk=self.first_workplace.pk).exists())
