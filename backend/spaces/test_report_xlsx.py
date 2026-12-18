"""Verify the downloaded workbooks independently of the Excel writer."""
from datetime import date, datetime, timedelta
from io import BytesIO
from typing import NamedTuple
from unittest.mock import patch
from urllib.parse import parse_qs, urlencode, urlsplit
from xml.etree import ElementTree
from zipfile import ZipFile
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings

from workplaces.models import WorkplaceMembership, create_workplace_for_user
from workplaces.services import scoped_workplace_app_path
from .models import SpaceMembership, SpaceReport, SpaceTask, WorkItem
from .testing import make_space


class Cell(NamedTuple):
    value: str | float | None = None
    format: str = ''


def table(parts, headers):
    """Find columns by their labels, tolerating title rows, sparse cells and either string encoding."""
    styles = parts['xl/styles.xml']
    formats = {'9': '0%', '10': '0.00%'}
    formats.update({fmt.get('numFmtId'): fmt.get('formatCode') for fmt in styles.findall('{*}numFmts/{*}numFmt')})
    codes = [formats.get(xf.get('numFmtId'), xf.get('numFmtId', '0')) for xf in styles.find('{*}cellXfs')]
    shared = [''.join(entry.itertext()) for entry in parts.get('xl/sharedStrings.xml', [])]
    for path, sheet in parts.items():
        if not path.startswith('xl/worksheets/sheet'):
            continue
        columns, rows = {}, []
        for row in sheet.findall('{*}sheetData/{*}row'):
            cells = {}
            for cell in row.findall('{*}c'):
                value = cell.findtext('{*}v')
                if cell.get('t') == 's':
                    value = shared[int(value)]
                elif cell.get('t') == 'inlineStr':
                    value = ''.join(cell.find('{*}is').itertext())
                elif value and cell.get('t', 'n') == 'n':
                    value = float(value)
                column = cell.get('r').rstrip('0123456789')
                cells[column] = Cell(None if value == '' else value, codes[int(cell.get('s', 0))])
            if not columns:
                labels = {cell.value: col for col, cell in cells.items()}
                if set(headers) <= labels.keys():
                    columns = {label: labels[label] for label in headers}
            else:
                fields = {label: cells.get(col, Cell()) for label, col in columns.items()}
                if fields[headers[0]].value is not None:
                    rows.append(fields)
        if columns:
            return rows
    raise AssertionError(f'No worksheet with headers {headers}')


@override_settings(TIME_ZONE='Europe/Warsaw')
class ReportExcelTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.owner = users.create_user(username='owner', email='owner@example.test')
        cls.member = users.create_user(username='member', email='member@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Eksport')
        WorkplaceMembership.objects.create(workplace=cls.workspace, user=cls.member)
        cls.space = make_space(user=cls.owner, workplace=cls.workspace, name='Wyniki',
                               visibility='private', private_owner=cls.owner, template='scrum')
        cls.access = SpaceMembership.objects.create(space=cls.space, user=cls.member)
        cls.base = scoped_workplace_app_path(cls.workspace, 'space', cls.space.slug + '/')
        cls.api = scoped_workplace_app_path(cls.workspace, 'api', 'v1/page/')
        cls.now = datetime(2026, 10, 30, 12, 0, tzinfo=ZoneInfo('Europe/Warsaw'))
        cls.today = (cls.now.date() - date(1899, 12, 30)).days

    def setUp(self):
        clock = patch('django.utils.timezone.now', return_value=self.now)
        clock.start()
        self.addCleanup(clock.stop)
        self.client.force_login(self.member)

    def catalog(self, **filters):
        url = self.base + '?' + urlencode({'view': 'reports', **filters}, doseq=True)
        result = self.client.get(self.api, {'url': url}).json()['data']['reports']['catalog']
        return {row['id']: row for row in result['rows']}

    def download(self, path, *headers, chart=False):
        response = self.client.get(path, follow=True)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response['Content-Type'], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        self.assertIn('attachment', response['Content-Disposition'])
        self.assertIn('.xlsx', response['Content-Disposition'])
        self.assertIn('no-store', response['Cache-Control'])
        with ZipFile(BytesIO(b''.join(response.streaming_content))) as book:
            parts = {p: ElementTree.fromstring(book.read(p)) for p in book.namelist() if p.endswith('.xml')}
            self.assertIn('xl/workbook.xml', parts)
            for name in book.namelist():
                if name.endswith('.rels'):
                    self.assertNotIn(b'https://example.test/plik', book.read(name))
        if chart:
            self.assertTrue(any(xml.find('.//{*}ser') is not None for path, xml in parts.items()
                                if path.startswith('xl/charts/')))
        return table(parts, headers)

    def task(self, **fields):
        return SpaceTask.objects.create(space=self.space, created_by=self.owner, title='Sprawa', **fields)

    def test_all_matching_tasks_are_downloaded_as_literal_text_and_typed_numbers(self):
        hidden = self.task(visibility='private', private_owner=self.owner, priority='high')
        self.task(parent=hidden, assignee=self.member, priority='low')
        self.task(priority='urgent')
        titles = ['=1+1', '{=SUM(A1)}', '+2', '-3', '@SUM(A1)', 'https://example.test/plik', 'Żółć & <tekst>']
        titles.extend(f'Wiersz {i}' for i in range(101))
        tasks = SpaceTask.objects.bulk_create([
            SpaceTask(space=self.space, created_by=self.owner, title=title, priority='high' if i % 2 else 'low')
            for i, title in enumerate(titles)
        ])
        WorkItem.objects.bulk_create([
            WorkItem(space=self.space, task=task, number=i, key=f'{self.space.key}-{i}', points=3, status='new')
            for i, task in enumerate(tasks, start=1000)
        ])
        link = self.catalog(priority=['low', 'high'])['tasks']['xlsx_url']
        self.assertEqual(parse_qs(urlsplit(link).query)['priority'], ['low', 'high'])
        rows = self.download(link + '&limit=20', 'Tytuł', 'Punkty', 'Utworzono')
        self.assertCountEqual([row['Tytuł'].value for row in rows], titles)
        self.assertEqual(rows[0]['Punkty'].value, 3)
        self.assertAlmostEqual(rows[0]['Utworzono'].value, self.today + 0.5)
        self.assertNotEqual(rows[0]['Utworzono'].format, '0')

    def test_builtin_links_keep_csv_and_excel_matches_preview_headers(self):
        self.task(due_at=self.now - timedelta(days=1))
        entries = self.catalog(report_period=7)
        self.assertIn('sprints', entries)
        for key, entry in entries.items():
            with self.subTest(key=key):
                self.assertIn('report_export=csv', entry['export_url'])
                self.assertIn('report_export=xlsx', entry['xlsx_url'])
                preview = self.client.get(entry['preview_url']).json()
                rows = self.download(entry['xlsx_url'], *preview['columns'][:2])
                if key == 'activity':
                    self.assertCountEqual([row['Data'].value for row in rows], range(self.today - 6, self.today + 1))

    def test_personal_statistics_use_filtered_data_and_excel_percentages(self):
        report = SpaceReport.objects.create(
            space=self.space, created_by=self.member, name='Własny', metrics=['total', 'completion_percent', 'created'],
            statistics=[{'label': '=SUM(A1)', 'field': 'priority', 'value': 'high'}],
        )
        self.task(priority='high', status='closed')
        old = self.task(priority='high')
        SpaceTask.objects.filter(pk=old.pk).update(created_at=self.now - timedelta(days=8))
        self.task(priority='low')
        link = self.catalog(priority='high', report_period=7)[str(report.pk)]['xlsx_url']
        rows = self.download(f'/space/{self.space.slug}/?' + urlsplit(link).query, 'Statystyka', 'Wartość')
        data = {row['Statystyka'].value: row['Wartość'] for row in rows}
        self.assertEqual(data['Wszystkie zadania'].value, 2)
        self.assertEqual(data['Utworzone w okresie'].value, 1)
        self.assertEqual(data['=SUM(A1)'].value, 2)
        self.assertEqual(data['Ukończenie (%)'].value, 0.5)
        self.assertIn('%', data['Ukończenie (%)'].format)

    def test_progress_chart_and_single_day_match_selected_metrics(self):
        report = SpaceReport.objects.create(
            space=self.space, created_by=self.member, name='Postęp dzienny',
            metrics=['completed', 'created', 'completion_percent', 'open'],
        )
        self.task(status='closed')
        self.task()
        self.task()
        link = self.catalog()[str(report.pk)]['xlsx_url']
        rows = self.download(link, 'Statystyka', 'Wartość', 'Zakres', 'Zakończone', 'Otwarte', chart=True)
        self.assertEqual(len(rows), 4)
        self.assertEqual(rows[0]['Zakończone'].value, 1)
        self.assertEqual(rows[0]['Otwarte'].value, 2)
        self.assertEqual(rows[1]['Zakres'].value, self.today)
        self.assertEqual(rows[2]['Wartość'].value, 0.333)

    def test_empty_task_export_keeps_table_headings_and_explains_empty_result(self):
        rows = self.download(self.catalog()['tasks']['xlsx_url'], 'Klucz', 'Tytuł')
        self.assertEqual([r['Klucz'].value for r in rows], ['Brak danych w wybranym zakresie.'])

    def test_history_chart_preserves_gaps_zero_date_range_and_selected_series(self):
        report = SpaceReport.objects.create(space=self.space, created_by=self.member, name='Historia',
                                            metrics=['total', 'completion_percent'])
        for ago, value in ((0, 25), (2, 0), (3, 80)):
            when = self.now - timedelta(days=ago)
            report.snapshots.create(day=when.date(), captured_at=when, values=[
                {'key': 'completion_percent', 'label': 'Ukończenie (%)', 'value': value},
            ])
        history = self.client.get(self.base, {'view': 'reports', 'report_export': 'history', 'report': report.pk,
                                              'date_from': '2026-10-28', 'date_to': '2026-10-30',
                                              'statistic': 'completion_percent'}).json()
        self.assertIn('report_export=history_csv', history['export_url'])
        self.assertIn('report_export=history_xlsx', history['xlsx_url'])
        rows = self.download(history['xlsx_url'], 'Data', 'Czas pomiaru', 'Wartość', chart=True)
        values = {row['Data'].value: row['Wartość'].value for row in rows}
        self.assertEqual(values, {self.today - 2: 0, self.today - 1: None, self.today: 0.25})
        current = next(row for row in rows if row['Data'].value == self.today)
        self.assertAlmostEqual(current['Czas pomiaru'].value, self.today + 0.5)
        self.assertIn('%', current['Wartość'].format)

    def test_recent_periodic_history_uses_both_dates_and_the_report_limit(self):
        report = SpaceReport.objects.create(space=self.space, created_by=self.member, name='Co dwa dni',
                                            metrics=['total'], collection_period='2d', retention_count=2)
        for ago in (0, 2, 4):
            when = self.now - timedelta(days=ago)
            report.snapshots.create(day=when.date(), captured_at=when, collection_period='2d',
                                    period_start=when.date() - timedelta(days=1),
                                    values=[{'key': 'total', 'label': 'Wszystkie zadania', 'value': 7 - ago}])
        entry = self.catalog()[str(report.pk)]
        history = self.client.get(entry['history_url']).json()
        rows = self.download(history['xlsx_url'], 'Od', 'Do', 'Wartość', chart=True)
        self.assertCountEqual([(r['Od'].value, r['Do'].value, r['Wartość'].value) for r in rows],
                              [(self.today - 3, self.today - 2, 5), (self.today - 1, self.today, 7)])

    def test_excel_and_history_recheck_personal_and_space_access(self):
        foreign = SpaceReport.objects.create(space=self.space, created_by=self.owner, name='Prywatny', metrics=['total'])
        for kind in ('xlsx', 'history_xlsx'):
            result = self.client.get(self.base, {'view': 'reports', 'report': foreign.pk, 'report_export': kind})
            self.assertEqual(result.status_code, 404)
        report = SpaceReport.objects.create(space=self.space, created_by=self.member, name='Własny', metrics=['total'])
        entry = self.catalog()[str(report.pk)]
        history = self.client.get(entry['history_url']).json()
        self.access.delete()
        for link in (entry['xlsx_url'], history['xlsx_url']):
            self.assertEqual(self.client.get(link).status_code, 404)
