# Rozwój lokalny i testy

[Dokumentacja](README.md) · [Architektura](ARCHITECTURE.md) · [Baza danych](DATABASE.md) · [Frontend](FRONTEND.md) · [Serwer](PRODUCTION.md)

Ta instrukcja uruchamia Django z interfejsem React na `127.0.0.1:8000`.
Pełne edytory dokumentów można dołączyć później. Do instalacji całego zestawu
usług na Linuksie służy [instalator serwerowy](PRODUCTION.md#instalacja).

[Wymagania](#wymagania) · [Baza i konfiguracja](#baza-i-plik-env) ·
[Start](#pierwsze-uruchomienie) · [Testy](#testy) · [Diagnostyka](#diagnostyka) · [Dokumentacja](#dokumentacja)

## Wymagania

| Narzędzie | Wersja i zastosowanie |
| --- | --- |
| Python | Projekt wskazuje lokalnie 3.15.0 w [requirements.txt](../requirements.txt). [Obraz serwerowy](../deploy/Dockerfile) używa 3.14.8. Przy diagnozowaniu różnic sprawdź wersję interpretera. |
| Django | 6.1.2 wraz ze sterownikiem PostgreSQL, PyJWT i XlsxWriter w pliku zależności |
| PostgreSQL | 15 lub nowszy. Potrzebujesz osobnej bazy i roli z prawem tworzenia tabel. |
| Node.js i pnpm | Node.js 22+ i pnpm 11. [Pakiet aplikacji](../frontend/app/package.json) wskazuje pnpm 11.25.0. |
| Git | Klon repozytorium i kontrola zmian |

Python 3.15 jest wyborem środowiska lokalnego. Przy sprawdzaniu zgodności
z wdrożeniem odtwórz środowisko z wersją Pythona przypiętą w Dockerfile.
Po zmianie interpretera utwórz nowe środowisko wirtualne i zainstaluj
zależności ponownie. Kopiowanie katalogu `site-packages` pomija instalację
rozszerzeń dla nowej wersji Pythona.

## Baza i plik .env

1. Sklonuj repozytorium. Wszystkie dalsze polecenia wykonuj w jego katalogu głównym.

   ```sh
   git clone https://github.com/the-krian/ancore.git
   cd ancore
   ```

2. Na lokalnym serwerze PostgreSQL przygotuj **pustą bazę**. Jeśli masz już
   przydzieloną rolę i bazę, przejdź do następnego kroku. Przykład dla
   administratora PostgreSQL tworzy rolę z hasłem wpisywanym w terminalu
   oraz bazę należącą do tej roli.

   ```sh
   createuser --pwprompt ancore
   createdb --owner=ancore ancore
   ```

3. Obok [manage.py](../manage.py) utwórz plik `.env`. Wstaw hasło ustawione
   w poprzednim kroku i dopasuj parametry połączenia. Jeśli plik istnieje,
   zachowaj jego ustawienia i sprawdź, na którą bazę wskazuje.

   ```dotenv
   DEBUG=true
   DB_NAME=ancore
   DB_USER=ancore
   DB_PASSWORD="wpisz_tutaj_hasło_lokalnej_roli"
   DB_HOST=127.0.0.1
   DB_PORT=5432
   ```

4. Sprawdź połączenie z tym samym hostem, portem, użytkownikiem i bazą.

   ```sh
   psql -h 127.0.0.1 -p 5432 -U ancore -d ancore -c 'SELECT current_database(), current_user;'
   ```

[Ustawienia Django](../backend/ancore/settings.py) czytają `.env` z katalogu
głównego. Zmienne ustawione wcześniej w procesie mają pierwszeństwo.
Plik `.env.office` uzupełnia konfigurację edytora. Instalator produkcyjny
korzysta z oddzielnego `deploy/.env`. Wszystkie trzy pliki pozostają poza Git.

> [!WARNING]
> Bazy sprzed zmiany migracji początkowych z 18 października 2026 wymagają
> osobnego postępowania. Przed zmianami na istniejącej bazie sprawdź
> [pochodzenie schematu i zasady aktualizacji](DATABASE.md#aktualizacja-istniejącej-bazy).

## Pierwsze uruchomienie

```sh
python3.15 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m pip check
pnpm --dir frontend/app install --frozen-lockfile
.venv/bin/python manage.py check
.venv/bin/python manage.py migrate --plan
.venv/bin/python manage.py migrate
.venv/bin/python manage.py runserver 127.0.0.1:8000
```

Otwórz [rejestrację](http://127.0.0.1:8000/accounts/register/), utwórz konto
i nazwij Workspace. W istniejącej instalacji przejdź do
[logowania](http://127.0.0.1:8000/accounts/login/).
[Dodanie zadania z terminem](MODULES.md#pierwsze-zadanie) pozwala sprawdzić
zapis, powrót na listę i odczyt danych w kalendarzu.

- [Gotowość backendu](http://127.0.0.1:8000/health/ready/) sprawdza zapytanie
  do PostgreSQL. Oczekiwana odpowiedź to `{"status":"ok"}`. Działanie edytora
  i zapisu plików sprawdź osobno.
- Jeśli potrzebujesz lokalnego administratora Django, uruchom w drugim
  terminalu `.venv/bin/python manage.py createsuperuser`.
- **Ctrl+C** zatrzymuje lokalny serwer. Aby wznowić pracę z przygotowanym
  środowiskiem, wykonaj ponownie ostatnie polecenie z bloku.

## Codzienna praca

### Zmiany w interfejsie

Przy `DEBUG=true` [runserver](../backend/core/management/commands/runserver.py)
sprawdza frontend przy starcie i przed obsługą żądań. Po zmianie źródeł
odśwież kartę. Pierwsze żądanie może potrwać dłużej, bo Django uruchamia
kompilację TypeScriptu i buduje pakiet aplikacji.

Jeżeli chcesz śledzić zmiany przez pnpm, w jednym terminalu uruchom
`pnpm --dir frontend/app dev`, a w drugim
`.venv/bin/python manage.py runserver --no-frontend-build`.
Przed zakończeniem zmian wykonaj pełne `pnpm --dir frontend/app build`.

- [Kontrakt stron, JSON API i tłumaczenia](FRONTEND.md) opisuje przepływ danych i budowanie.
- [Standard UI](UI.md) wskazuje wspólne komponenty, style i ekrany referencyjne.
- [ONLYOFFICE i Excalidraw](OFFICE.md#uruchomienie-lokalne) mają odrębne wymagania.
- Po zmianie [arkusza ikon](../static/img/marathon/icons.svg) uruchom
  `.venv/bin/python scripts/assets/build_marathon_icons.py`, następnie
  powtórz polecenie z `--check`. Wersjonuj też wynikowy indeks i obrazy kontrolek.

### Zmiany w backendzie

[manage.py](../manage.py) dodaje `backend/` do ścieżki importów. Dla procesów
uruchamianych bezpośrednio ustaw `PYTHONPATH` na katalog `backend/`
i `DJANGO_SETTINGS_MODULE=ancore.settings`. Zachowaj importy `spaces`,
`accounts` i pozostałe nazwy aplikacji. Polecenia WSGI i ASGI korzystają
z wcześniej zbudowanych zasobów.

Po pobraniu zmian sprawdź zależności oraz `manage.py migrate --plan`.
Po zmianie modeli [wygeneruj migracje](DATABASE.md#zmiana-modelu) i sprawdź
ich obecność w Git. Przy zmianach dostępu porównaj zwykły adres modułu
z adresem poprzedzonym `/workplaces/<slug>/` oraz odpowiedzią API.

### Ustawienia dodatkowe

| Obszar | Zmienne i działanie |
| --- | --- |
| Host i sesja | `DEBUG` domyślnie jest wyłączony. Wtedy wymagane są `SECRET_KEY` i `ALLOWED_HOSTS`. W trybie lokalnym dozwolone są m.in. `127.0.0.1` i `localhost`. `DJANGO_ALLOW_LAN_HOSTS=true` przy DEBUG dopuszcza dowolny host. |
| HTTPS i proxy | `SECURE_SSL_REDIRECT`, `SECURE_HSTS_SECONDS`, `SESSION_COOKIE_SECURE`, `CSRF_COOKIE_SECURE`, `CSRF_TRUSTED_ORIGINS`. `TRUST_PROXY_HEADERS` włączaj wyłącznie za kontrolowanym proxy ustawiającym nagłówek protokołu. |
| Pliki | `MEDIA_ROOT`, `PRIVATE_DOCUMENT_ROOT`, `STATIC_ROOT` i `FILE_UPLOAD_TEMP_DIR` zmieniają ścieżki. Pusty `FILE_STORAGE_ADDRESS` wybiera zapis lokalny. |
| Limity | Domyślnie `MAX_PROFILE_PHOTO_SIZE` to 5 MiB, `MAX_ATTACHMENT_SIZE` to 10 MiB. `FILE_UPLOAD_MAX_MEMORY_SIZE` ustala próg zapisu tymczasowego, a `DATA_UPLOAD_MAX_MEMORY_SIZE` limit danych żądania Django. |
| Budowanie | `FRONTEND_BUILD_PATH` dodaje katalogi z Node.js i pnpm na początek `PATH` procesu budowania. |
| Czas i język | Django używa `Europe/Warsaw` i `USE_TZ=True`. Aplikacja domyślnie wyświetla polski. Wybór angielskiego zapisuje się na koncie po [migracji accounts.0009](DATABASE.md#konta-i-workspace). |

## Testy

Do testów korzystających z bazy użyj [scripts/run_tests.py](../scripts/run_tests.py).
Skrypt nadaje bazie unikalną nazwę i tworzy tymczasowe katalogi na pliki.
Rola testowa PostgreSQL potrzebuje uprawnienia `CREATEDB`. Używaj środowiska
lokalnego z pustym `FILE_STORAGE_ADDRESS`, aby zapisy trafiały do katalogów testowych.

```sh
.venv/bin/python manage.py check
.venv/bin/python manage.py test core.test_project_layout core.test_schema_baseline.CleanMigrationGraphTests
.venv/bin/python scripts/run_tests.py spaces.test_navigation planner.test_task_calendar
pnpm --dir frontend/app test
pnpm --dir frontend/app build
```

Bez etykiet `.venv/bin/python scripts/run_tests.py` uruchamia cały zestaw
Django. [BackendDiscoverRunner](../backend/ancore/testing.py) rozpoczyna
wyszukiwanie w `backend/`. Etykiety testów podawaj bez prefiksu `backend.`.

### Dobór zakresu sprawdzenia

Wybierz etykiety z tabeli i przekaż je po `scripts/run_tests.py`. Przy zmianie
wspólnego mechanizmu uwzględnij też moduły, które z niego korzystają.

| Zmiana | Przykładowe etykiety testów |
| --- | --- |
| Logowanie, rejestracja i wybór konta | `accounts.test_email_identity accounts.test_login_redirects accounts.test_registration_workspace` |
| Język interfejsu | `core.test_i18n core.test_dev_frontend spaces.test_i18n dashboard.test_i18n` |
| Workspace, zaproszenia i uprawnienia | `workplaces.test_team workplaces.test_resource_sharing spaces.test_space_sharing spaces.test_write_access` |
| Baner w Dla ciebie | `workplaces.test_banners dashboard.test_for_you core.test_navigation_frontend` |
| Zadania, numeracja i statusy | `spaces.test_independent_tasks core.test_task_integrity core.test_status_updates spaces.test_kanban_workflow` |
| Planowanie i terminy | `spaces.test_backlog_planning spaces.test_timeline planner.test_task_calendar planner.test_sidebar` |
| Raporty i eksport | `spaces.test_report_snapshots spaces.test_report_periods spaces.test_report_retention spaces.test_report_xlsx` |
| Filtry, wyszukiwanie i Pulpity | `dashboard.test_filters dashboard.test_search_regressions dashboard.test_pulpit_roles dashboard.test_pulpit_grid` |
| Powiadomienia i przypomnienia | `dashboard.test_notifications dashboard.test_reminders` |
| Dysk, edytory i pliki | `documents.test_drive_visibility documents.test_suite core.test_file_lifecycle core.test_file_storage` |
| Instalator, panel i konta | `core.test_production_installer core.test_installer_domains core.test_admin_debug core.test_installer_secrets core.test_production accounts.test_ensure_admin accounts.test_server_admin` |

Przy zmianach panelu sprawdź także [tryb tekstowy i polecenia](PRODUCTION.md#obsługa).
Scenariusze terminalowe wymagające kompilacji mogą zostać pominięte bez Go.
Przygotowane testy Go uruchom w katalogu `deploy/cli/tui/` przez `go test ./...`.

### Sprawdzenie w przeglądarce

1. Otwórz zmieniony ekran bezpośrednio, potem z menu. Wróć i wejdź ponownie.
2. Porównaj z podobnym ekranem na komputerze i telefonie. Sprawdź pustą listę,
   błędny formularz, zapis, anulowanie, klawiaturę, Escape i powrót fokusu.
3. Przy listach sprawdź granicę 50 i 51 pozycji, zmianę strony, zaznaczenia,
   ponowne filtrowanie i powrót. Na Tablicy sprawdź doładowanie 50 kart
   w jednej kolumnie i zachowanie zakresu pozostałych kolumn.
4. Porównaj dwa konta, dwa Workspace i próbę dostępu po odebraniu uprawnień.
   Sprawdź również bezpośredni adres, API i pobranie załącznika.
5. Przy równoczesnej edycji, np. banera Workspace, pozostaw drugą kartę
   ze starszym formularzem. Sprawdź odrzucenie nieaktualnego zapisu.

## Diagnostyka

| Objaw | Gdzie zacząć |
| --- | --- |
| Django wymaga `SECRET_KEY` przy lokalnym starcie | Sprawdź położenie `.env`, wartość `DEBUG` oraz zmienne powłoki. |
| `manage.py check` przechodzi, ale migracje nie mogą się połączyć | Wykonaj polecenie `psql` z [konfiguracji](#baza-i-plik-env). Sprawdź bazę, rolę, host i port. |
| Brakuje tabeli lub kolumny | Sprawdź `.venv/bin/python manage.py showmigrations` i plan migracji dla wybranej bazy. |
| Lokalny serwer zwraca 503 po zmianach w React | Przeczytaj pierwszy błąd w terminalu, sprawdź `node --version` i `pnpm --version`, odtwórz zależności z lockfile, uruchom build i odśwież stronę. |
| Zapisana zmiana języka nie jest widoczna | Sprawdź migrację konta, [katalogi tłumaczeń](FRONTEND.md#język-interfejsu) i wynik kompilacji. |
| Testy zgłaszają brak prawa do utworzenia bazy | Użyj roli testowej z `CREATEDB` na lokalnym serwerze PostgreSQL. |
| Działa lista dokumentów, ale edytor się nie otwiera | Sprawdź [konfigurację edytorów](OFFICE.md#diagnostyka). |

## Dokumentacja

Zmieniaj opis razem z funkcją. Instrukcje użytkownika umieszczaj w
[przewodniku po aplikacji](MODULES.md) lub przewodniku modułu. Reguły
działania opisz w [mechanizmach](MECHANISMS.md), strukturę w
[mapie repozytorium](REPOSITORY.md), obsługę serwera w [instalacji](PRODUCTION.md).

Jeżeli zmieniły się deklaracje lub lista plików, odśwież indeks poleceniem
`.venv/bin/python scripts/update_code_index.py`. [Generator](../scripts/update_code_index.py)
czyta lokalne źródła, również pliki spoza Git. Sprawdź, czy wszystkie nowe
źródła potrzebne w klonie trafią do repozytorium.

Przy zmianie samych opisów porównaj instrukcje z kodem, sprawdź odsyłacze,
kotwice nagłówków i obrazy w podglądzie Markdown. Zakończ kontrolą indeksu i zmian.

```sh
.venv/bin/python scripts/update_code_index.py --check
git diff --check -- README.md docs/
```
