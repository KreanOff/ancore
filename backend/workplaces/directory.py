"""Server-side pages for the Workspace, access and invitation directories."""
from datetime import datetime
from unicodedata import combining, normalize
from urllib.parse import urlencode

from django.db.models import Case, CharField, Count, Max, Q, QuerySet, Value, When
from django.db.models.functions import Cast, Coalesce, Concat, Lower, NullIf, Trim
from django.template.defaultfilters import date
from django.urls import reverse
from django.utils import timezone

from core.i18n import t
from core.list_window import window_page, window_payload
from .models import ResourceInviteLink, WorkplaceMembership


def directory_query(request):
    return urlencode({key: request.GET[key] for key in ('q', 'status', 'sort', 'page') if request.GET.get(key)})


def workplace_page(request, available, active):
    query = request.GET.get('q', '').strip()[:254]
    status = request.GET.get('status', '')
    sort = request.GET.get('sort', '')
    roles = {'owner': t('Właściciel'), 'admin': 'Administrator',
             'member': t('Członek'), 'guest': t('Gość — tylko odczyt')}
    rows = available.annotate(
        team_member_count=Count('memberships', filter=Q(memberships__is_active=True), distinct=True),
        viewer_role=Case(When(owner=request.user, then=Value('owner')),
                         default=Max('memberships__role', filter=Q(memberships__user=request.user,
                                                                   memberships__is_active=True))),
    )
    if status == 'active':
        rows = rows.filter(pk=active)
    elif status == 'available':
        rows = rows.exclude(pk=active)
    else:
        status = ''
    if query:
        matching = Q(name__icontains=query) | Q(code__icontains=query) | Q(description__icontains=query)
        term = query.casefold()
        matching |= Q(viewer_role__in=[key for key, label in roles.items() if term in label.casefold()])
        if term in t('Aktywny').casefold():
            matching |= Q(pk=active)
        if term in t('Dostępny').casefold():
            matching |= ~Q(pk=active)
        if term in t('Domyślny').casefold():
            matching |= Q(pk=request.user.default_workplace_id)
        rows = rows.alias(size_text=Cast('team_member_count', CharField())).filter(matching | Q(size_text__contains=query))
    ordering = {'name': Lower('name'), '-name': Lower('name').desc(),
                'members': 'team_member_count', '-members': '-team_member_count'}
    if sort not in ordering:
        sort = ''
    rows = rows.order_by(ordering.get(sort, Case(When(pk=active, then=Value(0)), default=Value(1))), 'name', 'pk')
    page = window_page(rows, request)
    params = {'q': query, 'status': status, 'sort': sort, 'page': page.number if page.number > 1 else ''}
    encoded = urlencode({key: value for key, value in params.items() if value})
    suffix = '?' + encoded if encoded else ''
    owned_count = available.filter(owner=request.user).count()
    for item in page.object_list:
        item.can_manage_team = item.viewer_role in {'owner', 'admin'}
        item.can_delete = item.viewer_role == 'owner' and owned_count > 1
        item.delete_url = reverse('workplaces:delete', args=[item.pk]) + suffix if item.can_delete else ''
        item.delete_disabled_reason = (
            '' if item.can_delete else t('Tylko właściciel może usunąć Workspace.') if item.viewer_role != 'owner'
            else t('Nie możesz usunąć ostatniego miejsca pracy.')
        )
        item.viewer_role_label = roles.get(item.viewer_role, '')
    return {'workplaces': page.object_list, 'workspace_pagination': window_payload(request, page),
            'settings_parent_url': reverse('workplaces:workplaces') + suffix,
            'workspace_suffix': suffix,
            'workspace_query': {'q': query, 'filter': status, 'sort': sort}}


def member_directory(request, members):
    """Page the existing permission-checked team, including synthetic owner/inherited rows."""
    member_query = request.GET.get('members_q', '').strip()[:254]
    role = request.GET.get('members_role', '')
    sort = request.GET.get('members_sort', '')

    def search_text(value):
        text = normalize('NFD', value.casefold().replace('ł', 'l'))
        return ''.join(char for char in text if not combining(char))

    def role_choice(member):
        if isinstance(member, dict):
            return member['role'], member['role_label']
        display = member.get_role_display
        return member.role, display() if callable(display) else display

    def name(member):
        return member['name'] if isinstance(member, dict) else member.user.get_full_name() or member.user.username

    def matches(member):
        if isinstance(member, dict):
            email = member['email']
            created = datetime.fromisoformat(member['created_at']) if member.get('created_at') else None
        else:
            email, created = member.user.email, member.created_at
        joined = date(timezone.localtime(created), 'd.m.Y') if created else ''
        return term in search_text(f'{name(member)} {email} {role_choice(member)[1]} {joined}')

    if isinstance(members, QuerySet):
        member_roles = WorkplaceMembership.Role.choices
        if role:
            members = members.filter(role=role)
        if sort in {'name', '-name'}:
            full_name = Trim(Concat('user__first_name', Value(' '), 'user__middle_name', Value(' '), 'user__last_name'))
            display_name = Lower(Coalesce(NullIf(full_name, Value('')), 'user__username'))
            members = members.order_by(display_name.desc() if sort == '-name' else display_name, 'pk')
    else:
        member_roles = list(dict.fromkeys(role_choice(member) for member in members))
        if role:
            members = [member for member in members if role_choice(member)[0] == role]
        if sort in {'name', '-name'}:
            members = sorted(members, key=lambda member: name(member).casefold(), reverse=sort == '-name')
    if member_query:
        term = search_text(member_query)
        members = [member for member in members if matches(member)]
    member_page = window_page(members, request, page_parameter='members_page')

    return {
        'members': member_page.object_list,
        'members_pagination': window_payload(request, member_page),
        'members_query': {'q': member_query, 'filter': role, 'sort': sort},
        'member_roles': member_roles,
        'member_directory_filters': [('', t('Każda rola')), *member_roles],
        'member_directory_sorts': [('', t('Kolejność domyślna')), ('name', t('Nazwa A-Z')), ('-name', t('Nazwa Z-A'))],
    }


def sharing_pages(request, members, links):
    link_query = request.GET.get('links_q', '').strip()[:254]
    link_role = request.GET.get('links_role', '')
    link_sort = request.GET.get('links_sort', '')

    if isinstance(links, QuerySet):
        if link_role:
            links = links.filter(role=link_role)
        if link_sort == 'oldest':
            links = links.order_by('pk')
    if link_query:
        def link_matches(link):
            expires = date(timezone.localtime(link.expires_at), 'd.m.Y H:i')
            route = 'resource-join-link' if isinstance(link, ResourceInviteLink) else 'join-link'
            address = request.build_absolute_uri(reverse('workplaces:' + route, args=[link.token]))
            text = f'{link.get_role_display()} {link.uses}/{link.max_uses} {expires} {address}'
            return link_query.casefold() in text.casefold()
        links = [link for link in links if link_matches(link)]
    link_page = window_page(links, request, page_parameter='links_page')
    return {
        **member_directory(request, members),
        'invite_links': link_page.object_list,
        'links_pagination': window_payload(request, link_page),
        'links_query': {'q': link_query, 'filter': link_role, 'sort': link_sort},
    }
