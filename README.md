<p align="center">
  <img src="static/img/logo.png" alt="Logo Ancore" width="112" height="112">
</p>

<h1 align="center">Ancore</h1>

<p align="center">
  <strong>Zadania, dokumenty i codzienna praca zespołu.</strong><br>
  Aplikacja z polskim interfejsem, uruchamiana na własnym serwerze.
</p>

<p align="center">
  Django · React · TypeScript · PostgreSQL · ONLYOFFICE
</p>

<p align="center">
  <a href="#instalacja-na-serwerze">Instalacja</a> ·
  <a href="#codzienna-obsługa">Polecenia</a> ·
  <a href="#rozwój-lokalny">Dla developerów</a> ·
  <a href="docs/README.md">Dokumentacja</a>
</p>

---

## Praca zespołu w jednym miejscu

Ancore łączy organizację pracy w Workspace z Przestrzeniami, zadaniami,
kalendarzem i dokumentami. Dostęp do wspólnych danych wynika z członkostwa
oraz uprawnień użytkownika.

| Obszar | Możliwości |
| --- | --- |
| **Workspace** | Wspólna przestrzeń pracy, członkowie i role dostępu. |
| **Przestrzenie i zadania** | Zadania, podzadania, sprinty, backlog, tablica i rejestrowanie czasu pracy. |
| **Pulpity i filtry** | Konfigurowalne pulpity, gadżety i zapisane filtry zadań. |
| **Kalendarz** | Wydarzenia i terminy zadań. |
| **Dysk i Dokumenty** | Pliki, foldery, dokumenty biurowe w ONLYOFFICE i tablice Excalidraw. |

[Poznaj moduły aplikacji →](docs/MODULES.md)

## Instalacja na serwerze

**Serwer → Administrator → Django → PostgreSQL → ONLYOFFICE → Podsumowanie → Instalacja**

Potrzebujesz serwera Linux z **Docker Engine i Docker Compose**, źródeł projektu
oraz internetu do pobrania obrazów i zależności. Użytkownik uruchamiający skrypt
musi mieć dostęp do Dockera i możliwość zapisu w katalogu projektu.
Instalator korzysta z lokalnego Dockera i wymaga obsługi `up --wait --wait-timeout`.
Python, Node i baza danych działają w kontenerach.

W terminalu serwera przejdź do katalogu Ancore:

```sh
cd ancore
sh ancore-install.sh
```

W interaktywnym terminalu od razu zobaczysz pasek postępu. Instalator
sprawdzi Dockera i przygotuje kreator **Bubble Tea**. Użyje lokalnego Go
lub kontenera Go na Linuksie. Przy pierwszym uruchomieniu na pasku zobaczysz
też etap pobierania obrazu Go, jeśli jest potrzebny.
Polecenia `./ancore-install.sh`, `install` i `setup` uruchamiają ten sam proces.

W kreatorze możesz klikać pola, kroki i przyciski. **Dalej** (F2 lub Page Down)
sprawdza cały formularz. **Wstecz** (Esc lub Page Up) wraca do poprzedniego
kroku i zachowuje wpisane dane. Na pierwszym ekranie Esc anuluje instalację.

1. Na ekranie **Serwer** zatwierdź wykryty adres IPv4 klawiszem Enter lub
   wpisz inny adres, np. `192.168.1.20`. W drugim polu wybierz port HTTP
   (domyślnie `8080`). Przy ponownej instalacji kreator proponuje zapisany adres.
2. Na ekranie **Administrator** znajdziesz wszystkie pola konta Django.
   Wpisz e-mail do logowania, nazwę użytkownika (domyślnie `admin`), imię,
   nazwisko, hasło i jego potwierdzenie. Oba pola hasła maskują znaki.
   Tab i strzałki ↑ ↓ przenoszą fokus między polami i przyciskami.
   Enter zatwierdza pole lub uruchamia wybrane działanie.
3. Przy pierwszej instalacji zobaczysz osobne formularze **Django**,
   **PostgreSQL** i **ONLYOFFICE**. Aby użyć ustawień domyślnych, wybierz
   **Dalej** na każdym z tych ekranów. Możesz też zmienić wybrane pola.
   Jeśli zostawisz pole klucza lub hasła usługi puste, instalator wygeneruje wartość.
   [Pola i wartości domyślne](docs/PRODUCTION.md#ustawienia-usług).
4. **Sprawdź podsumowanie.** Strzałkami ↑ i ↓ wybierz edycję serwera, konta
   lub jednej z usług. Aby kontynuować, kliknij „Rozpocznij instalację”
   lub zatwierdź tę opcję Enterem. Klawisz Q anuluje instalację przed zapisem konfiguracji.
5. **Obserwuj postęp.** Kolejne części paska wypełnią się po przygotowaniu
   konfiguracji, zbudowaniu obrazów, uruchomieniu usług i przygotowaniu konta.
   W razie błędu zobaczysz etap i wskazówkę, co sprawdzić.
6. **Otwórz pokazany adres i zaloguj się utworzonym kontem.** Dla powyższego
   przykładu będzie to `http://192.168.1.20:8080`.

Polecenie `sh ancore-install.sh --plain` pomija kompilację kreatora i zadaje
pytania tekstowe. Przy pierwszej instalacji w terminalu wpisz `t` przy pytaniu
o dostosowanie usług lub naciśnij Enter, żeby przyjąć ustawienia domyślne.
Tryb tekstowy włącza się automatycznie przy `TERM=dumb`, braku `TERM` lub
przekierowaniu wejścia albo wyjścia. Przy przekierowaniu pomija pytania
o usługi. Instalacja rusza po ostatniej odpowiedzi.

Przy ponownej instalacji działający backend pozwala sprawdzić, czy aktywny
administrator z hasłem już istnieje, i pominąć pytania o konto. Jeśli backend
jest zatrzymany lub nie obsługuje jeszcze tego sprawdzenia, instalator zbierze
dane na początku, ale zachowa istniejące konto i hasło. Hasło nie trafia do
konfiguracji ani argumentów polecenia. Jeśli usługi już działają, a utworzenie
konta się nie powiodło, możesz ponowić ten etap przez `sh ancore-install.sh admin`.

Instalator nie instaluje Dockera ani nie zmienia zapory. Wybrany port musi być
dostępny z urządzeń, na których otwierasz aplikację.

[Pełna instrukcja instalacji →](docs/PRODUCTION.md)

### Pięć kontenerów, jeden publiczny port

| Kontener | Odpowiedzialność | Dostęp |
| --- | --- | --- |
| `web` | Nginx, zasoby statyczne i proxy aplikacji oraz edytora | Wybrany port HTTP |
| `backend` | Django, Gunicorn, API i kontrolowane pobieranie plików | Wewnętrzna sieć Docker |
| `storage` | Przechowywanie załączników, plików Dysku i Dokumentów oraz przesłanych obrazów | Osobna sieć Docker z backendem |
| `postgres` | Baza danych PostgreSQL | Wewnętrzna sieć Docker |
| `onlyoffice` | Edytor dokumentów biurowych | Przez `web`, pod `/onlyoffice/` |

**Instalacja działa przez HTTP, bez HTTPS i bez systemu backupu.** Baza oraz
pliki są przechowywane w trwałych wolumenach Docker.

## Codzienna obsługa

Wszystkie polecenia uruchamiaj w katalogu projektu:

| Polecenie | Działanie |
| --- | --- |
| `sh ancore-install.sh` | Instalacja lub zmiana adresu i ustawień usług |
| `sh ancore-install.sh --plain` | Instalacja z pytaniami tekstowymi bez kreatora |
| `sh ancore-install.sh status` | Stan usług |
| `sh ancore-install.sh logs` | Logi wszystkich usług |
| `sh ancore-install.sh logs storage` | Logi magazynu plików |
| `sh ancore-install.sh stop` | Zatrzymanie kontenerów z zachowaniem danych |
| `sh ancore-install.sh start` | Uruchomienie wcześniej zbudowanej aplikacji |
| `sh ancore-install.sh restart` | Ponowny start usług |
| `sh ancore-install.sh update` | Wybór repozytorium GitHub, pobranie kodu, przebudowa i start |
| `sh ancore-install.sh update URL [GAŁĄŹ]` | Aktualizacja z podanego repozytorium bez pytania o link |
| `sh ancore-install.sh update --local` | Przebudowa i start z obecnych plików bez pobierania kodu |
| `sh ancore-install.sh admin` | Utworzenie kolejnego administratora Django |
| `sh ancore-install.sh --help` | Pomoc instalatora |

Z podglądu logów wychodzisz przez **Ctrl+C**; usługi nadal działają.
`start`, `restart` i `update` nie pytają o administratora.

### Aktualizacja i dane

W instalacji pobranej przez `git clone` uruchom aktualizację:

```sh
sh ancore-install.sh update
```

Gdy skrypt poprosi o link, naciśnij Enter, aby wybrać oficjalne repozytorium
Ancore (`https://github.com/KreanOff/ancore.git`), lub wpisz adres własnego
repozytorium GitHub i zatwierdź go klawiszem Enter.

Polecenie pobierze bieżącą gałąź, zaktualizuje kod, przebuduje aplikację
i uruchomi usługi z zapisanej konfiguracji. Inną gałąź można podać na końcu,
np. `sh ancore-install.sh update https://github.com/WLASCICIEL/ancore main`.
Wymaga Git na serwerze i czystego repozytorium; lokalne zmiany lub rozbieżna
historia zatrzymują aktualizację. Do przebudowy obecnych plików bez pobierania
kodu użyj `sh ancore-install.sh update --local`.
[Szczegóły aktualizacji i dostępu do prywatnego repozytorium](docs/PRODUCTION.md#aktualizacja-z-github).

- **Konfiguracja** w `deploy/.env` zawiera podane lub wygenerowane sekrety i ma uprawnienia
  `0600`. Hasło administratora Django nie jest w nim zapisywane.
- **Ponowna instalacja** zachowuje sekrety, nazwę projektu Compose, bazę,
  konta i wolumeny. Po ekranie serwera i ewentualnych pytaniach o konto
  trafisz do podsumowania. Możesz tam zmienić porty wewnętrzne, liczbę procesów
  i wątków Django oraz pamięć i wersję ONLYOFFICE.
- **Dane:** `stop` nie usuwa bazy ani plików. `docker compose down --volumes`
  usuwa wolumeny — nie używaj tego polecenia, jeśli chcesz zachować dane.

## Rozwój lokalny

Frontend głównej aplikacji znajduje się w `frontend/app`, a backend Django
w `backend/`. Lokalny development korzysta z `.env` w katalogu głównym;
konfiguracja serwerowa jest oddzielona w `deploy/.env`.

<details>
<summary><strong>Przygotowanie środowiska i uruchomienie aplikacji</strong></summary>

Lokalna konfiguracja projektu wskazuje Python **3.15.0**, Django **6.1.2**,
PostgreSQL **15+**, Node.js **22+** i pnpm **11**. Wersje kontenerów są określone
osobno w [Dockerfile](deploy/Dockerfile). Zgodność i ograniczenia lokalnego
Pythona opisuje [instrukcja developerska](docs/DEVELOPMENT.md#aktualizacja-do-pythona-315-17102026).

Przygotuj własną bazę PostgreSQL. Jeśli nie masz `.env`, utwórz go w katalogu
głównym według [instrukcji konfiguracji](docs/DEVELOPMENT.md#2-konfiguracja-środowiska).
Pierwsze uruchomienie nowego schematu wymaga pustej bazy; starsze schematy
sprzed resetu nie są automatycznie migrowane. [Zasady bazy danych](docs/DATABASE.md).

```sh
python3.15 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt

pnpm --dir frontend/app install --frozen-lockfile

.venv/bin/python manage.py check
.venv/bin/python manage.py migrate
.venv/bin/python manage.py runserver 127.0.0.1:8000
```

Przy `DEBUG=true` polecenie `runserver` samo buduje frontend przy starcie
i przed pierwszym żądaniem po zmianie źródeł, również po przywróceniu wersji
z Git. Otwartą kartę odśwież, aby wczytać nowy interfejs. Szczegóły i tryb
osobnego watchera: [Frontend React](docs/FRONTEND.md#budowanie-i-uruchamianie).

Pełne edytory wymagają również buildu `frontend/board` i serwera ONLYOFFICE.
Sposób konfiguracji opisuje [instrukcja Dokumentów](docs/OFFICE.md).

`manage.py` ustawia ścieżkę do `backend/`. Dla bezpośrednio uruchamianych
procesów WSGI/ASGI ustaw `PYTHONPATH` na ten katalog; wejścia pozostają
`ancore.wsgi:application` i `ancore.asgi:application`.

</details>

<details>
<summary><strong>Sprawdzanie zmian</strong></summary>

```sh
.venv/bin/python manage.py check
.venv/bin/python scripts/update_code_index.py --check
pnpm --dir frontend/app test
pnpm --dir frontend/app build
```

Testy backendu dobieraj do zmienianego modułu. Przykład z osobną bazą testową
i tymczasowym storage:

```sh
.venv/bin/python scripts/run_tests.py spaces.test_navigation
```

Regresje instalatora i tworzenia administratora:

```sh
.venv/bin/python manage.py test core.test_production_installer core.test_installer_secrets core.test_production core.test_project_layout
.venv/bin/python scripts/run_tests.py accounts.test_ensure_admin
```

Zakres sprawdzeń i wymagania środowiska: [Praca developerska](docs/DEVELOPMENT.md).

</details>

## Mapa projektu

```text
ancore/
├── backend/           Django: konfiguracja, moduły, migracje i testy
├── frontend/
│   ├── app/           Główna aplikacja React / TypeScript
│   └── board/         Edytor tablicy Excalidraw
├── static/            Wspólne style, skrypty, logo i biblioteki
├── deploy/            Obrazy, Compose, proxy i konfigurator instalacji
├── scripts/           Narzędzia developerskie i utrzymanie dokumentacji
├── docs/              Dokumentacja projektu
├── ancore-install.sh  Instalacja i obsługa serwera
├── manage.py          Polecenia Django
└── requirements.txt   Zależności backendu
```

Konfiguracja z sekretami, pliki użytkowników, środowiska i wygenerowane bundle
pozostają poza Git oraz kontekstem budowania Dockera.
[Zasady organizacji repozytorium →](docs/REPOSITORY.md)

## Dokumentacja

| Chcesz… | Przejdź do |
| --- | --- |
| Uruchomić Ancore na serwerze | [Instalacja i obsługa](docs/PRODUCTION.md) |
| Poznać funkcje aplikacji | [Moduły](docs/MODULES.md) |
| Zrozumieć Workspace i uprawnienia | [Praca zespołowa](docs/TEAMWORK.md) |
| Pracować z Przestrzeniami i zadaniami | [Przestrzenie](docs/SPACES.md) |
| Skonfigurować edytory dokumentów | [ONLYOFFICE i tablice](docs/OFFICE.md) |
| Rozwijać aplikację | [Architektura](docs/ARCHITECTURE.md) · [Frontend](docs/FRONTEND.md) · [Standard UI](docs/UI.md) |
| Znaleźć właściwy plik lub mechanizm | [Mapa dokumentacji](docs/README.md) · [Indeks kodu](docs/CODE_INDEX.md) |

---

<p align="center">
  <strong>Ancore</strong><br>
  Praca zespołu na Twoim serwerze.
</p>
