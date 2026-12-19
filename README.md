<h1 align="center">
  <img src="static/img/marathon/favicon.svg" alt="" width="36" height="36">
  Ancore
</h1>

<p align="center">
  <strong>Planowanie pracy zespołu na własnym serwerze</strong><br>
  Zadania, kalendarz, raporty i wspólne pliki · Interfejs po polsku i angielsku
</p>

<p align="center">
  <a href="#instalacja-na-serwerze">Instalacja</a> ·
  <a href="docs/MODULES.md">Pierwsze kroki</a> ·
  <a href="docs/PRODUCTION.md#panel-administracyjny">Panel serwera</a> ·
  <a href="#rozwój-lokalny">Rozwój lokalny</a> ·
  <a href="docs/README.md">Dokumentacja</a>
</p>

![Tablica „Premiera aplikacji”. Dziewięć zadań w kolumnach Do zrobienia, W toku, Do sprawdzenia i Gotowe.](docs/images/tablica-zadan.png)

Na tej tablicy zespół przygotowuje premierę aplikacji. Projekt ekranu powitalnego
ma klucz **APP-7**. Gdy przeniesiesz kartę do „Do sprawdzenia”, tę samą zmianę
zobaczysz na liście zadań. Ustaw termin, a otwarte zadanie pojawi się też
w kalendarzu obok spotkań.

## Co możesz zrobić w Ancore

| Cel | Jak zacząć |
| --- | --- |
| Zaprosić zespół | Utwórz [Workspace](docs/TEAMWORK.md), dodaj osoby lub przygotuj link do dołączenia. Dostęp do prywatnych Przestrzeni i zadań ustawisz osobno. |
| Zaplanować pracę | Wybierz [szablon Przestrzeni](docs/SPACES.md#tworzenie-przestrzeni-i-wybór-szablonu). Pracuj na tablicy Kanban, zaplanuj sprint w Scrumie albo zacznij od listy zadań. |
| Ustalić priorytety | Otwórz [Dla ciebie](docs/MODULES.md#dla-ciebie) lub zapisz [filtr](docs/FILTERS.md) pilnych zadań bez wykonawcy. Udostępnij go osobom z zespołu. |
| Sprawdzić postęp | Ułóż [pulpit](docs/MODULES.md#pulpity) z gadżetów albo porównaj kolejne pomiary i pobierz [raport Przestrzeni](docs/SPACES.md#raporty-przestrzeni) w formacie XLSX. |
| Przygotować materiały | Uporządkuj pliki na [Dysku](docs/OFFICE.md), edytuj dokumenty w ONLYOFFICE i rysuj schematy w Excalidraw. |

## Instalacja na serwerze

Na serwerze z **Linuksem** przygotuj Git, lokalny Docker Engine i Docker Compose
z obsługą `up --wait --wait-timeout`. Potrzebujesz dostępu do Dockera, prawa
zapisu w katalogu projektu i połączenia z internetem.

> [!IMPORTANT]
> Instalator udostępnia Ancore przez **HTTP** na wszystkich interfejsach
> serwera, domyślnie na porcie `8080`. Przed udostępnieniem aplikacji
> w internecie skonfiguruj HTTPS i zaporę. Zaplanuj też kopie bazy i plików.

```sh
git clone https://github.com/the-krian/ancore.git
cd ancore
sh ancore-install.sh install
```

1. Potwierdź adres IPv4 i port HTTP. Podaj dane pierwszego administratora.
2. Sprawdź ustawienia usług. Instalator wygeneruje brakujące klucze i hasła
   usług. Wybierz **Rozpocznij instalację**.
3. Otwórz adres podany w terminalu i zaloguj się e-mailem administratora.
   Na ekranie **Wybierz Workspace** kliknij **Utwórz Workspace**.
4. Wybierz **Przestrzenie → Utwórz przestrzeń** i dodaj
   [pierwsze zadanie](docs/MODULES.md#pierwsze-zadanie).

Instalator buduje oba pakiety frontendu i uruchamia pięć usług w Dockerze.
Konfigurację zapisuje w `deploy/.env`, a bazę i pliki w trwałych wolumenach.
[Instrukcja instalacji](docs/PRODUCTION.md) opisuje również tryb tekstowy i ponowne uruchomienie kreatora.

### Obsługa serwera

Polecenia wykonuj w katalogu repozytorium.

| Polecenie | Zastosowanie |
| --- | --- |
| `sh ancore-install.sh control` | Panel ustawień, kont administratorów, usług i aktualizacji |
| `sh ancore-install.sh control status` | Stan kontenerów |
| `sh ancore-install.sh control logs backend` | Logi Django i Gunicorna |

> [!NOTE]
> [Aktualizator](docs/PRODUCTION.md#aktualizacja-z-github) proponuje
> `KreanOff/ancore` niezależnie od ustawienia `origin`. Aby pobrać kod
> z repozytorium użytego powyżej, podaj w panelu
> `https://github.com/the-krian/ancore.git`.

## Rozwój lokalny

Backend korzysta z Django i PostgreSQL, a interfejs z Reacta i TypeScriptu.
Do pracy lokalnej przygotuj **Python 3.15**, **PostgreSQL 15+**, **Node.js 22+**
i **pnpm 11**. Zacznij od [utworzenia bazy i pliku `.env`](docs/DEVELOPMENT.md#baza-i-plik-env).
W katalogu głównym projektu uruchom kolejno

```sh
python3.15 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
pnpm --dir frontend/app install --frozen-lockfile
.venv/bin/python manage.py check
.venv/bin/python manage.py migrate
.venv/bin/python manage.py runserver 127.0.0.1:8000
```

Otwórz [rejestrację lokalną](http://127.0.0.1:8000/accounts/register/).
Przy `DEBUG=true` Django buduje interfejs przy starcie i po zmianach źródeł.
[Edytory biurowe i tablica](docs/OFFICE.md#uruchomienie-lokalne) wymagają osobnej konfiguracji.

[Mapa dokumentacji](docs/README.md) · [Architektura](docs/ARCHITECTURE.md) ·
[Struktura repozytorium](docs/REPOSITORY.md) · [Testy](docs/DEVELOPMENT.md#testy) ·
[Indeks kodu](docs/CODE_INDEX.md)
