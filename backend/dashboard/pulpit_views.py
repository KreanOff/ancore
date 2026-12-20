import json
from urllib.parse import urlencode

from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied
from core.i18n import t
from core.banners import banner_response, banner_transaction
from core.list_window import window_page, window_payload, window_url
from django.db import transaction
from django.db.models import Count, Q
from django.http import Http404, JsonResponse
from django.shortcuts import get_object_or_404, redirect
from core.frontend import render
from django.template.loader import render_to_string
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET, require_POST, require_http_methods
from django.utils.http import url_has_allowed_host_and_scheme

from workplaces.models import SidebarFavorite
from workplaces.policy import module_enabled, read_only
from workplaces.services import scoped_workplace_app_path, workplace_role, workspace_owner
from workplaces.sharing import encode_sharing_settings_query, revoke_resource_links, sharing_url
from spaces.services import visible_spaces
from spaces.access import visible_to
from spaces.models import SpaceTask
from .gadget_catalog import GADGET_CATALOG
from .identifiers import lock_catalog_workspace
from .models import Dashboard, DashboardGadget, DashboardMembership, DefaultDashboardDismissal
from .pulpit_forms import DashboardAccessForm, DashboardForm, DashboardSettingsForm, GadgetForm
from .pulpits import (
    app_url, can_edit_dashboard, can_manage_dashboard, dashboard_directory_filters,
    dashboard_settings_filters, dashboard_settings_url, dashboard_url, decorate_dashboard, decorate_gadget,
    default_dashboard, detail_context, gadget_data, visible_dashboards,
)
from .recent import remember_view
from .directory_toolbar import DIRECTORY_SORTS, directory_toolbar
from .pulpit_grid import GRID_FIELDS, MAX_GADGETS, legacy_widgets, place_new_gadget, validate_widgets


def get_dashboard(request, pk, edit=False, lock=False, manage=False, creator=False):
    queryset = visible_dashboards(request)
    if lock:
        # Lock the base table, avoiding DISTINCT / M2M joins in FOR UPDATE.
        queryset = Dashboard.objects.filter(pk__in=queryset.values('pk')).select_for_update()
    lookup = {'pk': pk} if isinstance(pk, int) else {'slug': pk}
    dashboard = get_object_or_404(queryset, **lookup)
    if lock and not workplace_role(request.user, request.workplace):
        raise PermissionDenied
    if edit and not can_edit_dashboard(request, dashboard):
        raise PermissionDenied(t('Masz dostęp tylko do odczytu tego pulpitu.'))
    if manage and not can_manage_dashboard(request, dashboard):
        raise PermissionDenied(t('Ustawieniami i dostępem zarządza właściciel lub administrator pulpitu.'))
    if creator:
        if read_only(request):
            raise PermissionDenied(t('Gość ma dostęp tylko do odczytu.'))
        if dashboard.created_by_id != request.user.pk:
            raise PermissionDenied(t('Tylko właściciel może usunąć pulpit.'))
    return dashboard


def _dashboard_search(query):
    match = Q(name__icontains=query) | Q(description__icontains=query)
    if query.casefold() in t(Dashboard.DEFAULT_NAME).casefold():
        match |= Q(is_default=True, name=Dashboard.DEFAULT_NAME)
    return match


def index_context(request, *, settings_directory=False):
    query = request.GET.get('q', '').strip()[:120]
    visibility = request.GET.get('visibility', '')
    sort = request.GET.get('sort', 'name')
    if sort not in DIRECTORY_SORTS:
        sort = 'name'
    readonly = read_only(request)
    queryset = visible_dashboards(request).select_related('created_by').annotate(gadget_count=Count('gadgets', distinct=True))
    if settings_directory:
        queryset = queryset.none() if readonly else queryset.filter(
            Q(created_by=request.user)
            | Q(visibility=Dashboard.Visibility.SELECTED, _viewer_role=DashboardMembership.Role.ADMIN),
        )
    if query:
        queryset = queryset.filter(_dashboard_search(query))
    if visibility in Dashboard.Visibility.values:
        queryset = queryset.filter(visibility=visibility)
    else:
        visibility = ''
    page = window_page(queryset.order_by(*DIRECTORY_SORTS[sort][1]), request)
    rows = [decorate_dashboard(request, row) for row in page]
    directory_filters = {key: value for key, value in {
        'q': query, 'visibility': visibility, 'sort': sort if request.GET.get('sort') else '',
    }.items() if value}
    for row in rows:
        if not row.can_delete:
            continue
        if settings_directory:
            row.delete_url = _settings_form_action(request, row, 'delete/', from_settings=True)
        elif directory_filters:
            row.delete_url += '?' + urlencode({'return_to': 'directory', **directory_filters})
    base = request.path if settings_directory else app_url(request)
    context = {'dashboards': rows, 'page': page, 'pulpits_directory_mode': True, 'query': query, 'dashboards_url': base,
            'directory_read_only': readonly, 'sort': sort,
            'visibility_filter': visibility, 'visibility_choices': Dashboard.Visibility.choices,
            'create_url': '' if settings_directory else app_url(request, 'create/'),
            'previous_url': window_url(request, page, base, number=page.number - 1) if page.has_previous() else '', 'next_url': window_url(request, page, base)}
    if settings_directory:
        context.update(settings_directory=True, sidebar_mode='settings', settings_category='pulpits')
    params = {'q': query} | ({'section': 'pulpits'} if settings_directory else {})
    context['directory_toolbar'] = directory_toolbar(
        base, params, visibility, Dashboard.Visibility.choices, sort, t('Widoczność pulpitów'), t('Sortowanie pulpitów'),
    )
    return context


@login_required
@require_GET
def index(request):
    return render(request, 'dashboard/pulpits/index.html', index_context(request))


@login_required
@require_GET
def search(request):
    query = request.GET.get('q', '').strip()[:120]
    queryset = visible_dashboards(request).filter(
        _dashboard_search(query),
    ).order_by('name', 'pk') if query else []
    page = window_page(queryset, request)
    pagination = window_payload(request, page)
    results = list(page)
    has_more = page.has_next()
    for dashboard in results:
        dashboard.url = dashboard_url(request, dashboard)
    if getattr(request, '_react_api', False):
        return JsonResponse({'results': [{'id': str(item.pk), 'name': item.display_name, 'url': item.url,
                                         'icon': item.ICON, 'color': item.color,
                                         'detail': item.get_visibility_display()} for item in results],
                             'count': len(results), 'pagination': pagination, 'has_more': has_more})
    response = JsonResponse({
        'html': render_to_string('dashboard/pulpits/search_results.html', {'results': results, 'pagination': pagination, 'has_more': has_more}),
        'count': len(results),
    })
    response['Cache-Control'] = 'private, no-store'
    return response


def management_url(request, suffix=''):
    filters = dashboard_directory_filters(request)
    return app_url(request, 'manage/' + suffix if suffix else '') + ('?' + urlencode(filters) if filters else '')


@login_required
@require_GET
def manage(request):
    target = management_url(request)
    if getattr(request, '_react_api', False):
        return JsonResponse({'redirect': target})
    return redirect(target)


@login_required
@require_GET
def detail(request, pk):
    dashboard = get_dashboard(request, pk)
    if isinstance(pk, int):
        query = request.META.get('QUERY_STRING', '')
        return redirect(dashboard_url(request, dashboard) + ('?' + query if query else ''))
    remember_view(request, dashboard)
    return render(request, 'dashboard/pulpits/detail.html', detail_context(request, dashboard))


@login_required
@require_GET
def banner(request, pk):
    return banner_response(get_dashboard(request, pk))


@login_required
@require_GET
def default(request):
    if getattr(request, 'workplace', None) is None:
        return redirect('workplaces:workplaces')
    dashboard = default_dashboard(request)
    if dashboard is None:
        response = redirect(scoped_workplace_app_path(request.workplace, 'for-you'))
    else:
        response = render(request, 'dashboard/home.html', detail_context(request, dashboard))
    response['Cache-Control'] = 'no-store'
    return response


def editor_navigation_context(request, dashboard, section, management=False, from_settings=False):
    decorate_dashboard(request, dashboard)
    keep_filters = management or from_settings
    gadgets_suffix = f'{dashboard.slug}/gadgets/'
    sections = [
        {'key': 'gadgets', 'label': t('Gadżety i układ'), 'icon': 'layout-dashboard',
         'url': management_url(request, gadgets_suffix) if management else app_url(request, gadgets_suffix)},
        {'key': 'settings', 'label': t('Ustawienia'), 'icon': 'settings',
         'url': dashboard_settings_url(request, dashboard, keep_filters=keep_filters)},
        {'key': 'access', 'label': t('Udostępnienia'), 'icon': 'users',
         'url': dashboard_settings_url(request, dashboard, 'access', keep_filters=keep_filters)},
    ]
    for entry in sections:
        entry['active'] = entry['key'] == section
    parent_url = dashboard_settings_url(request, keep_filters=keep_filters)
    return_url = management_url(request) if management else dashboard.url
    if from_settings:
        return_url = parent_url
    context = {
        'dashboard': dashboard, 'pulpit_editor_navigation': sections,
        'section_title': next(entry['label'] for entry in sections if entry['active']),
        'editor_url': sections[0]['url'], 'access_url': sections[2]['url'], 'settings_url': sections[1]['url'],
        'return_url': return_url,
        'settings_return_url': return_url,
    }
    if section in {'settings', 'access'}:
        from .pulpit_sharing import payload, team_url
        sharing_query = encode_sharing_settings_query(dashboard_settings_filters(request, keep_filters=keep_filters))
        links = [
            {key: sections[1][key] for key in ('key', 'label', 'icon', 'url')},
            {'key': 'access', 'label': t('Udostępnienia'), 'icon': 'users', 'external': True,
             'url': sharing_url(request.workplace, 'dashboards', dashboard.pk, settings_query=sharing_query)},
            {'key': 'links', 'label': t('Linki do dołączenia'), 'icon': 'link', 'external': True,
             'url': sharing_url(request.workplace, 'dashboards', dashboard.pk, view='links', settings_query=sharing_query)},
        ]
        context.update({
            'sidebar_mode': 'pulpit-settings',
            'settings_category': 'pulpits',
            'settings_parent_url': parent_url,
            'pulpit_settings_sidebar': {'name': dashboard.display_name, 'tab': section, 'links': links},
            'settings_team': payload(request, dashboard),
            'team_url': team_url(request, dashboard),
        })
    return context


def editor_context(request, dashboard, management=False):
    context = detail_context(request, dashboard)
    context.update(editor_navigation_context(request, dashboard, 'gadgets', management))
    context.update({
        'editing_gadgets': True,
        'add_gadget_url': management_url(request, f'{dashboard.slug}/gadgets/add/') if management else context['add_gadget_url'],
        'gadget_count': dashboard.gadgets.count(), 'max_gadgets': MAX_GADGETS,
        'gadget_catalog': GADGET_CATALOG,
        'quick_add_url': management_url(request, f'{dashboard.slug}/gadgets/quick-add/') if management else app_url(request, f'{dashboard.slug}/gadgets/quick-add/'),
    })
    if management:
        for column in context['columns']:
            for data in column:
                gadget = data['gadget']
                gadget.edit_url = management_url(request, f'{dashboard.slug}/gadgets/{gadget.pk}/edit/')
                gadget.delete_url = management_url(request, f'{dashboard.slug}/gadgets/{gadget.pk}/delete/')
    return context


@login_required
@require_GET
def gadgets(request, pk, management=False):
    dashboard = get_dashboard(request, pk, edit=True)
    return render(request, 'dashboard/pulpits/gadgets.html', editor_context(request, dashboard, management))


def form_response(request, form, title, return_url, dashboard=None, gadget=False, status=200, management=False):
    modal = {'form': form, 'title': title, 'action': request.get_full_path(), 'return_url': return_url, 'gadget': gadget}
    if request.headers.get('X-Pulpit-Modal') == 'true':
        return JsonResponse({'html': render_to_string('dashboard/pulpits/form.html', {'modal': modal}, request=request)}, status=status)
    if gadget:
        context = editor_context(request, dashboard, management)
        template = 'dashboard/pulpits/gadgets.html'
    elif management:
        context = index_context(request)
        template = 'dashboard/pulpits/index.html'
    elif dashboard:
        context = detail_context(request, dashboard)
        template = 'dashboard/pulpits/detail.html'
    else:
        context = index_context(request)
        template = 'dashboard/pulpits/index.html'
    context['modal'] = modal
    context['return_url'] = return_url
    return render(request, template, context, status=status)


def saved_response(request, url, **extra):
    if getattr(request, '_react_api', False):
        return JsonResponse({'redirect': url, **extra})
    if request.headers.get('X-Pulpit-Modal') == 'true':
        return JsonResponse({'saved': True, 'url': url, **extra})
    return redirect(url)


@require_GET
def settings_page(request, slug):
    if not module_enabled(request.workplace, 'dashboards'):
        raise Http404(t('Ten moduł jest wyłączony w Workspace.'))
    if not slug:
        raise Http404
    if read_only(request):
        raise PermissionDenied(t('Gość ma dostęp tylko do odczytu.'))
    view = access if request.GET.get('tab') == 'access' else edit
    return view(request, slug, from_settings=True)


def _settings_form_action(request, dashboard, suffix, from_settings):
    if not from_settings or request.method == 'POST':
        return request.get_full_path()
    filters = dashboard_directory_filters(request)
    return app_url(request, f'{dashboard.slug}/{suffix}') + '?' + urlencode({'return_to': 'settings', **filters})


def _settings_save_url(request, dashboard, section, management, from_settings):
    if from_settings:
        return dashboard_settings_url(request, dashboard, section, keep_filters=True)
    if getattr(request, '_react_api', False) or request.headers.get('X-Pulpit-Modal') == 'true':
        return management_url(request) if management else dashboard_url(request, dashboard)
    suffix = f'{dashboard.slug}/' + ('access/' if section == 'access' else 'edit/')
    return management_url(request, suffix) if management else app_url(request, suffix)


@login_required
@require_http_methods(['GET', 'POST'])
def edit(request, pk=None, management=False, from_settings=False):
    with banner_transaction() as apply_banner:
        if request.method == 'POST':
            lock_catalog_workspace(request.workplace.pk)
        source = get_dashboard(request, pk, manage=True, lock=request.method == 'POST') if pk is not None else None
        item = source if source else Dashboard(owner=workspace_owner(request), workplace=request.workplace, created_by=request.user)
        editing_settings = source is not None
        from_settings = editing_settings and (from_settings or request.GET.get('return_to') == 'settings')
        form_type = DashboardSettingsForm if editing_settings else DashboardForm
        form = form_type(request.POST if request.method == 'POST' else None, request.FILES or None,
                         instance=item, request=request)
        previous_visibility = item.visibility
        if request.method == 'POST' and form.is_valid():
            dashboard = form.save(commit=False)
            apply_banner(dashboard, form)
            dashboard.revision += 1
            dashboard.save()
            form.save_m2m()
            if editing_settings and 'visibility' in request.POST and dashboard.visibility == Dashboard.Visibility.WORKSPACE:
                dashboard.shared_with.clear()
                if previous_visibility != Dashboard.Visibility.WORKSPACE:
                    revoke_resource_links('dashboards', dashboard)
            if not editing_settings:
                dashboard.favorited_by.add(request.user)
                return saved_response(request, management_url(request) if management else dashboard_url(request, dashboard))
            target = _settings_save_url(request, dashboard, 'settings', management, from_settings)
            if getattr(request, '_react_api', False):
                from .pulpit_frontend import pulpit_form_payload
                return JsonResponse({'redirect': target, 'form': pulpit_form_payload(
                    DashboardSettingsForm(instance=dashboard, request=request))})
            return saved_response(request, target)
        if source:
            return render(request, 'dashboard/pulpits/edit.html', {
                **editor_navigation_context(request, source, 'settings', management, from_settings),
                'form': form, 'action': _settings_form_action(request, source, 'edit/', from_settings),
            }, status=400 if request.method == 'POST' else 200)
        return form_response(request, form, t('Utwórz pulpit'),
                             management_url(request) if management else app_url(request),
                             status=400 if request.method == 'POST' else 200, management=management)


@login_required
@require_http_methods(['GET', 'POST'])
@transaction.atomic
def access(request, pk, management=False, from_settings=False):
    if request.method == 'POST':
        lock_catalog_workspace(request.workplace.pk)
    dashboard = get_dashboard(request, pk, manage=True, lock=request.method == 'POST')
    from_settings = from_settings or request.GET.get('return_to') == 'settings'
    # The legacy bulk form can replace administrators; keep it owner-only.
    if request.method == 'POST' and dashboard.created_by_id != request.user.pk:
        raise PermissionDenied
    form = DashboardAccessForm(request.POST if request.method == 'POST' else None, instance=dashboard, request=request)
    previous_visibility = dashboard.visibility
    if request.method == 'POST' and form.is_valid():
        dashboard = form.save(commit=False)
        dashboard.revision += 1
        dashboard.save()
        form.save_m2m()
        if previous_visibility != Dashboard.Visibility.WORKSPACE and dashboard.visibility == Dashboard.Visibility.WORKSPACE:
            revoke_resource_links('dashboards', dashboard)
        return saved_response(request, _settings_save_url(request, dashboard, 'access', management, from_settings))
    return render(request, 'dashboard/pulpits/edit.html', {
        **editor_navigation_context(request, dashboard, 'access', management, from_settings),
        'form': form, 'action': _settings_form_action(request, dashboard, 'access/', from_settings),
    }, status=400 if request.method == 'POST' else 200)


@login_required
@require_GET
@never_cache
def confirm_delete(request, pk):
    dashboard = get_dashboard(request, pk, creator=True)
    return render(request, 'dashboard/pulpits/delete.html', {
        'dashboard': dashboard,
        'action': app_url(request, f'{dashboard.slug}/delete/'),
        'return_url': dashboard_url(request, dashboard),
        'screen_style_kind': 'pulpit-detail',
    })


@login_required
@require_POST
@transaction.atomic
def delete(request, pk, management=False):
    lock_catalog_workspace(request.workplace.pk)
    dashboard = get_dashboard(request, pk, creator=True, lock=True)
    if dashboard.is_default:
        DefaultDashboardDismissal.objects.get_or_create(user=request.user, workplace=request.workplace)
        SidebarFavorite.objects.filter(
            user=request.user, workplace=request.workplace, item_key='dashboard',
        ).delete()
    dashboard_pk = dashboard.pk
    dashboard.delete()
    bases = dict.fromkeys(('/dashboards/', app_url(request)))
    invalidated_paths = [
        f'{base}{prefix}{identifier}/'
        for base in bases for prefix in ('', 'manage/')
        for identifier in [dashboard_pk, dashboard.slug]
    ]
    if dashboard.is_default:
        invalidated_paths.extend(f'{base}default/' for base in bases)
    if request.GET.get('return_to') == 'settings':
        target = dashboard_settings_url(request, keep_filters=True)
    elif request.GET.get('return_to') == 'directory':
        filters = dashboard_directory_filters(request)
        target = app_url(request) + ('?' + urlencode(filters) if filters else '')
    else:
        target = management_url(request) if management else app_url(request)
    return saved_response(request, target, invalidated_return_paths=invalidated_paths)


@login_required
@require_POST
@transaction.atomic
def favorite(request, pk):
    dashboard = get_dashboard(request, pk, lock=True)
    if dashboard.favorited_by.filter(pk=request.user.pk).exists():
        dashboard.favorited_by.remove(request.user)
    else:
        dashboard.favorited_by.add(request.user)
    if request.headers.get('X-Pulpit-Navigation') == 'true':
        return JsonResponse({'saved': True})
    return_url = request.POST.get('next', '')
    if return_url and url_has_allowed_host_and_scheme(return_url, allowed_hosts={request.get_host()}, require_https=request.is_secure()):
        return saved_response(request, return_url)
    target = dashboard_url(request, dashboard) if request.POST.get('detail') else app_url(request)
    if not request.POST.get('detail'):
        target += '?' + urlencode({'q': request.POST.get('q', '').strip()[:120]})
    return saved_response(request, target)


@login_required
@require_http_methods(['GET', 'POST'])
@transaction.atomic
def gadget_edit(request, pk, gadget_pk=None, management=False):
    dashboard = get_dashboard(request, pk, edit=True, lock=request.method == 'POST')
    gadget = get_object_or_404(dashboard.gadgets, pk=gadget_pk) if gadget_pk else DashboardGadget(dashboard=dashboard)
    form = GadgetForm(request.POST if request.method == 'POST' else None, instance=gadget, request=request)
    if request.method == 'POST' and form.is_valid():
        if not gadget_pk and dashboard.gadgets.count() >= MAX_GADGETS:
            form.add_error(None, t('Pulpit może zawierać maksymalnie {max} gadżety.', max=MAX_GADGETS))
        else:
            gadget = form.save(commit=False)
            if not gadget_pk:
                gadget.position = dashboard.gadgets.count()
                try:
                    place_new_gadget(dashboard, gadget)
                except ValueError as error:
                    form.add_error(None, str(error))
                    return form_response(request, form, t('Dodaj gadżet'),
                        management_url(request, f'{dashboard.slug}/gadgets/') if management else app_url(request, f'{dashboard.slug}/gadgets/'),
                        dashboard, True, status=400, management=management)
            gadget.save()
            dashboard.revision += 1
            dashboard.save(update_fields=['revision', 'updated_at'])
            return saved_response(request, management_url(request, f'{dashboard.slug}/gadgets/') if management else app_url(request, f'{dashboard.slug}/gadgets/'))
    return form_response(request, form, t('Edytuj gadżet') if gadget_pk else t('Dodaj gadżet'),
                         management_url(request, f'{dashboard.slug}/gadgets/') if management else app_url(request, f'{dashboard.slug}/gadgets/'), dashboard, True,
                         status=400 if request.method == 'POST' else 200, management=management)


@login_required
@require_POST
@transaction.atomic
def gadget_delete(request, pk, gadget_pk, management=False):
    dashboard = get_dashboard(request, pk, edit=True, lock=True)
    get_object_or_404(dashboard.gadgets, pk=gadget_pk).delete()
    dashboard.revision += 1
    dashboard.save(update_fields=['revision', 'updated_at'])
    return saved_response(request, management_url(request, f'{dashboard.slug}/gadgets/') if management else app_url(request, f'{dashboard.slug}/gadgets/'))


@login_required
@require_POST
@transaction.atomic
def gadget_quick_add(request, pk, management=False):
    """Add safe defaults without closing the catalog; guard concurrent editors."""
    dashboard = get_dashboard(request, pk, edit=True, lock=True)
    try:
        payload = json.loads(request.body)
        if not isinstance(payload, dict) or type(payload.get('revision')) is not int:
            raise ValueError
    except (ValueError, TypeError, UnicodeDecodeError):
        return JsonResponse({'error': t('Nieprawidłowe dane gadżetu.')}, status=400)
    if payload['revision'] != dashboard.revision:
        return JsonResponse({'error': t('Pulpit zmieniono w innym oknie. Odśwież stronę przed dodaniem gadżetu.')}, status=409)
    if dashboard.gadgets.count() >= MAX_GADGETS:
        return JsonResponse({'error': t('Pulpit może zawierać maksymalnie {max} gadżety.', max=MAX_GADGETS)}, status=400)
    form = GadgetForm({'kind': payload.get('kind'), 'title': '', 'assignee': 'all'},
                      request=request, instance=DashboardGadget(dashboard=dashboard))
    if not form.is_valid():
        return JsonResponse({'error': t('Wybierz dostępny rodzaj gadżetu.')}, status=400)
    # Balance new gadgets across the actual persisted columns.
    counts = [dashboard.gadgets.filter(column=column).count() for column in range(dashboard.column_count)]
    column = min(range(dashboard.column_count), key=counts.__getitem__)
    gadget = form.save(commit=False)
    gadget.column = column
    last = dashboard.gadgets.filter(column=column).order_by('-position').first()
    gadget.position = last.position + 1 if last else 0
    try:
        place_new_gadget(dashboard, gadget)
    except ValueError as error:
        return JsonResponse({'error': str(error)}, status=400)
    gadget.save()
    dashboard.revision += 1
    dashboard.save(update_fields=['revision', 'updated_at'])
    decorate_gadget(request, gadget)
    if management:
        gadget.edit_url = management_url(request, f'{dashboard.slug}/gadgets/{gadget.pk}/edit/')
        gadget.delete_url = management_url(request, f'{dashboard.slug}/gadgets/{gadget.pk}/delete/')
    tasks = visible_to(SpaceTask.objects.filter(space__user=workspace_owner(request), space__workplace=request.workplace), request.user)
    data = gadget_data(request, gadget, tasks, set(visible_spaces(request).values_list('pk', flat=True)))
    gadget.grid = {'id': str(gadget.pk), **{field: getattr(gadget, field) for field in GRID_FIELDS}}
    if getattr(request, '_react_api', False):
        from .pulpit_frontend import gadget_payload
        return JsonResponse({'saved': True, 'gadget': gadget_payload(data, editable=True),
                             'revision': dashboard.revision, 'column': column,
                             'gadget_count': dashboard.gadgets.count(), 'gadget_id': gadget.pk})
    html = render_to_string('dashboard/pulpits/gadget.html', {'data': data, 'editing_gadgets': True}, request=request)
    return JsonResponse({'saved': True, 'html': html, 'revision': dashboard.revision, 'column': column,
                         'gadget_count': dashboard.gadgets.count(), 'gadget_id': gadget.pk})


@login_required
@require_POST
@transaction.atomic
def arrange(request, pk):
    dashboard = get_dashboard(request, pk, edit=True, lock=True)
    try:
        payload = json.loads(request.body)
        if not isinstance(payload, dict) or type(payload.get('revision')) is not int or payload['revision'] < 0:
            raise ValueError
        if 'widgets' in payload:
            return arrange_grid(request, dashboard, payload)
        layout, columns, revision = payload['layout'], payload['columns'], payload['revision']
        if layout not in Dashboard.Layout.values or not isinstance(columns, list) or type(revision) is not int:
            raise ValueError
        count = 1 if layout == 'single' else 3 if layout == 'three' else 2
        if len(columns) != count or any(not isinstance(column, list) for column in columns):
            raise ValueError
        ids = [pk for column in columns for pk in column]
        if any(type(pk) is not int for pk in ids) or len(ids) != len(set(ids)) or set(ids) != set(dashboard.gadgets.values_list('pk', flat=True)):
            raise ValueError
    except (ValueError, KeyError, TypeError, UnicodeDecodeError):
        return JsonResponse({'error': t('Nieprawidłowy układ pulpitu.')}, status=400)
    if revision != dashboard.revision:
        return JsonResponse({'error': t('Pulpit zmieniono w innym oknie. Odśwież stronę przed kolejną zmianą.')}, status=409)
    rectangles = {widget['id']: widget for widget in legacy_widgets(layout, columns)}
    for column, gadgets in enumerate(columns):
        for position, gadget_pk in enumerate(gadgets):
            rectangle = rectangles[str(gadget_pk)]
            dashboard.gadgets.filter(pk=gadget_pk).update(column=column, position=position,
                **{field: rectangle[field] for field in GRID_FIELDS})
    dashboard.layout = layout
    dashboard.revision += 1
    dashboard.save(update_fields=['layout', 'revision', 'updated_at'])
    return JsonResponse({'saved': True, 'revision': dashboard.revision})


def arrange_grid(request, dashboard, payload):
    """Apply one complete draft while the caller holds the dashboard row lock."""
    if payload['revision'] != dashboard.revision:
        return JsonResponse({'error': t('Pulpit zmieniono w innym oknie. Odśwież stronę przed kolejną zmianą.')}, status=409)
    existing = {str(gadget.pk): gadget for gadget in dashboard.gadgets.all()}
    widgets = validate_widgets(payload['widgets'], existing)
    kept = []
    for position, widget in enumerate(widgets):
        gadget = existing.get(widget['id']) or DashboardGadget(dashboard=dashboard, kind=widget['kind'])
        for field in GRID_FIELDS:
            setattr(gadget, field, widget[field])
        # Keep the compatibility column API usable without affecting grid placement.
        gadget.column = min(dashboard.column_count - 1, widget['x'] * dashboard.column_count // 12)
        gadget.position = position
        gadget.save()
        kept.append(gadget.pk)
    dashboard.gadgets.exclude(pk__in=kept).delete()
    dashboard.revision += 1
    dashboard.save(update_fields=['revision', 'updated_at'])
    from .pulpit_frontend import detail_page
    return JsonResponse({'saved': True, 'revision': dashboard.revision,
                         'page': detail_page(request, editor_context(request, dashboard))})
