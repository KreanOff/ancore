from django.core.management.base import BaseCommand

from spaces.report_snapshots import collect_daily_reports


class Command(BaseCommand):
    help = 'Zbierz jednorazowo bieżące statystyki raportów wymagających aktualizacji.'

    def handle(self, *args, **options):
        count = collect_daily_reports()
        self.stdout.write(self.style.SUCCESS(f'Zaktualizowane raporty ({count})'))
