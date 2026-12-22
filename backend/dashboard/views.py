import unicodedata
from urllib.parse import urlencode

from django.contrib.auth.decorators import login_required
from django.db.models import Case, IntegerField, Q, Value, When
from django.db.models.functions import Lower
from django.http import Http404, JsonResponse
from django.shortcuts import redirect
from core.i18n import lazy_t, t
from core.frontend import render
from core.list_window import PAGE_SIZE, window_page, window_payload, window_url
from django.template.loader import render_to_string
from django.urls import reverse
from django.utils import timezone
from django.utils.formats import date_format
from django.views.decorators.http import require_GET, require_POST, require_safe

from accounts.avatar import account_avatar
from documents.access import visible_libraries, writable_libraries
from documents.folder_stats import set_folder_summaries
from documents.models import Document, DocumentLibrary, Folder, WorkspaceDocument
from planner.models import CalendarEvent
from spaces.avatars import space_avatar
from workplaces.services import scoped_workplace_app_path, workplace_settings_url, workplaces_for_user, workspace_owner
from workplaces.templatetags.workplace_avatar import workplace_avatar
from .pulpit_views import default as default_pulpit
from .for_you import for_you_context
from .recent import recent_views
from .notification_service import DASHBOARD_NOTIFICATION_LIMIT, _dashboard_notifications
from .notification_service import (
    change_notification_state, notification_filters, notification_page, notification_sources, notification_summary,
)


GLOBAL_SEARCH_QUERY_LIMIT = 120
GLOBAL_SEARCH_GROUP_LIMIT = PAGE_SIZE
GLOBAL_SEARCH_RECENT_LIMIT = 8

SETTINGS_SORTS = {
    'spaces': {'name_asc': (lazy_t('Nazwa A–Z'), Lower('name').asc()),
               'name_desc': (lazy_t('Nazwa Z–A'), Lower('name').desc()),
               'key_asc': (lazy_t('Klucz A–Z'), Lower('key').asc()),
               'key_desc': (lazy_t('Klucz Z–A'), Lower('key').desc())},
    'drives': {'name_asc': (lazy_t('Nazwa A–Z'), Lower('name').asc()),
               'name_desc': (lazy_t('Nazwa Z–A'), Lower('name').desc()),
               'updated_desc': (lazy_t('Ostatnio zmodyfikowane'), '-updated_at'),
               'updated_asc': (lazy_t('Najdawniej zmodyfikowane'), 'updated_at')},
}


def _settings_directory_controls(request, category, query, filter_parameter, filter_choices):
    from core.list_window import directory_query_choices

    sorts = SETTINGS_SORTS[category]
    sort = request.GET.get('sort', '')
    sort = sort if sort in sorts else 'name_asc'
    active_filter = request.GET.get(filter_parameter, '')
    if active_filter not in dict(filter_choices):
        active_filter = ''
    params = {'section': category, 'q': query, filter_parameter: active_filter,
              'sort': sort if sort != 'name_asc' else ''}

    def option_url(**changes):
        return workplace_settings_url(request.workplace, urlencode({
            key: value for key, value in {**params, **changes}.items() if value
        }))

    label, order = sorts[sort]
    return active_filter, order, {
        'filter': {
            'label': t('Filtruj przestrzenie') if category == 'spaces' else t('Filtruj dyski'),
            'field': t('Rodzaj przestrzeni') if category == 'spaces' else t('Widoczność'),
            'active': bool(active_filter),
            'choices': directory_query_choices(
                [('', t('Wszystkie')), *filter_choices], active_filter,
                lambda value: option_url(**{filter_parameter: value}),
            ),
        },
        'sort': {
            'label': t('Sortowanie: {label}', label=label), 'current': label,
            'choices': directory_query_choices(
                [(key, choice[0]) for key, choice in sorts.items()], sort,
                lambda value: option_url(sort=value if value != 'name_asc' else ''),
            ),
        },
    }, {key: value for key, value in params.items() if value and key not in {'section', 'q'}}


def _normalized_search_text(value):
    normalized = unicodedata.normalize('NFKD', str(value or '').casefold())
    return ''.join(character for character in normalized if unicodedata.category(character) != 'Mn').strip()


def _search_url(base_url, **params):
    query_string = urlencode({key: value for key, value in params.items() if value not in (None, '')})
    return f'{base_url}?{query_string}' if query_string else base_url


def _workspace_app_url(workplace, app_label, suffix=''):
    if workplace is not None:
        return scoped_workplace_app_path(workplace, app_label, suffix=suffix)

    fallback_urls = {
        'calendar': reverse('planner:index'),
        'documents': reverse('documents:library'),
        'office': reverse('office:index'),
        'dashboards': reverse('pulpits:index'),
        'spaces': reverse('spaces:index'),
        'space': '/space/',
    }
    base_url = fallback_urls[app_label]
    return f'{base_url}{suffix.lstrip("/")}' if suffix else base_url


def _global_search_result(title, type_label, url, icon, meta='', eyebrow='', *, new_tab=False, avatar=None, catalog_icon=None):
    result = {
        'title': str(title or '').strip(),
        'type': type_label,
        'url': url,
        'icon': icon,
        'meta': str(meta or '').strip(),
        'eyebrow': str(eyebrow or '').strip(),
        'new_tab': new_tab,
    }
    if avatar is not None:
        result['avatar'] = avatar
    if catalog_icon is not None:
        result['catalog_icon'] = catalog_icon
    return result


def _global_search_group(key, label, icon, queryset, serializer, *, prepare=None):
    return {'key': key, 'label': label, 'icon': icon, 'source': queryset,
            'serialize': serializer, 'prepare': prepare}


def _search_page(request, groups):
    from workplaces.policy import module_enabled, module_for_path

    modules = {'space_tasks': 'spaces', 'tags': 'spaces', 'office-documents': 'office',
               'document-libraries': 'documents', 'document-folders': 'documents'}
    selected = request.GET.get('group', 'all')
    available = []
    counts = {}
    for group in groups:
        key = group['key']
        if not module_enabled(request.workplace, modules.get(key, key)):
            continue
        if key == 'navigation':
            group['source'] = [row for row in group['results']
                               if module_enabled(request.workplace, module_for_path(row['url']))]
            count = len(group['source'])
        else:
            count = group['source'].count()
        if count:
            counts[key] = count
            if selected in ('all', key):
                available.append(group)

    # Concatenate in group order, slicing only sources that overlap this page.
    page = window_page(range(sum(counts[group['key']] for group in available)), request)
    first, end = max(page.start_index() - 1, 0), page.end_index()
    result = []
    offset = 0
    for group in available:
        key = group['key']
        count = counts[key]
        start, stop = max(first - offset, 0), min(end - offset, count)
        offset += count
        if stop <= start:
            continue
        rows = list(group['source'][start:stop])
        if group.get('prepare'):
            group['prepare'](rows)
        result.append({'key': key, 'label': group['label'], 'icon': group['icon'],
                       'results': rows if key == 'navigation' else [group['serialize'](row) for row in rows],
                       'has_more': stop < count, 'count': count})
    return {'groups': result, 'counts': counts, 'total': sum(counts.values()),
            'truncated': page.has_next(), 'pagination': window_payload(request, page)}


def _ranked_search_queryset(queryset, field_name, query, *, key_fields=()):
    exact = Q(**{f'{field_name}__iexact': query})
    prefix = Q(**{f'{field_name}__istartswith': query})
    fragment = Q(**{f'{field_name}__icontains': query})
    ranks = []
    key_exact = Q()
    for key_field in key_fields:
        key_exact |= Q(**{f'{key_field}__iexact': query})
        prefix |= Q(**{f'{key_field}__istartswith': query})
        fragment |= Q(**{f'{key_field}__icontains': query})
    if key_fields:
        ranks.append(When(key_exact, then=Value(0)))
    offset = len(ranks)
    ranks.extend([
        When(exact, then=Value(offset)),
        When(prefix, then=Value(offset + 1)),
        When(fragment, then=Value(offset + 2)),
    ])
    return queryset.annotate(
        _global_search_rank=Case(
            *ranks,
            default=Value(offset + 3),
            output_field=IntegerField(),
        )
    )


def _navigation_search_results(query, workplace):
    tasks_url = _workspace_app_url(workplace, 'filters', 'search/')
    calendar_url = _workspace_app_url(workplace, 'calendar')
    entries = (
        (t('Dla ciebie'), t('Twoje zadania, ulubione i ostatnia praca'), scoped_workplace_app_path(workplace, 'for-you') if workplace else reverse('for_you'), 'user-round-check', t('dla ciebie for you przypisane ostatnie')),
        ('Dashboard', t('Strona główna i podsumowanie'), reverse('home'), 'layout-dashboard', t('dashboard start podsumowanie')),
        (t('Pulpity'), t('Własne pulpity i gadżety zespołu'), _workspace_app_url(workplace, 'dashboards'), 'layout-dashboard', t('pulpity dashboard gadzety')),
        (t('Moje zadania'), t('Zadania przypisane do Ciebie'), _search_url(tasks_url, basic='1', sort='created_desc', assignee='me'), 'user-round-check', t('tasks moje zadania')),
        (t('Wszystkie zadania'), t('Wyszukiwanie zadań w Filtrach'), tasks_url, 'search', t('tasks lista wyszukaj zadania')),
        (t('Przestrzenie'), t('Przestrzenie w bieżącym Workspace'), _workspace_app_url(workplace, 'spaces'), 'folders', t('przestrzenie projekty kanban scrum')),
        (t('Kalendarz'), t('Wydarzenia i terminy'), calendar_url, 'calendar-days', t('wydarzenia terminy')),
        (t('Dysk'), t('Dyski, foldery i pliki'), _workspace_app_url(workplace, 'documents'), 'hard-drive', t('dysk dyski pliki foldery dokumenty biblioteka')),
        (t('Dokumenty'), t('Tworzenie, edycja i przechowywanie dokumentów'), _workspace_app_url(workplace, 'office'), 'file-text', t('dokumenty edytor tekst pisanie')),
        ('Workspace', t('Miejsca pracy i ich ustawienia'), reverse('workplaces:workplaces'), 'briefcase', t('miejsca pracy')),
        (t('Ustawienia Ancore'), t('Konfiguracja aplikacji'), workplace_settings_url(workplace), 'settings', t('preferencje konfiguracja')),
        (t('Profil użytkownika'), t('Dane konta i status'), reverse('profile'), 'circle-user-round', t('konto użytkownik')),
    )
    normalized_query = _normalized_search_text(query)
    results = []
    for title, meta, url, icon, keywords in entries:
        haystack = _normalized_search_text(f'{title} {meta} {keywords}')
        if normalized_query in haystack:
            results.append(_global_search_result(title, t('Nawigacja'), url, icon, meta))
    return results


def _recent_search_results(request):
    """Resolve session IDs against today's Workspace and visibility rules."""
    workplace = getattr(request, 'workplace', None)
    if workplace is None:
        return []
    entries = recent_views(request)
    results = {}
    from spaces.models import Space, SpaceTask
    from spaces.services import visible_spaces, visible_items, task_url, space_url
    ids = [entry['identity'][3] for entry in entries if entry['identity'][2] == Space._meta.label_lower]
    for obj in visible_spaces(request).filter(pk__in=ids):
        results[(Space._meta.label_lower, obj.pk)] = _global_search_result(obj.name, t('Przestrzeń'), space_url(request, obj), 'layers', obj.key, avatar=space_avatar(obj))
    ids = [entry['identity'][3] for entry in entries if entry['identity'][2] == SpaceTask._meta.label_lower]
    for item in visible_items(request).filter(task_id__in=ids):
        results[(SpaceTask._meta.label_lower, item.task_id)] = _global_search_result(item.task.title, t('Podzadanie') if item.task.parent_id else t('Zadanie'), task_url(request, item.task), item.type_icon, f'{item.key} · {item.space.name}')
    return [results[tuple(entry['identity'][2:])] for entry in entries
            if tuple(entry['identity'][2:]) in results][:GLOBAL_SEARCH_RECENT_LIMIT]


@login_required
@require_GET
def global_search(request):
    query = (request.GET.get('q') or '').strip()[:GLOBAL_SEARCH_QUERY_LIMIT]
    if not query and request.GET.get('recent') == '1':
        recent = _recent_search_results(request)
        from workplaces.policy import module_enabled, module_for_path
        recent = [item for item in recent if module_enabled(request.workplace, module_for_path(item['url']))]
        response = JsonResponse({
            'query': '', 'recent': True, 'total': len(recent), 'truncated': False,
            'groups': [{'key': 'recent', 'label': t('Ostatnio oglądane'), 'icon': 'clock',
                        'results': recent, 'has_more': False}] if recent else [],
        })
        response['Cache-Control'] = 'no-store'
        return response
    if len(query) < 2:
        return JsonResponse({
            'query': query,
            'groups': [],
            'total': 0,
            'minimum_query_length': 2,
        })

    user = workspace_owner(request)
    workplace = getattr(request, 'workplace', None)
    calendar_url = _workspace_app_url(workplace, 'calendar')
    from tasks.tagging import visible_tags
    tag_queryset = visible_tags(request).select_related('space').filter(
        Q(name__icontains=query)
        | Q(description__icontains=query)
        | Q(code__icontains=query)
        | Q(owner_label__icontains=query)
        | Q(usage_notes__icontains=query)
        | Q(automation_rules__icontains=query)
        | Q(tag_notes__message__icontains=query)
    )
    event_queryset = CalendarEvent.objects.filter(user=user).filter(
        Q(title__icontains=query) | Q(description__icontains=query)
    )

    if workplace is not None:
        tag_queryset = tag_queryset.filter(workplace=workplace)
        event_queryset = event_queryset.filter(workplace=workplace)

    navigation_results = _navigation_search_results(query, workplace)
    groups = []
    if navigation_results:
        groups.append({
            'key': 'navigation',
            'label': t('Nawigacja'),
            'icon': 'compass',
            'results': navigation_results,
            'has_more': False,
        })

    from spaces.services import visible_items, visible_spaces, task_url, space_url
    groups.extend([
        _global_search_group('space_tasks', t('Zadania przestrzeni'), 'list-checks',
            _ranked_search_queryset(
                visible_items(request).filter(
                    Q(task__title__icontains=query) | Q(key__icontains=query) | Q(legacy_key__icontains=query)
                    | Q(task__description__icontains=query) | Q(task__activities__message__icontains=query)
                ).distinct(),
                'task__title', query, key_fields=('key', 'legacy_key'),
            ).order_by('_global_search_rank', '-task__created_at', '-pk'),
            lambda item: _global_search_result(item.task.title, t('Podzadanie') if item.task.parent_id else t('Zadanie'), task_url(request, item.task), item.type_icon, f'{item.key} · {item.space.name}')),
        _global_search_group('spaces', t('Przestrzenie'), 'layers',
            _ranked_search_queryset(
                visible_spaces(request).filter(Q(name__icontains=query) | Q(description__icontains=query) | Q(key__icontains=query)),
                'name', query, key_fields=('key',),
            ).order_by('_global_search_rank', 'name', 'pk'),
            lambda space: _global_search_result(space.name, t('Przestrzeń'), space_url(request, space), 'layers', space.key, avatar=space_avatar(space))),
    ])

    groups.extend((
        _global_search_group(
            'tags',
            t('Tagi'),
            'tag',
            _ranked_search_queryset(tag_queryset.distinct(), 'name', query).order_by('_global_search_rank', 'name', 'id'),
            lambda tag: _global_search_result(
                tag.name,
                'Tag',
                _search_url(_workspace_app_url(workplace, 'space', f'{tag.space.slug}/'), view='tags', q=tag.name),
                tag.icon or 'tag',
                ' · '.join(part for part in (tag.code, tag.get_category_display()) if part),
            ),
        ),
        _global_search_group(
            'calendar',
            t('Kalendarz'),
            'calendar-days',
            _ranked_search_queryset(event_queryset, 'title', query).order_by('_global_search_rank', 'start', 'id'),
            lambda event: _global_search_result(
                event.title,
                t('Wydarzenie'),
                _search_url(calendar_url, event=event.id, date=timezone.localtime(event.start).date().isoformat()),
                'calendar-clock',
                date_format(timezone.localtime(event.start), 'd.m.Y, H:i'),
            ),
        ),
        _global_search_group(
            'workplaces',
            'Workspace',
            'briefcase',
            workplaces_for_user(request.user).filter(
                Q(name__icontains=query)
                | Q(description__icontains=query)
                | Q(code__icontains=query)
            ).order_by('name', 'id'),
            lambda item: _global_search_result(
                item.name,
                'Workspace',
                reverse('workplaces:workplace-home', args=[item.slug]),
                'briefcase-business',
                ' · '.join(part for part in (item.code, item.description) if part),
                t('Bieżący') if workplace is not None and item.id == workplace.id else '',
                avatar=workplace_avatar(item),
            ),
        ),
    ))

    documents_url = _workspace_app_url(workplace, 'documents')
    office_url = _workspace_app_url(workplace, 'office')
    libraries = visible_libraries(workplace, user, request.user)
    folders = Folder.objects.filter(owner=user, workplace=workplace, library__in=libraries)
    files = Document.objects.filter(owner=user, workplace=workplace, library__in=libraries, deleted_at__isnull=True)

    def prepare_folders(items):
        # A match can contain files whose names do not match the query.
        rows = [{'kind': 'folder', 'item': item} for item in items]
        set_folder_summaries(rows, folders, files, library_scoped=True)

    groups.extend((
        _global_search_group(
            'office-documents', t('Dokumenty'), 'file-text',
            WorkspaceDocument.objects.filter(owner=user, workplace=workplace, deleted_at__isnull=True).filter(
                Q(title__icontains=query) | Q(filename__icontains=query)
            ),
            lambda item: _global_search_result(item.display_name, t('Dokument'),
                f'{office_url}{item.pk}/' + ('editor/' if item.has_full_editor else ('preview/' if item.kind == WorkspaceDocument.Kind.FILE else '')),
                'file-text', t('Dokumenty'), new_tab=item.has_full_editor,
                catalog_icon={'row_kind': 'document', 'variant': item.icon_variant}),
        ),
        _global_search_group(
            'document-libraries', t('Dyski'), 'hard-drive',
            libraries.filter(
                Q(name__icontains=query) | Q(description__icontains=query)
            ),
            lambda item: _global_search_result(item.name, t('Dysk'),
                _search_url(documents_url, library=item.pk), 'hard-drive', item.description,
                catalog_icon={'row_kind': 'library', 'color': item.color}),
        ),
        _global_search_group(
            'documents', t('Pliki'), 'files',
            files.filter(
                Q(title__icontains=query) | Q(filename__icontains=query)
                | Q(description__icontains=query)
            ).select_related('folder', 'library').distinct(),
            lambda item: _global_search_result(item.display_name, t('Plik'),
                f'{documents_url}{item.pk}/' + ('editor/' if item.office_type else 'preview/'), item.icon,
                ' / '.join(part for part in (item.library.name, item.folder.name if item.folder else '') if part),
                new_tab=bool(item.office_type),
                catalog_icon={'row_kind': 'document', 'variant': item.icon_variant}),
        ),
        _global_search_group(
            'document-folders', t('Foldery'), 'folder',
            folders.filter(name__icontains=query).select_related('library'),
            lambda item: _global_search_result(item.name, 'Folder',
                _search_url(documents_url, library=item.library_id, folder=item.pk), 'folder', item.library.name,
                catalog_icon={'row_kind': 'folder', 'color': item.color, 'has_files': item.has_files}),
            prepare=prepare_folders,
        ),
    ))
    page_data = _search_page(request, groups)
    if not getattr(request, '_react_api', False):
        page_data['pagination_html'] = render_to_string(
            'core/includes/pagination.html', {'pagination': page_data['pagination']},
        )
    response = JsonResponse({
        'query': query,
        **page_data,
        'workspace': workplace.name if workplace is not None else '',
    })
    response['Cache-Control'] = 'no-store'
    return response


@login_required
@require_safe
def settings(request):
    if request.workplace is None:
        return redirect('register_workspace')
    if request.resolver_match.url_name == 'settings':
        return redirect(workplace_settings_url(request.workplace, request.META.get('QUERY_STRING', '')))

    from spaces.frontend import space_payload
    from spaces.models import Space
    from spaces.services import app_url, decorate_directory_spaces, manageable_spaces, space_settings_url, space_url, visible_spaces
    from workplaces.policy import module_enabled, read_only

    category = request.GET.get('section')
    spaces_enabled = module_enabled(request.workplace, 'spaces')
    pulpits_enabled = module_enabled(request.workplace, 'dashboards')
    filters_enabled = module_enabled(request.workplace, 'filters')
    drives_enabled = module_enabled(request.workplace, 'documents')
    if category == 'filters':
        from .filter_views import catalog_context, settings_page

        if not filters_enabled:
            raise Http404(t('Ten moduł jest wyłączony w Workspace.'))
        if 'filter' in request.GET:
            return settings_page(request, request.GET['filter'])
        return render(request, 'dashboard/filters/index.html', catalog_context(request, settings_directory=True))
    if category == 'pulpits':
        from .pulpit_views import index_context, settings_page

        if not pulpits_enabled:
            raise Http404(t('Ten moduł jest wyłączony w Workspace.'))
        if 'pulpit' in request.GET:
            return settings_page(request, request.GET['pulpit'])
        return render(request, 'dashboard/pulpits/index.html', index_context(request, settings_directory=True))
    if category == 'spaces' and 'space' in request.GET:
        from spaces.views import settings_page

        return settings_page(request, request.GET['space'])

    if category == 'drives' and not drives_enabled:
        raise Http404(t('Ten moduł jest wyłączony w Workspace.'))
    if category == 'drives' and 'drive' in request.GET:
        from documents.views import library_settings

        return library_settings(request, request.GET['drive'])

    category = category if category in {'spaces', 'drives'} else 'all'
    can_write = spaces_enabled and not read_only(request)
    query = request.GET.get('q', '').strip()[:120] if category != 'all' else ''
    toolbar_options = None
    toolbar_params = {}
    space_create_params = {'return_to': 'settings'}
    spaces_page = None
    if category == 'spaces':
        kind, order, toolbar_options, toolbar_params = _settings_directory_controls(
            request, category, query, 'kind', Space._meta.get_field('kind').choices,
        )
        spaces = visible_spaces(request).order_by(order, 'pk')
        if not spaces_enabled:
            spaces = spaces.none()
        if query:
            spaces = spaces.filter(Q(name__icontains=query) | Q(key__icontains=query) | Q(description__icontains=query))
        if kind:
            spaces = spaces.filter(kind=kind)
        spaces_page = window_page(spaces, request)
        spaces_page.object_list = decorate_directory_spaces(request, spaces_page.object_list)
        space_create_params.update(toolbar_params)
        if query:
            space_create_params['q'] = query
        if spaces_page.number > 1:
            space_create_params['page'] = spaces_page.number
    settings_spaces = []
    delete_suffix = 'delete/'
    if len(space_create_params) > 1:
        delete_suffix += '?' + urlencode(space_create_params)
    for space in spaces_page or []:
        row = space_payload(space)
        can_manage = can_write and row['can_manage']
        url = space_settings_url(request, space)
        settings_spaces.append({
            **{key: row[key] for key in (
                'id', 'name', 'avatar', 'visibility_label', 'key', 'description',
                'kind_label', 'template_label', 'item_count',
            )},
            'url': url, 'can_manage': can_manage,
            'edit_url': url if can_manage else '',
            'delete_url': space_url(request, space, delete_suffix) if can_manage else '',
        })
    drives_page = None
    settings_drives = []
    if category == 'drives':
        from documents.frontend import dates
        from documents.views import library_settings_url

        visibility, order, toolbar_options, toolbar_params = _settings_directory_controls(
            request, category, query, 'visibility', DocumentLibrary.Visibility.choices,
        )
        owner = workspace_owner(request)
        drives = visible_libraries(request.workplace, owner, request.user).select_related('space').annotate(
            effective_visibility=Case(
                When(space__isnull=True, then='visibility'),
                When(space__visibility='private', then=Value(DocumentLibrary.Visibility.PRIVATE)),
                default=Value(DocumentLibrary.Visibility.WORKSPACE),
            ),
        ).order_by(order, 'pk')
        if visibility:
            drives = drives.filter(effective_visibility=visibility)
        if query:
            drives = drives.filter(Q(name__icontains=query) | Q(key__icontains=query) | Q(description__icontains=query))
        drives_page = window_page(drives, request)
        items = list(drives_page)
        writable_ids = set(writable_libraries(request.workplace, owner, request.user).filter(
            pk__in=[drive.pk for drive in items if not drive.space_id],
        ).values_list('pk', flat=True))
        manageable_space_ids = set()
        if not read_only(request):
            manageable_space_ids = set(manageable_spaces(request).filter(
                pk__in=[drive.space_id for drive in items if drive.space_id],
            ).values_list('pk', flat=True))
        page = drives_page.number if drives_page.number > 1 else None
        delete_query = urlencode({'return_to': 'settings', **toolbar_params, **({'q': query} if query else {}),
                                  **({'page': page} if page else {})})
        documents_url = scoped_workplace_app_path(request.workplace, 'documents')
        visibility_labels = dict(DocumentLibrary.Visibility.choices)
        for drive in items:
            edit_url = delete_url = ''
            if drive.pk in writable_ids:
                edit_url = library_settings_url(request, drive.pk, q=query, page=page, **toolbar_params)
                delete_url = f'{documents_url}libraries/{drive.pk}/delete/?{delete_query}'
            elif drive.space_id in manageable_space_ids:
                edit_url = space_settings_url(request, drive.space)
            settings_drives.append({
                'id': drive.pk, 'name': drive.name, 'key': drive.key, 'color': drive.color,
                'description': drive.description, 'space_linked': bool(drive.space_id),
                'visibility_label': visibility_labels.get(drive.effective_visibility, drive.effective_visibility),
                **dates(drive.updated_at),
                'url': edit_url or _search_url(documents_url, library=drive.pk),
                'edit_url': edit_url, 'delete_url': delete_url,
            })
    return render(request, 'dashboard/settings.html', {
        'current_account_avatar': account_avatar(request.user),
        'settings_category': category,
        'settings_title': {'spaces': t('Przestrzenie'), 'drives': t('Dyski')}.get(category, t('Ustawienia')),
        'settings_query': query,
        'settings_toolbar': toolbar_options,
        'settings_toolbar_params': toolbar_params,
        'settings_spaces_enabled': spaces_enabled,
        'settings_pulpits_enabled': pulpits_enabled,
        'settings_filters_enabled': filters_enabled,
        'settings_drives_enabled': drives_enabled,
        'settings_spaces_url': workplace_settings_url(request.workplace, 'section=spaces'),
        'settings_pulpits_url': workplace_settings_url(request.workplace, 'section=pulpits'),
        'settings_filters_url': workplace_settings_url(request.workplace, 'section=filters'),
        'settings_drives_url': workplace_settings_url(request.workplace, 'section=drives'),
        'settings_create_url': app_url(request, 'create/?' + urlencode(space_create_params)) if can_write else '',
        'settings_spaces': settings_spaces,
        'settings_spaces_page': spaces_page,
        'settings_spaces_next': window_url(request, spaces_page) if spaces_page is not None else '',
        'settings_drives': settings_drives,
        'settings_drives_page': drives_page,
        'settings_drives_next': window_url(request, drives_page) if drives_page is not None else '',
    })


@login_required
@require_GET
def for_you(request):
    if getattr(request, 'workplace', None) is None:
        return redirect('workplaces:workplaces')
    response = render(request, 'dashboard/for_you.html', for_you_context(request))
    response['Cache-Control'] = 'no-store'
    return response


@login_required
@require_GET
def home(request):
    return default_pulpit(request)


@login_required
@require_GET
def notifications(request):
    is_panel_request = getattr(request, '_react_api', False) or (request.headers.get('X-Requested-With') == 'XMLHttpRequest'
                        and 'text/html' not in request.headers.get('Accept', ''))
    if request.GET.get('summary') != '1' and not is_panel_request:
        return redirect('home')
    sources = notification_sources(request.user)
    summary = notification_summary(request.user, sources=sources)
    if request.GET.get('summary') == '1':
        response = JsonResponse(summary)
        response['Cache-Control'] = 'no-store'
        return response
    try:
        context = notification_page(
            request.user, notification_filters(request.user, request.GET), request.GET.get('cursor', ''),
            number=request.GET.get('page'), sources=sources,
        )
    except ValueError as error:
        return JsonResponse({'error': str(error)}, status=400)
    context.update(summary)
    context.setdefault('workspace_unread_count', summary['unread_count'])
    if getattr(request, '_react_api', False):
        from .notification_frontend import notification_payload
        response = JsonResponse({**summary, **notification_payload(request.user, context)})
        response['Cache-Control'] = 'no-store'
        return response
    page = window_page(range(context['dashboard_notification_count']), request, parameters={'page': context['page']})
    context['notification_pagination'] = window_payload(request, page, parameters=context['notification_filters'])
    response = JsonResponse({
        **summary,
        'count': len(context['dashboard_notifications']),
        'total': context['dashboard_notification_count'],
        'workspace_unread_count': context['workspace_unread_count'],
        'filtered_unread_count': context['filtered_unread_count'],
        'deletable_count': context['deletable_count'],
        'snapshot': context['snapshot'],
        'next_cursor': context['next_cursor'], 'page': context['page'],
        'html': render_to_string(
            'dashboard/includes/notification_list.html',
            context,
            request=request,
        ),
    })
    response['Cache-Control'] = 'no-store'
    return response


@login_required
@require_POST
def notification_action(request):
    try:
        change_notification_state(request.user, request.POST)
    except ValueError as error:
        return JsonResponse({'error': str(error)}, status=400)
    response = JsonResponse({'ok': True, **notification_summary(request.user)})
    response['Cache-Control'] = 'no-store'
    return response
