import json

from django.db.models import Q
from django.http import JsonResponse
from django.template.loader import render_to_string
from django.test import SimpleTestCase
from django.utils.translation import override

from spaces.defaults import template_definitions, template_settings
from spaces.models import SpaceConfiguration

from .filter_search import Compiler
from .gadget_catalog import GADGET_CATALOG
from .gadget_metrics import _type_metric_rows
from .models import Dashboard, DashboardGadget
from .pulpit_forms import DashboardForm


class DashboardLanguageTests(SimpleTestCase):
    def test_widget_labels_and_forms_follow_each_request(self):
        for language, name, field in (
            ('pl', 'Postęp pracy', 'Nazwa'),
            ('en', 'Work progress', 'Name'),
            ('pl', 'Postęp pracy', 'Nazwa'),
        ):
            with self.subTest(language=language), override(language):
                payload = json.loads(JsonResponse({'entries': GADGET_CATALOG}).content)
                progress = next(entry for entry in payload['entries'] if entry['kind'] == 'progress')
                self.assertEqual(progress['name'], name)
                self.assertEqual(str(DashboardForm.base_fields['name'].label), field)
                self.assertEqual(DashboardGadget(kind='progress').label, name)

    def test_user_defined_names_are_preserved(self):
        with override('en'):
            default = Dashboard(name='Pulpit domyślny', is_default=True)
            self.assertEqual(default.display_name, 'Default dashboard')
            self.assertEqual(default.name, 'Pulpit domyślny')
            self.assertEqual(Dashboard(name='Pulpit domyślny').display_name, 'Pulpit domyślny')
            self.assertEqual(Dashboard(name='Dla ciebie', is_default=True).display_name, 'Dla ciebie')
            self.assertEqual(DashboardGadget(kind='progress', title='Postęp pracy').label, 'Postęp pracy')

    def test_saved_filter_labels_do_not_depend_on_viewer_language(self):
        compiler = Compiler(request=None)
        for language in ('en', 'pl'):
            with self.subTest(language=language), override(language):
                self.assertEqual(compiler.equal('category', 'Realizowane'), Q(task__status='in_progress'))
                self.assertEqual(compiler.equal('category', 'In progress'), Q(task__status='in_progress'))
                self.assertEqual(compiler.equal('priority', 'Wysoki'), Q(task__priority='high'))
                self.assertEqual(compiler.equal('priority', 'High'), Q(task__priority='high'))

    def test_issue_type_chart_keeps_groups_and_custom_names_across_languages(self):
        settings = template_settings('tasks')
        settings['types'].append({'key': 'custom', 'label': 'Task'})
        configurations = {
            1: SpaceConfiguration(settings=template_definitions('tasks')),
            2: SpaceConfiguration(settings=settings),
        }
        rows = [(1, 'tasks', 'task', 2), (2, 'tasks', settings['types'][0]['key'], 3),
                (2, 'tasks', 'custom', 1)]
        for language, name in (('pl', 'Zadanie'), ('en', 'Task')):
            with self.subTest(language=language), override(language):
                self.assertEqual(_type_metric_rows(rows, configurations), [
                    {'key': 'Zadanie', 'label': name, 'count': 5},
                    {'key': 'Task', 'label': 'Task', 'count': 1},
                ])
        settings['types'][-1]['label'] = 'Zadanie'
        with override('en'):
            self.assertEqual(_type_metric_rows(rows, configurations), [
                {'key': 'Zadanie', 'label': 'Zadanie', 'count': 6},
            ])

    def test_first_render_matches_the_widget_language(self):
        values = {'closed': 1, 'total': 4, 'percent': 25}
        for language, text in (('pl', 'Zamknięte: 1 z 4'), ('en', 'Closed: 1 of 4')):
            with self.subTest(language=language), override(language):
                self.assertIn(text, render_to_string('dashboard/includes/work_progress.html', values))
