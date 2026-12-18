from datetime import timedelta
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone

from tasks.models import TaskTag
from workplaces.models import WorkplaceMembership, create_workplace_for_user
from .defaults import template_settings
from .models import SpaceTask, SpaceTaskMembership
from .report_statistics import statistic_choices, statistic_counts
from .services import visible_items
from .summary import materialized_summary_items
from .testing import make_space


class ReportStatisticsTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.now = timezone.now()
        cls.owner = get_user_model().objects.create_user(username='owner', email='owner@example.test')
        cls.member = get_user_model().objects.create_user(username='member', email='member@example.test')
        cls.workspace = create_workplace_for_user(cls.owner, 'Statystyki')
        WorkplaceMembership.objects.create(workplace=cls.workspace, user=cls.member)
        cls.space = make_space(user=cls.owner, workplace=cls.workspace, name='Zadania')
        cls.space.configuration.settings['groups'] = [{'key': 'events', 'label': 'Wydarzenia'}]
        cls.space.configuration.save()
        other = make_space(user=cls.owner, workplace=cls.workspace, name='Pozostałe')
        cls.first = TaskTag.objects.create(user=cls.owner, workplace=cls.workspace, space=cls.space, name='Klient')
        cls.second = TaskTag.objects.create(user=cls.owner, workplace=cls.workspace, space=cls.space, name='Oferta')
        cls.foreign = TaskTag.objects.create(user=cls.owner, workplace=cls.workspace, space=other, name='Obcy tag')
        cls.main = SpaceTask.objects.create(
            space=cls.space, created_by=cls.owner, title='Spotkanie', task_type='meeting', task_group='events',
            priority='high', assignee=cls.member, blocked_at=cls.now, due_at=cls.now - timedelta(hours=1),
        )
        cls.main.tags.add(cls.first, cls.second)
        child = SpaceTask.objects.create(space=cls.space, created_by=cls.owner, title='Prezentacja', parent=cls.main)
        child.tags.add(cls.second)
        SpaceTask.objects.create(space=cls.space, created_by=cls.owner, title='Rozmowa', status='closed',
                                 due_at=cls.now - timedelta(days=1))
        cls.hidden = SpaceTask.objects.create(space=cls.space, created_by=cls.owner, title='Ukryte',
                                              visibility='private', private_owner=cls.owner)
        hidden_child = SpaceTask.objects.create(space=cls.space, created_by=cls.owner, title='Ukryte podzadanie',
                                               parent=cls.hidden, assignee=cls.owner)
        hidden_child.tags.add(cls.first)
        SpaceTask.objects.create(space=other, created_by=cls.owner, title='Obce', assignee=cls.owner)

    def setUp(self):
        self.request = SimpleNamespace(user=self.member, workplace=self.workspace)
        self.items = materialized_summary_items(visible_items(self.request).filter(space=self.space))

    def counts(self, *criteria, items=None):
        statistics = [{'label': field, 'field': field, 'value': str(value)} for field, value in criteria]
        return statistic_counts(self.items if items is None else items, statistics, self.now)

    def choices(self):
        return {field['value']: {option['value']: option['label'] for option in field['options']}
                for field in statistic_choices(self.request, self.space)}

    def test_available_values_and_counts_follow_changes_in_parent_access(self):
        choices = self.choices()
        self.assertEqual(choices['tag'], {str(self.first.pk): 'Klient', str(self.second.pk): 'Oferta'})
        self.assertEqual(choices['group'], {'events': 'Wydarzenia'})
        self.assertEqual(choices['category']['meeting'], 'Spotkanie')
        self.assertEqual(choices['status']['new'], 'Do zrobienia')
        self.assertEqual(choices['work_type']['task'], 'Zadanie')
        self.assertEqual(set(choices['assignee']), {'unassigned', str(self.member.pk)})
        criteria = [('assignee', self.owner.pk), ('condition', 'subtask'), ('tag', self.first.pk)]
        self.assertEqual(self.counts(*criteria), [0, 1, 1])
        grant = SpaceTaskMembership.objects.create(task=self.hidden, user=self.member)
        self.assertIn(str(self.owner.pk), self.choices()['assignee'])
        self.assertEqual(self.counts(*criteria), [1, 2, 2])
        grant.delete()
        self.assertNotIn(str(self.owner.pk), self.choices()['assignee'])
        self.assertEqual(self.counts(*criteria), [0, 1, 1])

    def test_counts_are_ordered_scoped_and_not_multiplied_by_tags(self):
        criteria = [
            ('priority', 'high'), ('tag', self.first.pk), ('tag', self.second.pk),
            ('status', 'new'), ('work_type', 'task'), ('category', 'meeting'), ('group', 'events'),
            ('assignee', self.member.pk), ('assignee', 'unassigned'), ('priority', 'high'),
        ]
        with self.assertNumQueries(1):
            self.assertEqual(self.counts(*criteria), [1, 1, 2, 2, 3, 1, 1, 1, 2, 1])
        self.assertEqual(self.counts(*criteria, items=self.items.filter(task__parent=self.main)),
                         [0, 0, 1, 1, 1, 0, 0, 0, 1, 0])
        self.assertEqual(self.counts(*criteria, items=self.items.none()), [0] * len(criteria))

    def test_new_space_uses_generated_dictionary_keys_even_before_first_task(self):
        space = make_space(user=self.owner, workplace=self.workspace, name='Rekrutacja', template='recruitment')
        space.configuration.settings = template_settings('recruitment')
        space.configuration.save()
        fields = {field['value']: field['options'] for field in statistic_choices(self.request, space)}
        self.assertNotIn('tag', fields)
        self.assertNotIn('group', fields)
        self.assertEqual(fields['work_type'][0]['label'], 'Kandydatura')
        criteria = [(field, fields[field][0]['value']) for field in ('status', 'work_type', 'category')]
        scope = visible_items(self.request).filter(space=space)
        self.assertEqual(self.counts(*criteria, items=scope), [0, 0, 0])
        SpaceTask.objects.create(space=space, created_by=self.member, title='Pierwsza kandydatura')
        self.assertEqual(self.counts(*criteria, items=scope), [1, 1, 1])

    def test_deadlines_include_boundaries_and_exclude_closed_tasks(self):
        for date in (self.now, self.now + timedelta(days=7), self.now + timedelta(days=7, seconds=1)):
            SpaceTask.objects.create(space=self.space, created_by=self.owner, title='Termin', due_at=date)
        self.assertEqual(self.counts(('condition', 'blocked'), ('condition', 'overdue'),
                                     ('condition', 'due_soon'), ('condition', 'no_due'),
                                     ('condition', 'parentless')), [1, 1, 2, 1, 5])

    def test_stale_conditions_never_count_the_whole_scope(self):
        self.second.space = self.foreign.space
        self.second.save(update_fields=['space'])
        deleted = self.first.pk
        self.first.delete()
        self.assertEqual(self.counts(('tag', deleted), ('tag', self.second.pk), ('assignee', 'invalid'),
                                     ('condition', 'unknown'), ('task__title', 'Spotkanie')), [0, 0, 0, 0, 0])
        with self.assertNumQueries(0):
            self.assertEqual(self.counts(), [])
