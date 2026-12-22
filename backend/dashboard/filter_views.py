from copy import copy
from urllib.parse import urlencode, urlsplit

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied
from core.i18n import t
from core.list_window import window_page, window_payload
from django.db import transaction
from django.db.models import Q
from django.http import Http404, JsonResponse, QueryDict
from django.shortcuts import get_object_or_404, redirect
from core.frontend import render
from django.template.loader import render_to_string
from django.views.decorators.http import require_GET, require_POST, require_http_methods

from spaces.services import visible_items
from spaces.models import SpaceTask
from spaces.views import decorate_items
from workplaces.policy import read_only
from workplaces.services import workplace_settings_url, workspace_owner
from workplaces.sharing import encode_sharing_settings_query, revoke_resource_links, sharing_url
from .directory_toolbar import DIRECTORY_SORTS, directory_toolbar
from .filter_forms import BasicTaskSearchForm, SavedTaskFilterForm, FilterSettingsForm
from .filter_search import (
    BASIC_SORTS, QUICK_SEARCH_LIMIT, Compiler, QueryError, apply_query, basic_query, compose_quick_search, parse_query,
)
from .filters import (
    can_edit_filter_query, can_manage_filter, decorate_filter, filter_settings_directory_filters, filter_settings_query,
    filter_settings_url, filter_url, visible_filters,
)
from .identifiers import lock_catalog_workspace
from .models import SavedTaskFilter, SavedTaskFilterMembership
from .recent import remember_view


def get_filter(request, pk, editable=False, lock=False):
    queryset = visible_filters(request)
    if lock:
        queryset = SavedTaskFilter.objects.filter(pk__in=queryset.values('pk')).select_for_update()
    item = get_object_or_404(queryset, pk=pk)
    if editable and not can_manage_filter(request, item):
        raise PermissionDenied
    return decorate_filter(request, item)


def directory_url(request, query=None):
    query = request.GET if query is None else query
    tab = query.get('tab', 'mine')
    params = {'tab': tab if tab in {'favorites', 'mine', 'shared', 'all'} else 'mine'}
    params.update(filter_settings_query(query))
    return filter_url(request) + '?' + urlencode(params)


def catalog_context(request, default_tab='all', *, settings_directory=False):
    tab = 'all' if settings_directory else request.GET.get('tab', default_tab)
    if tab not in {'favorites', 'mine', 'shared', 'all'}:
        tab = default_tab
    query = request.GET.get('q', '').strip()[:120]
    visibility = request.GET.get('filter_visibility', '')
    sort = request.GET.get('sort', 'name')
    if sort not in DIRECTORY_SORTS:
        sort = 'name'
    readonly = read_only(request)
    filters = visible_filters(request).select_related('created_by')
    if settings_directory:
        filters = filters.none() if readonly else filters.filter(
            Q(created_by=request.user)
            | Q(visibility=SavedTaskFilter.Visibility.SELECTED, _viewer_role=SavedTaskFilterMembership.Role.ADMIN),
        )
    elif tab == 'favorites':
        filters = filters.filter(favorited_by=request.user)
    elif tab == 'mine':
        filters = filters.filter(created_by=request.user)
    elif tab == 'shared':
        filters = filters.exclude(created_by=request.user)
    if query:
        filters = filters.filter(Q(name__icontains=query) | Q(description__icontains=query))
    if visibility in SavedTaskFilter.Visibility.values:
        filters = filters.filter(visibility=visibility)
    else:
        visibility = ''
    page = window_page(filters.order_by(*DIRECTORY_SORTS[sort][1]), request)
    rows = list(page.object_list)
    favorites = set(visible_filters(request).filter(favorited_by=request.user, pk__in=[row.pk for row in rows]).values_list('pk', flat=True))
    rows = [decorate_filter(request, row, favorites) for row in rows]
    context = {'filters': rows, 'page': page, 'directory_read_only': readonly,
               'tab': tab, 'query': query, 'filters_url': filter_url(request), 'search_url': filter_url(request, 'search/'),
               'visibility_filter': visibility, 'sort': sort,
               'list_url': request.get_full_path()}
    if settings_directory:
        context.update(settings_directory=True, sidebar_mode='settings', settings_category='filters',
                       filters_url=workplace_settings_url(request.workplace), list_url=filter_settings_url(request))
    context['directory_toolbar'] = directory_toolbar(
        context['filters_url'], {'q': query} | ({'section': 'filters'} if settings_directory else {'tab': tab}),
        visibility, SavedTaskFilter.Visibility.choices, sort, t('Widoczność filtrów'), t('Sortowanie filtrów'),
        visibility_param='filter_visibility',
    )
    return context


def search_context(request, item=None):
    source = request.GET.get('jql', item.query if item else '').strip()
    error = ''
    basic_submission = request.GET.get('basic') == '1'
    refine = request.GET.get('refine') == '1'
    quick = request.GET.get('q', '').strip() if not basic_submission else ''
    sort = request.GET.get('sort', '') if (item or refine) and not basic_submission else ''
    if sort not in BASIC_SORTS:
        sort = ''
    status = request.GET.get('result_status', '') if item or refine else ''
    if status not in dict(SpaceTask.STATUS_CHOICES):
        status = ''
    form = BasicTaskSearchForm(request.GET if basic_submission else None, request=request)
    if basic_submission:
        if form.is_valid():
            source = basic_query(form.cleaned_data)
        else:
            error = t('Popraw wybrane kryteria wyszukiwania.')
    items = visible_items(request)
    if status:
        items = items.filter(task__status=status)
    parsed = None
    try:
        if quick and (item or refine or 'jql' in request.GET):
            if len(quick) > QUICK_SEARCH_LIMIT:
                raise QueryError(t('Szukana fraza może mieć maksymalnie {max} znaków.', max=QUICK_SEARCH_LIMIT))
            if not item and not refine:
                # Older links to unsaved results supply the text alongside the query.
                source = compose_quick_search(parse_query(source), quick)
        items, parsed = apply_query(request, items, source, quick_search=quick if item or refine else '', sort=sort)
    except QueryError as exception:
        error = str(exception)
    if error:
        items = items.none()
    basic = parsed.basic() if parsed else None
    basic_available = basic_submission
    if basic is not None and not basic_submission:
        # Values written by hand may use names or text that the basic controls would change.
        normalized = BasicTaskSearchForm(basic, request=request)
        basic_available = normalized.is_valid() and all(
            normalized.cleaned_data[key] == value for key, value in basic.items()
        )
        if basic_available:
            form.initial.update(basic)
            # Keep the stage previews resolved for the spaces in the restored query.
            form.fields['status'] = normalized.fields['status']
    page = window_page(items, request)
    base = item.url if item else filter_url(request, 'search/')
    encoded = urlencode({'jql': source})
    changed = bool(item and source != item.query.strip())
    list_params = {'jql': source} if not item or changed else {}
    if item or not basic_available:
        if form.is_bound:
            form = BasicTaskSearchForm(request=request)
        default_sort = parsed.basic_sort() if parsed else None
        form.fields['sort'].choices = [('', BASIC_SORTS.get(default_sort, t('Z filtra'))), *(
            (value, label) for value, label in BASIC_SORTS.items() if value != default_sort
        )]
        form.fields['sort'].required = False
        form.initial.update(q=quick if item or refine else '', sort=sort if sort != default_sort else '')
        if refine and not item:
            list_params['refine'] = '1'
        if quick and (item or refine):
            list_params['q'] = quick
        if sort:
            list_params['sort'] = sort
        if status:
            list_params['result_status'] = status
    if page.number > 1:
        list_params['page'] = page.number
    params = request.GET.copy()
    params.pop('mode', None)
    decorated = decorate_items(request, page.object_list)
    if read_only(request):
        for row in decorated:
            row.editable = False
    return {'saved_filter': item, 'items': decorated, 'page': page,
            'search_form': form, 'jql': source, 'search_error': error,
            'result_status': status, 'result_status_choices': SpaceTask.STATUS_CHOICES,
            'active_search_filters': sum(bool(field.value()) for field in form if field.name not in {'q', 'sort'}),
            'basic_available': basic_available, 'changed': changed,
            'search_url': base, 'filters_url': filter_url(request),
            'list_url': base + ('?' + urlencode(list_params) if list_params else ''),
            'pagination': window_payload(request, page, base, parameters=params),
            'clear_url': base + '?jql=',
            'save_as_url': filter_url(request, 'new/') + '?' + encoded,
            'can_save': not error}


@login_required
@require_GET
def index(request):
    return render(request, 'dashboard/filters/index.html', catalog_context(request))


@login_required
@require_GET
def manage(request):
    target = directory_url(request)
    if getattr(request, '_react_api', False):
        return JsonResponse({'redirect': target})
    return redirect(target)


@login_required
@require_GET
def search(request, pk=None):
    item = get_filter(request, pk) if pk else None
    if item:
        remember_view(request, item)
    context = search_context(request, item)
    response = render(request, 'dashboard/filters/search.html', context)
    response['Cache-Control'] = 'private, no-store'
    return response


@login_required
@require_GET
def lookup(request):
    query = request.GET.get('q', '').strip()[:120]
    queryset = visible_filters(request).filter(
        Q(name__icontains=query) | Q(description__icontains=query),
    ).order_by('name', 'pk') if query else []
    page = window_page(queryset, request)
    pagination = window_payload(request, page)
    results = list(page)
    if getattr(request, '_react_api', False):
        rows = [decorate_filter(request, item, set()) for item in results]
        return JsonResponse({'results': [{'id': str(item.pk), 'name': item.name, 'url': item.url,
                                         'icon': item.ICON, 'color': item.color,
                                         'detail': item.get_visibility_display()} for item in rows],
                             'count': len(rows), 'pagination': pagination, 'has_more': page.has_next()})
    response = JsonResponse({
        'html': render_to_string('dashboard/filters/search_results.html', {
            'results': [decorate_filter(request, item, set()) for item in results],
            'pagination': pagination, 'has_more': page.has_next(),
        }),
        'count': len(results),
    })
    response['Cache-Control'] = 'private, no-store'
    return response


def mutation_response(request, url, saved=True):
    if request.headers.get('X-Filter-Modal') == 'true':
        return JsonResponse({'saved': saved, 'url': url})
    return redirect(url)


def return_url(request, fallback=None, *, allow_settings_list=False):
    value = request.POST.get('return_to', '')
    base = filter_url(request)
    try:
        parts = urlsplit(value)
    except ValueError:
        return fallback or base
    if parts.scheme or parts.netloc:
        return fallback or base
    if allow_settings_list and parts.path == workplace_settings_url(request.workplace):
        query = QueryDict(parts.query)
        if query.get('section') == 'filters':
            return workplace_settings_url(request.workplace, urlencode({
                'section': 'filters', **filter_settings_query(query),
            }))
    if parts.path.startswith((base, '/filters/')):
        if parts.path in {base + 'manage/', '/filters/manage/'}:
            return directory_url(request, QueryDict(parts.query))
        return value
    return fallback or base


def settings_return_url(request, item, management):
    fallback = directory_url(request) if management else item.url
    value = request.POST.get('return_to') or request.GET.get('return_to', '')
    try:
        parts = urlsplit(value)
    except ValueError:
        return fallback
    if parts.scheme or parts.netloc:
        return fallback
    base = filter_url(request)
    if parts.path in {base, '/filters/', base + 'manage/', '/filters/manage/'}:
        return directory_url(request, QueryDict(parts.query))
    if parts.path in {item.url, f'/filters/{item.pk}/'}:
        return item.url + ('?' + parts.query if parts.query else '')
    return fallback


def render_settings(request, item, form, action, list_url, *, tab='main', status=200):
    base = filter_settings_url(request, item)
    sharing_query = encode_sharing_settings_query(filter_settings_directory_filters(request))
    links = [
        {'key': 'main', 'label': t('Ustawienia'), 'icon': 'settings', 'url': f'{base}#main'},
        {'key': 'members', 'label': t('Udostępnienia'), 'icon': 'users', 'external': True,
         'url': sharing_url(request.workplace, 'filters', item.pk, settings_query=sharing_query)},
        {'key': 'links', 'label': t('Linki do dołączenia'), 'icon': 'link', 'external': True,
         'url': sharing_url(request.workplace, 'filters', item.pk, view='links', settings_query=sharing_query)},
    ]
    response = render(request, 'dashboard/filters/form_page.html', {
        'modal': {'form': form, 'title': t('Ustawienia filtra'), 'action': action},
        'saved_filter': item, 'list_url': list_url, 'settings_url': base,
        'sidebar_mode': 'filter-settings', 'settings_category': 'filters', 'settings_parent_url': list_url,
        'filter_settings_sidebar': {'name': item.name, 'tab': tab, 'links': links},
    }, status=status)
    response['Cache-Control'] = 'private, no-store'
    return response


def settings_page(request, pk):
    if not pk.isascii() or not pk.isdecimal() or len(pk) > 19:
        raise Http404
    if read_only(request):
        raise PermissionDenied(t('Gość ma dostęp tylko do odczytu.'))
    item = get_filter(request, int(pk), editable=True)
    tab = 'members' if request.GET.get('tab') == 'members' else 'main'
    form = FilterSettingsForm(request=request, instance=item)
    params = urlencode({'return_to': 'settings', **filter_settings_query(request.GET)})
    action = filter_url(request, f'{item.pk}/edit/') + '?' + params
    return render_settings(request, item, form, action, filter_settings_url(request), tab=tab)


@login_required
@require_http_methods(['GET', 'HEAD', 'POST'])
def edit(request, pk=None, management=False):
    catalog = catalog_context(request, default_tab='mine') if management and pk is None else None
    if catalog is not None:
        catalog['list_url'] = directory_url(request)
    ajax = request.headers.get('X-Filter-Modal') == 'true'
    react = getattr(request, '_react_api', False)
    settings_submission = request.POST.get('settings_form') == '1'
    with transaction.atomic():
        if request.method == 'POST':
            lock_catalog_workspace(request.workplace.pk)
        item = get_filter(request, pk, editable=True, lock=request.method == 'POST') if pk is not None else None
        if item and request.method != 'POST' and not ajax:
            tab = 'members' if request.GET.get('section') == 'access' else 'main'
            return redirect(f'{filter_settings_url(request, item, tab, keep_filters=management)}#{tab}')
        from_settings = item and request.GET.get('return_to') == 'settings'
        list_url = None
        if item:
            list_url = filter_settings_url(request) if from_settings else settings_return_url(request, item, management)
        legacy = (request.method == 'POST' and not react and not settings_submission
                  and (not item or item.created_by_id == request.user.pk))
        form_type = SavedTaskFilterForm if legacy else FilterSettingsForm
        params = request.GET.copy()
        for name in ('mode', 'section'):
            params.pop(name, None)
        if item and not from_settings and 'return_to' in params:
            params['return_to'] = list_url
        action = request.path + ('?' + params.urlencode() if params else '')
        # Validation updates the draft instance, including on a failed save.
        form = form_type(request.POST if request.method == 'POST' else None, request=request,
                         instance=copy(item) if item else None,
                         initial={'query': request.GET.get('jql', item.query if item else '')})
        if request.method == 'POST' and form.is_valid():
            if item and form.cleaned_data.get('revision') != item.revision:
                form.add_error(None, t('Filtr został zmieniony w innym oknie. Otwórz go ponownie przed zapisem.'))
            else:
                saved = form.save(commit=False)
                if not item:
                    saved.owner = workspace_owner(request)
                    saved.workplace = request.workplace
                    saved.created_by = request.user
                saved.revision += 1
                saved.save()
                form.save_m2m()
                if saved.visibility != SavedTaskFilter.Visibility.SELECTED:
                    saved.shared_with.clear()
                if (item and item.visibility != SavedTaskFilter.Visibility.WORKSPACE
                        and saved.visibility == SavedTaskFilter.Visibility.WORKSPACE):
                    revoke_resource_links('filters', saved)
                if not item:
                    saved.favorited_by.add(request.user)
                if item:
                    if react:
                        from .filter_frontend import filter_form_payload, filter_team_payload
                        return JsonResponse({
                            'redirect': filter_settings_url(request, saved) + '#main' if from_settings else list_url,
                            'form': filter_form_payload(FilterSettingsForm(request=request, instance=saved)),
                            'filter_team': filter_team_payload(request, saved),
                        })
                    if settings_submission and not ajax:
                        return redirect(filter_settings_url(request, saved) + '#main')
                    return mutation_response(request, list_url if management else item.url)
                target = return_url(request, catalog['list_url']) if management else filter_url(request, f'{saved.pk}/')
                if react:
                    from .filter_frontend import modal_payload
                    return JsonResponse({'redirect': target, 'filter_modal': modal_payload(request, {
                        'list_url': target, 'modal': {'title': t('Ustawienia filtra'),
                            'action': filter_url(request, f'{saved.pk}/edit/'),
                            'form': FilterSettingsForm(request=request, instance=saved)},
                    })})
                return mutation_response(request, target)
    status = 400 if request.method == 'POST' else 200
    if item and not ajax:
        return render_settings(request, item, form, action, list_url, status=status)
    context = {'list_url': list_url} if item else (catalog if management else search_context(request))
    context['modal'] = {'form': form, 'title': t('Ustawienia filtra') if item else t('Utwórz filtr'), 'action': action}
    if ajax:
        return JsonResponse({'html': render_to_string('dashboard/filters/form.html', context, request=request)}, status=status)
    return render(request, 'dashboard/filters/index.html' if management else 'dashboard/filters/search.html', context, status=status)


@login_required
@require_POST
def save_query(request, pk):
    source = request.POST.get('jql', '').strip()
    with transaction.atomic():
        item = get_filter(request, pk, lock=True)
        if not can_edit_filter_query(request, item):
            raise PermissionDenied
        try:
            Compiler(request).expression(parse_query(source).expression)
        except QueryError as error:
            return JsonResponse({'error': str(error)}, status=400)
        if request.POST.get('revision') != str(item.revision):
            return JsonResponse({'error': t('Filtr został zmieniony w innym oknie. Odśwież go przed zapisem.')}, status=409)
        item.query = source
        item.revision += 1
        item.save(update_fields=['query', 'revision', 'updated_at'])
    return mutation_response(request, item.url)


@login_required
@require_POST
def favorite(request, pk):
    with transaction.atomic():
        item = get_filter(request, pk, lock=True)
        if item.favorite:
            item.favorited_by.remove(request.user)
        else:
            item.favorited_by.add(request.user)
    if request.headers.get('X-Filter-Navigation') == 'true':
        return JsonResponse({'saved': True})
    return mutation_response(request, return_url(request, item.url))


@login_required
@require_POST
def delete(request, pk):
    with transaction.atomic():
        item = get_filter(request, pk, editable=True, lock=True)
        if item.created_by_id != request.user.pk:
            raise PermissionDenied
        item.delete()
    messages.success(request, t('Filtr został usunięty.'))
    return mutation_response(request, return_url(request, filter_url(request, '?tab=mine'), allow_settings_list=True))
