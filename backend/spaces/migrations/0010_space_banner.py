import core.banners
import core.comment_images
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('spaces', '0009_space_membership_created_at'),
    ]

    operations = [
        migrations.AddField(
            model_name='space',
            name='banner_preset',
            field=models.CharField(blank=True, default='', max_length=32),
        ),
        migrations.AddField(
            model_name='space',
            name='banner_image',
            field=models.FileField(blank=True, storage=core.comment_images.comment_image_storage, upload_to=core.banners.banner_upload_path),
        ),
    ]
