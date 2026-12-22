"""Read-only space summary and drill-downs over the viewer's visible work items."""

from datetime import timedelta
from math import cos, pi, sin
from urllib.parse import urlencode

from django.contrib.auth import get_user_model
from django.core.exceptions import EmptyResultSet
from django.db.models import Count, Q
from django.db.models.expressions import RawSQL
from django.utils import timezone

from core.i18n import lazy_t, t
from accounts.avatar import account_avatar
from .models import SpaceTask, SpaceTaskActivity
from .defaults import classification_key, configuration_name_color, issue_type_icon
from .access import visible_to
from .item_query import item_filter_parameters
from .services import app_url, space_url, task_url


SUMMARY_SCOPES = {
    'completed': lazy_t('Zakończone w ostatnich 7 dniach'),
    'updated': lazy_t('Zaktualizowane w ostatnich 7 dniach'),
    'created': lazy_t('Utworzone w ostatnich 7 dniach'),
    'due': lazy_t('Z terminem w najbliższych 7 dniach'),
    'recent': lazy_t('Otwarte i zakończone w ostatnich 14 dniach'),
    'open': lazy_t('Otwarte zadania'),
}


def status_arc_path(start_percent, percent):
    """Clockwise SVG centerline; the donut's parent rotates it by -90 degrees."""
    if percent <= 0:
        return ''

    def point(position):
        angle = (position % 100) * 2 * pi / 100
        coordinates = (50 + 40 * cos(angle), 50 + 40 * sin(angle))
        return ' '.join(f'{value:.8f}'.rstrip('0').rstrip('.') for value in coordinates)

    start = point(start_percent)
    if percent >= 100:
        # An SVG arc with coincident endpoints is empty. Two semicircles form
        # the full ring while retaining the same open-path stroke behavior.
        opposite = point(start_percent + 50)
        return f'M {start} A 40 40 0 0 1 {opposite} A 40 40 0 0 1 {start}'
    end = point(start_percent + percent)
    return f'M {start} A 40 40 0 {1 if percent > 50 else 0} 1 {end}'


def _summary_filter(scope, now):
    """Keep the counters and their task-list links on the same conditions."""
    week_start = now - timedelta(days=7)
    if scope == 'completed':
        return Q(task__status='closed', task__completion_date__gte=week_start, task__completion_date__lte=now)
    if scope == 'updated':
        changed = SpaceTaskActivity.objects.filter(created_at__gte=week_start, created_at__lte=now).exclude(action='created')
        return Q(task_id__in=changed.values('task_id'))
    if scope == 'created':
        return Q(task__created_at__gte=week_start, task__created_at__lte=now)
    if scope == 'due':
        return ~Q(task__status='closed') & Q(task__due_at__gte=now, task__due_at__lte=now + timedelta(days=7))
    if scope == 'recent':
        return ~Q(task__status='closed') | Q(task__completion_date__gte=now - timedelta(days=14), task__completion_date__lte=now)
    if scope == 'open':
        return ~Q(task__status='closed')
    return Q()


def summary_scope(items, scope, now):
    return items.filter(_summary_filter(scope, now)) if scope in SUMMARY_SCOPES else items


def materialized_summary_items(items):
    """Keep the ACL/filter query separate from grouped summary joins.

    Flattening the nested permission subqueries into an assignee aggregation
    can make PostgreSQL choose deeply nested loops from stale row estimates.
    The materialized IDs are still selected by the original queryset, in the
    same statement and snapshot as each aggregate.
    """
    if items.query.is_empty():
        return items
    try:
        sql, params = items.order_by().values('pk').query.get_compiler(using=items.db).as_sql()
    except EmptyResultSet:
        return items.none()
    scope = RawSQL(
        f'WITH summary_items AS MATERIALIZED ({sql}) SELECT "pk" FROM summary_items', params,
    )
    return items.model.objects.using(items.db).filter(pk__in=scope).select_related('task', 'space')


def space_summary(request, space, items, now=None):
    now = now or timezone.now()
    items = materialized_summary_items(items)
    base = space_url(request, space)
    # Preserve the existing space filters when following a chart or counter.
    params = item_filter_parameters(request, 'q', 'group')

    def list_url(**filters):
        return base + '?' + urlencode({**params, 'view': 'list', **filters}, doseq=True)

    metric_options = (
        ('completed', t('Zakończone'), 'circle-check'),
        ('updated', t('Zaktualizowane'), 'refresh-cw'),
        ('created', t('Utworzone'), 'plus'),
        ('due', t('Zbliżające się terminy'), 'calendar-days'),
    )
    metric_counts = items.aggregate(**{
        key: Count('pk', filter=_summary_filter(key, now)) for key, _, _ in metric_options
    })
    metrics = [{'key': key, 'label': label, 'icon': icon, 'count': metric_counts[key], 'url': list_url(summary=key)}
               for key, label, icon in metric_options]

    current = summary_scope(items, 'recent', now)
    counts = dict(current.order_by().values_list('status').annotate(count=Count('pk')))
    status_total = sum(counts.values())
    statuses, offset = [], 0
    for status in space.display_statuses:
        count = counts.get(status['key'], 0)
        percent = count * 100 / status_total if status_total else 0
        statuses.append({**status, 'count': count, 'percent': round(percent),
                         'arc': f'{percent:.4f}', 'gap': f'{100 - percent:.4f}', 'offset': f'{-offset:.4f}',
                         'path': status_arc_path(offset, percent),
                         'url': list_url(summary='recent', status=status['key'])})
        offset += percent

    open_items = summary_scope(items, 'open', now)
    priority_counts = dict(open_items.order_by().values_list('task__priority').annotate(count=Count('pk')))
    open_total = sum(priority_counts.values())
    maximum = max(priority_counts.values(), default=1) or 1
    magnitude = 10 ** (len(str(maximum)) - 1)
    priority_axis_max = next(step * magnitude for step in (1, 2, 4, 5, 10) if step * magnitude >= maximum)
    priorities = [{'key': key, 'label': label, 'count': priority_counts.get(key, 0),
                   'height': f'{priority_counts.get(key, 0) * 100 / priority_axis_max:.4f}',
                   'url': list_url(summary='open', priority=key)}
                  for key, label in reversed(SpaceTask.PRIORITY_CHOICES)]

    type_counts = dict(items.order_by().values_list('work_type').annotate(count=Count('pk')))
    total = sum(type_counts.values())
    types = [{**row, 'icon': issue_type_icon(row['key'], row.get('icon')), 'color': configuration_name_color('types', row), 'count': type_counts.get(row['key'], 0),
              'percent': round(type_counts.get(row['key'], 0) * 100 / total) if total else 0,
              'url': list_url(work_type=row['key'])}
             for row in space.display_options('types')]

    workload_counts = list(open_items.order_by().values('task__assignee_id').annotate(count=Count('pk')).order_by('-count', 'task__assignee_id'))
    people = get_user_model().objects.in_bulk([row['task__assignee_id'] for row in workload_counts if row['task__assignee_id']])
    workload = []
    for row in workload_counts:
        user = people.get(row['task__assignee_id'])
        workload.append({'label': (user.get_full_name() or user.email) if user else t('Nieprzypisane'),
                         'avatar': account_avatar(user) if user else None, 'count': row['count'],
                         'percent': round(row['count'] * 100 / open_total) if open_total else 0,
                         'url': list_url(summary='open', assignee=user.pk if user else 'unassigned')})

    activities = visible_to(SpaceTaskActivity.objects.all(), request.user).filter(
        task_id__in=items.order_by().values('task_id'), created_at__lte=now,
    ).select_related('actor', 'task__work_item__space').order_by('-created_at', '-pk')[:8]
    activity_rows = [{'actor': (activity.actor.get_full_name() or activity.actor.email) if activity.actor else 'System',
                      'avatar': account_avatar(activity.actor), 'action': activity.get_action_display(),
                      'created_at': activity.created_at, 'key': activity.task.work_item.key,
                      'title': activity.task.title, 'url': task_url(request, activity.task)} for activity in activities]

    epics = []
    epic_type = classification_key(space.configuration.settings['types'], 'epic')
    if space.kind == 'software' and epic_type:
        epic_items = list(items.filter(work_type=epic_type).order_by('rank', 'pk'))
        child_counts = {row['epic_id']: row for row in items.filter(epic_id__in=[item.pk for item in epic_items]).order_by().values('epic_id').annotate(
            total=Count('pk'), closed=Count('pk', filter=Q(task__status='closed')),
        )}
        for item in epic_items:
            counts = child_counts.get(item.pk, {'total': 0, 'closed': 0})
            epics.append({'key': item.key, 'title': item.task.title, 'url': task_url(request, item.task),
                          **counts, 'percent': round(counts['closed'] * 100 / counts['total']) if counts['total'] else 0})

    return {'metrics': metrics, 'statuses': statuses, 'status_total': status_total,
            'priorities': priorities, 'priority_axis': {'max': priority_axis_max, 'middle': priority_axis_max / 2},
            'types': types, 'workload': workload,
            'activities': activity_rows, 'epics': epics, 'total': total, 'open_total': open_total,
            'list_url': list_url()}
