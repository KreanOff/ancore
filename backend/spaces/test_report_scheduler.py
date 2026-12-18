import io
import os
import runpy
import sys
from datetime import datetime
from threading import Event
from types import SimpleNamespace
from unittest.mock import Mock, call, patch
from zoneinfo import ZoneInfo

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.db import OperationalError
from django.test import SimpleTestCase, TransactionTestCase

from core.management.commands.runserver import Command as Runserver
from workplaces.models import create_workplace_for_user
from . import report_scheduler
from .models import SpaceReport, SpaceReportSnapshot
from .testing import make_space


class SchedulerLifecycleTests(SimpleTestCase):
    def test_collection_starts_immediately_and_wakes_at_2359_and_midnight(self):
        start = datetime(2026, 12, 18, 23, 58, 59, tzinfo=ZoneInfo('Europe/Warsaw')).timestamp()
        stopped = Mock()
        stopped.is_set.side_effect = [False, False, False, True]
        # A long second pass crosses midnight. The next check should run immediately.
        clock = [start, start + .75, start + 1, start + 62, start + 62, start + 63]
        with patch.object(report_scheduler, 'time', side_effect=clock), \
                patch.object(report_scheduler, 'connection') as db, \
                patch.object(report_scheduler, 'connections') as connections, \
                patch.object(report_scheduler, 'collect_daily_reports') as collect:
            db.introspection.table_names.return_value = [SpaceReportSnapshot._meta.db_table]
            report_scheduler._run(stopped)
        db.introspection.table_names.assert_called_once()
        self.assertEqual(collect.call_count, 3)
        self.assertEqual(connections.close_all.call_count, 3)
        self.assertEqual(stopped.wait.call_args_list, [call(.25), call(0), call(58)])

    def test_unmigrated_database_and_connection_error_recover_without_restart(self):
        stopped = Mock()
        stopped.is_set.side_effect = [False, False, False, True]
        tables = [SpaceReportSnapshot._meta.db_table]
        with patch.object(report_scheduler, 'connection') as db, \
                patch.object(report_scheduler, 'connections') as connections, \
                patch.object(report_scheduler, 'collect_daily_reports', side_effect=[OperationalError(), 1]) as collect, \
                self.assertLogs(report_scheduler.logger, level='ERROR') as logs:
            db.introspection.table_names.side_effect = [[], tables, tables]
            report_scheduler._run(stopped)
        self.assertEqual(collect.call_count, 2)
        self.assertEqual(len(logs.records), 1)
        self.assertEqual(connections.close_all.call_count, 3)

    def test_development_server_only_starts_after_binding_and_stops_on_exit(self):
        def serve(*args, **kwargs):
            start.assert_not_called()
            kwargs['on_bind'](8000)
            start.assert_called_once_with()
            start.return_value.assert_not_called()
            raise SystemExit(3)

        with patch.object(report_scheduler, 'start_report_scheduler') as start, \
                patch.object(Runserver, 'check_migrations'), patch.object(Runserver, 'get_handler'), \
                patch('django.core.management.commands.runserver.run', side_effect=serve), self.assertRaises(SystemExit):
            call_command('runserver', '--noreload', '--no-frontend-build', stdout=io.StringIO())
        start.return_value.assert_called_once_with()

    def test_gunicorn_worker_restarts_and_storage_share_one_configuration(self):
        with patch.dict(os.environ, DJANGO_SETTINGS_MODULE='ancore.settings'), patch.dict(sys.modules), \
                patch.object(report_scheduler, 'start_report_scheduler') as start:
            sys.modules.pop('ancore.wsgi', None)
            hooks = runpy.run_path(settings.BASE_DIR / 'deploy/backend/gunicorn.conf.py')
            storage = SimpleNamespace()
            hooks['post_worker_init'](storage)
            hooks['worker_exit'](None, storage)
            start.assert_not_called()
            sys.modules['ancore.wsgi'] = SimpleNamespace()
            first, second = SimpleNamespace(), SimpleNamespace()
            stop_first, stop_second = Mock(), Mock()
            start.side_effect = [stop_first, stop_second]
            hooks['post_worker_init'](first)
            hooks['post_worker_init'](second)
            hooks['worker_exit'](None, first)
            stop_first.assert_called_once_with()
            stop_second.assert_not_called()
            hooks['worker_exit'](None, second)
            stop_second.assert_called_once_with()


class SchedulerCollectionTests(TransactionTestCase):
    def test_background_worker_and_manual_command_refresh_the_same_daily_record(self):
        user = get_user_model().objects.create_user(username='worker', email='worker@example.test')
        workspace = create_workplace_for_user(user, 'Raporty')
        space = make_space(user=user, workplace=workspace, name='Zadania')
        report = SpaceReport.objects.create(space=space, created_by=user, name='Stan', metrics=['total'])
        collected = Event()
        collect = report_scheduler.collect_daily_reports
        now = datetime(2026, 12, 18, 23, 30, tzinfo=ZoneInfo('Europe/Warsaw'))

        def capture():
            collect(now)
            collected.set()

        with patch.object(report_scheduler, 'collect_daily_reports', side_effect=capture):
            stop = report_scheduler.start_report_scheduler()
            try:
                self.assertTrue(collected.wait(timeout=10))
            finally:
                stop()
        snapshot = report.snapshots.get()
        self.assertEqual(snapshot.captured_at, now)
        final = now.replace(minute=59)
        with patch('django.utils.timezone.now', return_value=final), \
                patch.object(report_scheduler, 'start_report_scheduler') as start:
            call_command('collect_report_snapshots', stdout=io.StringIO())
        start.assert_not_called()
        self.assertEqual(report.snapshots.get().captured_at, final)
