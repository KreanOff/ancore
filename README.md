<h1 align="center">
  <img src="static/img/marathon/favicon.svg" width="64" height="64" alt=""><br>
  Ancore
</h1>

<p align="center">
  <strong>Zadania, kalendarz i dokumenty zespołu na własnym serwerze</strong><br>
  Pracuj w przeglądarce po polsku lub angielsku.
</p>

<p align="center">
  <a href="#instalacja-na-serwerze"><strong>Zainstaluj&nbsp;Ancore</strong></a> ·
  <a href="docs/MODULES.md">Pierwsze&nbsp;kroki</a> ·
  <a href="#rozwój-lokalny">Rozwój&nbsp;lokalny</a> ·
  <a href="docs/README.md">Dokumentacja</a>
</p>

![Tablica „Premiera aplikacji” z dziewięcioma zadaniami w kolumnach Do zrobienia, W toku, Do sprawdzenia i Gotowe.](docs/images/tablica-zadan.png)

## Jedno zadanie, trzy widoki

Na **tablicy** „Premiera aplikacji” zadanie `APP-7` dotyczy projektu ekranu powitalnego.
Gdy przeniesiesz kartę do kolumny „Do sprawdzenia”, zespół zobaczy nowy status
również na **liście zadań**. Ustaw termin, a zadanie pojawi się w **kalendarzu**
obok spotkań. Kliknij termin, żeby wrócić do komentarzy i załączników.

[Workspace](docs/TEAMWORK.md) to wspólne miejsce dla zespołu, jego plików
i wydarzeń. W jednym Workspace możesz utworzyć osobne **Przestrzenie**
na premierę produktu i rekrutację. W każdej ustalasz, kto ma dostęp
i przez jakie etapy przechodzą zadania.

| Co chcesz zrobić? | Jak zacząć? |
| --- | --- |
| Wybrać zadania na dziś | Otwórz [Dla ciebie](docs/MODULES.md#dla-ciebie), żeby sprawdzić priorytety i zbliżające się terminy. |
| Zaplanować sprint | Wybierz szablon Scrum i [przenieś zadania z backlogu do sprintu](docs/SPACES.md#planowanie-w-backlogu). |
| Znaleźć pilne zadania bez wykonawcy | Zapisz [filtr](docs/FILTERS.md#przykład-dla-zespołu) dla kilku Przestrzeni i użyj go na [pulpicie](docs/MODULES.md#pulpity) zespołu. |
| Porównać wyniki tydzień po tygodniu | Otwórz historię [raportu Przestrzeni](docs/SPACES.md#raporty-przestrzeni). Wyniki możesz pobrać jako XLSX lub CSV. |
| Przygotować materiały do publikacji | Zbierz pliki na [Dysku](docs/MODULES.md#dysk-i-dokumenty), edytuj dokumenty w ONLYOFFICE i rysuj schematy w Excalidraw. |

## Instalacja na serwerze

Na serwerze z **Linuksem** przygotuj Git, lokalny Docker Engine i Docker Compose
z obsługą `up --wait --wait-timeout`. [Instalator](docs/PRODUCTION.md#instalacja)
wymaga dostępu do Dockera, prawa zapisu w katalogu projektu i połączenia z internetem.

> [!IMPORTANT]
> Instalator otwiera port **HTTP** (domyślnie `8080`) na **wszystkich interfejsach IPv4**.
> Przed udostępnieniem aplikacji w internecie skonfiguruj zaporę i HTTPS.
> Kopie zapasowe bazy, plików i konfiguracji przygotuj osobno.

```sh
git clone https://github.com/the-krian/ancore.git
cd ancore
sh ancore-install.sh install
```

1. W kreatorze potwierdź adres IPv4 i port HTTP. Podaj dane pierwszego administratora.
2. Sprawdź ustawienia Django, PostgreSQL i ONLYOFFICE. Jeśli zostawisz pola kluczy
   i haseł usług puste, instalator je wygeneruje. Wybierz **Rozpocznij instalację**.
3. Otwórz adres wyświetlony w terminalu i zaloguj się e-mailem oraz hasłem administratora.
   Na ekranie **Wybierz Workspace** kliknij **Utwórz Workspace**.
4. Wybierz **Przestrzenie → Utwórz przestrzeń → Kanban**, żeby odtworzyć
   [przykład z tablicy](docs/MODULES.md#pierwsze-zadanie).
   Następnie [zaproś zespół](docs/TEAMWORK.md#dodawanie-osób-i-linki-do-dołączenia).

### Obsługa serwera

W katalogu repozytorium wykonaj `sh ancore-install.sh control status`.
Każda z [pięciu usług](docs/PRODUCTION.md#jak-sprawdzić-wynik) powinna mieć stan
`healthy`. Konfigurację znajdziesz w `deploy/.env`, a bazę i pliki w trwałych
wolumenach Dockera.

<details>
<summary><strong>Panel administracyjny, logi i aktualizacja</strong></summary>

- `sh ancore-install.sh control` otwiera [panel serwera](docs/PRODUCTION.md#panel-administracyjny).
  Możesz w nim zarządzać kontami administratorów, rejestracją i usługami.
- `sh ancore-install.sh control logs backend` pokazuje logi Django i Gunicorna.
  Jeśli któraś z usług nie startuje, sprawdź [diagnostykę](docs/PRODUCTION.md#diagnostyka).

Przed [aktualizacją](docs/PRODUCTION.md#aktualizacja-z-github) wykonaj kopię danych
i sprawdź, czy `git status --short` zwraca pusty wynik. Aktualizator domyślnie
proponuje `KreanOff/ancore` niezależnie od `origin`. Aby pobrać bieżącą gałąź
z repozytorium użytego przy instalacji, podaj jego adres wprost.

```sh
sh ancore-install.sh control update https://github.com/the-krian/ancore.git
```

</details>

## Rozwój lokalny

[Backend](backend/) korzysta z Django i PostgreSQL.
[Frontend](frontend/app/) (React i TypeScript) komunikuje się z Django przez JSON API.

Przygotuj **Python 3.15**, **PostgreSQL 15+**, **Node.js 22+** i **pnpm 11**.
[Utwórz pustą bazę i plik `.env`](docs/DEVELOPMENT.md#baza-i-plik-env)
z ustawieniem `DEBUG=true`. Poniższe polecenia wykonaj w katalogu głównym repozytorium.

```sh
python3.15 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
pnpm --dir frontend/app install --frozen-lockfile
.venv/bin/python manage.py check
.venv/bin/python manage.py migrate
.venv/bin/python manage.py runserver 127.0.0.1:8000
```

Otwórz [stronę rejestracji](http://127.0.0.1:8000/accounts/register/) i utwórz konto.
Po zmianach w kodzie interfejsu odśwież stronę. Django przebuduje frontend przy pierwszym żądaniu.
[ONLYOFFICE i Excalidraw](docs/OFFICE.md#uruchomienie-lokalne) możesz skonfigurować później.

[Architektura](docs/ARCHITECTURE.md) · [Struktura repozytorium](docs/REPOSITORY.md) ·
[Frontend i API](docs/FRONTEND.md) · [Testy](docs/DEVELOPMENT.md#testy) · [Indeks kodu](docs/CODE_INDEX.md)
