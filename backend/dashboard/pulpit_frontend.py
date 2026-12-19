"""Typed contracts for saved/default dashboards; domain views retain all writes."""
from django.templatetags.static import static
from django.utils.html import strip_tags

from core.i18n import t
from core.frontend import form_payload, pagination_payload
from .pulpit_grid import COLUMNS, MAX_HEIGHT, MAX_ROWS, MIN_HEIGHT, MIN_WIDTH


def dashboard_payload(item):
    return {
        'id': item.pk, 'slug': item.slug, 'name': item.display_name, 'key': item.key, 'description': item.description,
        'author': item.created_by.get_full_name() or item.created_by.email,
        'visibility': item.visibility, 'visibility_label': item.get_visibility_display(),
        'layout': item.layout, 'revision': item.revision, 'is_default': item.is_default,
        'icon': item.ICON, 'color': item.color, 'refresh_interval': item.refresh_interval,
        'editable': item.can_edit, 'manageable': item.can_manage, 'deletable': item.can_delete, 'favorite': item.is_favorite,
        'gadget_count': getattr(item, 'gadget_count', 0),
        **{key: getattr(item, key) for key in ('url', 'edit_url', 'access_url', 'gadgets_url', 'delete_url', 'favorite_url')},
    }


def gadget_payload(data, editable=False):
    gadget = data['gadget']
    result = {'id': gadget.pk, 'kind': gadget.kind, 'label': gadget.label, 'icon': gadget.icon,
              'edit_url': gadget.edit_url if editable else '', 'delete_url': gadget.delete_url if editable else '',
              'unavailable': data['unavailable']}
    if not data['unavailable']:
        fields = ('caption', 'count', 'closed_count', 'percent', 'statuses', 'priorities', 'items', 'metrics',
                  'series', 'empty', 'unit')
        result.update({key: data[key] for key in fields if key in data})
    return result


def pulpit_form_payload(form):
    result = form_payload(form)
    result.update(layout='pulpit', compact=True)
    if 'color' in form.fields:
        result['default_color'] = form.default_color
    for field in result['fields']:
        field['label_required'] = form.fields[field['name']].required
    if getattr(form, 'catalog', None):
        result['gadget_catalog'] = form.catalog
        result['illustration'] = static('img/empty-states/dashboard-empty.webp')
    return result


def modal_payload(context):
    modal = context.get('modal')
    if not modal:
        return None
    return {key: modal[key] for key in ('title', 'action', 'return_url')} | {'form': pulpit_form_payload(modal['form'])}


def directory_page(request, context):
    base = context['dashboards_url']
    return {'type': 'pulpit-directory', 'title': t('Pulpity'), 'data': {
        'base_url': base, 'query': context['query'], 'settings_directory': context.get('settings_directory', False),
        'visibility': context['visibility_filter'],
        'visibility_choices': context['visibility_choices'], 'create_url': context['create_url'],
        'sort': context['sort'], 'toolbar': context['directory_toolbar'],
        'list_url': context.get('return_url', request.get_full_path()),
        'results': [dashboard_payload(item) | {
            'description': strip_tags(item.description),
            'url': item.edit_url if context.get('settings_directory') else item.url,
        } for item in context['dashboards']],
        'pagination': pagination_payload(request, context['page'], base),
        'illustration': static('img/empty-states/dashboard-empty.webp'), 'modal': modal_payload(context),
    }}


def detail_page(request, context):
    dashboard = context['dashboard']
    editing = bool(context.get('editing_gadgets'))
    return {'type': 'pulpit-detail', 'title': dashboard.display_name, 'data': {
        'dashboard': dashboard_payload(dashboard) | {
            'banner_url': dashboard.banner_url, 'banner_preset': dashboard.banner_choice,
            'banner_crop': dashboard.banner_crop,
        },
        'editing': editing,
        'columns': [[gadget_payload(data, editable=dashboard.can_edit) for data in column] for column in context['columns']],
        'grid': {'widgets': context['grid_widgets'], 'revision': dashboard.revision, 'columns': COLUMNS,
                 'min_w': MIN_WIDTH, 'min_h': MIN_HEIGHT, 'max_h': MAX_HEIGHT, 'max_rows': MAX_ROWS,
                 'save_url': context['arrange_url']},
        'layout_choices': context['layout_choices'], 'add_gadget_url': context['add_gadget_url'],
        'arrange_url': context['arrange_url'], 'quick_add_url': context.get('quick_add_url', ''),
        'editor_url': context.get('editor_url', dashboard.gadgets_url),
        'return_url': context.get('settings_return_url', context.get('return_url', dashboard.url)),
        'list_url': context.get('editor_url', dashboard.url),
        'max_gadgets': context.get('max_gadgets', 0), 'gadget_catalog': context.get('gadget_catalog', []),
        'illustration': static('img/empty-states/dashboard-empty.webp'),
        'column_illustration': static('img/empty-states/gadget-column-empty.webp'),
        'settings_tabs': context.get('pulpit_editor_navigation', []),
        'modal': modal_payload(context),
    }}


def edit_page(request, context):
    dashboard = context['dashboard']
    return {'type': 'pulpit-edit', 'title': t('Ustawienia pulpitu · {name}', name=dashboard.display_name), 'data': {
        'dashboard': dashboard_payload(dashboard), 'section': next(row['key'] for row in context['pulpit_editor_navigation'] if row['active']),
        'form': pulpit_form_payload(context['form']), 'action': context['action'], 'return_url': context['return_url'],
        'settings_tabs': context['pulpit_editor_navigation'],
        'settings_sidebar': context['pulpit_settings_sidebar'],
        'team': context['settings_team'], 'team_url': context['team_url'],
    }}
