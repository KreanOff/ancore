"""Workspace management contracts; selection never changes the active Workspace."""
from django.template.defaultfilters import date
from django.templatetags.static import static
from django.urls import reverse
from django.utils import timezone

from core.i18n import t
from accounts.avatar import account_avatar
from core.frontend import form_payload
from .forms import MODULE_DETAILS
from .templatetags.workplace_avatar import workplace_avatar


def path(name, *args):
    return reverse('workplaces:' + name, args=args)


def person(user):
    return {'name': user.get_full_name() or user.username, 'email': user.email, 'avatar': account_avatar(user)}


def join_page(request, context):
    invitation = context['invitation']
    title = context.get('join_title', t('Dołącz do Workspace'))
    urls = {key: reverse(key) for key in ('login', 'home', 'profile')}
    if context.get('registration_enabled'):
        urls['register'] = reverse('register')
    return {'type': 'account-join', 'title': title, 'api_url': reverse('accounts-api'), 'data': {
        'name': context.get('join_name') or invitation.workplace.name, 'role': invitation.get_role_display(),
        'title': title, 'workspace': context.get('join_workspace', ''),
        'error': context['join_error'], 'authenticated': request.user.is_authenticated,
        'urls': urls,
    }}


def schema(form):
    if form is None:
        return None
    result = form_payload(form)
    for field in result['fields']:
        if field['name'] == 'enabled_modules':
            for choice in field['choices']:
                choice.update(MODULE_DETAILS.get(choice['value'], {}))
    if hasattr(form, 'automatic_avatar'):
        result['automatic_avatar'] = form.automatic_avatar
    return result


def form_page(request, context):
    modal = context['modal']
    return {'type': 'workspace-form', 'title': modal['title'], 'data': {
        'title': modal['title'], 'action': modal['action'], 'return_url': modal['return_url'],
        'form': schema(modal['form']),
    }}


def invite_link_payload(link, address, revoke_url):
    return {'id': str(link.pk), 'url': address, 'role': link.get_role_display(), 'role_key': link.role,
            'uses': link.uses, 'limit': link.max_uses,
            'date': date(timezone.localtime(link.expires_at), 'd.m.Y H:i'), 'revoke_url': revoke_url}


def team_directory(context):
    return {key: context[key] for key in ('members_pagination', 'members_query', 'member_roles',
                                          'links_pagination', 'links_query')}


def resource_sharing_page(request, context):
    target, title = context['sharing_target'], context['sharing_title']
    members = []
    for member in context['members']:
        role_label = member.get_role_display
        members.append({
            **person(member.user), 'id': str(member.pk), 'role': member.role,
            'role_label': role_label() if callable(role_label) else role_label,
            'self': member.user_id == request.user.pk,
            'date': date(timezone.localtime(member.created_at), 'd.m.Y') if member.created_at else '',
            'change_url': member.change_url, 'can_role': member.can_change,
        })
    add_form = context['add_form']
    return {'type': 'resource-sharing', 'title': title, 'data': {
        'title': title, 'tab': context['sharing_tab'], 'add_open': bool(add_form and add_form.errors),
        'members_url': context['members_url'], 'links_url': context['links_url'], 'settings_url': target.settings_url,
        'notice': target.notice, 'notice_url': target.notice_url, 'notice_link_label': target.notice_link_label,
        'team': {
            **team_directory(context),
            'id': str(target.object.pk), 'name': target.name, 'can_manage': target.manageable,
            'is_owner': target.is_owner(request.user), 'code': '', 'description': '', 'avatar': {},
            'form': None, 'update_url': '', 'members': members, 'add_form': schema(add_form),
            'add_url': context['add_url'], 'add_selected': context['add_selected'],
            'candidates_url': context['candidates_url'], 'link_form': schema(context['link_form']),
            'link_create_url': context['link_create_url'],
            'invite_empty_illustration': context['invite_empty_illustration'],
            'invite_links': [invite_link_payload(link, link.address, link.revoke_url) for link in context['invite_links']],
        },
    }}


def directory_page(request, context):
    selected = context.get('team_workplace')
    team = None
    if selected:
        manager, owner = context['can_manage_team'], context['is_team_owner']
        team = {
            **team_directory(context),
            'id': str(selected.pk), 'name': selected.name, 'code': selected.code, 'description': selected.description,
            'can_manage': manager, 'is_owner': owner, 'avatar': workplace_avatar(selected),
            'banner_url': selected.banner_url, 'banner_crop': selected.banner_crop,
            'form': schema(context['avatar_edit_form']) if manager else None,
            'update_url': path('update', selected.pk) + context['workspace_suffix'] if manager else '',
            'add_url': path('team', selected.pk) if manager else '',
            'candidates_url': path('member-candidates', selected.pk) if manager else '',
            'add_form': schema(context['add_form']) if manager else None,
            'add_selected': context['add_selected'] if manager else [],
            'members': [{**person(member.user), 'id': str(member.pk), 'role': member.role,
                         'role_label': member.get_role_display(), 'self': member.user_id == request.user.pk,
                         'date': date(timezone.localtime(member.created_at), 'd.m.Y'),
                         'change_url': path('member-update', selected.pk, member.pk) if member.can_change else '',
                         'can_role': owner and member.can_change} for member in context['members']],
        }
        if manager:
            from .invitations import InviteLinkForm
            team['link_form'] = schema(InviteLinkForm())
            team['link_create_url'] = path('invite-link-create', selected.pk)
            team['invite_empty_illustration'] = context['invite_empty_illustration']
            team['invite_links'] = [invite_link_payload(
                link, request.build_absolute_uri(path('join-link', link.token)),
                path('invite-link-revoke', selected.pk, link.pk),
            ) for link in context['invite_links']]
    title = t('Ustawienia Workspace · {name}', name=selected.name) if context['workplace_edit_modal_open'] and selected else 'Workspace'
    return {'type': 'workspace-directory', 'title': title, 'data': {
        'base_url': path('workplaces'), 'pagination': context['workspace_pagination'],
        'criteria': context['workspace_query'], 'settings_parent_url': context['settings_parent_url'],
        'empty_illustration': static('img/empty-states/workspaces-empty.webp'),
        'rows': [{'id': str(item.pk), 'name': item.name, 'code': item.code, 'description': item.description,
                  'avatar': workplace_avatar(item), 'members': item.team_member_count, 'role': item.viewer_role_label,
                  'can_manage': item.can_manage_team, 'active': item.pk == getattr(context['active_workplace'], 'pk', None),
                  'settings_url': item.settings_url, 'members_url': item.members_url,
                  'edit_url': item.edit_url, 'can_delete': item.can_delete, 'delete_url': item.delete_url,
                  'delete_disabled_reason': item.delete_disabled_reason,
                  'is_default': item.pk == request.user.default_workplace_id,
                  'default_url': path('set-default', item.pk),
                  'switch_url': path('switch', item.pk)} for item in context['workplaces']],
        'create_form': schema(context['form']), 'create_open': context['workplace_create_modal_open'],
        'edit_open': context['workplace_edit_modal_open'], 'tab': context['workplace_edit_tab'], 'team': team,
        'add_open': bool(context['add_form'].errors) if context.get('add_form') else False,
    }}
