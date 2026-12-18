import core.emoji
import django.core.validators
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('dashboard', '0013_dashboard_banner'),
    ]

    operations = [
        migrations.AddField(
            model_name='dashboard',
            name='color',
            field=models.CharField(default='#4285d4', max_length=7, validators=[django.core.validators.RegexValidator('^#[0-9a-fA-F]{6}\\Z', 'Podaj kolor w formacie #RRGGBB.')], verbose_name='Kolor ikony'),
        ),
        migrations.AddField(
            model_name='savedtaskfilter',
            name='color',
            field=models.CharField(default='#4285d4', max_length=7, validators=[django.core.validators.RegexValidator('^#[0-9a-fA-F]{6}\\Z', 'Podaj kolor w formacie #RRGGBB.')], verbose_name='Kolor ikony'),
        ),
        migrations.AlterField(
            model_name='dashboard',
            name='icon',
            field=models.CharField(default='layout-dashboard', editable=False, max_length=32, validators=[core.emoji.validate_emoji], verbose_name='Ikona'),
        ),
    ]
