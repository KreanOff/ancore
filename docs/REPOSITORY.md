# Organizacja plików i katalogów

Repozytorium rozdziela kod aplikacji, narzędzia, wdrożenie oraz lokalne dane.
Punkty wejścia pozostają w katalogu głównym, a implementacje trafiają do
katalogu odpowiadającego ich zastosowaniu.

## Mapa projektu

```text
ancore/
├── backend/                 Django: konfiguracja i aplikacje domenowe
│   ├── ancore/              settings, routing, WSGI/ASGI, test runner
│   └── <aplikacja>/         modele, widoki, formularze, szablony, testy, migracje
├── frontend/
│   ├── app/                 React/TypeScript głównej aplikacji
│   └── board/               izolowany edytor tablicy
├── static/                  wspólne CSS, JS, obrazy, biblioteki i licencje
├── deploy/
│   ├── cli/                 instalacja, konfigurator i operacje Compose
│   │   └── tui/             kreator Bubble Tea w Go i dwa warianty logo
│   ├── backend/             entrypoint Django, Gunicorn, zależności produkcji
│   ├── storage/             wewnętrzny magazyn plików
│   ├── web/                 stała konfiguracja HTTP Nginx
│   ├── postgres/            inicjalizacja roli aplikacji w bazie
│   ├── Dockerfile           wspólny build obrazów usług i obu frontendów
│   ├── compose.yaml         usługi produkcyjne i ich wolumeny
│   └── production.env.example
├── scripts/
│   ├── assets/              generator ikon i jego mapowanie
│   ├── office/              lokalna konfiguracja i start ONLYOFFICE
│   ├── run_tests.py         testy z osobną bazą i tymczasowym storage
│   ├── update_code_index.py generator indeksu dokumentacji
│   └── start_office.sh      zgodność starszego polecenia ONLYOFFICE
├── docs/                    dokumentacja i generowany CODE_INDEX.md
├── .agents/skills/speckit-*/ lokalne umiejętności Spec Kit dla Codexa
├── .specify/                lokalna konfiguracja, szablony i skrypty Spec Kit
├── specs/                   lokalne specyfikacje i plany Spec Kit
├── .editorconfig            format plików
├── .gitignore               wykluczenia z repozytorium
├── .dockerignore            wykluczenia z kontekstu budowania
├── AGENTS.md                lokalne instrukcje pracy agenta
├── README.md                start i mapa dokumentacji
├── ancore-install.sh        instalacja (install) i administracja serwerem (control)
├── manage.py                publiczne polecenia Django
└── requirements.txt         wspólne zależności Pythona
```

`backend/` jest katalogiem źródeł Pythona; importy używają nadal nazw
`spaces`, `accounts` i `ancore.settings`, bez prefiksu `backend`.
`static/` zawiera wspólne zasoby Django, niezależnie od pakietów Reacta.
Szablony, testy i migracje pozostają przy swoich aplikacjach.

## Źródła, wyniki budowania i dane lokalne

| Rodzaj | Lokalizacja | Przechowywanie |
| --- | --- | --- |
| Kod, migracje, szablony, CSS/JS, obrazy, biblioteki i licencje | `backend/`, `frontend/`, `static/` | W Git, poza wynikami budowania i zależnościami |
| Przykład konfiguracji produkcji | `deploy/production.env.example` | W Git, bez sekretów |
| Indeks kodu | `docs/CODE_INDEX.md` | W Git; aktualizowany generatorem |
| Bundle Reacta i manifest | `static/frontend/` | Generowane; poza Git i kontekstem Dockera |
| Bundle tablicy | `static/vendor/board/` | Generowany; poza Git i kontekstem Dockera |
| Wynik `collectstatic` | `staticfiles/` lub `STATIC_ROOT` | Generowany; poza Git |
| Bieżące środowisko i zależności | `.venv/`, `node_modules/` | Lokalne; odtwarzane z zależności i lockfile |
| Cache narzędzi | `.cache/`, `__pycache__/` | Lokalne pliki odtwarzalne |
| Kreator instalacji | `deploy/cli/tui/` | Źródła, logo, `go.mod` i `go.sum` w Git. Program i cache kompilacji kontenerowej powstają w `.cache/installer/` |
| Ustawienia VS Code | `.vscode/` | Lokalne, poza Git |
| Instrukcje agenta i pliki Spec Kit | `AGENTS.md`, `.agents/skills/speckit-*/`, `.specify/`, `specs/` | Lokalne, poza Git |
| Konfiguracja z sekretami | `.env`, `.env.office`, `deploy/.env` | Prywatne pliki lokalne; nie nadpisywać przy porządkowaniu |
| Uploady | `media/`, `private_documents/` lub skonfigurowane ścieżki | Trwałe dane. W produkcji kontener `storage` zapisuje je w wolumenach `media` i `private` |
| Archiwa i certyfikaty serwera | `deploy/backups/`, `deploy/certs/` | Prywatne dane poza Git i buildem. Panel zachowuje w `backups/` kopię starszej [konfiguracji domen](PRODUCTION.md#domeny-serwera) przy jej przenoszeniu |
| Pozostałości starszego odzyskiwania | `.recovery/`, `deploy/compose.recovery.yaml` | Prywatne dane poza Git/buildem; nie usuwać przy porządkowaniu |

Lokalne zależności, cache, archiwa, konfiguracja z sekretami i dane aplikacji
są wyłączone z Git oraz kontekstu Dockera. Build sam tworzy oba bundle.
`.local/` służy zachowanym plikom pomocniczym; `.cache/` plikom odtwarzalnym.
Nieużywaną kopię poprzedniego środowiska Python (`venv.bak/`, następnie
`.local/venv-backups/`) usunięto 22.10.2026 na polecenie użytkownika.
Bieżące środowisko aplikacji znajduje się w `.venv/`. Puste katalogi `.local/`
i `.cache/` również usunięto; nie są wymagane do uruchomienia aplikacji.

## Spec Kit w Codexie

Po lokalnej instalacji Spec Kit konfiguracja integracji Codexa znajduje się
w `.specify/`, a jej polecenia w `.agents/skills/`. Stan integracji sprawdzisz przez
`specify integration status` w katalogu głównym repozytorium.

Lokalna konstytucja projektu znajduje się w `.specify/memory/constitution.md`.
Do jej aktualizacji służy `$speckit-constitution`. W czacie Codexa nową funkcję
zacznij od `$speckit-specify`, następnie użyj `$speckit-plan` i `$speckit-tasks`.
Pliki funkcji powstają w `specs/`.

## Zasady dalszego porządkowania

1. Aplikacje Django dodawaj do `backend/`, moduły Reacta do istniejącego
   `frontend/app/src/`, a wspólne zasoby do `static/`.
2. Pliki kontenera umieszczaj w odpowiednim podkatalogu `deploy/`.
   Instalacja i administracja korzystają ze wspólnej implementacji w `deploy/cli/`.
   Skrypt `ancore-install.sh` udostępnia [polecenia `install` i `control`](PRODUCTION.md#obsługa).
3. Narzędzia integracji i zasobów umieszczaj w podkatalogach `scripts/`.
   Rozwiązuj ścieżki względem pliku skryptu, aby działał również spoza repozytorium.
4. Nie twórz katalogów `old/`, `misc/`, `temp/` ani kopii `plik_final_2`.
   Historię źródeł przechowuje Git; potrzebne lokalne archiwa mają opisane
   przeznaczenie pod `.local/`.
5. Przy zmianie ścieżki aktualizuj odbiorców, build, testy i dokumentację.
   Odświeżaj indeks przez `python scripts/update_code_index.py`.

Szczegóły: [Architektura](ARCHITECTURE.md), [Praca developerska](DEVELOPMENT.md),
[Produkcja](PRODUCTION.md), [Frontend React](FRONTEND.md).
