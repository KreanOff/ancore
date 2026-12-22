# Filtry zadań

[Dokumentacja](README.md) · [Przestrzenie](SPACES.md) · [Role i udostępnianie](TEAMWORK.md#role-filtrów)

Filtr zapisuje warunki wyszukiwania. Przy każdym otwarciu Ancore ponownie
wyszukuje zadania i podzadania w bieżącym Workspace. Ten sam filtr może
pokazać dwóm osobom różne wyniki, zależnie od ich uprawnień i warunków
takich jak „Przypisane do mnie”.

## Przykład dla zespołu

Chcesz, żeby na porannym spotkaniu zespół widział pilne zadania bez wykonawcy.

1. Otwórz **Filtry → Wszystkie zadania**. Z katalogu Filtrów możesz też
   wybrać **Nowe wyszukiwanie**.
2. W **Filtruj** ustaw **Priorytet → Pilny** oraz **Wykonawca → Nieprzypisane**.
   Zostaw pole Przestrzeń puste, jeśli interesuje Cię cały dostępny zakres.
   Sprawdź wyniki i w razie potrzeby wybierz **Sortuj → Termin**.
3. Kliknij **Utwórz filtr**. Nadaj mu nazwę „Pilne bez wykonawcy”, sprawdź
   proponowany klucz `PBW` i wybierz **Prywatny — wybrane osoby**.
   Po zapisie Ancore otworzy wyniki i oznaczy filtr Twoją gwiazdką.
4. Wybierz **Edytuj filtr → Udostępnienia → Dodaj osoby** i nadaj
   uczestnikom rolę obserwatora. Jeśli filtr ma być dostępny dla wszystkich,
   jako właściciel wybierz w ustawieniach **Cały Workspace**.
5. Przypisz osobę do jednego z zadań i otwórz filtr ponownie.
   To zadanie zniknie z wyników. Pozostanie w swojej Przestrzeni.

## Wyszukiwanie i zapis

| Co chcesz osiągnąć | Jak to zrobić |
| --- | --- |
| Połączyć kryteria | W **Filtruj** wybierz Przestrzeń, typ zgłoszenia, status, priorytet, wykonawcę lub tagi. Wiele wartości tego samego pola łączy „LUB”, a różne pola łączy „I”. |
| Znaleźć tekst | **Szukaj zadań** sprawdza tytuł, opis i klucz. Fraza może mieć do 120 znaków. |
| Zawęzić zapisany filtr na chwilę | Użyj statusu, frazy i sortowania na pasku wyników. Te kontrolki nie zmieniają zapisanej definicji. |
| Określić warunki na stałe | Właściciel lub administrator wybiera **Edytuj filtr** w nagłówku albo **Ustawienia Ancore → Filtry**. W formularzu **Dodaj warunek** pozwala wybrać pole, operator, wartość i spójnik. „I” ma pierwszeństwo przed „LUB”. |
| Zapisać zmienioną definicję z wyników | Gdy adres zawiera zmienione, poprawne warunki, pojawia się „Zmienione warunki”. **Zapisz** jest dostępne właścicielowi, administratorowi i członkowi filtra. |
| Wrócić do filtra | W menu **Filtry** gwiazdki mają pierwszeństwo przed ostatnio odwiedzonymi filtrami. Łącznie widać do sześciu skrótów. Użyj **Więcej filtrów**, żeby odszukać pozostałe. |

Gdy kilka Przestrzeni używa tego samego klucza etapu, pole „Status” pokazuje
nazwę i kolor z pierwszej alfabetycznie spośród wybranych Przestrzeni z tym
etapem. Jeśli żadna z nich go nie zawiera lub nic nie wybrano, pole korzysta
z pierwszej widocznej Przestrzeni z tym etapem. W wynikach każde zadanie
zachowuje kolor etapu ze swojej Przestrzeni.

Lista grupuje wczytane zadania według statusu. Sortowanie wpływa na kolejność
wewnątrz grup. Strona pokazuje do 50 wyników łącznie we wszystkich grupach.
Zmiana strony czyści zaznaczenia. Zmiana kryteriów otwiera pierwszą stronę.
Zaznaczenie jednego zadania, do którego masz prawo zapisu, pozwala je
edytować lub usunąć.

> [!NOTE]
> Usunięcie filtra w katalogu kasuje definicję i jej gwiazdki.
> Usunięcie zadania na liście wyników usuwa zadanie razem z podzadaniami.

Nowy klucz filtra ma od jednej do pięciu wielkich liter A–Z,
jest krótszy od nazwy i unikalny wśród filtrów tego Workspace.
Adres używa stałego identyfikatora, więc zmiana klucza zachowuje link.
Przy zmianie udostępnień Ancore aktualizuje rewizję filtra. Jeśli druga osoba
zapisała coś wcześniej, otwórz aktualny filtr i ponów swoje zmiany.

## Przykłady zapytań

Edytor w interfejsie używa wierszy z warunkami. Poniższe przykłady pokazują
format zapisanej definicji i parametru `jql` w adresie wyników. To ograniczony
podzbiór składni inspirowanej JQL. Wartość parametru w URL należy zakodować,
np. `/filters/search/?jql=assignee%20IS%20EMPTY`.

| Wynik | Warunek |
| --- | --- |
| Pilne bez wykonawcy, najbliższy termin najpierw | `priority = urgent AND assignee IS EMPTY ORDER BY due ASC` |
| Moje zadania po terminie, bez rozwiązanych i zamkniętych | `assignee = currentUser() AND due < startOfDay() AND category NOT IN (resolved, closed)` |
| Wysoki albo pilny priorytet w Przestrzeni APP | `space = APP AND priority IN (high, urgent)` |
| Zadania mające oba tagi | `tag = Frontend AND tag = Premiera` |
| Fragment tekstu i jeden z dwóch warunków | `text ~ "logowanie" AND (assignee IS EMPTY OR priority = high)` |
| Utworzone przez ostatnie siedem dni | `created >= -7d ORDER BY created DESC` |
| Bez priorytetu, ze wskazanym kluczem podzadania | `priority = none AND key = APP-7-16` |

### Pola i wartości

| Pole | Znaczenie |
| --- | --- |
| `space` | ID, nazwa, aktualny lub wcześniejszy klucz Przestrzeni |
| `status`, `type` | Klucz lub nazwa stanu procesu i typu zgłoszenia w konfiguracji Przestrzeni |
| `category` | Wspólna kategoria **statusu** z wartościami `new`, `in_progress`, `resolved`, `closed`, `reopened`. Pole jest odrębne od kategorii zadania w ustawieniach Przestrzeni. |
| `priority` | `none`, `low`, `medium`, `high`, `urgent` |
| `assignee`, `reporter` | Wykonawca lub autor wskazany przez ID, nazwę użytkownika, e-mail lub `currentUser()`. Funkcja zwraca osobę otwierającą filtr. |
| `tag`, `sprint` | ID albo nazwa tagu lub sprintu |
| `key` | Klucz zadania lub podzadania. Wyszukiwanie uwzględnia też wcześniejszy klucz podzadania. |
| `text` | Przy `~` szuka fragmentu tytułu, opisu lub klucza. Przy `=` porównuje cały tytuł. |
| `due`, `created` | Termin lub czas utworzenia. Dzień ISO, np. `"2026-12-19"`, data z godziną, czas względny lub `startOfDay()`. |

Akceptowane są aliasy `project` dla `space`, `issuetype` i `work_type` dla
`type`, `labels` i `tags` dla `tag`, `summary` dla `text`, `duedate` dla
`due` i `statuscategory` dla `category`. Pola i słowa składni można
zapisywać małymi lub wielkimi literami. Wartości zawierające spacje albo
słowa zastrzeżone ujmuj w cudzysłów.

### Operatory, daty i kolejność

- Najpierw działa `NOT`, potem `AND`, na końcu `OR`. Nawiasy zmieniają
  kolejność. Dla pól wyboru używaj `=`, `!=`, `IN`, `NOT IN`.
  Dla tekstu i klucza dostępne są także `~` i `!~`.
- `IS EMPTY` i `IS NOT EMPTY` obsługują wykonawcę, autora, tag, sprint i daty.
  `assignee != currentUser()` pomija zadania bez wykonawcy. Jeśli też chcesz
  je zobaczyć, dodaj `OR assignee IS EMPTY`.
- Daty obsługują `=`, `!=`, `<`, `<=`, `>`, `>=`. Dzień bez godziny obejmuje
  całą dobę w strefie aplikacji. `startOfDay()` to początek dzisiejszego dnia.
  `-30m`, `-2h`, `-7d` i `+1w` liczą czas od chwili wykonania zapytania.
- Domyślna kolejność to `ORDER BY created DESC`. Dozwolone są `created`,
  `due`, `key`, `priority`, `summary` i `status`. Po nazwie pola możesz podać
  `ASC` lub `DESC`. Bez kierunku obowiązuje `ASC`. Sortowanie kluczy uwzględnia
  Przestrzeń i numer zadania, priorytetów ich rangę, a puste wartości są na końcu.

## Gdy wynik jest pusty

1. Sprawdź aktywny Workspace i usuń dodatkowe zawężenia z paska. Jeśli
   odbiorca widzi mniej zadań, porównaj [dostęp do Przestrzeni i prywatnych
   rodziców](TEAMWORK.md#prywatne-zadania-i-podzadania).
2. Jeśli pojawia się komunikat o składni, przejrzyj operatory, listy i nawiasy.
   Błąd daje pusty wynik i blokuje zapis błędnego zapytania. Dawne pole
   `team` wymaga usunięcia z warunków.
3. Edytor wierszy zachowuje złożone definicje, których nie umie odwzorować
   bez zmiany znaczenia. Można wtedy zmienić metadane. Aby zastąpić warunki,
   otwórz wyniki z pustym parametrem `?jql=` i zapisz nową definicję tylko
   wtedy, gdy chcesz zastąpić poprzednią. Puste warunki zwracają wszystkie
   dostępne zadania.

Parser przyjmuje do 4000 znaków i 600 tokenów. Limit głębokości to 20,
lista `IN` mieści 100 wartości, a sortowanie do sześciu pól.

## Implementacja i weryfikacja

[Rozkład adresów](../backend/dashboard/filter_urls.py) działa pod `/filters/`
oraz `/workplaces/<slug>/filters/`. Katalog obsługuje wyszukiwanie nazw
i opisów przez `q`, widoczność przez `filter_visibility` oraz okno wyników
przez `limit`. `search/` otwiera wyszukiwanie, `<pk>/` zapisany filtr,
a `<pk>/save/`, `favorite/` i `delete/` przyjmują POST.
`manage/` przekierowuje do katalogu. Ustawienia są pod
`/workplaces/<slug>/settings/?section=filters&filter=<pk>`.

[Widoki](../backend/dashboard/filter_views.py) pobierają definicję przez
[visible_filters](../backend/dashboard/filters.py) i oddzielnie wyliczają
dostępne zadania przez [visible_items](../backend/spaces/services.py).
[Parser i kompilator](../backend/dashboard/filter_search.py) budują warunki
Django ORM z listy obsługiwanych pól. [Formularze](../backend/dashboard/filter_forms.py)
i [edytor warunków](../frontend/app/src/filters/RuleBuilder.tsx) korzystają
ze [schematu odpowiedzi](../backend/dashboard/filter_frontend.py).
Zapis warunków sprawdza rewizję pod blokadą wiersza. Konflikt w `save/`
zwraca HTTP 409.

Scenariusze do sprawdzenia opisują testy
[wyszukiwania](../backend/dashboard/test_filters.py) i
[udostępniania](../backend/dashboard/test_filter_sharing.py).
