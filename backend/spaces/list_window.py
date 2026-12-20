"""Load board columns independently after visibility, filters and sorting."""
from django.db.models import Case, Count, F, IntegerField, Value, When, Window
from django.db.models.functions import RowNumber

from core.list_window import PAGE_SIZE
from .services import space_url


def board_limit(request, key, total):
    value = request.GET.get(f'board_limit_{key}', '')
    if not value.isascii() or not value.isdecimal():
        return min(PAGE_SIZE, total)
    # Bound conversion even for very long inputs. Generated limits are multiples of PAGE_SIZE.
    value = value.lstrip('0') or '0'
    if len(value) > len(str(total)):
        return total
    return min(max(int(value) // PAGE_SIZE, 1) * PAGE_SIZE, total)


def board_window(request, items, counts=None):
    """Use the same visible rows when reading cards and validating a drop."""
    if counts is None:
        counts = dict(items.order_by().values_list('status').annotate(n=Count('pk')))
    if not counts:
        return items.none()
    return items.annotate(_board_position=Window(
        expression=RowNumber(), partition_by=[F('status')], order_by=list(items.query.order_by),
    )).filter(_board_position__lte=Case(
        *[When(status=key, then=Value(board_limit(request, key, total))) for key, total in counts.items()],
        default=Value(0), output_field=IntegerField(),
    ))


def board_more_url(request, space, key, loaded_count, total):
    if loaded_count >= total:
        return ''
    params = request.GET.copy()
    params.pop('page', None)
    params['view'] = 'board'
    params[f'board_limit_{key}'] = loaded_count + PAGE_SIZE
    return space_url(request, space) + '?' + params.urlencode()


def list_url(request, space, suffix=''):
    params = request.GET.copy()
    params['view'] = 'list'
    return space_url(request, space, suffix) + '?' + params.urlencode()
