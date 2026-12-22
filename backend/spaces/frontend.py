import json

from django.templatetags.static import static
from django.utils.html import strip_tags
from django.utils import timezone

from core.i18n import t
from core.frontend import form_payload, pagination_payload
from .avatars import space_avatar
from .defaults import ISSUE_TYPE_ICONS, classification_label, configuration_name_color, status_appearance, status_icon


def space_payload(space):
    base = getattr(space, 'url', '')
    return {'id': space.pk, 'slug': space.slug, 'name': space.name, 'key': space.key,
            'description': strip_tags(space.description), 'kind': space.kind, 'kind_label': space.get_kind_display(),
            'template': space.template, 'template_label': space.get_template_display(),
            'banner_preset': space.banner_choice, 'banner_url': space.banner_url,
            'banner_crop': space.banner_crop,
            'management': space.management, 'management_label': space.get_management_display(),
            'visibility': space.visibility, 'visibility_label': space.get_visibility_display(),
            'avatar': space_avatar(space),
            'url': base, 'settings_url': getattr(space, 'settings_url', ''),
            'edit_url': getattr(space, 'edit_url', base + 'edit/'),
            'directory_edit_url': getattr(space, 'directory_edit_url', ''),
            'directory_delete_url': getattr(space, 'directory_delete_url', ''),
            'favorite_url': getattr(space, 'favorite_url', base + 'favorite/'),
            'configuration_url': getattr(space, 'configuration_url', ''),
            'favorite': getattr(space, 'favorite', False), 'can_manage': getattr(space, 'can_manage', False),
            'item_count': getattr(space, 'item_count', 0)}


def modal_payload(modal):
    return {'title': modal['title'], 'action': modal['action'], 'return_url': modal['return_url'], 'form': form_payload(modal['form']),
            **({'space_settings': modal['space_settings']} if modal.get('space_settings') else {})}


def form_page(request, context):
    return {'type': 'form', 'title': context['modal']['title'], 'data': modal_payload(context['modal'])}


def directory_page(request, context):
    base = context['spaces_url']
    return {'type': 'space-directory', 'title': t('Przestrzenie'), 'data': {
        'results': [space_payload(space) for space in context['page']],
        'base_url': base, 'spaces_url': context['spaces_url'], 'create_url': context['create_url'],
        'query': context['query'], 'tab': context['tab'], 'kind': context.get('kind') or '',
        'sort': context['sort'], 'sort_label': context['sort_label'], 'sort_options': context['sort_options'],
        'pagination': pagination_payload(request, context['page'], base),
        'illustration': static('img/empty-states/spaces-empty.webp'),
        'modal': modal_payload(context['modal']) if context.get('modal') else None,
    }}


def assignee_payload(assignee):
    from accounts.avatar import account_avatar
    if not assignee:
        return None
    return {'label': assignee.get_full_name() or assignee.email, 'avatar': account_avatar(assignee)}


def item_payload(item):
    task = item.task
    return {
        'id': item.pk, 'task_id': task.pk, 'key': item.key, 'title': task.title,
        'url': item.url, 'edit_url': item.edit_url, 'action_url': item.action_url,
        'block_url': getattr(item, 'block_url', ''),
        'update_dates_url': item.update_dates_url,
        'editable': item.editable, 'rank': item.rank, 'sprint_id': item.sprint_id,
        'status': item.status, 'status_label': item.status_label, 'status_color': item.status_color,
        'status_icon': item.status_icon,
        'category': task.status, 'status_order': item.status_order, 'transitions': item.transitions,
        'priority': task.priority, 'priority_label': task.get_priority_display(),
        'task_type': task.task_type, 'task_type_label': classification_label(
            item.space.configuration.settings, 'categories', task.task_type, template=item.space.template),
        'task_group': task.task_group, 'task_group_label': classification_label(
            item.space.configuration.settings, 'groups', task.task_group, template=item.space.template),
        'work_type': item.work_type, 'type_label': item.type_label, 'type_icon': item.type_icon, 'type_color': item.type_color,
        'scrum': item.space.template == 'scrum', 'points': item.points, 'in_backlog': item.in_backlog,
        'assignee': assignee_payload(task.assignee),
        'tags_count': item.tags_count,
        'attachments_count': item.attachments_count, 'due_at': task.due_at, 'due_urgency': task.due_urgency,
        'start_at': item.start_at,
        'blocked': {
            'reason': task.blocked_reason, 'at': task.blocked_at,
            'by': (task.blocked_by.get_full_name() or task.blocked_by.email) if task.blocked_by else None,
            'responsible': {'id': task.blocked_responsible_id,
                'label': task.blocked_responsible.get_full_name() or task.blocked_responsible.email} if task.blocked_responsible else None,
        } if task.blocked_at else None,
        'blocked_revision': task.blocked_revision,
        'flow': {'started_at': item.flow_started_at, 'stage_entered_at': item.status_entered_at,
                 'finished_at': item.flow_finished_at},
        'start_on': timezone.localtime(item.start_at).date() if item.start_at else None,
        'end_on': timezone.localtime(task.due_at).date() if task.due_at else None,
        'timeline': {key: getattr(item, 'timeline_' + key, None) for key in ('start', 'end', 'left', 'width')},
    }


def sprint_payload(sprint):
    return {
        'id': sprint.pk, 'name': sprint.name, 'goal': sprint.goal, 'state': sprint.state,
        'state_label': sprint.get_state_display(), 'start_on': sprint.start_on, 'end_on': sprint.end_on,
        **{key: getattr(sprint, key, '') for key in ('action_url', 'edit_url', 'start_url', 'complete_url', 'create_item_url')},
        'planning': getattr(sprint, 'planning', {}),
        'visible_count': getattr(sprint, 'visible_count', 0), 'finished_count': getattr(sprint, 'finished_count', 0),
        'pagination': getattr(sprint, 'pagination', None),
    }


def detail_page(request, context):
    from accounts.avatar import account_avatar
    from .item_query import item_sort
    from .space_team import payload as space_team_payload
    space = context['space']
    statuses = space.display_statuses
    space.url = context['space_url']
    if context['view'] == 'settings':
        space.settings_url = context['space_settings_url']
    data = {
        'space': space_payload(space), 'view': context['view'], 'navigation': context['navigation'],
        **{key: context.get(key, '') for key in ('can_manage', 'can_configure', 'can_edit', 'create_item_url',
            'sprint_create_url', 'edit_url', 'configuration_url', 'member_url', 'bulk_plan_url', 'backlog_create_url')},
        'configuration': {'name': space.configuration.name, 'shared': space.configuration.shared},
        'summary': {**context['summary'], 'statuses': [status_appearance(s) for s in context['summary']['statuses']]} if context.get('summary') else None,
        'reports': {**context['reports'], 'statuses': [status_appearance(s) for s in context['reports']['statuses']]} if context.get('reports') else None,
        'items': [item_payload(item) for item in context.get('items', [])],
        'item_count': context.get('item_count', 0),
        'stats': context.get('stats'), 'status_counts': [status_appearance(s) for s in context.get('status_counts', [])],
        'columns': [status_appearance({key: value for key, value in column.items() if key != 'items'}) for column in context.get('columns', [])],
        'sprints': [sprint_payload(sprint) for sprint in context.get('sprints', [])],
        'active_sprint': sprint_payload(context['active_sprint']) if context.get('active_sprint') else None,
        'backlog_totals': context.get('backlog_totals'), 'timeline': context.get('timeline'),
        'backlog_pagination': context.get('backlog_pagination'),
        'pagination': pagination_payload(request, context.get('page')),
        'filters': {key: request.GET.get(key, '') for key in ('q', 'work_type', 'assignee', 'status', 'priority', 'summary', 'blocked')},
        'filter_values': context.get('item_filter_values', {}),
        'summary_filter_label': context.get('summary_filter_label', ''),
        'sort': item_sort(request, context['view']),
        'type_icons': {row['key']: row['icon'] for row in context.get('type_options', [])},
        'type_colors': {row['key']: row['color'] for row in context.get('type_options', [])},
        'status_appearance': {
            row['key']: {'color': configuration_name_color('statuses', row), 'icon': status_icon(row)}
            for row in statuses
        },
        'filter_options': {
            'work_type': [['', t('Wszystkie typy')]] + [[row['key'], row['label']] for row in context.get('type_options', [])],
            'assignee': [['', t('Wszyscy wykonawcy')], ['me', t('Przypisane do mnie')], ['unassigned', t('Nieprzypisane')]] + [[str(person.pk), person.get_full_name() or person.email] for person in context.get('assignee_options', [])],
            'status': [['', t('Wszystkie statusy')]] + [[row['key'], row['label']] for row in statuses],
            'priority': [['', t('Wszystkie priorytety')]] + [list(row) for row in context.get('priority_options', [])],
            'blocked': [['', t('Wszystkie zadania')], ['yes', t('Zablokowane')], ['no', t('Bez blokady')]],
        },
        'members': [{'id': member.pk, 'name': member.user.get_full_name() or member.user.email,
                     'avatar': account_avatar(member.user), 'role': member.get_role_display(),
                     'can_remove': context['can_manage'] and member.user_id != space.private_owner_id and (member.role != 'admin' or space.private_owner_id == request.user.pk),
                     'remove_url': context['member_url'] + f'{member.pk}/remove/'} for member in context.get('members', [])],
        'private_owner': (space.private_owner.get_full_name() or space.private_owner.email) if space.private_owner else '',
        'team': space_team_payload(request, space), 'team_url': context['space_url'] + 'team/',
        'modal': modal_payload(context['modal']) if context.get('modal') else None,
        **({'settings_parent_url': context['settings_parent_url'],
            'settings_links': context['space_settings_sidebar']['links']} if context['view'] == 'settings' else {}),
    }
    return {'type': 'space-detail', 'title': t('Ustawienia przestrzeni · {name}', name=space.name) if context['view'] == 'settings' else space.name, 'data': data}


def configuration_page(request, context):
    config = context['config']
    section = context['configuration_section']
    title = next(group['title'] for group in context['sets'] if group['key'] == section)
    return {'type': 'space-configuration', 'title': title, 'data': {
        'name': config.name, 'shared': config.shared, 'spaces_count': config.spaces.count(),
        'space_url': context['space_url'], 'settings_url': context['space_settings_url'],
        'revision': context['revision'], 'errors': context['errors'],
        'section': section, 'workflow_view': context['workflow_view'], 'editor': context.get('editor'),
        'type_icon_defaults': ISSUE_TYPE_ICONS,
        'sets': [{'key': group['key'], 'title': group['title'], 'management': form_payload(group['formset'].management_form),
                  'errors': list(group['formset'].non_form_errors()),
                  'forms': [form_payload(form) for form in group['formset']]} for group in context['sets']],
    }}


def task_members_payload(context):
    from accounts.avatar import account_avatar
    return {'can_manage': context['can_manage_team'], 'is_owner': context['is_team_owner'],
            'share_form': form_payload(context['share_form']),
            **({'pagination': context['members_pagination'], 'filters': context['members_filters'],
                'roles': context['member_role_options']} if 'members_pagination' in context else {}),
            'members': [{'id': member.pk, 'user_id': member.user_id,
                'name': member.user.get_full_name() or member.user.email or member.user.username,
                'email': member.user.email, 'avatar': account_avatar(member.user),
                'role': getattr(member, 'role', ''), 'role_label': member.get_role_display() if callable(member.get_role_display) else member.get_role_display,
                'created_at': member.created_at, 'can_change': member.can_change} for member in context['members']]}


def file_payload(file):
    url = file.get_url()
    return {'id': file.pk, 'name': file.filename, 'size': file.get_formatted_size(),
            'type_class': file.get_type_class(), 'variant': file.icon_variant,
            'image': file.is_image(), 'url': url, 'preview_url': url + 'preview/'}


def activity_payload(activity):
    from accounts.avatar import account_avatar
    metadata = activity.metadata or {}
    if activity.kind == 'system' and 'changes' in metadata:
        metadata = {**metadata, 'changes': list(activity.display_changes)}
    payload = {
        'id': activity.pk, 'kind': activity.kind, 'action': activity.action,
        'message': activity.display_message, 'created_at': activity.created_at,
        'actor': (activity.actor.get_full_name() or activity.actor.username) if activity.actor else 'System',
        'avatar': account_avatar(activity.actor),
        'metadata': {key: metadata[key] for key in ('changes', 'from_label', 'to_label', 'old_status_label', 'new_status_label', 'fields', 'title', 'count', 'subtask_title') if key in metadata},
        'files': [file_payload(file) for file in activity.images.all()] if activity.kind == 'comment' else [],
    }
    if activity.kind == 'comment' and metadata.get('mentions'):
        payload['comment_parts'] = list(activity.comment_parts)
    return payload


def task_edit_page(request, context):
    title = context['edit_title']
    return {'type': 'space-task-edit', 'title': title, 'message': context['error'], 'data': {
        'title': title, 'action': context['action'], 'return_url': context['return_url'],
        'form': form_payload(context['form']),
    }}


def task_preview_payload(context):
    from accounts.avatar import account_avatar
    task = context['task']
    return {
        'item': item_payload(context['item']), 'can_edit': context['can_edit_task'],
        'description_html': context['task_description_html'], 'tags': context['task_tags'], 'reminder_at': task.reminder_at,
        'planning_fields': context['task_planning_fields'], 'visibility': task.visibility,
        'created_at': task.created_at, 'completion_date': task.completion_date,
        'created_by': {'name': task.created_by.get_full_name() or task.created_by.email, 'avatar': account_avatar(task.created_by)} if task.created_by else None,
    }


def task_page(request, context):
    from accounts.avatar import account_avatar
    task, item = context['task'], context['item']
    return {'type': 'space-task', 'title': f'{item.key} · {task.title}', 'message': context['error'], 'data': {
        **task_preview_payload(context),
        'space': {'id': item.space_id, 'name': item.space.name, 'template': item.space.template, 'url': context['space_url']},
        'error': context['error'], 'can_manage': context['can_manage_task'], 'favorite': context['is_favorite'],
        'back_url': context['back_url'], 'tabs': context['task_tabs'], 'tab': context['task_tab'],
        'edit_url': context['task_edit_url'], 'edit_page_url': context['task_edit_page_url'],
        'member_url': context['member_edit_url'], 'team_url': context['team_url'],
        'status': item.status, 'statuses': [status_appearance(s) for s in context['space'].display_statuses],
        'comments': [activity_payload(activity) for activity in context['comments']],
        'history': [activity_payload(activity) for activity in context['history']],
        'files': [file_payload(file) for file in context['files']],
        'pagination': {key: context[f'{key}_pagination'] for key in ('comments', 'history', 'files', 'subtasks')},
        'subtasks_filters': context['subtasks_filters'],
        'children': [item_payload(child) for group in context['subtask_status_groups'] for child in group['tasks']],
        'log_form': form_payload(context['log_form']), 'subtask_form': form_payload(context['subtask_form']),
        'work_log': {'total_minutes': context['work_log_total_minutes'], 'total_label': context['work_log_total_label'],
            **context['work_log_pagination'],
            'query': context['work_log_query'], 'search_url': context['work_log_search_url'],
            'search_params': context['work_log_search_params'], 'toolbar': context['work_log_toolbar'],
            'results': [{'id': entry.pk, 'author': (entry.author.get_full_name() or entry.author.username) if entry.author else t('Usunięte konto'),
                'avatar': account_avatar(entry.author), 'duration_minutes': entry.duration_minutes,
                'started_at': entry.started_at, 'ended_at': entry.ended_at, 'description': entry.description,
                'form_values': json.loads(entry.form_values)} for entry in context['work_log_page']]},
        'team': task_members_payload(context), 'mentions': context['mention_people'],
        'attachment_accept': context['comment_attachment_accept'], 'attachment_limit': context['comment_image_limit'],
        'attachment_variants': context['attachment_variants'],
        'attachment_max_size': context['comment_image_max_size'], 'comment_draft': context['comment_draft'],
    }}
