# Dokumentacja Ancore

[Ancore na GitHubie](../README.md) · [Pierwsze kroki](MODULES.md) · [Instalacja](PRODUCTION.md) · [Rozwój lokalny](DEVELOPMENT.md)

Ancore łączy zadania zespołu, planowanie, kalendarz i dokumenty. **Workspace**
wyznacza wspólny obszar danych i listę osób. **Przestrzeń** organizuje pracę
nad konkretnym tematem w tym Workspace. Jedno zadanie możesz otworzyć z listy,
tablicy, filtra lub kalendarza.

## Pracuję w Ancore

Jeśli masz już konto, przejdź do [pierwszego zadania](MODULES.md#pierwsze-zadanie).
Jeśli dołączasz do zespołu, zacznij od linku otrzymanego od osoby zarządzającej Workspace.

| Chcę | Otwórz |
| --- | --- |
| Założyć konto, zmienić język albo znaleźć przydzielone zadania | [Przewodnik po aplikacji](MODULES.md) |
| Zaprosić osoby i ustalić, kto może edytować zadania | [Workspace i uprawnienia](TEAMWORK.md) |
| Wybrać szablon, skonfigurować tablicę lub zaplanować sprint | [Przestrzenie i zadania](SPACES.md) |
| Wyszukać zadania w kilku Przestrzeniach i udostępnić zapytanie | [Filtry i przykłady zapytań](FILTERS.md) |
| Porównać wyniki zespołu w kolejnych okresach | [Raporty Przestrzeni](SPACES.md#raporty-przestrzeni) i [Pulpity](MODULES.md#pulpity) |
| Wybrać miejsce na pliki i rozpocząć edycję | [Dysk i Dokumenty](MODULES.md#dysk-i-dokumenty) |

## Administruję serwerem

1. [Zainstaluj Ancore](PRODUCTION.md#instalacja) i zaloguj się na pierwsze konto.
2. [Sprawdź usługi i ustawienia](PRODUCTION.md#panel-administracyjny), w tym dostęp do rejestracji.
3. [Sprawdź odczyt i zapis dokumentu](OFFICE.md) oraz [lokalizację plików](PRODUCTION.md#magazyn-plików).
4. Przed aktualizacją przeczytaj [uwagi o migracjach](DATABASE.md) i sprawdź
   [repozytorium oraz gałąź](PRODUCTION.md#aktualizacja-z-github).

Jeśli aplikacja nie odpowiada, zacznij od [diagnostyki usług](PRODUCTION.md#diagnostyka).
Gdy działa aplikacja, ale nie otwiera się edytor, sprawdź
[połączenia z ONLYOFFICE](OFFICE.md#diagnostyka).

## Rozwijam aplikację

| Pytanie | Przewodnik |
| --- | --- |
| Jak przygotować bazę, uruchomić projekt i dobrać testy? | [Środowisko programistyczne](DEVELOPMENT.md) |
| Jak żądanie z Reacta trafia do Django? | [Architektura](ARCHITECTURE.md) |
| Gdzie umieścić kod i które pliki wersjonować? | [Organizacja repozytorium](REPOSITORY.md) |
| Jak sprawdzać dostęp, zapisywać zmiany i obsługiwać pliki? | [Mechanizmy aplikacji](MECHANISMS.md) |
| Które modele odpowiadają za dane i jak zmienić schemat? | [PostgreSQL i migracje](DATABASE.md) |
| Jak dodać ekran, zmienić JSON API lub tłumaczenia? | [Frontend React](FRONTEND.md) |
| Jak złożyć nagłówek, pasek narzędzi, tabelę lub okno? | [Standard interfejsu](UI.md) |
| Gdzie są definicje modeli, widoków, szablonów i testów? | [Generowany indeks kodu](CODE_INDEX.md) |

## Od ekranu do kodu

| Obszar | Django | React |
| --- | --- | --- |
| Konto i profil | [accounts](../backend/accounts/) | [accounts](../frontend/app/src/accounts/) |
| Workspace i udostępnianie | [workplaces](../backend/workplaces/) | [workspaces](../frontend/app/src/workspaces/) |
| Przestrzenie i zadania | [spaces](../backend/spaces/) | [spaces](../frontend/app/src/spaces/) i [tasks](../frontend/app/src/tasks/) |
| Tagi | [tasks](../backend/tasks/) | [tags](../frontend/app/src/tags/) |
| Dla ciebie, Pulpity i Filtry | [dashboard](../backend/dashboard/) | [dashboard](../frontend/app/src/dashboard/), [pulpits](../frontend/app/src/pulpits/) i [filters](../frontend/app/src/filters/) |
| Kalendarz | [planner](../backend/planner/) | [calendar](../frontend/app/src/calendar/) |
| Dysk i Dokumenty | [documents](../backend/documents/) | [documents](../frontend/app/src/documents/) i [board](../frontend/board/) |
| Nawigacja i wspólne komponenty | [core](../backend/core/) | [shell](../frontend/app/src/shell/) i [shared](../frontend/app/src/shared/) |

Przy zmianie zachowania zaktualizuj właściwy przewodnik.
[Kontrola dokumentacji](DEVELOPMENT.md#dokumentacja) obejmuje też odsyłacze i indeks kodu.
