"""Task screens remain inside the owning space and never invoke legacy Tasks views."""
from django.contrib.auth.decorators import login_required
import json
from datetime import datetime, timedelta
from core.i18n import lazy_t, t
from core.list_window import directory_query_choices, window_page, window_payload
from django.db.models import F, Prefetch, Q, Sum, Value
from django.db.models.functions import Concat, Lower
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.http import Http404, JsonResponse
from django.shortcuts import get_object_or_404, redirect
from core.frontend import render
from django.template.loader import render_to_string
from django.utils import timezone, translation
from django.utils.formats import date_format
from django.views.decorators.clickjacking import xframe_options_sameorigin
from django.views.decorators.http import require_GET, require_http_methods

from core.file_icons import file_icon_variant
from core.upload_validation import (
    ATTACHMENT_ALLOWED_EXTENSIONS, MAX_COMMENT_ATTACHMENTS, attachment_download_response,
    attachment_max_size, validate_comment_attachments,
)
from dashboard.recent import remember_view
from dashboard.collaboration import comment_mention_metadata, mention_choices
from documents.previews import build_preview, inline_preview_response
from workplaces.models import Workplace
from workplaces.policy import restrict_page
from .access import editable_to, require_editable, visible_to, tree_ids, task_people
from .description import task_description_html
from .forms import SubtaskForm, MemberForm, TaskEditForm, WorkLogForm
from .frontend import item_payload, task_preview_payload
from .models import Space, SpaceTask, SpaceTaskFile, SpaceTaskMembership, SpaceTaskWorkLog
from .services import manage_space, record, set_status, space_url, task_subtasks_url, task_url, visible_items
from .views import base_context, decorate_items, dialog_response, space_object, task_item
from .workflow import assert_snapshot


ATTACHMENT_VARIANTS = {ext: file_icon_variant(ext) for ext in sorted(ATTACHMENT_ALLOWED_EXTENSIONS)}
TASK_TABS = [('main', lazy_t('Główna'), 'file-text'), ('subtasks', lazy_t('Podzadania'), 'list-checks'),
             ('work-log', lazy_t('Dziennik pracy'), 'clock'), ('members', lazy_t('Udostępnienia'), 'users'),
             ('history', lazy_t('Historia'), 'rotate-ccw')]


def return_url(request, space):
    params = request.GET.copy()
    params.pop('tab', None)
    for name in ('files_page', 'comments_page', 'history_page', 'subtasks_page', 'subtasks_q',
                 'subtasks_status', 'subtasks_sort', 'members_page', 'members_q', 'members_role',
                 'members_sort', 'work_log_page', 'work_log_limit', 'work_log_q', 'work_log_author', 'work_log_sort'):
        params.pop(name, None)
    params['view'] = params.get('view') if params.get('view') in {'list', 'board', 'backlog', 'timeline', 'overview', 'reports'} else 'list'
    return space_url(request, space, '?') + params.urlencode()


def manages_task(request, task):
    if task.visibility == 'private':
        return task.private_owner_id == request.user.pk or task.memberships.filter(user=request.user, role='admin').exists()
    return manage_space(request, task.space)


def attach_files(task, files, activity, saved_files):
    for uploaded in files:
        file = SpaceTaskFile(task=task, activity=activity, filename=uploaded.name, file_size=uploaded.size)
        file.file.save(uploaded.name, uploaded, save=False)
        saved_files.append(file.file)
        file.save()


def posted_id(request, name):
    return _positive_id(str(request.POST.get(name, '')))


def _positive_id(value):
    if not value.isdecimal() or len(value) > 18 or int(value) < 1:
        raise Http404
    return int(value)


@translation.override('pl')
def property_snapshot(task, item):
    def datetime_label(value):
        return date_format(timezone.localtime(value), 'd.m.Y H:i') if value else '—'

    assignee = task.assignee
    return {'tytuł': task.title, 'opis': task.description, 'priorytet': task.get_priority_display(),
            'kategoria zadania': task.get_task_type_display(), 'grupa': task.get_task_group_display(),
            'przypisane do': (assignee.get_full_name() or assignee.email or assignee.username) if assignee else '—',
            'planowane rozpoczęcie': datetime_label(item.start_at),
            'termin wykonania': datetime_label(task.due_at), 'przypomnienie': datetime_label(task.reminder_at),
            'widoczność': 'Prywatne' if task.visibility == 'private' else 'Publiczne',
            'typ zgłoszenia': item.get_work_type_display(), 'tagi': ', '.join(task.tags.values_list('name', flat=True))}


def property_changes(before, after):
    return [{'field': key, 'from_label': before[key] or '—', 'to_label': after[key] or '—'} for key in before if before[key] != after[key]]


def merge_edit_fields(posted, current_form):
    """Merge edited fields with live values, including unchanged planning."""
    try:
        fields = json.loads(posted['autosave_fields'])
    except (ValueError, TypeError):
        raise ValidationError(t('Nieprawidłowe pola zapisu zadania.'))
    allowed = current_form.fields
    if not isinstance(fields, list) or any(not isinstance(name, str) or name not in allowed for name in fields):
        raise ValidationError(t('Nieprawidłowe pola zapisu zadania.'))
    for name, field in current_form.fields.items():
        if name not in fields:
            value = current_form.initial.get(name, field.initial)
            # Preserve the exact instant (including its offset during a repeated
            # DST hour) when autosave did not edit this datetime.
            value = value.isoformat() if isinstance(value, datetime) else field.widget.format_value(field.prepare_value(value))
            posted.setlist(name, value if isinstance(value, list) else [value] if value is not None else [])
    return posted, set(fields)


def form_display_value(form, name):
    field = form[name]
    return field.field.widget.format_value(field.value()) or ''


def task_edit_post_data(request, form):
    posted = request.POST.copy()
    if 'autosave_fields' not in posted:
        # A regular HTML form sends every visible control. Keep exact stored
        # timestamps when their minute-precision controls were left alone.
        fields = {name for name, field in form.fields.items() if not field.disabled and not field.widget.is_hidden}
        fields -= {name for name in ('start_at', 'due_at', 'reminder_at')
                   if posted.get(name, '') == form_display_value(form, name)}
        # An inaccessible former relation is rendered as the empty choice.
        for name in fields & {'assignee', 'epic', 'sprint'}:
            initial = form.initial.get(name)
            if initial and not posted.get(name) and not form.fields[name].queryset.filter(pk=initial.pk).exists():
                fields.remove(name)
        posted['autosave_fields'] = json.dumps(sorted(fields))
    return merge_edit_fields(posted, form)


def task_edit_return_url(request, task):
    if task.parent_id:
        return task_subtasks_url(request, task)
    url = task_url(request, task)
    tab = request.GET.get('tab')
    return f'{url}&tab={tab}' if any(key == tab for key, _, _ in TASK_TABS) else url


def task_edit_response(request, item, form, error=''):
    return render(request, 'spaces/task_edit.html', {
        'form': form,
        'space': item.space,
        'edit_title': t('Edytuj zadanie {key}', key=item.key),
        'action': request.get_full_path(),
        'return_url': task_edit_return_url(request, item.task),
        'error': error,
        'show_today_sidebar': False,
    }, status=400 if error else 200)


def work_log_context(request, task):
    entries = task.work_logs.select_related('author')
    params = request.GET.copy()
    if request.POST.get('work_log_page'):
        params['work_log_page'] = request.POST['work_log_page']
    query = params.get('work_log_q', '').strip()[:120]
    authors = list(entries.order_by('author__first_name', 'author__last_name', 'author_id').values_list(
        'author_id', 'author__first_name', 'author__last_name', 'author__username',
    ).distinct())
    author_options = [('', t('Wszyscy autorzy'))]
    author_options.extend(
        (str(pk), f'{first} {last}'.strip() or username) if pk else ('deleted', t('Usunięte konto'))
        for pk, first, last, username in authors
    )
    author = params.get('work_log_author', '')
    author = author if author in dict(author_options) else ''
    sorts = {
        'latest': (t('Najnowsze'), ('-started_at', '-pk')),
        'oldest': (t('Najstarsze'), ('started_at', 'pk')),
        'longest': (t('Najdłuższe'), ((F('ended_at') - F('started_at')).desc(), '-pk')),
    }
    sort = params.get('work_log_sort', '')
    sort = sort if sort in sorts else 'latest'
    sort_label, order = sorts[sort]
    if query:
        entries = entries.alias(author_name=Concat('author__first_name', Value(' '), 'author__last_name')).filter(
            Q(description__icontains=query) | Q(author_name__icontains=query) | Q(author__username__icontains=query),
        )
    if author:
        entries = entries.filter(author_id=None if author == 'deleted' else int(author))
    duration = entries.aggregate(total=Sum(F('ended_at') - F('started_at')))['total'] or timedelta()
    total = int(duration.total_seconds() // 60)
    entries = entries.order_by(*order)
    page = window_page(entries, request, limit_parameter='work_log_limit', page_parameter='work_log_page', parameters=params)
    for entry in page:
        hours, minutes = divmod(entry.duration_minutes, 60)
        entry.form_values = json.dumps({'id': entry.pk, 'duration_minutes': entry.duration_minutes,
            'hours': hours, 'minutes': minutes,
            'started_at': timezone.localtime(entry.started_at).strftime('%Y-%m-%dT%H:%M'),
            'ended_at': timezone.localtime(entry.ended_at).strftime('%Y-%m-%dT%H:%M'), 'description': entry.description})
    toolbar_params = params.copy()
    for key in ('work_log_limit', 'work_log_page', 'work_log_q', 'work_log_author', 'work_log_sort'):
        toolbar_params.pop(key, None)
    toolbar_params['tab'] = 'work-log'
    if author:
        toolbar_params['work_log_author'] = author
    if sort != 'latest':
        toolbar_params['work_log_sort'] = sort

    def option_url(key, value):
        options = toolbar_params.copy()
        options['work_log_q'] = query
        options[key] = value
        return request.path + '?' + options.urlencode()

    pagination = window_payload(request, page, extra={'tab': 'work-log'}, parameters=params)
    return {'work_log_page': page, 'work_log_pagination': pagination, 'work_log_total_minutes': total, 'work_log_total_label': t('{hours} godz. {minutes} min', hours=total // 60, minutes=format(total % 60, '02d')),
            'work_log_query': query, 'work_log_search_url': request.path,
            'work_log_search_params': [(key, value) for key, values in toolbar_params.lists() for value in values],
            'work_log_toolbar': {
                'filter': {'label': t('Filtruj wpisy według autora'), 'field': t('Autor'), 'active': bool(author), 'choices': directory_query_choices(
                    author_options, author, lambda value: option_url('work_log_author', value),
                )},
                'sort': {'label': t('Sortowanie wpisów'), 'current': sort_label, 'choices': directory_query_choices(
                    [(key, choice[0]) for key, choice in sorts.items()], sort, lambda value: option_url('work_log_sort', value),
                )},
            },
            'work_log_previous_url': pagination['previous'], 'work_log_next_url': pagination['next']}



@login_required
@require_http_methods(['GET', 'POST'])
def edit_page(request, space_pk, key):
    item = task_item(request, space_pk, key)
    task, space = item.task, item.space
    require_editable(SpaceTask.objects.filter(pk=task.pk), request.user)
    form = TaskEditForm(request=request, space=space, item=item)
    if request.method == 'GET':
        return task_edit_response(request, item, form)

    try:
        with transaction.atomic():
            Workplace.objects.select_for_update().get(pk=request.workplace.pk)
            Space.objects.select_for_update().get(pk=space.pk)
            space = space_object(request, space.pk)
            task = SpaceTask.objects.select_for_update().get(pk=task.pk)
            require_editable(SpaceTask.objects.filter(pk=task.pk), request.user)
            item = task_item(request, space_pk, key)
            current_form = TaskEditForm(request=request, space=space, item=item)
            posted, changed_fields = task_edit_post_data(request, current_form)
            form = TaskEditForm(posted, request=request, space=space, item=item, changed_fields=changed_fields)
            if not form.is_valid():
                raise ValidationError(t('Popraw oznaczone pola.'))
            data = form.cleaned_data
            old = property_snapshot(task, item)
            old_relations_dates = (task.assignee_id, task.due_at, task.reminder_at)
            planning_fields = ('work_type', 'sprint_id', 'epic_id', 'points', 'start_at', 'in_backlog', 'custom_values')
            old_planning = [getattr(item, name) for name in planning_fields]
            previous = {'title': task.title, 'priority': task.priority, 'work_type': item.work_type}
            target = data['status']
            if changed_fields & {'status', 'in_backlog', 'sprint'}:
                assert_snapshot(item, request.POST)
            planning_backlog = data.get('in_backlog') if changed_fields & {'in_backlog', 'sprint'} else None
            if target != item.status and next((status for status in space.statuses if status['key'] == target), {}).get('category') == 'closed':
                data['in_backlog'] = False
                planning_backlog = False
            set_status(request, item, target, in_backlog=planning_backlog, direct_status_edit=True)
            task.refresh_from_db()
            for name in ('title', 'description', 'priority', 'assignee', 'due_at', 'task_type', 'task_group', 'reminder_at'):
                if name in changed_fields:
                    setattr(task, name, data[name])
            if 'visibility' in changed_fields:
                task.visibility = data['visibility']
            task.private_owner = (task.private_owner or request.user) if task.visibility == 'private' else None
            task.save()
            if task.visibility == 'public':
                task.memberships.all().delete()
            if 'tags' in changed_fields:
                task.tags.set(data['tags'])
            item.refresh_from_db()
            for name in ('work_type', 'sprint', 'epic', 'points', 'start_at', 'in_backlog'):
                if name in data and (name in changed_fields or name == 'in_backlog' and 'sprint' in changed_fields):
                    setattr(item, name, data[name])
            custom_values = {f['key']: str(data['custom_' + f['key']]) if data.get('custom_' + f['key']) is not None else ''
                             for f in space.configuration.settings.get('fields', []) if 'custom_' + f['key'] in changed_fields}
            item.custom_values = {**item.custom_values, **custom_values}
            item.save()
            changes = property_changes(old, property_snapshot(task, item))
            if (changes or old_relations_dates != (task.assignee_id, task.due_at, task.reminder_at)
                    or old_planning != [getattr(item, name) for name in planning_fields]):
                record(item, request.user, 'updated', 'zaktualizował zadanie', {'before': previous, 'changes': changes})
    except ValidationError as exc:
        if form.is_bound:
            # Render unchanged dates as local controls after validating the exact stored instants.
            for name in {'start_at', 'due_at', 'reminder_at'} - changed_fields:
                form.data[name] = form_display_value(current_form, name)
            for name in ('source_status', 'source_in_backlog'):
                if name in request.POST:
                    form.data[name] = request.POST[name]
        return task_edit_response(request, item, form, ' '.join(exc.messages))
    return redirect(task_edit_return_url(request, task))


def attachment_context(request, task):
    files = task.attachments.filter(activity__isnull=True).order_by('-pk')
    page = window_page(files, request, page_parameter='files_page')
    return {'files': page, 'files_pagination': window_payload(request, page, extra={'tab': 'main'})}


def task_lists(request, task):
    # The surrounding space owns "page". Each panel has an independent parameter.
    activities = visible_to(task.activities.all(), request.user).select_related('actor').order_by('-created_at', '-pk')
    # Reuse the current task for every file URL, including its space and work item.
    images = Prefetch('images', queryset=task.attachments.all())
    comments = window_page(activities.filter(kind='comment').prefetch_related(images), request,
                           page_parameter='comments_page')
    history = window_page(activities.filter(kind='system'), request, page_parameter='history_page')
    subtasks = visible_items(request).filter(task_id__in=tree_ids(task.subtasks.all()))
    query = request.GET.get('subtasks_q', '').strip()[:120]
    status = request.GET.get('subtasks_status', '')
    sort = request.GET.get('subtasks_sort', '')
    if query:
        subtasks = subtasks.alias(search_text=Concat('key', Value(' '), 'task__title')).filter(
            search_text__icontains=query,
        )
    if status in {row['key'] for row in task.space.statuses}:
        subtasks = subtasks.filter(status=status)
    else:
        status = ''
    if sort in {'asc', 'desc'}:
        title = Lower('task__title')
        subtasks = subtasks.order_by(title.asc() if sort == 'asc' else title.desc(), 'pk')
    else:
        sort = 'default'
    children = window_page(subtasks, request, page_parameter='subtasks_page')
    return {
        **attachment_context(request, task),
        'comments': comments, 'comments_pagination': window_payload(request, comments, extra={'tab': 'main'}),
        'history': history, 'history_pagination': window_payload(request, history, extra={'tab': 'history'}),
        'subtasks': children, 'subtask_count': children.paginator.count,
        'subtasks_pagination': window_payload(request, children, extra={'tab': 'subtasks'}),
        'subtasks_filters': {'query': query, 'status': status, 'sort': sort},
    }


def task_preview_context(item, can_edit):
    task = item.task
    custom_fields = []
    for field in item.space.display_options('fields'):
        value = item.custom_values.get(field['key'])
        custom_fields.append({'name': 'custom_' + field['key'], 'label': field['label'],
                              'value': '' if value is None else str(value)})
    return {
        'item': item, 'task': task, 'can_edit_task': can_edit,
        'task_description_html': task_description_html(task.description),
        'task_tags': list(task.tags.order_by('name').values_list('name', flat=True)),
        'task_planning_fields': custom_fields,
    }


@login_required
@require_http_methods(['GET', 'POST'])
def detail(request, space_pk, key):
    item = task_item(request, space_pk, key)
    task, space = item.task, item.space
    if request.method == 'GET' and request.GET.get('block') == '1' and getattr(request, '_react_api', False):
        from .workflow import block_responsible_people
        require_editable(SpaceTask.objects.filter(pk=task.pk), request.user)
        return JsonResponse({'type': 'space-block', 'title': t('Blokada {key}', key=item.key), 'data': {
            'item': item_payload(decorate_items(request, [item])[0]), 'can_edit': True,
            'block_responsible_options': [{'id': person.pk, 'label': person.get_full_name() or person.email}
                                          for person in block_responsible_people(task)],
        }})
    if request.method == 'GET' and task.parent_id:
        if request.GET.get('preview') == '1' and getattr(request, '_react_api', False):
            decorate_items(request, [item])
            preview = task_preview_payload(task_preview_context(item, item.editable))
            if not preview['can_edit']:
                restrict_page({'data': preview})
            return JsonResponse(preview)
        remember_view(request, task)
        return redirect(task_subtasks_url(request, task))
    can_edit = editable_to(SpaceTask.objects.filter(pk=task.pk), request.user).exists()
    action = request.POST.get('action') if request.method == 'POST' else None
    if action == 'favorite':
        if task.favorited_by.filter(pk=request.user.pk).exists():
            task.favorited_by.remove(request.user)
        else:
            task.favorited_by.add(request.user)
        return redirect(request.get_full_path())
    log_form = WorkLogForm(prefix="worklog")
    subtask_form = SubtaskForm(request=request, space=space, prefix="subtask")
    error = ''
    tab = request.GET.get('tab', 'main')
    if not any(key == tab for key, _, _ in TASK_TABS):
        tab = 'main'
    saved_files = []
    if request.method == 'POST':
        if not can_edit:
            raise PermissionDenied
        if action in {None, 'save'}:
            raise Http404
        try:
            with transaction.atomic():
                Workplace.objects.select_for_update().get(pk=request.workplace.pk)
                Space.objects.select_for_update().get(pk=space.pk)
                space = space_object(request, space.pk)
                task = SpaceTask.objects.select_for_update().get(pk=task.pk)
                require_editable(SpaceTask.objects.filter(pk=task.pk), request.user)
                item = task_item(request, space_pk, key)
                if action == 'status':
                    assert_snapshot(item, request.POST)
                    set_status(request, item, request.POST.get('status'))
                elif action in {'comment', 'attachment'}:
                    files = request.FILES.getlist('files')
                    raw_text = ''
                    if action == 'comment':
                        files += request.FILES.getlist('comment_attachments')
                        raw_text = request.POST.get('message') or request.POST.get('activity_comment') or ''
                    validate_comment_attachments(files)
                    text = raw_text.replace('\r\n', '\n').strip()
                    if not text and not files:
                        raise ValidationError(t('Wpisz treść komentarza lub dodaj plik.') if action == 'comment' else t('Dodaj załącznik.'))
                    activity = record(item, request.user, 'commented' if action == 'comment' else 'attachments_added', text or 'dodał załączniki', comment_mention_metadata(task, raw_text, request.POST.get('activity_mentions')) if action == 'comment' else {})
                    if action == 'comment':
                        activity.kind = 'comment'
                        activity.save(update_fields=['kind'])
                    attach_files(task, files, activity if action == 'comment' else None, saved_files)
                elif action == 'delete_file':
                    file = get_object_or_404(task.attachments, pk=posted_id(request, 'file_id'))
                    file.delete()
                    record(item, request.user, 'attachments_deleted', 'usunął załącznik')
                elif action in {'subtask', 'create_subtask_modal'}:
                    # Historical direct POSTs stay supported; the modal submits scoped fields.
                    posted = request.POST.copy()
                    if action == 'subtask':
                        posted['subtask-title'] = posted.get('title', '')
                        posted['subtask-status'] = space.statuses[0]['key']
                        posted['subtask-visibility'] = 'public'
                    subtask_form = SubtaskForm(posted, request=request, space=space, prefix='subtask')
                    if not subtask_form.is_valid():
                        raise ValidationError(t('Popraw dane podzadania.'))
                    data = subtask_form.cleaned_data
                    status_key = data['status']
                    status = next(status for status in space.statuses if status['key'] == status_key)
                    child = SpaceTask(space=space, parent=task, created_by=request.user,
                                      private_owner=request.user if data['visibility'] == 'private' else None,
                                      status=status['category'], **{name: data[name] for name in (
                                          'title', 'description', 'visibility', 'priority', 'assignee', 'due_at',
                                      )})
                    child._activity_actor = request.user
                    child._initial_status = status_key
                    child.save()
                    child_item = child.work_item
                    child_item.status = status['key']
                    for name in ('work_type', 'start_at', 'points'):
                        setattr(child_item, name, data[name])
                    child_item.save(update_fields=['status', 'work_type', 'start_at', 'points'])
                    record(item, request.user, 'subtask_created', 'dodał podzadanie', {'subtask_pk': child.pk, 'subtask_title': child.title})
                    if action == 'subtask':
                        return redirect(task_url(request, child))
                elif action == 'delete_subtasks':
                    try:
                        ids = {int(pk) for pk in request.POST.getlist('subtask_ids')}
                    except (ValueError, TypeError):
                        raise Http404
                    selected = visible_to(SpaceTask.objects.filter(pk__in=tree_ids(task.subtasks.all())), request.user).filter(pk__in=ids)
                    if not ids or selected.count() != len(ids):
                        raise Http404
                    descendants = SpaceTask.objects.filter(pk__in=tree_ids(selected))
                    require_editable(descendants, request.user)
                    descendants.delete()
                    record(item, request.user, 'subtasks_deleted', 'usunął podzadania', {'count': len(ids)})
                elif action in {'work-log', 'add_work_log', 'edit_work_log', 'delete_work_log'}:
                    if action == 'delete_work_log':
                        submitted_ids = request.POST.get('work_log_ids', request.POST.get('work_log_id', ''))
                        ids = {_positive_id(value) for value in submitted_ids.split(',')}
                        queryset = task.work_logs.filter(pk__in=ids)
                        entries = list(queryset.select_for_update())
                        if len(entries) != len(ids):
                            raise Http404
                        queryset.delete()
                        activities = [
                            record(item, request.user, 'work_log_deleted',
                                   f'usunął wpis czasu ({entry.duration_minutes} min)',
                                   {'work_log_id': entry.pk, 'minutes': entry.duration_minutes})
                            for entry in entries
                        ]
                        message = t('Usunięto wpis.') if len(entries) == 1 else t('Usunięto zaznaczone wpisy.')
                    else:
                        entry = (
                            get_object_or_404(task.work_logs.select_for_update(), pk=posted_id(request, 'work_log_id'))
                            if action == 'edit_work_log' else None
                        )
                        log_form = WorkLogForm(request.POST, instance=entry, prefix='worklog' if action != 'work-log' else None)
                        if not log_form.is_valid():
                            if request.headers.get('X-Requested-With') == 'XMLHttpRequest':
                                return JsonResponse({'status': 'error', 'message': t('Sprawdź dane wpisu.'), 'form_html': render_to_string('tasks/includes/work_log_fields.html', {'work_log_form': log_form}, request=request)}, status=400)
                            raise ValidationError(t('Popraw dane dziennika pracy.'))
                        entry = log_form.save(commit=False)
                        if not entry.pk:
                            entry.task, entry.author = task, request.user
                        entry.save()
                        minutes = entry.duration_minutes
                        activity_action, description = (
                            ('work_log_updated', 'zmienił wpis czasu') if action == 'edit_work_log'
                            else ('work_log_added', 'dodał wpis czasu')
                        )
                        activities = [record(item, request.user, activity_action, f'{description} ({minutes} min)',
                                             {'work_log_id': entry.pk, 'minutes': minutes})]
                        message = t('Zapisano wpis.')
                    if request.headers.get('X-Requested-With') == 'XMLHttpRequest':
                        return JsonResponse({'status': 'success', 'message': message,
                            'work_log_html': render_to_string('tasks/includes/work_log_list.html', {'can_edit_task': True, **work_log_context(request, task)}, request=request),
                            'activity_html': ''.join(render_to_string('tasks/includes/task_activity_item.html', {'item': activity}, request=request)
                                                     for activity in reversed(activities))})
                elif action == 'delete':
                    descendants = SpaceTask.objects.filter(pk__in=tree_ids(SpaceTask.objects.filter(pk=task.pk)))
                    require_editable(descendants, request.user)
                    task.delete()
                    return redirect(return_url(request, space))
                else:
                    raise Http404
        except Exception as exc:
            for file in saved_files:
                file.storage.delete(file.name)
            if not isinstance(exc, ValidationError):
                raise
            error = ' '.join(exc.messages)
            if request.headers.get('X-Requested-With') == 'XMLHttpRequest':
                return JsonResponse({'status': 'error', 'message': error}, status=400)
        else:
            # The rows already reference these files, even if building the response fails.
            if action == 'attachment' and request.headers.get('X-Requested-With') == 'XMLHttpRequest':
                return JsonResponse({'status': 'success',
                    'attachments_html': render_to_string('spaces/task_attachments.html', {
                        **attachment_context(request, task), 'space_url': space_url(request, space),
                        'item': item, 'can_edit_task': can_edit,
                    }, request=request),
                    'activity_html': render_to_string('tasks/includes/task_activity_item.html', {'item': activity}, request=request),
                })
            if action == 'comment' and request.headers.get('X-Requested-With') == 'XMLHttpRequest':
                return JsonResponse({'status': 'success', 'activity_html': render_to_string('spaces/task_comment.html', {'comment': activity, 'item': item, 'space_url': space_url(request, space)}, request=request)})
            return redirect(request.get_full_path())
    # Reading a task must not paginate the parent view or change its return page.
    context = {**base_context(request), 'space': space, 'space_url': space_url(request, space),
               'view': request.GET.get('view', 'list'), **task_lists(request, task)}
    tabs = []
    for value, label, icon in TASK_TABS:
        params = request.GET.copy()
        params['tab'] = value
        tabs.append({'key': value, 'label': label, 'icon': icon, 'url': request.path + '?' + params.urlencode()})
    context.update(task_preview_context(item, can_edit), error=error,
                   back_url=return_url(request, space), task_tab=tab, task_tabs=tabs, log_form=log_form, work_log_form=log_form, subtask_form=subtask_form,
                   work_log_url=request.get_full_path(), work_log_modal_open=bool(log_form.errors), subtask_modal_open=bool(subtask_form.errors),
                   task_edit_url=space_url(request, space, f'tasks/{key}/edit/'),
                   task_edit_page_url=space_url(request, space, f'tasks/{key}/edit/page/') + (
                       '?' + request.GET.urlencode() if request.GET else '') if can_edit else '',
                   member_edit_url=space_url(request, space, f'tasks/{key}/members/'),
                   can_manage_task=can_edit and manages_task(request, task))
    context['is_favorite'] = task.favorited_by.filter(pk=request.user.pk).exists()
    context.update(work_log_context(request, task))
    from .task_team import team_context
    context.update(team_context(request, task))
    _, *children = decorate_items(request, [item, *context['subtasks']])
    for child in children:
        child.url = task_url(request, child.task)
        child.status_label = next((status['label'] for status in space.display_statuses if status['key'] == child.status), child.status)
    context['subtask_status_groups'] = [{'status': status['category'], 'appearance': status, 'label': status['label'], 'tasks': [child for child in children if child.status == status['key']]} for status in space.display_statuses]
    context.update(mention_people=mention_choices(task), comment_placeholder=t('Napisz komentarz; wpisz @ i imię osoby...'), comment_image_limit=MAX_COMMENT_ATTACHMENTS,
                   comment_image_max_size=attachment_max_size(), comment_attachment_accept=','.join(ATTACHMENT_VARIANTS),
                   attachment_variants=ATTACHMENT_VARIANTS,
                   comment_draft=request.POST.get('message') or request.POST.get('activity_comment', ''))
    remember_view(request, task)
    return render(request, 'spaces/task_detail.html', context, status=400 if error else 200)


@login_required
@require_http_methods(['GET', 'POST'])
def members(request, space_pk, key):
    item = task_item(request, space_pk, key)
    task = item.task
    if not manages_task(request, task) or not editable_to(SpaceTask.objects.filter(pk=task.pk), request.user).exists():
        raise PermissionDenied
    form = MemberForm(request.POST if request.method == 'POST' else None, request=request)
    form.fields['person'].queryset = task_people(task).exclude(pk=task.private_owner_id)
    from django import forms
    form.fields['visibility'] = forms.ChoiceField(label=t('Widoczność'), choices=SpaceTask._meta.get_field('visibility').choices, initial=task.visibility)
    form.fields['person'].required = False
    if task.visibility == 'private' and task.private_owner_id != request.user.pk:
        form.fields['visibility'].disabled = True
        form.fields['role'].choices = [('member', t('Członek')), ('observer', t('Obserwator'))]
    form.style()
    url = task_url(request, task)
    if request.method == 'POST' and form.is_valid():
        with transaction.atomic():
            Workplace.objects.select_for_update().get(pk=request.workplace.pk)
            Space.objects.select_for_update().get(pk=item.space_id)
            item = task_item(request, space_pk, key)
            require_editable(SpaceTask.objects.filter(pk=task.pk), request.user)
            task = SpaceTask.objects.select_for_update().get(pk=task.pk)
            if not manages_task(request, task):
                raise PermissionDenied
            person = form.cleaned_data.get('person')
            if person and not task_people(task).filter(pk=person.pk).exists():
                form.add_error('person', t('Ta osoba nie ma już dostępu do przestrzeni lub rodzica zadania.'))
                return dialog_response(request, form, t('Dostęp do zadania'), url)
            membership = get_object_or_404(task.memberships, pk=posted_id(request, 'remove_member')) if request.POST.get('remove_member') else None
            if membership and membership.user_id == task.private_owner_id:
                raise PermissionDenied
            next_owner_id = (task.private_owner_id or request.user.pk) if form.cleaned_data['visibility'] == 'private' else None
            if person and person.pk == next_owner_id:
                form.add_error('person', t('Właściciel zadania ma dostęp bez osobnego członkostwa.'))
                return dialog_response(request, form, t('Dostęp do zadania'), url)
            existing = task.memberships.filter(user=form.cleaned_data.get('person')).first()
            if task.visibility == 'private' and task.private_owner_id != request.user.pk and (membership or existing) and (membership or existing).role == 'admin':
                raise PermissionDenied
            task.visibility = form.cleaned_data['visibility']
            task.private_owner = (task.private_owner or request.user) if task.visibility == 'private' else None
            task.save(update_fields=['visibility', 'private_owner'])
            if task.visibility == 'public':
                task.memberships.all().delete()
            elif membership:
                membership.delete()
            elif form.cleaned_data.get('person'):
                SpaceTaskMembership.objects.update_or_create(task=task, user=form.cleaned_data['person'], defaults={'role': form.cleaned_data['role']})
            record(item, request.user, 'updated', 'zmienił dostęp do zadania')
        return dialog_response(request, form, '', url, saved=True)
    return dialog_response(request, form, t('Dostęp do zadania'), url)


def _task_file(request, space_pk, key, file_pk):
    item = task_item(request, space_pk, key)
    return get_object_or_404(item.task.attachments, pk=file_pk)


@login_required
@require_GET
def file_preview(request, space_pk, key, file_pk):
    file = _task_file(request, space_pk, key, file_pk)
    preview = build_preview(file)
    url = file.get_url()
    content_url = url + 'content/' if preview['kind'] in {'image', 'pdf'} else ''
    if getattr(request, '_react_api', False) or request.get_preferred_type(['application/json', 'text/html']) == 'application/json':
        response = JsonResponse({'preview': preview, 'content_url': content_url})
    else:
        response = render(request, 'spaces/task_file_preview.html', {
            'screen_style_kind': 'space-task',
            'document_form': {
                'document': {'display_name': file.filename, 'icon_variant': file.icon_variant},
                'preview': preview, 'content_url': content_url, 'download_url': url,
                'folder_url': task_url(request, file.task), 'drive_can_write': False,
            },
        })
    response['Cache-Control'] = 'private, no-store'
    return response


@login_required
@require_GET
@xframe_options_sameorigin
def file_content(request, space_pk, key, file_pk):
    return inline_preview_response(_task_file(request, space_pk, key, file_pk))


@login_required
@require_GET
def download(request, space_pk, key, file_pk):
    file = _task_file(request, space_pk, key, file_pk)
    try:
        response = attachment_download_response(file, inline=bool(file.activity_id and file.is_image()))
    except FileNotFoundError:
        raise Http404
    response['Cache-Control'] = 'private, no-store'
    return response
