# Architektura Ancore

## 1. Kształt aplikacji

Moduł [Filtry](FILTERS.md) należy do dashboard: model zapisanej definicji,
osobny routing pod /filters/ i /workplaces/<slug>/filters/, formularze
oraz kompilator warunków do ORM. Wyniki odczytują wyłącznie bieżące zadania
przez istniejący zakres widoczności Przestrzeni.

Ancore jest aplikacją Django podzieloną na moduły domenowe we wspólnym procesie.
Serwer pobiera dane przez ORM i waliduje je formularzami. Frontend aktywnej aplikacji korzysta
z Reacta i TypeScriptu. Kalendarz, Dla ciebie, centrum Ustawień, Przestrzenie z Tagami,
zadania Przestrzeni, Filtry, Pulpity, Dysk, Dokumenty, zarządzanie Workspace
oraz konta i profil korzystają z `frontend/app` i JSON API v1.
Górne menu, wybór Workspace, wyszukiwanie, centrum powiadomień, Sticker
i komunikaty mają trwały korzeń Reacta. Nawigacja pobiera dane JSON i montuje
kolejny ekran React bez pobierania HTML. Szablony zachowują pierwszy render
i zgodność, a wspólne helpery pozostają adapterami komponentów. Sesja, CSRF, Workspace
i uprawnienia pozostają po stronie Django. Budowanie, kontrakt API i granice
migracji opisuje [Frontend React](FRONTEND.md).

Osobny pakiet `frontend/board` buduje odizolowany edytor Excalidraw/React do iframe.
Pełne edytory biurowe
uruchamia osobny serwer ONLYOFFICE. Python używa Django, `psycopg2-binary`,
`python-dotenv` i PyJWT. Szczegóły: [Dokumenty](OFFICE.md).
Kod używa mechanizmów PostgreSQL, w tym indeksów GIN i rozszerzenia `pg_trgm`.

Źródła: [settings.py](../backend/ancore/settings.py), [requirements.txt](../requirements.txt),
[główny routing](../backend/ancore/urls.py).

## 2. Struktura katalogów

```text
backend/                katalog źródeł Pythona, dodawany do ścieżki importów
  ancore/               konfiguracja, główny routing, WSGI/ASGI i test runner
  accounts/             użytkownik, logowanie, profil, sesja i obecność
  workplaces/           Workspace, aktywny kontekst, nawigacja, ulubione
  spaces/               przestrzenie, zadania, historia, pliki i planowanie
  tasks/                słownik tagów Przestrzeni i wspólne komponenty
  planner/              wydarzenia i kalendarz
  resources/            historia migracji wycofanej ewidencji Zasobów
  documents/            Dysk, Dokumenty i bezpieczna integracja edytorów
  dashboard/            pulpity, ustawienia, wyszukiwanie i powiadomienia
  core/                 wspólna powłoka aplikacji, JSON API i walidacja uploadu
frontend/board/         izolowany bundle Excalidraw/React i lockfile
frontend/app/           frontend React/TypeScript aktywnych modułów
deploy/                 produkcyjny Docker Compose i obrazy usług
  cli/                  wspólne operacje instalacji i konfigurator
    bootstrap.sh        ekran przygotowania instalatora przed uruchomieniem Go
    debug.sh            obsługa lokalnego serwera diagnostycznego Django
    tui/                kreator terminalowy Bubble Tea w Go i wspólne logo
  backend/              entrypoint Django, Gunicorn i zależności produkcji
  storage/              wewnętrzna usługa odczytu, zapisu i usuwania plików
  web/                  stała konfiguracja HTTP Nginx
  postgres/             inicjalizacja roli aplikacji
static/css/             tokeny, reset, układ, komponenty, theme, reguły globalne
static/js/              wspólne i modułowe skrypty przeglądarki
static/frontend/        generowany bundle React z manifestem, poza Git
static/img/             logo, ilustracje i favicon
static/vendor/          lokalne biblioteki, ikony i generowany bundle tablicy
media/                  pliki obsługiwane przez standardowy MEDIA_ROOT
private_documents/      prywatne pliki Dysku, Dokumentów i komentarzy
docs/                   opisy projektu i generowany indeks kodu
scripts/                narzędzia dokumentacji, utrzymania i lokalnego ONLYOFFICE
  assets/               generatory indeksu ikon i obrazów kontrolek CSS
  office/               konfiguracja i start lokalnego ONLYOFFICE
.local/                 opcjonalne pliki lokalne, poza Git i buildem
.cache/                 odtwarzalny cache narzędzi, poza Git i buildem
ancore-install.sh       instalacja (install) i administracja serwerem (control)
manage.py               wejście do poleceń Django
requirements.txt        zależności Pythona
AGENTS.md               instrukcje pracy agenta
.editorconfig           wspólne reguły zapisu i wcięć plików
```

`.env` zawiera lokalną konfigurację; `.venv` lokalne środowisko Python.
Instalator produkcji zapisuje w osobnym `deploy/.env` sekrety podane przez
operatora lub wygenerowane automatycznie.
Treść uploadów i sekrety nie należą do dokumentacji.
Pełny indeks źródeł znajduje się w [CODE_INDEX.md](CODE_INDEX.md), a zasady
dodawania plików w [Organizacji repozytorium](REPOSITORY.md).

`backend/` jest katalogiem źródeł, nie nową przestrzenią nazw Pythona.
Importy nadal używają `spaces`, `accounts`, `ancore.settings` itd.
Nowe migracje początkowe tworzą aktualny schemat na pustej bazie.
Historyczne modele pracy oraz pakiety `legacy` i `kanban` usunięto.
[Zasady uruchomienia](DATABASE.md).

Główny `manage.py` ustawia ścieżkę importów niezależnie od katalogu roboczego.
Developerskie `runserver` z `core.management.commands.runserver` zachowuje
serwowanie plików przez Django staticfiles i przy `DEBUG=true` buduje frontend
przy starcie oraz przed pierwszym żądaniem po zmianie źródeł. Wspólny lokalny
kontroler `core.dev_frontend` sprawdza zgodność bundla i blokuje strony/API
przy błędzie kompilacji. Produkcyjne WSGI/ASGI nie uruchamia kompilatora;
[cykl budowania](FRONTEND.md#budowanie-i-uruchamianie).
`BackendDiscoverRunner` zachowuje pełne wykrywanie testów bez podawania etykiet.
WSGI/ASGI i inne bezpośrednie procesy wymagają dodania `backend/` do `PYTHONPATH`;
szczegóły są w [instrukcji developerskiej](DEVELOPMENT.md#8-wdrożenie).
`BASE_DIR` nadal oznacza katalog główny repozytorium, a `BACKEND_DIR` katalog
źródeł Django. Domyślne lokalizacje `.env`, uploadów i zasobów pozostają takie same.
W środowisku lokalnym Django zapisuje pliki w `MEDIA_ROOT` i `PRIVATE_DOCUMENT_ROOT`.
[Instalacja produkcyjna](PRODUCTION.md) uruchamia `web`, `backend`, `postgres`,
`storage` i `onlyoffice`. Django korzysta z usługi `storage` w osobnej sieci
Docker. Magazyn zapisuje pliki w trwałych wolumenach i sprawdza ich dostępność
przed startem backendu. Walidacja uploadu i kontrola dostępu do plików pozostają
w Django. Osobny endpoint `/health/ready/` backendu sprawdza gotowość bazy.
Instalacja nie uruchamia backupu ani mechanizmu blokowania żądań na czas kopii.

`ancore-install.sh` udostępnia dwa polecenia. `install` uruchamia instalację,
a `control` zbiera konfigurację serwera, konta, usługi i aktualizacje w jednym
[panelu](PRODUCTION.md#panel-administracyjny). Bez argumentów skrypt wyświetla
pomoc. [Menu tekstowe](../deploy/cli/runtime.sh) i [panel Go](../deploy/cli/tui/admin.go)
korzystają z tych samych operacji powłoki co [wywołania w skryptach](PRODUCTION.md#wywołania-w-skryptach).

Przy instalacji w terminalu
[ekran startowy w sh](../deploy/cli/bootstrap.sh) pokazuje postęp od sprawdzenia
Dockera przez ewentualne pobranie obrazu Go i kompilację po sprawdzenie konta.
Następnie [kreator Bubble Tea](../deploy/cli/tui/main.go) wyświetla formularz
serwera z IP i portem HTTP (domyślnie 8080). Kreator działa na hoście
i [wykrywa jego IPv4](../deploy/cli/tui/network.go). Zapisany `ANCORE_HOST`
ma pierwszeństwo przed wykrytą wartością. Drugi formularz zbiera e-mail,
nazwę użytkownika, imię, nazwisko i hasło z potwierdzeniem. Przy pierwszej
instalacji kreator wyświetla kolejno [ustawienia usług](PRODUCTION.md#ustawienia-usług)
Django, PostgreSQL i ONLYOFFICE. Przy ponownej instalacji powłoka przekazuje
do formularzy wyłącznie jawne ustawienia. Sekrety i nazwy bazy oraz ról
pozostają zablokowane, pozostałe pola można edytować z podsumowania.

[Model kreatora](../deploy/cli/tui/model.go) po zatwierdzeniu podsumowania
przekazuje odpowiedzi przez potok do `install --from-ui`. [Powłoka](../deploy/cli/setup.sh)
czyta kolejno IP, port HTTP, znacznik nowej konfiguracji, pola usług i opcjonalne
dane administratora Ancore. Pola usług trafiają przez `docker run -i` na
standardowe wejście [konfiguratora](../deploy/cli/configure.py).

| Tryb konfiguratora | Dane w potoku |
| --- | --- |
| `--services-stdin` | 14 pól nowej instalacji w kolejności formularzy Django, PostgreSQL i ONLYOFFICE |
| `--runtime-stdin` | 7 pól istniejącej instalacji. Kolejno port Django, procesy, wątki, port PostgreSQL, port zwrotny, pamięć i tag obrazu. Pusta linia zachowuje dotychczasową wartość |
| `--secrets-stdin` | 4 pola sekretów. Powłoka przesyła cztery puste linie przy domyślnej nowej instalacji w trybie tekstowym |

Konfigurator weryfikuje dane, generuje brakujące klucze i hasła nowej
instalacji i zapisuje `deploy/.env` z uprawnieniami `0600`. Tryb tekstowy
przy ponownej instalacji zachowuje konfigurację usług bez przesyłania formularzy.

Kreator aktualizuje pasek po kolejnych znacznikach `ANCORE_STEP` i pokazuje
wynik po zakończeniu procesu. Surowe logi nie trafiają na ekran. Przy przekierowaniu
wejścia lub wyjścia, `TERM=dumb`, braku `TERM` lub opcji `--plain` pytania
obsługuje bezpośrednio powłoka `sh`. Oba tryby korzystają z tej samej
konfiguracji, budowania obrazów aplikacji, startu usług i obsługi konta.
Po migracjach i sprawdzeniu gotowości `ensure_admin --from-stdin` tworzy konto
z wcześniej podanych danych, zachowując walidację Django. Hasło jest ukryte
podczas wpisywania w terminalu i przekazywane przez standardowe wejście;
nie trafia do konfiguracji, argumentów polecenia ani zmiennych środowiska.
Przy zapisanej konfiguracji działający backend pozwala pominąć pytania o konto
po udanym `ensure_admin --check-only`. Jeśli sprawdzenie nie jest dostępne,
dane zbierane są na początku, ale istniejący aktywny administrator z hasłem
zawsze pozostaje bez zmian.
Ponowne uruchomienie zachowuje sekrety, konta i wolumeny. Budowanie obrazów i obu
frontendów odbywa się na tym samym serwerze; obrazy bazowe i zależności są
pobierane z internetu przy instalacji.

Wybór „Aktualizacja z GitHub” w zakładce „Usługi” przekazuje terminal do
`control update`. [Ekran aktualizacji](../deploy/cli/tui/update.go) korzysta
z tego samego mechanizmu kompilacji co instalacja. Kreator przekazuje wpisany
link przez standardowe wejście do `control update --from-ui`. Powłoka sprawdza adres
przed pobraniem kodu. W trybie tekstowym pytanie poprzedza wywołanie Dockera.
Enter wybiera oficjalne repozytorium Ancore (`https://github.com/KreanOff/ancore.git`).
Wariant `control update URL [GAŁĄŹ]` przyjmuje adres bez pytania. Skrypt korzysta
z `deploy/cli/update.sh` i Git na hoście, aby pobrać kod do istniejącego klonu.
Bez jawnej gałęzi wybiera nazwę bieżącej lokalnej gałęzi.
Wymaga czystego repozytorium i aktualizacji
fast-forward; chroni konfigurację, dane oraz ignorowane pliki przed
nadpisaniem. Następnie uruchamia nową wersję instalatora, która buduje
i uruchamia usługi z zapisanej konfiguracji przez `control update --local`, bez kolejnego
pytania. Ta sama operacja obsługuje „Przebuduj lokalnie” bez pobierania kodu.
[Kontrakt aktualizacji](PRODUCTION.md#aktualizacja-z-github).

Podczas aktualizacji kreator pozostaje uruchomiony. Powłoka zachowuje tryb
pracy i deskryptor 3 przy zmianie wersji skryptu przez `exec`. Przesyła nim
etap, nazwę repozytorium, gałąź, rewizję, adres aplikacji i komunikaty błędów.
Kreator nie wyświetla strumieni Git i Dockera. Opcja `control update --plain` pomija
kompilację i zachowuje tekstowy przebieg również po zmianie wersji skryptu.

[Klient panelu](../deploy/cli/tui/admin_client.go) pobiera wybrane
jawne parametry i stan usług przez `control --from-ui info`. Podczas awarii
backendu nadal można uruchomić usługi. Pełny stan kontenerów i logi trafiają
do terminala po zamknięciu panelu przez `control status` lub `control logs [USŁUGA]`.
Polecenia dotyczące kont i dostępności
stron trafiają przez standardowe wejście do `docker compose exec -T backend
python manage.py server_admin`. [Polecenie Django](../backend/accounts/management/commands/server_admin.py)
obsługuje jedno żądanie JSON w transakcji, zwraca aktualne flagi i listę
administratorów bez haseł. Przy zmianie aktywności blokuje rekordy administratorów
w kolejności ich kluczy. [Middleware](../backend/accounts/middleware.py)
sprawdza `admin_enabled` wyłącznie przy wejściu na `/admin` i jego podstrony.

[Domeny serwera](PRODUCTION.md#domeny-serwera) w panelu `control` korzystają
z operacji instalatora dostępnej również przy zatrzymanym Django.
`control --from-ui info` zwraca listę nazw, a `control --from-ui domains` przekazuje
jedną linię przez standardowe wejście do `configure.py --domains-stdin`.
Konfigurator weryfikuje pełne nazwy DNS, usuwa powtórzenia i zapisuje w `deploy/.env`
`ANCORE_DOMAINS` oraz wyliczone `ANCORE_DOMAIN_ORIGINS`. Compose rozszerza nimi
odpowiednio `ALLOWED_HOSTS` i `CSRF_TRUSTED_ORIGINS` z zachowaniem adresu lokalnego.
Powłoka stosuje zmianę przez `up --no-deps` tylko dla działającego backendu.
Panel ponownie odczytuje stan po zapisie. Podczas ponownej instalacji konfigurator
zachowuje listę domen niezależnie od zmiany adresu IP i portu.

[Tryb DEBUG](../deploy/cli/debug.sh) uruchamia dodatkowy kontener z obrazu
backendu przez `compose run`, bez aliasu usługi i bez migracji. Publikuje
oddzielny port na `127.0.0.1` po stronie hosta. Panel pokazuje adres dopiero
po sprawdzeniu mapowania portu i odpowiedzi `/health/ready/`. Przy wyłączeniu
skrypt identyfikuje kontener po nazwie i etykietach projektu i usuwa go po ID.

Nginx publikuje wybrany port HTTP na `0.0.0.0`. Pozostałe połączenia odbywają
się w sieciach Docker. [Szablon Nginx](../deploy/web/nginx.conf) podstawia tylko
`DJANGO_PORT` dla Gunicorna i `ONLYOFFICE_CALLBACK_PORT` dla wywołań zwrotnych.
Magazyn plików zachowuje adres `storage:8000`. [Compose](../deploy/compose.yaml)
ustawia `POSTGRES_PORT` dla inicjalizacji bazy, serwera, klienta Django
i kontroli gotowości. Publiczny prefiks `/onlyoffice` używa adresu HTTP
aplikacji. Django łączy się z `onlyoffice:80`. Podpisane pobrania i wywołania
zwrotne edytora trafiają do `web` (domyślnie `http://web:8081`).
Wyniki callbacków są pobierane ze stałego wewnętrznego serwera po walidacji
ścieżki cache. Szczegóły: [Instalacja](PRODUCTION.md).

## 3. Warstwy i odpowiedzialności

| Warstwa | Odpowiedzialność | Główne źródła |
| --- | --- | --- |
| Routing | Wybór modułu, endpointu i nazwy URL | `backend/ancore/urls.py`, modułowe `urls.py` |
| Middleware | Sesja, uwierzytelnienie, obecność, Workspace, CSRF | `backend/ancore/settings.py`, middleware Accounts/Workplaces |
| Widoki | Zakres dostępu, akcja, wybór formularza, odpowiedź | modułowe `views.py`, `backend/spaces/task_views.py` |
| JSON API | Kontrakt Reacta, sesja, błędy i zakres danych | `backend/core/api.py`, `backend/core/frontend.py`, `backend/core/shell.py` i domenowe `frontend.py` |
| Formularze | Walidacja i wybór dostępnych powiązań | modułowe `forms.py` |
| Modele | Dane, relacje, unikalność, zapis i sygnały | modułowe `models.py`, `migrations/` |
| Szablony | Układ strony, pola, listy i kontrakt `data-*` | modułowe `templates/` |
| CSS | Wygląd i responsywność | `static/css/` |
| JavaScript | Interakcje i komunikacja HTTP | `static/js/` |
| React/TypeScript | Stan i renderowanie przeniesionych modułów | `frontend/app/src/` |

Historyczne widoki, formularze i ekrany Tasks/Kanbana/Kontaktów usunięto.
`tasks.forms` zawiera wyłącznie formularz tagu, a `tasks.tag_directory`
filtrowanie, sortowanie i podział tagów Przestrzeni na strony po 50 pozycji. `static/js/tasks.js` nadal obsługuje
wspólne komponenty bieżących modułów. Nie zakładaj istnienia osobnej warstwy usług dla każdej
operacji. Moduł `workplaces.services` jest rzeczywistą wspólną warstwą kontekstu.

## 4. Przepływ żądania

```mermaid
flowchart TD
    B[Przeglądarka] --> M[Middleware Django: sesja i użytkownik]
    M --> L[Wybór języka konta lub przeglądarki]
    L --> P[UserPresenceMiddleware]
    P --> W[ActiveWorkplaceMiddleware]
    W --> V[Widok wybrany przez routing]
    V --> F[Formularz i kontrola zakresu danych]
    F --> O[Modele i PostgreSQL]
    O --> V
    V --> T[Szablon lub JSON]
    T --> B
```

[Middleware języka](../backend/core/i18n.py) działa po `AuthenticationMiddleware`
i korzysta z `request.user.preferred_language`. Ustawia `request.LANGUAGE_CODE`
i aktywny język Django na czas obsługi żądania, w tym dla walidacji formularzy,
szablonów i API. Odpowiedź zawiera `Content-Language` i `Vary: Cookie`.
[Wybór języka](MECHANISMS.md#1-tożsamość-sesja-i-obecność) jest wspólny dla sesji tego samego konta.

`AuthenticationMiddleware` działa przed middleware obecności i Workspace.
Widok otrzymuje `request.user` oraz `request.workplace`. Context processory
uzupełniają szablony o avatar, listę Workspace, adresy modułów i ulubione.
Sesja przeglądarki obsługuje jedno zalogowane konto. Umieszczony po
`AuthenticationMiddleware` adapter `SingleAccountSessionMiddleware` usuwa
stare klucze przełącznika kont bez zmiany bieżącego uwierzytelnienia.
Zmiana konta wymaga wylogowania przez POST i ponownego logowania;
nie ogranicza to osobnych sesji na innych urządzeniach.

GET może mieć uboczne efekty techniczne: obecność, sesja aktywnego Workspace,
uzupełnienie starych rekordów bez Workspace oraz inicjalizacja domyślnych
słowników. Nie utożsamiaj samej metody GET z całkowitym brakiem zapisu w tym kodzie.

### Błędy HTTP

Globalne handlery Django pokazują strony 400, 403, 404 i 500. Odrzucenie
formularza przez CSRF ma własny komunikat 403. Odpowiedzi dla zwykłych
i scoped adresów `/api/v1/` zachowują format JSON z polem `message`.
Strony i odpowiedzi błędów tych handlerów mają `Cache-Control: no-store`.
Przy `DEBUG=true` Django nadal pokazuje widoki techniczne tam, gdzie przewiduje
je jego obsługa wyjątków. Lokalny `runserver` pokazuje stronę 503 z opisem
błędu budowania frontendu. W produkcji [proxy Nginx](PRODUCTION.md)
obsługuje własne 502, 503 i 504, również gdy backend jest niedostępny.

## 5. Główne zależności

- `accounts.User` jest wspólnym modelem konta, `workplaces.Workplace` granicą danych.
  `User.default_workplace` przechowuje osobisty domyślny kontekst Workspace;
  relacja nie nadaje dostępu i jest sprawdzana przez `workplaces.services`.
- `spaces.Space` organizuje `SpaceTask`, planowanie `WorkItem` i sprinty.
  Dostęp wyznacza `spaces.access` oraz role przestrzeni i zadań.
- `tasks.TaskTag` i `TaskTagNote` obsługują katalogi tagów Przestrzeni.
- `planner` łączy wydarzenia z terminami bieżących zadań, bez kopiowania rekordów.
- `dashboard` integruje pulpity, filtry, wyszukiwanie, komentarze Przestrzeni,
  osobiste przypomnienia `SpaceTaskReminder`.
  `NotificationState` zapisuje osobisty stan komentarzy i przypomnień.
- `documents` przechowuje osobne modele Dysku i Dokumentów w kontekście Workspace.
- `core` dostarcza powłokę, JSON API, walidację i obsługę plików.

## 6. Hierarchie danych

```text
Użytkownik → Workspace
  ├─ Space → SpaceReport (definicja autora) → SpaceReportSnapshot (wynik okresu)
  ├─ Space → SpaceTask → podzadanie
  │           ├─ WorkItem → planowanie, sprint i trwały klucz
  │           ├─ SpaceTaskActivity → SpaceTaskFile
  │           ├─ SpaceTaskMembership
  │           ├─ SpaceTaskReminder
  │           └─ SpaceTaskWorkLog
  ├─ CalendarEvent + terminy SpaceTask
  ├─ DocumentLibrary → Folder / Document
  └─ WorkspaceDocument

TaskTag ↔ SpaceTask
```

Schemat Dokumentów zachowuje `WorkspaceDocumentFolder`, dawne powiązania tagów
oraz `DocumentVersion`. Ich ekrany pozostają wyłączone; [opis modułu](MODULES.md).

## 7. Adresy i punkt wejścia

- `/` oraz `/dashboards/default/` (także scoped) pokazują osobisty pulpit
  domyślny aktywnego Workspace przez wspólny przegląd i edytor Pulpitów.
  Tworzenie Workspace zapisuje pulpit właściciela. Pierwsze wejście pozostałych
  użytkowników tworzy ich własny rekord `Dashboard.is_default` i gadżet „Postęp
  pracy”. Unikalność `(created_by, workplace)` chroni inicjalizację.
  Kolejne wejścia zachowują konfigurację, również pusty pulpit. Po usunięciu
  domyślnego pulpitu te adresy prowadzą do „Dla ciebie” w tym samym Workspace.
- `/dashboards/` i `/workplaces/<slug>/dashboards/` udostępniają system
  „Pulpity”. `Dashboard` przechowuje konfigurację i udostępnienie,
  `DashboardGadget` układ oraz filtry; `pulpit_views.py`, `pulpit_forms.py`
  i `pulpits.py` obsługują katalog, zapis i odczyt danych. Właściciel danych
  Workspace (`owner`) jest oddzielony od twórcy (`created_by`).
  `pulpit_navigation.py` buduje menu gwiazdek i ostatnich z aktualnie
  dostępnych pulpitów. „Pulpit domyślny” ma osobną pozycję w menu i jest pomijany
  w osobistych gwiazdkach oraz ostatnich. Twórca może go usunąć jak pozostałe pulpity.
  Osobny ekran „Zarządzaj pulpitami” został usunięty. Dawne
  `/dashboards/manage/` i scoped odpowiednik przekierowują do katalogu „Pulpity”,
  zachowując wyszukiwanie, widoczność i numer strony. Kategoria „Pulpity”
  centrum Ustawień pokazuje pulpity zarządzane przez użytkownika. Adres
  `settings/?section=pulpits&pulpit=<slug>` otwiera formularz w powłoce
  `pulpit-settings` z pozycjami „Wróć”, „Ustawienia” i „Udostępnienia”.
  Zapis pozostaje na stronie, a „Wróć” prowadzi do katalogu ustawień pulpitów.
  `Dashboard.slug` jest nazwą w formie URL, przydzielaną w obrębie Workspace
  przy tworzeniu. Pole i jego unikalność są częścią migracji początkowych
  `dashboard.0001_initial` i `dashboard.0002_initial`.
  Duplikaty dostają końcówkę `-2`, `-3`; późniejsza zmiana nazwy nie zmienia adresu.
  `/<slug>/access/` zmienia widoczność/osoby, `/<slug>/edit/` nazwę, opis,
  kolor ikony, zakres danych i interwał odświeżania.
  Oba mają warianty `/manage/<slug>/` i scoped. Zapis i anulowanie zachowują
  kontekst wejścia oraz filtry katalogu. Tworzenie pozostaje modalem.
  Mechanizm grup pulpitów jest usunięty; dawne adresy `groups/` i przypisania
  `<pk>/groups/` zwracają 404 w zwykłym i scoped routingu.
  Kopiowanie pulpitów jest usunięte; dawne `<pk>/copy/` i
  `manage/<pk>/copy/` zwracają 404 również w scoped routingu.
  Przegląd `/<slug>/` wyświetla gadżety bez kontrolek ich zmiany, także twórcy.
  Dawne `/<pk>/` przekierowuje po kontroli dostępu, zachowując parametry URL.
  Numeryczne endpointy edycji i POST nadal działają dla zgodności.
  Osobny edytor `/<slug>/gadgets/` i `/manage/<slug>/gadgets/` używa menu wybranego pulpitu;
  właściciel, administrator i członek dodają, konfigurują, usuwają i układają gadżety.
  `DashboardMembership` przechowuje role w dotychczasowej tabeli udostępnień;
  ustawienia i dostępy wymagają właściciela lub administratora, a obserwator ma odczyt. Bezpośrednie formularze
  gadżetów otwierają modal nad edytorem, a zapis wraca do edytora.
  Edytor umieszcza katalog w prawym panelu powłoki. Wybór rodzaju gadżetu
  dodaje go do lokalnego szkicu. Wspólny `DashboardCanvas` obsługuje siatkę
  12 kolumn jak w Podsumowaniu Przestrzeni.
  `arrange` przyjmuje `{revision, widgets: [{id,x,y,w,h,kind?}]}` i zapisuje
  geometrię, nowe oraz usunięte gadżety w jednej transakcji. `Anuluj` odrzuca
  szkic bez zapisu. Migracja `dashboard.0008_dashboard_gadget_grid` zachowuje
  istniejące gadżety i przenosi ich kolumny na pola `x/y/w/h`.
  Blokada rekordu pulpitu chroni limit i rewizję przed równoczesnymi zmianami.
  Starsze `gadgets/quick-add/` oraz kolumnowy format `arrange` pozostają zgodne;
  warianty zarządzania zachowują filtry, wszystkie adresy mają scoped odpowiedniki.
- `/for-you/` oraz `/workplaces/<slug>/for-you/` pokazują osobisty widok
  „Dla ciebie”, składany przez `backend/dashboard/for_you.py` z dostępnych danych.
  Właściciel i administrator edytują wspólny baner nagłówka przez
  `/workplaces/<id>/banner/edit/` w aktywnym Workspace. GET zwraca dane
  edytora, a POST zapisuje wyłącznie baner i kadr.
  `backend/dashboard/recent.py` zapisuje identyfikatory oglądanych elementów w sesji;
  nie tworzy dodatkowych modeli ani kopii danych biznesowych.
- `/accounts/...` obsługuje konto, w tym `/accounts/register/workspace/` jako
  jawne utworzenie nazwanego Workspace po rejestracji oraz `/accounts/workspaces/`
  jako osobny wybór dostępnego Workspace w powłoce kont; `/workplaces/...` Workspace.
  Katalog `/workplaces/` jest stroną kategorii „Workspace” w menu Ustawień.
  Segment `<slug>` w adresach Workspace ma wartość stałego losowego kodu
  `w_` + 26 małych liter/cyfr, niezależnego od dowolnej, powtarzalnej nazwy.
  Stare segmenty zachowuje `Workplace.legacy_slug`; middleware obsługuje je
  z dotychczasowymi kontrolami członkostwa i kieruje GET/HEAD na aktualny adres.
  Osobne ekrany zarządzania Przestrzeniami, Pulpitami i Filtrami są wycofane.
  Ich dawne adresy prowadzą do zwykłych katalogów. Zarządzanie Workspace
  otwiera katalog `/workplaces/` bezpośrednio w kategorii „Workspace” wspólnego
  menu Ustawień; edycja ustawień i członkostw nie zmienia aktywnego Workspace.
  Wybrany Workspace ma pełną stronę z sekcjami ustawień, członków i linków
  do dołączenia oraz osobnym trybem menu `workspace-settings`, zgodnie
  z ustawieniami Przestrzeni. Dotychczasowe parametry wyboru i endpointy
  zapisu pozostają aktywne.
  Utworzenie otwiera nowe „Dla ciebie”.
- Moduły mają adresy bazowe `/calendar/`,
  `/documents/` (Dysk) i `/office/` (Dokumenty) oraz warianty
  `/workplaces/<slug>/<moduł>/...`.
- Dawne moduły pod `/resources/` i `/teams/`, wraz z odpowiednikami scoped,
  zostały wycofane. [Migracje](DATABASE.md#wycofanie-zasobów-i-zespołów).
- Kalendarz ma etykietę aplikacji `planner`, lecz segment URL `calendar`.
- `/spaces/` jest katalogiem Przestrzeni. Osobny ekran zarządzania usunięto;
  `/spaces/manage/` i scoped odpowiednik przekierowują do katalogu, zachowując
  wyszukiwanie, rodzaj, zakładkę i numer strony. Stare adresy tworzenia nadal
  kontrolują uprawnienia i otwierają kreator nad tym katalogiem. Edycja korzysta
  ze strony ustawień konkretnej przestrzeni; [szczegóły](SPACES.md).
  Poszczególne przestrzenie używają `/space/<slug>/` i scoped odpowiednika.
  Segment z nazwy przydzielany jest raz w obrębie Workspace; późniejsza edycja
  nazwy zachowuje adres. Stare `/spaces/<pk>/` przekierowuje po kontroli dostępu.
- System „Wartości pól projektu” jest usunięty. Dawny `/settings/project-fields/`
  zwraca 404; projekty zachowują swoje pola i dotychczasowe wartości.
- `/workplaces/<slug>/settings/` jest centrum ustawień konta i Workspace oraz
  zarządzania sesją. Dawny `/settings/` przekierowuje do aktywnego Workspace
  z zachowaniem parametrów adresu.
  Górny pasek pokazuje „Wróć” i kategorie ustawień także przy częściowej
  nawigacji. Kategoria „Workspace” prowadzi do katalogu
  `/workplaces/`, a kategoria „Przestrzenie” do ustawień bieżącego Workspace
  z `?section=spaces`. Katalog widocznych przestrzeni korzysta z tabeli
  i wyszukiwarki wzorowanych na katalogu Workspace. Wyszukiwanie poprzedza
  podział na strony po 50 wyników na serwerze. Wiersze otwierają istniejące ustawienia przestrzeni.
  Widok „Ogólne” zawiera skrót do tego katalogu.
  `settings/?section=spaces&space=<slug>` otwiera ustawienia przestrzeni
  w powłoce `space-settings`. „Wróć” prowadzi do katalogu ustawień przestrzeni.
  Po nim menu pokazuje „Ustawienia”, „Udostępnienia”, „Typy zgłoszeń”, „Kategorie”,
  „Grupy” i „Proces pracy” według uprawnień. Dotychczasowe adresy
  `?view=settings`, `edit/`, `avatar/`, `members/`
  i `configuration/` otwierają tę samą powłokę. Proces pracy (`statuses`) konfiguruje
  kolumny, przejścia, etapy przepływu, limity WIP i zasady. „Pola dodatkowe”
  pozostają ukryte; ich stare adresy otwierają typy zgłoszeń.
  Zapis typów zachowuje pełną konfigurację statusów, przejść i pól oraz wspólną
  rewizję. Dane i mechanizmy zadań pozostają dostępne.
  Strona korzysta z dotychczasowych endpointów zapisu,
  zachowuje szkice przy zmianie sekcji i pozostaje otwarta
  po zapisaniu; [standard UI](UI.md), [strona ustawień](SPACES.md#strona-ustawień-przestrzeni).
- Dawne `/tasks/`, `/kanban/` i `/contacts/` nie mają routingu, również scoped.
  W `tasks/templates/tasks/includes/` pozostają wspólne komponenty aktywnych modułów.

Przy rozbudowie modułu trzeba uwzględnić także nawigację Workspace,
context processor, wyszukiwarkę i ograniczenia częściowej nawigacji.

`DocumentVersion` zachowuje dawne archiwa powiązane z dokładnie jednym rekordem
Dysku albo Dokumentów. Historia wersji nie ma aktywnych ekranów ani endpointów;
nowe zapisy nie tworzą archiwów. `WorkspaceDocument.is_template` oznacza wzorzec w
katalogu właściciela; kopia nie dziedziczy tego oznaczenia.

Dokumenty mają osobne modele w aplikacji `documents`, widoki w
`backend/documents/editor_views.py` i routing `backend/documents/workspace_urls.py` z przestrzeniami
nazw `office` oraz `workplace_office`. Nie są filtrem Dysku i nie przenoszą
jego dotychczasowych danych. Współdzielą prywatny storage, walidację uploadu,
podglądy i powłokę formularzy/modalów. Dysk i Dokumenty korzystają też ze wspólnych
widoków `suite_views.py`, serwisu ONLYOFFICE i powłoki pełnego edytora dla plików
DOCX/XLSX/PPTX/PDF. Zapis pozostaje w modelu źródłowego modułu; osobne podpisy, URL
serwisowe i potwierdzenia zapisu rozdzielają dostęp do obu katalogów.

Katalogi Kontaktów i Firm oraz ich schemat usunięto całkowicie.
[Baza i nowe migracje](DATABASE.md).

## 8. Granice tego opisu

Obecność `ASGI_APPLICATION`/pliku ASGI nie oznacza działającej komunikacji
WebSocket. W sprawdzonych źródłach nie ma workera do automatyzacji tagów,
wysyłania push/e-mail ani synchronizacji kalendarza z zewnętrznym serwisem.
Przypomnienia Przestrzeni materializuje `backend/dashboard/reminders.py` podczas
odpytywania centrum powiadomień. [Okresowe pomiary raportów](SPACES.md#historia-własnych-raportów)
uruchamia w tle działający serwer Django lub Gunicorn. Aktualne ograniczenia i pozostałości historyczne są zebrane w
[MODULES.md](MODULES.md) i [DEVELOPMENT.md](DEVELOPMENT.md).

## Przestrzenie i ich zadania

`Space` → `SpaceTask` → podzadanie ma własne członkostwa, historię, pliki
i dziennik pracy. `WorkItem` przechowuje planowanie i trwały klucz,
np. `KK-10` dla zadania i `KK-10-16` dla jego podzadania.
Lista, tablica, backlog i szczegóły używają tego samego zadania.
Szczegóły zadań głównych są pod `/space/<slug>/tasks/<klucz>/`, także scoped.
Adres podzadania po kontroli dostępu prowadzi do zakładki „Podzadania”
głównego przodka. Klucz i tytuł na tej liście otwierają okno podglądu.
[API stron](FRONTEND.md#api-ekranów-v1) obsługuje podgląd i edycję osobno.
Planowanie korzysta z `backend/spaces/backlog.py`; szczegóły: [Przestrzenie](SPACES.md).

## Wycofanie starszych systemów pracy (10.10.2026)

Po resecie z 18.10.2026 starsze systemy pracy usunięto również ze schematu.
Nie ma modeli ani migracji Tasks/Kanbana/Kontaktów, dawnych tras i mapowań importu.
Pozostał katalog tagów i współdzielone komponenty. [Aktualny schemat](DATABASE.md).
