from core.i18n import t
from core.frontend import pagination_payload
from django.templatetags.static import static
from django.urls import reverse
from django.utils.html import strip_tags

from accounts.avatar import account_avatar
from spaces.frontend import assignee_payload
from spaces.templatetags.space_ui import space_avatar
from workplaces.services import scoped_workplace_app_path, workplace_settings_url


def _space(space, request):
    return {'id': space.pk, 'name': space.name, 'key': space.key, 'kind': space.get_kind_display(),
            'avatar': space_avatar(space), 'url': scoped_workplace_app_path(request.workplace, 'space', f'{space.slug}/'),
            'count': getattr(space, 'item_count', 0), 'description': strip_tags(space.description)}


def _row(row, request):
    task = row['object'] if row['is_task'] else None
    result = {key: row.get(key) for key in ('title', 'url', 'location', 'icon', 'is_task', 'key', 'status_label', 'overdue')}
    for field in ('due_at', 'recent_at'):
        value = row.get(field)
        result[field] = value.isoformat() if value else None
    result['space'] = _space(row['space'], request) if row.get('space') else None
    if task:
        item = row['task_row']
        result['task'] = {
            'status': task.status, 'status_color': item['status_color'],
            'priority': task.priority, 'priority_label': task.get_priority_display(),
            'type_label': item['type_label'], 'type_icon': item['type_icon'], 'type_color': item['type_color'],
            'scrum': item['space'].template == 'scrum', 'points': item['points'],
            'assignee': assignee_payload(task.assignee),
            'blocked': {'reason': task.blocked_reason} if task.blocked_at else None,
            'tags_count': item['tags_count'], 'attachments_count': item['attachments_count'],
            'due_urgency': task.due_urgency,
        }
    return result


def for_you_page(request, context):
    groups = []
    for block in context['for_you_groups']:
        groups.append({'date_group': block['date_group'],
            'task_groups': [{**{key: group[key] for key in ('category', 'label', 'color', 'order')},
                             'items': [_row(row, request) for row in group['items']]} for group in block['task_groups']],
            'spaces': [_space(space, request) for space in block['spaces']],
            'other_rows': [_row(row, request) for row in block['other_rows']]})
    return {'type': 'for-you', 'title': t('Dla ciebie'), 'data': {
        'workspace_name': request.workplace.name,
        'banner_url': request.workplace.banner_url, 'banner_crop': request.workplace.banner_crop,
        'banner_preset': request.workplace.banner_choice or request.workplace.DEFAULT_BANNER,
        'banner_edit_url': reverse('workplaces:edit-banner', args=[request.workplace.pk]) if context['for_you_banner_settings_url'] else '',
        'tab': context['for_you_tab'], 'tabs': context['for_you_tabs'], 'groups': groups,
        'projects': [_row(row, request) for row in context['for_you_projects']],
        'projects_url': context['for_you_projects_url'], 'assigned_count': context['for_you_assigned_count'],
        'list_type': context['for_you_list_type'], 'list_count': context['for_you_list_count'],
        'empty': context['for_you_empty'], 'illustration': static(context['for_you_empty_illustration']),
        'spaces_illustration': static('img/empty-states/spaces-empty.webp'),
        'filtered': context['for_you_filtered'], 'clear_url': context['for_you_clear_url'],
        'url': context['for_you_url'], 'query': context['for_you_query'],
        'toolbar': context['for_you_toolbar'], 'toolbar_params': context['for_you_toolbar_params'],
        'previous': context['for_you_previous'], 'next': context['for_you_next'],
        'pagination': pagination_payload(request, context['for_you_page']),
    }}


def settings_page(request, context):
    if context['settings_category'] == 'drives':
        return {'type': 'settings', 'title': context['settings_title'], 'data': {
            'category': 'drives', 'query': context['settings_query'],
            'toolbar': context['settings_toolbar'], 'toolbar_params': context['settings_toolbar_params'],
            'settings_url': workplace_settings_url(request.workplace),
            'pagination': pagination_payload(request, context['settings_drives_page']),
            'drives': context['settings_drives'],
        }}
    rows = [
        {'category': 'account', 'url': reverse('profile'), 'icon': 'circle-user-round', 'title': t('Profil użytkownika'), 'description': t('Dane osobowe, zdjęcie i status dostępności.')},
        {'category': 'workspace', 'url': reverse('workplaces:workplaces'), 'icon': 'folder', 'title': t('Zarządzaj Workspace'), 'description': t('Wszystkie Workspace, ich ustawienia, członkowie i linki do dołączenia.')},
    ]
    if context['settings_spaces_enabled']:
        rows.append({'category': 'spaces', 'url': context['settings_spaces_url'], 'icon': 'layers', 'title': t('Ustawienia przestrzeni'), 'description': t('Wybierz przestrzeń i otwórz jej ustawienia.')})
    if context['settings_drives_enabled']:
        rows.append({'category': 'drives', 'url': context['settings_drives_url'], 'icon': 'hard-drive', 'title': t('Ustawienia dysków'), 'description': t('Zmień nazwę, opis, widoczność lub kolor ikony dysku.')})
    if context['settings_pulpits_enabled']:
        rows.append({'category': 'pulpits', 'url': context['settings_pulpits_url'], 'icon': 'layout-dashboard', 'title': t('Ustawienia pulpitów'), 'description': t('Wybierz pulpit i otwórz jego ustawienia.')})
    if context['settings_filters_enabled']:
        rows.append({'category': 'filters', 'url': context['settings_filters_url'], 'icon': 'filter', 'title': t('Ustawienia filtrów'), 'description': t('Wybierz filtr i otwórz jego ustawienia.')})
    if request.user.is_staff:
        rows.append({'category': 'workspace', 'url': reverse('admin:index'), 'icon': 'shield-check', 'title': t('Panel administracyjny'), 'description': t('Zarządzaj systemem i dostępem użytkowników.')})
    return {'type': 'settings', 'title': context['settings_title'], 'data': {
        'category': context['settings_category'],
        'query': context['settings_query'],
        'toolbar': context['settings_toolbar'], 'toolbar_params': context['settings_toolbar_params'],
        'user': {'name': request.user.get_full_name() or request.user.username, 'email': request.user.email, 'avatar': account_avatar(request.user)},
        'profile_url': reverse('profile'), 'logout_url': reverse('logout'), 'rows': rows,
        'workspaces_url': reverse('workplaces:workplaces'),
        'settings_spaces_url': context['settings_spaces_url'],
        'create_url': context['settings_create_url'],
        'pagination': pagination_payload(request, context['settings_spaces_page']),
        'spaces': context.get('settings_spaces', []),
    }}
