from contextlib import closing
from copy import deepcopy
from io import BytesIO
from zipfile import ZipFile

from django.test import SimpleTestCase
from django.utils import timezone
from django.utils.translation import override

from core.i18n import t

from .defaults import template_definitions, template_settings
from .forms import SpaceDeleteForm
from .models import Space, SpaceConfiguration, SpaceTask, SpaceTaskActivity, WorkItem
from .report_xlsx import xlsx_response
from .reports import TASK_COLUMNS


class SpaceLanguageTests(SimpleTestCase):
    def test_only_unchanged_defaults_are_localized_for_both_key_formats(self):
        for factory in (template_definitions, template_settings):
            with self.subTest(factory=factory.__name__):
                settings = factory('scrum')
                with override('en'):
                    space = Space(pk=1, template='scrum', configuration=SpaceConfiguration(settings=settings))
                    self.assertEqual(space.display_options('types')[1]['label'], 'Bug')
                settings['types'][1]['label'] = 'Zadanie'
                settings['statuses'][1]['label'] = 'Do zrobienia'
                settings['statuses'][2]['key'] = 'CUSTOM'
                source = deepcopy(settings)
                space = Space(pk=1, template='scrum', configuration=SpaceConfiguration(settings=settings))
                item = WorkItem(space=space, work_type=settings['types'][0]['key'])
                task = SpaceTask(space=space, task_type=settings['categories'][0]['key'])
                with override('en'):
                    self.assertEqual(item.get_work_type_display(), 'Task')
                    self.assertEqual(item.get_work_type_display(localized=False), 'Zadanie')
                    self.assertEqual(task.get_task_type_display(), 'General')
                    self.assertEqual(task.get_task_group_display(), 'No group')
                    self.assertEqual(task.get_task_group_display(localized=False), 'Brak grupy')
                    self.assertEqual(space.display_options('types')[1]['label'], 'Zadanie')
                    self.assertEqual([row['label'] for row in space.display_statuses],
                                     ['To do', 'Do zrobienia', 'Do sprawdzenia', 'Done', 'Reopened'])
                with override('pl'):
                    self.assertEqual(item.get_work_type_display(), 'Zadanie')
                    self.assertEqual(space.display_statuses, source['statuses'])
                self.assertEqual(settings, source)

    @override('en')
    def test_comments_and_user_content_do_not_use_the_translation_catalog(self):
        activity = SpaceTaskActivity(kind='comment', message='Zadanie')
        self.assertEqual(activity.display_message, 'Zadanie')
        activity = SpaceTaskActivity(kind='system', message='zaktualizował zadanie', metadata={'changes': [
            {'field': 'tytuł', 'from_label': 'Zadanie', 'to_label': 'Gotowe'},
            {'field': 'priorytet', 'from_label': 'Niski', 'to_label': 'Wysoki'},
        ]})
        self.assertEqual(activity.display_message, 'updated the task')
        self.assertEqual(list(activity.display_changes), [
            {'field': 'title', 'from_label': 'Zadanie', 'to_label': 'Gotowe'},
            {'field': 'priority', 'from_label': 'Low', 'to_label': 'High'},
        ])
        self.assertEqual(activity.metadata['changes'][1]['to_label'], 'Wysoki')
        form = SpaceDeleteForm(space=Space(name='Zadanie'))
        self.assertIn('“Zadanie”', form.confirmation_message)
        self.assertEqual(form.submit_label, 'Delete space')

    def test_workbook_localizes_headings_and_keeps_data_and_typed_dates(self):
        now = timezone.now()
        rows = [['S-1', 'Zadanie', '', '', '', '', 1, now.isoformat(), '', '']]
        for language, sheet, title in [('pl', 'Raport', 'Tytuł'), ('en', 'Report', 'Title')]:
            with self.subTest(language=language), override(language):
                response = xlsx_response(
                    [t(label) for label in TASK_COLUMNS], rows, 'tasks.xlsx',
                    space=Space(name='S'), title=t('Zadania'), kind='tasks', now=now, scope='',
                )
                with closing(response), ZipFile(BytesIO(b''.join(response.streaming_content))) as book:
                    self.assertIn(f'name="{sheet}"', book.read('xl/workbook.xml').decode())
                    xml = book.read('xl/worksheets/sheet1.xml').decode()
                    self.assertIn(f'<t>{title}</t>', xml)
                    self.assertIn('<t>Zadanie</t>', xml)
                    self.assertRegex(xml, r'<c r="I7"[^>]*><v>\d+')
