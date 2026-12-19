"""Explicit account membership, authorized independently of the active Workspace."""
import uuid

from django.contrib import messages
from django.contrib.auth import get_user_model
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied
from django.db import transaction
from django.db.models import Case, Q, Value, When
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect
from django.template.loader import render_to_string
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET, require_POST, require_http_methods
from django import forms
from core.i18n import lazy_t, t
from accounts.avatar import account_avatar
from accounts.models import PUBLIC_USERNAME_RE, normalize_public_username

from .models import Workplace, WorkplaceMembership
from .services import can_manage_team, workplace_role, workplaces_for_user, workplace_management_url


class TeamRoleSelect(forms.Select):
    def create_option(self, name, value, label, selected, index, subindex=None, attrs=None):
        option = super().create_option(name, value, label, selected, index, subindex, attrs)
        icon = {'member': 'user-round', 'admin': 'shield-check', 'guest': 'eye'}.get(str(value))
        if icon:
            option['attrs']['data-ancore-option-icon'] = icon
        return option


class AccountIdentitiesInput(forms.TextInput):
    def value_from_datadict(self, data, files, name):
        if hasattr(data, 'getlist'):
            values = data.getlist(name)
            if len(values) > 1:
                return values
        return super().value_from_datadict(data, files, name)

    def format_value(self, value):
        if isinstance(value, (list, tuple)):
            return None
        return super().format_value(value)


class AccountIdentitiesField(forms.CharField):
    def clean(self, value):
        values = value if isinstance(value, (list, tuple)) else [value]
        clean_identity = super().clean
        return [clean_identity(identity) for identity in values or [None]]


def resolve_accounts(identities, users):
    ids = [
        int(identity) if identity.isascii() and identity.isdecimal() and len(identity) <= 18 else None
        for identity in identities
    ]
    if len(identities) == 1 and ids[0] is None:
        username = normalize_public_username(identities[0])
        if PUBLIC_USERNAME_RE.fullmatch(username):
            try:
                return ids, [users.get(username__iexact=username)]
            except (users.model.DoesNotExist, users.model.MultipleObjectsReturned):
                pass
        return ids, [None]
    # Lock accounts in a consistent order when batches overlap.
    people_by_id = {person.pk: person for person in users.filter(pk__in=ids).order_by('pk')}
    return ids, [people_by_id.get(user_id) for user_id in ids]


def search_accounts(users, query):
    if len(query) < 2 or len(query) > 254:
        return []
    for term in query.split():
        users = users.filter(
            Q(first_name__icontains=term) | Q(middle_name__icontains=term)
            | Q(last_name__icontains=term) | Q(username__icontains=term)
            | Q(email__icontains=term)
        )
    return list(users.exclude(email='').order_by(
        Case(When(email__iexact=query, then=Value(0)), default=Value(1)),
        'first_name', 'middle_name', 'last_name', 'email', 'pk',
    )[:11])


class AddMemberForm(forms.Form):
    user_id = AccountIdentitiesField(
        label=lazy_t('ID konta Ancore'), max_length=150,
        widget=AccountIdentitiesInput(attrs={'class': 'form-input', 'autocomplete': 'off'}),
        help_text=lazy_t('Wpisz ID Ancore, np. @jan.nowak, lub wybierz konto z podpowiedzi.'),
    )
    role = forms.ChoiceField(label=lazy_t('Rola'), choices=[('member', lazy_t('Członek')), ('admin', 'Administrator'), ('guest', lazy_t('Gość — tylko odczyt'))], widget=TeamRoleSelect(attrs={'class': 'form-select'}))

    def __init__(self, *args, workplace, actor, lock_accounts=False, **kwargs):
        super().__init__(*args, **kwargs)
        self.workplace = workplace
        self.actor_is_owner = workplace.owner_id == actor.pk
        self.lock_accounts = lock_accounts
        self.selected_ids = []
        if not self.actor_is_owner:
            self.fields['role'].choices = [('member', t('Członek')), ('guest', t('Gość — tylko odczyt'))]

    def clean_user_id(self):
        identities = self.cleaned_data['user_id']
        user_model = get_user_model()
        users = user_model.objects.filter(is_active=True).exclude(pk=self.workplace.owner_id)
        if self.lock_accounts:
            users = users.select_for_update()
        ids, people = resolve_accounts(identities, users)

        memberships = {
            membership.user_id: membership for membership in
            self.workplace.memberships.filter(user_id__in=[person.pk for person in people if person])
        }
        errors, selected = [], {}
        for index, person in enumerate(people, start=1):
            membership = memberships.get(person.pk) if person else None
            if person is None:
                error = t('Wybierz istniejące, aktywne konto Ancore.')
            elif membership and not self.actor_is_owner and membership.role in {'admin', 'owner'}:
                error = t('Tylko właściciel może zarządzać dostępem administratora.')
            elif membership and membership.is_active:
                error = t('Ta osoba jest już członkiem Workspace.')
            else:
                selected[person.pk] = person
                continue
            errors.append(t('Pozycja {index}. {error}', index=index, error=error) if len(people) > 1 else error)

        self.selected_ids = [str(user_id) for user_id in dict.fromkeys(ids) if user_id in selected]
        if errors:
            raise forms.ValidationError(errors)
        return list(selected.values())


@login_required
@require_GET
@never_cache
def member_candidates(request, workplace_id):
    """Account directory suggestions for managers of the explicitly chosen team."""
    workplace = get_object_or_404(workplaces_for_user(request.user), pk=workplace_id)
    if not can_manage_team(request.user, workplace):
        raise PermissionDenied
    query = (request.GET.get('q') or '').strip()
    if len(query) < 2 or len(query) > 254:
        return JsonResponse({'results': [], 'has_more': False})
    users = (get_user_model().objects.filter(is_active=True).exclude(email='')
             .exclude(pk=workplace.owner_id)
             .exclude(pk__in=workplace.memberships.filter(is_active=True).values('user_id')))
    if workplace.owner_id != request.user.pk:
        users = users.exclude(pk__in=workplace.memberships.filter(role__in=['admin', 'owner']).values('user_id'))
    matches = search_accounts(users, query)
    results = [{
        'id': str(user.pk), 'email': user.email,
        'name': user.get_full_name() or user.username,
        **({'avatar': account_avatar(user)} if getattr(request, '_react_api', False) else
           {'html': render_to_string('workplaces/includes/invitation_person.html', {'person': user})}),
    } for user in matches[:10]]
    return JsonResponse({'results': results, 'has_more': len(matches) > 10})


@login_required
@require_http_methods(['GET', 'POST'])
def team(request, workplace_id):
    workplace = get_object_or_404(workplaces_for_user(request.user), pk=workplace_id)
    if request.method == 'GET':
        return redirect(workplace_management_url(workplace, request.GET.get('view')))
    with transaction.atomic():
        workplace = get_object_or_404(Workplace.objects.select_for_update(), pk=workplace_id)
        if not can_manage_team(request.user, workplace):
            raise PermissionDenied
        form = AddMemberForm(request.POST, workplace=workplace, actor=request.user, lock_accounts=True)
        if form.is_valid():
            people, role = form.cleaned_data['user_id'], form.cleaned_data['role']
            for person in people:
                membership, created = WorkplaceMembership.objects.get_or_create(
                    workplace=workplace, user=person, defaults={'role': role},
                )
                if not created:
                    membership.role, membership.is_active = role, True
                    membership.save(update_fields=['role', 'is_active'])
            messages.success(
                request,
                t('Osoba została dodana do Workspace.') if len(people) == 1
                else t('Dodano osoby do Workspace ({count}).', count=len(people)),
            )
            return redirect(workplace_management_url(workplace))
    from .views import render_workplaces
    return render_workplaces(request, team_workplace=workplace, add_form=form)


def team_context(request, workplace, add_form=None):
    """Read one accessible team's details for the shared management screen."""
    members = list(workplace.memberships.filter(is_active=True).select_related('user').order_by('role', 'user__email'))
    members.sort(key=lambda member: (member.user_id != workplace.owner_id, member.role != 'admin', member.user.email))
    role = workplace_role(request.user, workplace)
    from .invitations import InviteLinkForm, active_invite_links
    for member in members:
        member.can_change = member.user_id != workplace.owner_id and (
            role == 'owner' or (role == 'admin' and member.role in {'member', 'guest'})
        )
    return {
        'team_workplace': workplace, 'members': members,
        'member_directory_filters': [('', t('Każda rola')), *WorkplaceMembership.Role.choices],
        'member_directory_sorts': [('', t('Kolejność domyślna')), ('name', t('Nazwa A-Z')), ('-name', t('Nazwa Z-A'))],
        'invite_directory_filters': [('', t('Każda rola')), *InviteLinkForm.base_fields['role'].choices],
        'invite_directory_sorts': [('', t('Najnowsze')), ('oldest', t('Najstarsze'))],
        'add_form': add_form if add_form is not None else AddMemberForm(workplace=workplace, actor=request.user),
        'add_selected': add_form.selected_ids if add_form is not None else [],
        'can_manage_team': role in {'owner', 'admin'}, 'is_team_owner': role == 'owner',
        'link_form': InviteLinkForm() if role in {'owner', 'admin'} else None,
        'invite_links': active_invite_links(workplace.invite_links) if role in {'owner', 'admin'} else [],
    }


def _invalidate_office_sessions(workplace):
    # A coauthor's callback can persist changes made by another participant.
    from documents.models import Document, WorkspaceDocument
    for model in (Document, WorkspaceDocument):
        model.objects.filter(owner=workplace.owner, workplace=workplace).update(office_key=uuid.uuid4())


@login_required
@require_POST
def member_update(request, workplace_id, member_id):
    with transaction.atomic():
        workplace = get_object_or_404(Workplace.objects.select_for_update(), pk=workplace_id)
        role = workplace_role(request.user, workplace)
        member = get_object_or_404(WorkplaceMembership, pk=member_id, workplace=workplace)
        if member.user_id == workplace.owner_id or role not in {'owner', 'admin'} or (role == 'admin' and member.role not in {'member', 'guest'}):
            raise PermissionDenied
        action = request.POST.get('action')
        if action == 'remove':
            member.delete()
            # End existing shared editor sessions too: a coauthor's old callback
            # URL could otherwise keep a removed user's editing session alive.
            _invalidate_office_sessions(workplace)
            messages.success(request, t('Dostęp odebrany. Dane zespołu pozostały w Workspace.'))
        elif action == 'role' and role == 'owner' and request.POST.get('role') in {'admin', 'member', 'guest'}:
            new_role = request.POST['role']
            loses_write_access = (
                member.is_active and member.role != WorkplaceMembership.Role.GUEST
                and new_role == WorkplaceMembership.Role.GUEST
            )
            member.role = new_role
            member.save(update_fields=['role'])
            if loses_write_access:
                _invalidate_office_sessions(workplace)
            messages.success(request, t('Rola zmieniona.'))
        else:
            raise PermissionDenied
    return redirect(workplace_management_url(workplace))
