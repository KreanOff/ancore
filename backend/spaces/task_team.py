"""Independent task access with the shared member table and sharing dialogs."""
from types import SimpleNamespace
from django import forms
from django.contrib.auth.decorators import login_required
from django.core.exceptions import PermissionDenied
from django.db import transaction
from django.db.models import Q
from django.http import Http404, JsonResponse
from django.template.loader import render_to_string
from django.views.decorators.http import require_GET, require_http_methods
from core.i18n import lazy_t, t
from core.list_window import window_page, window_payload
from workplaces.models import Workplace
from workplaces.team_views import TeamRoleSelect
from .access import editable_to, task_people
from .models import Space, SpaceTask, SpaceTaskMembership
from .services import space_url, record


class ShareForm(forms.Form):
    compact = True

    email = forms.EmailField(label=lazy_t('Konto Ancore'), widget=forms.TextInput(attrs={
        'class': 'form-input', 'autocomplete': 'off', 'spellcheck': 'false',
        'placeholder': lazy_t('Wpisz imię, nazwisko, ID Ancore lub e-mail'),
        'data-team-invite-search': '', 'role': 'combobox', 'aria-autocomplete': 'list',
        'aria-expanded': 'false',
    }))
    role = forms.ChoiceField(label=lazy_t('Rola'), choices=SpaceTaskMembership._meta.get_field('role').choices,
                             widget=TeamRoleSelect(attrs={'class': 'form-select'}))

    def __init__(self, *args, task, actor, **kwargs):
        super().__init__(*args, **kwargs)
        self.task = task
        self.fields['email'].widget.attrs.update({'id': 'task-team-person-search', 'aria-controls': 'task-team-invite-results', 'aria-describedby': 'task-team-invite-search-status'})
        self.fields['role'].widget.attrs['id'] = 'task-team-invite-role'
        self.fields['role'].choices = [('member', t('Członek')), ('admin', 'Administrator'), ('observer', t('Obserwator'))]
        self.fields['role'].help_text = t('Obserwator może tylko przeglądać zadanie i jego zawartość.')
        if task.visibility == 'private' and actor.pk != task.private_owner_id:
            self.fields['role'].choices = [('member', t('Członek')), ('observer', t('Obserwator'))]

    def clean_email(self):
        if self.task.visibility != 'private':
            raise forms.ValidationError(t('Zadanie publiczne dziedziczy dostęp. Najpierw zapisz widoczność „Prywatne”.'))
        people = task_people(self.task).filter(email__iexact=self.cleaned_data['email'])
        if people.count() != 1:
            raise forms.ValidationError(t('Wybierz osobę z dostępem do przestrzeni i zadania nadrzędnego.'))
        self.recipient = people.get()
        if self.recipient.pk == self.task.private_owner_id or self.task.memberships.filter(user=self.recipient).exists():
            raise forms.ValidationError(t('Ta osoba ma już dostęp do zadania.'))
        return self.recipient.email


def team_context(request, task):
    from .task_views import manages_task
    can_edit = editable_to(SpaceTask.objects.all(), request.user).filter(pk=task.pk).exists()
    manager = can_edit and manages_task(request, task)
    owner = manager and (task.visibility == 'public' or request.user.pk == task.private_owner_id)
    people = task_people(task).order_by('first_name', 'last_name', 'email', 'pk')
    if task.visibility == 'private':
        members = list(task.memberships.filter(user__in=people).exclude(user_id=task.private_owner_id)
                       .select_related('user').order_by('role', 'user__email', 'pk'))
        for member in members:
            member.can_change = manager and (owner or member.role in {'member', 'observer'})
        if task.private_owner_id:
            members.insert(0, SimpleNamespace(user=task.private_owner, user_id=task.private_owner_id, pk='owner', get_role_display=t('Właściciel'), created_at=task.created_at, can_change=False))
    else:
        roles = dict(task.space.memberships.values_list('user_id', 'role'))
        members = [SimpleNamespace(user=person, user_id=person.pk, pk=person.pk, can_change=False,
                   get_role_display=t('Właściciel') if person.pk == (task.space.private_owner_id or task.space.user_id) else dict(SpaceTaskMembership._meta.get_field('role').choices).get(roles.get(person.pk), t('Dostęp odziedziczony')),
                   created_at=task.created_at if person.pk == task.space.user_id else None) for person in people]
    # Inherited roles and the private owner are resolved before filtering and paging.
    def member_name(member):
        return member.user.get_full_name() or member.user.email or member.user.username

    def role_label(member):
        return member.get_role_display() if callable(member.get_role_display) else member.get_role_display

    roles_for_filter = {role_label(member) for member in members}
    query = request.GET.get('members_q', '').strip()[:120]
    role = request.GET.get('members_role', '')
    sort = request.GET.get('members_sort', '')
    if query:
        members = [member for member in members
                   if query.casefold() in f'{member_name(member)} {member.user.email}'.casefold()]
    if role:
        members = [member for member in members if role_label(member) == role]
    if sort in {'asc', 'desc'}:
        members.sort(key=lambda member: member_name(member).casefold(), reverse=sort == 'desc')
    else:
        sort = 'default'
    page = window_page(members, request, page_parameter='members_page')
    detail_url = space_url(request, task.space, f'tasks/{task.work_item.key}/')
    return {'project': task, 'team_app': 'spaces', 'team_name': task.title, 'team_kind': 'task', 'team_prefix': f'space-task-{task.pk}-',
            'members': page.object_list,
            'members_pagination': window_payload(request, page, detail_url, extra={'tab': 'members'}),
            'members_filters': {'query': query, 'role': role, 'sort': sort},
            'can_manage_team': manager, 'is_team_owner': owner,
            'member_role_options': sorted(roles_for_filter),
            'can_select_team_members': any(member.can_change for member in page),
            'share_form': ShareForm(task=task, actor=request.user), 'team_url': space_url(request, task.space, f'tasks/{task.work_item.key}/team/')}


def payload(request, task):
    context = team_context(request, task)
    if getattr(request, '_react_api', False):
        from .frontend import task_members_payload
        return task_members_payload(context)
    return {'members': render_to_string('tasks/includes/project_members_panel.html', context, request=request),
            'modals': render_to_string('tasks/includes/project_team_modals.html', context, request=request), 'can_manage': context['can_manage_team']}


@login_required
@require_http_methods(['GET', 'POST'])
def team(request, space_pk, key):
    from .task_views import manages_task, posted_id, _positive_id
    from .views import task_item
    item = task_item(request, space_pk, key)
    if request.method == 'GET':
        return JsonResponse(payload(request, item.task))
    with transaction.atomic():
        Workplace.objects.select_for_update().get(pk=request.workplace.pk)
        Space.objects.select_for_update().get(pk=item.space_id)
        item = task_item(request, space_pk, key)
        task = SpaceTask.objects.select_for_update().get(pk=item.task_id)
        if not manages_task(request, task) or not editable_to(SpaceTask.objects.all(), request.user).filter(pk=task.pk).exists():
            raise PermissionDenied
        owner = request.user.pk == task.private_owner_id
        action = request.POST.get('action')
        if action == 'share':
            form = ShareForm(request.POST, task=task, actor=request.user)
            if not form.is_valid():
                return JsonResponse({'errors': form.errors.get_json_data()}, status=400)
            SpaceTaskMembership.objects.create(task=task, user=form.recipient, role=form.cleaned_data['role'])
        elif action in {'role', 'remove'}:
            if action == 'remove':
                submitted_ids = request.POST.get('member_ids', request.POST.get('member_id', ''))
                ids = {_positive_id(value) for value in submitted_ids.split(',')}
            else:
                ids = {posted_id(request, 'member_id')}
            if task.visibility != 'private':
                raise PermissionDenied
            selected = task.memberships.filter(pk__in=ids, user__in=task_people(task))
            members = list(selected.select_for_update())
            if len(members) != len(ids):
                raise Http404
            if any(member.user_id == task.private_owner_id or (not owner and member.role == 'admin') for member in members):
                raise PermissionDenied
            if action == 'remove':
                selected.delete()
            elif request.POST.get('role') in ({'admin', 'member', 'observer'} if owner else {'member', 'observer'}):
                member = members[0]
                member.role = request.POST['role']
                member.save(update_fields=['role'])
            else:
                raise PermissionDenied
        else:
            return JsonResponse({'error': t('Nieprawidłowa operacja.')}, status=400)
        record(item, request.user, 'updated', 'zmienił dostęp do zadania')
        return JsonResponse({'ok': True, **payload(request, task)})


@login_required
@require_GET
def candidates(request, space_pk, key):
    from .task_views import manages_task
    from .views import task_item
    task = task_item(request, space_pk, key).task
    if not manages_task(request, task) or not editable_to(SpaceTask.objects.all(), request.user).filter(pk=task.pk).exists():
        raise PermissionDenied
    query = request.GET.get('q', '').strip()
    if len(query) < 2:
        return JsonResponse({'results': [], 'has_more': False})
    people = task_people(task).exclude(pk=task.private_owner_id).exclude(pk__in=task.memberships.values('user_id'))
    for term in query.split():
        people = people.filter(Q(first_name__icontains=term) | Q(last_name__icontains=term) | Q(middle_name__icontains=term) | Q(username__icontains=term) | Q(email__icontains=term))
    people = list(people[:11])
    if getattr(request, '_react_api', False):
        from accounts.avatar import account_avatar
        return JsonResponse({'results': [{'email': person.email, 'name': person.get_full_name() or person.username, 'avatar': account_avatar(person)} for person in people[:10]], 'has_more': len(people) > 10})
    return JsonResponse({'results': [{'email': person.email, 'name': person.get_full_name() or person.username,
        'html': render_to_string('workplaces/includes/invitation_person.html', {'person': person})} for person in people[:10]], 'has_more': len(people) > 10})
