"""Named task counts for a personal report in a visible space."""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db.models import Count, F, Q

from core.i18n import lazy_t, t
from tasks.tagging import tags_in_scope
from workplaces.services import workspace_owner
from .models import SpaceTask
from .services import visible_items
from .summary import materialized_summary_items


_FIELDS = {
    'status': 'status',
    'priority': 'task__priority',
    'work_type': 'work_type',
    'category': 'task__task_type',
    'group': 'task__task_group',
}
_CONDITIONS = (
    ('blocked', lazy_t('Otwarte z blokadą')),
    ('overdue', lazy_t('Otwarte po terminie')),
    ('due_soon', lazy_t('Otwarte z terminem w ciągu 7 dni')),
    ('no_due', lazy_t('Otwarte bez terminu')),
    ('subtask', lazy_t('Podzadania')),
    ('parentless', lazy_t('Zadania główne')),
)


def statistic_choices(request, space, *, assignee_options=None):
    """Use the unfiltered, authorized assignee list even when the report has filters."""
    if assignee_options is None:
        items = materialized_summary_items(visible_items(request).filter(space=space))
        assignee_options = get_user_model().objects.filter(
            pk__in=items.order_by().values('task__assignee_id'),
        ).order_by('first_name', 'last_name', 'pk')
    people = [('unassigned', t('Nieprzypisane')), (request.user.pk, t('Przypisane do mnie'))]
    people.extend((user.pk, user.get_full_name() or user.email or user.username)
                  for user in assignee_options if user.pk != request.user.pk)
    tags = tags_in_scope(workspace_owner(request), request.workplace, space)

    def dictionary(section):
        return [(row['key'], row['label']) for row in space.display_options(section)]

    fields = [
        ('status', 'Status', dictionary('statuses')),
        ('priority', t('Priorytet'), SpaceTask.PRIORITY_CHOICES),
        ('work_type', t('Typ zgłoszenia'), dictionary('types')),
        ('assignee', t('Wykonawca'), people),
        ('condition', t('Warunek'), _CONDITIONS),
        ('tag', 'Tag', list(tags.values_list('pk', 'name'))),
        ('category', t('Kategoria'), dictionary('categories')),
        ('group', t('Grupa'), dictionary('groups')),
    ]
    return [
        {'value': field, 'label': label, 'options': [{'value': str(key), 'label': name} for key, name in options]}
        for field, label, options in fields if options
    ]


def _criterion(field, value, now):
    if not isinstance(value, str) or not value:
        return Q(pk__in=[])
    if field in _FIELDS:
        return Q(**{_FIELDS[field]: value})
    if field == 'condition':
        opened = ~Q(task__status='closed')
        return {
            'blocked': opened & Q(task__blocked_at__isnull=False),
            'overdue': opened & Q(task__due_at__lt=now),
            'due_soon': opened & Q(task__due_at__range=(now, now + timedelta(days=7))),
            'no_due': opened & Q(task__due_at__isnull=True),
            'subtask': Q(task__parent__isnull=False),
            'parentless': Q(task__parent__isnull=True),
        }.get(value, Q(pk__in=[]))
    if field == 'assignee' and value == 'unassigned':
        return Q(task__assignee__isnull=True)
    if value.isdecimal() and len(value) < 19:
        if field == 'assignee':
            return Q(task__assignee_id=int(value))
        if field == 'tag':
            return Q(task__tags__pk=int(value), task__tags__space_id=F('space_id'),
                     task__tags__user_id=F('space__user_id'), task__tags__workplace_id=F('space__workplace_id'))
    return Q(pk__in=[])


def statistic_counts(items, statistics, now):
    """Keep the incoming scope and count each task once even with many tag joins."""
    if not statistics:
        return []
    counts = items.aggregate(**{
        f'stat_{index}': Count('pk', distinct=True, filter=_criterion(row['field'], row['value'], now))
        for index, row in enumerate(statistics)
    })
    return [counts[f'stat_{index}'] for index in range(len(statistics))]
