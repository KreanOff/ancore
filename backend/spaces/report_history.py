"""Read a personal report's measurements without rerunning current task queries."""
from datetime import date, timedelta
import re
from types import SimpleNamespace
from urllib.parse import urlencode

from django.http import JsonResponse
from django.utils import timezone
from django.utils.text import slugify

from core.i18n import t
from core.api import api_error
from core.list_window import window_page, window_payload
from .models import SpaceReport
from .report_catalog import metric_choices, personal_report
from .report_periods import period_start
from .report_snapshots import statistic_key
from .reports import csv_response, period_window
from .services import space_url


def _dates(request, now):
    if 'date_from' not in request.GET and 'date_to' not in request.GET:
        _, start, end, _ = period_window(request, now)
        return start, end
    try:
        start, end = [date.fromisoformat(request.GET.get(key, '')) for key in ('date_from', 'date_to')]
    except ValueError:
        raise ValueError(t('Podaj datę początkową i końcową.')) from None
    if start > end:
        raise ValueError(t('Data początkowa nie może być późniejsza niż końcowa.'))
    if end > timezone.localdate(now):
        raise ValueError(t('Wybierz daty do dzisiaj włącznie.'))
    if (end - start).days >= 366:
        raise ValueError(t('Wybierz okres do 366 dni.'))
    return start, end


def _series(report, snapshots, selected, periodic):
    labels = dict(metric_choices())
    if not periodic:
        labels.update({'created': t('Utworzone w danym dniu'), 'recently_completed': t('Zakończone w danym dniu')})
    options = {key: labels[key] for key in report.metrics}
    for row in report.statistics:
        options[statistic_key(row)] = row['label']

    # Changed criteria start a distinct series even if the user reuses a label.
    def add_archived(snapshot, only=None):
        for row in snapshot.values:
            key = row['key']
            if key not in options and (only is None or only == key):
                options[key] = t('{name} · archiwalna ({day})', name=labels.get(key, row['label']), day=format(snapshot.day, '%d.%m.%Y'))

    for snapshot in reversed(snapshots):
        add_archived(snapshot)
    if selected not in options and (selected in labels or re.fullmatch(r'custom:[0-9a-f]{64}', selected)):
        # Preserve an explicitly selected former counter across a change of dates.
        prior = report.snapshots.filter(values__contains=[{'key': selected}]).order_by('-day').first()
        if prior:
            add_archived(prior, only=selected)
    return options


def _point(day, start, period, snapshot, selected):
    value = None
    if snapshot:
        value = next((row['value'] for row in snapshot.values if row['key'] == selected), None)
    return {
        'date': day.isoformat(), 'period_start': start.isoformat(), 'collection_period': period,
        'value': value, 'captured_at': timezone.localtime(snapshot.captured_at).isoformat() if value is not None else None,
    }


def _period_points(snapshots, selected):
    """Space points by report, not day. Mark an interruption without fabricating readings."""
    previous = None
    for snapshot in snapshots:
        start = snapshot.period_start or snapshot.day
        period = snapshot.collection_period
        if previous and previous.collection_period == period:
            prior_end = start - timedelta(days=1)
            schedule = SimpleNamespace(collection_period=period, period_anchor=start)
            prior_start = period_start(schedule, prior_end)
            if previous.day < prior_start:
                yield _point(prior_end, prior_start, period, None, selected)
        yield _point(snapshot.day, start, period, snapshot, selected)
        previous = snapshot


def report_history(request, space):
    report = personal_report(request, space, request.GET.get('report', ''))
    now = timezone.now()
    recent = (request.GET.get('report_period') == 'recent'
              and 'date_from' not in request.GET and 'date_to' not in request.GET)
    if recent:
        today = timezone.localdate(now)
        snapshots = list(report.snapshots.filter(day__lte=today).order_by('-day')[:report.retention_count or 20])
        snapshots.reverse()
        start = (snapshots[0].period_start or snapshots[0].day) if snapshots else today
        end = snapshots[-1].day if snapshots else today
    else:
        try:
            start, end = _dates(request, now)
        except ValueError as exc:
            return api_error(str(exc), 400)
        snapshots = list(report.snapshots.filter(day__range=(start, end)).order_by('day'))
    periodic = (report.collection_period != SpaceReport.Period.DAY
                or any(row.collection_period != SpaceReport.Period.DAY for row in snapshots))
    selected = request.GET.get('statistic', '')
    series = _series(report, snapshots, selected, periodic)
    selected = selected or next(iter(series), '')
    if selected not in series:
        return api_error(t('Wybrana statystyka jest niedostępna w tym okresie.'), 400)
    if periodic or recent:
        points = list(_period_points(snapshots, selected))
    else:
        by_day = {row.day: row for row in snapshots}
        days = (start + timedelta(days=i) for i in range((end - start).days + 1))
        points = [_point(day, day, SpaceReport.Period.DAY, by_day.get(day), selected) for day in days]
    output = request.GET.get('report_export')
    if output in {'history_csv', 'history_xlsx'}:
        name = slugify(report.name) or str(report.pk)
        filename = f'historia-{name}-{report.pk}-{start}-{end}'
        dates = [t('Od'), t('Do')] if periodic else [t('Data')]
        columns = [*dates, t('Czas pomiaru'), t('Statystyka'), t('Wartość')]
        rows = ([*([p['period_start']] if periodic else []), p['date'], p['captured_at'], series[selected], p['value']]
                for p in points)
        if output == 'history_xlsx':
            from .report_xlsx import xlsx_response
            return xlsx_response(columns, rows, filename + '.xlsx', space=space, title=report.name,
                                 kind='history', now=now, scope=f'{start:%d.%m.%Y} – {end:%d.%m.%Y}',
                                 statistic=selected)
        return csv_response(columns, rows, filename + '.csv')
    period = {'report_period': 'recent'} if recent else {'date_from': start, 'date_to': end}
    params = {'view': 'reports', 'report': report.pk, 'statistic': selected, **period}
    base = space_url(request, space)
    page = window_page(range(sum(point['value'] is not None for point in points)), request)
    response = JsonResponse({
        'name': report.name, 'today': timezone.localdate(now), 'start': start, 'end': end,
        'periodic': periodic, 'recent': recent,
        'series': list(series.items()), 'statistic': selected, 'points': points,
        'window': window_payload(request, page, base, parameters={**params, 'report_export': 'history'}),
        'export_url': base + '?' + urlencode({**params, 'report_export': 'history_csv'}),
        'xlsx_url': base + '?' + urlencode({**params, 'report_export': 'history_xlsx'}),
    })
    response['Cache-Control'] = 'private, no-store'
    return response
