"""Minute-aligned collection in a running Ancore web process."""
import logging
from threading import Event, Thread
from time import time

from django.db import connection, connections

from .models import SpaceReportSnapshot
from .report_snapshots import collect_daily_reports


logger = logging.getLogger(__name__)


def _run(stopped):
    ready = False
    while not stopped.is_set():
        # Warsaw's minute boundaries coincide with UTC, including DST changes.
        # Compute the deadline before collection so a slow pass cannot skip 23:59.
        deadline = (time() // 60 + 1) * 60
        try:
            try:
                # runserver can bind before local migrations have been applied.
                if not ready:
                    ready = SpaceReportSnapshot._meta.db_table in connection.introspection.table_names()
                if ready:
                    collect_daily_reports()
            finally:
                # No request lifecycle closes this thread's database connections.
                connections.close_all()
        except Exception:
            ready = False
            logger.exception('Nie udało się zebrać statystyk raportów. Kolejna próba za minutę.')
        stopped.wait(max(0, min(60, deadline - time())))


def start_report_scheduler():
    """Start after server initialization. Database locks coordinate concurrent workers."""
    stopped = Event()
    thread = Thread(target=_run, args=(stopped,), name='ancore-report-snapshots', daemon=True)
    thread.start()

    def stop():
        stopped.set()
        thread.join(timeout=5)

    return stop
