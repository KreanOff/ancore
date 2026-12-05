from itertools import islice

from django.db import migrations


def create_space_drives(apps, schema_editor):
    database = schema_editor.connection.alias
    Space = apps.get_model('spaces', 'Space')
    Library = apps.get_model('documents', 'DocumentLibrary')
    spaces = Space.objects.using(database).filter(drive__isnull=True).values_list(
        'pk', 'workplace_id', 'user_id', 'name',
    ).iterator()
    while batch := list(islice(spaces, 500)):
        Library.objects.using(database).bulk_create([
            Library(space_id=pk, workplace_id=workplace_id, owner_id=owner_id, name=name)
            for pk, workplace_id, owner_id, name in batch
        ], ignore_conflicts=True)


def remove_empty_space_drives(apps, schema_editor):
    Library = apps.get_model('documents', 'DocumentLibrary')
    # Existing file and folder restrictions prevent losing data on rollback.
    Library.objects.using(schema_editor.connection.alias).filter(space__isnull=False).delete()


class Migration(migrations.Migration):
    dependencies = [('documents', '0005_space_drive')]

    operations = [migrations.RunPython(create_space_drives, remove_empty_space_drives)]
