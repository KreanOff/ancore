"""Downloadable tables and personal definitions for the current space."""
from urllib.parse import urlencode

from django.db.models import Count
from django.http import Http404, JsonResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.text import slugify

from core.i18n import lazy_t, t
from core.list_window import window_page, window_payload
from workplaces.policy import read_only
from .models import SpaceReport, SpaceTask
from .report_periods import period_start
from .report_statistics import statistic_choices, statistic_counts
from .reports import (
    TASK_COLUMNS, csv_response, report_activity, report_priorities, report_scope, report_snapshot,
    report_sprints, report_statuses, report_url, report_workload, task_row,
)
from .services import space_url
from .summary import materialized_summary_items


METRICS = (
    ('total', lazy_t('Wszystkie zadania'), lazy_t('Postęp')),
    ('open', lazy_t('Otwarte zadania'), lazy_t('Postęp')),
    ('completed', lazy_t('Zakończone zadania'), lazy_t('Postęp')),
    ('completion_percent', lazy_t('Ukończenie (%)'), lazy_t('Postęp')),
    ('overdue', lazy_t('Otwarte po terminie'), lazy_t('Terminy i planowanie')),
    ('due_soon', lazy_t('Otwarte z terminem w ciągu 7 dni'), lazy_t('Terminy i planowanie')),
    ('unassigned', lazy_t('Otwarte bez wykonawcy'), lazy_t('Terminy i planowanie')),
    ('unestimated', lazy_t('Otwarte bez estymacji'), lazy_t('Terminy i planowanie')),
    ('points', lazy_t('Wszystkie punkty'), lazy_t('Terminy i planowanie')),
    ('completed_points', lazy_t('Ukończone punkty'), lazy_t('Terminy i planowanie')),
    ('created', lazy_t('Utworzone w okresie'), lazy_t('Aktywność w okresie')),
    ('recently_completed', lazy_t('Zakończone w okresie'), lazy_t('Aktywność w okresie')),
    ('logged_minutes', lazy_t('Czas pracy (min)'), lazy_t('Aktywność w okresie')),
)
ACTIVITY_KEYS = {'created': 'created', 'recently_completed': 'completed', 'logged_minutes': 'logged_minutes'}
CURRENT = lazy_t('Stan bieżący')


def report_action_url(request, space, report=None, delete=False):
    action = 'create/'
    if report is not None:
        action = f'{report.pk}/delete/' if delete else f'{report.pk}/edit/'
    return space_url(request, space, f'reports/{action}')


def metric_choices():
    return [(value, str(label)) for value, label, _ in METRICS]


def personal_report(request, space, key):
    if not (key.isascii() and key.isdecimal() and len(key) < 19):
        raise Http404
    return get_object_or_404(space.saved_reports, pk=int(key), created_by=request.user)


def _builtins(space):
    rows = {
        'tasks': (t('Lista zadań'), t('Klucze, tytuły, statusy, priorytety, wykonawcy i terminy'), 'list-checks'),
        'progress': (t('Postęp prac'), t('Otwarte i zakończone zadania, terminy i punkty'), 'chart-no-axes-combined'),
        'activity': (t('Dzienna aktywność'), t('Utworzone i zakończone zadania oraz czas pracy według dnia'), 'calendar-days'),
        'workload': (t('Obciążenie zespołu'), t('Zadania, zaległości, otwarte punkty i czas pracy według wykonawcy'), 'users'),
        'overdue': (t('Zadania po terminie'), t('Wszystkie otwarte zadania z przekroczonym terminem'), 'calendar-clock'),
        'statuses': (t('Rozkład statusów'), t('Liczba i udział zadań w każdym statusie'), 'circle-dot'),
        'priorities': (t('Priorytety'), t('Liczba i udział otwartych zadań według priorytetu'), 'flag'),
    }
    if space.template == 'scrum':
        rows['sprints'] = (t('Realizacja sprintów'), t('Zadania, punkty i stopień ukończenia każdego sprintu'), 'layers')
    return rows


def _scope(days, activity=False, current=True):
    if not activity:
        return str(CURRENT)
    return t('Stan i ostatnie {days} dni', days=days) if current else t('Ostatnie {days} dni', days=days)


def report_catalog(request, space, days, assignee_options):
    writable = not read_only(request)
    saved = space.saved_reports.filter(created_by=request.user).order_by('-updated_at', '-pk')
    builtins = _builtins(space)
    # Saved reports precede built-ins. One page can span the two sources.
    saved_count = saved.count()
    page = window_page(range(saved_count + len(builtins)), request, limit_parameter='list_limit_reports')
    start, end = page.start_index() - 1, page.end_index()
    labels = dict(metric_choices())
    rows = []
    for report in saved.annotate(snapshot_count=Count('snapshots'))[start:end]:
        metrics = report.metrics
        names = [labels[key] for key in metrics] + [row['label'] for row in report.statistics]
        daily = report.collection_period == SpaceReport.Period.DAY
        history = {'view': 'reports', 'report': report.pk, 'report_export': 'history',
                   'report_period': days if daily and not report.retention_count else 'recent'}
        retention = f'limit {report.retention_count}' if report.retention_count else t('bez limitu')
        rows.append({
            'id': str(report.pk), 'name': report.name, 'icon': 'chart-column',
            'description': ', '.join(names), 'metrics': metrics, 'statistics': report.statistics,
            'scope': f'{report.get_collection_period_display()} · {retention}',
            'collection_period': report.collection_period, 'snapshot_count': report.snapshot_count,
            'retention_count': report.retention_count,
            'edit_url': report_action_url(request, space, report) if writable else '',
            'delete_url': report_action_url(request, space, report, delete=True) if writable else '',
            'history_url': space_url(request, space) + '?' + urlencode(history),
        })
    builtin_rows = list(builtins.items())[max(0, start - saved_count):max(0, end - saved_count)]
    for key, (name, description, icon) in builtin_rows:
        rows.append({
            'id': key, 'name': name, 'icon': icon, 'description': description,
            'scope': _scope(days, key in ('activity', 'workload'), key != 'activity'),
            'metrics': [], 'statistics': [], 'edit_url': '', 'delete_url': '', 'history_url': '',
        })
    for row in rows:
        params = {} if row['id'] == 'tasks' else {'report': row['id']}
        row['export_url'] = report_url(request, space, report_export='csv', **params)
        row['xlsx_url'] = report_url(request, space, report_export='xlsx', **params)
        row['preview_url'] = report_url(request, space, report_export='preview', **params)
    return {
        'rows': rows, 'window': window_payload(request, page, space_url(request, space)),
        'create_url': report_action_url(request, space) if writable else '',
        'period_choices': SpaceReport.Period.choices,
        'metric_choices': [{'value': key, 'label': label, 'group': group} for key, label, group in METRICS],
        'statistic_choices': statistic_choices(request, space, assignee_options=assignee_options) if writable else [],
    }


def metric_rows(request, items, now, metrics, statistics, *, days=None):
    # A report with just named counters needs only their filtered COUNT query.
    snapshot = report_snapshot(items, now) if any(k not in ACTIVITY_KEYS for k in metrics) else {}
    if any(k in ACTIVITY_KEYS for k in metrics):
        period, activity, _, _ = report_activity(request, items, now, days=days)
    labels = dict(metric_choices())
    rows = []
    for key in metrics:
        if key in ACTIVITY_KEYS:
            value = activity[ACTIVITY_KEYS[key]]
            scope = period['label']
        else:
            value = snapshot[key]
            scope = str(CURRENT)
        rows.append([labels[key], value, scope])
    counts = statistic_counts(items, statistics, now)
    rows.extend([row['label'], count, str(CURRENT)] for row, count in zip(statistics, counts, strict=True))
    return [t('Statystyka'), t('Wartość'), t('Zakres')], rows


def _group_rows(request, space, items, now, key, sprint_filter):
    scope = str(CURRENT)
    if key in ('activity', 'workload'):
        period, _, trend, logged_by_assignee = report_activity(request, items, now)
    if key == 'activity':
        scope = period['label']
        columns = [t('Data'), t('Utworzone'), t('Zakończone'), t('Czas pracy (min)')]
        fields = ['date', 'created', 'completed', 'logged_minutes']
        rows = trend
    elif key == 'workload':
        scope = t('{CURRENT} · czas pracy {label}', CURRENT=CURRENT, label=period['label'])
        rows = report_workload(request, space, items, now, logged_by_assignee)
        columns = [t('Wykonawca'), t('Wszystkie'), t('Otwarte'), t('Zakończone'), t('Po terminie'), t('Punkty otwarte'),
                   t('Czas pracy (min) · {label}', label=period['label'])]
        fields = ['label', 'total', 'open', 'completed', 'overdue', 'points', 'logged_minutes']
    elif key == 'sprints':
        _, rows = report_sprints(request, space, items, sprint_filter)
        columns = ['Sprint', t('Stan'), t('Początek'), t('Koniec'), t('Wszystkie'), t('Otwarte'), t('Zakończone'),
                   t('Punkty'), t('Ukończone punkty'), t('Ukończenie (%)')]
        fields = ['name', 'state_label', 'start_on', 'end_on', 'total', 'open', 'completed',
                  'points', 'completed_points', 'completion_percent']
    else:
        if key == 'statuses':
            rows = report_statuses(request, space, items)
            columns = ['Status', t('Zadania'), t('Udział (%)')]
        else:
            rows = report_priorities(request, space, items)
            columns = [t('Priorytet'), t('Otwarte'), t('Udział (%)')]
        fields = ['label', 'count', 'percent']
    return columns, [[row[field] for field in fields] for row in rows], scope


def report_output(request, space, items, now):
    """Use exactly the same columns and values for preview and the full download."""
    key = request.GET.get('report', 'tasks')
    builtins = _builtins(space)
    personal = None
    if key in builtins:
        name = builtins[key][0]
    else:
        personal = personal_report(request, space, key)
        name = personal.name
    scoped, sprint_filter, _ = report_scope(request, space, items)
    preview = request.GET.get('report_export') == 'preview'
    scope = str(CURRENT)
    metrics = ()
    if key in ('tasks', 'overdue'):
        if key == 'overdue':
            scoped = scoped.exclude(task__status='closed').filter(task__due_at__lt=now).order_by('task__due_at', 'pk')
        else:
            scoped = scoped.order_by('number', 'pk')
        scoped = scoped.select_related('task__assignee', 'sprint')
        statuses = {row['key']: row['label'] for row in space.display_statuses}
        columns = [t(label) for label in TASK_COLUMNS]
        if preview:
            page = window_page(scoped, request)
            rows = [task_row(item, statuses) for item in page]
        else:
            # Streaming CSV is consumed after the request language is restored.
            priorities = {key: str(label) for key, label in SpaceTask.PRIORITY_CHOICES}
            rows = (task_row(item, statuses, priorities) for item in scoped.iterator(chunk_size=1000))
    else:
        scoped = materialized_summary_items(scoped)
        if personal or key == 'progress':
            metrics = personal.metrics if personal else [k for k, _, _ in METRICS if k not in ACTIVITY_KEYS]
            days = None
            # Keep the existing explicit activity filter for live daily reports.
            if personal and (personal.collection_period != SpaceReport.Period.DAY or 'report_period' not in request.GET):
                today = timezone.localdate(now)
                days = (today - period_start(personal, today)).days + 1
            columns, rows = metric_rows(request, scoped, now, metrics, personal.statistics if personal else [], days=days)
            scope = ' · '.join(dict.fromkeys(row[2] for row in rows))
        else:
            columns, rows, scope = _group_rows(request, space, scoped, now, key, sprint_filter)
        if preview:
            page = window_page(rows, request)
            rows = page.object_list
    if preview:
        response = JsonResponse({'name': name, 'columns': columns, 'rows': rows,
                                 'window': window_payload(request, page, space_url(request, space))})
        response['Cache-Control'] = 'private, no-store'
        return response
    slug = 'przestrzeni' if key == 'tasks' else (slugify(name) or key)
    filename = f'raport-{slug}-{space.pk}-{timezone.localdate(now).isoformat()}'
    if request.GET.get('report_export') == 'xlsx':
        from .report_xlsx import xlsx_response
        return xlsx_response(columns, rows, filename + '.xlsx', space=space, title=name,
                             kind='personal' if personal else key, now=now, scope=scope, metrics=metrics)
    return csv_response(columns, rows, filename + '.csv')
