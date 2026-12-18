from datetime import date, datetime, timedelta
from unittest.mock import patch
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import SimpleTestCase, TestCase, override_settings

from workplaces.models import create_workplace_for_user
from workplaces.services import scoped_workplace_app_path
from .models import SpaceReport, SpaceReportSnapshot
from .report_periods import period_start, prune_snapshots
from .report_snapshots import capture_report
from .testing import make_space


class ReportPeriodTests(SimpleTestCase):
    def test_calendar_boundaries(self):
        for period, day, expected in (
            ('day', date(2026, 12, 31), date(2026, 12, 31)),
            ('week', date(2027, 1, 3), date(2026, 12, 28)),
            ('week', date(2027, 1, 4), date(2027, 1, 4)),
            ('month', date(2028, 2, 29), date(2028, 2, 1)),
            ('quarter', date(2027, 3, 31), date(2027, 1, 1)),
            ('quarter', date(2027, 4, 1), date(2027, 4, 1)),
            ('quarter', date(2027, 12, 31), date(2027, 10, 1)),
        ):
            with self.subTest(period=period, day=day):
                self.assertEqual(period_start(SpaceReport(collection_period=period), day), expected)

    def test_fixed_periods_repeat_from_anchor_even_across_leap_day(self):
        anchor = date(2028, 2, 28)
        for length in (2, 3, 7, 14, 30):
            report = SpaceReport(collection_period=f'{length}d', period_anchor=anchor)
            for index in (-1, 0, 1, 2):
                start = anchor + timedelta(days=index * length)
                self.assertEqual(period_start(report, start), start)
                self.assertEqual(period_start(report, start + timedelta(days=length - 1)), start)


@override_settings(TIME_ZONE='Europe/Warsaw')
class ReportRetentionTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.owner = get_user_model().objects.create_user(username='owner', email='owner@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Historia')
        cls.space = make_space(user=cls.owner, workplace=cls.workspace, name='Wyniki')
        cls.base = scoped_workplace_app_path(cls.workspace, 'space', f'{cls.space.slug}/reports/')
        cls.api = scoped_workplace_app_path(cls.workspace, 'api', 'v1/page/')

    def setUp(self):
        self.now = datetime(2027, 1, 3, 0, 30, tzinfo=ZoneInfo('Europe/Warsaw'))
        clock = patch('django.utils.timezone.now', return_value=self.now)
        self.clock = clock.start()
        self.addCleanup(clock.stop)
        self.client.force_login(self.owner)

    def post(self, report=None, **data):
        suffix = 'create/' if report is None else f'{report.pk}/edit/'
        return self.client.post(self.api + '?url=' + self.base + suffix, {'name': 'Postęp', 'metrics': 'total', **data})

    def create(self, **data):
        result = self.post(**data)
        self.assertEqual(result.status_code, 200, result.content[:500])
        report = SpaceReport.objects.get(pk=result.json()['id'])
        for days_ago in (2, 9, 12):
            at = self.now - timedelta(days=days_ago)
            report.snapshots.create(day=at.date(), captured_at=at, values=[])
        return report

    def test_default_and_reduced_limits_apply_to_measurements_including_the_latest(self):
        report = self.create()
        other = self.create()
        self.assertEqual((report.retention_count, report.collection_period), (0, 'day'))
        with self.assertNumQueries(0):
            self.assertEqual(prune_snapshots(report), 0)
        self.assertEqual(self.post(report, retention_count=2).status_code, 200)
        self.assertEqual(list(report.snapshots.order_by('-day').values_list('day', flat=True)),
                         [self.now.date(), self.now.date() - timedelta(days=2)])
        self.assertEqual(self.post(report, retention_count=1).status_code, 200)
        self.assertEqual(report.snapshots.get().day, self.now.date())
        self.assertEqual(other.snapshots.count(), 4)
        self.assertEqual(self.post(report, retention_count=0).status_code, 200)
        report.refresh_from_db()
        self.assertEqual(report.retention_count, 0)
        self.assertEqual(report.snapshots.count(), 1)

    def test_new_measurement_and_definition_change_enforce_limits(self):
        report = self.create(retention_count=4)
        tomorrow = self.now + timedelta(days=1)
        self.assertTrue(capture_report(report.pk, tomorrow))
        self.assertEqual(report.snapshots.count(), 4)
        self.assertEqual(report.snapshots.order_by('day').first().day, self.now.date() - timedelta(days=9))
        self.clock.return_value = tomorrow + timedelta(minutes=5)
        self.assertEqual(self.post(report, retention_count=1, metrics='open').status_code, 200)
        self.assertEqual(report.snapshots.get().values[0]['key'], 'open')

    def test_omitted_settings_preserve_values_and_period_change_resets_anchor(self):
        report = self.create(collection_period='7d', retention_count=1000)
        self.assertEqual(report.period_anchor, self.now.date())
        self.clock.return_value = self.now + timedelta(days=4)
        self.assertEqual(self.post(report).status_code, 200)
        self.assertEqual(self.post(report, collection_period='7d').status_code, 200)
        report.refresh_from_db()
        self.assertEqual((report.collection_period, report.retention_count, report.period_anchor),
                         ('7d', 1000, self.now.date()))
        self.assertEqual(self.post(report, collection_period='3d').status_code, 200)
        report.refresh_from_db()
        self.assertEqual(report.period_anchor, self.clock.return_value.date())
        latest = report.snapshots.order_by('-day').first()
        self.assertEqual((latest.day, latest.period_start, latest.collection_period),
                         (report.period_anchor, report.period_anchor, '3d'))

    def test_invalid_or_duplicate_settings_never_prune_or_overwrite(self):
        report = self.create(retention_count=10, collection_period='week')
        for field, values in (
            ('retention_count', ('', ' ', -1, 1001, '1.0', '2.5', 'x', ['1', '1'], ['0', '1'])),
            ('collection_period', ('', ' ', '1d', '6d', 'unknown', ['day', 'day'], ['week', 'day'])),
        ):
            for value in values:
                with self.subTest(field=field, value=value):
                    result = self.post(report, **{'retention_count': 1, field: value})
                    self.assertEqual(result.status_code, 400)
                    self.assertTrue(result.json()['message'])
        report.refresh_from_db()
        self.assertEqual((report.collection_period, report.retention_count), ('week', 10))
        self.assertEqual(report.snapshots.count(), 4)
        with self.assertRaises(IntegrityError), transaction.atomic():
            SpaceReport.objects.filter(pk=report.pk).update(retention_count=1001)

    def test_pruning_uses_one_query_and_does_not_remove_a_full_window(self):
        report = self.create(retention_count=4)
        with self.assertNumQueries(1):
            self.assertEqual(prune_snapshots(report), 0)
        report.retention_count = 2
        with self.assertNumQueries(1):
            self.assertEqual(prune_snapshots(report), 2)
        self.assertEqual(SpaceReportSnapshot.objects.count(), 2)
