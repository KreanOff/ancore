from urllib.parse import urlencode
from datetime import date, timedelta
import hashlib
import json
import logging
import mimetypes

from django.contrib import messages
from django.contrib.auth import get_user_model
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied, ValidationError
from core.i18n import lazy_t, t
from core.banners import banner_response, banner_transaction
from core.list_window import window_page, window_payload
from django.db import IntegrityError, transaction
from django.db.models import Count, Max, Q, Sum
from django.db.models.deletion import RestrictedError
from django.forms import formset_factory
from django.http import FileResponse, Http404, HttpResponseBadRequest, JsonResponse
from django.shortcuts import get_object_or_404, redirect
from core.frontend import form_payload, render
from django.template.loader import render_to_string
from django.urls import reverse
from django.utils import timezone
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.decorators.http import require_GET, require_POST, require_http_methods

from dashboard.recent import remember_view
from documents.models import DocumentLibrary
from .access import editable_to, require_editable, visible_to
from .models import SpaceTask, SpaceMembership
from workplaces.models import Workplace
from workplaces.policy import module_enabled, read_only
from workplaces.services import workplace_people, workspace_owner
from .avatars import save_space_avatar
from .backlog import bulk_plan_items, move_backlog_item
from .backlog_window import backlog_pages, backlog_pagination, backlog_window
from .board import move_board_item
from .defaults import TEMPLATES, classification_options, configuration_name_color, issue_type_icon, status_appearance, status_flow_stage, status_icon, template_settings
from .dashboard import dashboard_payload
from .forms import CategoryForm, ConfigurationFormSet, CustomFieldForm, GroupForm, ItemForm, MemberForm, SpaceAvatarForm, SpaceDeleteForm, SpaceForm, SprintCloseForm, SprintForm, StatusForm, SubtaskForm, TypeForm
from .models import Space, SpaceConfiguration, Sprint, WorkItem
from .services import app_url, can_manage_spaces, decorate_directory_spaces, manage_configuration, manage_space, record, set_status, space_settings_filters, space_settings_url, space_url, task_subtasks_url, task_url, transition_allowed, update_sprint, visible_items, visible_spaces
from .summary import SUMMARY_SCOPES, materialized_summary_items, space_summary, summary_scope
from .item_query import filter_item_values, item_filter_values, item_sort, order_items
from .list_window import board_more_url, board_window, list_url
from .report_catalog import report_catalog, report_output
from .report_history import report_history
from .reports import space_reports


def space_object(request, pk):
    lookup = {'pk': pk} if isinstance(pk, int) else {'slug': pk}
    return get_object_or_404(visible_spaces(request), **lookup)


def task_item(request, space_pk, key):
    space = space_object(request, space_pk)
    return get_object_or_404(visible_items(request), Q(key=key) | Q(legacy_key=key), space=space)


def base_context(request):
    return {'spaces_url': app_url(request)}


CONFIGURATION_SECTIONS = ('types', 'categories', 'groups', 'statuses')
DIRECTORY_SORTS = {
    'name_asc': (lazy_t('Nazwa A–Z'), 'name'),
    'name_desc': (lazy_t('Nazwa Z–A'), '-name'),
    'key_asc': (lazy_t('Klucz A–Z'), 'key'),
    'key_desc': (lazy_t('Klucz Z–A'), '-key'),
}


def settings_context(request, space, tab='main'):
    from workplaces.sharing import sharing_url
    from .space_team import can_manage_space_sharing, sharing_settings_query

    base = space_settings_url(request, space)
    sections = [('main', t('Ustawienia'), 'settings'), ('members', t('Udostępnienia'), 'users')]
    query = sharing_settings_query(request)
    sharing = {'members': sharing_url(request.workplace, 'spaces', space.pk, settings_query=query)}
    if can_manage_space_sharing(request, space):
        sections.append(('links', t('Linki do dołączenia'), 'link'))
        sharing['links'] = sharing_url(request.workplace, 'spaces', space.pk, 'links', settings_query=query)
    if not read_only(request) and manage_configuration(request, space):
        sections.extend([('types', t('Typy zgłoszeń'), 'layers'), ('categories', t('Kategorie'), 'list'),
                         ('groups', t('Grupy'), 'folder'), ('statuses', t('Proces pracy'), 'workflow')])
    return {'space': space, 'space_url': space_url(request, space), 'space_settings_url': base,
            'sidebar_mode': 'space-settings', 'settings_category': 'spaces',
            'settings_parent_url': space_settings_url(request),
            'space_settings_sidebar': {
        'name': space.name, 'tab': {'avatar': 'main', 'configuration': 'types',
                                  'fields': 'types'}.get(tab, tab),
        'links': [{'key': key, 'label': label, 'icon': icon, 'url': sharing.get(key, base + '#' + key),
                   'fallback_url': sharing.get(key, f'{space_settings_url(request, space, key)}#{key}'),
                   'external': key in sharing}
                  for key, label, icon in sections],
    }}


def decorate_items(request, items):
    result = list(items)
    editable_ids = set(editable_to(SpaceTask.objects.filter(pk__in=[i.task_id for i in result]), request.user).values_list('pk', flat=True))
    counts = {row['pk']: row for row in SpaceTask.objects.filter(pk__in=[i.task_id for i in result]).annotate(
        tags_total=Count('tags', distinct=True), attachments_total=Count('attachments', distinct=True),
    ).values('pk', 'tags_total', 'attachments_total')}
    for item in result:
        item.url = task_url(request, item.task)
        item.edit_url = space_url(request, item.space, f'tasks/{item.key}/edit/')
        item.action_url = space_url(request, item.space, f'tasks/{item.key}/action/')
        item.block_url = space_url(request, item.space, f'tasks/{item.key}/?block=1')
        item.update_dates_url = space_url(request, item.space, f'tasks/{item.key}/dates/')
        if request.GET:
            item.action_url += '?' + request.GET.urlencode()
            item.edit_url += '?' + request.GET.urlencode()
        item.editable = item.task_id in editable_ids and item.space_id is not None
        statuses = item.space.display_statuses if item.space_id else template_settings()['statuses']
        status = next((s for s in statuses if s['key'] == item.status), {'category': item.task.status, 'label': item.task.get_status_display()})
        item.status_label = status['label']
        item.status_color = configuration_name_color('statuses', status)
        item.status_icon = status_icon(status)
        item.type_label = item.get_work_type_display()
        item.transitions = [
            {**status_appearance(stage), 'icon': status_icon(stage)}
            for stage in statuses
            if stage['key'] != item.status and item.space_id and transition_allowed(item, stage['key'])
        ]
        item.status_order = next((n for n, s in enumerate(statuses) if s['key'] == item.status), 0)
        item.tags_count = counts[item.task_id]['tags_total']
        item.attachments_count = counts[item.task_id]['attachments_total']
    return result


def issue_type_options(request, space=None):
    configurations = [{'types': space.display_options('types')}] if space else [
        template_settings(),
        *visible_spaces(request).values_list('configuration__settings', flat=True),
    ]
    options = {}
    for config in configurations:
        for row in config['types']:
            options.setdefault(row['key'], {**row, 'icon': issue_type_icon(row['key'], row.get('icon')), 'color': configuration_name_color('types', row)})
    return list(options.values())


def index_context(request):
    query = request.GET.get('q', '').strip()[:120]
    tab = request.GET.get('tab', 'all')
    spaces = visible_spaces(request)
    if query:
        spaces = spaces.filter(Q(name__icontains=query) | Q(key__icontains=query))
    if tab == 'favorites':
        spaces = spaces.filter(favorited_by=request.user)
    elif tab == 'private':
        spaces = spaces.filter(visibility='private')
    kind = request.GET.get('kind', '')
    if kind not in {'software', 'business', 'service'}:
        kind = ''
    if kind:
        spaces = spaces.filter(kind=kind)
    sort = request.GET.get('sort', 'name_asc')
    if sort not in DIRECTORY_SORTS:
        sort = 'name_asc'
    page = window_page(spaces.order_by(DIRECTORY_SORTS[sort][1], 'pk'), request)
    page.object_list = decorate_directory_spaces(request, page.object_list)
    action_query = urlencode({**directory_filters(request), 'return_to': 'directory'})
    writable = not read_only(request)
    for space in page.object_list:
        space.directory_edit_url = space.directory_delete_url = ''
        if space.can_manage and writable:
            space.directory_edit_url = space_url(request, space, 'edit/') + '?' + action_query
            space.directory_delete_url = space_url(request, space, 'delete/') + '?' + action_query
    return {**base_context(request), 'page': page, 'query': query, 'tab': tab, 'kind': kind,
            'sort': sort, 'sort_label': DIRECTORY_SORTS[sort][0],
            'sort_options': [{'value': key, 'label': label} for key, (label, _) in DIRECTORY_SORTS.items()],
            'create_url': app_url(request, 'create/'), 'templates': TEMPLATES}


def directory_filters(request):
    return {key: request.GET[key] for key in ('q', 'kind', 'tab', 'sort', 'page', 'limit') if request.GET.get(key)}


def directory_url(request):
    filters = directory_filters(request)
    return app_url(request) + ('?' + urlencode(filters) if filters else '')


@login_required
@require_GET
def index(request):
    return render(request, 'spaces/index.html', index_context(request))


@login_required
@require_GET
def manage(request):
    target = directory_url(request)
    if getattr(request, '_react_api', False):
        return JsonResponse({'redirect': target})
    return redirect(target)


@login_required
@require_GET
def search(request):
    query = request.GET.get('q', '').strip()[:120]
    queryset = visible_spaces(request).filter(
        Q(name__icontains=query) | Q(key__icontains=query),
    ).order_by('name', 'pk') if query else []
    page = window_page(queryset, request)
    pagination = window_payload(request, page)
    results = list(page)
    has_more = page.has_next()
    for space in results:
        space.url = space_url(request, space)
    if getattr(request, '_react_api', False):
        from spaces.avatars import space_avatar
        return JsonResponse({'results': [{'id': str(item.pk), 'name': item.name, 'url': item.url,
                                         'avatar': space_avatar(item), 'detail': f'{item.get_kind_display()} · {item.get_management_display()}'} for item in results],
                             'count': len(results), 'pagination': pagination, 'has_more': has_more})
    response = JsonResponse({
        'html': render_to_string('spaces/search_results.html', {'results': results, 'pagination': pagination, 'has_more': has_more}),
        'count': len(results),
    })
    response['Cache-Control'] = 'private, no-store'
    return response


def filtered_space_items(request, space, items, now):
    """Shared filter scope for displayed rows and backlog reordering."""
    query = request.GET.get('q', '').strip()[:120]
    if query:
        items = items.filter(Q(task__title__icontains=query) | Q(key__icontains=query) | Q(legacy_key__icontains=query))
    selected = item_filter_values(request, space)
    items = filter_item_values(items, selected, request.user.pk)
    summary = request.GET.get('summary', '')
    summary_label = SUMMARY_SCOPES.get(summary, '')
    return summary_scope(items, summary, now), {
        'item_filter_values': selected,
        'summary_filter': summary if summary_label else '',
        'summary_filter_label': summary_label,
    }


def items_for_view(space, items, view, active_sprint=None):
    if view == 'board':
        if space.template == 'scrum':
            return items.filter(sprint=active_sprint) if active_sprint else items.none()
        return items.filter(in_backlog=False)
    if view == 'backlog':
        items = items.exclude(task__status='closed').filter(Q(sprint__isnull=True) | ~Q(sprint__state='closed'))
        if space.template == 'kanban':
            items = items.filter(in_backlog=True)
    return items


def backlog_url(request, space, suffix=''):
    params = request.GET.copy()
    params.pop('planning_sprint', None)
    params.pop('page', None)
    params['view'] = 'backlog'
    return space_url(request, space, suffix + '?') + params.urlencode()


def board_url(request, space, suffix=''):
    params = request.GET.copy()
    for key in ('initial_status', 'planning_sprint', 'page'):
        params.pop(key, None)
    params['view'] = 'board'
    return space_url(request, space, suffix + '?') + params.urlencode()


def planning_totals(items):
    totals = items.aggregate(total=Count('pk'), point_total=Sum('points', default=0),
                           finished=Count('pk', filter=Q(task__status='closed')),
                           finished_points=Sum('points', filter=Q(task__status='closed'), default=0),
                           unestimated=Count('pk', filter=Q(points__isnull=True) & ~Q(task__status='closed')))
    totals['points'] = totals.pop('point_total')
    return totals


def item_statistics(items, now):
    """Count the filtered scope once, before board and backlog restrictions."""
    rows = items.order_by().values('status').annotate(
        total=Count('pk'),
        closed=Count('pk', filter=Q(task__status='closed')),
        overdue=Count('pk', filter=Q(task__due_at__lt=now) & ~Q(task__status='closed')),
        point_total=Sum('points', default=0),
    )
    counts = {row['status']: row['total'] for row in rows}
    return counts, {
        'all': sum(counts.values()),
        'closed': sum(row['closed'] for row in rows),
        'overdue': sum(row['overdue'] for row in rows),
        'points': sum(row['point_total'] for row in rows),
    }


def space_header_context(request, space, view):
    base = space_url(request, space)
    space.favorite = space.favorited_by.filter(pk=request.user.pk).exists()
    space.favorite_url = base + 'favorite/'
    space.settings_url = space_settings_url(request, space)
    navigation = [
        ('overview', t('Podsumowanie'), 'layout-dashboard'),
        ('list', t('Lista zadań'), 'list-checks'),
        ('board', t('Aktywny sprint') if space.template == 'scrum' else t('Tablica'), 'kanban'),
    ]
    if space.template in {'kanban', 'scrum'}:
        navigation.insert(1, ('backlog', 'Backlog', 'layers'))
    if space.kind == 'service':
        navigation[1] = ('list', t('Kolejka zgłoszeń'), 'list-checks')
    navigation += [
        ('timeline', t('Oś czasu'), 'calendar-range'),
        ('reports', t('Raporty'), 'chart-no-axes-combined'),
        ('tags', t('Tagi'), 'tag'),
    ]
    if module_enabled(request.workplace, 'documents'):
        navigation.append(('documents', t('Dokumenty'), 'files'))
    return {
        'space': space, 'space_url': base, 'view': view,
        'navigation': [{'key': key, 'label': label, 'icon': icon,
                        'url': base + (f'?view={key}' if key != 'overview' else '')}
                       for key, label, icon in navigation],
        'can_manage': manage_space(request, space),
    }


def detail_context(request, space, view):
    allowed_views = {'overview', 'board', 'list', 'timeline', 'reports', 'tags'}
    if space.template in {'kanban', 'scrum'}:
        allowed_views.add('backlog')
    if view not in allowed_views:
        view = 'overview'
    header = space_header_context(request, space, view)
    base = header['space_url']
    query = request.GET.get('q', '').strip()[:120]
    items = visible_items(request, space=space)
    # Keep the live ACL scope separate from the outer person lookup, as for
    # summaries: stale PostgreSQL estimates must not multiply permission joins.
    assignee_options = get_user_model().objects.filter(pk__in=materialized_summary_items(items).order_by().values('task__assignee_id')).order_by('first_name', 'last_name', 'pk')
    type_options = issue_type_options(request, space)
    now = timezone.now()
    items, summary_filters = filtered_space_items(request, space, items, now)
    selected = summary_filters['item_filter_values']
    type_keys = {row['key'] for row in type_options}
    assignee_keys = {'me', 'unassigned'}
    if view != 'tags' and not assignee_keys.issuperset(selected['assignee']):
        assignee_keys.update(str(person.pk) for person in assignee_options)
    item_query_params = request.GET.copy()
    for key in list(item_query_params):
        if key in {'page', 'timeline_limit'} or key.startswith(('list_limit_', 'backlog_limit_', 'board_limit_', 'backlog_page_')):
            item_query_params.pop(key)
    filter_context = {
        **summary_filters, 'query': query, 'assignee_options': assignee_options,
        'item_query_params': item_query_params,
        'priority_options': SpaceTask.PRIORITY_CHOICES,
        'type_options': type_options,
        'item_filter_unavailable_values': {
            'work_type': [value for value in selected['work_type'] if value not in type_keys],
            'assignee': [value for value in selected['assignee'] if value not in assignee_keys],
        },
        'item_filter_count': sum(bool(values) for values in selected.values()) + bool(summary_filters['summary_filter']),
    }
    if view == 'reports':
        reports = space_reports(request, space, items, now)
        reports['catalog'] = report_catalog(request, space, reports['period']['days'], assignee_options)
    if view in {'overview', 'tags', 'reports'}:
        return {
            **base_context(request), **header,
            'can_edit': editable_to(Space.objects.filter(pk=space.pk), request.user).exists(),
            'create_item_url': base + 'items/create/',
            **({**filter_context, 'reports': reports} if view == 'reports' else {}),
            **({**filter_context, 'summary': {**space_summary(request, space, items, now), 'dashboard': dashboard_payload(request, space)}} if view == 'overview' else {}),
        }
    active_sprint = space.sprints.filter(state='active').first()
    all_items = items
    items = items_for_view(space, items, view, active_sprint)
    items = order_items(request, items, view).defer('task__description', 'custom_values')
    counts, stats = item_statistics(all_items, now)
    column_counts = counts
    if view in {'board', 'backlog'}:
        column_counts = dict(items.order_by().values_list('status').annotate(n=Count('pk')))
    page = None
    if view == 'board':
        rows = decorate_items(request, board_window(request, items, column_counts))
    elif view == 'backlog':
        pages = backlog_pages(request, items)
        rows = decorate_items(request, backlog_window(request, items, pages))
    else:
        page = window_page(items, request, total=stats['all'])
        rows = decorate_items(request, page.object_list)
    timeline = None
    if view == 'timeline':
        dates = []
        for item in rows:
            due = timezone.localtime(item.task.due_at).date() if item.task.due_at else None
            item.timeline_start = timezone.localtime(item.start_at).date() if item.start_at else due
            item.timeline_end = max(item.timeline_start, due or item.timeline_start) if item.timeline_start else None
            if item.timeline_start:
                dates.extend([item.timeline_start, item.timeline_end])
        start, end = (min(dates), max(dates)) if dates else (timezone.localdate(), timezone.localdate() + timedelta(days=27))
        duration = min(max((end - start).days + 1, 7), (date.max - start).days + 1)
        timeline = {'start': start, 'end': start + timedelta(days=duration - 1), 'today': timezone.localdate(),
                    'count': page.paginator.count}
        for item in rows:
            if not item.timeline_start:
                continue
            item.timeline_left = str(round((item.timeline_start - start).days / duration * 100, 2))
            item.timeline_width = str(round(max((item.timeline_end - item.timeline_start).days + 1, 1) / duration * 100, 2))
    from .workflow import board_wip
    wip = board_wip(space, request.user) if view == 'board' else {}
    columns = [{**s, **wip.get(s['key'], {}), 'items': [i for i in rows if i.status == s['key']], 'count': column_counts.get(s['key'], 0)} for s in space.display_statuses]
    can_edit = editable_to(Space.objects.filter(pk=space.pk), request.user).exists()
    if view == 'board':
        for column in columns:
            column['create_item_url'] = ''
            if can_edit and (space.template != 'scrum' or active_sprint):
                initial = {'initial_status': column['key']}
                if space.template == 'scrum':
                    initial['planning_sprint'] = active_sprint.pk
                column['create_item_url'] = board_url(request, space, 'items/create/') + '&' + urlencode(initial)
            column['loaded_count'] = len(column['items'])
            column['more_url'] = board_more_url(request, space, column['key'], column['loaded_count'], column['count'])
    sprints = list(space.sprints.exclude(state='closed') if view == 'backlog' else space.sprints.all())
    sprint_totals = {row['sprint_id']: row for row in all_items.order_by().values('sprint_id').annotate(
        total=Count('pk'), point_total=Sum('points', default=0),
        finished=Count('pk', filter=Q(task__status='closed')),
        finished_points=Sum('points', filter=Q(task__status='closed'), default=0),
        unestimated=Count('pk', filter=Q(points__isnull=True) & ~Q(task__status='closed')),
    )} if sprints else {}
    for totals in sprint_totals.values():
        totals['points'] = totals.pop('point_total')
    sprints.sort(key=lambda sprint: (sprint.state != 'active', sprint.start_on, sprint.pk))
    for sprint in sprints:
        sprint.action_url = backlog_url(request, space, f'sprints/{sprint.pk}/action/')
        sprint.edit_url = backlog_url(request, space, f'sprints/{sprint.pk}/edit/')
        sprint.start_url = backlog_url(request, space, f'sprints/{sprint.pk}/start/')
        sprint.complete_url = backlog_url(request, space, f'sprints/{sprint.pk}/complete/')
        sprint.create_item_url = backlog_url(request, space, 'items/create/') + f'&planning_sprint={sprint.pk}'
        sprint.visible_items = [i for i in rows if i.sprint_id == sprint.pk]
        sprint.planning = sprint_totals.get(sprint.pk, {'total': 0, 'points': 0, 'finished': 0, 'finished_points': 0, 'unestimated': 0})
        sprint.visible_count = sprint.planning['total']
        sprint.finished_count = sprint.planning['finished']
        sprint.open_count = sprint.visible_count - sprint.finished_count
        if view == 'backlog':
            sprint.pagination = backlog_pagination(request, space, pages, sprint.pk)
    backlog_context = {'backlog_totals': planning_totals(items.filter(sprint__isnull=True)),
                       'bulk_plan_url': backlog_url(request, space, 'backlog/plan/'),
                       'backlog_create_url': backlog_url(request, space, 'items/create/')} if view == 'backlog' else {}
    if view == 'backlog':
        backlog_context['backlog_pagination'] = backlog_pagination(request, space, pages, None)
    sort = item_sort(request, view)
    toolbar_context = {'item_sort': sort, 'can_reorder': sort['manual']}
    create_item_url = (backlog_url(request, space, 'items/create/') if view == 'backlog'
                       else list_url(request, space, 'items/create/') if view == 'list'
                       else board_url(request, space, 'items/create/') if view == 'board' and space.template != 'scrum'
                       else base + 'items/create/')
    return {**base_context(request), **header, **filter_context, **backlog_context, **toolbar_context,
            'timeline': timeline,
            'page': page, 'items': rows, 'columns': columns, 'stats': stats,
            'item_count': sum(column_counts.values()),
            'status_counts': [{**status, 'count': counts.get(status['key'], 0)} for status in space.display_statuses],
            'active_sprint': active_sprint, 'sprints': sprints, 'backlog_items': [item for item in rows if not item.sprint_id],
            'can_configure': manage_configuration(request, space),
            'can_edit': can_edit,
            'create_item_url': create_item_url,
            'sprint_create_url': backlog_url(request, space, 'sprints/create/'), 'edit_url': base + 'edit/',
            'configuration_url': base + 'configuration/', 'member_url': base + 'members/',
            'members': space.memberships.filter(user__in=workplace_people(request.workplace)).select_related('user')}


@login_required
@require_http_methods(['GET', 'HEAD', 'POST'])
def detail(request, pk):
    space = space_object(request, pk)
    if isinstance(pk, int) and request.method in {'GET', 'HEAD'}:
        query = request.META.get('QUERY_STRING', '')
        return redirect(space_url(request, space) + (f'?{query}' if query else ''))
    view = request.GET.get('view', 'overview')
    if view == 'settings' and request.method in {'GET', 'HEAD'}:
        return _settings_page(request, space, request.GET.get('section'))
    remember_view(request, space)
    if view == 'documents':
        if not module_enabled(request.workplace, 'documents') or request.method not in {'GET', 'HEAD'}:
            raise Http404
        from documents.views import space_directory
        return space_directory(request, space_header_context(request, space, view))
    if request.GET.get('view') == 'tags':
        from tasks.forms import TaskTagForm
        from tasks.tagging import tag_action
        from tasks.tag_directory import tag_window_for_request, TAG_SORT_OPTIONS, TAG_DEFAULT_SORT
        context = detail_context(request, space, 'tags')
        window = tag_window_for_request(request, space=space)
        context.update({
            'active_view': 'tags', 'tag_window': window, 'tags': window['tags'],
            'can_edit_tags': context['can_edit'], 'tag_query': window['query'],
            'tag_filter_options': window['filters'], 'tag_sort_options': TAG_SORT_OPTIONS,
            'tag_default_sort': TAG_DEFAULT_SORT,
            'tag_form': TaskTagForm(user=workspace_owner(request), workplace=request.workplace, space=space),
        })
        context.update({f'tag_{key}_filter': window[key] for key in ('priority', 'status', 'category', 'scope', 'owner')})
        context.update({f'tag_{key}': window[key] for key in ('sort', 'sort_param', 'sort_label', 'sort_direction')})
        if request.method == 'POST':
            result = tag_action(request, space=space)
            if not isinstance(result, dict):
                return result
            context.update(result)
        status = 400 if getattr(request, '_react_api', False) and context.get('tag_modal_open') else 200
        return render(request, 'spaces/tags.html', context, status=status)
    if request.method == 'POST':
        raise Http404
    if view == 'reports' and request.GET.get('report_export') in {'history', 'history_csv', 'history_xlsx'}:
        return report_history(request, space)
    if view == 'reports' and request.GET.get('report_export') in {'csv', 'xlsx', 'preview'}:
        now = timezone.now()
        items, _ = filtered_space_items(request, space, visible_items(request).filter(space=space), now)
        return report_output(request, space, items, now)
    return render(request, 'spaces/detail.html', detail_context(request, space, view))


@login_required
@require_http_methods(['GET', 'HEAD'])
def settings_page(request, slug):
    if not module_enabled(request.workplace, 'spaces'):
        raise Http404
    return _settings_page(request, space_object(request, slug), request.GET.get('tab'))


def _settings_page(request, space, tab):
    if tab in CONFIGURATION_SECTIONS:
        return _configuration(request, space, requested_section=tab)
    tab = 'members' if tab == 'members' else 'main'
    readonly = read_only(request)
    can_manage = manage_space(request, space) and not readonly
    base = space_url(request, space)
    edit_url = base + 'edit/?' + urlencode({'return_to': 'settings', **space_settings_filters(request)})
    context = {
        **base_context(request), **settings_context(request, space, tab),
        'view': 'settings', 'navigation': [], 'can_manage': can_manage,
        'can_configure': manage_configuration(request, space) and not readonly,
        'can_edit': editable_to(Space.objects.filter(pk=space.pk), request.user).exists() and not readonly,
        'edit_url': edit_url, 'configuration_url': base + 'configuration/', 'member_url': base + 'members/',
        'members': space.memberships.filter(user__in=workplace_people(request.workplace)).select_related('user'),
    }
    if not getattr(request, '_react_api', False):
        if tab == 'members':
            from .space_team import team_context
            context['settings_team'] = team_context(request, space)
            if readonly:
                context['settings_team']['can_manage_team'] = False
                for member in context['settings_team']['members']:
                    member.can_change = False
        elif can_manage:
            context['settings_form'] = {'form': SpaceForm(request=request, space=space),
                'action': edit_url, 'return_url': context['settings_parent_url']}
    return render(request, 'spaces/detail.html', context)


@login_required
@require_GET
def retired_all_items(request):
    """Keep bookmarks to the removed directory working through Filters."""
    criteria = {}
    for old_name, new_name, limit in (('q', 'q', 120), ('work_type', 'type', 40)):
        value = request.GET.get(old_name, '').strip()[:limit]
        if value:
            criteria[new_name] = value
    if request.GET.get('assignee') == 'me':
        criteria['assignee'] = 'me'
    if request.GET.get('page'):
        criteria['page'] = request.GET['page']
    target = app_url(request, 'search/', app='filters')
    if criteria:
        target += '?' + urlencode({'basic': '1', 'sort': 'created_desc', **criteria})
    return redirect(target)


def dialog_response(request, form, title, return_url, saved=False, directory=False, background_space=None, settings_space=None, settings_tab='main', background_view='backlog'):
    if saved:
        if request.headers.get('X-Work-Modal') == 'true':
            return JsonResponse({'saved': True, 'url': return_url})
        return redirect(return_url)
    modal = {'form': form, 'title': title, 'action': request.get_full_path(), 'return_url': return_url}
    if settings_space:
        modal['space_settings'] = {'space_url': space_url(request, settings_space),
                                   'settings_url': space_settings_url(request, settings_space), 'tab': settings_tab}
    context = {**base_context(request), 'modal': modal,
               **(settings_context(request, settings_space, settings_tab) if settings_space else {})}
    status = 400 if request.method == 'POST' else 200
    if getattr(request, '_react_api', False):
        return render(request, 'spaces/form_page.html', context, status=status)
    if request.headers.get('X-Work-Modal') == 'true':
        return JsonResponse({'html': render_to_string('spaces/form.html', context, request=request)}, status=status)
    if settings_space:
        return render(request, 'spaces/form_page.html', context, status=status)
    if directory:
        context.update(index_context(request))
        modal['directory_url'] = return_url
        return render(request, 'spaces/index.html', context, status=status)
    if background_space:
        context.update(detail_context(request, background_space, background_view))
        modal['directory_url'] = return_url
        return render(request, 'spaces/detail.html', context, status=status)
    return render(request, 'spaces/form_page.html', context, status=status)


@login_required
@require_http_methods(['GET', 'POST'])
def edit(request, pk=None, management=False):
    from_settings = request.GET.get('return_to') == 'settings' and not management
    directory_entry = request.GET.get('return_to') == 'directory'
    from_directory = management or directory_entry
    if management and not can_manage_spaces(request):
        raise PermissionDenied
    space = space_object(request, pk) if pk else None
    if space and not manage_space(request, space):
        raise PermissionDenied
    form = SpaceForm(request.POST if request.method == 'POST' else None, request.FILES or None, request=request, space=space)
    url = (space_settings_url(request) if from_settings else
           directory_url(request) if from_directory else space_settings_url(request, space) if pk else app_url(request))
    if request.method == 'POST' and form.is_valid():
        data = form.cleaned_data
        saved_file = None
        try:
            with banner_transaction() as apply_banner:
                if space is not None:
                    Workplace.objects.select_for_update().get(pk=request.workplace.pk)
                if space is None:
                    config = data.get('configuration') or SpaceConfiguration.objects.create(
                        workplace=request.workplace, name=data['name'], shared=data['management'] == 'company', settings=template_settings(data['template']))
                    space = Space(user=workspace_owner(request), workplace=request.workplace, responsible_user=request.user, configuration=config)
                    for name in ('name', 'description', 'key', 'kind', 'template', 'management', 'visibility'):
                        setattr(space, name, data[name])
                    space.private_owner = request.user if space.visibility == 'private' else None
                    space.save()
                else:
                    space = get_object_or_404(visible_spaces(request).select_for_update(of=('self',)), pk=space.pk)
                    if not manage_space(request, space):
                        raise PermissionDenied
                    visibility_changed = space.visibility != data['visibility']
                    if visibility_changed and space.visibility == 'private' and space.private_owner_id != request.user.pk:
                        raise PermissionDenied
                    space.name, space.description, space.visibility = data['name'], data['description'], data['visibility']
                    if data['key'] != form.space.key:
                        space.key = data['key']
                    if 'drive_key' in data and data['drive_key'] != form.drive.key:
                        drive = DocumentLibrary.objects.get(space=space, workplace=request.workplace, owner_id=space.user_id)
                        drive.key = data['drive_key'] or drive.available_key(space.name, drive._state.db)
                        if not drive.key:
                            raise ValidationError({'drive_key': t('Brak wolnego klucza o tej długości. Wpisz dłuższą nazwę.')})
                        drive.save(update_fields=['key'])
                    if visibility_changed:
                        space.private_owner = request.user if space.visibility == 'private' else None
                    apply_banner(space, form)
                    if 'avatar' in request.POST or data.get('avatar_photo') or data.get('avatar_photo_remove'):
                        saved_file = save_space_avatar(space, data)
                    else:
                        space.save()
                    if visibility_changed:
                        space.memberships.all().delete()
                        from documents.sharing import invalidate_space_drive_office_sessions
                        from workplaces.sharing import revoke_resource_links
                        revoke_resource_links('spaces', space)
                        if space.visibility == 'private':
                            invalidate_space_drive_office_sessions(space)
                url = (space_settings_url(request, space) if from_settings else
                       directory_url(request) if from_directory else space_url(request, space))
        except ValidationError as error:
            form.add_error(None if hasattr(error, 'error_dict') else 'avatar_photo', error)
        except Exception as error:
            if saved_file:
                saved_file[0].delete(saved_file[1])
            if not isinstance(error, IntegrityError):
                raise
            constraint = getattr(getattr(error.__cause__, 'diag', None), 'constraint_name', None)
            field = 'drive_key' if constraint == 'documents_library_workspace_key' and 'drive_key' in form.fields else 'key'
            form.add_error(field, t('Ten klucz został właśnie zajęty. Wybierz inny.'))
        else:
            if pk and getattr(request, '_react_api', False):
                return JsonResponse({'redirect': url, 'form': form_payload(SpaceForm(request=request, space=space))})
            return dialog_response(request, form, '', url, saved=True)
    return dialog_response(request, form, t('Ustawienia przestrzeni') if pk else t('Utwórz przestrzeń'), url,
                           directory=(pk is None or from_directory) and not from_settings,
                           settings_space=space if pk and not directory_entry else None)


@login_required
@require_http_methods(['GET', 'POST'])
def delete(request, pk):
    if read_only(request):
        raise PermissionDenied(t('Gość ma dostęp tylko do odczytu.'))
    space = space_object(request, pk)
    if not manage_space(request, space):
        raise PermissionDenied
    form = SpaceDeleteForm(request.POST if request.method == 'POST' else None, space=space)
    from_directory = request.GET.get('return_to') == 'directory'
    return_url = directory_url(request) if from_directory else space_settings_url(request)
    if request.method == 'POST' and form.is_valid():
        with transaction.atomic():
            request.workplace = get_object_or_404(Workplace.objects.select_for_update(), pk=request.workplace.pk)
            if not module_enabled(request.workplace, 'spaces'):
                raise Http404
            space = get_object_or_404(visible_spaces(request).select_for_update(of=('self',)), pk=space.pk)
            if read_only(request) or not manage_space(request, space):
                raise PermissionDenied
            if space.name != form.cleaned_data['name']:
                form.add_error('name', t('Nazwa przestrzeni zmieniła się. Odśwież formularz.'))
            else:
                try:
                    space.delete()
                except RestrictedError:
                    form.add_error(None, t('Dysk przestrzeni zawiera foldery lub pliki, również w koszu. Przenieś je przed usunięciem przestrzeni.'))
                else:
                    messages.success(request, t('Przestrzeń została usunięta.'))
                    return dialog_response(request, form, '', return_url, saved=True)
    return dialog_response(request, form, t('Usuń przestrzeń'), return_url, directory=from_directory)


@login_required
@require_http_methods(['GET', 'POST'])
def avatar_edit(request, pk):
    space = space_object(request, pk)
    if not manage_space(request, space):
        raise PermissionDenied
    form = SpaceAvatarForm(request.POST if request.method == 'POST' else None, request.FILES or None, space=space)
    url = space_url(request, space)
    if request.method == 'POST' and form.is_valid():
        saved_file = None
        try:
            with transaction.atomic():
                Workplace.objects.select_for_update().get(pk=request.workplace.pk)
                space = get_object_or_404(visible_spaces(request).select_for_update(of=('self',)), pk=space.pk)
                if not manage_space(request, space):
                    raise PermissionDenied
                saved_file = save_space_avatar(space, form.cleaned_data)
        except ValidationError as error:
            form.add_error('avatar_photo', error)
        except Exception:
            if saved_file:
                try:
                    saved_file[0].delete(saved_file[1])
                except OSError:
                    logging.getLogger(__name__).exception('Failed to clean up a space avatar after rollback')
            raise
        if not form.errors:
            return dialog_response(request, form, '', url, saved=True)
    return dialog_response(request, form, t('Wybierz awatar'), url, settings_space=space, settings_tab='avatar')


@login_required
@require_GET
def banner(request, pk):
    return banner_response(space_object(request, pk))


@login_required
@require_GET
def avatar_photo(request, pk):
    space = space_object(request, pk)
    if not space.avatar_photo:
        raise Http404
    try:
        photo = space.avatar_photo.open('rb')
    except FileNotFoundError:
        raise Http404
    response = FileResponse(photo, content_type=mimetypes.guess_type(space.avatar_photo.name)[0] or 'application/octet-stream')
    response['Cache-Control'] = 'private, no-store'
    response['X-Content-Type-Options'] = 'nosniff'
    return response


@login_required
@require_POST
def favorite(request, pk):
    space = space_object(request, pk)
    favorite = not space.favorited_by.filter(pk=request.user.pk).exists()
    if favorite:
        space.favorited_by.add(request.user)
    else:
        space.favorited_by.remove(request.user)
    if request.headers.get('X-Space-Navigation') == 'true':
        return JsonResponse({'saved': True})
    return_url = request.POST.get('next', '')
    if not url_has_allowed_host_and_scheme(return_url, allowed_hosts={request.get_host()}, require_https=request.is_secure()):
        return_url = app_url(request)
    if getattr(request, '_react_api', False):
        return JsonResponse({'redirect': return_url, 'favorite': favorite})
    return redirect(return_url)


@login_required
@require_http_methods(['GET', 'POST'])
def item_edit(request, pk=None, space_pk=None, key=None):
    if key:
        item = task_item(request, space_pk, key)
    else:
        item = get_object_or_404(visible_items(request), pk=pk) if pk else None
    space = space_object(request, item.space_id if item else space_pk)
    if item:
        if not editable_to(SpaceTask.objects.filter(pk=item.task_id), request.user).exists():
            raise PermissionDenied
    elif not editable_to(Space.objects.filter(pk=space.pk), request.user).exists():
        raise PermissionDenied
    in_board = request.GET.get('view') == 'board'
    form_options = {'initial_status': request.GET.get('initial_status', '')} if not item and in_board else {}
    form_class = SubtaskForm if item and item.task.parent_id else ItemForm
    form = form_class(request.POST if request.method == 'POST' else None, request=request, space=space, item=item, **form_options)
    form.submit_label = t('Zapisz zmiany') if item else t('Utwórz zadanie')
    in_planning = request.GET.get('view') == 'backlog' and space.template in {'scrum', 'kanban'}
    if not item and (in_planning or in_board):
        form.initial['in_backlog'] = in_planning
        if request.GET.get('planning_sprint'):
            if space.template != 'scrum':
                raise Http404
            sprint_id = request.GET['planning_sprint']
            if not sprint_id.isascii() or not sprint_id.isdecimal() or len(sprint_id) > 18:
                raise Http404
            sprint = get_object_or_404(space.sprints.filter(state__in=['planned', 'active'] if in_planning else ['active']), pk=int(sprint_id))
            form.initial.update(sprint=sprint, in_backlog=False)
    background = {'background_space': space, 'background_view': 'board' if in_board else 'backlog'} if in_planning or in_board else {}
    url = (task_subtasks_url(request, item.task) if item and item.task.parent_id
           else backlog_url(request, space) if in_planning else task_url(request, item.task) if key
           else board_url(request, space) if in_board
           else list_url(request, space) if request.GET.get('view') == 'list'
           else space_url(request, space, '?view=list'))
    if request.method == 'POST':
        try:
            with transaction.atomic():
                if request.workplace:
                    Workplace.objects.select_for_update().get(pk=request.workplace.pk)
                Space.objects.select_for_update().get(pk=space.pk)
                if item:
                    require_editable(SpaceTask.objects.filter(pk=item.task_id), request.user)
                    item = get_object_or_404(visible_items(request), pk=item.pk, space=space)
                else:
                    require_editable(Space.objects.filter(pk=space.pk), request.user)
                space = space_object(request, space.pk)
                form_class = SubtaskForm if item and item.task.parent_id else ItemForm
                form = form_class(request.POST, request=request, space=space, item=item, **form_options)
                if not form.is_valid():
                    return dialog_response(request, form, t('Edytuj {key}', key=item.key) if item else t('Utwórz zadanie'), url, **background)
                data = form.cleaned_data
                from .workflow import assert_snapshot, flow_snapshot
                if item:
                    assert_snapshot(item, request.POST)
                old_flow = flow_snapshot(item) if item else None
                initial_status = next((status for status in space.statuses if status['key'] == data.get('status')), None) if not item else None
                task = SpaceTask.objects.select_for_update().get(pk=item.task_id) if item else SpaceTask(space=space, created_by=request.user, visibility='public')
                if initial_status:
                    task.status = initial_status['category']
                    task._initial_status = initial_status['key']
                if not item:
                    task._initial_in_backlog = data.get('in_backlog', False)
                    task._initial_sprint = data.get('sprint')
                if item and 'status' in data:
                    set_status(request, item, data['status'], in_backlog=data.get('in_backlog'),
                               direct_status_edit=isinstance(form, SubtaskForm))
                    task.refresh_from_db()
                classification_before = {'kategoria zadania': task.get_task_type_display(localized=False),
                                         'grupa': task.get_task_group_display(localized=False)}
                for name in ('title', 'description', 'priority', 'assignee', 'due_at', 'task_type', 'task_group', 'reminder_at'):
                    if name in data:
                        setattr(task, name, data[name])
                task._activity_actor = request.user
                task.save()
                if 'tags' in data:
                    task.tags.set(data['tags'])
                item = WorkItem.objects.select_for_update().get(task=task)
                if initial_status:
                    item.status = initial_status['key']
                old_type, old_type_label = item.work_type, item.get_work_type_display(localized=False)
                for name in ('work_type', 'sprint', 'epic', 'points', 'start_at', 'in_backlog'):
                    if name in data:
                        setattr(item, name, data[name])
                if not isinstance(form, SubtaskForm):
                    item.custom_values = {f['key']: str(data['custom_' + f['key']]) if data.get('custom_' + f['key']) is not None else '' for f in space.configuration.settings.get('fields', [])}
                item.save()
                if old_flow is not None:
                    metadata = {'fields': ['typ zgłoszenia'], 'changes': [{
                        'field': 'typ zgłoszenia', 'from_label': old_type_label,
                        'to_label': item.get_work_type_display(localized=False),
                    }]} if old_type != item.work_type else {}
                    classification_after = {'kategoria zadania': task.get_task_type_display(localized=False),
                                            'grupa': task.get_task_group_display(localized=False)}
                    changes = [{'field': name, 'from_label': value, 'to_label': classification_after[name]}
                               for name, value in classification_before.items() if value != classification_after[name]]
                    if changes:
                        metadata.setdefault('changes', []).extend(changes)
                        metadata.setdefault('fields', []).extend(change['field'] for change in changes)
                    metadata.update(old_flow=old_flow, flow=flow_snapshot(item))
                    record(item, request.user, 'updated', 'zaktualizował zadanie w przestrzeni', metadata)
        except ValidationError as error:
            form.add_error(None, error)
            return dialog_response(request, form, t('Edytuj {key}', key=item.key) if item else t('Utwórz zadanie'), url, **background)
        return dialog_response(request, form, '', url, saved=True)
    return dialog_response(request, form, t('Edytuj {key}', key=item.key) if item else t('Utwórz zadanie'), url, **background)


@login_required
@require_POST
def backlog_plan(request, pk):
    space = space_object(request, pk)
    try:
        with transaction.atomic():
            if request.workplace:
                Workplace.objects.select_for_update().get(pk=request.workplace.pk)
            Space.objects.select_for_update().get(pk=space.pk)
            space = space_object(request, space.pk)
            scope, _ = filtered_space_items(request, space, visible_items(request).filter(space=space), timezone.now())
            changed = bulk_plan_items(request, space, items_for_view(space, scope, 'backlog'))
    except ValidationError as error:
        if getattr(request, '_react_api', False) or request.headers.get('X-Work-Action') == 'true':
            return JsonResponse({'error': ' '.join(error.messages)}, status=400)
        messages.error(request, ' '.join(error.messages))
        return redirect(backlog_url(request, space))
    if getattr(request, '_react_api', False) or request.headers.get('X-Work-Action') == 'true':
        return JsonResponse({'saved': True, 'changed': changed, 'url': backlog_url(request, space)})
    return redirect(backlog_url(request, space))


@login_required
@require_POST
def item_action(request, pk=None, space_pk=None, key=None):
    item = task_item(request, space_pk, key) if key else get_object_or_404(visible_items(request), pk=pk)
    if not item.space_id or not editable_to(SpaceTask.objects.filter(pk=item.task_id), request.user).exists():
        raise PermissionDenied
    try:
        with transaction.atomic():
            if request.workplace:
                Workplace.objects.select_for_update().get(pk=request.workplace.pk)
            Space.objects.select_for_update().get(pk=item.space_id)
            SpaceTask.objects.select_for_update().get(pk=item.task_id)
            item = WorkItem.objects.select_for_update().get(pk=item.pk)
            require_editable(SpaceTask.objects.filter(pk=item.task_id), request.user)
            action = request.POST.get('action')
            from .workflow import assert_snapshot, flow_snapshot, set_block
            if action in {'status', 'backlog', 'board'}:
                assert_snapshot(item, request.POST)
            if action in {'position', 'plan', 'up', 'down'} and not item_sort(request)['manual']:
                raise ValidationError(t('Wybierz rosnącą kolejność ręczną, aby przestawiać zadania.'))
            if action == 'status':
                set_status(request, item, request.POST.get('status'))
            elif action == 'position':
                space = space_object(request, item.space_id)
                candidates, _ = filtered_space_items(request, space, visible_items(request).filter(space=space), timezone.now())
                active_sprint = space.sprints.filter(state='active').first()
                candidates = items_for_view(space, candidates, 'board', active_sprint)
                move_board_item(request, space, item, board_window(request, candidates.order_by('rank', 'pk')))
            elif action in {'backlog', 'board'}:
                old_flow = flow_snapshot(item)
                item.in_backlog = action == 'backlog'
                item.sprint = None
                item.save(update_fields=['in_backlog', 'sprint'])
                record(item, request.user, 'updated', 'przeniósł zadanie do backlogu' if item.in_backlog else 'przeniósł zadanie na tablicę', {'old_flow': old_flow, 'flow': flow_snapshot(item)})
            elif action in {'block', 'unblock'}:
                set_block(request, item, clear=action == 'unblock')
            elif action == 'plan':
                Space.objects.select_for_update().get(pk=item.space_id)
                space = space_object(request, item.space_id)
                candidates, _ = filtered_space_items(request, space, visible_items(request).filter(space=space), timezone.now())
                candidates = items_for_view(space, candidates, 'backlog')
                move_backlog_item(request, space, item, candidates)
            elif action in {'up', 'down'}:
                Space.objects.select_for_update().get(pk=item.space_id)
                space = space_object(request, item.space_id)
                candidates, _ = filtered_space_items(request, space, visible_items(request).filter(space=space), timezone.now())
                candidates = items_for_view(space, candidates, 'backlog').filter(sprint_id=item.sprint_id)
                ordered = list(backlog_window(request, candidates.order_by('rank', 'pk')))
                index = next((i for i, row in enumerate(ordered) if row.pk == item.pk), None)
                if index is None:
                    raise ValidationError(t('Zadanie nie jest już widoczne w tym backlogu. Odśwież listę.'))
                target = index + (-1 if action == 'up' else 1)
                if 0 <= target < len(ordered):
                    other = ordered[target]
                    if not editable_to(SpaceTask.objects.filter(pk=other.task_id), request.user).exists():
                        raise PermissionDenied
                    if item.rank == other.rank:
                        raise ValidationError(t('Zadania mają tę samą kolejność. Przenieś zadanie do innego sprintu i wróć do planowania.'))
                    item.rank, other.rank = other.rank, item.rank
                    WorkItem.objects.bulk_update([item, other], ['rank'])
                    record(item, request.user, 'updated', 'zmienił kolejność zadania')
            else:
                return HttpResponseBadRequest(t('Nieprawidłowa operacja.'))
    except ValidationError as error:
        if getattr(request, '_react_api', False) or request.headers.get('X-Work-Action') == 'true':
            return JsonResponse({'error': ' '.join(error.messages)}, status=400)
        messages.error(request, ' '.join(error.messages))
    params = request.GET.copy()
    params['view'] = request.POST.get('return_view') if request.POST.get('return_view') in {'list', 'board', 'backlog', 'timeline'} else 'board'
    if params['view'] == 'backlog':
        params.pop('page', None)
    url = space_url(request, item.space, '?') + params.urlencode()
    if getattr(request, '_react_api', False) or request.headers.get('X-Work-Action') == 'true':
        return JsonResponse({'saved': True, 'url': url})
    return redirect(url)


@login_required
@require_http_methods(['GET', 'POST'])
def sprint_create(request, pk):
    space = space_object(request, pk)
    if space.template != 'scrum' or not manage_space(request, space):
        raise PermissionDenied
    today = timezone.localdate()
    last_end = space.sprints.exclude(state='closed').aggregate(value=Max('end_on'))['value']
    start = max(today, last_end + timedelta(days=1)) if last_end else today
    form = SprintForm(request.POST if request.method == 'POST' else None, initial={
        'name': f'Sprint {space.sprints.count() + 1}', 'start_on': start, 'end_on': start + timedelta(days=13),
    })
    url = backlog_url(request, space)
    if request.method == 'POST' and form.is_valid():
        with transaction.atomic():
            if request.workplace:
                Workplace.objects.select_for_update().get(pk=request.workplace.pk)
            space = space_object(request, space.pk)
            if not manage_space(request, space):
                raise PermissionDenied
            Sprint.objects.create(space=space, **form.cleaned_data)
        return dialog_response(request, form, '', url, saved=True)
    form.submit_label = t('Utwórz sprint')
    return dialog_response(request, form, t('Utwórz sprint'), url, background_space=space)


@login_required
@require_http_methods(['GET', 'POST'])
def sprint_plan(request, pk, sprint_pk, operation='edit'):
    space = space_object(request, pk)
    if space.template != 'scrum' or not manage_space(request, space):
        raise PermissionDenied
    sprint = get_object_or_404(space.sprints.exclude(state='closed'), pk=sprint_pk)
    title = {'edit': t('Edytuj sprint'), 'start': t('Rozpocznij sprint'), 'complete': t('Zakończ sprint')}[operation]
    def build_form(current):
        data = request.POST if request.method == 'POST' else None
        if operation == 'complete':
            form = SprintCloseForm(data, space=space, sprint=current)
        else:
            form = SprintForm(data, initial={name: getattr(current, name) for name in ('name', 'goal', 'start_on', 'end_on')})
            form.submit_label = t('Rozpocznij sprint') if operation == 'start' else t('Zapisz')
        form.planning_summary = planning_totals(visible_items(request).filter(space=space, sprint=current))
        form.sprint_name = current.name
        return form
    form = build_form(sprint)
    url = backlog_url(request, space)
    if request.method == 'POST':
        try:
            with transaction.atomic():
                if request.workplace:
                    Workplace.objects.select_for_update().get(pk=request.workplace.pk)
                Space.objects.select_for_update().get(pk=space.pk)
                space = space_object(request, space.pk)
                if not manage_space(request, space):
                    raise PermissionDenied
                sprint = get_object_or_404(space.sprints.select_for_update(), pk=sprint.pk)
                form = build_form(sprint)
                if sprint.state == 'closed':
                    raise ValidationError(t('Sprint został już zakończony. Odśwież backlog.'))
                if form.is_valid():
                    if operation == 'complete':
                        update_sprint(request, sprint, 'close', form.cleaned_data['destination'])
                    else:
                        for name, value in form.cleaned_data.items():
                            setattr(sprint, name, value)
                        sprint.save()
                        if operation == 'start':
                            update_sprint(request, sprint, 'start')
                    return dialog_response(request, form, '', url, saved=True)
        except ValidationError as error:
            form.add_error(None, error)
    return dialog_response(request, form, title, url, background_space=space)


@login_required
@require_POST
def sprint_action(request, pk, sprint_pk):
    space = space_object(request, pk)
    sprint = get_object_or_404(Sprint, pk=sprint_pk, space=space)
    try:
        update_sprint(request, sprint, request.POST.get('action'))
    except ValidationError as error:
        messages.error(request, ' '.join(error.messages))
    return redirect(backlog_url(request, space))


@login_required
@require_http_methods(['GET', 'POST'])
def members(request, pk):
    space = space_object(request, pk)
    if not manage_space(request, space) or space.visibility != 'private':
        raise PermissionDenied
    form = MemberForm(request.POST if request.method == 'POST' else None, request=request)
    owner = space.private_owner_id == request.user.pk
    if not owner:
        form.fields['role'].choices = [('member', t('Członek')), ('observer', t('Obserwator'))]
    url = space_settings_url(request, space, 'members')
    if request.method == 'POST' and form.is_valid():
        from workplaces.models import Workplace
        with transaction.atomic():
            Workplace.objects.select_for_update().get(pk=request.workplace.pk)
            space = Space.objects.select_for_update().get(pk=space.pk)
            if not manage_space(request, space) or space.visibility != 'private':
                raise PermissionDenied
            owner = space.private_owner_id == request.user.pk
            role = form.cleaned_data['role']
            person = form.cleaned_data['person']
            previous = space.memberships.filter(user=person).first()
            if person.pk == space.private_owner_id or (not owner and (role == 'admin' or (previous and previous.role == 'admin'))):
                form.add_error('person', t('Nie możesz zmienić roli tej osoby.'))
            elif not workplace_people(request.workplace).filter(pk=person.pk).exists():
                form.add_error('person', t('Ta osoba nie należy już do Workspace.'))
            else:
                SpaceMembership.objects.update_or_create(space=space, user=person, defaults={'role': role})
                if previous and previous.role != 'observer' and role == 'observer':
                    from documents.sharing import invalidate_space_drive_office_sessions
                    invalidate_space_drive_office_sessions(space)
                return dialog_response(request, form, '', url, saved=True)
    return dialog_response(request, form, t('Udostępnij przestrzeń / zmień rolę'), url, settings_space=space, settings_tab='members')


@login_required
@require_POST
def remove_member(request, pk, member_pk):
    space = space_object(request, pk)
    if not manage_space(request, space):
        raise PermissionDenied
    with transaction.atomic():
        Workplace.objects.select_for_update().get(pk=request.workplace.pk)
        space = Space.objects.select_for_update().get(pk=space.pk)
        if not manage_space(request, space):
            raise PermissionDenied
        member = get_object_or_404(space.memberships, pk=member_pk)
        if member.user_id == space.private_owner_id or (member.role == 'admin' and space.private_owner_id != request.user.pk):
            raise PermissionDenied
        member.delete()
        if member.role != 'observer':
            from documents.sharing import invalidate_space_drive_office_sessions
            invalidate_space_drive_office_sessions(space)
    return redirect(space_settings_url(request, space, 'members'))


@login_required
@require_http_methods(['GET', 'POST'])
def configuration(request, pk):
    requested_section = request.POST.get('configuration_section', request.GET.get('section'))
    return _configuration(request, space_object(request, pk), requested_section=requested_section)


def _configuration(request, space, *, requested_section):
    if read_only(request) or not manage_configuration(request, space):
        raise PermissionDenied
    config = space.configuration
    section = requested_section if requested_section in CONFIGURATION_SECTIONS else 'types'
    workflow_view = 'map' if request.GET.get('workflow_view') == 'map' else 'states'
    workflow_query = f'&workflow_view={workflow_view}'
    directory_filters = space_settings_filters(request)
    data = request.POST.copy() if request.method == 'POST' else None
    def configuration_set(form, limit):
        return formset_factory(form, formset=ConfigurationFormSet, extra=1, can_delete=True,
                               max_num=limit, validate_max=True)

    StatusSet = configuration_set(StatusForm, 40)
    TypeSet = configuration_set(TypeForm, 30)
    FieldSet = configuration_set(CustomFieldForm, 30)
    CategorySet = configuration_set(CategoryForm, 50)
    GroupSet = configuration_set(GroupForm, 50)
    classification_initial = {key: classification_options(config.settings, key) for key in ('categories', 'groups')}
    if data is not None:
        # Old editors only know the original three formsets. Preserve the new
        # dictionaries unless that section was explicitly submitted for editing.
        for key, rows in classification_initial.items():
            if f'{key}-TOTAL_FORMS' not in data and section != key:
                data[f'{key}-TOTAL_FORMS'] = str(len(rows))
                data[f'{key}-INITIAL_FORMS'] = str(len(rows))
                for index, row in enumerate(rows):
                    for name, value in row.items():
                        data[f'{key}-{index}-{name}'] = value
    status_choices = list(config.settings['statuses'])
    if data:
        known = {row['key'] for row in status_choices}
        for index in range(40):
            key = data.get(f'statuses-{index}-key', '').strip()
            if key and key not in known:
                for candidate in (key, key.upper()):
                    if candidate not in known:
                        status_choices.append({'key': candidate, 'label': data.get(f'statuses-{index}-label', key)})
                        known.add(candidate)
    sets = [StatusSet(data, initial=config.settings['statuses'], prefix='statuses', form_kwargs={'statuses': status_choices}), TypeSet(data, initial=config.settings['types'], prefix='types'), FieldSet(data, initial=config.settings.get('fields', []), prefix='fields'),
            CategorySet(data, initial=classification_initial['categories'], prefix='categories'),
            GroupSet(data, initial=classification_initial['groups'], prefix='groups')]
    revision = hashlib.sha256(json.dumps(config.settings, sort_keys=True).encode()).hexdigest()
    editor = None
    editor_index = (request.POST.get('configuration_index') if request.method == 'POST'
                    else request.GET.get('remove', request.GET.get('edit')))
    # Old status/field editor links must not select a type with the same index.
    if requested_section != section:
        editor_index = None
    removing = (request.POST.get('configuration_remove') == '1' if request.method == 'POST'
                else 'remove' in request.GET)
    if editor_index is not None:
        try:
            index = int(editor_index)
        except (TypeError, ValueError):
            raise Http404(t('Nie znaleziono pozycji konfiguracji.'))
        selected_set = next(formset for formset in sets if formset.prefix == section)
        count = len(classification_initial.get(section, config.settings.get(section, []))) if removing else len(selected_set.forms)
        if not 0 <= index < count:
            raise Http404(t('Nie znaleziono pozycji konfiguracji.'))
        editor = {'section': section, 'index': index, 'remove': removing}
    errors = []
    if request.method == 'POST' and all([formset.is_valid() for formset in sets]):
        settings = {formset.prefix: [{k: v for k, v in form.cleaned_data.items() if k != 'DELETE'} for form in formset if form.cleaned_data and not form.cleaned_data.get('DELETE')] for formset in sets}
        keys = {row['key'] for row in settings['statuses']}
        if {row['flow_stage'] for row in settings['statuses']} != {'queue', 'active', 'done'}:
            errors.append(t('Proces pracy wymaga co najmniej jednej kolejki, etapu pracy w toku i zakończenia.'))
        if not settings['types']:
            errors.append(t('Przestrzeń musi mieć co najmniej jeden typ zgłoszenia.'))
        if not settings['categories']:
            errors.append(t('Przestrzeń musi mieć co najmniej jedną kategorię.'))
        for row in settings['statuses']:
            if any(key not in keys for key in row['transitions']):
                errors.append(t('Usuń przejścia prowadzące do usuniętego statusu.'))
        with transaction.atomic():
            # Match task writes: Workspace -> every affected Space -> configuration.
            # Shared configurations also govern spaces outside the editor's ACL.
            Workplace.objects.select_for_update().get(pk=request.workplace.pk)
            list(Space.objects.filter(configuration=config).order_by('pk').select_for_update().values_list('pk', flat=True))
            space = space_object(request, space.pk)
            if not manage_configuration(request, space):
                raise PermissionDenied
            config = SpaceConfiguration.objects.select_for_update().get(pk=config.pk)
            current_revision = hashlib.sha256(json.dumps(config.settings, sort_keys=True).encode()).hexdigest()
            if request.POST.get('revision') != current_revision:
                errors.append(t('Konfiguracja zmieniła się od otwarcia formularza. Odśwież stronę przed zapisem.'))
            items = WorkItem.objects.filter(space__configuration=config)
            old_categories = {s['key']: s['category'] for s in config.settings['statuses']}
            old_stages = {s['key']: status_flow_stage(s) for s in config.settings['statuses']}
            used = set(items.values_list('status', flat=True))
            if not used.issubset(keys):
                errors.append(t('Nie można usunąć statusu używanego przez zadania.'))
            if any(row['key'] in used and old_categories.get(row['key']) != row['category'] for row in settings['statuses']):
                errors.append(t('Najpierw przenieś zadania przed zmianą stanu ich statusu.'))
            if any(row['key'] in used and old_stages.get(row['key']) != row['flow_stage'] for row in settings['statuses']):
                errors.append(t('Najpierw przenieś zadania przed zmianą etapu przepływu ich statusu.'))
            if items.exclude(work_type__in=[row['key'] for row in settings['types']]).exists():
                errors.append(t('Nie można usunąć typu używanego przez zadania.'))
            tasks = SpaceTask.objects.filter(space__configuration=config)
            if tasks.exclude(task_type__in=[row['key'] for row in settings['categories']]).exists():
                errors.append(t('Nie można usunąć kategorii używanej przez zadania.'))
            if tasks.exclude(task_group='').exclude(task_group__in=[row['key'] for row in settings['groups']]).exists():
                errors.append(t('Nie można usunąć grupy używanej przez zadania.'))
            if not errors:
                config.settings = {**config.settings, **settings}
                config.save(update_fields=['settings'])
                messages.success(request, t('Konfiguracja została zapisana.'))
                if editor:
                    view_query = workflow_query if section == 'statuses' else ''
                    return redirect(space_settings_url(request, space, section) + f'{view_query}#{section}')
                return redirect(space_settings_url(request, space, section))
    if request.method == 'POST':
        # A rejected write must not silently acquire a newer revision for retry.
        revision = request.POST.get('revision', '')
        for formset in sets:
            if formset.prefix != section:
                errors.extend(formset.non_form_errors())
                errors.extend(error for form in formset if not form.cleaned_data.get('DELETE')
                              for error in form.non_field_errors())
                errors.extend(f'{field.label}: {error}' for form in formset
                              if not form.cleaned_data.get('DELETE')
                              for field in form for error in field.errors)
        invalid_row = next(((formset.prefix, index) for formset in sets if formset.prefix == section
                            for index, form in enumerate(formset) if form.errors and not form.cleaned_data.get('DELETE')), None)
        if invalid_row:
            section, index = invalid_row
            editor = {'section': section, 'index': index, 'remove': False}
        elif not editor:
            editor = {'section': section, 'index': 0, 'remove': False}

    labels = {
        'statuses': (t('Proces pracy'), t('Dodaj stan'), t('Edytuj etap'), t('Usuń etap'), t('Brak stanów.')),
        'types': (t('Typy zgłoszeń'), t('Dodaj typ zgłoszenia'), t('Edytuj typ zgłoszenia'), t('Usuń typ zgłoszenia'), t('Brak typów zgłoszeń.')),
        'fields': (t('Pola dodatkowe'), t('Dodaj pole dodatkowe'), t('Edytuj pole dodatkowe'), t('Usuń pole dodatkowe'), t('Brak pól dodatkowych.')),
        'categories': (t('Kategorie'), t('Dodaj kategorię'), t('Edytuj kategorię'), t('Usuń kategorię'), t('Brak kategorii.')),
        'groups': (t('Grupy'), t('Dodaj grupę'), t('Edytuj grupę'), t('Usuń grupę'), t('Brak grup.')),
    }
    icons = {'key': 'hash', 'label': 'align-left', 'icon': 'shapes', 'description': 'align-left',
             'category': 'list-checks', 'transitions': 'workflow', 'flow_stage': 'workflow',
             'wip_limit': 'gauge', 'policy': 'file-text',
             'type': 'list-ordered', 'required': 'check'}
    groups = []
    for formset in sets:
        key = formset.prefix
        title, add_label, edit_label, remove_label, empty_label = labels[key]
        base_url = space_settings_url(request, space, key)
        if key == 'statuses':
            base_url += workflow_query
        empty_form = formset.empty_form
        headers = [{'key': field.name, 'label': field.label, 'icon': icons.get(field.name, 'align-left')}
                   for field in empty_form.visible_fields()
                   if field.name not in {'DELETE', 'icon', 'color'}]
        if key in {'types', 'categories', 'groups'}:
            headers.sort(key=lambda header: ('key', 'label', 'description').index(header['key']))
        rows = []
        for index, saved in enumerate(classification_initial.get(key, config.settings.get(key, []))):
            cells = []
            for header in headers:
                name = header['key']
                value = status_flow_stage(saved) if name == 'flow_stage' else saved.get(name)
                field = empty_form.fields[name]
                if name == 'required':
                    value = t('Tak') if value else t('Nie')
                elif name == 'transitions':
                    choices = dict(field.choices)
                    value = ', '.join(str(choices.get(item, item)) for item in (value or []))
                elif hasattr(field, 'choices'):
                    value = dict(field.choices).get(value, value)
                cell = {'key': name, 'value': value or '—'}
                if key in {'types', 'statuses'} and name == 'label':
                    icon = issue_type_icon(saved['key'], saved.get('icon')) if key == 'types' else status_icon(saved)
                    cell.update(icon=icon, icon_label=dict(empty_form.fields['icon'].choices).get(icon, t('Domyślna dla etapu')))
                cells.append(cell)
            rows.append({'index': index, 'label': saved.get('label', saved.get('key', '')),
                         'color': configuration_name_color(key, saved),
                         'cells': cells, 'edit_url': f'{base_url}&edit={index}', 'remove_url': f'{base_url}&remove={index}'})
        filter_options = [
            {**header, 'values': sorted({str(cell['value']) for row in rows for cell in row['cells']
                                         if cell['key'] == header['key']}, key=str.casefold)}
            for header in headers if header['key'] in {'key', 'category', 'flow_stage', 'type', 'required'}
        ]
        groups.append({'key': key, 'title': title, 'formset': formset, 'headers': headers, 'rows': rows,
                       'filter_options': filter_options,
                       'empty_label': empty_label, 'add_label': add_label, 'remove_label': remove_label,
                       'add_url': f'{base_url}&edit={len(rows)}' if len(formset.forms) > len(rows) else None})
    editor_form = None
    editor_title = ''
    editor_fields = []
    editor_type_icon = ''
    editor_icon_subject = 'typu'
    if editor:
        editor_group = next(group for group in groups if group['key'] == editor['section'])
        if editor['index'] < len(editor_group['formset'].forms):
            editor_form = editor_group['formset'].forms[editor['index']]
            editor_fields = [field for field in editor_form.visible_fields() if field.name != 'DELETE']
            if editor['section'] == 'types':
                editor_type_icon = issue_type_icon(editor_form['key'].value(), editor_form['icon'].value())
            elif editor['section'] == 'statuses':
                editor_icon_subject = 'etapu'
                editor_type_icon = status_icon({'category': editor_form['category'].value(), 'icon': editor_form['icon'].value()})
        _, add_label, edit_label, remove_label, _ = labels[editor['section']]
        editor_title = remove_label if editor['remove'] else (edit_label if editor['index'] < len(editor_group['rows']) else add_label)
        if editor['section'] == 'statuses' and not editor['remove'] and editor['index'] >= len(editor_group['rows']):
            editor_title = t('Dodaj etap')
    configuration_url = space_url(request, space, f'configuration/?section={section}')
    if section == 'statuses':
        configuration_url += workflow_query
    if directory_filters:
        configuration_url += '&' + urlencode({'return_to': 'settings', **directory_filters})
    return render(request, 'spaces/configuration.html', {
        **base_context(request), **settings_context(request, space, section),
        'space': space, 'space_url': space_url(request, space), 'config': config, 'revision': revision,
        'configuration_section': section, 'workflow_view': workflow_view,
        'workflow_tabs': [
            {'key': key, 'label': label, 'icon': icon,
             'url': space_settings_url(request, space, 'statuses') + f'&workflow_view={key}'}
            for key, label, icon in [('states', t('Stany'), 'list-checks'), ('map', t('Mapa'), 'workflow')]
        ],
        'sets': groups, 'editor': editor, 'editor_form': editor_form, 'editor_fields': editor_fields,
        'editor_title': editor_title, 'editor_type_icon': editor_type_icon, 'editor_icon_subject': editor_icon_subject,
        'configuration_url': configuration_url,
        'configuration_return_url': space_settings_url(request, space, section) + (workflow_query if section == 'statuses' else ''),
        'errors': errors,
    }, status=400 if request.method == 'POST' else 200)
