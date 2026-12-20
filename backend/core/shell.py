"""Explicit data contract for the React application shell and navigation."""
import json

from core.i18n import t
from django.conf import settings
from django.contrib.messages import get_messages
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.templatetags.static import static
from django.urls import reverse
from django.utils.translation import get_language

from accounts.avatar import account_avatar
from spaces.avatars import space_avatar
from workplaces.context_processors import current_workplace
from workplaces.navigation import sidebar_favorite_catalog, sidebar_favorite_is_active
from workplaces.templatetags.workplace_avatar import workplace_avatar
from workplaces.services import scoped_workplace_app_path


def build_id():
    manifest = json.loads((settings.BASE_DIR / 'static/frontend/manifest.json').read_text())
    # A language switch in a different tab also requires a fresh document.
    if get_language() == 'en':
        return f"{manifest['main']}:{manifest['english']}"
    return manifest['main']


def favorite_items(request, workplace):
    from workplaces.models import SidebarFavorite
    catalog = sidebar_favorite_catalog(workplace)
    keys = SidebarFavorite.objects.filter(user=request.user, workplace=workplace).values_list('item_key', flat=True)
    return [dict(catalog[key], is_active=sidebar_favorite_is_active(key, request)) for key in keys if key in catalog]


def shell_payload(request, context=None):
    from planner.sidebar import sidebar_url
    data = dict(context) if context and 'available_workplaces' in context else {**current_workplace(request), **(context or {})}
    workplace = request.workplace
    resolver = request.resolver_match
    app, view = resolver.app_name, resolver.url_name
    urls = data.get('workplace_app_urls', {})
    mode = data.get('sidebar_mode', 'workspace')
    if mode == 'pulpit-editor':
        mode = 'workspace'
    settings_category = data.get('settings_category', 'all')
    if mode != 'workspace-settings' and (data.get('workplaces_management_mode') or (app == 'workplaces' and view == 'workplaces')):
        mode = 'settings'
        settings_category = 'workspace'
    active_space = data.get('space')
    def space_row(item):
        return {'id': str(item.pk), 'name': item.name, 'url': item.url, 'avatar': space_avatar(item),
                'active': bool(active_space and active_space.pk == item.pk), 'favorite': bool(item.is_favorite),
                'favorite_url': item.favorite_url, 'settings_url': item.settings_url,
                'description': t('Przestrzeń {kind}', kind=item.get_kind_display().lower()), 'detail': item.get_management_display()}
    def pulpit_row(item):
        actions = [(t('Gadżety i układ'), 'layout-dashboard', 'gadgets_url')] if item.can_edit else []
        if item.can_manage:
            actions += [(t('Ustawienia'), 'settings', 'edit_url')]
        return {'id': str(item.pk), 'name': item.display_name, 'url': item.url, 'active': bool(item.is_current),
                'icon': item.ICON, 'color': item.color,
                'favorite': bool(item.is_favorite), 'favorite_url': item.favorite_url,
                'actions': [{'label': label, 'icon': icon, 'url': getattr(item, field)} for label, icon, field in actions]}
    def filter_row(item):
        return {'id': str(item.pk), 'name': item.name, 'url': item.url, 'active': bool(item.current),
                'icon': item.ICON, 'color': item.color,
                'favorite': bool(item.favorite), 'favorite_url': item.favorite_url,
                'actions': [{'label': t('Ustawienia filtra'), 'icon': 'settings', 'url': item.edit_url}] if item.editable else []}
    collections = []
    for key, label, icon, url_key, namespace, search, starred, recent, serializer in (
        ('pulpits', t('Pulpity'), 'layout-dashboard', 'dashboards', 'pulpits:index', 'search/', 'navigation_starred_dashboards', 'navigation_recent_dashboards', pulpit_row),
        ('spaces', t('Przestrzenie'), 'layers', 'spaces', 'spaces:index', 'search/', 'navigation_starred_spaces', 'navigation_recent_spaces', space_row),
        ('filters', t('Filtry'), 'filter', 'filters', 'filters:index', 'lookup/', 'navigation_starred_filters', 'navigation_recent_filters', filter_row),
    ):
        base = urls.get(url_key, reverse(namespace))
        collections.append({'key': key, 'label': label, 'icon': icon, 'url': base,
                            'directory_url': base + ('?tab=all' if key == 'filters' else ''), 'search_url': base + search,
                            'create_url': base + ('new/' if key == 'filters' else 'create/'),
                            'task_search_url': base + 'search/' if key == 'filters' else '',
                            'starred': [serializer(item) for item in data.get(starred, [])],
                            'recent': [serializer(item) for item in data.get(recent, [])]})
    catalog = sidebar_favorite_catalog(workplace)
    links = {key: {**item, 'is_active': sidebar_favorite_is_active(key, request)} for key, item in catalog.items()}
    from workplaces.policy import module_enabled, read_only
    links = {key: item for key, item in links.items() if module_enabled(workplace, item.get('app', ''))}
    collections = [item for item in collections if module_enabled(workplace, {'pulpits': 'dashboards'}.get(item['key'], item['key']))]
    for item in collections:
        if read_only(request):
            item['create_url'] = ''
            for row in item['starred'] + item['recent']:
                row['settings_url'] = ''
                row['actions'] = []
    workplaces_url = reverse('workplaces:workplaces')
    settings_back_url = None
    if mode == 'settings':
        settings_back_url = (links.get('spaces') or links['for-you'])['url']
    elif mode in {'space-settings', 'pulpit-settings', 'filter-settings', 'drive-settings', 'resource-sharing'}:
        settings_back_url = data['settings_parent_url']
    elif mode == 'workspace-settings':
        settings_back_url = data.get('settings_parent_url') or workplaces_url
    today_sidebar_url = ''
    if not data.get('disable_react_shell') and data.get('show_today_sidebar', True):
        # The React editor can return to the dashboard without remounting the shell.
        today_sidebar_url = sidebar_url(request, mode)
    return {
        'account_id': str(request.user.pk), 'workplace_id': str(workplace.pk) if workplace else '',
        'read_only': read_only(request), 'disabled_modules': workplace.disabled_modules if workplace else [],
        'mode': mode, 'settings_category': settings_category, 'url': request.get_full_path(),
        'sidebar_url': today_sidebar_url,
        'settings_back': {'url': settings_back_url, 'label': t('Wróć')} if settings_back_url else None,
        'space_settings': data.get('space_settings_sidebar'),
        'workspace_settings': data.get('workspace_settings_sidebar'),
        'pulpit_settings': data.get('pulpit_settings_sidebar'),
        'filter_settings': data.get('filter_settings_sidebar'),
        'drive_settings': data.get('drive_settings_sidebar'),
        'resource_sharing': data.get('resource_sharing_sidebar'),
        'navigation_url': scoped_workplace_app_path(workplace, 'api', 'v1/navigation/') if workplace else reverse('react-navigation'),
        'refresh_url': scoped_workplace_app_path(workplace, 'api', 'v1/shell/') if workplace else reverse('react-shell'), 'build_id': build_id(),
        'workplaces': [{'id': str(item.pk), 'name': item.name, 'avatar': workplace_avatar(item),
                        'switch_url': reverse('workplaces:switch', args=[item.pk])} for item in data['available_workplaces']],
        'profile': {'name': request.user.get_full_name() or request.user.username, 'avatar': account_avatar(request.user),
                    'url': reverse('profile'), 'active': resolver.view_name == 'profile'},
        'settings_url': data['settings_center_url'], 'settings_active': mode in {'settings', 'space-settings', 'pulpit-settings', 'workspace-settings', 'filter-settings', 'drive-settings'} or app == 'workplaces' or data.get('pulpits_management_mode', False),
        'workplaces_url': workplaces_url, 'links': links,
        'favorites': favorite_items(request, workplace) if workplace else [],
        'favorite_toggle_url': reverse('workplaces:toggle-sidebar-favorite', args=[workplace.pk]) if workplace else '',
        'favorite_reorder_url': reverse('workplaces:reorder-sidebar-favorites', args=[workplace.pk]) if workplace else '',
        'collections': collections, 'default_pulpit_url': data.get('default_dashboard_url', ''),
        'default_pulpit_icon': data.get('default_dashboard_icon', 'layout-dashboard'),
        'default_pulpit_color': data.get('default_dashboard_color'),
        'default_pulpit_active': bool(data.get('default_dashboard_is_current')),
        'filter_search_active': app in {'filters', 'workplace_filters'} and view == 'search',
        'editor': {'title': getattr(data.get('dashboard'), 'display_name', t('Edycja pulpitu')),
                   'return_url': data.get('return_url') or urls.get('dashboards', reverse('pulpits:index')),
                   'links': data.get('pulpit_editor_navigation', [])},
    }


def messages_payload(request):
    return [{'message': str(item), 'type': item.tags or 'info'} for item in get_messages(request)]


def stylesheet_url(name):
    path = settings.BASE_DIR / 'static/css' / name
    return f"{static('css/' + name)}?v={path.stat().st_mtime_ns}"


def page_styles(kind):
    if not kind:
        return []
    # Shared by the initial HTML and JSON navigation.
    names = ['components/documents.css', 'components/spaces.css', 'components/task-filters.css']
    if kind.startswith('pulpit') or kind == 'for-you':
        names += ['components/dashboard.css', 'components/pulpits.css']
    if kind.startswith('filter') or kind in {'form', 'workspace-form'}:
        names += ['components/pulpits.css']
    if kind == 'settings':
        names += ['components/settings.css']
    if kind in {'workspace-directory', 'workspace-form', 'form', 'drive-settings', 'resource-sharing'} or kind.startswith(('space-', 'pulpit', 'filter')):
        names += ['components/workplace-team.css']
    if kind.startswith(('document', 'office')):
        names += ['components/office.css']
    return [stylesheet_url(name) for name in names]


def navigation_response(request, page, context=None, status=200):
    page['styles'] = page_styles(page['type'])
    return JsonResponse({'page': page, 'shell': shell_payload(request, context),
                         'csrf_token': get_token(request), 'messages': messages_payload(request)}, status=status)
