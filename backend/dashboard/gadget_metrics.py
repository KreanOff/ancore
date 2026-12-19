"""Task gadget data from the dashboard's already authorized task scope."""
from collections import Counter
from datetime import datetime, time, timedelta

from django.contrib.auth import get_user_model
from django.db.models import Count, F, Q, Sum, Value
from django.db.models.functions import Greatest, Least, TruncDate
from django.utils import timezone

from core.i18n import t
from spaces.defaults import display_options
from spaces.models import SpaceConfiguration, SpaceTaskWorkLog
from spaces.services import task_url
from tasks.tagging import visible_tags


TASK_LIMIT = 5
METRIC_LIMIT = 8
TASK_LIST_KINDS = frozenset({
    'my_tasks', 'unassigned', 'blocked', 'due_today', 'no_deadline', 'high_priority',
    'recent_added', 'recent_closed', 'in_progress', 'reopened', 'backlog', 'start_soon',
})


def midnight(day):
    return timezone.make_aware(datetime.combine(day, time.min))


def task_rows(request, kind, tasks):
    opened = tasks.exclude(status='closed')
    due_order = (F('due_at').asc(nulls_last=True), 'pk')
    newest = ('-created_at', '-pk')
    detail_prefix = ''
    date_field = 'due_at'
    match kind:
        case 'my_tasks':
            rows = opened.filter(assignee=request.user).order_by(*due_order)
        case 'unassigned':
            rows = opened.filter(assignee__isnull=True).order_by(*due_order)
        case 'blocked':
            rows = opened.filter(blocked_at__isnull=False).order_by('blocked_at', 'pk')
            detail_prefix, date_field = t('Zablokowano'), 'blocked_at'
        case 'due_today':
            today = timezone.localdate()
            rows = opened.filter(due_at__gte=midnight(today), due_at__lt=midnight(today + timedelta(days=1))).order_by(*due_order)
        case 'no_deadline':
            rows = opened.filter(due_at__isnull=True).order_by(*newest)
        case 'high_priority':
            rows = opened.filter(priority__in=('urgent', 'high')).order_by('-priority', *due_order)
        case 'recent_added':
            now = timezone.now()
            rows = tasks.filter(created_at__gte=midnight(timezone.localdate(now) - timedelta(days=6)), created_at__lte=now).order_by(*newest)
            detail_prefix, date_field = t('Utworzono'), 'created_at'
        case 'recent_closed':
            now = timezone.now()
            rows = tasks.filter(status='closed', completion_date__gte=midnight(timezone.localdate(now) - timedelta(days=6)),
                                completion_date__lte=now).order_by('-completion_date', '-pk')
            detail_prefix, date_field = t('Zamknięto'), 'completion_date'
        case 'in_progress' | 'reopened':
            rows = opened.filter(status=kind).order_by(F('work_item__status_entered_at').desc(nulls_last=True), '-pk')
        case 'backlog':
            rows = opened.filter(work_item__in_backlog=True).order_by('work_item__rank', 'pk')
        case 'start_soon':
            today = timezone.localdate()
            rows = opened.filter(work_item__start_at__gte=midnight(today), work_item__start_at__lt=midnight(today + timedelta(days=7)))
            rows = rows.order_by('work_item__start_at', 'pk')
            detail_prefix, date_field = 'Start', 'start_at'
        case _:
            raise ValueError(f'Unsupported task list gadget: {kind}')

    result = []
    for task in rows.select_related('work_item__space')[:TASK_LIMIT]:
        item = task.work_item
        date_source = item if date_field == 'start_at' else task
        value = getattr(date_source, date_field)
        day = timezone.localdate(value) if value else None
        row = {'key': item.key, 'title': task.title, 'space': item.space.name, 'url': task_url(request, task)}
        if detail_prefix and day:
            row['detail'] = f'{detail_prefix}: {day:%d.%m.%Y}'
        elif day:
            row['due'] = day
        if kind == 'high_priority':
            row['detail'] = task.get_priority_display()
        result.append(row)
    return result


def metric_row(key, label, count):
    return {'key': str(key), 'label': label, 'count': count}


def ranked_metrics(tasks, key_field, label_field, aggregate):
    rows = tasks.order_by().values(key_field, label_field).annotate(count=aggregate).order_by('-count', label_field, key_field)
    return [metric_row(key, label, count) for key, label, count in rows.values_list(key_field, label_field, 'count')[:METRIC_LIMIT]]


def assignee_metrics(tasks):
    grouped = tasks.exclude(assignee__isnull=True).order_by().values('assignee_id').annotate(count=Count('pk'))
    counts = dict(grouped.order_by('-count', 'assignee_id').values_list('assignee_id', 'count')[:METRIC_LIMIT])
    people = get_user_model().objects.in_bulk(counts)
    return [metric_row(pk, person.get_full_name() or person.email or person.username, counts[pk])
            for pk in counts if (person := people.get(pk))]


def type_metrics(tasks):
    fields = ('space__configuration_id', 'space__template', 'work_item__work_type')
    rows = list(tasks.order_by().values(*fields).annotate(count=Count('pk')).values_list(*fields, 'count'))
    configurations = SpaceConfiguration.objects.in_bulk({pk for pk, _, _, _ in rows})
    return _type_metric_rows(rows, configurations)


def _type_metric_rows(rows, configurations):
    # Group and rank by the saved label. A shared configuration can serve several templates.
    labels = {}
    display = {}
    counts = Counter()
    for pk, template, work_type, count in rows:
        if (pk, template) not in labels:
            settings = configurations[pk].settings
            options = display_options(settings, 'types', template)
            labels[pk, template] = {
                row['key']: (row['label'], option['label'])
                for row, option in zip(settings['types'], options, strict=True)
            }
        label, translated = labels[pk, template].get(work_type, (work_type, work_type))
        counts[label] += count
        # A custom label matching a default in another space takes precedence.
        if label not in display or translated == label:
            display[label] = translated
    ranked = sorted(counts, key=lambda label: (-counts[label], label.casefold(), label))
    return [metric_row(label, display[label], counts[label]) for label in ranked[:METRIC_LIMIT]]


def bucket_metrics(tasks, buckets):
    counts = tasks.aggregate(**{key: Count('pk', filter=condition) for key, _, condition in buckets})
    if not any(counts.values()):
        return []
    return [metric_row(key, label, counts[key]) for key, label, _ in buckets]


def work_time_metrics(tasks):
    now = timezone.now()
    start = midnight(timezone.localdate(now) - timedelta(days=6))
    logs = SpaceTaskWorkLog.objects.filter(task__in=tasks, started_at__lt=now, ended_at__gt=start)
    elapsed = Least(F('ended_at'), Value(now)) - Greatest(F('started_at'), Value(start))
    rows = ranked_metrics(logs, 'task__space_id', 'task__space__name', Sum(elapsed))
    return [row | {'count': int(row['count'].total_seconds() // 60)} for row in rows]


def weekly_flow(tasks):
    now = timezone.now()
    first_day = timezone.localdate(now) - timedelta(days=6)
    start = midnight(first_day)
    series = {}
    for offset in range(7):
        day = first_day + timedelta(days=offset)
        series[day] = {'key': day.isoformat(), 'label': f'{day:%d.%m}', 'created': 0, 'closed': 0}

    for field, key in (('created_at', 'created'), ('completion_date', 'closed')):
        scoped = tasks.filter(status='closed') if key == 'closed' else tasks
        rows = (scoped.filter(**{f'{field}__gte': start, f'{field}__lte': now}).order_by()
                .annotate(day=TruncDate(field)).values('day').annotate(count=Count('pk')).values_list('day', 'count'))
        for day, count in rows:
            series[day][key] = count
    return list(series.values()) if any(row['created'] or row['closed'] for row in series.values()) else []


def extra_gadget_data(request, kind, tasks):
    if kind in TASK_LIST_KINDS:
        return {'items': task_rows(request, kind, tasks)}
    if kind == 'weekly_flow':
        return {'series': weekly_flow(tasks)}

    opened = tasks.exclude(status='closed')
    match kind:
        case 'space_load':
            metrics = ranked_metrics(opened, 'space_id', 'space__name', Count('pk'))
        case 'team_load':
            metrics = assignee_metrics(opened)
        case 'tag_counts':
            tagged = opened.filter(tags__in=visible_tags(request), tags__space_id=F('space_id'))
            metrics = ranked_metrics(tagged, 'tags__pk', 'tags__name', Count('pk'))
        case 'task_types':
            metrics = type_metrics(opened)
        case 'deadline_mix':
            today = timezone.localdate()
            start, end = midnight(today), midnight(today + timedelta(days=1))
            metrics = bucket_metrics(opened, [
                ('overdue', t('Po terminie'), Q(due_at__lt=start)),
                ('today', t('Na dziś'), Q(due_at__gte=start, due_at__lt=end)),
                ('future', t('Po dzisiaj'), Q(due_at__gte=end)),
                ('missing', t('Bez terminu'), Q(due_at__isnull=True)),
            ])
        case 'assign_mix':
            metrics = bucket_metrics(opened, [
                ('assigned', t('Przypisane'), Q(assignee__isnull=False)),
                ('unassigned', t('Bez wykonawcy'), Q(assignee__isnull=True)),
            ])
        case 'story_points':
            estimated = opened.filter(work_item__points__isnull=False)
            metrics = ranked_metrics(estimated, 'space_id', 'space__name', Sum('work_item__points'))
        case 'work_time':
            metrics = work_time_metrics(tasks)
        case _:
            raise ValueError(f'Unsupported metrics gadget: {kind}')
    return {'metrics': metrics}
