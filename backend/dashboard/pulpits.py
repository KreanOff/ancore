"""Saved dashboards; sharing their configuration never grants data access."""
from datetime import datetime, time, timedelta
from urllib.parse import urlencode

from django.db import transaction
from django.db.models import Count, Exists, OuterRef, Q, Subquery
from django.utils import timezone

from core.i18n import t
from spaces.services import task_url, visible_items, visible_spaces
from spaces.access import visible_to
from spaces.models import SpaceTask
from workplaces.policy import module_enabled
from workplaces.services import scoped_workplace_app_path, workplace_settings_url, workspace_owner
from .gadget_catalog import GADGET_BY_KIND, GADGET_CATALOG, GADGET_ICONS
from .gadget_metrics import extra_gadget_data
from .identifiers import lock_catalog_workspace
from .models import Dashboard, DashboardGadget, DashboardMembership, DefaultDashboardDismissal
from .filters import visible_filters
from .filter_search import QueryError, apply_query
from .pulpit_grid import MAX_GADGETS, resolved_widgets

def app_url(request, suffix=''):
    return scoped_workplace_app_path(request.workplace, 'dashboards', suffix) if request.workplace else f'/dashboards/{suffix}'


def visible_dashboards(request):
    return Dashboard.objects.filter(owner=workspace_owner(request), workplace=request.workplace).filter(
        Q(created_by=request.user) | Q(visibility='workspace') | Q(visibility='selected', shared_with=request.user),
    ).annotate(_viewer_role=Subquery(DashboardMembership.objects.filter(
        dashboard_id=OuterRef('pk'), user=request.user).values('role')[:1])).distinct()


def dashboards_with_favorites(request):
    favorites = Dashboard.favorited_by.through.objects.filter(dashboard_id=OuterRef('pk'), user_id=request.user.pk)
    return visible_dashboards(request).annotate(is_favorite=Exists(favorites))


def dashboard_role(request, dashboard):
    if dashboard.created_by_id == request.user.pk:
        return 'owner'
    if dashboard.visibility == Dashboard.Visibility.SELECTED:
        role = getattr(dashboard, '_viewer_role', None)
        if role is None:
            role = dashboard.memberships.filter(user=request.user).values_list('role', flat=True).first()
        return role if role in DashboardMembership.Role.values else ''
    return 'observer' if dashboard.visibility == Dashboard.Visibility.WORKSPACE else ''


def can_edit_dashboard(request, dashboard):
    return dashboard_role(request, dashboard) in {'owner', 'admin', 'member'}


def can_manage_dashboard(request, dashboard):
    return dashboard_role(request, dashboard) in {'owner', 'admin'}


@transaction.atomic
def default_dashboard(request):
    lookup = {
        'owner': workspace_owner(request), 'workplace': request.workplace,
        'created_by': request.user, 'is_default': True,
    }
    dashboard = Dashboard.objects.filter(**lookup).first()
    if dashboard is not None:
        return dashboard
    dismissed = DefaultDashboardDismissal.objects.filter(user=request.user, workplace=request.workplace)
    if dismissed.exists():
        return None

    # Serialize first-time provisioning with deletion and catalog key allocation.
    lock_catalog_workspace(request.workplace.pk)
    if dismissed.exists():
        return None
    dashboard, created = Dashboard.objects.get_or_create(
        **lookup, defaults={'name': Dashboard.DEFAULT_NAME},
    )
    if created:
        DashboardGadget.objects.create(dashboard=dashboard, kind=DashboardGadget.Kind.PROGRESS)
    return dashboard


def dashboard_url(request, dashboard):
    personal_default = dashboard.is_default and dashboard.created_by_id == request.user.pk
    return app_url(request, 'default/' if personal_default else f'{dashboard.slug}/')


def dashboard_directory_filters(request):
    return {key: request.GET[key] for key in ('q', 'visibility', 'favorite', 'sort', 'page', 'limit') if request.GET.get(key)}


def dashboard_settings_filters(request, *, keep_filters=False):
    if keep_filters or request.GET.get('section') == 'pulpits' or request.GET.get('return_to') == 'settings':
        return dashboard_directory_filters(request)
    return {}


def dashboard_settings_url(request, dashboard=None, tab=None, *, keep_filters=False):
    params = {'section': 'pulpits'}
    if dashboard is not None:
        params['pulpit'] = dashboard.slug
    if tab == 'access':
        params['tab'] = tab
    params.update(dashboard_settings_filters(request, keep_filters=keep_filters))
    return workplace_settings_url(request.workplace, urlencode(params))


def decorate_dashboard(request, dashboard):
    dashboard.url = dashboard_url(request, dashboard)
    dashboard.edit_url = dashboard_settings_url(request, dashboard)
    dashboard.access_url = dashboard_settings_url(request, dashboard, 'access')
    dashboard.gadgets_url = app_url(request, f'{dashboard.slug}/gadgets/')
    dashboard.delete_url = app_url(request, f'{dashboard.slug}/delete/')
    dashboard.favorite_url = app_url(request, f'{dashboard.slug}/favorite/')
    dashboard.can_edit = can_edit_dashboard(request, dashboard)
    dashboard.can_manage = can_manage_dashboard(request, dashboard)
    dashboard.can_delete = dashboard.created_by_id == request.user.pk
    if not hasattr(dashboard, 'is_favorite'):
        dashboard.is_favorite = dashboard.favorited_by.filter(pk=request.user.pk).exists()
    return dashboard


def decorate_gadget(request, gadget):
    gadget.icon = GADGET_ICONS.get(gadget.kind, 'layout-dashboard')
    gadget.edit_url = app_url(request, f'{gadget.dashboard.slug}/gadgets/{gadget.pk}/edit/')
    gadget.delete_url = app_url(request, f'{gadget.dashboard.slug}/gadgets/{gadget.pk}/delete/')
    return gadget


def dashboard_data_scope(request, dashboard, tasks):
    """Resolve defaults against the current viewer; unavailable sources never widen scope."""
    if dashboard.data_scope == Dashboard.DataScope.SPACES:
        selected = list(visible_spaces(request).filter(scoped_dashboards=dashboard).order_by().values_list('pk', flat=True))
        return tasks.filter(space_id__in=selected), t('Zadania w wybranych Przestrzeniach pulpitu'), not selected
    if dashboard.data_scope == Dashboard.DataScope.FILTER:
        source = visible_filters(request).filter(pk=dashboard.scope_filter_id).first()
        if source is not None:
            try:
                items, _ = apply_query(request, visible_items(request), source.query)
                return tasks.filter(work_item__in=items.values('pk')), t('Zadania z filtra {name}', name=source.name), False
            except QueryError:
                pass
        return tasks.none(), '', True
    return tasks, t('Zadania we wszystkich przestrzeniach Workspace'), False


def gadget_data(request, gadget, tasks, spaces, scope):
    data = {'gadget': gadget, 'unavailable': False}
    if gadget.kind != DashboardGadget.Kind.PROGRESS and not module_enabled(request.workplace, 'spaces'):
        return data | {'unavailable': True}
    caption = t('Zadania we wszystkich przestrzeniach Workspace')
    if gadget.space_id:
        if gadget.space_id not in spaces:
            data['unavailable'] = True
            return data
        tasks = tasks.filter(work_item__space_id=gadget.space_id)
        caption = t('Zadania w przestrzeni {name}', name=gadget.space.name)
    else:
        tasks, caption, unavailable = scope
        if unavailable:
            data['unavailable'] = True
            return data
    tasks = tasks.filter(parent__isnull=True)
    if gadget.assignee == 'me':
        tasks = tasks.filter(assignee=request.user)
        caption += t(' · Przypisane do oglądającego')
    elif gadget.assignee == 'unassigned':
        tasks = tasks.filter(assignee__isnull=True)
        caption += t(' · Bez wykonawcy')
    data['caption'] = caption
    if gadget.kind == DashboardGadget.Kind.PRIORITIES:
        counts = dict(tasks.exclude(status='closed').order_by().values('priority').annotate(count=Count('pk'))
                      .values_list('priority', 'count'))
        data['priorities'] = [{'key': key, 'label': label, 'count': counts.get(key, 0)}
                              for key, label in reversed(SpaceTask.PRIORITY_CHOICES)]
        return data
    entry = GADGET_BY_KIND.get(gadget.kind, {})
    if presentation := entry.get('presentation'):
        data.update(presentation=presentation, empty=entry['empty'])
        if 'unit' in entry:
            data['unit'] = entry['unit']
        if gadget.kind in (DashboardGadget.Kind.UPCOMING, DashboardGadget.Kind.OVERDUE):
            data['items'] = deadline_items(request, tasks.exclude(status='closed'), gadget.kind)
        else:
            data.update(extra_gadget_data(request, gadget.kind, tasks))
        if presentation == 'series':
            data['series_max'] = max((max(row['created'], row['closed']) for row in data['series']), default=0)
        return data
    counts = dict(tasks.order_by().values('status').annotate(count=Count('pk')).values_list('status', 'count'))
    total = sum(counts.values())
    closed = counts.get('closed', 0)
    data.update({
        'count': total, 'closed_count': closed, 'percent': round(100 * closed / total) if total else 0,
        'statuses': [{'key': key, 'label': label, 'count': counts.get(key, 0)} for key, label in SpaceTask.STATUS_CHOICES],
    })
    return data


def deadline_items(request, tasks, kind):
    today = timezone.localdate()
    zone = timezone.get_current_timezone()
    start = timezone.make_aware(datetime.combine(today, time.min), zone)
    if kind == DashboardGadget.Kind.UPCOMING:
        end = timezone.make_aware(datetime.combine(today + timedelta(days=7), time.min), zone)
        tasks = tasks.filter(due_at__gte=start, due_at__lt=end)
    else:
        tasks = tasks.filter(due_at__lt=start)
    return [
        {'key': task.work_item.key, 'title': task.title, 'space': task.work_item.space.name,
         'due': timezone.localdate(task.due_at, zone), 'url': task_url(request, task)}
        for task in tasks.select_related('work_item__space').order_by('due_at', 'pk')[:5]
    ]


def dashboard_gadgets(request, dashboard, gadgets):
    """Resolve explicit spaces separately from the scope inherited by other gadgets."""
    if not gadgets:
        return []
    tasks = visible_to(SpaceTask.objects.filter(
        space__user=workspace_owner(request), space__workplace=request.workplace,
    ), request.user)
    overrides = {gadget.space_id for gadget in gadgets if gadget.space_id}
    spaces = set()
    if overrides:
        spaces = set(visible_spaces(request).filter(pk__in=overrides).order_by().values_list('pk', flat=True))
    scope = dashboard_data_scope(request, dashboard, tasks) if any(not gadget.space_id for gadget in gadgets) else None
    return [gadget_data(request, gadget, tasks, spaces, scope) for gadget in gadgets]


def detail_context(request, dashboard):
    decorate_dashboard(request, dashboard)
    columns = [[] for _ in range(dashboard.column_count)]
    gadgets = list(dashboard.gadgets.select_related('space'))
    dashboard.gadget_count = len(gadgets)
    grid = resolved_widgets(dashboard, gadgets)
    grid_by_id = {widget['id']: widget for widget in grid}
    for data in dashboard_gadgets(request, dashboard, gadgets):
        gadget = data['gadget']
        decorate_gadget(request, gadget)
        gadget.grid = grid_by_id[str(gadget.pk)]
        columns[min(gadget.column, dashboard.column_count - 1)].append(data)
    data_by_id = {str(data['gadget'].pk): data for column in columns for data in column}
    return {'dashboard': dashboard, 'columns': columns, 'dashboards_url': app_url(request),
            'grid_gadgets': [data_by_id[widget['id']] for widget in grid],
            'grid_widgets': grid, 'gadget_count': len(gadgets), 'max_gadgets': MAX_GADGETS,
            'gadget_catalog': GADGET_CATALOG if dashboard.can_edit else [],
            'layout_choices': Dashboard.Layout.choices,
            'delete_confirmation_url': app_url(request, f'{dashboard.slug}/delete/confirm/'),
            'add_gadget_url': app_url(request, f'{dashboard.slug}/gadgets/add/'),
            'arrange_url': app_url(request, f'{dashboard.slug}/arrange/')}
