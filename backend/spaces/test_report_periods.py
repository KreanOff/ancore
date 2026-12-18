import csv
import io
from datetime import date, datetime, timedelta
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings

from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import scoped_workplace_app_path
from .models import SpaceMembership, SpaceReport, SpaceTask, SpaceTaskMembership, SpaceTaskWorkLog
from .report_snapshots import capture_report, collect_daily_reports
from .testing import make_space


WARSAW = ZoneInfo('Europe/Warsaw')


@override_settings(TIME_ZONE='Europe/Warsaw')
class ReportCollectionPeriodTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.owner = users.create_user(username='owner', email='owner@example.test')
        cls.author = users.create_user(username='author', email='author@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Statystyki')
        WorkplaceMembership.objects.create(workplace=cls.workspace, user=cls.author)
        cls.space = make_space(user=cls.owner, workplace=cls.workspace, name='Wyniki',
                               visibility='private', private_owner=cls.owner)
        cls.access = SpaceMembership.objects.create(space=cls.space, user=cls.author, role='observer')

    def report(self, period, anchor, *, metrics=('total',), statistics=(), limit=0):
        return SpaceReport.objects.create(
            space=self.space, created_by=self.author, name='Wyniki', metrics=list(metrics),
            statistics=list(statistics), collection_period=period, period_anchor=anchor.date(), retention_count=limit,
        )

    def task(self, when, **fields):
        with patch('django.utils.timezone.now', return_value=when):
            return SpaceTask.objects.create(space=self.space, created_by=self.owner, title='Zadanie', **fields)

    def catalog_entry(self):
        self.client.force_login(self.author)
        api = scoped_workplace_app_path(self.workspace, 'api', 'v1/page/')
        path = scoped_workplace_app_path(self.workspace, 'space', self.space.slug + '/')
        response = self.client.get(api, {'url': path + '?view=reports&priority=urgent&report_period=7'})
        self.assertEqual(response.status_code, 200)
        return response.json()['data']['reports']['catalog']['rows'][0]

    def csv_rows(self, url):
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        body = b''.join(response.streaming_content).decode('utf-8-sig')
        return list(csv.reader(io.StringIO(body), delimiter=';'))

    def test_daily_preview_defaults_to_one_day_and_explicit_filter_does_not_change_history(self):
        now = datetime(2026, 12, 18, 12, tzinfo=WARSAW)
        report = self.report('day', now, metrics=['created'])
        self.task(now - timedelta(days=1), priority='urgent')
        self.task(now, priority='urgent')
        with patch('django.utils.timezone.now', return_value=now):
            self.assertTrue(capture_report(report.pk, now))
            entry = self.catalog_entry()
            preview = entry['preview_url']
            self.assertEqual(self.client.get(preview).json()['rows'][0][1], 2)
            path = scoped_workplace_app_path(self.workspace, 'space', self.space.slug + '/')
            current = self.client.get(path, {'view': 'reports', 'report_export': 'preview', 'report': report.pk})
            self.assertEqual(current.json()['rows'][0][1], 1)
            self.assertEqual(self.client.get(entry['history_url']).json()['points'][-1]['value'], 1)

    def test_calendar_week_and_seven_days_roll_over_on_different_dates(self):
        anchor = datetime(2026, 10, 21, 12, tzinfo=WARSAW)  # Wednesday
        week = self.report('week', anchor, metrics=['created'])
        fixed = self.report('7d', anchor, metrics=['created'])
        self.task(anchor - timedelta(days=1))
        self.task(anchor)
        self.assertEqual(collect_daily_reports(anchor), 2)
        self.assertEqual(week.snapshots.get().values[0]['value'], 2)
        self.assertEqual(fixed.snapshots.get().values[0]['value'], 1)
        sunday = datetime(2026, 10, 25, 23, 59, tzinfo=WARSAW)
        monday = sunday + timedelta(minutes=1)
        self.assertEqual(collect_daily_reports(sunday), 2)
        self.assertEqual(collect_daily_reports(monday), 2)
        self.assertEqual(fixed.snapshots.get().day, monday.date())
        self.assertEqual(week.snapshots.count(), 2)
        wednesday = monday + timedelta(days=2)
        self.task(wednesday)
        self.assertEqual(collect_daily_reports(wednesday), 2)
        self.assertEqual(list(week.snapshots.order_by('day').values_list('period_start', 'day', 'collection_period')), [
            (date(2026, 10, 19), sunday.date(), 'week'), (monday.date(), wednesday.date(), 'week'),
        ])
        self.assertEqual(list(fixed.snapshots.order_by('day').values_list('period_start', 'day', 'collection_period')), [
            (anchor.date(), monday.date(), '7d'), (wednesday.date(), wednesday.date(), '7d'),
        ])
        self.assertEqual(fixed.snapshots.get(day=wednesday.date()).values[0]['value'], 1)

    def test_calendar_month_and_quarter_span_leap_day_and_end_at_midnight(self):
        february = datetime(2028, 2, 29, 23, 59, tzinfo=WARSAW)
        march = february + timedelta(minutes=1)
        april = datetime(2028, 4, 1, tzinfo=WARSAW)
        month = self.report('month', february, metrics=['created'])
        quarter = self.report('quarter', february, metrics=['created'])
        self.task(february)
        for timestamp in (february, march, april - timedelta(minutes=1), april):
            self.assertEqual(collect_daily_reports(timestamp), 2)
        self.assertEqual([(row.period_start, row.day, row.values[0]['value'])
                          for row in month.snapshots.order_by('day')], [
            (date(2028, 2, 1), february.date(), 1), (march.date(), date(2028, 3, 31), 0), (april.date(), april.date(), 0),
        ])
        self.assertEqual([(row.period_start, row.day, row.values[0]['value'])
                          for row in quarter.snapshots.order_by('day')], [
            (date(2028, 1, 1), date(2028, 3, 31), 1), (april.date(), april.date(), 0),
        ])

    def test_multiday_activity_uses_local_dates_and_elapsed_work_across_dst(self):
        start = datetime(2026, 10, 24, tzinfo=WARSAW)
        now = datetime(2026, 10, 26, 10, tzinfo=WARSAW)
        report = self.report('3d', start,
                             metrics=['total', 'open', 'created', 'recently_completed', 'logged_minutes'],
                             statistics=[{'label': 'Pilne', 'field': 'priority', 'value': 'urgent'}])
        self.task(start - timedelta(minutes=1), status='closed')
        current = self.task(start, priority='urgent')
        self.assertTrue(capture_report(report.pk, start))
        initial = report.snapshots.get()
        self.assertEqual([row['value'] for row in initial.values], [2, 1, 1, 0, 0, 1])
        self.task(start + timedelta(days=1), status='closed')
        for first, last in (
            (start - timedelta(minutes=10), start + timedelta(minutes=15)),
            (datetime(2026, 10, 25, 1, 30, tzinfo=WARSAW), datetime(2026, 10, 25, 3, 30, tzinfo=WARSAW)),
            (now - timedelta(minutes=10), now + timedelta(minutes=30)),
        ):
            SpaceTaskWorkLog.objects.create(task=current, author=self.owner, started_at=first, ended_at=last)
        self.assertTrue(capture_report(report.pk, now))
        latest = report.snapshots.get()
        self.assertEqual((latest.pk, latest.period_start, latest.day), (initial.pk, start.date(), now.date()))
        self.assertEqual([row['value'] for row in latest.values], [3, 1, 2, 1, 205, 1])
        midnight = start + timedelta(days=3)
        self.assertTrue(capture_report(report.pk, midnight))
        new = report.snapshots.get(day=midnight.date())
        self.assertEqual([row['value'] for row in new.values], [3, 1, 0, 0, 0, 1])
        self.assertEqual(report.snapshots.get(pk=initial.pk).values, latest.values)

    def test_history_limit_counts_measurements_including_the_open_period_and_ignores_gaps(self):
        anchor = datetime(2026, 1, 30, 12, tzinfo=WARSAW)
        limited = self.report('2d', anchor, limit=5)
        unlimited = self.report('2d', anchor)
        for offset in (0, 2, 4, 6, 10):
            self.assertEqual(collect_daily_reports(anchor + timedelta(days=offset)), 2)
        prior = list(limited.snapshots.order_by('day').values_list('pk', flat=True))
        self.assertEqual(len(prior), 5)
        for hours in (1, 24):
            self.assertEqual(collect_daily_reports(anchor + timedelta(days=10, hours=hours)), 2)
            self.assertEqual(list(limited.snapshots.order_by('day').values_list('pk', flat=True)), prior)
        next_start = anchor + timedelta(days=12)
        self.assertEqual(collect_daily_reports(next_start), 2)
        self.assertEqual(collect_daily_reports(next_start), 0)
        self.assertEqual(list(limited.snapshots.order_by('day').values_list('pk', flat=True))[:4], prior[1:])
        for report, offsets in ((limited, [2, 4, 6, 10, 12]), (unlimited, [0, 2, 4, 6, 10, 12])):
            self.assertEqual(list(report.snapshots.order_by('day').values_list('period_start', flat=True)),
                             [anchor.date() + timedelta(days=offset) for offset in offsets])

    def test_revocation_rechecks_private_parents_without_pruning_an_uncollected_period(self):
        anchor = datetime(2026, 7, 31, 10, tzinfo=WARSAW)
        report = self.report('14d', anchor, metrics=['total', 'created'], limit=1)
        parent = self.task(anchor, visibility='private', private_owner=self.owner)
        self.task(anchor, parent=parent, assignee=self.author)
        grant = SpaceTaskMembership.objects.create(task=parent, user=self.author)
        self.assertTrue(capture_report(report.pk, anchor))
        self.assertEqual([row['value'] for row in report.snapshots.get().values], [2, 2])
        grant.delete()
        self.assertTrue(capture_report(report.pk, anchor + timedelta(days=13)))
        remaining = report.snapshots.get()
        self.assertEqual([row['value'] for row in remaining.values], [0, 0])
        self.access.delete()
        self.assertEqual(collect_daily_reports(anchor + timedelta(days=14)), 0)
        self.assertEqual(report.snapshots.get().pk, remaining.pk)

    def test_preview_uses_period_to_date_and_live_filters_while_history_displays_actual_intervals(self):
        start = datetime(2026, 1, 31, 9, tzinfo=WARSAW)
        report = self.report('30d', start, metrics=['created', 'total'], limit=2)

        def at(offset):
            return start + timedelta(days=offset)

        self.task(start)
        self.assertTrue(capture_report(report.pk, at(29)))
        self.task(at(34))
        self.assertTrue(capture_report(report.pk, at(59)))
        # No collection for the third period. Its activity must not leak into the fourth.
        self.task(at(87), priority='urgent')
        self.task(at(90), priority='urgent')
        self.task(at(110), priority='low')
        self.task(at(112), priority='urgent')
        self.assertTrue(capture_report(report.pk, at(112)))
        with patch('django.utils.timezone.now', return_value=at(112)):
            entry = self.catalog_entry()
            self.assertEqual((entry['collection_period'], entry['retention_count'], entry['snapshot_count']),
                             ('30d', 2, 2))
            preview = self.client.get(entry['preview_url']).json()
            # Two urgent tasks created during this period, three urgent tasks overall.
            self.assertEqual([row[1] for row in preview['rows']], [2, 3])
            self.assertEqual([row[1] for row in self.csv_rows(entry['export_url'])[1:]], ['2', '3'])
            params = parse_qs(urlsplit(entry['history_url']).query)
            self.assertEqual(params['report_period'], ['recent'])
            self.assertNotIn('priority', params)
            history = self.client.get(entry['history_url']).json()
            self.assertTrue(history['recent'] and history['periodic'])
            self.assertEqual(history['window']['count'], 2)
            expected = [(at(30).date().isoformat(), at(59).date().isoformat(), 1),
                        (at(60).date().isoformat(), at(89).date().isoformat(), None),
                        (at(90).date().isoformat(), at(112).date().isoformat(), 3)]
            self.assertEqual([(point['period_start'], point['date'], point['value'])
                              for point in history['points']], expected)
            self.assertEqual({point['collection_period'] for point in history['points']}, {'30d'})
            self.assertIsNone(history['points'][1]['captured_at'])
            exported = self.csv_rows(history['export_url'])
            self.assertEqual(exported[0], ['Od', 'Do', 'Czas pomiaru', 'Statystyka', 'Wartość'])
            self.assertEqual([(row[0], row[1], int(row[4]) if row[4] else None) for row in exported[1:]], expected)

    def test_unlimited_recent_history_shows_latest_twenty_periods_without_dropping_older_rows(self):
        start = datetime(2026, 3, 2, 12, tzinfo=WARSAW)
        report = self.report('week', start)
        for offset in range(22):
            self.assertTrue(capture_report(report.pk, start + timedelta(weeks=offset)))
        with patch('django.utils.timezone.now', return_value=start + timedelta(weeks=21)):
            entry = self.catalog_entry()
            history = self.client.get(entry['history_url']).json()
            self.assertEqual(len(history['points']), 20)
            self.assertEqual(history['points'][0]['period_start'], '2026-03-16')
            self.assertEqual(report.snapshots.count(), 22)
            report.retention_count = 22
            report.save(update_fields=['retention_count'])
            limited = self.client.get(entry['history_url']).json()
            self.assertEqual((limited['window']['end'], limited['window']['count']), (20, 22))
            expanded = self.client.get(limited['window']['next_url']).json()
            self.assertEqual(expanded['window']['end'], 22)
            self.assertEqual(expanded['points'], limited['points'])
            self.assertEqual(len(self.csv_rows(limited['export_url'])), 23)
