import core.banners
import core.comment_images
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('dashboard', '0012_default_dashboard_dismissal'),
    ]

    operations = [
        migrations.AddField(
            model_name='dashboard',
            name='banner_image',
            field=models.FileField(blank=True, storage=core.comment_images.comment_image_storage, upload_to=core.banners.banner_upload_path),
        ),
        migrations.AddField(
            model_name='dashboard',
            name='banner_preset',
            field=models.CharField(blank=True, default='', max_length=32),
        ),
    ]
