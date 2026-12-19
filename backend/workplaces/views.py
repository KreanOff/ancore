import json

from django.contrib import messages
from django.contrib.auth import get_user_model
from django.contrib.auth.decorators import login_required
from django.db import transaction
from django.core.exceptions import PermissionDenied
from django.db.models import Case, Count, IntegerField, Max, Q, Value, When
from django.http import Http404, JsonResponse
from django.shortcuts import get_object_or_404, redirect
from core.i18n import t
from core.frontend import render
from django.template.loader import render_to_string
from django.templatetags.static import static
from django.urls import reverse
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.decorators.http import require_GET, require_POST, require_http_methods
from core.api import api_error, api_view
from core.banners import banner_response, banner_transaction

from .forms import WorkplaceBannerForm, WorkplaceDeleteForm, WorkplaceForm
from .models import SidebarFavorite, Workplace, create_workplace_for_user
from .navigation import SIDEBAR_FAVORITE_KEYS, sidebar_favorite_catalog, sidebar_favorites_for_request
from .services import can_manage_team, enable_workspace_url_scope, scoped_workplace_app_path, set_active_workplace, workplace_role, workplaces_for_user, workplace_management_url
from .team_views import team_context


@login_required
def workplaces(request):
    enable_workspace_url_scope(request)
    form = WorkplaceForm(user=request.user)
    workplace_create_modal_open = False

    if request.method == 'POST':
        workplace_create_modal_open = True
        form = WorkplaceForm(request.POST, request.FILES, user=request.user)
        if form.is_valid():
            workplace = create_workplace_for_user(
                request.user,
                form.cleaned_data['name'],
                workplace_photo=(
                    None
                    if form.cleaned_data.get('workplace_photo_crop')
                    else form.cleaned_data.get('workplace_photo')
                ),
                description=form.cleaned_data.get('description', ''),
                avatar=form.cleaned_data.get('avatar', ''),
                disabled_modules=[key for key, _ in form.fields['enabled_modules'].choices if key not in form.cleaned_data['enabled_modules']],
            )
            if form.avatar_mode == 'upload' and form.cleaned_data.get('workplace_photo_crop'):
                form.apply_photo(workplace)
            messages.success(request, t('Miejsce pracy utworzone.'))
            set_active_workplace(request, workplace)
            return redirect(scoped_workplace_app_path(workplace, 'for-you'))
        messages.error(request, t('Nie udało się utworzyć miejsca pracy.'))

    return render_workplaces(request, form=form, workplace_create_modal_open=workplace_create_modal_open)


def render_workplaces(request, *, form=None, workplace_create_modal_open=False, team_workplace=None, add_form=None, edit_form=None):
    active_workplace = getattr(request, 'workplace', None)
    user_workplaces = workplaces_for_user(request.user)
    if active_workplace is not None:
        user_workplaces = user_workplaces.order_by(
            Case(
                When(pk=active_workplace.pk, then=Value(0)),
                default=Value(1),
                output_field=IntegerField(),
            ),
            'name',
            'id',
        )
    user_workplaces = user_workplaces.prefetch_related('memberships').annotate(
        team_member_count=Count('memberships', filter=Q(memberships__is_active=True), distinct=True),
    )
    owned_count = sum(item.owner_id == request.user.pk for item in user_workplaces)
    for workplace in user_workplaces:
        role = ('owner' if workplace.owner_id == request.user.pk else next(
            (member.role for member in workplace.memberships.all()
             if member.user_id == request.user.pk and member.is_active), ''
        ))
        workplace.can_manage_team = role in {'owner', 'admin'}
        workplace.edit_url = workplace_management_url(workplace) + '&tab=main' if workplace.can_manage_team else ''
        workplace.can_delete = role == 'owner' and owned_count > 1
        workplace.delete_url = reverse('workplaces:delete', args=[workplace.pk]) if workplace.can_delete else ''
        workplace.delete_disabled_reason = (
            '' if workplace.can_delete else t('Tylko właściciel może usunąć Workspace.') if role != 'owner'
            else t('Nie możesz usunąć ostatniego miejsca pracy.')
        )
        workplace.viewer_role_label = {'owner': t('Właściciel'), 'admin': 'Administrator', 'member': t('Członek'), 'guest': t('Gość — tylko odczyt')}.get(role, '')
    selected_id = str(team_workplace.pk) if team_workplace else request.GET.get('workspace')
    if selected_id is not None:
        team_workplace = next((workplace for workplace in user_workplaces if str(workplace.pk) == selected_id), None)
        if team_workplace is None:
            raise Http404
    else:
        team_workplace = next((workplace for workplace in user_workplaces if active_workplace and workplace.pk == active_workplace.pk), None)
        team_workplace = team_workplace or next(iter(user_workplaces), None)
    selected_team_context = team_context(request, team_workplace, add_form) if team_workplace else {}
    default_view = 'members' if selected_id is not None else 'workspaces'
    management_view = request.GET.get('view', default_view)
    if management_view not in {'workspaces', 'members', 'links'}:
        management_view = default_view
    if workplace_create_modal_open:
        management_view = 'workspaces'
    if add_form is not None:
        management_view = 'members'
    if edit_form is not None:
        management_view = 'links' if request.POST.get('view') == 'links' else 'workspaces'
    if management_view == 'links' and not selected_team_context.get('can_manage_team'):
        management_view = 'members'
    workplace_edit_modal_open = management_view in {'members', 'links'} or edit_form is not None
    workplace_edit_tab = (
        'main' if not workplace_edit_modal_open or request.GET.get('tab') == 'main' or edit_form is not None
        else management_view
    )
    if management_view in {'members', 'links'}:
        management_view = 'workspaces'
    avatar_edit_form = edit_form
    if avatar_edit_form is None and team_workplace is not None:
        avatar_edit_form = WorkplaceForm(
            instance=team_workplace, user=team_workplace.owner, auto_id='workplace-edit-%s',
        )
    settings_sidebar = None
    if workplace_edit_modal_open and team_workplace is not None:
        settings_base = workplace_management_url(team_workplace)
        settings_sidebar = {
            'name': team_workplace.name, 'tab': workplace_edit_tab,
            'links': {
                'main': settings_base + '&tab=main',
                'members': settings_base + '&view=members',
                **({'links': workplace_management_url(team_workplace, 'links')}
                   if selected_team_context.get('can_manage_team') else {}),
            },
        }
    invalid = any(bound is not None and bound.is_bound and bound.errors for bound in (form, add_form, edit_form))
    return render(request, 'workplaces/workplaces.html', {
        'sidebar_mode': 'workspace-settings' if settings_sidebar else 'settings',
        'workspace_directory_filters': [('', t('Każdy status')), ('active', t('Aktywny')), ('available', t('Dostępny'))],
        'workspace_directory_sorts': [
            ('', t('Kolejność domyślna')), ('name', t('Nazwa A-Z')), ('-name', t('Nazwa Z-A')),
            ('-members', t('Najwięcej członków')), ('members', t('Najmniej członków')),
        ],
        'workspace_settings_sidebar': settings_sidebar,
        'settings_category': 'workspace',
        'workplaces_management_mode': True,
        'workplaces': user_workplaces,
        'form': form if form is not None else WorkplaceForm(user=request.user),
        'active_workplace': active_workplace,
        'workplace_create_modal_open': workplace_create_modal_open,
        'workplace_edit_modal_open': workplace_edit_modal_open,
        'workplace_edit_tab': workplace_edit_tab,
        'edit_form': edit_form,
        'avatar_edit_form': avatar_edit_form,
        **selected_team_context,
        'invite_empty_illustration': static('img/empty-states/invite-links-empty.webp')
        if workplace_edit_tab == 'links' and not selected_team_context['invite_links'] else '',
        'management_view': management_view,
        'show_links': workplace_edit_tab == 'links',
    }, status=400 if invalid and getattr(request, '_react_api', False) else 200)


@login_required
@require_POST
def switch_workplace(request, workplace_id):
    workplace = get_object_or_404(workplaces_for_user(request.user), pk=workplace_id)
    set_active_workplace(request, workplace)
    enable_workspace_url_scope(request)
    next_url = scoped_workplace_app_path(workplace, 'for-you')
    messages.success(request, t('Przełączono na {name}.', name=workplace.name))
    return redirect(next_url)


@login_required
@require_POST
def set_default_workplace(request, workplace_id):
    workplace = get_object_or_404(workplaces_for_user(request.user), pk=workplace_id)
    action = request.POST.get('action')
    if action not in {'set', 'remove'}:
        return api_error(t('Nieprawidłowa operacja domyślnego Workspace.'), 400)
    users = get_user_model().objects.filter(pk=request.user.pk)
    if action == 'set':
        users.update(default_workplace=workplace)
    else:
        # A stale menu cannot remove a preference saved for another Workspace.
        users.filter(default_workplace=workplace).update(default_workplace=None)
    request.user.refresh_from_db(fields=['default_workplace'])
    if getattr(request, '_react_api', False):
        return JsonResponse({'default_workplace_id': (
            str(request.user.default_workplace_id) if request.user.default_workplace_id else None
        )})
    messages.success(request, t('Zaktualizowano domyślny Workspace.'))
    return redirect('workplaces:workplaces')


def _lock_sidebar_favorite_workplace(request, workplace_id):
    available = workplaces_for_user(request.user).values('pk')
    workplace = get_object_or_404(Workplace.objects.select_for_update(), pk=workplace_id, pk__in=available)
    # Membership can have changed while waiting for the Workspace lock.
    if not workplace_role(request.user, workplace):
        raise Http404
    return workplace


@login_required
@require_POST
@transaction.atomic
def toggle_sidebar_favorite(request, workplace_id):
    workplace = _lock_sidebar_favorite_workplace(request, workplace_id)
    item_key = (request.POST.get('item_key') or '').strip()
    action = (request.POST.get('favorite_action') or '').strip()

    unavailable_dashboard = False
    if item_key == 'dashboard' and action == 'add':
        from dashboard.models import DefaultDashboardDismissal
        unavailable_dashboard = DefaultDashboardDismissal.objects.filter(user=request.user, workplace=workplace).exists()

    if item_key not in SIDEBAR_FAVORITE_KEYS or action not in {'add', 'remove'} or unavailable_dashboard:
        if getattr(request, '_react_api', False) or request.headers.get('X-Requested-With') == 'XMLHttpRequest':
            return JsonResponse({'status': 'error', 'message': t('Nieprawidłowa pozycja Favorites.')}, status=400)
        messages.error(request, t('Nie udało się zmienić Favorites.'))
    elif action == 'add':
        next_position = (
            SidebarFavorite.objects.filter(user=request.user, workplace=workplace)
            .aggregate(max_position=Max('position'))['max_position']
        )
        SidebarFavorite.objects.get_or_create(
            user=request.user,
            workplace=workplace,
            item_key=item_key,
            defaults={'position': (next_position if next_position is not None else -1) + 1},
        )
    else:
        SidebarFavorite.objects.filter(
            user=request.user,
            workplace=workplace,
            item_key=item_key,
        ).delete()

    if getattr(request, '_react_api', False):
        from core.shell import favorite_items
        return JsonResponse({'status': 'success', 'favorites': favorite_items(request, workplace)})
    if request.headers.get('X-Requested-With') == 'XMLHttpRequest':
        favorite_keys = list(
            SidebarFavorite.objects.filter(user=request.user, workplace=workplace)
            .values_list('item_key', flat=True)
        )
        favorites = sidebar_favorites_for_request(request, workplace, favorite_keys)
        html = render_to_string(
            'workplaces/includes/sidebar_favorites.html',
            {
                'current_workplace': workplace,
                'sidebar_favorites': favorites,
                'sidebar_next_url': request.POST.get('next') or scoped_workplace_app_path(workplace, 'tasks'),
            },
            request=request,
        )
        return JsonResponse({
            'status': 'success',
            'item_key': item_key,
            'is_favorite': item_key in favorite_keys,
            'html': html,
        })

    next_url = request.POST.get('next') or ''
    if not url_has_allowed_host_and_scheme(
        next_url,
        allowed_hosts={request.get_host()},
        require_https=request.is_secure(),
    ):
        next_url = scoped_workplace_app_path(workplace, 'tasks')
    return redirect(next_url)


@login_required
@require_POST
@transaction.atomic
def reorder_sidebar_favorites(request, workplace_id):
    workplace = _lock_sidebar_favorite_workplace(request, workplace_id)

    try:
        item_order = json.loads(request.POST.get('item_order') or '[]')
    except (TypeError, json.JSONDecodeError):
        item_order = None

    if (
        not isinstance(item_order, list)
        or any(not isinstance(item_key, str) for item_key in item_order)
        or len(item_order) != len(set(item_order))
        or any(item_key not in SIDEBAR_FAVORITE_KEYS for item_key in item_order)
    ):
        return _sidebar_favorite_reorder_error(request, workplace)

    catalog = sidebar_favorite_catalog(workplace)
    favorites = list(SidebarFavorite.objects.filter(user=request.user, workplace=workplace))
    visible_by_key = {favorite.item_key: favorite for favorite in favorites if favorite.item_key in catalog}
    if set(item_order) != visible_by_key.keys():
        return _sidebar_favorite_reorder_error(request, workplace)

    visible_order = iter(visible_by_key[key] for key in item_order)
    ordered = [next(visible_order) if favorite.item_key in visible_by_key else favorite for favorite in favorites]
    if ordered != favorites:
        positions = [favorite.position for favorite in favorites]
        # Tied positions use creation order. Assign distinct positions so the new
        # order holds even for older rows with ties.
        if len(set(positions)) != len(positions):
            positions = range(len(favorites))
        changed = []
        for favorite, position in zip(ordered, positions):
            if favorite.position != position:
                favorite.position = position
                changed.append(favorite)
        SidebarFavorite.objects.bulk_update(changed, ['position'])

    if getattr(request, '_react_api', False):
        from core.shell import favorite_items
        return JsonResponse({'status': 'success', 'favorites': favorite_items(request, workplace)})
    if request.headers.get('X-Requested-With') == 'XMLHttpRequest':
        return JsonResponse({'status': 'success', 'item_order': item_order})

    return redirect(_sidebar_favorite_next_url(request, workplace))


def _sidebar_favorite_reorder_error(request, workplace):
    if getattr(request, '_react_api', False) or request.headers.get('X-Requested-With') == 'XMLHttpRequest':
        return JsonResponse(
            {'status': 'error', 'message': t('Nie udało się zapisać kolejności Favorites.')},
            status=400,
        )
    messages.error(request, t('Nie udało się zapisać kolejności Favorites.'))
    return redirect(_sidebar_favorite_next_url(request, workplace))


def _sidebar_favorite_next_url(request, workplace):
    next_url = request.POST.get('next') or ''
    if not url_has_allowed_host_and_scheme(
        next_url,
        allowed_hosts={request.get_host()},
        require_https=request.is_secure(),
    ):
        return scoped_workplace_app_path(workplace, 'tasks')
    return next_url


@login_required
def workplace_home(request, workplace_slug):
    workplace = get_object_or_404(
        workplaces_for_user(request.user), Q(slug=workplace_slug) | Q(legacy_slug=workplace_slug),
    )
    set_active_workplace(request, workplace)
    enable_workspace_url_scope(request)
    return redirect(scoped_workplace_app_path(workplace, 'for-you'))


@login_required
@require_GET
def banner(request, workplace_id):
    # The settings page may show a different Workspace from the active one.
    workplace = get_object_or_404(workplaces_for_user(request.user), pk=workplace_id)
    return banner_response(workplace)


def _lock_managed_workplace(request, workplace_id):
    # Lock only the selected Workspace, before checking its current management role.
    accessible = workplaces_for_user(request.user).values('pk')
    workplace = get_object_or_404(Workplace.objects.select_for_update(), pk=workplace_id, pk__in=accessible)
    if not can_manage_team(request.user, workplace):
        raise PermissionDenied
    return workplace


@api_view(['GET', 'POST'])
def edit_banner(request, workplace_id):
    if not request.workplace or request.workplace.pk != workplace_id:
        raise PermissionDenied
    if request.method == 'GET':
        if not can_manage_team(request.user, request.workplace):
            raise PermissionDenied
        return JsonResponse(WorkplaceBannerForm(workplace=request.workplace).banner)

    with banner_transaction() as apply_banner:
        workplace = _lock_managed_workplace(request, workplace_id)
        form = WorkplaceBannerForm(request.POST, request.FILES, workplace=workplace)
        if not form.is_valid():
            return api_error(next(iter(form.errors.values()))[0], 400)
        apply_banner(workplace, form)
        workplace.save(update_fields=['banner_preset', 'banner_image', 'banner_x', 'banner_y', 'banner_zoom', 'updated_at'])
    return JsonResponse({
        'banner_url': workplace.banner_url, 'banner_crop': workplace.banner_crop,
        'banner_preset': workplace.banner_choice or workplace.DEFAULT_BANNER,
    })


@login_required
@require_POST
def update_workplace(request, workplace_id):
    with banner_transaction() as apply_banner:
        workplace = _lock_managed_workplace(request, workplace_id)
        form = WorkplaceForm(request.POST, request.FILES, instance=workplace, user=workplace.owner, auto_id='workplace-edit-%s')
        if form.is_valid():
            apply_banner(workplace, form)
            form.save()
    if form.errors:
        return render_workplaces(request, team_workplace=workplace, edit_form=form)
    messages.success(request, t('Ustawienia miejsca pracy zapisane.'))
    if request.POST.get('tab') == 'main':
        return redirect(workplace_management_url(workplace) + '&tab=main')
    return redirect(workplace_management_url(workplace, request.POST.get('view')))


@login_required
@require_http_methods(['GET', 'POST'])
def delete_workplace(request, workplace_id):
    owned = Workplace.objects.filter(owner=request.user)
    if request.method == 'POST':
        with transaction.atomic():
            # Serialize this owner's deletions before checking the last owned Workspace.
            get_user_model().objects.select_for_update().get(pk=request.user.pk)
            workplace = get_object_or_404(owned.select_for_update(of=('self',)), pk=workplace_id)
            replacement = owned.exclude(pk=workplace.pk).first()
            if replacement is None:
                messages.error(request, t('Nie możesz usunąć ostatniego miejsca pracy.'))
                return redirect('workplaces:workplaces')
            # Validate against the locked, current name, including a rename since GET.
            form = WorkplaceDeleteForm(request.POST, workplace=workplace)
            if form.is_valid():
                was_active = getattr(request, 'workplace', None) and request.workplace.pk == workplace.pk
                workplace.delete()
                if was_active:
                    set_active_workplace(request, replacement)
                messages.success(request, t('Miejsce pracy usunięte.'))
                return redirect('workplaces:workplaces')
    else:
        workplace = get_object_or_404(owned, pk=workplace_id)
        if not owned.exclude(pk=workplace.pk).exists():
            raise PermissionDenied(t('Nie możesz usunąć ostatniego miejsca pracy.'))
        form = WorkplaceDeleteForm(workplace=workplace)
    return render(request, 'workplaces/form_page.html', {
        'sidebar_mode': 'settings', 'settings_category': 'workspace', 'workplaces_management_mode': True,
        'modal': {'title': t('Usuń Workspace'), 'form': form, 'action': request.get_full_path(),
                  'return_url': reverse('workplaces:workplaces')},
    }, status=400 if form.is_bound else 200)
