"""Excel downloads use the same authorized rows as report previews and CSV."""
from datetime import date, datetime
from tempfile import SpooledTemporaryFile
from textwrap import wrap

import xlsxwriter
from django.http import FileResponse
from django.utils import timezone

from core.i18n import t

MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
FONT = 'Helvetica Neue'
INK = '#17191A'
MUTED = '#535B60'
LIME = '#C2FA20'
GREEN = '#567C05'
WHITE = '#FFFFFF'
HEADER = 5  # Zero-based row numbers, column A is a small left margin.
FIRST = HEADER + 1
DATES = {'Data', 'Od', 'Do', 'Początek', 'Koniec'}
TIMES = {'Utworzono', 'Termin', 'Ostatnie zakończenie', 'Czas pomiaru'}
DAY_FORMAT = 'dd"."mm"."yyyy'
WIDTHS = {
    'Statystyka': 48, 'Wartość': 19, 'Zakres': 33, 'Klucz': 18, 'Tytuł': 46,
    'Status': 27, 'Wykonawca': 33, 'Sprint': 26, 'Priorytet': 24, 'Stan': 23,
    'Zadania': 21, 'Udział (%)': 24, 'Czas pracy (min)': 27,
    **dict.fromkeys(DATES, 17), **dict.fromkeys(TIMES, 26),
}


def _lines(text, width):
    """Allow room for wide glyphs, indent and unbroken user-entered names."""
    return sum(max(1, len(wrap(line, width=max(1, int(width * .86))))) for line in text.split('\n'))


def _heading(book, sheet, title, space, now, scope, widths):
    end = len(widths)
    # Keep the name and timestamp visible even on sheets with many columns.
    split = next(i for i in range(1, end) if sum(widths[:i]) >= sum(widths) * .55)
    available = sum(widths[:split])
    timestamp = timezone.localtime(now).strftime('%d.%m.%Y, %H:%M')

    def band(row, left, right, value, **style):
        fmt = book.add_format({'bg_color': INK, 'font_color': WHITE, 'indent': 1,
                               'align': 'left', 'text_wrap': True, **style})
        if left < right:
            sheet.merge_range(row, left, row, right, value, fmt)
        else:
            sheet.write_string(row, left, value, fmt)

    sheet.set_row(1, 33 + 19 * (_lines(title, available * .63) - 1))
    band(1, 1, split, title, bold=True, font_size=14)
    band(1, split + 1, end, 'ANCORE', bold=True, font_color=LIME, align='right')
    sheet.set_row(2, 24 + 15 * (_lines(space.name, available - 4) - 1))
    band(2, 1, split, space.name, font_color='#E6E9E9')
    band(2, split + 1, end, timestamp, align='right', font_color='#E6E9E9')
    sheet.set_row(3, 24)
    sheet.merge_range(3, 1, 3, end, scope, book.add_format({
        'bg_color': '#EEF2E8', 'font_color': MUTED, 'indent': 1, 'italic': True,
        'align': 'left', 'top': 2, 'top_color': LIME,
    }))
    sheet.set_row(4, 8)


def _formats(book):
    styles = {}
    for stripe, fill in enumerate((WHITE, '#F2F4F5')):
        for name, props in {
            'text': {'text_wrap': True, 'align': 'left'},
            'scope': {'font_color': MUTED, 'align': 'center', 'indent': 0},
            'date': {'num_format': DAY_FORMAT, 'align': 'center', 'indent': 0},
            'time': {'num_format': DAY_FORMAT + ' hh:mm', 'align': 'center', 'indent': 0},
            'number': {'num_format': '#,##0'},
            'value': {'num_format': '#,##0', 'bold': True},
            'percent': {'num_format': '0.0%', 'font_color': '#375805', 'bg_color': '#EAF6D2', 'bold': True},
        }.items():
            styles[stripe, name] = book.add_format({
                'font_color': INK, 'bg_color': fill, 'align': 'right', 'indent': 1, **props,
            })
    return styles


def _table(book, sheet, columns, rows, widths, metrics, statistic, today):
    value_column, scope_column = t('Wartość'), t('Zakres')
    dates = {t(label) for label in DATES}
    times = {t(label) for label in TIMES}
    header = book.add_format({'bg_color': '#303539', 'font_color': WHITE, 'align': 'center',
                              'text_wrap': True, 'bold': True, 'right': 1, 'right_color': WHITE})
    for col, label in enumerate(columns, 1):
        sheet.write_string(HEADER, col, label, header)
    sheet.set_row(HEADER, 27 if all(len(c) + 4 <= w for c, w in zip(columns, widths)) else 47)
    styles = _formats(book)
    count = 0
    for index, row in enumerate(rows):
        line = FIRST + index
        lines = 1
        metric = metrics[index] if index < len(metrics) else statistic
        for col, (label, value) in enumerate(zip(columns, row, strict=True), 1):
            if value is None or value == '':
                style = 'text'
                value = None
            elif label in dates:
                style, value = 'date', date.fromisoformat(value)
            elif label in times:
                # The report already uses the local timezone. Excel stores wall time.
                style, value = 'time', datetime.fromisoformat(value).replace(tzinfo=None)
            elif label.endswith('(%)') or (label == value_column and metric == 'completion_percent'):
                style, value = 'percent', round(value / 100, 3)
            elif isinstance(value, (int, float)):
                style = 'value' if label == value_column else 'number'
            elif label == scope_column and value == f'{today:%d.%m.%Y} – {today:%d.%m.%Y}':
                style, value = 'date', today
            else:
                style = 'scope' if label == scope_column else 'text'
                lines = max(lines, _lines(value, widths[col - 1] - 3))
            sheet.write(line, col, value, styles[index % 2, style])
        sheet.set_row(line, min(409, 23 + (lines - 1) * 16))
        count += 1
    if not count:
        sheet.set_row(FIRST, 28)
        sheet.merge_range(FIRST, 1, FIRST, len(columns), t('Brak danych w wybranym zakresie.'),
                          book.add_format({'italic': True, 'font_color': MUTED, 'align': 'center'}))
    return count


def _progress_chart(book, sheet, rows, metrics, col):
    # Link by metric key, even when the user chose different ordering or extra counters.
    chart = book.add_chart({'type': 'doughnut'})
    for offset, (key, name, color) in enumerate((('completed', t('Zakończone'), LIME), ('open', t('Otwarte'), INK))):
        source = metrics.index(key)
        sheet.write_string(HEADER, col + offset, name, book.add_format({
            'align': 'center', 'bold': True, 'bg_color': color, 'font_color': WHITE if offset else INK,
        }))
        sheet.write_formula(FIRST, col + offset, f'=C{FIRST + source + 1}', book.add_format({
            'align': 'center', 'bold': True, 'num_format': '#,##0', 'bg_color': '#F2F4F5',
        }), rows[source][1])
    chart.add_series({
        'categories': [sheet.name, HEADER, col, HEADER, col + 1],
        'values': [sheet.name, FIRST, col, FIRST, col + 1],
        'points': [{'fill': {'color': color}, 'border': {'none': True}} for color in (LIME, INK)],
    })
    chart.set_hole_size(68)
    chart.set_legend({'none': True})
    chart.set_chartarea({'border': {'none': True}})
    chart.set_size({'width': 330, 'height': 225})
    sheet.insert_chart(FIRST + 1, col, chart, {'x_offset': 4, 'y_offset': 8, 'object_position': 3})


def _trend_chart(book, sheet, columns, rows, col, history, percent):
    chart = book.add_chart({'type': 'line'})
    last = FIRST + len(rows) - 1
    day = columns.index(t('Do')) + 1 if t('Do') in columns else 1
    font = {'name': FONT, 'size': 10, 'color': MUTED}
    for series, color in zip([len(columns)] if history else [2, 3], (GREEN, '#485976')):
        chart.add_series({
            'name': [sheet.name, FIRST, series - 1] if history else [sheet.name, HEADER, series],
            'categories': [sheet.name, FIRST, day, last, day],
            'values': [sheet.name, FIRST, series, last, series],
            'line': {'color': color, 'width': 2.25},
            'marker': {'type': 'circle', 'size': 5, 'fill': {'color': color}, 'border': {'color': color}}
                      if len(rows) <= 35 else {'type': 'none'},
        })
    chart.set_title({'none': True})
    chart.set_legend({'position': 'top', 'font': {**font, 'bold': True}})
    chart.set_x_axis({'num_format': 'dd"."mm"."yy', 'num_font': font, 'text_axis': True,
                      'interval_unit': max(1, (len(rows) + 4) // 5), 'major_tick_mark': 'none'})
    axis = {'num_font': font, 'min': 0, 'num_format': '0%' if percent else '#,##0',
            'major_gridlines': {'visible': True, 'line': {'color': '#EAECEC'}}}
    if not percent and max((row[-1] or 0) if history else max(row[1:3]) for row in rows) <= 6:
        axis['major_unit'] = 1
    chart.set_y_axis(axis)
    chart.show_blanks_as('gap')
    chart.set_chartarea({'border': {'color': '#E3E7E8'}})
    chart.set_size({'width': 456, 'height': 278})
    sheet.insert_chart(HEADER, col, chart, {'object_position': 3})


def _worksheet(book, columns, rows, space, title, kind, now, scope, metrics, statistic):
    history = kind == 'history'
    sheet = book.add_worksheet(t('Historia') if history else t('Raport'))
    sheet.hide_gridlines(2)
    sheet.set_landscape()
    sheet.set_paper(9)
    sheet.fit_to_pages(1, 0)
    sheet.set_margins(.25, .25, .25, .25)
    sheet.set_column(0, 0, 2)
    column_widths = {t(label): width for label, width in WIDTHS.items()}
    widths = [column_widths.get(label, min(32, max(17, len(label) + 6))) for label in columns]
    if history:
        widths[columns.index(t('Statystyka'))] = 34
    for col, width in enumerate(widths, 1):
        sheet.set_column(col, col, width)

    # Only small, bounded series need chart caches. Stream full task directories.
    if history or kind == 'activity':
        rows = list(rows)
    trend = ((history and sum(row[-1] is not None for row in rows) >= 2)
             or (kind == 'activity' and any(row[1] or row[2] for row in rows)))
    progress = ('open' in metrics and 'completed' in metrics
                and any(rows[metrics.index(key)][1] for key in ('open', 'completed')))
    chart_col = len(columns) + 2
    if progress or trend:
        extra = 33 if trend else 24
        sheet.set_column(chart_col - 1, chart_col - 1, 3)
        sheet.set_column(chart_col, chart_col + 1, extra)
        widths.extend([3, extra, extra])
    today = timezone.localdate(now)
    scope = scope.replace(f'{today:%d.%m.%Y} – {today:%d.%m.%Y}', f'{today:%d.%m.%Y}')
    if history:
        scope = t('Historia pomiarów za okres ') + scope
    _heading(book, sheet, title, space, now, scope, widths)
    count = _table(book, sheet, columns, rows, widths, metrics, statistic, today)
    if count and not metrics and kind != 'personal':
        sheet.autofilter(HEADER, 1, FIRST + count - 1, len(columns))
    if count > 15 or len(columns) > 5:
        sheet.freeze_panes(FIRST, 2 if len(columns) > 5 else 0)
        sheet.repeat_rows(0, HEADER)
    if progress:
        _progress_chart(book, sheet, rows, metrics, chart_col)
    if trend:
        _trend_chart(book, sheet, columns, rows, chart_col, history, statistic == 'completion_percent')


def xlsx_response(columns, rows, filename, *, space, title, kind, now, scope, metrics=(), statistic=''):
    """Finish the ZIP before sending it. FileResponse closes the temporary file."""
    output = SpooledTemporaryFile(max_size=4 * 1024 * 1024)
    try:
        with xlsxwriter.Workbook(output, {
            'constant_memory': kind in ('tasks', 'overdue', 'workload', 'sprints'),
            'strings_to_formulas': False, 'strings_to_urls': False,
            'default_format_properties': {'font_name': FONT, 'font_size': 10, 'valign': 'vcenter'},
        }) as book:
            book.set_properties({'author': 'Ancore', 'title': title})
            _worksheet(book, columns, rows, space, title, kind, now, scope, metrics, statistic)
        output.seek(0)
        response = FileResponse(output, content_type=MIME, as_attachment=True, filename=filename)
    except Exception:
        output.close()
        raise
    response['Cache-Control'] = 'private, no-store'
    response['X-Content-Type-Options'] = 'nosniff'
    return response
