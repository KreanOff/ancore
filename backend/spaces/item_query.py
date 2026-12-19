"""Filters and ordering shared by task pages and planning validation."""
from django.db.models import Case, F, IntegerField, Q, Value, When
from django.db.models.functions import Lower

from core.i18n import lazy_t
from .models import SpaceTask


ITEM_FILTER_FIELDS = ('work_type', 'assignee', 'status', 'priority', 'blocked')


def _assignee_value(value):
    if value in {'me', 'unassigned'}:
        return value
    if value.isdecimal() and len(value) < 19:
        return str(int(value))
    return ''


def item_filter_values(request, space):
    """Return unique GET selections in URL order using the existing field validation."""
    query = request.GET
    statuses = {row['key'] for row in space.statuses}
    priorities = dict(SpaceTask.PRIORITY_CHOICES)
    values = {
        'work_type': (value.strip()[:40] for value in query.getlist('work_type')),
        'assignee': (_assignee_value(value) for value in query.getlist('assignee')),
        'status': (value for value in query.getlist('status') if value in statuses),
        'priority': (value for value in query.getlist('priority') if value in priorities),
        'blocked': (value for value in query.getlist('blocked') if value in {'yes', 'no'}),
    }
    return {key: list(dict.fromkeys(value for value in selected if value)) for key, selected in values.items()}


def filter_item_values(items, selected, user_id):
    """Apply OR within a field and AND across fields to an already visible scope."""
    for key, lookup in (('work_type', 'work_type'), ('status', 'status'), ('priority', 'task__priority')):
        if selected[key]:
            items = items.filter(**{f'{lookup}__in': selected[key]})

    if selected['assignee']:
        assignee_ids = [
            user_id if value == 'me' else int(value)
            for value in selected['assignee'] if value != 'unassigned'
        ]
        assignee_scope = Q(task__assignee_id__in=assignee_ids)
        if 'unassigned' in selected['assignee']:
            assignee_scope |= Q(task__assignee__isnull=True)
        items = items.filter(assignee_scope)

    blocked = selected['blocked']
    if len(blocked) == 1:
        items = items.filter(task__blocked_at__isnull=blocked[0] == 'no')
    return items


def item_filter_parameters(request, *scalar_fields):
    """Keep repeated filters in links scoped to these fields and their view options."""
    query = request.GET
    return {
        **{key: [value for value in query.getlist(key) if value] for key in ITEM_FILTER_FIELDS},
        **{key: query[key] for key in scalar_fields if query.get(key)},
    }


SORT_FIELDS = [
    {'value': 'rank', 'label': lazy_t('Kolejność ręczna'), 'icon': 'list-ordered'},
    {'value': 'number', 'label': lazy_t('Klucz zadania'), 'icon': 'hash'},
    {'value': 'title', 'label': lazy_t('Tytuł'), 'icon': 'align-left'},
    {'value': 'priority', 'label': lazy_t('Priorytet'), 'icon': 'flag'},
    {'value': 'due', 'label': lazy_t('Termin'), 'icon': 'calendar-days'},
    {'value': 'created', 'label': lazy_t('Data utworzenia'), 'icon': 'clock'},
    {'value': 'start', 'label': lazy_t('Data rozpoczęcia'), 'icon': 'calendar-range'},
    {'value': 'points', 'label': lazy_t('Punkty'), 'icon': 'target'},
]


def item_sort(request, view='list'):
    default = 'start_asc' if view == 'timeline' else 'rank_asc'
    value = request.GET.get('sort', default)
    if value not in {f"{field['value']}_{direction}" for field in SORT_FIELDS for direction in ('asc', 'desc')}:
        value = default
    field, direction = value.rsplit('_', 1)
    return {'value': value, 'field': field, 'direction': direction, 'fields': SORT_FIELDS,
            'label': next(row['label'] for row in SORT_FIELDS if row['value'] == field),
            'manual': value == 'rank_asc', 'default': default}


def order_items(request, items, view='list'):
    sort = item_sort(request, view)
    expressions = {
        'rank': F('rank'), 'number': F('number'), 'title': Lower('task__title'),
        'priority': Case(*[When(task__priority=key, then=Value(index))
                           for index, key in enumerate(('none', 'low', 'medium', 'high', 'urgent'))],
                         default=Value(0), output_field=IntegerField()),
        'due': F('task__due_at'), 'created': F('task__created_at'),
        'start': F('start_at'), 'points': F('points'),
    }
    expression = expressions[sort['field']]
    order = expression.desc(nulls_last=True) if sort['direction'] == 'desc' else expression.asc(nulls_last=True)
    return items.order_by(order, *(['task__due_at'] if sort['field'] == 'start' else []), 'pk')
