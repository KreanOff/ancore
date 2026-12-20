"""Page the filtered backlog and each open sprint independently."""
from django.core.paginator import Page
from django.db.models import Case, Count, F, IntegerField, Value, When, Window
from django.db.models.functions import RowNumber

from core.list_window import window_page, window_payload
from .services import space_url


def group_page(request, sprint_id, total):
    group = 'backlog' if sprint_id is None else f'sprint_{sprint_id}'
    return window_page(range(total), request, page_parameter=f'backlog_page_{group}', limit_parameter='page')


def backlog_pages(request, items):
    counts = items.order_by().values_list('sprint_id').annotate(n=Count('pk'))
    return {sprint_id: group_page(request, sprint_id, total) for sprint_id, total in counts}


def backlog_window(request, items, pages=None):
    """Read exactly the same ordered ranges for display, drag and bulk planning."""
    if pages is None:
        pages = backlog_pages(request, items)
    if not pages:
        return items.none()

    def boundary(index):
        return Case(
            *[When(sprint_id=sprint_id, then=Value(index(page))) for sprint_id, page in pages.items()],
            default=Value(0), output_field=IntegerField(),
        )

    return items.annotate(_backlog_position=Window(
        expression=RowNumber(), partition_by=[F('sprint_id')], order_by=list(items.query.order_by),
    )).filter(_backlog_position__gte=boundary(Page.start_index),
              _backlog_position__lte=boundary(Page.end_index))


def backlog_pagination(request, space, pages, sprint_id):
    page = pages.get(sprint_id) or group_page(request, sprint_id, 0)
    return window_payload(request, page, base=space_url(request, space), extra={'view': 'backlog'})
