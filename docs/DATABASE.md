# Czysty schemat bazy danych

Od 18.10.2026 projekt ma nowy zestaw migracji początkowych, generowany
z aktualnych modeli. Zastępuje on całą poprzednią historię migracji aplikacji.
Migracje wbudowanych aplikacji Django pozostają standardowe.

Kolejne zmiany rozwijają ten schemat zwykłymi migracjami przyrostowymi.

## Wycofanie Zasobów i Zespołów

- `resources.0009_remove_resources` usuwa ewidencję, kategorie i historię
  operacji Zasobów. Usuwa też tabelę `resources_resourcecategory`, jeśli
  pozostała po wcześniejszej lokalnej wersji modułu. Pakiet `resources`
  zachowuje historię migracji potrzebną do aktualizacji istniejącej bazy.
- `spaces.0007_remove_work_teams` usuwa tabele Zespołów i ich członkostw,
  powiązania z Przestrzeniami oraz pole przypisania zespołu do zadania.
  Przestrzenie, zadania, przypisania do osób oraz uprawnienia Workspace,
  Przestrzeni i zadań pozostają zachowane. Migracja nie usuwa plików
  dawnych zdjęć Zespołów ze storage.
- `workplaces.0006_remove_retired_modules` czyści wpisy wycofanych modułów
  w ulubionych menu i na liście wyłączonych modułów Workspace.

Uprawnienia panelu Django do wycofanych modeli są usuwane. Ich typy
treści pozostają dostępne dla historycznych wpisów dziennika administracji.

Do aktualizacji bieżącego schematu służy `manage.py migrate`. Plan można
sprawdzić przez `manage.py migrate --plan`. Odzyskanie usuniętych rekordów
wymaga kopii bazy sprzed migracji.

## Pozostałe migracje przyrostowe

[accounts.0009_user_preferred_language](../backend/accounts/migrations/0009_user_preferred_language.py)
dodaje do `accounts_user` pole `preferred_language` na kod `pl` lub `en`.
Istniejące konta zaczynają z pustym polem. Pierwsze poprawne logowanie
z wybranym językiem przeglądarki może uzupełnić ten wybór. Zmiana języka
po zalogowaniu zapisuje go bezpośrednio na koncie. Cofnięcie migracji
usuwa zapisane preferencje językowe.

[workplaces.0008_workplace_banner](../backend/workplaces/migrations/0008_workplace_banner.py)
dodaje do `Workplace` pola `banner_image`, `banner_preset`, `banner_x`, `banner_y`
i `banner_zoom`. Istniejące Workspace otrzymują puste pola obrazu i motywu
oraz centralny kadr (50, 50, 1). Aplikacja wyświetla wówczas domyślną
„Stację kosmiczną”. Cofnięcie migracji usuwa wybór, odwołanie do pliku i kadr
z bazy, pozostawiając sam plik w prywatnym magazynie.

Migracje [accounts.0008_banner_zoom_limit](../backend/accounts/migrations/0008_banner_zoom_limit.py),
[spaces.0016_banner_zoom_limit](../backend/spaces/migrations/0016_banner_zoom_limit.py)
i [dashboard.0016_banner_zoom_limit](../backend/dashboard/migrations/0016_banner_zoom_limit.py)
podnoszą górną granicę powiększenia banerów z 3 do 4 w walidatorach Django.
Nie przeliczają kadrów i nie zmieniają plików. Przy powrocie do poprzedniego
kodu wartości powyżej 3 pozostaną w bazie, ale zostaną odrzucone przy walidacji.

Migracje [spaces.0015_banner_crop](../backend/spaces/migrations/0015_banner_crop.py)
i [dashboard.0015_banner_crop](../backend/dashboard/migrations/0015_banner_crop.py)
dodają do `Space` i `Dashboard` pozycję banera (`banner_x`, `banner_y`, 0–100%)
i powiększenie (`banner_zoom`, początkowo 1–3). Dotychczasowe rekordy zaczynają z wartościami
50, 50 i 1. Migracje zachowują wybór grafiki i ścieżkę pliku. Cofnięcie usuwa
wyłącznie ustawienia kadru.

`spaces.0012_space_report` dodaje tabelę definicji [raportów](SPACES.md#raporty-przestrzeni)
z powiązaniem do przestrzeni i autora, nazwą, listami miar i własnych
statystyk w JSON oraz czasem zmiany. Indeks wspiera odczyt od najnowszej
zmiany dla pary przestrzeń–autor. Cofnięcie migracji usuwa zapisane definicje.

`spaces.0013_report_snapshot` dodaje `SpaceReportSnapshot` z unikalną parą
`(report, day)`, czasem ostatniego pomiaru i listą kluczy, etykiet oraz
liczbowych wyników w JSON. Raport ma wiele pomiarów przez `snapshots`.
Usunięcie raportu usuwa je kaskadowo. Cofnięcie migracji usuwa historię,
pozostawiając definicje raportów. Migracja nie uzupełnia poprzednich dni.

`spaces.0014_report_periods` dodaje do definicji `collection_period`,
`period_anchor` i `retention_count` (0 oznacza brak limitu, maksymalnie 1000).
Do wyników dodaje `collection_period` oraz `period_start`. Pole `day` wskazuje
dzień ostatniego odczytu. W istniejących wpisach pusty początek oznacza
ten sam dzień. Migracja zachowuje raportowanie dzienne i wszystkie wyniki.
Cofnięcie usuwa ustawienia i datę rozpoczęcia okresu. Usunięcie pomiarów
przez limit jest trwałe.

`dashboard.0014_catalog_icon_colors` dodaje do `Dashboard` i `SavedTaskFilter`
pole `color` w formacie `#RRGGBB`. Istniejące i nowe wpisy mają domyślnie
kolor Dysku `#4285d4`. Pole `Dashboard.icon` zachowuje historyczne wartości.
Formularze i widoki korzystają ze stałych symboli modeli. Cofnięcie migracji
usuwa obie kolumny kolorów.

`spaces.0011_subtask_keys` rozszerza `WorkItem.key` do 34 znaków i dodaje
`legacy_key`. Podzadanie `KK-16` z rodzicem o numerze 10 otrzymuje klucz
`KK-10-16`. Migracja zachowuje pierwotny prefiks, poprzedni klucz jako alias
oraz numery, relacje i liczniki. Zadania główne pozostają bez zmian.
Cofnięcie migracji przywraca poprzednie klucze, a dla podzadań dodanych po
aktualizacji pomija numer rodzica. Przed aktualizacją wykonaj kopię bazy.

`tasks.0002_tag_workspace_code` zastępuje globalną unikalność `TaskTag.code`
unikalnością pary `(workplace, code)`. Zachowuje dotychczasowe kody, relacje
zadań i notatki. Dla historycznych wierszy bez Workspace obowiązuje
`NULLS NOT DISTINCT`. Przed cofnięciem migracji trzeba rozwiązać ewentualne
powtórzenia kluczy tagów pomiędzy Workspace.

`spaces.0010_space_banner` i `dashboard.0013_dashboard_banner` dodają pola
`banner_preset` i `banner_image` do Przestrzeni i Pulpitu. Obie wartości są
początkowo puste, więc dotychczasowe nagłówki zachowują domyślne grafiki.
Pierwsze pole zawiera klucz gotowej panoramy, drugie ścieżkę własnego pliku
w prywatnym magazynie. Cofnięcie migracji usuwa wybory i ścieżki z bazy,
pozostawiając pliki w magazynie.

`dashboard.0012_default_dashboard_dismissal` dodaje zapis usunięcia domyślnego
pulpitu, unikalny dla pary konto–Workspace. Migracja tworzy pustą tabelę.
Usunięcie konta lub Workspace kasuje powiązany zapis.

`dashboard.0011_catalog_keys` i `documents.0007_document_library_keys` nadają
klucze istniejącym Pulpitom, Filtrom i Dyskom w kolejności identyfikatorów
w obrębie Workspace. Zachowują identyfikatory rekordów, slugi i powiązania.
Jeśli starsze rekordy wyczerpią krótsze skróty, migracja może użyć dłuższego
klucza z maksymalnie pięciu liter. `spaces.0008_space_key_alias` dodaje
tabelę aliasów używaną przy późniejszej zmianie klucza Przestrzeni.
Migracja zachowuje obecne klucze Przestrzeni i zadań.

`documents.0005_space_drive` dodaje opcjonalne powiązanie jeden do jednego
`DocumentLibrary.space`. Unikalność nazwy w obrębie Workspace obejmuje dyski
samodzielne. `documents.0006_backfill_space_drives` dodaje dyski istniejącym
Przestrzeniom. Cofnięcie zachowuje ochronę zawartości: dysk zawierający pliki
lub foldery blokuje usunięcie rekordu.

`accounts.0006_registration_settings_admin_enabled` dodaje do modelu
`RegistrationSettings` pole `admin_enabled` z domyślną wartością `True`. Steruje dostępem
do całego `/admin/` niezależnie od rejestracji. Cofnięcie usuwa tylko tę flagę.

`accounts.0005_registration_settings` tworzy tabelę z jednym globalnym
ustawieniem dostępności rejestracji. Migracja zapisuje domyślnie włączoną
rejestrację. Cofnięcie migracji usuwa tabelę wraz z ustawieniem.

`accounts.0004_user_profile_banner_crop` (04.11.2026) dodaje do `User` pola
`profile_banner_x`, `profile_banner_y` i `profile_banner_zoom`. Istniejące konta
otrzymują wartości 50, 50 i 1, zachowujące dotychczasowy centralny kadr.
Pozycje mają zakres 0–100. Od migracji `accounts.0008_banner_zoom_limit` powiększenie ma zakres 1–4.
Pliki i ich ścieżki nie zmieniają się: kadrowanie zapisuje tylko metadane.
Zastosuj `manage.py migrate` po sprawdzeniu planu i wykonaniu backupu.
Cofnięcie usuwa ustawienia kadru, zachowując obrazy i wcześniejsze pole
`profile_banner`; kod sprzed migracji pokazuje je centralnie bez powiększenia.

`accounts.0003_user_profile_banner` (04.11.2026) dodaje opcjonalne pole
`User.profile_banner` ze ścieżką pliku w `profile_banners/`. Istniejące konta
otrzymują pustą wartość, dla której interfejs pokazuje domyślną lokalną tapetę;
migracja nie kopiuje obrazu ani nie zmienia awatarów, tożsamości i dostępu.
Przed zastosowaniem na istniejącej bazie wykonaj backup i sprawdź
`manage.py migrate --plan`, następnie `manage.py migrate`.
Cofnięcie usuwa kolumnę i powiązania kont z banerami, ale nie kasuje plików
ze storage. Przywrócenie tych powiązań wymaga backupu. Zastąpienie lub reset
banera w aplikacji usuwa poprzedni, nieużywany plik dopiero po zatwierdzeniu
transakcji; nie jest to operacja migracji.

`spaces.0006_task_classification` (03.11.2026) dodaje opcjonalny klucz grupy
`SpaceTask.task_group` z pustą wartością dla istniejących zadań. Kategoria
`task_type` zachowuje dane i limit 20 znaków, a jej wybory są walidowane
przez formularze według konfiguracji Przestrzeni zamiast stałej listy modelu.
Kategorie i grupy są słownikami w istniejącym JSON `SpaceConfiguration.settings`;
starsze konfiguracje odczytują dotychczasowe kategorie i pustą listę grup.
Migracja nie przepisuje przypisań, kluczy zadań ani uprawnień. Zastosuj
`manage.py migrate`; cofnięcie usuwa zapisane przypisania grup.

`spaces.0004_workitem_start_at` (29.10.2026) zastępuje datę rozpoczęcia
`WorkItem.start_on` pełną datą i godziną `start_at`. Migracja kopiuje istniejące
dni jako 00:00 w `settings.TIME_ZONE`, niezależnie od strefy połączenia bazy;
puste wartości pozostają puste. `SpaceTask.due_at` i daty sprintów nie zmieniają
się. Cofnięcie zachowuje lokalny dzień rozpoczęcia, ale usuwa informację
o godzinie. Przed zastosowaniem wykonaj backup i sprawdź `manage.py migrate
--plan`, następnie `manage.py migrate`.

`spaces.0003_space_dashboard_layout` (28.10.2026) dodaje osobiste układy
podsumowania Przestrzeni: JSON pozycji/rozmiarów gadżetów, rewizję i unikalną
parę Przestrzeń/użytkownik. Nie przepisuje danych zadań ani Pulpitów Workspace;
bez zapisanego rekordu odczyt zwraca domyślny układ. Usunięcie użytkownika
lub Przestrzeni usuwa powiązaną preferencję. Zastosuj `manage.py migrate`.

`dashboard.0003_dashboard_preferences` (22.10.2026) dodaje ikonę, zakres
danych, listę Przestrzeni, opcjonalny zapisany filtr i interwał odświeżania.
Istniejące pulpity zachowują dane i dostęp: otrzymują ikonę pulpitu,
zakres Workspace i wyłączone odświeżanie. Po backupie zastosuj `manage.py migrate`.
Usunięcie filtra zeruje relację, zachowując wybrany tryb zakresu;
odczyt pokazuje wtedy niedostępne źródło zamiast rozszerzać dane.

`dashboard.0004_dashboard_emoji_library` zamienia osiem stałych wyborów ikony
na walidator lokalnego katalogu Fluent Emoji. Pole pozostaje `varchar(32)`;
nowe wybory zapisują Unicode, a wcześniejsze identyfikatory są obsługiwane
jako aliasy. Migracja zmienia wyłącznie stan Django (`sqlmigrate`: no-op),
bez SQL zmieniającego tabelę i bez przepisywania rekordów.

`dashboard.0005_dashboard_membership_roles` dodaje role udostępnienia Pulpitów.
`DashboardMembership` przejmuje istniejącą tabelę `dashboard_dashboard_shared_with`
bez jej odtwarzania ani kopiowania relacji. Zachowane są PK, odbiorcy i unikalność
pary pulpit/osoba. Migracja dodaje rolę `observer` wszystkim dotychczasowym
odbiorcom; data ich dołączenia pozostaje nieznana (`NULL`). Nowe udostępnienia
otrzymują datę i wybraną rolę. [Wzorzec migracji Django](https://docs.djangoproject.com/en/6.0/howto/writing-migrations/#changing-a-manytomanyfield-to-use-a-through-model).
Po backupie zastosuj `manage.py migrate`. Cofnięcie zachowuje odbiorców,
ale usuwa dodatkowe kolumny ról i dat.

`dashboard.0006_saved_filter_membership_roles` przejmuje istniejącą tabelę
`dashboard_savedtaskfilter_shared_with` przez `SavedTaskFilterMembership`,
zachowując jej identyfikator, PK relacji i odbiorców. Dodaje role i datę
według tego samego wzorca co Pulpity: dotychczasowi odbiorcy są obserwatorami
z nieznaną datą, a nowe udostępnienia zapisują datę. Cofnięcie usuwa dodatkowe
kolumny, zachowując relacje. Po backupie zastosuj `manage.py migrate`.

## Udostępnienia zasobów i linki do dołączenia

`documents.0008_document_library_membership_roles` rozwija istniejącą tabelę
odbiorców Dysku przez `DocumentLibraryMembership`. Zachowuje identyfikatory,
użytkowników i pary dysk/osoba. Dotychczasowi odbiorcy otrzymują rolę `member`,
która zachowuje ich prawo zapisu. Data historycznych nadań jest pusta.
`spaces.0009_space_membership_created_at` zapisuje daty nowych członkostw
Przestrzeni; istniejące wpisy zachowują pustą datę.

`workplaces.0007_resource_invite_links` tworzy `ResourceInviteLink` i
`ResourceInviteLinkUse`. Ograniczenie w bazie wymaga dokładnie jednego celu
z czterech kluczy obcych. Usunięcie zasobu usuwa jego linki i rejestr użyć.
Rejestr zachowuje unikalność pary link/konto. Istniejące linki Workspace
pozostają w `WorkplaceInviteLink` i zachowują swoje adresy.

## Usunięcie zaproszeń e-mail (25.10.2026)

`dashboard.0007_remove_workspace_invitations` usuwa osobiste stany dawnych
zaproszeń i relację `NotificationState.invitation`. Komentarze, przypomnienia
i ich stany pozostają zachowane. `workplaces.0005_remove_email_invitations`
usuwa `WorkplaceInvitation` i pole domeny linków. Linki mające wcześniej
ograniczenie domeny zostają unieważnione, aby usunięcie warunku nie poszerzyło
ich zamierzonego dostępu; zwykłe linki i rejestr użyć pozostają zachowane.
Konta, aktywne członkostwa, role, zadania, dokumenty i identyfikatory Workspace
nie zmieniają się. Stare zaproszenia nie są przekształcane w członkostwa.
Cofnięcie migracji odtwarza schemat, ale nie przywraca usuniętych zaproszeń
ani stanów; odzyskanie tych danych wymaga backupu sprzed zmiany.

Migracje są przyrostowe dla bieżącego schematu. Przed zastosowaniem wykonaj
backup i sprawdź `manage.py migrate --plan`, następnie `manage.py migrate`.
Test `workplaces.test_email_retirement_migration` sprawdza upgrade istniejących
danych oraz zachowanie dostępu i zawartości. Testy nie stosują migracji do
lokalnej bazy użytkownika.

## Osobiste gwiazdki dokumentów (25.10.2026)

`documents.0003_personal_document_stars` zastępuje wspólne `is_starred`
relacją `favorited_by` dla `Document`, `Folder` i `WorkspaceDocument`.
Dotychczasowe oznaczone rekordy otrzymują gwiazdkę swojego właściciela;
stare pole nie przechowywało autora operacji. Migracja nie przypisuje tych
oznaczeń innym członkom Workspace. Zawartość, UUID, pliki, lokalizacje
i dostęp pozostają zachowane. Nieużywany `WorkspaceDocumentFolder`
nie zmienia schematu.

Cofnięcie odtwarza wspólny bool na podstawie oznaczenia właściciela.
Osobistych oznaczeń pozostałych użytkowników nie da się odwzorować w dawnym
schemacie; ich odzyskanie po cofnięciu wymaga backupu. Przed zastosowaniem
wykonaj backup i sprawdź `manage.py migrate --plan`, następnie
`manage.py migrate`. Testy `documents.test_personal_stars` sprawdzają
migrację istniejących danych i izolację osobistych oznaczeń.

## Zakres resetu z 18.10.2026

Usunięto pakiety `backend/legacy` i `backend/kanban`, historyczne modele
pracy z `tasks`, ich członkostwa, zaproszenia, szablony, pliki i historię,
a także dawne subskrypcje i dostawy powiadomień w `dashboard`.
Zniknęły mapowania `Space.project`, `WorkItem.legacy_task`, `LegacyKanbanLink`
oraz wybór starego storage plików. Dawne adresy `/tasks/`, `/kanban/`
i `/contacts/`, także scoped, nie są rejestrowane.

`tasks` zawiera obecnie wyłącznie `TaskTag`, `TaskTagNote`, formularz,
obsługę katalogu tagów i współdzielone szablony. Tagi nadal należą do Przestrzeni.
`static/js/tasks.js` oraz wspólne CSS pozostają używane przez bieżące moduły.
Tablice Kanban i Scrum w Przestrzeniach działają na `SpaceTask`/`WorkItem`.

`NotificationState` wskazuje dokładnie jedno źródło: komentarz Przestrzeni,
przypomnienie Przestrzeni. Dostęp i edycja
korzystają bezpośrednio z `spaces.access`. Zmiana Workspace nie wykonuje
backfillu dawnych danych.

Pozostałe aplikacje zachowują swój aktualny schemat. Ten reset nie dodaje
nowych funkcji ani nie zmienia wyglądu interfejsu. Pliki uploadów nie należą
do resetu PostgreSQL i nie są kasowane przez zastosowanie migracji.

## Uruchomienie na pustej bazie

Utwórz pustą, dedykowaną bazę PostgreSQL i ustaw jej nazwę w `DB_NAME`
w lokalnym `.env` (pozostałe zmienne: `DB_HOST`, `DB_PORT`, `DB_USER`,
`DB_PASSWORD`). Następnie:

```sh
.venv/bin/python manage.py check
.venv/bin/python manage.py migrate --plan
.venv/bin/python manage.py migrate
.venv/bin/python manage.py makemigrations --check --dry-run
```

Nowa baza ma puste katalogi biznesowe i nie zawiera kont. Pierwsze konto
utwórz przez rejestrację; administratora opcjonalnie przez
`.venv/bin/python manage.py createsuperuser`.

Migracje początkowe z resetu z 18.10.2026 wymagają pustej bazy. Bieżące
migracje przyrostowe działają na schemacie po tym resecie. Nie stosuj
resetu do poprzedniej bazy przez `--fake`;
przed resetem zachowaj kopię PostgreSQL i potrzebnych uploadów.
Odtworzenie kopii starej bazy wymaga również kodu sprzed zmiany schematu.
Kopie lokalne trzymaj poza Git, np. w `.cache/database-backups/`.

## Weryfikacja

`accounts.0002_user_default_workplace` dodaje opcjonalny osobisty wybór Workspace
do konta. Istniejące konta zaczynają bez preferencji, a dane i identyfikatory
Workspace pozostają zachowane. Relacja ma `SET_NULL` przy usunięciu Workspace;
uprawnienia nadal wynikają z właściciela lub aktywnego członkostwa. Przed
zastosowaniem migracji na istniejącej bazie wykonaj standardowy backup.

Pełny runner `.venv/bin/python scripts/run_tests.py` tworzy osobną pustą
bazę, stosuje nowe migracje i testuje aktywne moduły. Regresje schematu
znajdują się w `core.test_schema_baseline`; testy dawnych przejść migracyjnych
zastąpiono czystym startem. Nie są już wspierane importy historycznych danych
Tasks/Kanbana przez usunięte migracje.
