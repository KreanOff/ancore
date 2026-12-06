import django.utils.timezone
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('spaces', '0008_space_key_alias')]

    operations = [
        migrations.AddField(
            model_name='spacemembership', name='created_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AlterField(
            model_name='spacemembership', name='created_at',
            field=models.DateTimeField(blank=True, default=django.utils.timezone.now, null=True),
        ),
    ]
