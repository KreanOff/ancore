<h1 align="center">
  <img src="static/img/marathon/favicon.svg" width="38" height="38" alt="">
  Ancore
</h1>

<p align="center">
  <strong>Zadania, kalendarz i dokumenty zespołu na własnym serwerze.</strong><br>
  Polski interfejs · Django · React · PostgreSQL
</p>

<p align="center">
  <a href="#instalacja-na-serwerze">Instalacja</a> ·
  <a href="#codzienna-obsługa">Obsługa</a> ·
  <a href="#rozwój-lokalny">Lokalnie</a> ·
  <a href="docs/README.md">Dokumentacja</a>
</p>

![Tablica przykładowej Przestrzeni „Premiera aplikacji” z zadaniami w czterech kolumnach od „Do zrobienia” do „Gotowe”](docs/images/tablica-zadan.png)

Na przykładowej tablicy zespół przygotowuje premierę aplikacji. Gdy przeniesiesz
kartę **APP-7** do kolumny „Do sprawdzenia”, status zmieni się też na liście
zadań. Jeśli ustawisz termin, zobaczysz go w kalendarzu obok spotkań zespołu.

## Jak pracuje się w Ancore

- **[Workspace](docs/TEAMWORK.md)** to wspólne miejsce pracy zespołu. Zaproś
  osoby linkiem i określ, kto ma dostęp do prywatnych Przestrzeni i zadań.
- **[Przestrzenie](docs/SPACES.md)** mają sześć szablonów. W szablonie Scrum
  wybierzesz zadania z backlogu do sprintu, a w szablonie Marketing zaplanujesz
  kampanię od pomysłu do publikacji. W każdym zadaniu możesz tworzyć podzadania,
  komentować, dodawać załączniki i rejestrować czas pracy.
- **[Filtry](docs/FILTERS.md) i [Pulpity](docs/MODULES.md)** pomagają śledzić postępy
  w kilku Przestrzeniach. Udostępnij zespołowi filtr pilnych zadań bez wykonawcy
  lub ułóż własny pulpit z wykresami. Każdy zobaczy tylko dostępne dla niego zadania.
- **[Dysk i Dokumenty](docs/OFFICE.md)** pozwalają pracować z plikami w przeglądarce.
  Na Dysku uporządkujesz je w folderach. W ONLYOFFICE edytujesz dokumenty, arkusze,
  prezentacje i pliki PDF, a na tablicy Excalidraw narysujesz schemat.

## Instalacja na serwerze

Na serwerze z **Linuksem** przygotuj **Git**, lokalny **Docker Engine**
i **Docker Compose** z obsługą `up --wait --wait-timeout`. Potrzebujesz dostępu
do Dockera, prawa zapisu w katalogu projektu i połączenia z internetem.
Instalator zbuduje aplikację i uruchomi PostgreSQL oraz ONLYOFFICE w kontenerach.

> [!IMPORTANT]
> Instalator udostępnia aplikację przez **HTTP** na wszystkich interfejsach serwera.
> Domyślny port to `8080`. Zadbaj osobno o HTTPS, reguły zapory i kopie zapasowe
> bazy oraz plików.

```sh
git clone https://github.com/the-krian/ancore.git
cd ancore
sh ancore-install.sh
```

1. Potwierdź adres IPv4 serwera i port HTTP. Podaj e-mail, nazwę użytkownika,
   imię, nazwisko i hasło pierwszego administratora.
2. Zatwierdź ustawienia Django, PostgreSQL i ONLYOFFICE. Puste pola kluczy
   i haseł usług instalator uzupełni automatycznie.
3. W podsumowaniu wybierz **Rozpocznij instalację**. Po uruchomieniu usług
   otwórz adres wyświetlony w terminalu i zaloguj się e-mailem oraz hasłem.
4. Na ekranie **Wybierz Workspace** kliknij **Utwórz Workspace**. Nadaj mu nazwę,
   a następnie wybierz **Przestrzenie → Utwórz przestrzeń** i wskaż szablon.

Wersję tekstową uruchomisz przez `sh ancore-install.sh --plain`.
[Pełna instrukcja instalacji](docs/PRODUCTION.md) opisuje konfigurację usług,
ponowną instalację i zmianę adresu serwera.

## Codzienna obsługa

Polecenia uruchamiaj w katalogu `ancore`. Konfiguracja serwera i sekrety usług
znajdują się w `deploy/.env`. Baza danych i pliki pozostają w wolumenach Dockera
także po zatrzymaniu usług.

| Polecenie | Działanie |
| --- | --- |
| `sh ancore-install.sh status` | Sprawdź stan kontenerów |
| `sh ancore-install.sh logs` | Śledź logi wszystkich usług lub dopisz nazwę jednej, np. `storage` |
| `sh ancore-install.sh admin` | Otwórz panel administracyjny w terminalu |
| `sh ancore-install.sh stop` | Zatrzymaj usługi z zachowaniem danych |
| `sh ancore-install.sh start` | Uruchom wcześniej zbudowaną aplikację |
| `sh ancore-install.sh restart` | Uruchom usługi ponownie |
| `sh ancore-install.sh update` | Wybierz repozytorium i zaktualizuj aplikację |
| `sh ancore-install.sh update --local` | Przebuduj i uruchom aplikację z lokalnych źródeł |
| `sh ancore-install.sh --help` | Wyświetl wszystkie polecenia |

<details>
<summary><strong>Panel administracyjny</strong></summary>

W interaktywnym terminalu uruchom `sh ancore-install.sh admin`. Klawisz Tab
przełącza zakładki, strzałki wybierają pozycję, Enter zatwierdza, a Esc wraca.
F5 odświeża stan.

- **Ustawienia** pozwalają przełączać rejestrację, stronę `/admin/` i lokalny
  serwer DEBUG oraz otworzyć kreator konfiguracji usług.
- **Administratorzy** pozwalają tworzyć konta, zmieniać hasła i blokować
  lub odblokowywać logowanie.
- **Usługi** pokazują stan kontenerów. Możesz uruchomić, zatrzymać lub
  zrestartować aplikację oraz przejść do aktualizacji.

Polecenie `sh ancore-install.sh admin --plain` tworzy administratora w trybie
tekstowym. Wyłączenie `/admin/` pozostawia dostęp do panelu w terminalu. DEBUG używa
tej samej bazy i osobnego portu na `127.0.0.1` serwera. Po diagnostyce wyłącz
go w panelu. [Wymagania, dostęp przez SSH i zakres ustawień](docs/PRODUCTION.md#panel-administracyjny).

</details>

<details>
<summary><strong>Aktualizacja z GitHuba</strong></summary>

Aktualizacja wymaga czystego katalogu roboczego i historii pozwalającej na
fast-forward. Poniższe polecenie pobierze bieżącą gałąź z repozytorium
`origin`. Upewnij się, że jego adres prowadzi do GitHuba i nie zawiera hasła ani tokenu.

```sh
sh ancore-install.sh update "$(git remote get-url origin)"
```

Samo `sh ancore-install.sh update` otwiera ekran „Aktualizacja serwera”.
Kreator domyślnie proponuje `KreanOff/ancore`, niezależnie od `origin`.
Sprawdź adres przed zatwierdzeniem. Enter lub F2 rozpoczyna aktualizację,
a Esc anuluje ją przed pobraniem kodu. Podczas pracy widać kolejne etapy,
gałąź i skrót pobranej rewizji.

Skrypt przebuduje obrazy i uruchomi usługi z zapisaną konfiguracją.
Tryb tekstowy `sh ancore-install.sh update --plain` pokazuje pełne logi Git i Dockera.
[Wybór innej gałęzi i dostęp do prywatnego repozytorium](docs/PRODUCTION.md#aktualizacja-z-github).

</details>

## Rozwój lokalny

Projekt korzysta lokalnie z **Pythona 3.15**, **PostgreSQL 15+**, **Node.js 22+**
i **pnpm 11**. Sprawdź [uwagi o zgodności Django z Pythonem 3.15](docs/DEVELOPMENT.md#aktualizacja-do-pythona-315-17102026).

Przygotuj [pustą bazę PostgreSQL](docs/DATABASE.md) i użytkownika z prawem
tworzenia tabel. W katalogu głównym repozytorium utwórz plik [`.env`](docs/DEVELOPMENT.md#2-konfiguracja-środowiska)
i wpisz własne dane połączenia.

```dotenv
DEBUG=true
DB_NAME=ancore
DB_USER=ancore
DB_PASSWORD=<hasło_użytkownika_bazy>
DB_HOST=127.0.0.1
DB_PORT=5432
```

```sh
python3.15 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
pnpm --dir frontend/app install --frozen-lockfile
.venv/bin/python manage.py check
.venv/bin/python manage.py migrate
.venv/bin/python manage.py runserver 127.0.0.1:8000
```

Otwórz [rejestrację](http://127.0.0.1:8000/accounts/register/), załóż konto
i nazwij swój Workspace. Przy `DEBUG=true` polecenie `runserver` buduje
[frontend](docs/FRONTEND.md#budowanie-i-uruchamianie) przy starcie i przed
pierwszym żądaniem po zmianie źródeł. Pełne edytory wymagają dodatkowo
[serwera ONLYOFFICE i zbudowania tablicy Excalidraw](docs/OFFICE.md).

<details>
<summary><strong>Testy i sprawdzanie zmian</strong></summary>

Testy Django uruchamiane przez `scripts/run_tests.py` korzystają z osobnej
bazy testowej i tymczasowego magazynu plików. Rola PostgreSQL musi mieć
uprawnienia do tworzenia baz.

```sh
.venv/bin/python scripts/run_tests.py spaces.test_navigation
pnpm --dir frontend/app test
pnpm --dir frontend/app build
.venv/bin/python scripts/update_code_index.py --check
```

Po zmianach w instalatorze lub panelu administracyjnym sprawdź też obsługę kont i usług.

```sh
.venv/bin/python manage.py test core.test_production_installer core.test_admin_debug \
  core.test_installer_secrets core.test_production core.test_project_layout
.venv/bin/python scripts/run_tests.py accounts.test_ensure_admin accounts.test_server_admin
```

[Jak dobrać testy do zakresu zmian](docs/DEVELOPMENT.md#5-dobór-zakresu-sprawdzenia)

</details>

## Mapa projektu

| Katalog | Zawartość |
| --- | --- |
| [`backend/`](backend/) | Aplikacje Django, JSON API, modele, migracje i testy |
| [`frontend/app/`](frontend/app/) | Interfejs w React i TypeScript |
| [`frontend/board/`](frontend/board/) | Edytor tablic Excalidraw |
| [`static/`](static/) | Wspólne style, skrypty, ikony i ilustracje |
| [`deploy/`](deploy/) | Docker Compose, obrazy usług i kreator instalacji |
| [`scripts/`](scripts/) | Narzędzia do testów i utrzymania dokumentacji |

[Mapa dokumentacji](docs/README.md) · [Architektura](docs/ARCHITECTURE.md) ·
[Standard UI](docs/UI.md) · [Indeks kodu](docs/CODE_INDEX.md)
