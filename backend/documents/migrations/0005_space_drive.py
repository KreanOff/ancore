import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ('documents', '0004_drive_visibility'),
        ('spaces', '0007_remove_work_teams'),
    ]

    operations = [
        migrations.AddField(
            model_name='documentlibrary', name='space',
            field=models.OneToOneField(
                blank=True, editable=False, null=True, on_delete=django.db.models.deletion.CASCADE,
                related_name='drive', to='spaces.space',
            ),
        ),
        migrations.RemoveConstraint(model_name='documentlibrary', name='documents_unique_library_name'),
        migrations.AddConstraint(
            model_name='documentlibrary',
            constraint=models.UniqueConstraint(
                condition=models.Q(space__isnull=True), fields=('workplace', 'owner', 'name'),
                name='documents_unique_library_name',
            ),
        ),
    ]
