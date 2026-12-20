import csv
import io
from datetime import datetime, timedelta
from unittest.mock import patch
from urllib.parse import parse_qs, urlencode, urlsplit
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.test import TestCase

from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import ACTIVE_WORKPLACE_SESSION_KEY, scoped_workplace_app_path
from .models import SpaceMembership, SpaceReport, SpaceReportSnapshot
from .report_snapshots import statistic_key
from .testing import make_space


class ReportHistoryTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.owner = users.create_user(username='owner', email='owner@example.test')
        cls.member = users.create_user(username='member', email='member@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Historia')
        WorkplaceMembership.objects.create(workplace=cls.workspace, user=cls.member)
        cls.space = make_space(user=cls.owner, workplace=cls.workspace, name='Wydanie',
                               visibility='private', private_owner=cls.owner)
        cls.access = SpaceMembership.objects.create(space=cls.space, user=cls.member)
        cls.report = SpaceReport.objects.create(space=cls.space, created_by=cls.member, name='Moje',
                                               metrics=['total', 'created'])
        cls.base = scoped_workplace_app_path(cls.workspace, 'space', cls.space.slug + '/')
        cls.api = scoped_workplace_app_path(cls.workspace, 'api', 'v1/page/')
        cls.now = datetime(2026, 10, 26, 0, 20, tzinfo=ZoneInfo('Europe/Warsaw'))

    def setUp(self):
        self.client.force_login(self.member)
        session = self.client.session
        session[ACTIVE_WORKPLACE_SESSION_KEY] = self.workspace.pk
        session.save()
        clock = patch('django.utils.timezone.now', return_value=self.now)
        clock.start()
        self.addCleanup(clock.stop)

    def url(self, **params):
        return self.base + '?' + urlencode({'view': 'reports', 'report_export': 'history',
                                            'report': self.report.pk, **params})

    def sample(self, ago, value, key='total', label='Wszystkie zadania'):
        timestamp = self.now - timedelta(days=ago)
        return SpaceReportSnapshot(report=self.report, day=timestamp.date(), captured_at=timestamp,
                                   values=[{'key': key, 'label': label, 'value': value}])

    def test_scoped_history_and_csv_preserve_gaps_and_ignore_live_filters(self):
        SpaceReportSnapshot.objects.bulk_create([self.sample(0, 5), self.sample(2, 0), self.sample(3, 10)])
        response = self.client.get(self.api, {'url': self.url(date_from='2026-10-24', date_to='2026-10-26',
                                                             q='Inny', report_sprint='none')})
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual([p['value'] for p in data['points']], [0, None, 5])
        self.assertEqual(data['points'][0]['captured_at'], '2026-10-24T00:20:00+02:00')
        self.assertEqual(data['points'][-1]['captured_at'], '2026-10-26T00:20:00+01:00')
        self.assertEqual(data['window']['count'], 2)
        self.assertNotIn('report_sprint', data['export_url'])
        csv_response = self.client.get(data['export_url'])
        self.assertEqual(csv_response['Cache-Control'], 'private, no-store')
        rows = list(csv.reader(io.StringIO(b''.join(csv_response.streaming_content).decode('utf-8-sig')), delimiter=';'))
        self.assertEqual([row[-1] for row in rows[1:]], ['0', '', '5'])
        self.assertEqual(rows[2], ['2026-10-25', '', 'Wszystkie zadania', ''])

    def test_edited_criterion_is_not_merged_with_earlier_measurements(self):
        stat = {'label': '=Pilne', 'field': 'priority', 'value': 'urgent'}
        self.report.statistics = [stat]
        self.report.save()
        current = statistic_key(stat)
        old = statistic_key({**stat, 'value': 'high'})
        SpaceReportSnapshot.objects.bulk_create([self.sample(0, 3, current, '=Pilne'), self.sample(1, 8, old, '=Pilne')])
        data = self.client.get(self.url(statistic=current, report_period=7)).json()
        self.assertEqual([p['value'] for p in data['points']], [None] * 6 + [3])
        self.assertIn('archiwalna', dict(data['series'])[old])
        history = self.client.get(self.url(statistic=old, report_period=7)).json()
        self.assertEqual([p['value'] for p in history['points']][-2:], [8, None])
        latest = self.client.get(self.url(statistic=old, date_from='2026-10-26', date_to='2026-10-26')).json()
        self.assertEqual(latest['statistic'], old)
        self.assertIsNone(latest['points'][0]['value'])
        self.assertIn(b"'=Pilne", b''.join(self.client.get(data['export_url']).streaming_content))

    def test_pagination_keeps_chart_range_and_csv_complete(self):
        SpaceReportSnapshot.objects.bulk_create([self.sample(i, 90 - i) for i in range(55)])
        page = self.client.get(self.api, {'url': self.base + '?view=reports&priority=low&report_period=90'})
        row = page.json()['data']['reports']['catalog']['rows'][0]
        self.assertNotIn('priority', row['history_url'])
        initial = self.client.get(row['history_url']).json()
        self.assertEqual((len(initial['points']), initial['window']['end']), (90, 50))
        following = initial['window']['next_url']
        self.assertEqual(parse_qs(urlsplit(following).query)['statistic'], ['total'])
        expanded = self.client.get(following).json()
        self.assertEqual(expanded['points'], initial['points'])
        self.assertEqual((expanded['window']['start'], expanded['window']['end']), (51, 55))
        self.assertEqual(expanded['export_url'], initial['export_url'])
        self.assertEqual(len(b''.join(self.client.get(initial['export_url']).streaming_content).splitlines()), 91)

    def test_limits_and_empty_history(self):
        plain = '/space/' + self.space.slug + '/?' + urlsplit(self.url()).query
        data = self.client.get(plain, follow=True).json()
        self.assertEqual(data['window']['count'], 0)
        self.assertEqual(data['today'], '2026-10-26')
        self.assertTrue(all(row['value'] is None for row in data['points']))
        for days in (1, 366):
            start = (self.now.date() - timedelta(days=days - 1)).isoformat()
            result = self.client.get(self.url(date_from=start, date_to=data['today']))
            self.assertEqual(len(result.json()['points']), days)
        for start, end in [('2026-10-25', ''), ('invalid', '2026-10-01'), ('2026-10-26', '2026-10-24'),
                           ('2026-10-01', '2026-10-27'), ('2025-10-25', '2026-10-26')]:
            self.assertEqual(self.client.get(self.url(date_from=start, date_to=end)).status_code, 400)
        self.assertEqual(self.client.get(self.url(statistic='unknown')).status_code, 400)

    def test_author_space_workspace_and_module_are_rechecked(self):
        self.sample(0, 3).save()
        elsewhere = make_space(user=self.owner, workplace=self.workspace, name='Druga')
        other_workspace = create_workplace_for_user(self.owner, 'Drugi')
        other_space = make_space(user=self.owner, workplace=other_workspace, name='Wydanie')
        foreign = [SpaceReport.objects.create(space=space, created_by=user, name='Prywatny', metrics=['open'])
                   for space, user in [(self.space, self.owner), (elsewhere, self.member), (other_space, self.member)]]
        for kind in ('history', 'history_csv'):
            for key in ['tasks', '9' * 50, *[report.pk for report in foreign]]:
                self.assertEqual(self.client.get(self.url(report=key, report_export=kind)).status_code, 404)
        self.workspace.disabled_modules = ['spaces']
        self.workspace.save()
        self.assertEqual(self.client.get(self.url()).status_code, 404)
        self.workspace.disabled_modules = []
        self.workspace.save()
        self.access.delete()
        self.assertEqual(self.client.get(self.api, {'url': self.url()}).status_code, 404)
        self.assertEqual(self.client.get(self.url(report_export='history_csv')).status_code, 404)
