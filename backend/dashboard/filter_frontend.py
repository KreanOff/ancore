"""Explicit data contracts for the existing saved-filter views and forms."""
from django.templatetags.static import static

from core.i18n import t
from core.frontend import form_payload, pagination_payload
from spaces.frontend import item_payload
from spaces.models import SpaceTask, Sprint
from .filter_forms import BasicTaskSearchForm
from .filter_search import RULE_OPERATORS, QueryError, expression_query, parse_query


def filter_payload(item):
    return {
        'id': item.pk, 'name': item.name, 'key': item.key, 'description': item.description, 'query': item.query,
        'icon': item.ICON, 'color': item.color,
        'visibility': item.visibility, 'visibility_label': item.get_visibility_display(),
        'author': item.created_by.get_full_name() or item.created_by.email,
        'revision': item.revision, 'favorite': item.favorite, 'editable': item.editable,
        'query_editable': item.query_editable, 'deletable': item.deletable,
        **{key: getattr(item, key) for key in ('url', 'edit_url', 'favorite_url', 'delete_url')},
    }


def filter_form_payload(form, search_schema=None):
    schema = form_payload(form)
    schema.update(compact=False, layout='filter', default_color=form.default_color)
    try:
        query = parse_query(form['query'].value() or '')
    except QueryError:
        return schema
    rules = query.rules()
    if rules is not None:
        if search_schema is None:
            search_schema = form_payload(BasicTaskSearchForm(request=form.request))
        schema['filter_rule_editor'] = {
            'fields': rule_fields_payload(search_schema), 'rules': rules, 'order': query.basic_sort(),
            'expression': expression_query(query.expression),
        }
    return schema


def filter_team_payload(request, item):
    from .filter_sharing import payload, team_url
    return {'url': team_url(request, item), 'data': payload(request, item)}


def modal_payload(request, context, search_schema=None):
    modal = context.get('modal')
    if not modal:
        return None
    item = context.get('saved_filter') or modal['form'].instance
    return {'filter_team': filter_team_payload(request, item) if item.pk else None,
            'title': modal['title'], 'action': modal['action'], 'return_url': context['list_url'],
            'values': {'return_to': context['list_url']}, 'form': filter_form_payload(modal['form'], search_schema),
            'filter_settings': 'edit' if modal['form'].instance.pk else 'create'}


def settings_page(request, context):
    item = context['saved_filter']
    return {'type': 'filter-settings', 'title': t('Ustawienia filtra · {name}', name=item.name), 'data': {
        **modal_payload(request, context),
        'tab': context['filter_settings_sidebar']['tab'],
        'settings_url': context['settings_url'],
    }}


def catalog_page(request, context):
    return {'type': 'filter-directory', 'title': t('Filtry'), 'data': {
        **{key: context[key] for key in ('tab', 'query', 'filters_url', 'search_url', 'list_url')},
        'visibility': context['visibility_filter'], 'sort': context['sort'],
        'toolbar': context['directory_toolbar'],
        'settings_directory': context.get('settings_directory', False),
        'results': [filter_payload(item) for item in context['filters']],
        'pagination': pagination_payload(request, context['page'], context['filters_url']),
        'illustration': static('img/empty-states/filters-empty.webp'),
        'modal': modal_payload(request, context),
    }}


def rule_fields_payload(form):
    fields = {field['name']: field for field in form['fields']}
    choices = {name: field['choices'] for name, field in fields.items() if 'choices' in field}
    people = [
        {**choice, 'value': 'currentUser()', 'label': t('Bieżący użytkownik'), 'function': True}
        if choice['value'] == 'me' else choice
        for choice in choices['assignee'] if choice['value'] != 'unassigned'
    ]
    choices.update(
        assignee=people,
        reporter=people,
        category=[{'value': value, 'label': label} for value, label in SpaceTask.STATUS_CHOICES],
        sprint=[
            {'value': str(pk), 'label': f'{name} ({space_key})'}
            for pk, name, space_key in Sprint.objects.filter(
                space_id__in=[choice['value'] for choice in choices['space']],
            ).order_by('name', 'pk').values_list('pk', 'name', 'space__key')
        ],
    )
    labels = {'text': t('Tekst zadania'), 'reporter': t('Autor'), 'sprint': 'Sprint', 'key': t('Klucz zadania'),
              'due': t('Termin'), 'created': t('Data utworzenia'), 'category': t('Kategoria statusu'),
              **{name: field['label'] for name, field in fields.items()}}
    kinds = {'text': 'text', 'key': 'text', 'due': 'date', 'created': 'date'}
    return [
        {'name': name, 'label': labels[name], 'operators': operators, 'kind': kinds.get(name, 'choice'),
         'choices': choices.get(name, [])}
        for name, operators in RULE_OPERATORS.items()
    ]


def search_page(request, context):
    item = context['saved_filter']
    form = form_payload(context['search_form'])
    pagination = pagination_payload(request, context['page'], context['search_url'])
    pagination['next'] = context['next_url']
    return {'type': 'filter-search', 'title': item.name if item else t('Wszystkie zadania'), 'data': {
        **{key: context[key] for key in ('jql', 'search_error', 'basic_available', 'changed',
            'search_url', 'filters_url', 'list_url', 'clear_url', 'save_as_url', 'can_save',
            'result_status', 'result_status_choices')},
        'saved_filter': filter_payload(item) if item else None,
        'form': form,
        'items': [item_payload(item) for item in context['items']],
        'pagination': pagination,
        'modal': modal_payload(request, context, form),
    }}
