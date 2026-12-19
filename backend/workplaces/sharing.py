"""Manage direct resource access inside an existing Workspace."""
from copy import copy
from dataclasses import dataclass, field
from importlib import import_module
from types import SimpleNamespace
from urllib.parse import urlencode

from django import forms
from django.apps import apps
from django.contrib import messages
from django.contrib.auth import get_user_model
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied
from django.db import transaction
from django.http import Http404, JsonResponse
from django.shortcuts import get_object_or_404, redirect
from django.templatetags.static import static
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET, require_http_methods, require_POST

from core.i18n import lazy_t, t
from accounts.models import RegistrationSettings
from core.frontend import form_payload, render
from .invitations import InviteLinkForm, active_invite_links
from .models import ResourceInviteLink, Workplace
from .policy import module_enabled
from .services import enable_workspace_url_scope, set_active_workplace, workplace_people, workplace_role
from .team_views import AddMemberForm, TeamRoleSelect, resolve_accounts, search_accounts


# URL module, model, data owner field, adapter, link target field, join title.
MODULES = {
    'spaces': ('spaces.Space', 'user_id', 'spaces.space_team', 'space', lazy_t('Dołącz do Przestrzeni')),
    'documents': ('documents.DocumentLibrary', 'owner_id', 'documents.sharing', 'library', lazy_t('Dołącz do Dysku')),
    'dashboards': ('dashboard.Dashboard', 'owner_id', 'dashboard.pulpit_sharing', 'dashboard', lazy_t('Dołącz do Pulpitu')),
    'filters': ('dashboard.SavedTaskFilter', 'owner_id', 'dashboard.filter_sharing', 'saved_filter', lazy_t('Dołącz do Filtra')),
}
ROLE_CHOICES = [('admin', 'Administrator'), *ResourceInviteLink.Role.choices]
LINK_UNAVAILABLE = lazy_t('Zaproszenie jest już niedostępne. Poproś o nowe.')
WORKSPACE_REQUIRED = lazy_t('Aby dołączyć, potrzebujesz dostępu do Workspace, w którym znajduje się ten zasób.')


def noop():
    pass


@dataclass
class SharingTarget:
    object: object
    name: str
    label: str
    settings_url: str
    destination_url: str
    owner: object
    memberships: object
    can_manage: bool
    can_view: bool
    inherited: bool
    back_url: str = ''
    notice: str = ''
    notice_url: str = ''
    notice_link_label: str = ''
    inherited_members: object = None
    direct_members: bool = True
    settings_items: list = field(default_factory=list)
    settings_query: str = ''
    prepare_add: object = noop
    changed: object = noop
    write_revoked: object = noop

    @property
    def workspace(self):
        return self.object.workplace

    @property
    def manageable(self):
        return self.can_manage and not self.inherited and self.memberships is not None

    def is_owner(self, user):
        return self.owner.pk == user.pk

    def grants(self):
        return self.memberships.all() if self.direct_members else self.memberships.none()


def _resource_path(name, args, settings_query=''):
    url = reverse(f'workplaces:resource-{name}', args=args)
    return f'{url}?{settings_query}' if settings_query else url


def encode_sharing_settings_query(filters):
    return urlencode({'return_to': 'settings', **filters}) if filters else ''


def sharing_url(workplace, kind, resource_id, view='members', *, settings_query=''):
    return _resource_path('sharing', [workplace.slug, kind, resource_id, view], settings_query)


def revoke_resource_links(kind, resource):
    """Called under the Workspace lock when a resource changes to inherited access."""
    target_field = MODULES[kind][3]
    ResourceInviteLink.objects.filter(**{target_field: resource}, revoked_at__isnull=True).update(revoked_at=timezone.now())


def load_target(request, kind, resource_id, *, locked=False):
    if kind not in MODULES or not module_enabled(request.workplace, kind):
        raise Http404
    model_name, owner_field, adapter, _, _ = MODULES[kind]
    resources = apps.get_model(model_name).objects.all()
    if locked:
        resources = resources.select_for_update()
    resource = get_object_or_404(resources, pk=resource_id, workplace=request.workplace,
                                 **{owner_field: request.workplace.owner_id})
    return import_module(adapter).sharing_target(request, resource)


def management_target(request, kind, resource_id, *, locked=False, write=False):
    if locked:
        request = copy(request)
        request.workplace = get_object_or_404(Workplace.objects.select_for_update(), pk=request.workplace.pk)
    role = workplace_role(request.user, request.workplace)
    if not role:
        raise PermissionDenied
    target = load_target(request, kind, resource_id, locked=locked)
    if not target.can_view:
        raise Http404
    if write and (role == 'guest' or not target.manageable):
        raise PermissionDenied
    return target


def role_choices(target, actor):
    return ROLE_CHOICES if target.is_owner(actor) else ResourceInviteLink.Role.choices


def available_accounts(target):
    return workplace_people(target.workspace).exclude(pk=target.owner.pk).exclude(
        pk__in=target.grants().values('user_id'),
    )


class ResourceMemberForm(forms.Form):
    user_id = AddMemberForm.base_fields['user_id']
    role = forms.ChoiceField(label=lazy_t('Rola'), initial='member', widget=TeamRoleSelect(attrs={'class': 'form-select'}))

    def __init__(self, *args, target, actor, **kwargs):
        super().__init__(*args, **kwargs)
        self.target = target
        self.fields['role'].choices = role_choices(target, actor)
        self.selected_ids = []

    def clean_user_id(self):
        # Lock only the account rows; the active-Workspace query is a DISTINCT subquery.
        users = get_user_model().objects.select_for_update().filter(pk__in=available_accounts(self.target).values('pk'))
        ids, people = resolve_accounts(self.cleaned_data['user_id'], users)
        self.selected_ids = [str(person.pk) for person in people if person and person.pk in ids]
        if any(person is None for person in people):
            raise forms.ValidationError(t('Wybierz aktywnych członków tego Workspace, którzy jeszcze nie mają dostępu.'))
        return {person.pk: person for person in people}.values()


def directory_members(request, target, kind):
    people = workplace_people(target.workspace).exclude(pk=target.owner.pk)
    if target.inherited and target.inherited_members is None:
        members = [SimpleNamespace(pk=person.pk, user=person, user_id=person.pk, role='observer',
                                   get_role_display=t('Dostęp z Workspace'), created_at=None) for person in people]
    else:
        grants = target.inherited_members if target.inherited else target.grants()
        members = list(grants.filter(user__in=people).select_related('user').order_by('role', 'user__email', 'pk'))
    members.insert(0, SimpleNamespace(pk='owner', user=target.owner, user_id=target.owner.pk,
                                     role='owner', get_role_display=t('Właściciel'), created_at=target.object.created_at))
    for member in members:
        member.can_change = target.manageable and member.role != 'owner' and (
            target.is_owner(request.user) or member.role in {'member', 'observer'}
        )
        member.change_url = (
            _resource_path('member', [target.workspace.slug, kind, target.object.pk, member.pk], target.settings_query)
            if member.can_change else ''
        )
    return members


def render_sharing(request, kind, target, view, *, add_form=None, link_form=None, status=200):
    if view == 'links' and not target.can_manage:
        raise PermissionDenied
    if view not in {'members', 'links'}:
        raise Http404
    key = [target.workspace.slug, kind, target.object.pk]
    members_url = sharing_url(target.workspace, kind, target.object.pk, settings_query=target.settings_query)
    links_url = (
        sharing_url(target.workspace, kind, target.object.pk, 'links', settings_query=target.settings_query)
        if target.can_manage else ''
    )
    nav = [{'key': 'main', 'label': t('Ustawienia'), 'icon': 'settings', 'url': target.settings_url}] if target.settings_url else []
    nav.append({'key': 'members', 'label': t('Udostępnienia'), 'icon': 'users', 'url': members_url})
    if links_url:
        nav.append({'key': 'links', 'label': t('Linki do dołączenia'), 'icon': 'link', 'url': links_url})
    nav.extend({**item, 'key': item.get('key', f'settings-{index}')} for index, item in enumerate(target.settings_items))
    invite_links = []
    if target.manageable:
        invite_links = list(active_invite_links(target.object.invite_links))
        for link in invite_links:
            link.address = request.build_absolute_uri(reverse('workplaces:resource-join-link', args=[link.token]))
            link.revoke_url = _resource_path('link-revoke', [*key, link.pk], target.settings_query)
        if add_form is None:
            add_form = ResourceMemberForm(target=target, actor=request.user)
        if link_form is None:
            link_form = InviteLinkForm(roles=ResourceInviteLink.Role.choices)
    settings_name = {
        'spaces': t('Ustawienia przestrzeni'), 'documents': t('Ustawienia dysku'),
        'dashboards': t('Ustawienia pulpitu'), 'filters': t('Ustawienia filtra'),
    }[kind]
    invite_empty_illustration = ''
    if view == 'links' and not invite_links and kind in {'documents', 'spaces', 'dashboards'}:
        image = 'drive-invite-links-empty.webp' if kind == 'documents' else 'invite-links-empty.webp'
        invite_empty_illustration = static(f'img/empty-states/{image}')
    return render(request, 'workplaces/resource_sharing.html', {
        'sharing_title': f'{settings_name} · {target.name}', 'sharing_target': target,
        'sidebar_mode': 'resource-sharing', 'settings_parent_url': target.back_url or target.destination_url,
        'resource_sharing_sidebar': {'tab': view, 'links': nav}, 'sharing_tab': view,
        'members_url': members_url, 'links_url': links_url, 'members': directory_members(request, target, kind),
        'can_manage_team': target.manageable, 'is_team_owner': target.is_owner(request.user),
        'add_url': _resource_path('add', key, target.settings_query) if target.manageable else '',
        'candidates_url': reverse('workplaces:resource-candidates', args=key) if target.manageable else '',
        'add_form': add_form, 'add_selected': add_form.selected_ids if add_form else [],
        'member_directory_filters': [('', t('Każda rola')), ('owner', t('Właściciel')), *ROLE_CHOICES],
        'member_directory_sorts': [('', t('Kolejność domyślna')), ('name', t('Nazwa A-Z')), ('-name', t('Nazwa Z-A'))],
        'invite_links': invite_links, 'link_form': link_form,
        'invite_empty_illustration': invite_empty_illustration,
        'link_create_url': _resource_path('link-create', key, target.settings_query) if target.manageable else '',
        'invite_directory_filters': [('', t('Każda rola')), *ResourceInviteLink.Role.choices],
        'invite_directory_sorts': [('', t('Najnowsze')), ('oldest', t('Najstarsze'))],
    }, status=status)


@login_required
@never_cache
@require_GET
def resource_directory(request, workplace_slug, kind, resource_id, view):
    target = management_target(request, kind, resource_id)
    return render_sharing(request, kind, target, view)


@login_required
@never_cache
@require_GET
def resource_candidates(request, workplace_slug, kind, resource_id):
    from .frontend import person
    target = management_target(request, kind, resource_id, write=True)
    matches = search_accounts(available_accounts(target), request.GET.get('q', '').strip())
    return JsonResponse({'results': [{'id': str(user.pk), **person(user)} for user in matches[:10]],
                         'has_more': len(matches) > 10})


@login_required
@require_POST
def add_resource_members(request, workplace_slug, kind, resource_id):
    with transaction.atomic():
        target = management_target(request, kind, resource_id, locked=True, write=True)
        form = ResourceMemberForm(request.POST, target=target, actor=request.user)
        if not form.is_valid():
            return render_sharing(request, kind, target, 'members', add_form=form, status=400)
        target.prepare_add()
        for user in form.cleaned_data['user_id']:
            target.memberships.create(user=user, role=form.cleaned_data['role'])
        target.changed()
    messages.success(request, t('Dodano osoby.'))
    return redirect(sharing_url(target.workspace, kind, resource_id, settings_query=target.settings_query))


@login_required
@require_POST
def update_resource_member(request, workplace_slug, kind, resource_id, member_id):
    with transaction.atomic():
        target = management_target(request, kind, resource_id, locked=True, write=True)
        member = get_object_or_404(target.grants(), pk=member_id, user__in=workplace_people(target.workspace))
        roles = dict(role_choices(target, request.user))
        if target.is_owner(member.user) or member.role not in roles:
            raise PermissionDenied
        previous_role = member.role
        action = request.POST.get('action')
        role = request.POST.get('role')
        if action == 'remove':
            member.delete()
            messages.success(request, t('Dostęp odebrany.'))
        elif action == 'role' and role in roles:
            member.role = role
            member.save(update_fields=['role'])
            messages.success(request, t('Rola zmieniona.'))
        else:
            raise PermissionDenied
        target.changed()
        if previous_role != 'observer' and (action == 'remove' or role == 'observer'):
            target.write_revoked()
    return redirect(sharing_url(target.workspace, kind, resource_id, settings_query=target.settings_query))


@login_required
@require_POST
def create_resource_link(request, workplace_slug, kind, resource_id):
    with transaction.atomic():
        target = management_target(request, kind, resource_id, locked=True, write=True)
        form = InviteLinkForm(request.POST, roles=ResourceInviteLink.Role.choices)
        if not form.is_valid():
            if getattr(request, '_react_api', False):
                return JsonResponse({'message': t('Sprawdź ustawienia linku.'), 'data': {'form': form_payload(form)}}, status=400)
            return render_sharing(request, kind, target, 'links', link_form=form, status=400)
        target.object.invite_links.create(**form.link_values(request.user))
    return redirect(sharing_url(target.workspace, kind, resource_id, 'links', settings_query=target.settings_query))


@login_required
@require_POST
def revoke_resource_link(request, workplace_slug, kind, resource_id, link_id):
    with transaction.atomic():
        target = management_target(request, kind, resource_id, locked=True, write=True)
        link = get_object_or_404(target.object.invite_links, pk=link_id)
        link.revoked_at = timezone.now()
        link.save(update_fields=['revoked_at'])
    return redirect(sharing_url(target.workspace, kind, resource_id, 'links', settings_query=target.settings_query))


def redeem_link(request, invitation, kind, resource):
    with transaction.atomic():
        workspace = get_object_or_404(Workplace.objects.select_for_update(), pk=resource.workplace_id)
        scoped_request = copy(request)
        scoped_request.workplace = workspace
        if not workplace_role(request.user, workspace):
            return None, WORKSPACE_REQUIRED
        if not module_enabled(workspace, kind):
            return None, LINK_UNAVAILABLE
        target = load_target(scoped_request, kind, resource.pk, locked=True)
        invitation = get_object_or_404(target.object.invite_links.select_for_update(), pk=invitation.pk)
        if target.inherited or not invitation.available:
            return None, LINK_UNAVAILABLE
        if not target.is_owner(request.user) and not target.grants().filter(user=request.user).exists():
            if invitation.redemptions.filter(user=request.user).exists():
                return None, t('Ten link został już wykorzystany przez to konto. Poproś o nowe zaproszenie.')
            target.prepare_add()
            target.memberships.create(user=request.user, role=invitation.role)
            target.changed()
            invitation.uses += 1
            invitation.save(update_fields=['uses'])
        invitation.redemptions.get_or_create(user=request.user)
    return target, ''


@never_cache
@require_http_methods(['GET', 'POST'])
def join_resource(request, token):
    invitation = get_object_or_404(ResourceInviteLink, token=token)
    kind, relation, title = next((kind, relation, title) for kind, (_, _, _, relation, title) in MODULES.items()
                                 if getattr(invitation, f'{relation}_id') is not None)
    resource = get_object_or_404(apps.get_model(MODULES[kind][0]), pk=getattr(invitation, f'{relation}_id'))
    error = ''
    if not invitation.available or not module_enabled(resource.workplace, kind):
        error = LINK_UNAVAILABLE
    elif request.user.is_authenticated:
        if not workplace_role(request.user, resource.workplace):
            error = WORKSPACE_REQUIRED
        elif request.method == 'POST':
            target, error = redeem_link(request, invitation, kind, resource)
            if target:
                set_active_workplace(request, target.workspace)
                enable_workspace_url_scope(request)
                request.session.pop('workspace_join_url', None)
                response = redirect(target.destination_url)
                response['Referrer-Policy'] = 'no-referrer'
                return response
    else:
        request.session['workspace_join_url'] = request.path_info
    response = render(request, 'workplaces/join.html', {
        'invitation': invitation, 'join_error': error, 'join_name': resource.name,
        'join_title': title, 'join_workspace': resource.workplace.name,
        'registration_enabled': not error and not request.user.is_authenticated and RegistrationSettings.is_enabled(),
    }, status=400 if error and request.method == 'POST' else 200)
    response['Referrer-Policy'] = 'no-referrer'
    return response
