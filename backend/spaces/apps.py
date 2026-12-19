from core.i18n import lazy_t
from django.apps import AppConfig


class SpacesConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'spaces'
    verbose_name = lazy_t('Przestrzenie')

    def ready(self):
        from . import signals  # noqa: F401
