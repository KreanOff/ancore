from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
import json
from threading import Barrier
from unittest.mock import patch
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.db import connections
from django.test import TestCase, TransactionTestCase, override_settings

from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import scoped_workplace_app_path
from .models import SpaceMembership, SpaceReport, SpaceReportSnapshot, SpaceTask, SpaceTaskMembership, SpaceTaskWorkLog
from .report_snapshots import capture_report, collect_daily_reports, statistic_key
from .testing import make_space


WARSAW = ZoneInfo('Europe/Warsaw')


@override_settings(TIME_ZONE='Europe/Warsaw')
class ReportSnapshotTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.owner = users.create_user(username='owner', email='owner@example.test')
        cls.author = users.create_user(username='author', email='author@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Pomiary')
        cls.membership = WorkplaceMembership.objects.create(workplace=cls.workspace, user=cls.author)
        cls.space = make_space(user=cls.owner, workplace=cls.workspace, name='Wyniki',
                               visibility='private', private_owner=cls.owner)
        cls.observer = SpaceMembership.objects.create(space=cls.space, user=cls.author, role='observer')
        cls.now = datetime(2026, 10, 30, 12, 5, tzinfo=WARSAW)
        cls.high = {'label': 'Ważne', 'field': 'priority', 'value': 'high'}

    def report(self, *metrics, statistics=()):
        return SpaceReport.objects.create(space=self.space, created_by=self.author, name='Wyniki',
                                          metrics=list(metrics), statistics=list(statistics))

    def task(self, **fields):
        return SpaceTask.objects.create(space=self.space, created_by=self.owner, title='Poufna nazwa', **fields)

    def test_collection_uses_the_author_scope_and_rechecks_parent_access(self):
        report = self.report('total', statistics=[self.high])
        self.task()
        parent = self.task(visibility='private', private_owner=self.owner)
        self.task(parent=parent, assignee=self.author, priority='high')
        grant = SpaceTaskMembership.objects.create(task=parent, user=self.author)
        self.assertEqual(collect_daily_reports(self.now), 1)
        self.assertEqual(report.snapshots.get().values, [
            {'key': 'total', 'label': 'Wszystkie zadania', 'value': 3},
            {'key': statistic_key(self.high), 'label': 'Ważne', 'value': 1},
        ])
        grant.delete()
        self.assertEqual(collect_daily_reports(self.now + timedelta(hours=1)), 1)
        self.assertEqual([row['value'] for row in report.snapshots.get().values], [1, 0])
        self.observer.delete()
        self.assertEqual(collect_daily_reports(self.now + timedelta(days=1)), 0)
        self.assertEqual(report.snapshots.count(), 1)

    def test_revoked_membership_guest_disabled_module_and_inactive_author_are_skipped(self):
        report = self.report('total')
        self.membership.role = 'guest'
        self.membership.save()
        self.assertFalse(capture_report(report.pk, self.now))
        self.membership.role = 'member'
        self.membership.save()
        self.workspace.disabled_modules = ['spaces']
        self.workspace.save()
        self.assertFalse(capture_report(report.pk, self.now))
        self.workspace.disabled_modules = []
        self.workspace.save()
        self.author.is_active = False
        self.author.save(update_fields=['is_active'])
        self.assertFalse(capture_report(report.pk, self.now))
        self.author.is_active = True
        self.author.save(update_fields=['is_active'])
        self.membership.delete()
        self.assertFalse(capture_report(report.pk, self.now))
        self.assertFalse(report.snapshots.exists())

    def test_activity_is_limited_to_the_local_day_until_capture(self):
        report = self.report('total', 'created', 'recently_completed', 'logged_minutes', 'completion_percent')
        midnight = self.now.replace(hour=0, minute=0)
        yesterday = midnight - timedelta(minutes=5)
        old = self.task(status='closed', completion_date=yesterday)
        today = self.task(status='closed', completion_date=midnight)
        SpaceTask.objects.filter(pk=old.pk).update(created_at=yesterday)
        SpaceTask.objects.filter(pk=today.pk).update(created_at=midnight)
        SpaceTaskWorkLog.objects.create(task=today, author=self.owner, started_at=yesterday,
                                        ended_at=midnight + timedelta(minutes=20))
        SpaceTaskWorkLog.objects.create(task=old, author=self.owner, started_at=self.now - timedelta(minutes=5),
                                        ended_at=self.now + timedelta(minutes=30))
        self.assertTrue(capture_report(report.pk, self.now))
        self.assertEqual([row['value'] for row in report.snapshots.get().values], [2, 1, 1, 25, 100])

    def test_hourly_refresh_last_minute_and_midnight_are_idempotent(self):
        report = self.report('open')
        start = self.now.replace(hour=22, minute=59)
        for minutes, expected in ((0, 1), (0, 0), (1, 1), (59, 0), (60, 1), (60, 0), (61, 1)):
            self.assertEqual(collect_daily_reports(start + timedelta(minutes=minutes)), expected)
        previous, current = report.snapshots.order_by('day')
        self.assertEqual(previous.captured_at, start + timedelta(minutes=60))
        self.assertEqual(current.day, previous.day + timedelta(days=1))
        self.assertEqual(current.captured_at, start + timedelta(minutes=61))
        self.assertFalse(capture_report(report.pk, start, replace=True))
        self.assertFalse(capture_report(report.pk, current.captured_at - timedelta(seconds=1), replace=True))

    def test_repeated_autumn_hour_refreshes_once_per_real_hour(self):
        report = self.report('total')
        first = datetime(2026, 10, 25, 2, 30, tzinfo=WARSAW)
        self.assertEqual(collect_daily_reports(first), 1)
        self.assertEqual(collect_daily_reports(first.replace(fold=1)), 1)
        self.assertEqual(collect_daily_reports(first.replace(fold=1, minute=31)), 0)
        self.assertEqual(report.snapshots.count(), 1)

    def test_saving_records_immediately_and_only_changes_todays_values_when_definition_changes(self):
        self.client.force_login(self.author)
        base = scoped_workplace_app_path(self.workspace, 'space', f'{self.space.slug}/reports/')
        data = {'name': 'Dzienny', 'metrics': 'total', 'statistics': json.dumps([self.high])}
        with patch('django.utils.timezone.now', return_value=self.now - timedelta(days=1)):
            response = self.client.post(base + 'create/?priority=low', data)
        report = SpaceReport.objects.get(pk=response.json()['id'])
        previous = report.snapshots.get()
        self.assertEqual([row['value'] for row in previous.values], [0, 0])
        self.task(priority='high')
        self.assertTrue(capture_report(report.pk, self.now))
        self.task(priority='low')
        edit = base + f'{report.pk}/edit/?priority=low'
        with patch('django.utils.timezone.now', return_value=self.now + timedelta(minutes=1)):
            data['name'] = 'Zmieniona nazwa'
            self.assertEqual(self.client.post(edit, data).status_code, 200)
            current = report.snapshots.get(day=self.now.date())
            self.assertEqual(current.captured_at, self.now)
            self.assertEqual([row['value'] for row in current.values], [1, 1])
            data['statistics'] = json.dumps([{**self.high, 'value': 'low'}])
            self.assertEqual(self.client.post(edit, data).status_code, 200)
            current.refresh_from_db()
            self.assertEqual([row['value'] for row in current.values], [2, 1])
            self.assertNotEqual(current.values[1]['key'], previous.values[1]['key'])
        self.assertEqual(report.snapshots.count(), 2)
        self.assertEqual(report.snapshots.get(pk=previous.pk).values, previous.values)
        with patch('django.utils.timezone.now', return_value=self.now + timedelta(minutes=2)):
            self.assertEqual(self.client.post(base + f'{report.pk}/delete/').status_code, 200)
        self.assertFalse(SpaceReportSnapshot.objects.exists())

    def test_one_failed_report_is_retried_without_blocking_others(self):
        invalid = self.report('unavailable')
        valid = self.report('open')
        with self.assertLogs('spaces.report_snapshots', level='ERROR'):
            self.assertEqual(collect_daily_reports(self.now), 1)
        self.assertTrue(valid.snapshots.exists())
        self.assertFalse(invalid.snapshots.exists())
        invalid.metrics = ['total']
        invalid.save()
        self.assertEqual(collect_daily_reports(self.now), 1)
        self.assertTrue(invalid.snapshots.exists())


class ConcurrentReportSnapshotTests(TransactionTestCase):
    def test_workers_recheck_due_reports_after_acquiring_the_lock(self):
        owner = get_user_model().objects.create_user(username='worker', email='worker@example.test')
        workspace = create_workplace_for_user(owner, 'Pomiary')
        space = make_space(user=owner, workplace=workspace, name='Wyniki')
        report = SpaceReport.objects.create(space=space, created_by=owner, name='Wyniki', metrics=['total'])
        barrier = Barrier(2)

        def capture(_):
            try:
                barrier.wait(timeout=10)
                return capture_report(report.pk, datetime(2026, 10, 30, 12, 5, tzinfo=WARSAW))
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sum(pool.map(capture, range(2))), 1)
        self.assertEqual(report.snapshots.count(), 1)
