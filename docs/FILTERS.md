# Filtry zadań

Moduł Filtry udostępnia wyszukiwanie bieżących zadań Przestrzeni, zapisane
definicje wyszukiwania, osobiste ulubione i udostępnianie. Wykorzystuje istniejący
układ aplikacji, listy zadań, kontrolki wyboru i modale. Wyszukiwanie globalne
w nagłówku nadal służy do wyszukiwania różnych rodzajów obiektów.

## Przepływ użytkownika

„Wszystkie zadania” w menu Filtrów otwiera listę zadań dostępnych w bieżącym
Workspace. Domyślnie lista nie ma aktywnych filtrów.
Menu „Filtruj” zawiera pola Przestrzeń, Typ zgłoszenia,
Status, Priorytet, Wykonawca i Tagi. Wiele wartości jednego pola łączy się
alternatywą, a różne pola koniunkcją. Wykonawca ma dodatkowe wartości
„Przypisane do mnie” i „Nieprzypisane”. „Szukaj” stosuje wybrane kryteria.

Na liście filtrów „Nowe wyszukiwanie” znajduje się po prawej stronie paska
z filtrami i sortowaniem. W wynikach w tym miejscu można utworzyć filtr
lub zapisać zmiany we własnym filtrze.
„Sortuj” zmienia kolejność, zachowując kryteria.
Pole „Szukaj zadań” zawęża wyniki według tytułu, opisu lub klucza.
Licznik przy „Filtruj” pokazuje liczbę aktywnych pól, a liczba wyników jest
w tym samym pasku.

W zapisanym filtrze pasek zaczyna się od licznika zadań i widoczności,
a dalej są filtr statusu, „Sortuj” i „Szukaj zadań”.
Wyszukiwanie zawęża wynik zapisanych warunków, również przy złożonej definicji.
Sortowanie zmienia kolejność w bieżącym widoku. Opcja „Domyślnie” przywraca
kolejność z definicji. Warunki zmienia się na stronie otwieranej przez „⋯” → „Edytuj filtr”.

Nazwa „Wszystkie zadania” oznacza bieżący widok `/filters/search/`.
Dawne `/spaces/items/` i scoped odpowiednik przekierowują do niego, przenosząc
tekst, typ zgłoszenia, przypisanie do mnie i numer strony. Wyniki ponownie
sprawdzają bieżące ACL. Dawne osobiste skróty `tasks-all` są ukryte.
Wyszukiwanie globalne kieruje „Wszystkie zadania” i „Moje zadania” do Filtrów.

Wyniki używają tej samej listy co zadania Przestrzeni: kolorowych,
zwijanych grup statusów i wierszy z checkboxem, priorytetem, statusem,
kluczem, tytułem, typem oraz licznikami tagów i załączników. Dotyczy to
także zapisanych filtrów. Grupy i ich liczniki obejmują wczytane okno;
sortowanie ustala kolejność zadań wewnątrz grup. „Pokaż więcej” rozszerza
całe wyszukiwanie o 20 zadań, zachowując wcześniejsze wiersze i zaznaczenia.
Zaznaczenie przełącza pasek na licznik i akcje edycji oraz usunięcia.
Akcje działają dla jednego zadania, które użytkownik może edytować.

Gdy warunki niezapisanego wyszukiwania wykraczają poza możliwości menu
„Filtruj”, widok zachowuje wyrażenie i pozwala zawęzić jego wyniki według statusu
lub frazy. „Wyczyść filtry” otwiera listę z pustymi kryteriami.
Zmiana warunków, frazy lub sortowania
resetuje limit do pierwszych 20 wyników. Błędne
warunki pokazują komunikat oraz pusty wynik i blokują zapis definicji.

W niezapisanym wyszukiwaniu „Utwórz filtr” otwiera okno o tej samej nazwie
z polami nazwy, opisu i widoczności. Przycisk od razu uwzględnia wpisaną
frazę, również przed naciśnięciem Enter lub zakończeniem wyszukiwania.
Okno korzysta z warunków zatwierdzonych w odpowiedzi serwera.
Po zapisaniu filtr automatycznie trafia
do ulubionych twórcy.
W formularzu tworzenia i edycji każdy warunek, który można odwzorować w edytorze,
składa się z pola, operatora i wartości. „Dodaj warunek” dodaje wiersz
ze spójnikiem „I” lub „LUB”. „I” ma pierwszeństwo przed „LUB”.
„Zapisz” zatwierdza warunki. Jeżeli starsza definicja wykracza poza możliwości
edytora wierszy, formularz informuje o tym i zachowuje jej warunki przy zapisie.
Przy zapisanym filtrze „Zapisz” aktualizuje zmienione warunki. Pozycja
„Edytuj filtr” w menu „⋯” otwiera ustawienia nazwy, klucza, opisu i udostępniania. „Wyczyść”
zmienia bieżące wyszukiwanie. Zapisana definicja zmienia się po użyciu „Zapisz”.
Wyniki są odczytywane na nowo przy każdym otwarciu filtra.

Tworzenie filtra używa wspólnego dużego okna z nazwą, kluczem, opisem, warunkami
i widocznością „Prywatny — wybrane osoby” lub „Cały Workspace”.
„Ustawienia Ancore → Filtry” pokazują zapisane filtry bieżącego Workspace,
którymi użytkownik może zarządzać. Kolumna „Klucz” obok nazwy pokazuje skrót
podpowiadany z nazwy przy tworzeniu, np. `PT` dla „Plan tygodnia”. Klucz ma 1–5
wielkich liter A–Z, jest krótszy od nowej nazwy i jest unikalny wśród filtrów
Workspace. Właściciel i administrator mogą zmienić klucz w ustawieniach.
Dotychczasowe adresy filtra używają jego stałego identyfikatora. Nazwa otwiera ustawienia.
Do tego samego ekranu prowadzą akcje w wynikach i w górnym menu „Filtry”.
Menu ustawień filtra zawiera „Wróć”, „Ustawienia”, „Udostępnienia” i „Linki do dołączenia”.
Udostępnienia korzystają z tabeli i okna „Dodaj osoby” znanych z Workspace.
Zaznaczenie wiersza udostępnia zmianę roli i odebranie dostępu zgodnie z rolą
zarządzającego. Wiersz właściciela jest chroniony. Przy widoczności „Cały
Workspace” tabela pokazuje dostęp odziedziczony.
Przy prywatnej widoczności „Linki do dołączenia” pozwalają tworzyć i unieważniać
linki z rolą członka lub obserwatora, limitem użyć i terminem ważności. Link
pozwala aktywnej osobie z Workspace dołączyć do filtra. Zmiana widoczności
na „Cały Workspace” unieważnia jego dotychczasowe linki.

Zapis nowego filtra zamyka okno i otwiera jego wyniki lub przywraca katalog
przy wejściu przez starszy adres zarządzania. Zapis ustawień pozostawia
użytkownika na stronie. Udostępnienia zapisują się od razu i aktualizują rewizję
filtra. Starszy szkic po zewnętrznej edycji nadal jest odrzucany. Błędy skupiają
pole, a przejście do innej strony z niezapisanymi zmianami wymaga potwierdzenia.
„Wróć” i „Anuluj” prowadzą do kategorii Filtry w centrum Ustawień. Wejście
z przefiltrowanego katalogu ustawień zachowuje wyszukiwanie, sortowanie,
filtry i liczbę wczytanych wyników. „Wróć” zachowuje ten sam stan po przejściu
do „Udostępnień” lub „Linków do dołączenia” oraz po zapisaniu w nich zmian.

Katalog „Filtry” domyślnie pokazuje wszystkie dostępne filtry na jednej liście
z filtrem widoczności, sortowaniem, wyszukiwaniem nazw i opisów oraz
doładowywaniem po 20 definicji.
Osobistą gwiazdkę można zmienić w górnym menu „Filtry”.
Stare linki z `?tab=favorites`, `?tab=mine` lub `?tab=shared` nadal zawężają wyniki.
Stare zwykłe i scoped adresy `/filters/manage/` przekierowują do katalogu z
`?tab=mine`. Zachowują prawidłowy parametr `tab`, wyszukiwanie i numer strony.
Dawne parametry widoczności i gwiazdki są ignorowane. Bieżący filtr widoczności
używa `filter_visibility`. API strony oraz nawigacji
zwracają ten sam docelowy adres.
Starszy `manage/new/` nadal otwiera formularz tworzenia. Bezpośrednie wejścia
na starsze adresy edycji kierują do centrum Ustawień z kontrolą roli i Workspace.
Adres `return_to`
prowadzący do wycofanego katalogu jest normalizowany również przy gwiazdce
oraz usuwaniu. Pozostałe zabezpieczenia lokalnego przekierowania są zachowane.
Katalog pokazuje nazwę, twórcę, widoczność i opis. Zaznaczenie wiersza
udostępnia edycję i usunięcie zgodnie z uprawnieniami.
Nazwa otwiera wyniki, a menu „⋯” w ich nagłówku udostępnia akcję „Edytuj filtr”.
Menu „Filtry” na górnym pasku zawiera sekcje „Oznaczone gwiazdką” i „Ostatnie”
oraz panel „Więcej filtrów”. Osoby z prawem tworzenia mogą wybrać „Utwórz filtr”,
aby otworzyć formularz nad bieżącą stroną. Skrót „Wszystkie zadania” prowadzi
do listy zadań.
Skróty mają wspólny limit sześciu pozycji; ulubione mają pierwszeństwo.
Ostatnie są układane według osobistych odwiedzin w aktywnym Workspace,
następnie według daty utworzenia. Wiersze pozwalają zmienić gwiazdkę
oraz otworzyć ustawienia filtra zgodnie z rolą. Operacja gwiazdki zachowuje
bieżący ekran, także poza modułem Filtry. „Więcej filtrów” korzysta ze wspólnego panelu
wyszukiwania Przestrzeni i prowadzi do wszystkich dostępnych definicji.
W katalogu, menu i wynikach wyszukiwania każdemu zapisanemu filtrowi
towarzyszy ikona lejka. Jej kolor można wybrać przy tworzeniu filtra
i w jego ustawieniach.
Usunięcie filtra usuwa jego definicję i ulubione, zachowując zadania.

## Dostęp i dane

[SavedTaskFilter](../backend/dashboard/models.py) zapisuje właściciela Workspace,
aktywny Workspace, faktycznego twórcę, nazwę, klucz, kolor ikony, opis, zapytanie, widoczność,
odbiorców, ulubione, rewizję i daty. Widoczność może być prywatna,
dla wybranych aktywnych osób Workspace albo dla całego Workspace.
Role `SavedTaskFilterMembership` są niezależne od roli Workspace.
Właściciel (`created_by`) zarządza wszystkim, widocznością i usunięciem.
Administrator zmienia ustawienia i zarządza członkami/obserwatorami;
nie zmienia właściciela, administratorów ani widoczności i nie usuwa filtra.
Członek może zapisywać warunki przez „Zapisz” w wynikach. Obserwator oraz
pozostali odbiorcy widoczności Workspace korzystają z filtra w trybie odczytu.
Każdy dostępny odbiorca może używać osobistej gwiazdki.
Usunięcie lub wyłączenie członkostwa Workspace usuwa udostępnione role.
Migracja `dashboard.0006_saved_filter_membership_roles` zachowuje dotychczasową
tabelę M2M i odbiorców, nadając im rolę obserwatora; dawna data pozostaje nieznana.

Definicje są ograniczone przez właściciela i aktywny Workspace.
Udostępnienie definicji nie przyznaje dostępu do zadań. Wynik zawsze zaczyna
się od istniejącego zakresu spaces.services.visible_items, obejmującego
aktualne ACL Przestrzeni, zadań i prywatnych rodziców. Cofnięcie dostępu do
filtra usuwa go także z widocznej listy ulubionych. Funkcja currentUser()
oznacza oglądającego, również przy filtrze utworzonym przez inną osobę.

Zapisy korzystają z POST, CSRF, transakcji i blokady wiersza. Rewizja wykrywa
równoczesną edycję: starszy formularz nie nadpisuje nowej definicji.
Zapytania kompilowane są do Django ORM; użytkownik nie podaje ścieżek ORM
ani surowego SQL. Historyczne Tasks i Kanban nie uczestniczą w wynikach.

## Format definicji i starsze odnośniki

Definicje są zapisywane i odczytywane w formacie inspirowanym JQL.
Parametr `jql` w istniejących odnośnikach nadal określa warunki wyników.
Parametr `mode` jest ignorowany. Nazwy pól i słowa kluczowe są nieczułe
na wielkość liter. Parser obsługuje nawiasy oraz AND, OR, NOT
z kolejnością NOT, AND, OR.

| Pole | Wartości |
| --- | --- |
| space (alias project) | identyfikator, klucz lub nazwa dostępnej Przestrzeni |
| status | kod lub nazwa statusu ze słownika Przestrzeni |
| priority | lowest, low, medium, high, urgent lub polska etykieta |
| type (issuetype, work_type) | kod lub nazwa typu ze słownika Przestrzeni |
| assignee, reporter | identyfikator, e-mail albo currentUser() |
| tag (labels, tags) | identyfikator lub nazwa tagu Przestrzeni |
| key | klucz zadania, np. `KK-10`, lub podzadania, np. `KK-10-16` |
| text (summary) | fragment tytułu, opisu lub klucza (operator ~) |
| due (duedate), created | dzień ISO, względny czas albo startOfDay() |
| sprint | identyfikator lub nazwa |
| category (statuscategory) | new, in_progress, resolved, closed, reopened |

Warunki klucza i wyszukiwanie tekstowe rozpoznają również wcześniejszy
klucz podzadania zapisany podczas migracji. Zapisane filtry z dawnym
kluczem nadal zwracają podzadanie, a wynik pokazuje aktualny klucz.

Zapisany filtr z warunkiem `team` zachowuje definicję. Silnik wyświetla
błąd i zwraca pusty wynik. Osoba z prawem edycji warunków może użyć
„Wyczyść filtry”, ustawić nowe kryteria i zapisać je jako definicję filtra.

Pola wyboru obsługują =, !=, IN i NOT IN. Dla `text` operatory ~ i !~
sprawdzają tytuł, opis i klucz, a = i != porównują cały tytuł. Daty
obsługują również <, <=, > i >=. IS EMPTY oraz IS NOT EMPTY są dostępne
dla pól dopuszczających brak wartości. Negatywne porównanie relacji lub daty
nie dopasowuje braku wartości; należy uwzględnić go jawnie przez IS EMPTY.
Wartości ze spacjami zamyka się w cudzysłowie; podwójny cudzysłów i ukośnik
można zapisać według reguł JSON.

~~~text
assignee = currentUser() AND category != closed ORDER BY priority DESC
space = PRO AND priority IN (high, urgent)
tag = Frontend AND tag = Pilne
(status = new OR assignee IS EMPTY) AND text ~ "logowanie"
due <= "2026-10-10" AND due IS NOT EMPTY
created >= -7d ORDER BY created DESC
~~~

Dzień ISO obejmuje cały dzień w strefie czasowej aplikacji. Wartość względna,
np. -7d, -2h, -1w albo -30m, jest liczona przy wykonaniu zapytania.
startOfDay() oznacza początek bieżącego dnia. ORDER BY obsługuje created,
due, key, priority, summary i status oraz ASC/DESC. Priorytet sortuje
według znaczenia, klucz według Przestrzeni i numeru, a puste wartości
trafiają na koniec; klucz bazy rozstrzyga remisy.

Parser ogranicza długość do 4000 znaków, liczbę tokenów do 600, zagnieżdżenie
do 20, listę IN do 100 wartości i sortowanie do 6 pól. Wyniki używają
wspólnego przycisku „Pokaż więcej” i parametru `limit`, po 20 zadań na odczyt. Nie ma pełnej zgodności JQL, wtyczek funkcji,
subskrypcji e-mail, harmonogramu wykonywania ani filtrowania historycznych modeli.

## Routing i implementacja

Adresy zwykłe i scoped są równoważne:

- /filters/ — katalog definicji;
- /filters/manage/ — przekierowanie do katalogu;
- /filters/manage/new/ — starszy adres tworzenia nad katalogiem filtrów;
- /filters/search/ — niezapisane wyszukiwanie;
- /filters/lookup/ — wyszukiwanie definicji dla panelu menu (JSON);
- /filters/new/ — utworzenie;
- /filters/<pk>/ — wynik zapisanej definicji;
- /workplaces/<slug>/settings/?section=filters — katalog ustawień filtrów;
- /workplaces/<slug>/settings/?section=filters&filter=<pk>#main — ustawienia wybranego filtra i wejścia do wspólnych ekranów udostępnień oraz linków;
- /workplaces/<slug>/sharing/filters/<pk>/members/ i links/ — wspólna tabela udostępnień i zarządzanie linkami do dołączenia;
- /filters/<pk>/edit/ i /filters/manage/<pk>/edit/ — przekierowania zgodności dla odczytu oraz dotychczasowe adresy zapisu;
- /filters/<pk>/team/ i team/candidates/ — dotychczasowe endpointy tabeli, udostępniania, ról i pickera;
- /filters/<pk>/save/, favorite/, delete/ — akcje POST;
- /workplaces/<slug>/filters/... — wariant aktywnego Workspace.

Źródła: [routing](../backend/dashboard/filter_urls.py),
[widoki](../backend/dashboard/filter_views.py), [zakres definicji](../backend/dashboard/filters.py),
[formularze](../backend/dashboard/filter_forms.py),
[parser i kompilator](../backend/dashboard/filter_search.py),
[szablony](../backend/dashboard/templates/dashboard/filters),
[JS](../static/js/task-filters.js), [CSS](../static/css/components/task-filters.css),
[menu kolekcji](../frontend/app/src/shell/Collections.tsx),
[testy](../backend/dashboard/test_filters.py).

Ekrany katalogu, wyników i ustawień oraz okno tworzenia renderują
[komponenty React](../frontend/app/src/filters/) i
[jawny serializer](../backend/dashboard/filter_frontend.py). JSON API deleguje zapis
do tych samych widoków i formularzy, zachowując ACL, rewizje i transakcje.
`task-filters.js` pozostaje obsługą zgodności szablonów i pomija korzeń Reacta.
Górne menu i wyszukiwanie kolekcji obsługuje trwała powłoka React.
Budowanie oraz granice migracji: [FRONTEND.md](FRONTEND.md).

Schemat tworzą [migracje początkowe](../backend/dashboard/migrations/0001_initial.py).
Wymagają pustej bazy; [zasady uruchomienia](DATABASE.md).
Przed uruchomieniem kodu na innym środowisku należy wykonać manage.py migrate.
