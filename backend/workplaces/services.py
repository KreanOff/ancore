from django.contrib.auth import get_user_model
from django.core.exceptions import PermissionDenied
from django.db.models import Q
from django.urls import reverse

from .models import Workplace, WorkplaceMembership


ACTIVE_WORKPLACE_SESSION_KEY = 'active_workplace_id'
WORKPLACE_URL_SCOPE_SESSION_KEY = 'workspace_url_scope_enabled'
SCOPED_WORKPLACE_APPS = {'calendar', 'documents', 'office', 'for-you', 'spaces', 'space', 'dashboards', 'filters', 'settings', 'api', 'sharing'}


def workplace_management_url(workplace, view='members'):
    """Management selection never changes the active business-data Workspace."""
    url = f'{reverse("workplaces:workplaces")}?workspace={workplace.pk}'
    if view in {'links', 'workspaces'}:
        url += f'&view={view}'
    return url


def workplaces_for_user(user):
    if not user or not getattr(user, 'is_authenticated', False) or not user.is_active:
        return Workplace.objects.none()
    return (
        Workplace.objects
        .filter(Q(owner=user) | Q(pk__in=WorkplaceMembership.objects.filter(
            user=user, is_active=True, role__in=['admin', 'member', 'guest'],
        ).values('workplace_id')))
        .select_related('owner')
        .distinct()
        .order_by('name', 'id')
    )


def workplace_role(user, workplace):
    if not user or not user.is_authenticated or not user.is_active or not workplace:
        return ''
    if workplace.owner_id == user.pk:
        return WorkplaceMembership.Role.OWNER
    role = workplace.memberships.filter(user=user, is_active=True).values_list('role', flat=True).first()
    return role if role in {'admin', 'member', 'guest'} else ''


def active_workplace_role(request):
    """Share the active role within one page read. Writes must recheck it under lock."""
    user = request.user
    workplace = getattr(request, 'workplace', None)
    if not workplace or getattr(request, 'method', None) not in {'GET', 'HEAD'}:
        return workplace_role(user, workplace)
    key = (user.pk, user.is_active, workplace.pk, workplace.owner_id)
    if getattr(request, '_workplace_role_key', None) != key:
        request._workplace_role = workplace_role(user, workplace)
        request._workplace_role_key = key
    return request._workplace_role


def can_manage_team(user, workplace):
    return workplace_role(user, workplace) in {'owner', 'admin'}


def can_manage_active_team(request):
    return active_workplace_role(request) in {'owner', 'admin'}


def workspace_owner(request):
    """Storage principal for team data; request.user remains the actual actor.

    Existing owner + Workspace constraints and numbering stay intact. Joining a
    Workspace grants access to its owner's data in that Workspace only.
    Project privacy is an additional filter based on request.user.
    """
    workplace = getattr(request, 'workplace', None)
    if workplace is None:
        return request.user
    key = (request.user.pk, workplace.pk)
    if getattr(request, '_workspace_owner_key', None) != key:
        if not active_workplace_role(request):
            raise PermissionDenied
        request._workspace_owner_key = key
        request._workspace_owner = workplace.owner
    return request._workspace_owner


def workplace_people(workplace, user=None):
    users = get_user_model().objects.filter(is_active=True)
    if workplace is None:
        return users.filter(pk=getattr(user, 'pk', None))
    return users.filter(
        Q(pk=workplace.owner_id) | Q(workplace_memberships__workplace=workplace, workplace_memberships__is_active=True),
    ).distinct().order_by('first_name', 'last_name', 'email')


def default_workplace_for_user(user):
    """A saved preference never grants access after membership is revoked."""
    workplace_id = getattr(user, 'default_workplace_id', None)
    if not workplace_id:
        return None
    return workplaces_for_user(user).filter(pk=workplace_id).first()


def ensure_default_workplace(user):
    if not user or not getattr(user, 'is_authenticated', False):
        return None

    # Selecting a context never creates business data. Setup requires an explicit POST.
    return default_workplace_for_user(user) or workplaces_for_user(user).first()


def set_active_workplace(request, workplace):
    if request.session.get(ACTIVE_WORKPLACE_SESSION_KEY) != workplace.pk:
        request.session[ACTIVE_WORKPLACE_SESSION_KEY] = workplace.pk
    request.workplace = workplace
    return workplace


def enable_workspace_url_scope(request):
    if request.session.get(WORKPLACE_URL_SCOPE_SESSION_KEY) is not True:
        request.session[WORKPLACE_URL_SCOPE_SESSION_KEY] = True


def workspace_url_scope_enabled(request):
    return bool(request.session.get(WORKPLACE_URL_SCOPE_SESSION_KEY))


def scoped_workplace_app_path(workplace, app_label='spaces', suffix='', query_string=''):
    app_label = app_label if app_label in SCOPED_WORKPLACE_APPS else 'spaces'
    clean_suffix = (suffix or '').lstrip('/')
    path = f'/workplaces/{workplace.slug}/{app_label}/'
    if clean_suffix:
        path = f'{path}{clean_suffix}'
    if query_string:
        path = f'{path}?{query_string.lstrip("?")}'
    return path


def workplace_settings_url(workplace, query_string=''):
    if workplace is None:
        return reverse('settings')
    return scoped_workplace_app_path(workplace, 'settings', query_string=query_string)


def scoped_workplace_segments(path):
    parts = path.strip('/').split('/')
    if len(parts) < 3 or parts[0] != 'workplaces' or parts[2] not in SCOPED_WORKPLACE_APPS:
        return None, None
    slug, app = parts[1:3]
    # Numeric settings URLs are used by the Workspace management form.
    if app == 'settings' and slug.isascii() and slug.isdecimal():
        return None, None
    return slug, app


def legacy_app_path_to_scoped(workplace, path_info, query_string=''):
    clean_path = (path_info or '').lstrip('/')
    app_label, separator, suffix = clean_path.partition('/')
    if app_label not in SCOPED_WORKPLACE_APPS or (app_label == 'settings' and suffix):
        return None
    return scoped_workplace_app_path(workplace, app_label, suffix if separator else '', query_string)


def get_active_workplace(request):
    user = getattr(request, 'user', None)
    if not user or not getattr(user, 'is_authenticated', False):
        return None

    workplace_id = request.session.get(ACTIVE_WORKPLACE_SESSION_KEY)
    if workplace_id:
        workplace = workplaces_for_user(user).filter(pk=workplace_id).first()
        if workplace:
            request.workplace = workplace
            return workplace

    workplace = ensure_default_workplace(user)
    if workplace:
        set_active_workplace(request, workplace)
    return workplace
