from itertools import groupby

from django.db import migrations, models

from core.catalog_keys import available_catalog_key


def backfill_catalog_keys(apps, schema_editor):
    database = schema_editor.connection.alias
    for model_name, fallback in (('Dashboard', 'P'), ('SavedTaskFilter', 'F')):
        model = apps.get_model('dashboard', model_name)
        records = model.objects.using(database)
        rows = records.order_by('workplace_id', 'pk').only('key', 'name', 'workplace_id').iterator()
        batch = []
        for _, workspace_rows in groupby(rows, key=lambda row: row.workplace_id):
            assigned = set()
            for row in workspace_rows:
                row.key = available_catalog_key(row.name, assigned, fallback=fallback, minimum_name_length=False)
                if row.key is None:
                    raise ValueError(f'No catalog key available for {model_name} #{row.pk}.')
                assigned.add(row.key)
                batch.append(row)
                if len(batch) == 500:
                    records.bulk_update(batch, ['key'])
                    batch.clear()
        if batch:
            records.bulk_update(batch, ['key'])


class Migration(migrations.Migration):
    dependencies = [('dashboard', '0010_expand_gadget_catalog')]

    operations = [
        migrations.AddField(
            model_name='dashboard', name='key', field=models.CharField('Klucz', max_length=5, blank=True),
        ),
        migrations.AddField(
            model_name='savedtaskfilter', name='key', field=models.CharField('Klucz', max_length=5, blank=True),
        ),
        migrations.RunPython(backfill_catalog_keys, migrations.RunPython.noop),
        migrations.AddConstraint(
            model_name='dashboard',
            constraint=models.UniqueConstraint(fields=('workplace', 'key'), name='dashboard_workspace_key'),
        ),
        migrations.AddConstraint(
            model_name='savedtaskfilter',
            constraint=models.UniqueConstraint(fields=('workplace', 'key'), name='task_filter_workspace_key'),
        ),
    ]
