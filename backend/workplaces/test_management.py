"""Managing another Workspace must preserve the active business-data context."""
from datetime import timedelta
from urllib.parse import urlencode

from django.conf import settings
from django.contrib.auth import get_user_model
from django.templatetags.static import static
from django.test import Client, TestCase
from django.urls import reverse
from django.utils import timezone

from .models import WorkplaceInviteLink, WorkplaceMembership, create_workplace_for_user
from .services import workplace_management_url, scoped_workplace_app_path


class WorkspaceManagementTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model()
        cls.owner = users.objects.create_user(username='manager', email='manager@example.test')
        cls.member = users.objects.create_user(username='colleague', email='colleague@example.test')
        cls.recipient = users.objects.create_user(username='recipient', email='recipient@example.test')
        cls.active = create_workplace_for_user(cls.owner, 'Aktywny Workspace')
        cls.selected = create_workplace_for_user(cls.owner, 'Wybrany Workspace')
        cls.foreign = create_workplace_for_user(cls.recipient, 'Obcy Workspace')
        cls.membership = WorkplaceMembership.objects.create(workplace=cls.selected, user=cls.member, role='member')

    def setUp(self):
        self.client.force_login(self.owner)
        session = self.client.session
        session['active_workplace_id'] = self.active.pk
        session.save()

    def assert_active_unchanged(self):
        self.assertEqual(self.client.session['active_workplace_id'], self.active.pk)

    def test_directory_language_preserves_workspace_names_and_access(self):
        self.active.name = 'Ustawienia'
        self.active.save(update_fields=['name'])
        for language, role, heading in (('en', 'Owner', 'Add workspace'), ('pl', 'Właściciel', 'Dodaj Workspace')):
            with self.subTest(language=language):
                self.client.cookies[settings.LANGUAGE_COOKIE_NAME] = language
                page = self.client.get(reverse('workplaces:workplaces'))
                self.assertContains(page, heading)
                rows = page.context['frontend_bootstrap']['data']['rows']
                current = next(row for row in rows if row['active'])
                self.assertEqual((current['name'], current['role']), ('Ustawienia', role))
                self.assertNotIn(self.foreign.name, str(rows))
                self.assert_active_unchanged()

    def test_workspace_directory_uses_its_illustration_only_without_rows(self):
        url = reverse('workplaces:workplaces')
        image_url = static('img/empty-states/workspaces-empty.webp')
        illustration = f'src="{image_url}"'
        populated = self.client.get(url)
        self.assertContains(populated, 'data-workplace-row ')
        self.assertNotContains(populated, illustration)

        newcomer = get_user_model().objects.create_user(username='newcomer', email='newcomer@example.test')
        client = Client()
        client.force_login(newcomer)
        empty = client.get(url)
        self.assertContains(empty, 'Nie masz jeszcze miejsca pracy.')
        self.assertContains(empty, illustration, count=1)
        self.assertEqual(empty.context['frontend_bootstrap']['data']['rows'], [])
        self.assertEqual(empty.context['frontend_bootstrap']['data']['empty_illustration'], image_url)

    def test_members_tab_shows_only_selected_team(self):
        response = self.client.get(workplace_management_url(self.selected))
        self.assertContains(response, self.active.name)
        self.assertContains(response, self.selected.name)
        self.assertNotContains(response, self.foreign.name)
        self.assertEqual(response.context['team_workplace'], self.selected)
        self.assertEqual({m.user_id for m in response.context['members']}, {self.owner.pk, self.member.pk})
        self.assertEqual(response.context['active_workplace'], self.active)
        self.assertEqual(response.context['management_view'], 'workspaces')
        self.assertTrue(response.context['workplace_edit_modal_open'])
        self.assertEqual(response.context['workplace_edit_tab'], 'members')
        self.assertContains(response, 'id="workspace-team-members"', count=1)
        self.assertNotContains(response, 'data-workplace-row ')
        self.assertContains(response, 'data-workspace-settings-page')
        self.assert_active_unchanged()

    def test_members_legacy_link_and_settings_open_the_requested_tab(self):
        for query, tab in [({'view': 'members'}, 'members'), ({'tab': 'main'}, 'main')]:
            response = self.client.get(reverse('workplaces:workplaces'), {'workspace': self.selected.pk, **query})
            self.assertTrue(response.context['workplace_edit_modal_open'])
            self.assertEqual(response.context['workplace_edit_tab'], tab)
            self.assertEqual(response.context['team_workplace'], self.selected)
            self.assertNotContains(response, 'href="/workplaces/?view=members')
            self.assert_active_unchanged()

    def test_member_can_read_settings_but_cannot_change_them(self):
        self.client.force_login(self.member)
        response = self.client.get(workplace_management_url(self.selected))
        self.assertTrue(response.context['workplace_edit_modal_open'])
        self.assertContains(response, 'id="workspace-team-members"')
        self.assertContains(response, 'data-workplace-edit-autofocus readonly')
        self.assertNotContains(response, 'data-workplace-main-action')
        self.assertNotContains(response, 'data-team-remove')
        self.assertNotContains(response, 'id="team-role-modal"')
        self.assertNotContains(response, 'data-workplace-member-url=')
        self.assertContains(response, 'data-toolbar-selection-count')
        self.assertContains(response, 'data-toolbar-selection-actions')
        self.assertContains(response, 'title="Zmień rolę" disabled')
        self.assertContains(response, 'title="Usuń dostęp wybranych osób" disabled')
        self.assertContains(response, 'data-sidebar-navigation="workspace-settings"')
        self.assertEqual(response.context['settings_category'], 'workspace')
        response = self.client.post(reverse('workplaces:update', args=[self.selected.pk]), {'name': 'Nie wolno'})
        self.assertEqual(response.status_code, 403)
        self.selected.refresh_from_db()
        self.assertEqual(self.selected.name, 'Wybrany Workspace')

    def test_settings_validation_keeps_values_in_main_tab(self):
        response = self.client.post(reverse('workplaces:update', args=[self.selected.pk]), {
            'name': ' ', 'description': 'Opis do zachowania', 'code': 'KOD', 'view': 'workspaces',
        })
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.context['edit_form'].errors)
        self.assertTrue(response.context['workplace_edit_modal_open'])
        self.assertEqual(response.context['workplace_edit_tab'], 'main')
        self.assertContains(response, 'Opis do zachowania')
        self.assertEqual(response.context['sidebar_mode'], 'workspace-settings')
        self.assertEqual(response.context['settings_category'], 'workspace')
        self.assertContains(response, '"settings_category": "workspace"')
        self.assertContains(response, 'data-sidebar-navigation="workspace-settings"')
        self.assertEqual(response.context['workspace_settings_sidebar']['tab'], 'main')
        self.selected.refresh_from_db()
        self.assertEqual(self.selected.name, 'Wybrany Workspace')
        self.assert_active_unchanged()

    def test_scoped_page_api_can_save_the_selected_workplace_by_numeric_id(self):
        endpoint = scoped_workplace_app_path(self.active, 'api', 'v1/page/')
        target = reverse('workplaces:update', args=[self.selected.pk])
        response = self.client.post(endpoint + '?' + urlencode({'url': target}), {'name': 'Zmieniony Workspace'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {'redirect': workplace_management_url(self.selected)})
        self.selected.refresh_from_db()
        self.assertEqual(self.selected.name, 'Zmieniony Workspace')
        self.assert_active_unchanged()

    def test_old_team_link_opens_selected_panel_without_switching(self):
        response = self.client.get(reverse('workplaces:team', args=[self.selected.pk]), {'view': 'links'})
        self.assertRedirects(response, workplace_management_url(self.selected, 'links'))
        self.assert_active_unchanged()

    def test_invalid_or_inaccessible_selection_cannot_expose_team(self):
        for selected in [self.foreign.pk, 'bad-id', '999999999999999999999999', '']:
            with self.subTest(selected=selected):
                response = self.client.get(reverse('workplaces:workplaces'), {'workspace': selected})
                self.assertEqual(response.status_code, 404)
                self.assert_active_unchanged()

    def test_manual_add_errors_and_success_keep_selected_team(self):
        url = reverse('workplaces:team', args=[self.selected.pk])
        response = self.client.post(url, {'user_id': 'invalid', 'role': 'member'})
        self.assertEqual(response.context['team_workplace'], self.selected)
        self.assertTrue(response.context['add_form'].errors)
        self.assertTrue(response.context['workplace_edit_modal_open'])
        self.assertEqual(response.context['workplace_edit_tab'], 'members')
        self.assertContains(response, self.active.name)
        self.assertContains(response, 'id="team-add-modal"')
        self.assert_active_unchanged()
        response = self.client.post(url, {'user_id': self.recipient.pk, 'role': 'member'})
        self.assertRedirects(response, workplace_management_url(self.selected))
        self.assertEqual(WorkplaceMembership.objects.get(workplace=self.selected, user=self.recipient).role, 'member')
        self.assert_active_unchanged()

    def test_roles_settings_and_removal_return_to_same_panel(self):
        url = reverse('workplaces:member-update', args=[self.selected.pk, self.membership.pk])
        response = self.client.post(url, {'action': 'role', 'role': 'admin'})
        self.assertRedirects(response, workplace_management_url(self.selected))
        self.membership.refresh_from_db()
        self.assertEqual(self.membership.role, 'admin')
        response = self.client.post(reverse('workplaces:update', args=[self.selected.pk]), {'name': 'Zmieniony Workspace'})
        self.assertRedirects(response, workplace_management_url(self.selected))
        self.selected.refresh_from_db()
        self.assertEqual(self.selected.name, 'Zmieniony Workspace')
        response = self.client.post(url, {'action': 'remove'})
        self.assertRedirects(response, workplace_management_url(self.selected))
        self.assertFalse(WorkplaceMembership.objects.filter(pk=self.membership.pk).exists())
        self.assert_active_unchanged()

    def test_member_cannot_see_links_or_management_controls(self):
        link = WorkplaceInviteLink.objects.create(workplace=self.selected)
        self.client.force_login(self.member)
        response = self.client.get(workplace_management_url(self.selected, 'links'))
        self.assertFalse(response.context['show_links'])
        self.assertFalse(response.context['can_manage_team'])
        self.assertNotContains(response, str(link.token))
        self.assertNotContains(response, 'id="team-add-modal"')
        self.assertNotContains(response, 'data-workplace-tab="links"')
        self.assertEqual(self.client.post(reverse('workplaces:team', args=[self.selected.pk]), {'user_id': self.recipient.pk, 'role': 'member'}).status_code, 403)
        self.membership.delete()
        self.assertEqual(self.client.get(workplace_management_url(self.selected)).status_code, 404)

    def test_cross_workspace_actions_are_rejected(self):
        response = self.client.post(reverse('workplaces:member-update', args=[self.active.pk, self.membership.pk]), {'action': 'remove'})
        self.assertEqual(response.status_code, 404)
        self.assertTrue(WorkplaceMembership.objects.filter(pk=self.membership.pk).exists())
        self.assert_active_unchanged()

    def test_csrf_is_required_for_management_actions(self):
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.owner)
        response = client.post(reverse('workplaces:team', args=[self.selected.pk]), {'user_id': self.recipient.pk, 'role': 'member'})
        self.assertEqual(response.status_code, 403)
        self.assertFalse(WorkplaceMembership.objects.filter(workplace=self.selected, user=self.recipient).exists())

    def test_creation_enters_new_workspace_and_explicit_switch_changes_context(self):
        response = self.client.post(reverse('workplaces:workplaces'), {'name': 'Nowy Workspace'})
        created = self.owner.owned_workplaces.get(name='Nowy Workspace')
        self.assertRedirects(response, scoped_workplace_app_path(created, 'for-you'))
        self.assertEqual(self.client.session['active_workplace_id'], created.pk)
        response = self.client.post(reverse('workplaces:switch', args=[created.pk]))
        self.assertEqual(response.status_code, 302)
        self.assertEqual(self.client.session['active_workplace_id'], created.pk)

    def test_link_tab_opens_settings_and_keeps_active_context(self):
        response = self.client.get(reverse('workplaces:workplaces'))
        self.assertEqual(response.context['sidebar_mode'], 'settings')
        self.assertEqual(response.context['settings_category'], 'workspace')
        self.assertEqual(response.context['management_view'], 'workspaces')
        self.assertFalse(response.context['workplace_edit_modal_open'])
        response = self.client.get(workplace_management_url(self.selected, 'links'))
        self.assertEqual(response.context['management_view'], 'workspaces')
        self.assertTrue(response.context['workplace_edit_modal_open'])
        self.assertEqual(response.context['workplace_edit_tab'], 'links')
        self.assertNotContains(response, 'data-workplace-row ')
        self.assertContains(response, 'data-workspace-settings-page')
        self.assert_active_unchanged()

    def test_retired_received_query_does_not_open_an_invitation(self):
        response = self.client.get(reverse('workplaces:workplaces'), {'invitation': 1})
        self.assertNotContains(response, 'data-invitation-response-modal')
        self.assertNotIn('response_invitation', response.context)
        self.assertFalse(response.context['workplace_edit_modal_open'])
        self.assert_active_unchanged()

    def test_link_list_is_scoped_to_selected_workspace(self):
        selected = WorkplaceInviteLink.objects.create(workplace=self.selected)
        other = WorkplaceInviteLink.objects.create(workplace=self.active)
        response = self.client.get(workplace_management_url(self.selected, 'links'))
        self.assertEqual(list(response.context['invite_links']), [selected])
        toolbar = response.content.decode().split('data-workplace-invite-toolbar', 1)[1].split('<table', 1)[0]
        self.assertLess(toolbar.index('data-toolbar-selection-count'), toolbar.index('data-toolbar-selection-actions'))
        self.assertLess(toolbar.index('data-toolbar-selection-actions'), toolbar.index('data-workplace-invite-copy'))
        self.assertLess(toolbar.index('data-workplace-invite-copy'), toolbar.index('data-workplace-invite-revoke'))
        self.assertContains(response, str(selected.token))
        self.assertNotContains(response, str(other.token))
        self.assertEqual(response.context['workplace_edit_tab'], 'links')
        self.assert_active_unchanged()

    def test_links_show_illustration_only_without_active_links(self):
        now = timezone.now()
        WorkplaceInviteLink.objects.create(workplace=self.selected, expires_at=now - timedelta(days=1))
        WorkplaceInviteLink.objects.create(workplace=self.selected, revoked_at=now)
        exhausted = WorkplaceInviteLink.objects.create(workplace=self.selected, max_uses=1, uses=1)
        WorkplaceInviteLink.objects.create(workplace=self.active)
        target = workplace_management_url(self.selected, 'links')
        illustration_url = static('img/empty-states/invite-links-empty.webp')
        endpoints = (reverse('react-page'), scoped_workplace_app_path(self.active, 'api', 'v1/page/'))

        empty_page = self.client.get(target)
        self.assertContains(empty_page, f'src="{illustration_url}"')
        self.assertContains(empty_page, 'Utwórz link, aby zaprosić inne osoby.')
        self.assertNotContains(empty_page, str(exhausted.token))
        for endpoint in endpoints:
            with self.subTest(endpoint=endpoint):
                response = self.client.get(endpoint, {'url': target}, follow=True)
                self.assertEqual(response.status_code, 200)
                team = response.json()['data']['team']
                self.assertEqual(team['invite_links'], [])
                self.assertEqual(team['invite_empty_illustration'], illustration_url)

        link = WorkplaceInviteLink.objects.create(workplace=self.selected, max_uses=2, uses=1)
        active_page = self.client.get(target)
        self.assertNotContains(active_page, f'src="{illustration_url}"')
        self.assertContains(active_page, str(link.token))
        self.assertNotContains(active_page, str(exhausted.token))
        team = self.client.get(endpoints[1], {'url': target}).json()['data']['team']
        self.assertEqual([row['id'] for row in team['invite_links']], [str(link.pk)])
        self.assertFalse(team['invite_empty_illustration'])
        self.assert_active_unchanged()

    def test_settings_can_return_to_workspace_directory(self):
        response = self.client.post(reverse('workplaces:update', args=[self.selected.pk]), {'name': self.selected.name, 'view': 'workspaces'})
        self.assertRedirects(response, workplace_management_url(self.selected, 'workspaces'))
        self.assert_active_unchanged()

    def test_save_from_main_page_returns_to_settings_without_switching_workspace(self):
        response = self.client.post(reverse('workplaces:update', args=[self.selected.pk]), {
            'name': 'Zapis z ustawień', 'description': 'Zachowany opis',
            'view': 'workspaces', 'tab': 'main',
        })
        self.assertRedirects(response, workplace_management_url(self.selected) + '&tab=main')
        self.selected.refresh_from_db()
        self.assertEqual(self.selected.name, 'Zapis z ustawień')
        self.assertEqual(self.selected.description, 'Zachowany opis')
        self.assert_active_unchanged()

    def test_settings_sidebar_contains_authorized_links_and_back_to_directory(self):
        response = self.client.get(workplace_management_url(self.selected) + '&tab=main')
        self.assertEqual(response.context['sidebar_mode'], 'workspace-settings')
        sidebar = response.context['workspace_settings_sidebar']
        self.assertEqual(sidebar['name'], self.selected.name)
        self.assertEqual(sidebar['tab'], 'main')
        self.assertEqual(set(sidebar['links']), {'main', 'members', 'links'})
        self.assertNotContains(response, 'data-workplace-edit-modal')
        self.assertContains(response, 'Ustawienia Workspace · ' + self.selected.name)
        menu = response.content.decode().split('data-sidebar-navigation="workspace-settings"', 1)[1].split('</nav>', 1)[0]
        self.assertIn(
            f'<a href="{reverse("workplaces:workplaces")}" class="nav-link sidebar-primary-link sidebar-primary-link--standalone" data-settings-back',
            menu,
        )
        self.assertLess(menu.index('data-settings-back'), menu.index('aria-current="page"'))
        self.assertIn('data-settings-back aria-label="Wróć"', menu)
        self.assertContains(response, 'data-settings-back', count=1)
        self.assertNotContains(response, 'class="tasks-issue-close" aria-label="Wróć do Workspace"')
        self.client.force_login(self.member)
        response = self.client.get(workplace_management_url(self.selected, 'links'))
        self.assertEqual(response.context['sidebar_mode'], 'workspace-settings')
        self.assertEqual(response.context['workspace_settings_sidebar']['tab'], 'members')
        self.assertEqual(set(response.context['workspace_settings_sidebar']['links']), {'main', 'members'})
