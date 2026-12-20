from urllib.parse import parse_qs, urlsplit

from django.template.loader import render_to_string
from django.test import RequestFactory, SimpleTestCase
from django.utils import translation

from .frontend import pagination_payload
from .list_window import page_location, window_page, window_payload, window_url


class ListWindowTests(SimpleTestCase):
    def setUp(self):
        self.factory = RequestFactory()
        self.items = list(range(103))

    def test_pages_are_disjoint_and_keep_repeated_filters_and_sort(self):
        url = '/workplaces/team/spaces/?q=Projekt&status=open&status=blocked&sort=name'
        for number, (start, end) in enumerate(((1, 50), (51, 100), (101, 103)), 1):
            request = self.factory.get(url)
            page = window_page(self.items, request)
            data = pagination_payload(request, page)
            self.assertEqual(list(page), self.items[start-1:end])
            self.assertEqual((data['count'], data['start'], data['end']), (103, start, end))
            self.assertEqual(data['page_size'], 50)
            self.assertEqual(data['total_pages'], 3)
            self.assertEqual(data['pages'][number-1]['current'], True)
            self.assertEqual(bool(data['previous']), number > 1)
            self.assertEqual(bool(data['next']), number < 3)
            for target in data['pages']:
                query = parse_qs(urlsplit(target['url']).query)
                self.assertEqual(query, {'q': ['Projekt'], 'status': ['open', 'blocked'], 'sort': ['name'],
                                         'page': [target['label']]})
            url = data['next']

    def test_limit_and_page_size_cannot_expand_a_page(self):
        request = self.factory.get('/items/?page=2&limit=900000&page_size=150')
        page = window_page(self.items, request)
        self.assertEqual(list(page), self.items[50:100])
        self.assertEqual(window_url(request, page), '/items/?page=3')

    def test_malformed_and_oversized_pages_and_deletion_of_final_row(self):
        for value in ('', '0', '-1', 'bad', '1.5', ' 40', '２０', '٤٠'):
            with self.subTest(page=value):
                page = window_page(self.items, self.factory.get('/', {'page': value}))
                self.assertEqual(list(page), self.items[:50])
        for value in ('3', '00040', '9' * 5000):
            request = self.factory.get('/items/', {'q': 'x', 'page': value})
            page = window_page(self.items[:100], request)
            self.assertEqual(list(page), self.items[50:100])
            self.assertEqual(page_location(request), '/items/?q=x&page=2')

    def test_empty_results_and_small_lists_have_no_footer(self):
        for items in ([], self.items[:50]):
            request = self.factory.get('/')
            data = window_payload(request, window_page(items, request))
            self.assertEqual((data['count'], data['end']), (len(items), len(items)))
            self.assertEqual(data['start'], 1 if items else 0)
            self.assertEqual(data['next_url'], '')
            self.assertFalse(render_to_string('core/includes/pagination.html', {'pagination': data}).strip())

    def test_footer_exposes_first_last_current_and_elision_in_both_languages(self):
        request = self.factory.get('/items/?page=15')
        page = window_page(range(10000), request)
        for lang, summary in [('pl', '701–750 z 10000'), ('en', '701–750 of 10000')]:
            with translation.override(lang):
                data = window_payload(request, page)
                self.assertEqual([entry['label'] for entry in data['pages']], ['1', '…', '14', '15', '16', '…', '200'])
                html = render_to_string('core/includes/pagination.html', {'page': page}, request=request)
                self.assertIn('aria-current="page"', html)
                self.assertIn('href="/items/?page=200"', html)
                self.assertIn(summary, html)

    def test_nested_pages_keep_independent_parameters(self):
        request = self.factory.get('/task/?tab=main&page=3&q=Query&work_log_page=2')
        page = window_page(self.items, request, limit_parameter='work_log_limit', page_parameter='work_log_page')
        query = parse_qs(urlsplit(window_url(request, page, extra={'tab': 'work-log'})).query)
        self.assertEqual(query, {'tab': ['work-log'], 'q': ['Query'], 'page': ['3'], 'work_log_page': ['3']})
        self.assertEqual(window_url(request, page, parameters={'q': 'x'}), '/task/?q=x&work_log_page=3')
