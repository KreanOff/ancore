import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ('spaces', '0007_remove_work_teams'),
        ('workplaces', '0006_remove_retired_modules'),
    ]

    operations = [
        migrations.CreateModel(
            name='SpaceKeyAlias',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('key', models.CharField(max_length=12)),
                ('space', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='key_aliases', to='spaces.space')),
                ('workplace', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to='workplaces.workplace')),
            ],
            options={
                'constraints': [models.UniqueConstraint(fields=('workplace', 'key'), name='space_key_alias_unique')],
            },
        ),
    ]
