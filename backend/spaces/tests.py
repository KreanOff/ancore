from .testing import make_space
from datetime import date, datetime
from urllib.parse import parse_qs, urlencode, urlsplit

from django.contrib.auth import get_user_model
from django.contrib.staticfiles import finders
from django.templatetags.static import static
from django.utils import timezone
from django.test import Client, TestCase

from dashboard.models import SavedTaskFilter
from .models import SpaceTask, Space, SpaceMembership
from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import scoped_workplace_app_path
from .defaults import TEMPLATES, template_definitions, template_settings
from .models import Space, SpaceTaskMembership, Sprint, WorkItem


class SpaceTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        User = get_user_model()
        cls.owner = User.objects.create_user(username='space-owner', email='space-owner@example.test')
        cls.member = User.objects.create_user(username='space-member', email='space-member@example.test')
        cls.observer = User.objects.create_user(username='space-observer', email='space-observer@example.test')
        cls.other = User.objects.create_user(username='space-other', email='space-other@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Praca')
        cls.foreign = create_workplace_for_user(cls.other, 'Obcy Workspace')
        for person in (cls.member, cls.observer):
            WorkplaceMembership.objects.create(workplace=cls.workspace, user=person, role='member')
        cls.project = make_space(name='Produkt', user=cls.owner, workplace=cls.workspace, visibility='private', private_owner=cls.owner)
        SpaceMembership.objects.create(space=cls.project, user=cls.member, role='member')
        SpaceMembership.objects.create(space=cls.project, user=cls.observer, role='observer')
        cls.space = cls.project
        cls.space.template = 'scrum'
        cls.space.kind = 'software'
        cls.space.save()
        cls.space.configuration.settings = template_definitions('scrum')
        cls.space.configuration.save()
        cls.section = cls.project
        cls.task = SpaceTask.objects.create(created_by=cls.owner, space=cls.section, title='Wspólne zadanie')
        cls.item = cls.task.work_item
        cls.hidden_project = make_space(name='Poufna przestrzeń', user=cls.owner, workplace=cls.workspace, visibility='private', private_owner=cls.owner)
        cls.foreign_project = make_space(name='Obca przestrzeń', user=cls.other, workplace=cls.foreign)

    def setUp(self):
        self.client.force_login(self.owner)
        session = self.client.session
        session['active_workplace_id'] = self.workspace.pk
        session.save()

    def url(self, suffix='', app='spaces'):
        return scoped_workplace_app_path(self.workspace, app, suffix)

    def space_url(self, suffix=''):
        return scoped_workplace_app_path(self.workspace, 'space', f'{self.space.slug}/{suffix}')

    def test_directory_plain_and_scoped_and_privacy(self):
        public = make_space(name='Otwarta przestrzeń', user=self.owner, workplace=self.workspace)
        self.client.force_login(self.member)
        for url in ['/spaces/', self.url()]:
            response = self.client.get(url, follow=True)
            self.assertEqual(response.status_code, 200)
            self.assertContains(response, 'Produkt')
            self.assertContains(response, 'data-column="visibility" role="columnheader">WIDOCZNOŚĆ')
            for label in ('Prywatna', 'Publiczna'):
                self.assertContains(response, f'data-column="visibility" role="cell" title="{label}">{label}</span>')
            rows = response.context['frontend_bootstrap']['data']['results']
            self.assertEqual({row['id']: row['visibility_label'] for row in rows}, {
                self.space.pk: 'Prywatna',
                public.pk: 'Publiczna',
            })
            self.assertNotContains(response, 'Poufna przestrzeń')
            self.assertNotContains(response, 'Obca przestrzeń')
            self.assertNotContains(response, 'Zespoły')

    def test_directory_sort_and_selection_actions_keep_query_and_space_permissions(self):
        second = make_space(name='Produkt Alfa', kind='software', user=self.owner, workplace=self.workspace)
        filters = {'q': 'Produkt', 'kind': 'software', 'sort': 'name_desc'}
        for path in ['/spaces/', self.url()]:
            with self.subTest(path=path):
                response = self.client.get(path, filters, follow=True)
                self.assertEqual(response.status_code, 200)
                self.assertContains(response, 'app-toolbar--switch-on-selection')
                self.assertContains(response, 'data-space-selection-edit aria-haspopup="dialog" aria-disabled="true"')
                self.assertContains(response, 'data-space-selection-delete aria-haspopup="dialog" aria-disabled="true"')
                data = response.context['frontend_bootstrap']['data']
                self.assertEqual([space['id'] for space in data['results']], [second.pk, self.space.pk])
                self.assertEqual(data['sort_label'], 'Nazwa Z–A')
                for url in (data['results'][0]['directory_edit_url'], data['results'][0]['directory_delete_url']):
                    self.assertEqual(parse_qs(urlsplit(url).query), {
                        **{key: [value] for key, value in filters.items()}, 'return_to': ['directory'],
                    })
                    dialog = self.client.get(self.url('v1/page/', app='api'), {'url': url}).json()
                    back = urlsplit(dialog['data']['return_url'])
                    self.assertEqual(back.path, self.url())
                    self.assertEqual(back.query, urlencode(filters))

        self.client.force_login(self.member)
        data = self.client.get(self.url(), filters).context['frontend_bootstrap']['data']
        self.assertTrue(data['results'])
        self.assertTrue(all(not row['directory_edit_url'] and not row['directory_delete_url'] for row in data['results']))

    def test_all_space_views_render(self):
        for view in ('overview', 'list', 'board', 'backlog', 'timeline', 'reports', 'settings'):
            with self.subTest(view=view):
                response = self.client.get(self.space_url(f'?view={view}'))
                self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get(self.space_url('configuration/')).status_code, 200)

    def test_list_and_backlog_keep_edit_and_delete_after_selection_tools(self):
        for view in ('list', 'backlog'):
            with self.subTest(view=view):
                response = self.client.get(self.space_url(f'?view={view}'))
                html = response.content.decode()
                before, actions = html.split('data-toolbar-selection-actions', 1)
                self.assertIn('data-toolbar-selection-count', before)
                self.assertEqual('data-backlog-bulk' in before, view == 'backlog')
                actions = actions.split('</form>', 1)[0]
                self.assertLess(actions.index('Edytuj'), actions.index('Usuń'))
                self.assertIn('data-space-selection-edit aria-haspopup="dialog" aria-disabled="true"', actions)
                self.assertIn('type="submit" class="tasks-filter-button" aria-haspopup="dialog" disabled', actions)

    def test_space_search_respects_workspace_and_project_access(self):
        self.client.force_login(self.member)
        for url in ['/spaces/search/', self.url('search/')]:
            for query in ('produkt', self.space.key.lower()):
                response = self.client.get(url, {'q': query})
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()['count'], 1)
                self.assertIn(self.space_url(''), response.json()['html'])
                self.assertIn('data-space-avatar=', response.json()['html'])
                self.assertEqual(response.headers['Cache-Control'], 'private, no-store')
            for query in ('Poufna', 'Obca'):
                self.assertEqual(self.client.get(url, {'q': query}).json()['count'], 0)
        self.client.force_login(self.observer)
        self.assertEqual(self.client.get(self.url('search/'), {'q': 'Produkt'}).json()['count'], 1)
        SpaceMembership.objects.filter(space=self.project, user=self.observer).delete()
        self.assertEqual(self.client.get(self.url('search/'), {'q': 'Produkt'}).json()['count'], 0)

    def test_space_search_limits_results_and_escapes_names(self):
        for number in range(52):
            make_space(user=self.owner, workplace=self.workspace, name=f'Wyszukiwanie {number:02}')
        response = self.client.get(self.url('search/'), {'q': 'Wyszukiwanie'})
        self.assertEqual(response.json()['count'], 50)
        self.assertIn('Następna strona', response.json()['html'])
        self.assertNotIn('Wyszukiwanie 50', response.json()['html'])
        self.project.name = '<script>Przestrzeń</script>'
        self.project.save()
        html = self.client.get(self.url('search/'), {'q': '<script>'}).json()['html']
        self.assertIn('&lt;script&gt;', html)
        self.assertNotIn('<script>', html)

    def test_space_search_requires_login_and_get(self):
        self.assertEqual(self.client.get(self.url('search/'), {'q': '   '}).json()['count'], 0)
        self.assertEqual(self.client.post(self.url('search/')).status_code, 405)
        self.client.logout()
        self.assertEqual(self.client.get(self.url('search/')).status_code, 302)

    def test_create_space_and_template_are_independent_of_management(self):
        payload = {'name': 'Nowa przestrzeń', 'key': 'NOW', 'kind': 'software', 'template': 'scrum', 'management': 'company', 'visibility': 'private'}
        response = self.client.post(self.url('create/'), payload, HTTP_X_WORK_MODAL='true')
        self.assertTrue(response.json()['saved'])
        space = Space.objects.get(key='NOW')
        self.assertTrue(space.configuration.shared)
        self.assertEqual(space.private_owner, self.owner)
        self.assertEqual(self.client.post(self.url('create/'), payload, HTTP_X_WORK_MODAL='true').status_code, 400)
        payload.update(key='BAD', kind='business')
        self.assertEqual(self.client.post(self.url('create/'), payload, HTTP_X_WORK_MODAL='true').status_code, 400)

    def test_create_space_generates_a_key_when_empty_or_omitted(self):
        defaults = {'kind': 'software', 'template': 'kanban', 'management': 'team', 'visibility': 'private'}
        for path, fields, expected in (
            ('/spaces/create/', {'name': '2026 · Żółć & Łąka 42'}, 'ZL'),
            (self.url('create/'), {'name': 'Rozwój aplikacji', 'key': ' '}, 'RA'),
            (self.url('create/'), {'name': 'Ła'}, 'L'),
            (self.url('create/'), {'name': '123'}, 'JD'),
        ):
            with self.subTest(path=path, name=fields['name']):
                response = self.client.post(path, {**defaults, **fields}, HTTP_X_WORK_MODAL='true')
                self.assertEqual(response.status_code, 200)
                self.assertTrue(response.json()['saved'])
                space = Space.objects.get(workplace=self.workspace, name=fields['name'])
                self.assertEqual(space.key, expected)

        response = self.client.post(self.url('create/'), {**defaults, 'name': 'Ł'})
        self.assertEqual(response.status_code, 400)
        self.assertIn('name', response.context['modal']['form'].errors)

    def test_edit_key_keeps_task_links_and_reserves_the_previous_key_for_filters(self):
        space = make_space(name='Marketing', key='MAR', user=self.owner, workplace=self.workspace)
        existing = SpaceTask.objects.create(space=space, title='Pierwsze zadanie marketingowe', created_by=self.owner)
        saved = SavedTaskFilter.objects.create(
            name='Zadania marketingu', query='space = mar', owner=self.owner, created_by=self.owner,
            workplace=self.workspace,
        )
        root = f'/space/{space.slug}/'
        scoped = self.url(f'{space.slug}/', app='space')
        form_data = {'name': space.name, 'description': 'Opis', 'visibility': space.visibility}

        self.client.force_login(self.member)
        self.assertEqual(self.client.post(scoped + 'edit/', {**form_data, 'key': 'mkt'}).status_code, 403)
        self.client.force_login(self.owner)
        response = self.client.post(scoped + 'edit/', {**form_data, 'key': 'mkt'}, HTTP_X_WORK_MODAL='true')
        self.assertTrue(response.json()['saved'])
        space.refresh_from_db()
        self.assertEqual(space.key, 'MKT')

        future = SpaceTask.objects.create(space=space, title='Drugie zadanie marketingowe', created_by=self.owner)
        self.assertEqual(future.work_item.key, 'MKT-2')
        existing.work_item.refresh_from_db()
        self.assertEqual(existing.work_item.key, 'MAR-1')
        for base in (root, scoped):
            self.assertContains(self.client.get(base + 'tasks/MAR-1/', follow=True), existing.title)
        saved_results = self.client.get(self.url(f'{saved.pk}/', app='filters'))
        self.assertEqual({row.key for row in saved_results.context['items']}, {'MAR-1', 'MKT-2'})
        search = self.client.get(self.url('search/', app='filters'), {'jql': 'project IN (MAR, MKT)'})
        self.assertEqual([row.key for row in search.context['items']], ['MKT-2', 'MAR-1'])

        create = {'name': 'Marketing', 'kind': 'business', 'template': 'tasks', 'management': 'team', 'visibility': 'private'}
        rejected = self.client.post(self.url('create/'), {**create, 'key': 'MAR'})
        self.assertContains(rejected, 'Wolna propozycja: MARK.', status_code=400)
        created = self.client.post(self.url('create/'), create, HTTP_X_WORK_MODAL='true')
        self.assertTrue(created.json()['saved'])
        self.assertTrue(Space.objects.filter(workplace=self.workspace, key='MARK').exists())
        restored = self.client.post(root + 'edit/', {**form_data, 'key': 'MAR'}, HTTP_X_WORK_MODAL='true')
        self.assertTrue(restored.json()['saved'])
        space.refresh_from_db()
        self.assertEqual(space.key, 'MAR')
        self.assertEqual(set(space.key_aliases.values_list('key', flat=True)), {'MAR', 'MKT'})

    def test_edit_unrelated_setting_keeps_legacy_space_key(self):
        old_key = self.space.key
        values = {'name': self.space.name, 'description': 'Nowy opis', 'visibility': self.space.visibility}
        for payload in (values, {**values, 'key': old_key}):
            response = self.client.post(self.space_url('edit/'), payload, HTTP_X_WORK_MODAL='true')
            self.assertTrue(response.json()['saved'])
            self.space.refresh_from_db()
            self.assertEqual(self.space.key, old_key)

    def test_create_page_keeps_visible_directory_behind_modal(self):
        self.client.force_login(self.member)
        for url in ['/spaces/create/', self.url('create/')]:
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertTemplateUsed(response, 'spaces/index.html')
                self.assertTemplateNotUsed(response, 'spaces/form_page.html')
                self.assertContains(response, 'Produkt')
                self.assertNotContains(response, 'Poufna przestrzeń')
                self.assertNotContains(response, 'Obca przestrzeń')
                self.assertEqual(response.context['modal']['directory_url'], self.url())
                self.assertEqual(response.context['modal']['action'], url)
                self.assertContains(response, 'Nazwa przestrzeni')
                self.assertNotContains(response, '>Wróć</a>')

    def test_create_page_preserves_invalid_form_over_directory(self):
        payload = {'name': 'Szkic przestrzeni', 'key': '!', 'kind': 'software', 'template': 'kanban', 'management': 'team', 'visibility': 'private'}
        for url in ['/spaces/create/', self.url('create/')]:
            with self.subTest(url=url):
                response = self.client.post(url, payload)
                self.assertEqual(response.status_code, 400)
                self.assertTemplateUsed(response, 'spaces/index.html')
                self.assertTemplateNotUsed(response, 'spaces/form_page.html')
                self.assertIn('key', response.context['modal']['form'].errors)
                self.assertContains(response, 'Szkic przestrzeni', status_code=400)
                self.assertContains(response, 'Produkt', status_code=400)
        self.assertFalse(Space.objects.filter(name='Szkic przestrzeni').exists())

    def test_template_picker_is_only_used_when_creating_spaces(self):
        for suffix in ('create/', 'manage/create/'):
            response = self.client.get(self.url(suffix), HTTP_X_WORK_MODAL='true')
            self.assertEqual(response.status_code, 200)
            html = response.json()['html']
            for key, template in TEMPLATES.items():
                self.assertIn(f'data-space-template="{key}"', html)
                path = f'img/space-templates/{key}.webp'
                self.assertIsNotNone(finders.find(path))
                self.assertIn(f'src="{static(path)}"', html)
                self.assertIn(str(template['description']), html)
            self.assertIn('data-space-fields disabled', html)
            self.assertIn('data-space-create hidden', html)
        response = self.client.get(self.space_url('edit/'), HTTP_X_WORK_MODAL='true')
        self.assertEqual(response.status_code, 200)
        self.assertNotIn('data-space-wizard', response.json()['html'])
        self.assertIn('<select name="template"', response.json()['html'])

    def test_each_template_creates_its_matching_configuration(self):
        for number, (key, template) in enumerate(TEMPLATES.items()):
            with self.subTest(template=key):
                payload = {'name': f'Przestrzeń {key}', 'key': f'TPL{chr(65 + number)}', 'kind': template['kind'], 'template': key, 'management': 'team', 'visibility': 'private'}
                response = self.client.post(self.url('create/'), payload, HTTP_X_WORK_MODAL='true')
                self.assertTrue(response.json()['saved'])
                space = Space.objects.get(workplace=self.workspace, key=payload['key'])
                self.assertEqual(space.template, key)
                self.assertIsNotNone(finders.find(f'img/banners/{key}.webp'))
                detail = self.client.get(scoped_workplace_app_path(self.workspace, 'space', f'{space.slug}/'))
                self.assertContains(detail, f'data-space-banner="{key}"')
                self.assertEqual(space.kind, template['kind'])
                self.assertEqual(space.configuration.settings, template_settings(key))
                self.assertEqual(space.private_owner, self.owner)

    def test_new_template_keys_preserve_task_defaults_and_transitions(self):
        for index, template in enumerate(TEMPLATES):
            with self.subTest(template=template):
                settings = template_settings(template)
                for rows in settings.values():
                    self.assertEqual(len({row['key'] for row in rows}), len(rows))
                    for row in rows:
                        self.assertRegex(row['key'], r'^[A-Z]{1,5}$')
                        self.assertLess(len(row['key']), len(row['label']))
                stages = settings['statuses']
                self.assertEqual([row['transitions'] for row in stages],
                                 [[stages[target]['key']] for target in (1, 2, 3, 4, 1)])
                space = make_space(user=self.owner, workplace=self.workspace, name='Szablon ' + template,
                                   key='TEST' + chr(65 + index), kind=TEMPLATES[template]['kind'], template=template)
                space.configuration.settings = settings
                space.configuration.save(update_fields=['settings'])
                base = self.url(space.slug + '/', app='space')
                custom = {field['key']: 'Treść' for field in settings['fields']}
                response = self.client.post(base + 'items/create/', {
                    'title': 'Błąd', 'work_type': 'BLA', 'priority': 'high',
                    **{'custom_' + key: value for key, value in custom.items()},
                })
                self.assertEqual(response.status_code, 302)
                task = SpaceTask.objects.get(space=space)
                item = task.work_item
                self.assertEqual((item.key, item.status, task.task_type), (f'{space.key}-1', stages[0]['key'], 'OGO'))
                self.assertEqual((item.type_icon, item.type_color), ('circle-alert', '#dc4b3e'))
                self.assertEqual(item.custom_values, custom)
                detail = base + f'tasks/{item.key}/'
                self.assertEqual(self.client.post(detail, {'action': 'subtask', 'title': 'Podzadanie'}).status_code, 302)
                child = task.subtasks.get()
                self.assertEqual((child.work_item.key, child.work_item.work_type, child.task_type),
                                 (f'{space.key}-1-2', settings['types'][0]['key'], 'OGO'))
                for stage in stages[1:4]:
                    result = self.client.post(detail + 'action/', {'action': 'status', 'status': stage['key']},
                                              HTTP_X_WORK_ACTION='true')
                    self.assertEqual(result.status_code, 200)
                task.refresh_from_db()
                self.assertTrue(task.is_completed)
                self.assertEqual(task.work_item.key, item.key)

    def test_new_template_roles_do_not_depend_on_the_display_key_or_order(self):
        space = make_space(user=self.owner, workplace=self.workspace, name='Role', template='scrum', kind='software')
        base = self.url(space.slug + '/', app='space')
        settings = template_settings('scrum')
        space.configuration.settings = settings
        space.configuration.save(update_fields=['settings'])
        editor = base + 'configuration/'
        values = {'revision': self.client.get(editor).context['revision'], 'configuration_section': 'types'}
        settings['categories'].append(settings['categories'].pop(0))
        for section, rows in settings.items():
            values[f'{section}-TOTAL_FORMS'] = values[f'{section}-INITIAL_FORMS'] = len(rows)
            for index, row in enumerate(rows):
                for name, value in row.items():
                    if name != 'role':
                        values[f'{section}-{index}-{name}'] = value if value is not None else ''
        values.update({'types-3-key': 'EP', 'types-0-role': 'epic', 'categories-0-role': 'general'})
        self.assertEqual(self.client.post(editor, values).status_code, 302)
        space.configuration.refresh_from_db()
        self.assertNotIn('role', space.configuration.settings['types'][0])
        self.assertNotIn('role', space.configuration.settings['categories'][0])
        epic = SpaceTask.objects.create(space=space, created_by=self.owner, title='Plan').work_item
        epic.work_type = 'EP'
        epic.save(update_fields=['work_type'])
        self.assertEqual(epic.task.task_type, 'OGO')
        payload = {'title': 'Wdrożenie', 'work_type': 'ZAD', 'priority': 'medium', 'epic': epic.pk}
        response = self.client.post(base + 'items/create/', payload)
        self.assertEqual(response.status_code, 302)
        self.assertEqual(epic.epic_items.get().task.task_type, 'OGO')
        nested = self.client.post(base + 'items/create/', {**payload, 'work_type': 'EP'})
        self.assertEqual(nested.status_code, 400)
        summary = self.client.get(base + '?view=overview').context['summary']
        self.assertEqual([(row['key'], row['total']) for row in summary['epics']], [(epic.key, 1)])

    def test_template_error_keeps_selection_and_space_details(self):
        payload = {'name': 'Szkic rekrutacji', 'key': '!', 'kind': 'business', 'template': 'recruitment', 'management': 'team', 'visibility': 'private'}
        response = self.client.post(self.url('create/'), payload, HTTP_X_WORK_MODAL='true')
        self.assertEqual(response.status_code, 400)
        html = response.json()['html']
        self.assertIn('value="Szkic rekrutacji"', html)
        self.assertIn('value="recruitment"', html)
        self.assertIn('data-space-template-picker hidden', html)
        image = static('img/space-templates/recruitment.webp')
        self.assertEqual(html.count(f'src="{image}"'), 2)  # Card and selected template.
        self.assertNotIn('data-space-fields disabled', html)
        payload.update(template='unknown')
        response = self.client.post(self.url('create/'), payload, HTTP_X_WORK_MODAL='true')
        self.assertEqual(response.status_code, 400)
        self.assertIn('data-space-fields disabled', response.json()['html'])
        self.assertFalse(Space.objects.filter(name=payload['name']).exists())

    def test_member_cannot_create_organization_managed_space(self):
        self.client.force_login(self.member)
        response = self.client.post(self.url('create/'), {'name': 'Nie', 'key': 'NO', 'kind': 'software', 'template': 'kanban', 'management': 'company', 'visibility': 'public'}, HTTP_X_WORK_MODAL='true')
        self.assertEqual(response.status_code, 400)

    def test_item_create_uses_actual_actor_and_same_task(self):
        self.client.force_login(self.member)
        response = self.client.post(self.space_url('items/create/'), {'title': 'Nowe wspólne zadanie', 'work_type': 'story', 'priority': 'high', 'points': 5}, HTTP_X_WORK_MODAL='true')
        self.assertTrue(response.json()['saved'])
        task = SpaceTask.objects.get(title='Nowe wspólne zadanie')
        self.assertEqual(task.space.user, self.owner)
        self.assertEqual(task.activities.get(action='created').actor, self.member)
        self.assertEqual(task.work_item.points, 5)
        self.assertEqual(task.work_item.space, self.space)
        self.assertContains(self.client.get(self.space_url('?view=list')), task.title)
        self.assertContains(self.client.get(self.space_url(f'?view=backlog')), task.title)

    def test_closed_status_and_history_are_synchronized(self):
        self.client.force_login(self.member)
        for target in ('in_progress', 'resolved'):
            response = self.client.post(self.url(f'items/{self.item.pk}/action/'), {'action': 'status', 'status': target}, HTTP_X_WORK_ACTION='true')
            self.assertEqual(response.status_code, 200)
        response = self.client.post(self.url(f'items/{self.item.pk}/action/'), {'action': 'status', 'status': 'closed'}, HTTP_X_WORK_ACTION='true')
        self.assertEqual(response.status_code, 200)
        self.task.refresh_from_db()
        self.assertTrue(self.task.is_completed)
        self.assertIsNotNone(self.task.completion_date)
        event = self.task.activities.filter(action='status_changed').latest('pk')
        self.assertEqual(event.actor, self.member)
        self.client.post(self.url(f'items/{self.item.pk}/action/'), {'action': 'status', 'status': 'reopened'})
        self.task.refresh_from_db()
        self.assertFalse(self.task.is_completed)
        self.assertIsNone(self.task.completion_date)

    def test_disallowed_transition_rolls_back(self):
        config = self.space.configuration
        config.settings['statuses'][0]['transitions'] = ['in_progress']
        config.save()
        response = self.client.post(self.url(f'items/{self.item.pk}/action/'), {'action': 'status', 'status': 'closed'}, HTTP_X_WORK_ACTION='true')
        self.assertEqual(response.status_code, 400)
        self.task.refresh_from_db()
        self.assertEqual(self.task.status, 'new')
        self.assertFalse(self.task.activities.filter(action='status_changed').exists())

    def test_observer_cannot_edit_or_change_status(self):
        self.client.force_login(self.observer)
        self.assertEqual(self.client.get(self.url(f'items/{self.item.pk}/edit/')).status_code, 403)
        self.assertEqual(self.client.post(self.url(f'items/{self.item.pk}/action/'), {'action': 'status', 'status': 'closed'}).status_code, 403)
        self.assertEqual(self.client.get(self.space_url('configuration/')).status_code, 403)

    def test_workspace_membership_and_assignee_do_not_grant_private_task_access(self):
        task = SpaceTask.objects.create(
            created_by=self.owner, space=self.space, title='Ukryte zadanie',
            visibility='private', private_owner=self.owner, assignee=self.member,
        )
        self.client.force_login(self.member)
        self.assertNotContains(self.client.get(self.space_url('?view=list')), 'Ukryte zadanie')
        self.assertEqual(self.client.get(self.url(f'items/{task.work_item.pk}/edit/')).status_code, 404)

    def test_foreign_assignee_is_rejected(self):
        response = self.client.post(self.space_url('items/create/'), {'title': 'Nie', 'work_type': 'task', 'priority': 'medium', 'assignee': self.other.pk}, HTTP_X_WORK_MODAL='true')
        self.assertEqual(response.status_code, 400)
        self.assertFalse(SpaceTask.objects.filter(title='Nie').exists())

    def test_stable_key_survives_task_number_compaction(self):
        second = SpaceTask.objects.create(created_by=self.owner, space=self.section, title='Drugie')
        key = second.work_item.key
        self.task.delete()
        second.refresh_from_db()
        self.assertEqual(second.work_item.key, key)
        third = SpaceTask.objects.create(created_by=self.owner, space=self.section, title='Trzecie')
        self.assertNotEqual(third.work_item.key, key)

    def test_sprint_completion_returns_unfinished_to_backlog(self):
        sprint = Sprint.objects.create(space=self.space, name='Sprint 1', start_on=date(2026, 10, 1), end_on=date(2026, 10, 14))
        WorkItem.objects.filter(pk=self.item.pk).update(sprint=sprint)
        self.client.post(self.space_url(f'sprints/{sprint.pk}/action/'), {'action': 'start'})
        sprint.refresh_from_db()
        self.assertEqual(sprint.state, 'active')
        self.assertContains(self.client.get(self.space_url('?view=board')), self.task.title)
        self.client.post(self.space_url(f'sprints/{sprint.pk}/action/'), {'action': 'close'})
        self.item.refresh_from_db()
        sprint.refresh_from_db()
        self.assertEqual(sprint.state, 'closed')
        self.assertIsNone(self.item.sprint_id)
        self.assertTrue(self.item.in_backlog)

    def test_membership_revocation_removes_all_access(self):
        self.client.force_login(self.member)
        WorkplaceMembership.objects.filter(workplace=self.workspace, user=self.member).update(is_active=False)
        response = self.client.get(self.space_url())
        self.assertEqual(response.status_code, 302)
        self.assertNotIn(f'/spaces/{self.space.pk}/', response['Location'])

    def test_csrf_is_required(self):
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.owner)
        self.assertEqual(client.post(self.url('create/'), {}).status_code, 403)
        self.assertEqual(client.post(self.url(f'items/{self.item.pk}/action/'), {'action': 'status', 'status': 'closed'}).status_code, 403)


    def test_publishing_space_preserves_private_task_memberships(self):
        self.task.visibility, self.task.private_owner = 'private', self.owner
        self.task.save()
        SpaceTaskMembership.objects.create(task=self.task, user=self.member, role='member')
        response = self.client.post(self.space_url('edit/'), {'name': 'Produkt', 'visibility': 'public'}, HTTP_X_WORK_MODAL='true')
        self.assertTrue(response.json()['saved'])
        self.assertTrue(self.task.memberships.filter(user=self.member).exists())


    def test_task_cannot_move_out_of_its_own_space(self):
        from django.core.exceptions import ValidationError
        from django.db import transaction
        original_key = self.item.key
        self.task.space = self.hidden_project
        with self.assertRaises(ValidationError), transaction.atomic():
            self.task.save()
        self.item.refresh_from_db()
        self.assertEqual(self.item.space, self.space)
        self.assertEqual(self.item.key, original_key)


    def test_foreign_parent_relation_is_rejected(self):
        from django.core.exceptions import ValidationError
        from django.db import transaction
        parent = SpaceTask.objects.create(space=self.foreign_project, created_by=self.other, title='Obcy rodzic')
        with self.assertRaises(ValidationError), transaction.atomic():
            SpaceTask.objects.create(space=self.space, created_by=self.owner, parent=parent, title='Niepoprawne powiązanie')


    def test_configuration_updates_workflow_and_rejects_stale_or_used_removal(self):
        url = self.space_url('configuration/')
        response = self.client.get(url)
        payload = {'revision': response.context['revision']}
        for group in response.context['sets']:
            formset = group['formset']
            payload.update({f'{formset.prefix}-TOTAL_FORMS': str(formset.total_form_count()), f'{formset.prefix}-INITIAL_FORMS': str(formset.initial_form_count())})
            for i, form in enumerate(formset.extra_forms, formset.initial_form_count()):
                for key, field in form.fields.items():
                    if field.initial is not None and not isinstance(field.initial, bool):
                        payload[f'{formset.prefix}-{i}-{key}'] = field.initial
            for i, initial in enumerate(formset.initial):
                for key, value in initial.items():
                    payload[f'{formset.prefix}-{i}-{key}'] = value if value is not None else ''
        payload['statuses-0-label'] = 'Zaplanowane'
        payload['statuses-0-transitions'] = ['in_progress']
        self.assertEqual(self.client.post(url, payload).status_code, 302)
        self.assertContains(self.client.post(url, payload), 'Konfiguracja zmieniła się', status_code=400)
        self.space.configuration.refresh_from_db()
        self.assertEqual(self.space.configuration.settings['statuses'][0]['label'], 'Zaplanowane')
        response = self.client.post(self.url(f'items/{self.item.pk}/action/'), {'action': 'status', 'status': 'closed'}, HTTP_X_WORK_ACTION='true')
        self.assertEqual(response.status_code, 400)

    def test_deleting_workspace_cascades_shared_configuration(self):
        workspace = self.workspace
        workspace.delete()
        self.assertFalse(Space.objects.filter(pk=self.space.pk).exists())


    def test_edit_date_and_completed_sprint_are_preserved_in_form(self):
        sprint = Sprint.objects.create(space=self.space, name='Zamknięty', start_on=date(2026, 10, 1), end_on=date(2026, 10, 14), state='closed')
        WorkItem.objects.filter(pk=self.item.pk).update(start_at=timezone.make_aware(datetime(2026, 10, 3)), sprint=sprint)
        response = self.client.get(self.url(f'items/{self.item.pk}/edit/'), HTTP_X_WORK_MODAL='true')
        self.assertIn('value="2026-10-03T00:00"', response.json()['html'])
        self.assertIn('Zamknięty', response.json()['html'])
