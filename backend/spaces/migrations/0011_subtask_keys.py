"""Include the immediate parent's number while preserving existing subtask links."""
from itertools import batched

from django.db import migrations, models


def subtask_batches(apps, schema_editor):
    items = apps.get_model('spaces', 'WorkItem').objects.using(schema_editor.connection.alias)
    children = items.filter(task__parent_id__isnull=False).order_by('pk').only(
        'key', 'legacy_key', 'number', 'space_id',
    ).annotate(
        parent_number=models.F('task__parent__work_item__number'),
        parent_space=models.F('task__parent__work_item__space_id'),
    )
    for batch in batched(children.iterator(chunk_size=500), 500):
        yield items, batch


def add_parent_number(apps, schema_editor):
    for items, batch in subtask_batches(apps, schema_editor):
        for item in batch:
            if item.parent_number is None or item.parent_space != item.space_id:
                raise ValueError(f'Nieprawidłowy rodzic podzadania WorkItem {item.pk}.')
            # The space may have changed its key since this number was issued.
            prefix, _, suffix = item.key.rpartition('-')
            if not prefix or suffix != str(item.number):
                raise ValueError(f'Nieprawidłowy klucz podzadania WorkItem {item.pk}.')
            item.legacy_key = item.key
            item.key = f'{prefix}-{item.parent_number}-{item.number}'
        items.bulk_update(batch, ['key', 'legacy_key'])


def remove_parent_number(apps, schema_editor):
    for items, batch in subtask_batches(apps, schema_editor):
        for item in batch:
            # Subtasks created after the upgrade have no earlier key.
            item.key = item.legacy_key or f"{item.key.rsplit('-', 2)[0]}-{item.number}"
        items.bulk_update(batch, ['key'])


class Migration(migrations.Migration):
    dependencies = [('spaces', '0010_space_banner')]
    operations = [
        migrations.AlterField(model_name='workitem', name='key', field=models.CharField(max_length=34)),
        migrations.AddField(
            model_name='workitem', name='legacy_key',
            field=models.CharField(editable=False, max_length=32, null=True),
        ),
        migrations.RunPython(add_parent_number, remove_parent_number),
    ]
