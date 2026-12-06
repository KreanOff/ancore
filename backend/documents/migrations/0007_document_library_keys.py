from itertools import groupby, islice
from operator import attrgetter

from django.db import migrations, models

from core.catalog_keys import available_catalog_key


def backfill_drive_keys(apps, schema_editor):
    library = apps.get_model('documents', 'DocumentLibrary')
    drives = library.objects.using(schema_editor.connection.alias)
    ordered = drives.order_by('workplace_id', 'pk').iterator()
    for _, workspace_drives in groupby(ordered, key=attrgetter('workplace_id')):
        used = set()
        while batch := list(islice(workspace_drives, 500)):
            for drive in batch:
                drive.key = available_catalog_key(drive.name, used, fallback='D', minimum_name_length=False)
                used.add(drive.key)
            drives.bulk_update(batch, ['key'])


class Migration(migrations.Migration):
    dependencies = [('documents', '0006_backfill_space_drives')]

    operations = [
        migrations.AddField(
            model_name='documentlibrary', name='key', field=models.CharField('Klucz', max_length=5, default=''),
            preserve_default=False,
        ),
        migrations.RunPython(backfill_drive_keys, migrations.RunPython.noop),
        migrations.AddConstraint(
            model_name='documentlibrary',
            constraint=models.UniqueConstraint(fields=('workplace', 'key'), name='documents_library_workspace_key'),
        ),
        migrations.AddConstraint(
            model_name='documentlibrary',
            constraint=models.CheckConstraint(condition=models.Q(key__regex=r'^[A-Z]{1,5}$'),
                                              name='documents_library_key_format'),
        ),
    ]
