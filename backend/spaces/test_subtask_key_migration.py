from django.contrib.auth import get_user_model
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase

from workplaces.models import create_workplace_for_user
from .models import SpaceTask, WorkItem
from .testing import make_space


class SubtaskKeyMigrationTests(TransactionTestCase):
    def test_round_trip_preserves_numbers_links_and_original_space_prefix(self):
        user = get_user_model().objects.create_user(username='key-upgrade', email='key-upgrade@example.test')
        workspace = create_workplace_for_user(user, 'Migracja kluczy')
        space = make_space(user=user, workplace=workspace, name='Kontrola', key='KK', next_number=10)
        parent = SpaceTask.objects.create(space=space, title='Plan')
        space.next_number = 16
        space.save(update_fields=['next_number'])
        child = SpaceTask.objects.create(space=space, title='Projekt', parent=parent)
        nested = SpaceTask.objects.create(space=space, title='Szkic', parent=child)
        activity_id = child.activities.get(action='created').pk
        space.key = 'NOW'
        space.save(update_fields=['key'])

        before = [('spaces', '0010_space_banner')]
        executor = MigrationExecutor(connection)
        latest = executor.loader.graph.leaf_nodes()
        old_items = executor.loader.project_state(before).apps.get_model('spaces', 'WorkItem')
        try:
            executor.migrate(before)
            self.assertEqual(list(old_items.objects.filter(space_id=space.pk).order_by('number')
                                  .values_list('key', flat=True)), ['KK-10', 'KK-16', 'KK-17'])
            MigrationExecutor(connection).migrate(latest)
            rows = WorkItem.objects.filter(space=space).order_by('number').values_list(
                'task_id', 'number', 'key', 'legacy_key')
            self.assertEqual(list(rows), [
                (parent.pk, 10, 'KK-10', None),
                (child.pk, 16, 'KK-10-16', 'KK-16'),
                (nested.pk, 17, 'KK-16-17', 'KK-17'),
            ])
            self.assertEqual(child.activities.get().pk, activity_id)
            space.refresh_from_db()
            self.assertEqual(space.next_number, 18)
            new_child = SpaceTask.objects.create(space=space, title='Kolejne', parent=parent)
            self.assertEqual(new_child.work_item.key, 'NOW-10-18')
            MigrationExecutor(connection).migrate(before)
            self.assertEqual(list(old_items.objects.filter(space_id=space.pk).order_by('number')
                                  .values_list('key', flat=True)), ['KK-10', 'KK-16', 'KK-17', 'NOW-18'])
        finally:
            MigrationExecutor(connection).migrate(latest)
