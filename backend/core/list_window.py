"""Numbered pages of already permission-scoped, filtered, ordered results."""
from django.core.paginator import Paginator
from django.http import QueryDict

from .i18n import t

PAGE_SIZE = 50


def page_number(value, last):
    """Bound stale URLs after deletions, without converting unbounded input to int."""
    value = str(value or '')
    if not value.isascii() or not value.isdecimal():
        return 1
    value = value.lstrip('0') or '0'
    if len(value) > len(str(last)):
        return last
    return max(1, min(int(value), last))


def window_page(items, request, *, page_parameter='page', parameters=None, limit_parameter='limit', total=None):
    params = request.GET if parameters is None else parameters
    paginator = Paginator(items, PAGE_SIZE)
    if total is not None:
        # Seed Django's cached count only for an already counted, identical scope.
        paginator.count = total
    raw = params.get(page_parameter)
    number = page_number(raw, paginator.num_pages)
    page = paginator.page(number)
    page.page_parameter = page_parameter
    page.limit_parameter = limit_parameter
    if raw is not None and str(number) != str(raw) and request.GET.get(page_parameter) == raw:
        request._page_corrections = {**getattr(request, '_page_corrections', {}), page_parameter: number}
    return page


def page_location(request):
    corrections = getattr(request, '_page_corrections', {})
    if not corrections:
        return request.get_full_path()
    params = request.GET.copy()
    for key, number in corrections.items():
        params[key] = number
    return request.path + '?' + params.urlencode()


def window_url(request, page, base=None, extra=None, parameters=None, *, number=None):
    if number is None:
        if not page.has_next():
            return ''
        number = page.next_page_number()
    if parameters is None:
        params = request.GET.copy()
        for key, value in getattr(request, '_page_corrections', {}).items():
            params[key] = value
    elif isinstance(parameters, QueryDict):
        params = parameters.copy()
    else:
        params = QueryDict('', mutable=True)
        params.update(parameters)
    params.pop(getattr(page, 'limit_parameter', 'limit'), None)
    params.pop('page_size', None)
    for key, value in (extra or {}).items():
        params[key] = value
    params[getattr(page, 'page_parameter', 'page')] = number
    return (base or request.path) + '?' + params.urlencode()


def window_payload(request, page, base=None, extra=None, parameters=None):
    def url(number):
        return window_url(request, page, base, extra, parameters, number=number)

    count = page.paginator.count
    start, end = page.start_index(), page.end_index()
    previous = url(page.previous_page_number()) if page.has_previous() else ''
    following = url(page.next_page_number()) if page.has_next() else ''
    summary = t('{start}–{end} z {count}', start=start, end=end, count=count)
    numbers = page.paginator.get_elided_page_range(page.number, on_each_side=1, on_ends=1)
    return {
        'page': page.number, 'total_pages': page.paginator.num_pages, 'page_size': PAGE_SIZE,
        'count': count, 'start': start, 'end': end, 'previous': previous, 'next': following,
        'pages': [{'label': str(n), 'url': url(n) if isinstance(n, int) else '',
                   'current': n == page.number} for n in numbers],
        'has_previous': bool(previous), 'has_next': bool(following),
        'previous_url': previous, 'next_url': following,
        'summary': summary, 'compact_summary': summary,
    }


def directory_query_choices(options, current, url_for):
    return [{'label': label, 'url': url_for(value), 'active': value == current}
            for value, label in options]
