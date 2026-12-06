import django.db.models.deletion
import django.utils.timezone
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ('documents', '0007_document_library_keys'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        # Keep the existing M2M rows and their IDs. Previous recipients could write.
        migrations.SeparateDatabaseAndState(state_operations=[
            migrations.CreateModel(
                name='DocumentLibraryMembership',
                fields=[
                    ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                    ('documentlibrary', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE,
                        related_name='memberships', to='documents.documentlibrary')),
                    ('user', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE,
                        related_name='document_library_memberships', to=settings.AUTH_USER_MODEL)),
                ],
                options={'db_table': 'documents_documentlibrary_shared_with', 'unique_together': {('documentlibrary', 'user')}},
            ),
            migrations.AlterField(model_name='documentlibrary', name='shared_with',
                field=models.ManyToManyField(blank=True, related_name='shared_document_libraries',
                    through='documents.DocumentLibraryMembership', to=settings.AUTH_USER_MODEL)),
        ]),
        migrations.AddField(
            model_name='documentlibrarymembership', name='role',
            field=models.CharField(choices=[('admin', 'Administrator'), ('member', 'Członek'), ('observer', 'Obserwator')],
                                   default='member', db_default='member', max_length=20),
        ),
        migrations.AddField(
            model_name='documentlibrarymembership', name='created_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AlterField(
            model_name='documentlibrarymembership', name='created_at',
            field=models.DateTimeField(blank=True, default=django.utils.timezone.now, null=True),
        ),
        migrations.AddConstraint(
            model_name='documentlibrarymembership',
            constraint=models.CheckConstraint(condition=models.Q(role__in=['admin', 'member', 'observer']),
                                               name='document_library_member_role_valid'),
        ),
    ]
