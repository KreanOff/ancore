import json

from django.contrib.auth import get_user_model
from django.test import Client, TestCase

from tasks.models import TaskTag
from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import ACTIVE_WORKPLACE_SESSION_KEY, scoped_workplace_app_path
from .models import SpaceMembership, SpaceReport
from .testing import make_space


class ReportMutationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.owner = users.create_user(username='owner', email='owner@example.test')
        cls.member = users.create_user(username='member', email='member@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Raporty')
        cls.other_workspace = create_workplace_for_user(cls.owner, 'Inny Workspace')
        cls.membership = WorkplaceMembership.objects.create(workplace=cls.workspace, user=cls.member)
        WorkplaceMembership.objects.create(workplace=cls.other_workspace, user=cls.member)
        cls.space = make_space(user=cls.owner, workplace=cls.workspace, name='Analiza',
                               visibility='private', private_owner=cls.owner)
        cls.observer = SpaceMembership.objects.create(space=cls.space, user=cls.member, role='observer')
        cls.second_space = make_space(user=cls.owner, workplace=cls.workspace, name='Inna')
        cls.foreign_space = make_space(user=cls.owner, workplace=cls.other_workspace, name='Analiza')
        cls.statistic = {'label': 'Wysoki priorytet', 'field': 'priority', 'value': 'high'}
        cls.data = {'name': '  Mój raport ', 'metrics': ['open', 'total'], 'statistics': json.dumps([cls.statistic])}

    def setUp(self):
        self.client.force_login(self.member)
        session = self.client.session
        session[ACTIVE_WORKPLACE_SESSION_KEY] = self.workspace.pk
        session.save()

    def url(self, action='create', *, space=None, scoped=True, direct=False):
        space = space or self.space
        suffix = f'{space.slug}/reports/{action}/'
        if scoped:
            target = scoped_workplace_app_path(space.workplace, 'space', suffix)
            api = scoped_workplace_app_path(space.workplace, 'api', 'v1/page/')
        else:
            target, api = f'/space/{suffix}', '/api/v1/page/'
        return target if direct else f'{api}?url={target}'

    def create(self):
        response = self.client.post(self.url(), {**self.data, 'created_by': self.owner.pk, 'space': self.second_space.pk})
        self.assertEqual(response.status_code, 200, response.content[:500])
        report = SpaceReport.objects.get(space=self.space, created_by=self.member)
        self.assertEqual(response.json(), {'id': report.pk, 'saved': True})
        return report

    def test_personal_reports_allow_observer_crud_and_preserve_order(self):
        report = self.create()
        self.assertEqual((report.name, report.metrics, report.statistics), ('Mój raport', ['open', 'total'], [self.statistic]))
        data = {'name': 'Statystyki', 'statistics': json.dumps([self.statistic])}
        result = self.client.post(self.url(f'{report.pk}/edit', scoped=False), data)
        self.assertEqual(result.json(), {'id': report.pk, 'saved': True})
        report.refresh_from_db()
        self.assertEqual((report.name, report.metrics, report.statistics), ('Statystyki', [], [self.statistic]))
        second = self.client.post(self.url(scoped=False, direct=True), {'name': 'Ogólne', 'metrics': 'total'})
        self.assertEqual(second.status_code, 200)
        deleted = self.client.post(self.url(f'{report.pk}/delete', direct=True))
        self.assertEqual(deleted.json(), {'id': report.pk, 'deleted': True})
        self.assertEqual(SpaceReport.objects.get().pk, second.json()['id'])
        self.assertEqual(self.client.post(self.url(f'{report.pk}/edit'), self.data).status_code, 404)

    def test_invalid_definition_does_not_change_saved_report(self):
        report = self.create()
        foreign_tag = TaskTag.objects.create(user=self.owner, workplace=self.workspace, space=self.second_space, name='Obcy')
        invalid = [
            {'name': ' '}, {'name': 'A' * 121}, {'name': 'Nazwa\r\nraportu'},
            {'metrics': 'invalid'}, {'metrics': ['total', 'total']},
            {'metrics': [], 'statistics': '[]'}, {'statistics': '['}, {'statistics': 'null'},
        ]
        statistic = self.statistic
        for rows in (
            {}, [None], [statistic, {**statistic, 'label': ' WYSOKI PRIORYTET '}],
            [{**statistic, 'label': 'Wszystkie zadania'}], [{**statistic, 'label': 'A\x00B'}],
            [{**statistic, 'label': str(index)} for index in range(21)],
            [{**statistic, 'label': '  '}], [{**statistic, 'label': 's' * 81}],
            [{**statistic, 'field': 'task__created_by'}], [{**statistic, 'value': 'invalid'}],
            [{**statistic, 'value': ['high']}], [{**statistic, 'extra': 1}],
            [{**statistic, 'field': 'tag', 'value': str(foreign_tag.pk)}],
            [{**statistic, 'field': 'assignee', 'value': str(self.owner.pk)}],
        ):
            invalid.append({'statistics': json.dumps(rows)})
        for changes in invalid:
            with self.subTest(changes=changes):
                result = self.client.post(self.url(f'{report.pk}/edit'), {**self.data, 'name': 'Zmiana', **changes})
                self.assertEqual(result.status_code, 400)
                self.assertTrue(result.json()['message'])
        report.refresh_from_db()
        self.assertEqual(report.name, 'Mój raport')

    def test_author_space_and_workspace_are_checked_before_writes(self):
        report = self.create()
        for target in (self.second_space, self.foreign_space):
            for action in ('edit', 'delete'):
                url = self.url(f'{report.pk}/{action}', space=target)
                self.assertEqual(self.client.post(url, self.data).status_code, 404)
        self.client.force_login(self.owner)
        for action in ('edit', 'delete'):
            self.assertEqual(self.client.post(self.url(f'{report.pk}/{action}'), self.data).status_code, 404)
        self.client.force_login(self.member)
        self.observer.delete()
        for action in ('create', f'{report.pk}/edit', f'{report.pk}/delete'):
            self.assertEqual(self.client.post(self.url(action), self.data).status_code, 404)
        self.assertEqual(SpaceReport.objects.get().pk, report.pk)

    def test_guest_disabled_module_and_signed_out_requests_do_not_write(self):
        report = self.create()
        self.membership.role = 'guest'
        self.membership.save()
        for direct in (True, False):
            for action in ('create', f'{report.pk}/edit', f'{report.pk}/delete'):
                self.assertEqual(self.client.post(self.url(action, direct=direct), self.data).status_code, 403)
        self.workspace.disabled_modules = ['spaces']
        self.workspace.save()
        self.assertEqual(self.client.post(self.url(), self.data).status_code, 404)
        self.client.logout()
        self.assertEqual(self.client.post(self.url(), self.data).status_code, 401)
        self.assertEqual(SpaceReport.objects.get().pk, report.pk)

    def test_mutations_require_post_and_csrf(self):
        report = self.create()
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.member)
        for direct in (True, False):
            for action in ('create', f'{report.pk}/edit', f'{report.pk}/delete'):
                url = self.url(action, direct=direct)
                self.assertEqual(self.client.get(url).status_code, 405)
                self.assertEqual(client.post(url, self.data).status_code, 403)
        self.assertEqual(SpaceReport.objects.get().pk, report.pk)
