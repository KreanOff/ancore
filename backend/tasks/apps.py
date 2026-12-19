from core.i18n import lazy_t
from django.apps import AppConfig


class TasksConfig(AppConfig):
    name = 'tasks'
    verbose_name = lazy_t('Tagi przestrzeni')
