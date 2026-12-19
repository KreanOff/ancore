"""One personal measurement per reporting period, independent of temporary filters."""
from datetime import UTC
from hashlib import sha256
import json
import logging
from types import SimpleNamespace

from django.core.exceptions import PermissionDenied
from django.db import transaction
from django.utils import timezone, translation

from workplaces.policy import module_enabled, read_only
from .models import SpaceReport, SpaceReportSnapshot
from .report_catalog import metric_rows
from .report_periods import period_start, prune_snapshots
from .services import visible_items, visible_spaces
from .summary import materialized_summary_items


logger = logging.getLogger(__name__)


def statistic_key(statistic):
    """Keep distinct series when the definition changes, even with the same label."""
    identity = [statistic[key] for key in ('label', 'field', 'value')]
    return 'custom:' + sha256(json.dumps(identity, separators=(',', ':')).encode()).hexdigest()


def _window(now):
    local = timezone.localtime(now)
    minute = 59 if (local.hour, local.minute) == (23, 59) else 0
    # Keep the fold during the repeated local hour at the end of summer time.
    start = local.replace(minute=minute, second=0, microsecond=0)
    return local.date(), start.astimezone(UTC)


# Store the same metric labels for scheduled and interactive snapshots.
@translation.override('pl')
@transaction.atomic
def capture_report(report_id, now=None, *, replace=False):
    """Serialize workers and edits. Refresh the open period, preserving previous ones."""
    report = (SpaceReport.objects.select_for_update(of=('self',))
              .select_related('created_by', 'space__workplace__owner')
              .filter(pk=report_id, created_by__is_active=True).first())
    if report is None:
        return False
    now = now or timezone.now()
    day, cutoff = _window(now)
    latest = report.snapshots.order_by('-day').defer('values').first()
    if latest and (latest.captured_at > now or (not replace and latest.captured_at >= cutoff)):
        return False

    request = SimpleNamespace(user=report.created_by, workplace=report.space.workplace, GET={})
    if not module_enabled(request.workplace, 'spaces') or read_only(request):
        return False
    try:
        if not visible_spaces(request).filter(pk=report.space_id).exists():
            return False
    except PermissionDenied:
        # A saved report can outlive its author's Workspace membership.
        return False
    items = materialized_summary_items(visible_items(request).filter(space_id=report.space_id))
    start = period_start(report, day)
    days = (day - start).days + 1
    _, rows = metric_rows(request, items, now, report.metrics, report.statistics, days=days)
    keys = [*report.metrics, *(statistic_key(row) for row in report.statistics)]
    values = [
        {'key': key, 'label': label, 'value': value}
        for key, (label, value, _) in zip(keys, rows, strict=True)
    ]
    # A same-day change of schedule replaces today's provisional result.
    # On a later day, update only if it still belongs to the same period.
    same_period = (latest and latest.collection_period == report.collection_period
                   and (latest.period_start or latest.day) == start)
    if latest and (latest.day == day or same_period):
        snapshot = latest
    else:
        snapshot = SpaceReportSnapshot(report=report)
    snapshot.day = day
    snapshot.period_start = start
    snapshot.collection_period = report.collection_period
    snapshot.captured_at = now
    snapshot.values = values
    snapshot.save()
    if not same_period or replace:
        prune_snapshots(report)
    return True


def collect_daily_reports(now=None):
    """Refresh each due report independently so failures are retried on the next pass."""
    day, cutoff = _window(now or timezone.now())
    fresh = SpaceReportSnapshot.objects.filter(day=day, captured_at__gte=cutoff)
    due = (SpaceReport.objects.filter(created_by__is_active=True)
           .exclude(pk__in=fresh.values('report_id')).order_by('pk').values_list('pk', flat=True))
    captured = 0
    for report_id in due.iterator(chunk_size=200):
        try:
            if capture_report(report_id, now):
                captured += 1
        except Exception:
            logger.exception('Nie udało się zebrać statystyk raportu %s.', report_id)
    return captured
