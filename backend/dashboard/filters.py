from urllib.parse import urlencode

from django.db.models import Case, Exists, OuterRef, Q, Subquery, When

from spaces.services import app_url
from workplaces.services import workplace_settings_url, workspace_owner
from .models import SavedTaskFilter, SavedTaskFilterMembership
from .recent import recent_views


def filter_url(request, suffix=''):
    return app_url(request, suffix, 'filters')


def filter_settings_query(query):
    return {key: query[key] for key in ('q', 'filter_visibility', 'sort', 'page', 'limit') if query.get(key)}


def filter_settings_directory_filters(request, *, keep_filters=False):
    if keep_filters or request.GET.get('section') == 'filters' or request.GET.get('return_to') == 'settings':
        return filter_settings_query(request.GET)
    return {}


def filter_settings_url(request, item=None, tab=None, *, keep_filters=False):
    params = {'section': 'filters'}
    if item is not None:
        params['filter'] = item.pk
    if tab and tab != 'main':
        params['tab'] = tab
    params.update(filter_settings_directory_filters(request, keep_filters=keep_filters))
    return workplace_settings_url(request.workplace, urlencode(params))


def visible_filters(request):
    return SavedTaskFilter.objects.filter(owner=workspace_owner(request), workplace=request.workplace).filter(
        Q(created_by=request.user) | Q(visibility='workspace') | Q(visibility='selected', shared_with=request.user),
    ).annotate(_viewer_role=Subquery(SavedTaskFilterMembership.objects.filter(
        savedtaskfilter_id=OuterRef('pk'), user=request.user).values('role')[:1])).distinct()


def filter_role(request, item):
    if item.created_by_id == request.user.pk:
        return 'owner'
    if item.visibility == SavedTaskFilter.Visibility.SELECTED:
        role = getattr(item, '_viewer_role', None)
        if role is None:
            role = item.memberships.filter(user=request.user).values_list('role', flat=True).first()
        return role if role in SavedTaskFilterMembership.Role.values else ''
    return 'observer' if item.visibility == SavedTaskFilter.Visibility.WORKSPACE else ''


def can_manage_filter(request, item):
    return filter_role(request, item) in {'owner', 'admin'}


def can_edit_filter_query(request, item):
    return filter_role(request, item) in {'owner', 'admin', 'member'}


def decorate_filter(request, item, favorites=None):
    item.url = filter_url(request, f'{item.pk}/')
    item.edit_url = filter_settings_url(request, item)
    item.favorite_url = item.url + 'favorite/'
    item.delete_url = item.url + 'delete/'
    item.editable = can_manage_filter(request, item)
    item.query_editable = can_edit_filter_query(request, item)
    item.deletable = item.created_by_id == request.user.pk
    item.favorite = item.pk in favorites if favorites is not None else item.favorited_by.filter(pk=request.user.pk).exists()
    return item


def sidebar_filters(request, limit=6):
    favorites = SavedTaskFilter.favorited_by.through.objects.filter(
        savedtaskfilter_id=OuterRef('pk'), user_id=request.user.pk,
    )
    filters = visible_filters(request).annotate(is_favorite=Exists(favorites))
    starred = list(filters.filter(is_favorite=True).order_by('name', 'pk')[:limit])
    recent_ids = list(dict.fromkeys(
        entry['identity'][3] for entry in recent_views(request)
        if entry['identity'][2] == 'dashboard.savedtaskfilter'
    ))
    recent = filters.filter(is_favorite=False)
    if recent_ids:
        recent = recent.order_by(Case(
            *(When(pk=pk, then=position) for position, pk in enumerate(recent_ids)),
            default=len(recent_ids),
        ), '-created_at', '-pk')
    else:
        recent = recent.order_by('-created_at', '-pk')
    recent = list(recent[:max(0, limit - len(starred))])
    resolver = getattr(request, 'resolver_match', None)
    current = resolver.kwargs.get('pk') if resolver and resolver.app_name in {'filters', 'workplace_filters'} else None
    for item in [*starred, *recent]:
        decorate_filter(request, item, {item.pk} if item.is_favorite else set())
        item.current = item.pk == current
    return {'navigation_starred_filters': starred, 'navigation_recent_filters': recent}
