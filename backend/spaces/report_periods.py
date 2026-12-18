"""Calendar and anchored periods for personal reports, with optional history limits."""
from datetime import timedelta

from django.db.models import Subquery

from .models import SpaceReport


def period_start(report, day):
    period = report.collection_period
    if period == SpaceReport.Period.DAY:
        return day
    if period == SpaceReport.Period.WEEK:
        return day - timedelta(days=day.weekday())
    if period == SpaceReport.Period.MONTH:
        return day.replace(day=1)
    if period == SpaceReport.Period.QUARTER:
        return day.replace(month=day.month - (day.month - 1) % 3, day=1)
    # Fixed-length periods repeat from the day this setting was chosen.
    days = int(period.removesuffix('d'))
    return day - timedelta(days=(day - report.period_anchor).days % days)


def prune_snapshots(report):
    """Keep the latest N measurements, including the current one and ignoring gaps."""
    limit = report.retention_count
    if not limit:
        return 0
    # The first excluded day is NULL when there are no surplus measurements.
    first_expired = report.snapshots.order_by('-day').values('day')[limit:limit + 1]
    return report.snapshots.filter(day__lte=Subquery(first_expired)).delete()[0]
