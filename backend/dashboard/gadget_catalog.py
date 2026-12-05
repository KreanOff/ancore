"""Names, descriptions and example data for the Pulpit editor."""
from .models import DashboardGadget

Kind = DashboardGadget.Kind


def catalog_entry(kind, icon, description, category, *, presentation='', empty='', sample=None, unit=''):
    entry = {
        'kind': kind, 'name': kind.label, 'icon': icon, 'description': description,
        'category': category, 'category_label': 'Zadania' if category == 'tasks' else 'Statystyki',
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
        sample.append({'key': f'PR-{index}', 'title': title, 'space': 'Projekt',
                       'url': f'#sample-{index}', **values})
    return catalog_entry(kind, icon, description, 'tasks', presentation='items', empty=empty, sample=sample)


def breakdown(kind, icon, description, empty, examples, *, unit=''):
    sample = [{'key': str(index), 'label': label, 'count': count}
              for index, (label, count) in enumerate(examples)]
    return catalog_entry(kind, icon, description, 'charts', presentation='metrics', empty=empty, sample=sample, unit=unit)


GADGET_CATALOG = [
    catalog_entry(Kind.PROGRESS, 'chart-no-axes-combined',
                  'Odsetek zamkniętych zadań, pasek postępu i liczby zadań w każdym statusie.', 'charts'),
    catalog_entry(Kind.UPCOMING, 'calendar-days',
                  'Do pięciu niezamkniętych zadań z terminem w ciągu 7 dni, licząc od dziś.', 'tasks',
                  presentation='items', empty='Brak zadań z terminem w ciągu najbliższych 7 dni.'),
    catalog_entry(Kind.OVERDUE, 'calendar-clock',
                  'Do pięciu niezamkniętych zadań z najstarszymi terminami sprzed dzisiaj.', 'tasks',
                  presentation='items', empty='Brak zaległych zadań.'),
    catalog_entry(Kind.PRIORITIES, 'flag', 'Liczby niezamkniętych zadań według priorytetu.', 'charts'),
    task_list(Kind.MY_TASKS, 'circle-user-round', 'Niezamknięte zadania przypisane do Ciebie.',
              'Brak niezamkniętych zadań przypisanych do Ciebie.',
              [('Sprawdzić wyniki testów', {'due': '2026-12-04'}), ('Przejrzeć uwagi zespołu', {})]),
    task_list(Kind.UNASSIGNED, 'user-round-alert', 'Niezamknięte zadania, które czekają na wykonawcę.',
              'Brak niezamkniętych zadań bez wykonawcy.',
              [('Uzupełnić instrukcję wdrożenia', {}), ('Przygotować listę odbiorców', {})]),
    task_list(Kind.BLOCKED, 'ban', 'Niezamknięte zadania z aktywną blokadą.',
              'Brak zablokowanych zadań.',
              [('Opublikować raport', {}), ('Zatwierdzić plan prac', {})]),
    task_list(Kind.DUE_TODAY, 'calendar-day', 'Niezamknięte zadania z terminem na dziś.',
              'Brak niezamkniętych zadań z terminem na dziś.',
              [('Wysłać harmonogram', {'due': '2026-12-04'}), ('Sprawdzić poprawki', {'due': '2026-12-04'})]),
    task_list(Kind.NO_DEADLINE, 'calendar', 'Niezamknięte zadania z nieuzupełnionym terminem.',
              'Brak niezamkniętych zadań bez terminu.',
              [('Uporządkować notatki', {}), ('Przejrzeć zgłoszone pomysły', {})]),
    task_list(Kind.HIGH_PRIORITY, 'flame', 'Niezamknięte zadania o pilnym lub wysokim priorytecie.',
              'Brak niezamkniętych zadań o pilnym lub wysokim priorytecie.',
              [('Przywrócić dostęp do katalogu', {'detail': 'Pilny'}), ('Sprawdzić integrację', {'detail': 'Wysoki'})]),
    task_list(Kind.RECENT_ADDED, 'file-plus-2', 'Najnowsze zadania utworzone w ciągu ostatnich 7 dni.',
              'Brak zadań utworzonych w ciągu ostatnich 7 dni.',
              [('Opisać wyniki przeglądu', {'detail': 'Utworzono: 04.12.2026'}), ('Dodać dane do raportu', {'detail': 'Utworzono: 02.12.2026'})]),
    task_list(Kind.RECENT_CLOSED, 'circle-check', 'Zadania zamknięte w ciągu ostatnich 7 dni.',
              'Brak zadań zamkniętych w ciągu ostatnich 7 dni.',
              [('Sprawdzić dostęp do plików', {'detail': 'Zamknięto: 04.12.2026'}), ('Uzupełnić checklistę', {'detail': 'Zamknięto: 01.12.2026'})]),
    task_list(Kind.IN_PROGRESS, 'loader-circle', 'Zadania w statusie „Realizowane”.',
              'Brak zadań w realizacji.',
              [('Przetestować formularz', {}), ('Przygotować prezentację', {})]),
    task_list(Kind.REOPENED, 'rotate-ccw', 'Zadania w statusie „Ponownie otwarte”.',
              'Brak ponownie otwartych zadań.',
              [('Zweryfikować wyniki importu', {}), ('Poprawić opis procesu', {})]),
    task_list(Kind.BACKLOG, 'list-ordered', 'Niezamknięte zadania znajdujące się w backlogu Przestrzeni.',
              'Brak niezamkniętych zadań w backlogu.',
              [('Zebrać propozycje poprawek', {}), ('Przygotować dane testowe', {})]),
    task_list(Kind.START_SOON, 'calendar-range', 'Zadania zaplanowane do rozpoczęcia w ciągu 7 dni, licząc od dziś.',
              'Brak zadań z rozpoczęciem zaplanowanym w ciągu najbliższych 7 dni.',
              [('Rozpocząć przegląd dokumentacji', {'detail': 'Start: 04.12.2026'}), ('Zaplanować testy', {'detail': 'Start: 07.12.2026'})]),
    breakdown(Kind.SPACE_LOAD, 'layers', 'Przestrzenie według liczby niezamkniętych zadań.',
              'Brak niezamkniętych zadań w tym zakresie.', [('Projekt', 12), ('Zespół', 5)]),
    breakdown(Kind.TEAM_LOAD, 'users', 'Wykonawcy według liczby przypisanych niezamkniętych zadań.',
              'Brak przypisanych niezamkniętych zadań.', [('Alicja Nowak', 8), ('Jan Kowalski', 5)]),
    breakdown(Kind.TAG_COUNTS, 'tags', 'Tagi najczęściej używane w niezamkniętych zadaniach.',
              'Brak tagów w niezamkniętych zadaniach.', [('Dokumentacja', 9), ('Testy', 4)]),
    breakdown(Kind.TASK_TYPES, 'shapes', 'Liczby niezamkniętych zadań według typu zgłoszenia.',
              'Brak niezamkniętych zadań w tym zakresie.', [('Zadanie', 10), ('Błąd', 4)]),
    breakdown(Kind.DEADLINE_MIX, 'calendar-fold', 'Niezamknięte zadania według stanu terminu.',
              'Brak niezamkniętych zadań w tym zakresie.',
              [('Po terminie', 3), ('Na dziś', 2), ('Po dzisiaj', 8), ('Bez terminu', 4)]),
    breakdown(Kind.ASSIGN_MIX, 'user-round-check', 'Porównanie niezamkniętych zadań przypisanych i bez wykonawcy.',
              'Brak niezamkniętych zadań w tym zakresie.', [('Przypisane', 12), ('Bez wykonawcy', 5)]),
    breakdown(Kind.STORY_POINTS, 'calculator', 'Suma punktów estymacji niezamkniętych zadań według Przestrzeni.',
              'Brak punktów estymacji w niezamkniętych zadaniach.', [('Projekt', 21), ('Zespół', 13)], unit='pkt'),
    breakdown(Kind.WORK_TIME, 'timer', 'Czas zarejestrowany w ostatnich 7 dniach, według Przestrzeni.',
              'Brak zarejestrowanego czasu pracy w ciągu ostatnich 7 dni.', [('Projekt', 180), ('Zespół', 75)], unit='min'),
    catalog_entry(Kind.WEEKLY_FLOW, 'activity', 'Liczby utworzonych i zamkniętych zadań w ostatnich 7 dniach.',
                  'charts', presentation='series', empty='Brak utworzonych lub zamkniętych zadań w ostatnich 7 dniach.',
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
