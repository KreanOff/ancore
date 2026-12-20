from django import template

from core.list_window import PAGE_SIZE, window_payload

register = template.Library()


@register.simple_tag
def result_page_size():
    return PAGE_SIZE


@register.simple_tag(takes_context=True)
def pagination_data(context, pagination, page):
    if pagination:
        return pagination
    if getattr(page, 'paginator', None):
        return window_payload(context['request'], page)
    return None
