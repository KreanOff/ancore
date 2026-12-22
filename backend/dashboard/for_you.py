"""Personal shortcuts built from existing, access-filtered Workspace data."""

from datetime import datetime, timedelta
from urllib.parse import urlencode

from core.i18n import lazy_t, t
from core.list_window import directory_query_choices, window_page, window_url
from django.db.models import Case, Count, DateTimeField, Exists, F, Max, OuterRef, Q, Value, When
from django.db.models.functions import Greatest, Lower
from django.utils import timezone

from spaces.defaults import configuration_name_color
from spaces.services import decorate_directory_spaces
from spaces.access import visible_to
from spaces.models import SpaceTask, Space
from workplaces.services import can_manage_active_team, scoped_workplace_app_path, workplace_management_url, workspace_owner

from .recent import recent_views

TABS = (
    ('recommended', lazy_t('Polecane'), 'sparkles'),
    ('assigned', lazy_t('Przypisane do mnie'), 'user-round-check'),
    ('starred', lazy_t('Ulubione'), 'star'),
    ('worked', lazy_t('Ostatnia praca'), 'clock'),
    ('viewed', lazy_t('Ostatnio oglądane'), 'eye'),
)
SORTS = {'latest': lazy_t('Najnowsze'), 'oldest': lazy_t('Najstarsze')}
EMPTY_STATES = {
    'recommended': (lazy_t('Jesteś na bieżąco'), lazy_t('Nie masz otwartych zadań z terminem na najbliższe 7 dni ani z wysokim lub pilnym priorytetem.')),
    'assigned': (lazy_t('Brak przypisanych zadań'), lazy_t('Tutaj pojawią się otwarte zadania i podzadania, których jesteś wykonawcą.')),
    'starred': (lazy_t('Twoje ulubione w jednym miejscu'), lazy_t('Oznacz gwiazdką przestrzeń lub zadanie, aby łatwo do nich wrócić.')),
    'worked': (lazy_t('Brak ostatniej aktywności'), lazy_t('Tutaj pojawią się zadania z Twoimi komentarzami i zmianami oraz zadania Twojego autorstwa.')),
    'viewed': (lazy_t('Wróć do oglądanych elementów'), lazy_t('Tutaj pojawią się przestrzenie i zadania otwarte przez Ciebie w ostatnich 7 dniach w bieżącej sesji przeglądarki.')),
}
EMPTY_ILLUSTRATIONS = {
    'recommended': 'img/empty-states/for-you-tasks-empty.webp',
    'assigned': 'img/empty-states/for-you-assigned-empty.webp',
    'starred': 'img/empty-states/for-you-starred-empty.webp',
    'worked': 'img/empty-states/for-you-worked-empty.webp',
    'viewed': 'img/empty-states/for-you-viewed-empty.webp',
}


def _row(obj, workplace, now):
    is_task = isinstance(obj, SpaceTask)
    item = obj.work_item if is_task else None
    space = item.space if is_task else obj if isinstance(obj, Space) else None
    task_row = None
    key = space.key if space else ''
    status_label = ''
    if is_task:
        key = item.key
        url = scoped_workplace_app_path(workplace, 'space', f'{space.slug}/tasks/{key}/?view=list')
        status_order, status = next(
            ((n, stage) for n, stage in enumerate(space.display_statuses) if stage['key'] == item.status),
            (0, {'category': obj.status, 'label': obj.get_status_display()}),
        )
        status_label = status['label']
        type_label = item.get_work_type_display()
        task_row = {
            'pk': item.pk, 'task': obj, 'url': url, 'key': key, 'space': space, 'points': item.points,
            'status_label': status_label, 'status_order': status_order,
            'status_color': configuration_name_color('statuses', status),
            'type_label': type_label, 'get_work_type_display': type_label,
            'type_icon': item.type_icon, 'type_color': item.type_color,
        }
    else:
        url = scoped_workplace_app_path(workplace, 'space', f'{space.slug}/') if space else scoped_workplace_app_path(workplace, 'tasks', f'groups/{obj.pk}/')
    due = obj.due_at if is_task else None
    return {'object': obj, 'title': obj.title if is_task or not space else obj.name,
            'url': url, 'location': space.name if space else t('Grupa'), 'icon': 'list-checks' if is_task else 'folders',
            'is_task': is_task, 'key': key, 'status_label': status_label, 'space': None if is_task else space,
            'task_row': task_row, 'due_at': due, 'overdue': bool(due and due < now and obj.status != 'closed'),
            'identity': (obj._meta.label_lower, obj.pk)}


def _decorate_task_rows(rows):
    task_ids = [row['object'].pk for row in rows if row['is_task']]
    if not task_ids:
        return
    counts = {row['pk']: row for row in SpaceTask.objects.filter(pk__in=task_ids).annotate(
        tags_total=Count('tags', distinct=True), attachments_total=Count('attachments', distinct=True),
    ).values('pk', 'tags_total', 'attachments_total')}
    for row in rows:
        if row['is_task']:
            totals = counts[row['object'].pk]
            row['task_row'].update(tags_count=totals['tags_total'], attachments_count=totals['attachments_total'])


def _group_rows(rows):
    """Group only the displayed rows, retaining date buckets and custom status names."""
    blocks = {}
    for row in rows:
        date_group = row.get('date_group', '')
        block = blocks.setdefault(date_group, {'date_group': date_group, 'task_groups': {}, 'spaces': [], 'other_rows': []})
        if not row['is_task']:
            if row['space']:
                block['spaces'].append(row['space'])
            else:
                block['other_rows'].append(row)
            continue
        task_row = row['task_row']
        key = (row['object'].status, task_row['status_label'], task_row['status_color'])
        group = block['task_groups'].setdefault(key, {
            'category': key[0], 'label': key[1], 'color': key[2], 'order': task_row['status_order'], 'items': [],
        })
        group['items'].append(row)
    for block in blocks.values():
        block['task_groups'] = sorted(block['task_groups'].values(), key=lambda group: group['order'])
    return list(blocks.values())


def _project_shortcuts(scopes, viewer, workplace, now, recent):
    viewed = {pk: datetime.fromisoformat(at) for (label, pk), at in recent.items()
              if label == Space._meta.label_lower}
    viewed_at = Case(*[When(pk=pk, then=Value(at)) for pk, at in viewed.items()],
                     default=Value(None), output_field=DateTimeField())
    projects = scopes[Space].annotate(
        personal_activity_at=Max('tasks__activities__created_at', filter=Q(
            tasks__in=scopes[SpaceTask], tasks__activities__actor=viewer,
        )),
        is_starred=Exists(Space.favorited_by.through.objects.filter(
            space_id=OuterRef('pk'), user_id=viewer.pk,
        )),
        last_used_at=Greatest('personal_activity_at', viewed_at),
    ).filter(Q(is_starred=True) | Q(last_used_at__isnull=False)).order_by(
        '-is_starred', F('last_used_at').desc(nulls_last=True), '-created_at', '-pk',
    )
    return [_row(project, workplace, now) for project in projects[:4]]


def _filter_scope(query, model, search, space, projects):
    if search:
        field = 'name' if model is Space else 'title'
        condition = Q(**{f'{field}__icontains': search})
        if model is SpaceTask:
            condition |= Q(work_item__key__icontains=search) | Q(work_item__legacy_key__icontains=search)
        query = query.filter(condition)
    if space:
        selected = projects.filter(pk=space) if space.isascii() and space.isdecimal() and len(space) < 19 else projects.none()
        if model is SpaceTask:
            query = query.filter(space__in=selected)
        elif model is Space:
            query = query.filter(pk__in=selected)
        else:
            query = query.none()
    return query


def for_you_context(request):
    owner = workspace_owner(request)
    viewer, workplace = request.user, request.workplace
    now = timezone.now()
    tab = request.GET.get('tab', 'recommended')
    if tab not in {key for key, _, _ in TABS}:
        tab = 'recommended'
    base_url = scoped_workplace_app_path(workplace, 'for-you')
    search = request.GET.get('q', '').strip()[:120]
    space_filter = request.GET.get('space', '').strip()[:40]
    sort = request.GET.get('sort', '')
    if sort not in SORTS:
        sort = 'latest'
    latest_first = sort == 'latest'
    direction = '-' if latest_first else ''
    toolbar_params = {'tab': tab, 'space': space_filter, 'sort': '' if latest_first else sort}
    recent = {tuple(entry['identity'][2:]): entry['at'] for entry in recent_views(request)}

    def page_url(**values):
        params = {**toolbar_params, 'q': search, **values}
        return f'{base_url}?{urlencode({k: v for k, v in params.items() if v})}'

    scopes = {}
    for model in (SpaceTask, Space):
        query = visible_to(model.objects.all(), viewer)
        query = query.filter(space__user=owner, space__workplace=workplace) if model is SpaceTask else query.filter(user=owner, workplace=workplace)
        if model is SpaceTask:
            query = query.select_related('assignee', 'work_item__space__configuration')
        scopes[model] = query
    from workplaces.policy import module_enabled
    if not module_enabled(workplace, 'spaces'):
        scopes = {model: query.none() for model, query in scopes.items()}

    all_assigned = scopes[SpaceTask].filter(assignee=viewer).exclude(status='closed')
    projects = _project_shortcuts(scopes, viewer, workplace, now, recent)
    space_choices = [('', t('Wszystkie przestrzenie')), *(
        (str(pk), name) for pk, name in scopes[Space].order_by(Lower('name'), 'pk').values_list('pk', 'name')
    )]
    scopes = {model: _filter_scope(query, model, search, space_filter, scopes[Space])
              for model, query in scopes.items()}
    assigned = scopes[SpaceTask].filter(assignee=viewer).exclude(status='closed')
    if tab in {'assigned', 'recommended', 'worked'}:
        query = assigned
        if tab == 'worked':
            query = scopes[SpaceTask].annotate(personal_activity_at=Max(
                'activities__created_at', filter=Q(activities__actor=viewer),
            )).filter(personal_activity_at__isnull=False)
        elif tab == 'recommended':
            query = query.filter(Q(due_at__lte=now + timedelta(days=7)) | Q(priority__in=['urgent', 'high']))
        field = 'personal_activity_at' if tab == 'worked' else 'created_at'
        page = window_page(query.order_by(direction + field, direction + 'pk'), request)
        rows = [_row(obj, workplace, now) for obj in page]
        if tab == 'worked':
            for row in rows:
                row['recent_at'] = row['object'].personal_activity_at
    else:
        # Page the identities of both kinds together. Only hydrate objects from the current page.
        keys = []
        for model, query in scopes.items():
            label = model._meta.label_lower
            if tab == 'viewed':
                cutoff = now - timedelta(days=7)
                dates = {pk: datetime.fromisoformat(at) for (kind, pk), at in recent.items()
                         if label == kind and cutoff <= datetime.fromisoformat(at) <= now}
                query = query.filter(pk__in=dates)
                timestamp = Case(*(When(pk=pk, then=Value(at)) for pk, at in dates.items()),
                                 output_field=DateTimeField())
            else:
                query = query.filter(favorited_by=viewer)
                timestamp = F('created_at')
            keys.append(query.order_by().values(_stamp=timestamp, _kind=Value(label), _key=F('pk')))
        merged = keys[0].union(*keys[1:], all=True).order_by(
            direction + '_stamp', direction + '_kind', direction + '_key',
        )
        page = window_page(merged, request)
        objects = {}
        for model, query in scopes.items():
            label = model._meta.label_lower
            ids = [row['_key'] for row in page if row['_kind'] == label]
            objects.update({(label, obj.pk): obj for obj in query.filter(pk__in=ids)})
        rows = []
        for key in page:
            obj = objects.get((key['_kind'], key['_key']))
            if obj:
                row = _row(obj, workplace, now)
                if tab == 'viewed':
                    row['recent_at'] = key['_stamp']
                rows.append(row)

    assigned_count = page.paginator.count if tab == 'assigned' and not (search or space_filter) else all_assigned.count()
    _decorate_task_rows(rows)
    decorate_directory_spaces(request, [row['space'] for row in rows if row['space']])
    for row in rows:
        if row.get('recent_at'):
            age = (timezone.localdate(now) - timezone.localdate(row['recent_at'])).days
            row['date_group'] = t('Dzisiaj') if age <= 0 else t('Wczoraj') if age == 1 else t('Ostatnie 7 dni') if tab == 'viewed' or age < 7 else t('Wcześniej')
    return {
        'for_you_banner_settings_url': workplace_management_url(workplace) + '&tab=main' if can_manage_active_team(request) else '',
        'for_you_tab': tab,
        'for_you_tabs': [{'key': key, 'label': label, 'icon': icon, 'url': page_url(tab=key)} for key, label, icon in TABS],
        'for_you_rows': rows, 'for_you_groups': _group_rows(rows), 'for_you_page': page,
        'for_you_list_type': t('Pozycje') if tab in {'starred', 'viewed'} else t('Zadania'),
        'for_you_list_count': page.paginator.count,
        'for_you_previous': window_url(request, page, number=page.number - 1) if page.has_previous() else '',
        'for_you_next': window_url(request, page) if page else '',
        'for_you_empty': EMPTY_STATES[tab], 'for_you_assigned_count': assigned_count,
        'for_you_empty_illustration': EMPTY_ILLUSTRATIONS[tab],
        'for_you_projects': projects,
        'for_you_filtered': bool(search or space_filter),
        'for_you_clear_url': page_url(q='', space=''),
        'for_you_url': base_url, 'for_you_query': search,
        'for_you_toolbar_params': {name: value for name, value in toolbar_params.items() if value},
        'for_you_toolbar': {
            'filter': {
                'label': t('Filtruj według przestrzeni'), 'field': t('Przestrzeń'), 'active': bool(space_filter),
                'choices': directory_query_choices(space_choices, space_filter, lambda value: page_url(space=value)),
            },
            'sort': {
                'label': t('Sortowanie: {label}', label=SORTS[sort]), 'current': SORTS[sort],
                'choices': directory_query_choices(
                    SORTS.items(), sort, lambda value: page_url(sort='' if value == 'latest' else value),
                ),
            },
        },
        'for_you_projects_url': scoped_workplace_app_path(workplace, 'spaces'),
    }
