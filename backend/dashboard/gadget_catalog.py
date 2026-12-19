"""Names, descriptions and example data for the Pulpit editor."""
from core.i18n import lazy_t
from .models import DashboardGadget

Kind = DashboardGadget.Kind


def catalog_entry(kind, icon, description, category, *, presentation='', empty='', sample=None, unit=''):
    entry = {
        'kind': kind, 'name': kind.label, 'icon': icon, 'description': description,
        'category': category, 'category_label': lazy_t('Zadania') if category == 'tasks' else lazy_t('Statystyki'),
    }
    if presentation:
        entry.update(presentation=presentation, empty=empty)
    if sample is not None:
        entry['sample'] = {presentation: sample}
    if unit:
        entry['unit'] = unit
    return entry


def task_list(kind, icon, description, empty, examples):
    sample = []
    for index, (title, values) in enumerate(examples, start=1):
        sample.append({'key': f'PR-{index}', 'title': title, 'space': lazy_t('Projekt'),
                       'url': f'#sample-{index}', **values})
    return catalog_entry(kind, icon, description, 'tasks', presentation='items', empty=empty, sample=sample)


def breakdown(kind, icon, description, empty, examples, *, unit=''):
    sample = [{'key': str(index), 'label': label, 'count': count}
              for index, (label, count) in enumerate(examples)]
    return catalog_entry(kind, icon, description, 'charts', presentation='metrics', empty=empty, sample=sample, unit=unit)


GADGET_CATALOG = [
    catalog_entry(Kind.PROGRESS, 'chart-no-axes-combined',
                  lazy_t('Odsetek zamkniętych zadań, pasek postępu i liczby zadań w każdym statusie.'), 'charts'),
    catalog_entry(Kind.UPCOMING, 'calendar-days',
                  lazy_t('Do pięciu niezamkniętych zadań z terminem w ciągu 7 dni, licząc od dziś.'), 'tasks',
                  presentation='items', empty=lazy_t('Brak zadań z terminem w ciągu najbliższych 7 dni.')),
    catalog_entry(Kind.OVERDUE, 'calendar-clock',
                  lazy_t('Do pięciu niezamkniętych zadań z najstarszymi terminami sprzed dzisiaj.'), 'tasks',
                  presentation='items', empty=lazy_t('Brak zaległych zadań.')),
    catalog_entry(Kind.PRIORITIES, 'flag', lazy_t('Liczby niezamkniętych zadań według priorytetu.'), 'charts'),
    task_list(Kind.MY_TASKS, 'circle-user-round', lazy_t('Niezamknięte zadania przypisane do Ciebie.'),
              lazy_t('Brak niezamkniętych zadań przypisanych do Ciebie.'),
              [(lazy_t('Sprawdzić wyniki testów'), {'due': '2026-12-04'}), (lazy_t('Przejrzeć uwagi zespołu'), {})]),
    task_list(Kind.UNASSIGNED, 'user-round-alert', lazy_t('Niezamknięte zadania, które czekają na wykonawcę.'),
              lazy_t('Brak niezamkniętych zadań bez wykonawcy.'),
              [(lazy_t('Uzupełnić instrukcję wdrożenia'), {}), (lazy_t('Przygotować listę odbiorców'), {})]),
    task_list(Kind.BLOCKED, 'ban', lazy_t('Niezamknięte zadania z aktywną blokadą.'),
              lazy_t('Brak zablokowanych zadań.'),
              [(lazy_t('Opublikować raport'), {}), (lazy_t('Zatwierdzić plan prac'), {})]),
    task_list(Kind.DUE_TODAY, 'calendar-day', lazy_t('Niezamknięte zadania z terminem na dziś.'),
              lazy_t('Brak niezamkniętych zadań z terminem na dziś.'),
              [(lazy_t('Wysłać harmonogram'), {'due': '2026-12-04'}), (lazy_t('Sprawdzić poprawki'), {'due': '2026-12-04'})]),
    task_list(Kind.NO_DEADLINE, 'calendar', lazy_t('Niezamknięte zadania z nieuzupełnionym terminem.'),
              lazy_t('Brak niezamkniętych zadań bez terminu.'),
              [(lazy_t('Uporządkować notatki'), {}), (lazy_t('Przejrzeć zgłoszone pomysły'), {})]),
    task_list(Kind.HIGH_PRIORITY, 'flame', lazy_t('Niezamknięte zadania o pilnym lub wysokim priorytecie.'),
              lazy_t('Brak niezamkniętych zadań o pilnym lub wysokim priorytecie.'),
              [(lazy_t('Przywrócić dostęp do katalogu'), {'detail': lazy_t('Pilny')}), (lazy_t('Sprawdzić integrację'), {'detail': lazy_t('Wysoki')})]),
    task_list(Kind.RECENT_ADDED, 'file-plus-2', lazy_t('Najnowsze zadania utworzone w ciągu ostatnich 7 dni.'),
              lazy_t('Brak zadań utworzonych w ciągu ostatnich 7 dni.'),
              [(lazy_t('Opisać wyniki przeglądu'), {'detail': lazy_t('Utworzono: 04.12.2026')}), (lazy_t('Dodać dane do raportu'), {'detail': lazy_t('Utworzono: 02.12.2026')})]),
    task_list(Kind.RECENT_CLOSED, 'circle-check', lazy_t('Zadania zamknięte w ciągu ostatnich 7 dni.'),
              lazy_t('Brak zadań zamkniętych w ciągu ostatnich 7 dni.'),
              [(lazy_t('Sprawdzić dostęp do plików'), {'detail': lazy_t('Zamknięto: 04.12.2026')}), (lazy_t('Uzupełnić checklistę'), {'detail': lazy_t('Zamknięto: 01.12.2026')})]),
    task_list(Kind.IN_PROGRESS, 'loader-circle', lazy_t('Zadania w statusie „Realizowane”.'),
              lazy_t('Brak zadań w realizacji.'),
              [(lazy_t('Przetestować formularz'), {}), (lazy_t('Przygotować prezentację'), {})]),
    task_list(Kind.REOPENED, 'rotate-ccw', lazy_t('Zadania w statusie „Ponownie otwarte”.'),
              lazy_t('Brak ponownie otwartych zadań.'),
              [(lazy_t('Zweryfikować wyniki importu'), {}), (lazy_t('Poprawić opis procesu'), {})]),
    task_list(Kind.BACKLOG, 'list-ordered', lazy_t('Niezamknięte zadania znajdujące się w backlogu Przestrzeni.'),
              lazy_t('Brak niezamkniętych zadań w backlogu.'),
              [(lazy_t('Zebrać propozycje poprawek'), {}), (lazy_t('Przygotować dane testowe'), {})]),
    task_list(Kind.START_SOON, 'calendar-range', lazy_t('Zadania zaplanowane do rozpoczęcia w ciągu 7 dni, licząc od dziś.'),
              lazy_t('Brak zadań z rozpoczęciem zaplanowanym w ciągu najbliższych 7 dni.'),
              [(lazy_t('Rozpocząć przegląd dokumentacji'), {'detail': lazy_t('Start: 04.12.2026')}), (lazy_t('Zaplanować testy'), {'detail': lazy_t('Start: 07.12.2026')})]),
    breakdown(Kind.SPACE_LOAD, 'layers', lazy_t('Przestrzenie według liczby niezamkniętych zadań.'),
              lazy_t('Brak niezamkniętych zadań w tym zakresie.'), [(lazy_t('Projekt'), 12), (lazy_t('Zespół'), 5)]),
    breakdown(Kind.TEAM_LOAD, 'users', lazy_t('Wykonawcy według liczby przypisanych niezamkniętych zadań.'),
              lazy_t('Brak przypisanych niezamkniętych zadań.'), [('Alicja Nowak', 8), ('Jan Kowalski', 5)]),
    breakdown(Kind.TAG_COUNTS, 'tags', lazy_t('Tagi najczęściej używane w niezamkniętych zadaniach.'),
              lazy_t('Brak tagów w niezamkniętych zadaniach.'), [(lazy_t('Dokumentacja'), 9), (lazy_t('Testy'), 4)]),
    breakdown(Kind.TASK_TYPES, 'shapes', lazy_t('Liczby niezamkniętych zadań według typu zgłoszenia.'),
              lazy_t('Brak niezamkniętych zadań w tym zakresie.'), [(lazy_t('Zadanie'), 10), (lazy_t('Błąd'), 4)]),
    breakdown(Kind.DEADLINE_MIX, 'calendar-fold', lazy_t('Niezamknięte zadania według stanu terminu.'),
              lazy_t('Brak niezamkniętych zadań w tym zakresie.'),
              [(lazy_t('Po terminie'), 3), (lazy_t('Na dziś'), 2), (lazy_t('Po dzisiaj'), 8), (lazy_t('Bez terminu'), 4)]),
    breakdown(Kind.ASSIGN_MIX, 'user-round-check', lazy_t('Porównanie niezamkniętych zadań przypisanych i bez wykonawcy.'),
              lazy_t('Brak niezamkniętych zadań w tym zakresie.'), [(lazy_t('Przypisane'), 12), (lazy_t('Bez wykonawcy'), 5)]),
    breakdown(Kind.STORY_POINTS, 'calculator', lazy_t('Suma punktów estymacji niezamkniętych zadań według Przestrzeni.'),
              lazy_t('Brak punktów estymacji w niezamkniętych zadaniach.'), [(lazy_t('Projekt'), 21), (lazy_t('Zespół'), 13)], unit=lazy_t('pkt')),
    breakdown(Kind.WORK_TIME, 'timer', lazy_t('Czas zarejestrowany w ostatnich 7 dniach, według Przestrzeni.'),
              lazy_t('Brak zarejestrowanego czasu pracy w ciągu ostatnich 7 dni.'), [(lazy_t('Projekt'), 180), (lazy_t('Zespół'), 75)], unit='min'),
    catalog_entry(Kind.WEEKLY_FLOW, 'activity', lazy_t('Liczby utworzonych i zamkniętych zadań w ostatnich 7 dniach.'),
                  'charts', presentation='series', empty=lazy_t('Brak utworzonych lub zamkniętych zadań w ostatnich 7 dniach.'),
                  sample=[
                      {'key': f'2026-{day}', 'label': label, 'created': created, 'closed': closed}
                      for (day, label, created, closed) in [
                          ('11-28', '28.11', 0, 0), ('11-29', '29.11', 1, 0), ('11-30', '30.11', 4, 2),
                          ('12-01', '01.12', 3, 5), ('12-02', '02.12', 2, 1),
                          ('12-03', '03.12', 4, 3), ('12-04', '04.12', 2, 4),
                      ]
                  ]),
]

GADGET_BY_KIND = {entry['kind']: entry for entry in GADGET_CATALOG}
GADGET_ICONS = {kind: entry['icon'] for kind, entry in GADGET_BY_KIND.items()}
