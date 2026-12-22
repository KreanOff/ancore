# Przestrzenie

## Tablica procesu i etapowe przejścia

„Proces pracy” w ustawieniach Przestrzeni ma podzakładki „Stany” i „Mapa”,
na takim samym poziomym pasku jak widoki Przestrzeni. Domyślnie otwiera „Stany”.
„Stany” pokazują listę z akcjami „Dodaj stan”, „Edytuj” i „Usuń”.
„Zapisz” i „Anuluj” dla całego procesu pozostają w zakładce „Mapa”;
lista przypomina o tym przy niezapisanych zmianach.
Edycja wymaga jednego zaznaczonego wiersza lub kliknięcia nazwy;
usuwanie obejmuje zaznaczone stany. Lista i mapa korzystają z jednego szkicu
oraz historii zmian; przełączenie podzakładki niczego nie zapisuje ani nie odrzuca.
Wybór podzakładki pozostaje po zapisie i przy zmianie sekcji ustawień.
Jest lokalny dla bieżącej strony React i nie zmienia adresu.

„Mapa” pokazuje etapy i kierunki przejść na całej szerokości edytora.
Flaga oznacza początek procesu. Wybierz kartę, żeby podświetlić jej
połączenia. Ołówek na wybranej karcie, podwójne kliknięcie lub Enter
otwiera formularz edycji. Karty można
przesuwać wskaźnikiem albo Alt + strzałkami, również w lewo i w górę
od początku układu. „Dodaj pierwszy etap” jest dostępne wyłącznie na pustej
mapie; nie ma głównego przycisku „Dodaj etap”. Nowy etap pojawia się w środku
widoku z chwili otwarcia formularza i otrzymuje unikalny klucz z nazwy;
zmiana nazwy istniejącego etapu zachowuje jego klucz. Pole „Klucz” jest widoczne
i edytowalne; ręczna edycja zatrzymuje generowanie z nazwy. Klucza używanego
przez zadania nie można zmienić. Zmiana nieużywanego klucza w React aktualizuje
odwołania przejść w lokalnym szkicu.

Formularz etapu zawiera nazwę, opis zasad wejścia i wyjścia, klucz, limit WIP
oraz ikonę z osobnego katalogu 50 symboli statusów (`STATUS_ICON_CHOICES`).
Menu wyboru w React pokazuje wyszukiwarkę i siatkę ikon. Ikona jest opcjonalna,
zapisywana w JSON konfiguracji i wyświetlana na mapie oraz liście stanów.
Pusta wartość ikony oznacza symbol kategorii. Pominięcie pola przez starszego
klienta zachowuje ikonę; jawne wyczyszczenie przywraca domyślną.
Wcześniej zapisana ikona z katalogu typów zgłoszeń może pozostać na swoim
etapie, ale nie jest proponowana ani akceptowana jako nowy wybór innych etapów.
Stan zadania i etap przepływu pozostają ukryte w formularzu, z zachowaniem
zapisanych wartości. Nowy etap otrzymuje `in_progress`/`active`.
WIP dla kolejki i zakończenia jest tylko do odczytu; istniejąca walidacja
pracy w toku, zakończenia i przejść pozostaje aktywna.

Przeciąganie tła przesuwa mapę. Spacja z przeciągnięciem lub środkowy
przycisk myszy pozwalają przesuwać widok także nad kartami. Kółko myszy
przybliża i oddala względem punktu pod kursorem; Shift z kółkiem przesuwa
widok poziomo. Na ekranie dotykowym jeden palec przesuwa tło, a dwa
przesuwają i skalują widok. Przy fokusie na mapie strzałki przesuwają widok,
`+`/`−` zmieniają skalę, `0` przywraca 100%, a Home dopasowuje mapę.
Escape anuluje bieżący gest. Przesunięcie widoku i jego skala
są lokalnym stanem interfejsu: nie tworzą niezapisanych zmian,
nie należą do historii szkicu i nie są zapisywane z procesem.

Jeśli widok całego diagramu wymagałby skali poniżej 65%, edytor otwiera
mapę przy pierwszym etapie kolejki. W prawym dolnym rogu niepustej mapy
jest minimapa z podglądem etapów, połączeń i ramką widocznego obszaru.
„Dopasuj” pokazuje całość, a kliknięcie wartości procentowej przywraca
skalę 100%. Kliknięcie lub przeciągnięcie
w podglądzie przesuwa widok. Przy fokusie na minimapie strzałki przesuwają
kamerę, a Enter, Spacja lub Home dopasowują cały proces. Escape, anulowanie
wskaźnika lub utrata fokusu okna cofają bieżące przeciągnięcie minimapy.
Przyciski „−” i „+” oraz suwak pod podglądem zmieniają skalę od 1% do 200%;
dopasowanie bardzo rozległej mapy może dać skalę poniżej 1%, którą suwak
również uwzględnia. Na wąskim ekranie minimapa ma mniejszy rozmiar.
Gdy brakuje miejsca w pionie, pozostają kontrolki skali i dopasowania.
Jej użycie zmienia wyłącznie lokalny widok, bez zmiany szkicu i historii.

Przeciągnij „+” z karty na inny etap albo kliknij „+” i wskaż cel na mapie
lub na liście „Wybierz cel”. Lista pomija etap źródłowy i jego istniejące
wyjścia. Escape, „×” lub kliknięcie tła anuluje łączenie. Aby dodać powrót,
połącz te same etapy w odwrotnym kierunku. W jednym rzędzie skróty biegną
dołem, a powroty górą.

Kliknij strzałkę lub wybierz ją klawiszem Tab i naciśnij Enter. Nad mapą
zobaczysz oba końce przejścia i opcję „Usuń przejście”. Przy zaznaczonej
strzałce z fokusem działa też Delete lub Backspace. Usunięcie dotyczy
tylko wskazanego kierunku. Etapy usuwa się w zakładce „Stany”.

„Ułóż etapy” rozmieszcza karty według istniejących przejść, rozdziela
odgałęzienia i dopasowuje widok. Zmienia wyłącznie pozycje w szkicu.
Kolejność kolumn, kierunki przejść i zasady procesu pozostają takie same.
W razie problemów „Uwagi” na pasku pokazują brakujące grupy etapów,
etapy nieosiągalne od początku i ścieżki bez dojścia do zakończenia.
Wybór uwagi dotyczącej karty ustawia ją na środku widoku. Uwagi pomagają
sprawdzić szkic. Serwer nadal weryfikuje zapis i uprawnienia.

„Cofnij” i „Ponów” obejmują ostatnie 50 lokalnych zmian etapów, połączeń
i układu. Skróty Ctrl/⌘+Z, Ctrl/⌘+Shift+Z i Ctrl+Y działają
w edytorze poza polami tekstowymi. „Zapisz” utrwala cały szkic z istniejącą
kontrolą rewizji; „Anuluj” go odrzuca. Zapis i odrzucenie czyszczą historię.
Komunikat wspólnego procesu wskazuje liczbę Przestrzeni objętych zapisem.

Nowe konfiguracje mają przebieg
`new → in_progress → resolved → closed → reopened → in_progress`.
Zapisane wcześniej przejścia nie są automatycznie zastępowane.
Opcjonalne `position: {x, y}` jest zapisane przy statusie w JSON
konfiguracji. Każda współrzędna jest liczbą całkowitą od −1 000 000
do 1 000 000. Rozszerzenie zakresu zachowuje istniejące położenia i nie
wymaga migracji bazy.

Szczegóły zadania pokazują bieżący potwierdzony etap we właściwościach.
Na górze prawego panelu, nad widocznością, są pełnej szerokości przyciski
z ikoną i nazwą stanu docelowego wyłącznie dla `WorkItem.transitions` (etykieta
dostępności: „Przejdź do: …”). Tła mają kolory docelowych etapów z listy „Stany”
w ustawieniach przepływu. Brak wyjść pokazuje „Brak dalszych przejść”,
a obserwator widzi sam etap. Akcje zachowują wspólny zapis, historię,
zakończenie, WIP i kontrolę nieaktualnego stanu. `WorkItem.save()` domyślnie
sprawdza dozwolone przejścia. Wyjątkiem jest wybór etapu na stronie
[edycji zadania](#pełne-szczegóły-niezależnego-zadania) i w oknie edycji podzadania.
Utworzenie nowej karty bezpośrednio w kolumnie
pozostaje dotychczasową funkcją. Pierwszy render Django zachowuje zakładki,
listę lub karty konfiguracji z formularzami i przyciski przejść zadania.
Parametr `workflow_view=states|map` wybiera podzakładkę natywnego widoku
`configuration/?section=statuses`; brak lub nieznana wartość otwiera „Stany”.
Linki operacji i powrót po zapisie zachowują wybraną podzakładkę.

## Kanban: proces pracy, WIP i blokady

„Proces pracy” w ustawieniach (`#statuses`, również scoped) pozwala zmieniać
nazwy i zasady etapów oraz dodawać dozwolone przejścia. Każdy
status ma etap przepływu `queue`, `active` albo `done`; `closed` odpowiada
wyłącznie `done`. Konfiguracja wymaga każdego etapu, ale nie wszystkich pięciu
kategorii technicznych zadania, więc dopuszcza trzy kolumny. Używanego statusu
nie można usunąć ani zmienić jego kategorii lub etapu. Starsze konfiguracje
interpretują `new` jako kolejkę, `closed` jako koniec i pozostałe jako pracę w toku.
Nowe pola mają zgodne wartości domyślne; zapis samych typów je zachowuje.

Opcjonalny dodatni `wip_limit` dotyczy kolumny etapu `active`. Wspólna walidacja
`spaces/workflow.py`, wywoływana przez `WorkItem.save()` pod blokadą Przestrzeni,
obejmuje zmianę statusu, tworzenie, edycję, podzadania i przyjęcie z backlogu,
również zbiorowe. Limit obejmuje wszystkie nieukończone karty danej kolumny
poza backlogiem, w tym prywatne i zablokowane. Nie zależy od filtrów widoku.
Edycja lub zmiana kolejności już przyjętej karty pozostaje możliwa po obniżeniu
limitu poniżej aktualnej liczby. W tej wersji nie ma obejścia limitu ani limitu
łącznego dla kilku kolumn. Nagłówek tablicy pokazuje liczbę dostępnych zadań
po zastosowaniu filtrów. Tablica pomija wiersz WIP i czas przebywania karty
w etapie. API przekazuje limit i liczbę dostępnych kart przed filtrowaniem.
Serwer może odrzucić ruch mimo niższego widocznego licznika, bez ujawniania
prywatnych kart.

Blokada jest niezależna od statusu. `SpaceTask` przechowuje powód, czas,
autora, opcjonalną osobę odpowiedzialną za usunięcie przeszkody i rewizję
blokady. Osoba odpowiedzialna musi mieć dostęp do zadania; wybór nie nadaje
uprawnień. Operacje `block`/`unblock` zachowują ACL, transakcję i historię.
Obserwator widzi dostępne informacje bez prawa zmiany. Zablokowana karta nadal
zajmuje miejsce w limicie. Filtr blokad działa we wspólnym zakresie zadań.

Zakończonej karty nie można przenieść do backlogu. Zapisy formularzy
i operacji planowania przekazują oczekiwany status i położenie; nieaktualny
stan odrzuca zapis.
Starsze integracje bez tych opcjonalnych pól pozostają kompatybilne. Blokada
korzysta dodatkowo z własnej rewizji. Przeciąganie zachowuje dotychczasową
kontrolę położenia i sąsiadów.

Migracja `spaces.0005_kanban_flow` dodaje nullable `status_entered_at`,
`flow_started_at` i `flow_finished_at` do `WorkItem` oraz pola blokady.
Czasy odzwierciedlają zaobserwowane zdarzenia; istniejącym zadaniom migracja
nie dopisuje wymyślonej daty rozpoczęcia. Planowane `start_at` pozostaje osobne.
Migracja przenosi też dawne zakończone karty z backlogu na tablicę,
zachowując status, kolejność i datę zakończenia.
Historia utworzenia i operacji zawiera snapshot przepływu. Ponowne otwarcie
zachowuje pierwszy zaobserwowany początek i zeruje bieżący koniec; wcześniejsze
zdarzenia pozostają w historii. Raporty nadal mają dotychczasową semantykę
aktualnego stanu — metryki cycle time, SLE i historyczny wykres przepływu
nie są jeszcze częścią interfejsu.

## Raporty przestrzeni

Zakładka `?view=reports` (również scoped) pokazuje tabelę raportów także
w przestrzeni bez zadań. Najpierw widać własne raporty od ostatnio zmienionego,
potem gotowe zestawienia. Są to lista zadań, postęp prac, dzienna aktywność,
obciążenie zespołu, zadania po terminie, rozkład statusów i priorytety.
Scrum dodaje realizację sprintów. Nazwa otwiera podgląd. Przyciski „Excel”
i „CSV” pobierają wszystkie wiersze danego zestawienia. Tabela i podgląd korzystają
ze stronami po 50 wierszy. „Wykresy i szczegóły” pod tabelą rozwijają
dotychczasowe analizy, gdy są dostępne zadania.

„Utwórz raport” zapisuje prywatną definicję `SpaceReport` dla autora w tej
przestrzeni. Można ją edytować i usuwać. Do wyboru jest 13 miar postępu,
terminów, planowania i aktywności. Można też dodać do 20 własnych liczników.
Każdy zlicza zadania spełniające jeden warunek. Przykładowo licznik „Pilne
zgłoszenia” używa pola „Priorytet” i wartości „Pilny”. Dostępne są również
status, typ zgłoszenia, wykonawca, tag, kategoria, grupa oraz warunki
dotyczące blokady, terminu i podzadań. Wystarczy jedna miara lub licznik.
Nazwy statystyk w raporcie muszą być różne. Własny raport zawiera kolumny
„Statystyka”, „Wartość” i „Zakres”.

Zapis obejmuje nazwę, miary, warunki liczników, okres raportu i limit historii.
Bieżący podgląd i pobieranie uwzględniają filtry zakładki i uprawnienia.
Własne liczniki opisują stan bieżący. Aktywność obejmuje czas od początku
bieżącego okresu raportu. Przy raporcie dziennym można wyraźnie zmienić
zakres aktywności w podglądzie i eksporcie przez filtr paska, bez zmiany
zapisanych pomiarów. Pasek udostępnia 2, 7, 14, 30 lub 90 dni. Agregaty
`backend/spaces/reports.py` korzystają z pełnego zakresu `visible_items`,
ograniczonego właścicielem danych Workspace, aktywnym Workspace i dostępem
do zadania oraz wszystkich jego rodziców. Liczniki nie zależą od limitu
wierszy Listy zadań. Zadania główne i dostępne podzadania liczą się osobno.

Stan bieżący obejmuje zakończenie, otwarte zadania, terminy, brak wykonawcy,
punkty i brak estymacji. Rozkłady statusów, priorytetów, obciążenia wykonawców
i sprintów opisują aktualne przypisania. Priorytety dotyczą otwartych zadań.
Lista opóźnień pokazuje dziesięć najstarszych terminów wraz z pełnym licznikiem
i odnośnikami do zadań. Sprinty pokazują obecnie przypisane dostępne zadania
oraz ukończone punkty; nie są historycznym pomiarem zobowiązania sprintu.

Okres zaczyna się o północy pierwszego dnia w strefie aplikacji i kończy
w chwili odczytu. Wykres i tabela pokazują utworzenia oraz ostatnie zakończenia
zadań nadal zamkniętych. Ponowne otwarcie usuwa zadanie z tej liczby; nie jest
to niezmienna historia przejść statusu. Czas pracy obejmuje części wpisów
dziennika pokrywające się z okresem, przycięte do jego granic i chwili odczytu.
Wpisy przez północ są dzielone na lokalne dni, a czas liczony w UTC, również
przy zmianie czasu letniego i zimowego. W obciążeniu jest przypisany do aktualnego
wykonawcy zadania, a nie autora wpisu czasu. Wybór okresu zmienia aktywność,
ale nie ogranicza bieżącego stanu do zadań utworzonych w tym okresie.

Filtry `report_period` i `report_sprint` (wszystkie, bez sprintu, konkretny
sprint) współpracują ze wspólnymi filtrami zadań. Wykonawców wybiera się
w panelu „Filtruj”. Niewłaściwy lub obcy sprint
daje pusty wynik z komunikatem, bez rozszerzenia zakresu. Adresy filtrów
zachowują kontekst Workspace. `report_export=preview`, `report_export=xlsx` i `report_export=csv`
korzystają z tej samej definicji tabeli w [report_catalog.py](../backend/spaces/report_catalog.py).
Parametr `report` oznacza klucz gotowego raportu lub identyfikator własnej
definicji. Pominięcie parametru nadal pobiera listę zadań. Eksport obejmuje
cały przefiltrowany zakres, również powyżej 100 zadań. Plik CSV używa UTF-8
z BOM, separatora średnika i zabezpiecza tekst mogący zostać zinterpretowany
przez arkusz jako formuła.

[Arkusz Excel](../backend/spaces/report_xlsx.py) zawiera nazwę raportu
i przestrzeni, datę pobrania, zakres danych oraz tabelę z wyróżnionym nagłówkiem.
Daty i godziny są zapisane w czasie lokalnym, a liczby i procenty można wykorzystać
w obliczeniach. Tekst użytkownika pozostaje tekstem, również gdy zaczyna się
od znaku równości lub zawiera adres URL. Gdy raport obejmuje liczbę otwartych
i zakończonych zadań, wykres pierścieniowy pokazuje ich udział w całości.
Arkusz dziennej aktywności porównuje utworzenia i zakończenia na wykresie
liniowym. Puste zestawienia zachowują nagłówki. Wydruk mieści się na szerokość
jednej strony A4, a długie tabele powtarzają nagłówki na kolejnych stronach.

### Historia własnych raportów

W formularzu tworzenia i edycji „Okres raportu” określa, jak często zaczyna
się kolejny wynik. W strefie `Europe/Warsaw` dostępne są następujące okresy.

| Ustawienie | Początek kolejnego wyniku |
| --- | --- |
| Dzień (domyślnie) | Codziennie o północy |
| 2, 3, 7, 14 lub 30 dni | Po upływie wybranej liczby dni od zapisu tego ustawienia, cyklicznie |
| Tydzień kalendarzowy | W poniedziałek |
| Miesiąc kalendarzowy | Pierwszego dnia miesiąca |
| Kwartał | 1 stycznia, kwietnia, lipca i października |

„Zachowaj” pozwala pozostawić wszystkie raporty (domyślnie), ostatnie 5,
10, 20, 50 lub 100 albo podać własny limit od 1 do 1000. Limit dotyczy
zapisanych wyników tego raportu, włącznie z bieżącym. Przy limicie 5 tygodni
w pierwszym pomiarze szóstego tygodnia znika najstarszy wynik. Zmniejszenie
limitu usuwa nadmiarowe wyniki przy zapisie. Formularz prosi o potwierdzenie,
jeśli zapis spowoduje utratę istniejących pomiarów. Zwiększenie limitu
nie odtwarza usuniętej historii.

„Historia” przy nazwie raportu pokazuje zachowane wyniki. Dla okresów
wielodniowych bez limitu domyślnie widać ostatnie 20 raportów. Dla dziennych
bez limitu początkowy zakres pochodzi z paska. Można wybrać statystykę
i ostatnie 2, 7, 14, 30 lub 90 dni albo „Własny zakres” do 366 dni włącznie.
Zakres dat filtruje według dnia ostatniego pomiaru w okresie. Wynik obejmuje
cały zarejestrowany okres. Pierwszy i ostatni pomiar wyznaczają zmianę,
a tabela pokazuje różnicę względem poprzedniego okresu. Wykres przerywa linię
przy luce lub zmianie długości okresu. Dla procentu ukończenia różnice podajemy
w punktach procentowych. „Excel” i „CSV” pobierają wybraną serię za cały
wskazany okres. Przy co najmniej dwóch pomiarach XLSX zawiera wykres
liniowy powiązany z wartościami w tabeli. Dla wyników
wielodniowych kolumny „Od” i „Do” wskazują początek okresu i dzień odczytu.
Brak odczytu daje puste pole, a zmierzone zero pozostaje zerem.

Pierwszy pomiar powstaje przy utworzeniu raportu. Dla istniejących raportów
zbieranie zaczyna się przy pierwszym uruchomieniu harmonogramu po migracji.
[Kolektor](../backend/spaces/report_snapshots.py) przelicza wszystkie zadania
widoczne dla autora w danej przestrzeni, niezależnie od filtrów ekranu.
Utworzenia, zakończenia i czas pracy obejmują czas od początku okresu.
Pozostałe miary i własne liczniki opisują stan w chwili pomiaru.

Dla każdego okresu istnieje jeden wynik aktualizowany co godzinę i o 23:59.
Wcześniejsze okresy pozostają bez zmian w granicach limitu. Zmiana miar,
liczników lub okresu odświeża bieżący wynik od razu. Zmiana harmonogramu
w dniu ostatniego pomiaru zastępuje ten wynik. Wcześniejsze zachowują
oryginalne zakresy. Zmiana nazwy lub warunku licznika rozpoczyna
osobną serię, a wcześniejszą można wybrać jako archiwalną. Zmiana samej
nazwy raportu zachowuje ciągłość. Usunięcie raportu usuwa jego pomiary.

[Harmonogram](../backend/spaces/report_scheduler.py) działa, gdy pracuje
serwer Ancore, również przy zamkniętej przeglądarce. Jeśli przez cały okres
serwer był wyłączony lub autor utracił dostęp, w historii zostaje luka.
Aplikacja nie odtwarza brakujących pomiarów z obecnego stanu zadań.

## Strona ustawień przestrzeni

Typy zgłoszeń i stany w tabelach ustawień mają etykiety z ikoną
i kolorem z konfiguracji. W szczegółach zadania oraz podczas edycji zadania
lub podzadania ikona zachowuje kolor etapu. Nazwa i ikona są wyświetlane
bez podświetlenia tła.
W edytorze „Kolor nazwy” pozwala wybrać kolor z palety, wpisać kod HEX lub
przywrócić „Domyślny”. Kolor etapu jest wspólny dla ustawień, mapy procesu, nagłówków Listy zadań
i Tablicy, ikon zadań i przejść, formularzy wyboru statusu, osi czasu,
podsumowania oraz raportów. Etapy z tą samą kategorią stanu mogą mieć różne
kolory. Zapis konfiguracji jest odczytywany przy następnym pobraniu widoku;
nie wymaga aktualizacji rekordów zadań.
Kolor typu pochodzi z konfiguracji Przestrzeni. Etykieta wybranej wartości
w formularzach dodawania i edycji łączy 16% koloru typu z tłem karty
`--card-bg`. Te same proporcje stosują Django i React w ustawieniach.
Na [listach zadań](UI.md#wiersze-zadań) i kartach Tablicy kolor wyróżnia
ikonę typu, a tło etykiety jest przezroczyste. Ikony opcji formularzy oraz
podsumowania używają pełnego koloru typu, niezależnie od wybranego symbolu.
Typ zapisuje się przy zatwierdzeniu formularza; etap pozostaje częścią szkicu
procesu zapisywanego w zakładce „Mapa”. Zmiana koloru nie zmienia stanu zadania,
przejść, WIP ani uprawnień. Własny kolor jest opcjonalnym `color` w JSON
konfiguracji; pusta wartość przywraca dotychczasową paletę typu/stanu.


Kategoria „Przestrzenie” w centrum Ustawień pod
`/workplaces/<slug>/settings/?section=spaces` pokazuje tabelę
wzorowaną na katalogu Workspace. Kolumny obejmują zaznaczenie, nazwę z awatarem,
widoczność („Prywatna” lub „Publiczna”), klucz, opis, rodzaj, szablon i liczbę
widocznych zadań. Serwer ogranicza przestrzenie przez `visible_spaces`,
wyszukuje po nazwie, kluczu i opisie przed podziałem wyników na strony po 50.
Katalog korzysta z aktywnego Workspace i uwzględnia włączenie modułu Przestrzeni;
widok Ogólne centrum Ustawień zawiera tylko skrót do katalogu.
„Edytuj” otwiera ustawienia jednej zaznaczonej przestrzeni, „Usuń” potwierdzenie
jej usunięcia, a „Utwórz przestrzeń” istniejący kreator. Edycja i usuwanie
wymagają prawa zarządzania wybraną przestrzenią, tworzenie zachowuje dostęp
aktywnego właściciela, administratora i członka Workspace. Gość ma tylko odczyt.
Kliknięcie nazwy lub wiersza otwiera ustawienia wybranej przestrzeni pod
`/workplaces/<slug>/settings/?section=spaces&space=<space-slug>` z kontrolą dostępu.
Kreator otwarty z tej kategorii używa `return_to=settings`: anulowanie wraca
do katalogu, a zapis otwiera ustawienia utworzonej przestrzeni. Usunięcie
wymaga przepisania aktualnej nazwy i ponownego sprawdzenia dostępu przy zapisie;
usuwa przestrzeń wraz z jej zadaniami i ich zawartością. Po zatwierdzeniu
wraca do kategorii `?section=spaces` tego Workspace bez filtra i zaznaczenia.
Adres `/space/<slug>/delete/` i jego scoped odpowiednik obsługują GET
formularza oraz POST usunięcia. Operacja ponownie sprawdza włączony moduł,
bieżącą rolę Workspace, widoczność i `manage_space` po zablokowaniu Workspace
i rekordu przestrzeni. Gość nie może odczytać formularza ani go zatwierdzić.
Potwierdzenie nazwy jest sprawdzane ponownie pod blokadą, więc zmiana nazwy
po otwarciu okna zatrzymuje usunięcie. Kaskady obejmują zadania, podzadania,
historię, załączniki, sprinty, tagi, udostępnienia i gadżety oparte na tej
przestrzeni; usuwane są także jej powiązania z pulpitami.
Pozostałe przestrzenie, pulpity i konfiguracje pozostają.
Istniejące sygnały sprzątają awatar i pliki zadań po zatwierdzeniu transakcji.
Z otwartej Przestrzeni prowadzi na tę stronę menu „⋯” w nagłówku. Ustawienia
są też dostępne w menu „Przestrzenie” na górnym pasku.
Nagłówek pokazuje etykietę „Ustawienia przestrzeni” nad nazwą.
Tytuł karty przeglądarki zachowuje format „Ustawienia przestrzeni · nazwa”.
Zakładki procesu „Stany” i „Mapa” zajmują drugi wiersz tego samego nagłówka,
bez separatora między wierszami, z jedną dolną ramką nad treścią.

W górnym menu wybranej przestrzeni „Wróć” prowadzi do katalogu ustawień.
Kolejne pozycje to „Ustawienia”, „Udostępnienia”, „Linki do dołączenia”,
„Typy zgłoszeń”, „Kategorie”, „Grupy” i „Proces pracy”. Na każdym ekranie
menu zachowuje tę kolejność i pokazuje tylko dostępne sekcje. Proces pracy udostępnia
listę stanów i mapę przejść wraz z limitami WIP oraz zasadami kolumn. Pola dodatkowe
pozostają ukryte w ustawieniach, ale działają w zadaniach i konfiguracji.
Sekcje obejmują główny formularz, tabelę członków i listę typów zgłoszeń.
Tabele członków, typów i stanów procesu używają arkusza jak Tagi:
sortowania, filtrów, wyszukiwania oraz zapamiętywanych szerokości kolumn.
Operacje dotyczą już pobranych danych; sortowanie stanów
nie zmienia kolejności procesu. Zmiana wyszukiwania lub filtra czyści zaznaczenie,
a zaznaczenie wszystkich obejmuje tylko widoczne wyniki.
Główny formularz stosuje [wspólny układ ustawień](UI.md#formularze-na-stronach-ustawień).
„Dane podstawowe” obejmują awatar, nazwę, widoczność, klucz przestrzeni,
klucz dysku i opis. Na szerokim ekranie awatar znajduje się po lewej stronie
pól, a w wąskim panelu nad nimi. Sekcja „Konfiguracja przestrzeni” zawiera
rodzaj, szablon, sposób zarządzania i wspólną konfigurację.
Osoby bez prawa zarządzania widzą podsumowanie danych i przycisk „Wróć”.
Wciąż mają dostęp do listy członków. Publiczna przestrzeń pokazuje informację
o dostępie przez Workspace.

Zmiana sekcji zachowuje szkice ustawień i typów. „Zapisz” zapisuje
główne ustawienia i pozostawia użytkownika na stronie. Zmieniona nazwa odświeża
nagłówek i tytuł strony. Przyciski „Anuluj” i „Zapisz” znajdują się po prawej
stronie dolnego paska, który pozostaje widoczny podczas przewijania pól.
W React zapis jest nieaktywny do zmiany danych i podczas wysyłania.
„Typy zgłoszeń” mają pasek działań i odsuniętą od boków
tabelę jak „Udostępnienia”. „Edytuj” obejmuje jeden zaznaczony typ, „Usuń”
wszystkie zaznaczone, a „Dodaj typ” otwiera formularz nowej pozycji. Nazwa typu
również otwiera edycję. Pasek typów nie ma „Zapisz” / „Anuluj”. Zatwierdzenie
formularza typu lub okna usuwania zapisuje pełną konfigurację jednym
dotychczasowym POST; statusy, ich wcześniejszy szkic i pola dodatkowe pozostają
zachowane. Błędy pozostawiają okno do poprawy lub ponowienia; po konflikcie
rewizji „Wczytaj aktualną konfigurację” pobiera bieżący stan. Anulowanie
nieudanego zapisu przywraca szkic sprzed otwarcia okna. Nie ma dolnej stopki. Anulowanie zmienionego okna
formularza wymaga potwierdzenia odrzucenia zmian. Nawigacja i przeładowanie
chronią wszystkie szkice. Zmiana widoczności wymaga zapisania lub odrzucenia
szkicu typów, aby utrata prawa konfiguracji go nie usunęła.
Udostępnienie i zmiana roli zapisują się w swoich kompaktowych oknach.
Zmiana widoczności i odebranie dostępu zapisują się po potwierdzeniu.
Tabela odświeża się po pomyślnej odpowiedzi i zachowuje szkice ustawień
oraz typów. Akcja odebrania dostępu obejmuje osoby, wobec których bieżący
użytkownik ma takie uprawnienie. Picker awatara i kadrowanie również pozostają
osobnymi oknami nad stroną. „Wróć” oraz „Anuluj” głównych ustawień
otwartych z katalogu wracają do kategorii „Przestrzenie”, zachowując wyszukiwanie
i numer strony. Formularz awatara otwarty z nagłówka przestrzeni
zachowuje powrót do przestrzeni.

„Udostępnienia” i „Linki do dołączenia” otwarte z ustawień katalogowych
przekazują wyszukiwanie, rodzaj, sortowanie i okno wyników. Przełączenie sekcji
i zapis zachowują ten kontekst, dzięki czemu „Wróć” otwiera tę samą listę.
Przy wejściu bez kontekstu katalogu „Wróć” otwiera kategorię „Przestrzenie”.

Bezpośrednie adresy `?view=settings`, `edit/`, `avatar/`, `members/` i
`configuration/`, również scoped, renderują tę samą stronę w odpowiedniej
sekcji. React normalizuje adres do `?section=spaces&space=<space-slug>`
z fragmentem `#main`, `#members`, `#types`, `#categories`, `#groups` albo
`#statuses`. Starsze `#configuration` i `#fields`
otwierają „Typy zgłoszeń”, a `#statuses` — „Proces pracy”. Zmiany sekcji zachowują formularz głównych
ustawień, wybraną podzakładkę procesu i historię Wstecz/Dalej. Przełączanie
„Stany”/„Mapa” nie dodaje wpisów do historii adresów.
Zapisy nadal korzystają z istniejących widoków,
formularzy i blokad Django; walidacja statusów, rewizja konfiguracji i zasady
plików pozostają wspólne. Implementacja React:
[`src/spaces/SettingsPage.tsx`](../frontend/app/src/spaces/SettingsPage.tsx),
`ConfigurationForm`, `ConfigurationTable` i współdzielony `EmbeddedForm`;
formularze tworzenia zachowują swój kreator.

Pierwszy render Django również zawiera formularz strony lub tabelę członków
przez `settings_form.html` i `settings_members.html`. Linki `fallback_url`
przekazują wybraną sekcję w parametrze `tab`, ponieważ sam fragment adresu
nie trafia do serwera.
Bezpośrednie `edit/`, `avatar/` i `members/` renderują formularz na stronie.
`configuration/` pokazuje tabelę typów zgłoszeń; parametry `edit` i `remove`
otwierają nad nią formularz pozycji albo potwierdzenie usunięcia. Stare
`section=fields|configuration` otwierają typy bez przenoszenia
indeksu edycji lub usunięcia ze starej sekcji.
Ukryte pola zachowują pełne formsety i rewizję. Odpowiedź z błędem zapisu
pozostawia okno z błędami, a sukces wraca do tabeli typów. Błędy zachowanych
formsetów statusów i pól są komunikatami ogólnymi; nie otwierają ich edytorów.

## Adresy przestrzeni

Przestrzeń używa adresu `/space/<slug>/` oraz
`/workplaces/<kod-workspace>/space/<slug>/`, np. `space/scrum-szablon/`.
`Space.slug` powstaje z nazwy przestrzeni: małe litery, myślniki zamiast spacji
i transliteracja polskich znaków, również `ł`. Duplikaty w tym samym Workspace
otrzymują `-2`, `-3`; nazwy numeryczne prefiks `przestrzen-`, a nazwy bez znaków
URL zastępczy segment `przestrzen`. Zapis blokuje Workspace podczas przydziału,
a baza wymusza unikalność `(workplace, slug)`. Zmiana nazwy zachowuje adres.
Migracja `spaces.0005_space_slugs` nadaje adresy istniejącym przestrzeniom,
nie zmieniając ich pozostałych danych ani relacji.

Menu, katalog, wyszukiwanie, podsumowanie, zakładki i powroty po zapisie
używają nazwy w adresie. Akcje przestrzeni mają ten sam prefiks `space/<slug>/`.
Katalog i zarządzanie pozostają pod `/spaces/`. Szczegóły zadania i jego akcje
są pod `/space/<slug>/tasks/<klucz>/`, również w adresie scoped.
Przycisk „Edytuj” w szczegółach otwiera stronę `edit/page/` pod tym samym
adresem zadania. Zapis i anulowanie wracają do szczegółów z bieżącą zakładką
i kontekstem widoku Przestrzeni. Adres `edit/` obsługuje formularze modalne.
Parametr `view=list|backlog|board|timeline` zachowuje miejsce powrotu;
zakładkę szczegółów wybiera `tab`. Stare numeryczne endpointy operacji
`/spaces/items/<pk>/` pozostają dla zgodności.
Starszy adres `/spaces/manage/<slug>/edit/` nadal obsługuje edycję i wraca do katalogu Przestrzeni.
Nazwy routingu `spaces` i `workplace_spaces` pozostają wspólne dla obu prefiksów.
Dawne `/spaces/<pk>/` przekierowuje GET/HEAD po kontroli dostępu, zachowując
parametry zapytania; numeryczne endpointy zapisu nadal działają dla zgodności.
Slug rozwiązywany jest wyłącznie w aktywnym Workspace przez `visible_spaces`.
Częściowa nawigacja obsługuje oba prefiksy także w scoped adresach.

## Katalog i zarządzanie przestrzeniami

Katalog „Przestrzenie” (`/spaces/` i scoped odpowiednik) domyślnie pokazuje
wszystkie dostępne przestrzenie na jednej liście. Pasek narzędzi zawiera filtr
rodzaju i wyszukiwarkę. Starsze linki z `?tab=favorites` lub `?tab=private`
nadal zawężają wyniki. Nazwa otwiera podsumowanie przestrzeni.
Kolumna „Widoczność” obok nazwy pokazuje „Prywatna” lub „Publiczna”.
Tabela zaczyna się od kolumny checkboxów 40px, zgodnie ze wspólnym stylem
Tagów. Katalog pokazuje do 50 przestrzeni na stronie. Checkbox nagłówka
zaznacza widoczne wiersze. Zmiana strony lub kryteriów czyści zaznaczenie.
Hamburger i jego kolumna zostały usunięte
bez zastępowania inną kontrolką. Nazwa nadal otwiera przestrzeń.
Menu „Przestrzenie” na górnym pasku pokazuje do sześciu dostępnych przestrzeni w blokach
„Oznaczone gwiazdką” i „Ostatnie”, bez linii drzewa. Osobiste ulubione są
uporządkowane po nazwie; pozostałe miejsca zajmują ostatnio odwiedzone
przestrzenie, a następnie najnowsze. Historia korzysta z istniejącej sesji
`dashboard.recent` i zapamiętuje oglądaną przestrzeń przed renderowaniem menu.
Puste bloki nie pokazują nagłówków. `backend/spaces/navigation.py` za każdym razem
sprawdza aktywny Workspace i bieżący dostęp; gwiazdka nie nadaje uprawnień.
Częściowa nawigacja odświeża linki z
odpowiedzi serwera, więc utworzenie przestrzeni nie wymaga ręcznego przeładowania
strony. Ten sam mechanizm aktualizuje nazwy, awatary i pozycje po zmianie
ulubionych lub utracie dostępu.

Przycisk „…” pojawia się przy nazwie przestrzeni po najechaniu lub ustawieniu
fokusu. Na telefonie jest zawsze widoczny. Rozwija menu z akcją zmiany osobistej
gwiazdki i odnośnikiem do ustawień dla uprawnionych osób. Osobami i rolami
zarządza się przez „Ustawienia przestrzeni” → „Udostępnienia”.
Publiczne przestrzenie zachowują dostęp poprzez Workspace; obserwatorzy nie
zarządzają członkami. Stopka menu pokazuje
rodzaj i sposób zarządzania. [Collections](../frontend/app/src/shell/Collections.tsx)
korzysta ze wspólnego `Dropdown`. Akcja gwiazdki używa relacji
`Space.favorited_by` i endpointu POST. React odświeża kolekcje w powłoce,
zachowując bieżący ekran. Bez JavaScriptu
formularz wraca do bezpiecznego adresu `next` z tego samego hosta. Błąd zapisu
pokazuje powiadomienie i pozwala ponowić akcję.

Menu „⋯” w nagłówku widoków Przestrzeni, w tym Tagów, udostępnia tę samą
gwiazdkę i odnośnik do ustawień także osobom z dostępem do odczytu.
Nagłówek i menu „Przestrzenie” pokazują stan tej samej osobistej gwiazdki. React
aktualizuje oba miejsca po zapisie, zachowując bieżący widok.

Osobny ekran „Zarządzaj przestrzeniami” jest usunięty wraz z wejściami
w menu i Ustawieniach Ancore. Zwykłe oraz scoped `/spaces/manage/` przekierowują
do katalogu „Przestrzenie”. API strony i nawigacji zwraca to samo przekierowanie.
Przekierowanie zachowuje wyszukiwanie, rodzaj, parametr `tab` i numer strony.
Katalog pokazuje dostępne przestrzenie przez
`visible_spaces`; uprawnienia do zmiany każdej przestrzeni określa `manage_space`.
Ustawienia, osoby i konfiguracja zadań pozostają przy konkretnej przestrzeni.

`manageable_spaces` nadal służy do sprawdzania, którymi widocznymi przestrzeniami
może zarządzać użytkownik. Właściciel/administrator Workspace zarządza widocznymi
przestrzeniami publicznymi, a osoba odpowiedzialna swoją publiczną przestrzenią.
Prywatnymi przestrzeniami zarządza ich prywatny właściciel lub administrator
przestrzeni. Rola Workspace nie daje dostępu do nieudostępnionych prywatnych
przestrzeni, a przydział wykonawcy nie przyznaje prawa zarządzania.

Starsze `/spaces/manage/create/` i `/spaces/manage/<pk lub slug>/edit/` pozostają
zgodnymi adresami formularzy. Kontrolują dotychczasowe uprawnienia do tworzenia
oraz zmiany konkretnej przestrzeni; bezpośrednie wejście i błędy formularza
pokazują zwykły katalog w tle. Zapis i anulowanie wracają do niego, zachowując
obsługiwane filtry. Modele i dane przestrzeni pozostają bez zmian.

## Tworzenie przestrzeni i wybór szablonu

„Utwórz przestrzeń” w katalogu i w górnym menu „Przestrzenie” otwiera
ten sam kreator. Pierwszy krok to ilustrowane kafelki wszystkich sześciu
szablonów z `backend/spaces/defaults.py`: Kanban, Scrum, Zarządzanie zadaniami,
Marketing, Rekrutacja i Obsługa zgłoszeń. Wybranie kafelka otwiera drugi krok
z nazwą, kluczem, opisem, sposobem zarządzania, wspólną konfiguracją
i widocznością. Rodzaj przestrzeni jest automatycznie ustalany na podstawie
szablonu; oba identyfikatory pozostają walidowanymi polami formularza.
Podczas wpisywania nazwy kreator podpowiada klucz, np. `ZL` dla „Żółć Łąka”
lub `MAR` dla „Marketing”. Nowy klucz ma od 1 do 5 wielkich liter A–Z
i jest krótszy od nazwy, która musi mieć co najmniej dwa znaki.
Ręcznie wpisany klucz jest zamieniany na wielkie litery. Wyczyszczenie pola
pozwala ponownie wygenerować klucz z nazwy. Django nadaje wolną propozycję
podczas zapisu. Ręcznie podany klucz zajęty w tym Workspace powoduje błąd
pola, któremu towarzyszy wolna propozycja, jeśli jest dostępna.
„Zmień szablon” zachowuje wpisane dane. Błąd formularza także zachowuje wybór
i drugi krok, a nieznany szablon ponownie pokazuje kafelki z komunikatem.
Przejście pomiędzy krokami nie zapisuje niczego w bazie. Dopiero końcowe
„Utwórz przestrzeń” używa istniejącej transakcji i konfiguracji szablonu.
Edycja istniejącej przestrzeni nie udostępnia zmiany szablonu.

[`SpaceForm.template_options`](../backend/spaces/forms.py) przypisuje
każdemu szablonowi adres `img/space-templates/<klucz>.webp` w polu `image`.
Pierwszy render [Django](../backend/spaces/templates/spaces/template_picker.html)
i [FormDialog](../frontend/app/src/forms/FormDialog.tsx) korzystają z tego
samego adresu na karcie i w podsumowaniu wyboru. Przy dodawaniu szablonu
dołącz [grafikę](../static/img/space-templates/README.md) o nazwie zgodnej z kluczem.

## Szybkie wyszukiwanie przestrzeni

„Więcej przestrzeni” w górnym menu „Przestrzenie” otwiera panel z wyszukiwaniem po nazwie
lub kluczu i przejściem do pełnego katalogu. Endpoint GET `/spaces/search/`
oraz jego scoped odpowiednik zwracają do 50 wyników na stronę przez `visible_spaces`:
tylko aktywny Workspace, jego właściciel danych i przestrzenie dostępne aktualnemu
użytkownikowi. Obserwatorzy również mogą wyszukiwać; przydział wykonawcy nie
nadaje dostępu. Odpowiedź jest prywatna i nie jest buforowana. Puste zapytanie
nie zwraca wyników; katalog zachowuje wpisaną frazę. Panel korzysta ze wspólnych
awatarów, nie pobiera plików poza kontrolowanym endpointem.

## Banery przestrzeni

Gdy przewijasz dłuższą listę w dół, baner zwija się do paska z awatarem,
nazwą Przestrzeni i menu. Nadal możesz przełączać zakładki. Wróć na początek,
aby znów zobaczyć cały baner. Na Tablicy baner wraca, gdy wszystkie kolumny
są przewinięte do góry.

Szablon określa domyślną [panoramę nagłówka](../static/img/banners/README.md).
Osoba z prawem do zmiany ustawień Przestrzeni może w sekcji „Baner” wybrać
jedną z 50 grafik ze wspólnej galerii Przestrzeni i Pulpitów, wgrać własną
lub przywrócić domyślną. Wgranie pliku otwiera edytor kadru. Przycisk „Kadruj”
na podglądzie pozwala przesuwać i powiększać każdy z tych obrazów w zakresie
100–400% bez ponownego wgrywania pliku.
„Przywróć domyślny” przywraca grafikę szablonu i zeruje powiększenie.
Zmiana dotyczy jednej Przestrzeni i zachowuje szablon, wspólną konfigurację oraz awatar.

[SpaceHeader](../frontend/app/src/spaces/SpaceHeader.tsx)
i [pierwszy render Django](../backend/spaces/templates/spaces/header_heading.html)
korzystają z `banner_url` i `banner_crop` na wszystkich zakładkach, również w Tagach i Dokumentach.
Adres własnego obrazu `space/<slug>/banner/` wymaga dostępu do Przestrzeni.
Szczegóły zapisu opisuje [formularz ustawień](FRONTEND.md#formularze-na-stronach-ustawień).

## Awatary przestrzeni

Każda przestrzeń ma awatar widoczny w górnym menu „Przestrzenie”, katalogu i nagłówku
wszystkich jej widoków. Domyślny wariant dobierany jest stabilnie według ID
przestrzeni z 24 kolorowych ilustracji. Kliknięcie awatara w nagłówku prowadzi
na stronę ustawień z otwartym wyborem awatara. Przycisk „Zmień” pod podglądem
w głównych ustawieniach otwiera ten sam picker co edycja profilu użytkownika.
Własny obraz używa tego samego kadrowania i powiększania. Zatwierdzenie wyboru
zmienia podgląd; dopiero
„Zapisz” w ustawieniach zapisuje nazwę, opis, widoczność i awatar w jednej
transakcji. Anulowanie wyboru przywraca poprzedni podgląd. Zapis wymaga tego samego
prawa zarządzania co edycja przestrzeni (`manage_space`); członek i obserwator
widzą awatar, ale go nie zmieniają.

Można wybrać jedną z 50 ilustracji, przywrócić awatar automatyczny albo przesłać własny PNG,
JPG lub WebP do 5 MB, również przez przeciągnięcie. Przestrzenie i Workspace
współdzielą [24 podstawowe ilustracje Marathon V1](../static/img/space-avatars/marathon-v1.webp)
oraz dwa arkusze z [sześcioma](../static/img/space-avatars/marathon-extra-v1.webp)
i [dwudziestoma](../static/img/space-avatars/marathon-more-v1.webp) dodatkowymi
motywami. Te 26 ilustracji jest dostępnych przy ręcznym wyborze awatara.
Pole `Space.avatar` przechowuje stabilny identyfikator motywu, a `Space.avatar_photo`
opcjonalny obraz. Nowa grafika zachowuje wcześniejsze wybory i automatyczne
przypisania. [Wspólny CSS](../static/css/components/space-avatars.css) wybiera
kwadratowy fragment dla każdego motywu z [katalogu](../backend/core/avatars.py).
Sam wybór awatara nie zmienia konfiguracji, zadań ani uprawnień przestrzeni.
Bezpośredni adres `avatar/` otwiera wybór nad sekcją „Ustawienia” strony ustawień.
Przesłany kadr jest walidowany przez `core.upload_validation.validate_image_crop`;
wybór ilustracji i kadru współdzieli `SpaceAvatarForm` oraz `save_space_avatar`.
Starszy zapis głównych ustawień bez pól awatara zachowuje dotychczasowy obraz.

Obrazy mają losowe nazwy w prywatnym storage; pobieranie przez
`/spaces/<pk>/avatar/photo/` i scoped odpowiednik sprawdza aktywny Workspace
oraz widoczność przestrzeni. Odpowiedź ma `private, no-store` i `nosniff`.
Wybór ikony usuwa własny obraz po zatwierdzeniu transakcji. Podmiana i usunięcie
przestrzeni sprzątają nieużywany plik dopiero po commit; nieudany zapis usuwa
nowo przesłany plik. Pola awatara tworzy migracja
[spaces.0001_initial](../backend/spaces/migrations/0001_initial.py).

Weryfikacja awatarów (3.10.2026): 43 testy `spaces` i `core.test_file_lifecycle`
przeszły; lokalna migracja została zastosowana. Playwright/Chrome na izolowanej
bazie sprawdził wybór i trwałość ikony, aktualizację menu, upload i przeciąganie,
błędy walidacji, Escape/fokus, pusty katalog i ponowne wejście przy 1440×1000
oraz 390×844. Szerszy zestaw Core/Workplaces ma wcześniejsze błędy; porównanie
z ostatnim commitem potwierdziło te same 13 nieudanych asercji i 14 błędów
w starszych testach nawigacji oraz Workspace.

## Klucze w konfiguracji Przestrzeni

Typy zgłoszeń, kategorie, grupy, stany procesu pracy i pola dodatkowe korzystają
z [generatora kluczy katalogowych](MECHANISMS.md#5-identyfikatory-i-numeracja).
Przy wpisywaniu nazwy formularz podpowiada skrót, np. `DS` dla „Do sprawdzenia”.
Ręczny klucz zastępuje podpowiedź. Po wyczyszczeniu pola skrót powstaje ponownie.
Każda sekcja ma oddzielną pulę kluczy. Pola dodatkowe nadal są ukryte.

Nowe konfiguracje z szablonu powstają przez `template_settings`. Generator
nadaje klucze na podstawie polskich nazw i przelicza odwołania przejść.
Techniczne kategorie statusów pozostają stałe. Rola `epic` wskazuje typ Epik,
a `general` domyślną kategorię Ogólne. Role pochodzą z konfiguracji na serwerze.
Starsze konfiguracje, również współdzielone, zachowują zapisane klucze
i dotychczasowe przypisania. Numeracja zadań i podzadań pozostaje wspólna.

## Typy zgłoszeń

Typ zgłoszenia jest zapisywany w `WorkItem.work_type` należącym do `SpaceTask`. Formularz tworzenia/edycji w przestrzeni
oraz szczegóły zadania pozwalają wybrać typ z konfiguracji tej przestrzeni.
Nowe szablony zawierają Zadanie, Błąd, Historyjkę i Epik. Marketing zachowuje
Kampanię i Materiał; Rekrutacja Kandydaturę i Rozmowę, a Obsługa zgłoszeń
Zgłoszenie i Incydent, również jako dotychczasowe wartości domyślne.
Podzadania nadal korzystają z relacji `SpaceTask.parent`; sam typ nie zmienia hierarchii.

Migracja `spaces.0004_issue_types` dopisuje brakujące cztery standardowe typy do
istniejących konfiguracji, także współdzielonych. Zachowuje własne nazwy, typy,
kolejność, statusy, pola oraz wszystkie zadania. Cofnięcie migracji pozostawia
te opcje, ponieważ zadania mogą już ich używać. Administrator nadal może
zmieniać dostępne typy w sekcji „Typy zgłoszeń” ustawień przestrzeni;
używanego typu nie można usunąć.

Typ ma klucz, nazwę, opcjonalną ikonę z lokalnego zestawu i opis przeznaczenia
(do 500 znaków). Tabela ustawień pokazuje klucz, nazwę z ikoną po lewej
stronie oraz opis, tak jak nazwa i awatar na liście Przestrzeni.
Formularz dodawania i edycji ma ikonę z przyciskiem „Zmień” po lewej, a nazwę,
opis i klucz po prawej. Na telefonie
pola znajdują się pod ikoną. Wybór ikony pokazuje 50 ciemnych symboli
lokalnego zestawu w przewijanej siatce z wyszukiwaniem, jak w Etapach.
Pusta wartość pola używa dotychczasowego symbolu znanego klucza, a dla
własnego typu ikony `shapes`. Wybrana ikona jest zapisywana w istniejącym
JSON konfiguracji i trafia również do zadań, wyboru typu, filtrów, podsumowania
oraz wyszukiwania. Opis jest informacją w ustawieniach, bez zmiany zachowania
zadań. Starsze formularze bez nowych pól zachowują zapisane ikony i opisy;
jawne wyczyszczenie pola przywraca domyślną ikonę lub usuwa opis.
Konfiguracja może zawierać do 30 typów. Nad tabelą jest pasek działań i zapisu;
opis konfiguracji i licznik typów nie są wyświetlane.

Listy, backlog i karty tablicy pokazują ikonę i nazwę typu. Filtr „Typ zgłoszenia”
na liście, tablicy, backlogu, osi czasu i we Wszystkich zadaniach działa na
serwerze przed ograniczeniem okna, razem z wyszukiwaniem i wykonawcą.
Zakres danych i dostęp do edycji wyznaczają `spaces.access` oraz aktywny
Workspace. Zmiana typu zapisuje w `SpaceTaskActivity` faktycznego autora
i poprzednią wartość. Formularze przestrzeni
blokują zmianę epika z przypisanymi zadaniami oraz zagnieżdżenie epika w epiku.

## Model pracy

`Space` ma własną nazwę, opis, właściciela, widoczność, ulubione i role
`SpaceMembership`. `SpaceTask` przechowuje treść, terminy, wykonawcę,
hierarchię i stan zakończenia. `WorkItem` przechowuje trwały klucz oraz
planowanie: status przestrzeni, typ zgłoszenia, sprint, epik, punkty i kolejność.
Historia, pliki, czas i dostęp mają modele `SpaceTaskActivity`, `SpaceTaskFile`,
`SpaceTaskWorkLog` i `SpaceTaskMembership`. Nie ma mapowań do dawnych systemów.

Wspólne konto, Workspace, tagi `TaskTag`, walidatory plików i komponenty UI
pozostają mechanizmami aplikacji. Punkty wejścia: `backend/spaces/views.py`,
`task_views.py`, `access.py`, `services.py`, `forms.py`, `signals.py`.
Trasy `/spaces/` i `/space/<slug>/` mają scoped odpowiedniki. Dawne `/spaces/items/`
przekierowuje do „Filtry → Wszystkie zadania”. [Schemat i migracje](DATABASE.md).

## Dostępne funkcje

### Tworzenie zadań na tablicy

W widokach zadań przycisk „Utwórz zadanie” znajduje się po prawej stronie
paska z filtrami. Na liście i w Backlogu po zaznaczeniu zadań jego miejsce
zajmują działania dla zaznaczenia.

Każda kolumna tablicy ma akcję „Utwórz zadanie”, dostępną dla osób
z prawem edycji Przestrzeni. Wspólny formularz otwiera się ze statusem
wybranej kolumny; można go zmienić przed zapisem. Zadanie trafia poza
backlog, a w Scrum domyślnie do aktywnego sprintu. Bez aktywnego sprintu
kolumny Scrum nie udostępniają tej akcji. Na pasku obok wyszukiwarki
widać wtedy „Brak aktywnego sprintu.”, a po prawej „Otwórz backlog”.
Osoby z prawem edycji mają obok przycisk „Utwórz zadanie”. Gdy brakuje
miejsca, wskazówka dla zarządzającego o rozpoczynaniu sprintu pozostaje
w opisie odnośnika do Backlogu.

Zapis wraca na tablicę z zachowanymi filtrami i sortowaniem. Nowa karta
pojawia się, jeśli spełnia bieżące filtry. Status jest walidowany względem
konfiguracji Przestrzeni; tworzenie w statusie zakończonym zachowuje datę
zakończenia i historię utworzenia ze wskazaniem faktycznego autora.
Zwykłe i scoped adresy korzystają z tego samego formularza oraz kontroli
właściciela Workspace, widoczności i prawa edycji.

### Planowanie w Backlogu

Backlog Scrum pokazuje aktywny sprint jako pierwszy, następnie sprinty planowane
i kolejkę bez sprintu. Wiersze pokazują wykonawcę i termin tak samo jak Lista
zadań. Przy estymacji zero jest wartością, a „—” oznacza brak estymacji.
Nagłówki pokazują punkty, brakujące estymacje
i postęp ukończenia. Agregacje obejmują wszystkie dostępne zadania po filtrach,
również jeszcze niewczytane; licznik nagłówka pokazuje wszystkie nieukończone
zadania. Backlog i każdy sprint pokazują do 50 pozycji na stronie.
Zmiana strony w jednej grupie zachowuje strony pozostałych grup.
Zakończone zadania nie należą do kolejki planowania.

Checkboxy wierszy zaznaczają wyłącznie wczytane zadania,
do których użytkownik ma prawo edycji. Nie ma górnego checkboxu ani nagłówka
„Planowanie sprintów”; pasek operacji pojawia się po zaznaczeniu zadania
i znika po odznaczeniu ostatniego. „Przenieś zaznaczone” przenosi od 1 do
100 zadań do otwartego sprintu lub backlogu, w dotychczasowej kolejności,
na koniec grupy docelowej. Kanban pozwala przenieść zaznaczenie na tablicę.
`backlog/plan/` sprawdza pełne zaznaczenie, filtry, wczytany zakres, ACL i zapamiętane
położenia przed zapisem. Konflikt lub brak prawa do jednego zadania wycofuje
całą operację. Pozostałe zadania zachowują kolejność; statusy i daty zakończenia
nie zmieniają się, a historia wskazuje faktycznego autora.
Nagłówki sprintów i sekcji Backlog nie zawierają checkboxów.
Nowy `WorkItem` otrzymuje kolejność po najwyższym aktualnym numerze, niezależnie
od trwałego klucza zadania; tworzenie nie koliduje z pozycjami zmienionymi w planowaniu.

Każda sekcja pozwala utworzyć zadanie z domyślnym miejscem planowania.
Tworzenie i edycja zachowują filtry oraz wracają do backlogu. Sprint można
edytować, rozpocząć po dodaniu zadań oraz zakończyć przez wspólne okno aplikacji.
Przycisk „Utwórz sprint” znajduje się w nagłówku sekcji Backlog, również
przy zwiniętej liście, z dotychczasową kontrolą uprawnień zarządzania Scrum.
Nowy sprint otrzymuje propozycję nazwy i dwutygodniowych dat po ostatnim
otwartym sprincie. Zakończenie pokazuje podsumowanie dostępnej pracy i pozwala
przenieść niedokończone zadania do backlogu lub kolejnego sprintu planowanego.
Zakończone zadania pozostają w starym sprincie. `Sprint.result` zachowuje
podsumowanie punktów i przeniesień, bez zmiany statusów zadań.

Zarządzanie sprintami wymaga `manage_space`; przenoszenie zadań wymaga ich
indywidualnego prawa edycji. Obserwator widzi dane bez kontrolek zapisu.
Zakończenie sprintu z zadaniem niedostępnym do edycji jest odrzucane atomowo.
Endpointy planowania i formularze sprintów mają zwykłe, scoped oraz zachowane
numeryczne warianty adresów. Nie wymagają nowych modeli ani migracji.

### Pozostałe funkcje

- Katalog przestrzeni ma wyszukiwanie, filtr rodzaju i strony po 50 pozycji.
  Kolumny pokazują klucz, nazwę, rodzaj, szablon, opis i liczbę dostępnych zadań.
- Kreator: nazwa, klucz, opis, rodzaj, szablon, zarządzanie i widoczność.
  Bezpośrednie wejście pod `/spaces/create/` (również scoped) wyświetla ten sam
  modal nad pełnym katalogiem przestrzeni. Zamknięcie, anulowanie lub Escape
  pozostawia katalog i przywraca jego adres; nie ma pustej strony „Utwórz
  przestrzeń” z przyciskiem „Wróć”. Błąd walidacji zachowuje formularz nad listą.
  Akcja „Utwórz przestrzeń” w górnym menu otwiera kreator nad bieżącą stroną.
- Rodzaje: programistyczny, biznesowy, obsługowy.
- Szablony: Kanban, Scrum, zarządzanie zadaniami, marketing, rekrutacja,
  obsługa zgłoszeń. Szablon określa początkowe statusy, typy i pola.
- Widoki przestrzeni: podsumowanie, lista, tablica, oś czasu, raporty, tagi, dokumenty i ustawienia.
  Lista i wszystkie tablice współdzielą kolorowe, zwijane nagłówki statusów
  oraz styl zadań. Tak jak backlog pokazują punkty w Scrum i awatar wykonawcy.
  Lista, Backlog, sprinty i karty Tablicy nie pokazują hamburgera ani jego
  kolumny; tytuł nadal otwiera zadanie.
  We wszystkich szablonach tablic karty w kolumnie tworzą zwartą listę
  z pojedynczymi liniami między zadaniami. Pokazują priorytet, klucz, status,
  liczniki i termin, a pod zawijanym tytułem typ zgłoszenia oraz nazwę wykonawcy.
  Puste kolumny nie pokazują ramki ani komunikatu „Brak zadań”; zachowują
  nagłówek z licznikiem i dostępną akcję „Utwórz zadanie”. Przeciąganie zapisuje
  kolejność w kolumnie oraz miejsce wstawienia w innym statusie. Podgląd śledzi kursor, a przerywane
  pole wskazuje miejsce wstawienia i płynnie rozsuwa sąsiadów. Po upuszczeniu
  karta od razu przemieszcza się do celu; odrzucony zapis przywraca poprzedni
  układ. Backlog współdzieli te animacje, także przy przenoszeniu między sprintami.
  Efekty respektują ustawienie ograniczonego ruchu.
  Usunięte menu działań nie otrzymało zastępczych kontrolek.
  Pasek zawiera „Filtruj”, „Sortuj” i rozwijaną wyszukiwarkę zadań.
  Filtry obejmują typ, wykonawcę, status, priorytet i blokadę,
  można je łączyć i wyczyścić. Panel „Filtruj” pokazuje po lewej listę pól
  z aktywnymi wartościami. Po prawej wyświetla wyszukiwarkę wartości
  wybranego pola i listę z oznaczeniami typów oraz statusów. Początkowo
  pokazuje pierwsze pole z ustawionym warunkiem albo pierwsze dostępne
  pole. Na telefonie wybranie pola otwiera jego wartości, a strzałka wraca
  do listy pól. Zaznaczenie lub odznaczenie wartości odświeża wyniki
  bez zamykania panelu.
  Zadanie może pasować do dowolnej zaznaczonej wartości danego pola i musi
  spełnić warunki wszystkich filtrowanych pól. Pierwsza opcja, np.
  „Wszystkie statusy”, usuwa wyłącznie warunek danego pola. „Wyczyść
  wszystkie filtry” usuwa zaznaczenia i odświeża wyniki. Zmiana filtrów
  zachowuje wyszukiwanie, sortowanie i bieżący widok.
  Panel „Sortuj” ma po lewej wyszukiwarkę i pola sortowania, a po prawej
  kierunek. Zmiana pola lub kierunku od razu aktualizuje wyniki i pozostawia
  panel otwarty. Na telefonie wybór pola otwiera widok kierunków.
  `spaces/item_query.py` sortuje dostępne wyniki przed ograniczeniem okna po kolejności
  ręcznej, numerze klucza, tytule, priorytecie, terminie, dacie utworzenia,
  rozpoczęcia lub punktach, rosnąco albo malejąco. Puste wartości są na końcu,
  remisy rozstrzyga `pk`. URL zachowuje warunki i sortowanie przy zmianie
  strony. Domyślnie obowiązuje kolejność ręczna, a na osi czasu
  data rozpoczęcia i termin. Ręczne przestawianie i przeciąganie wymagają
  rosnącej kolejności ręcznej; zmiana statusu oraz planowanie zbiorcze
  pozostają dostępne przy innym sortowaniu. Walidacja planowania zbiorczego
  korzysta z tego samego posortowanego, wczytanego zakresu co odczyt.
  Lista zadań i Oś czasu używają `page` i pokazują do 50 zadań łącznie.
  Nagłówki grup pokazują pełne liczby dostępnych zadań po filtrach.
  Na Tablicy [list_window.py](../backend/spaces/list_window.py) ogranicza
  wyniki w SQL osobno dla każdego statusu. „Pokaż więcej” zwiększa
  `board_limit_<status>` o 50 kart tylko w wybranej kolumnie.
  [Backlog](../backend/spaces/backlog_window.py) używa parametrów
  `backlog_page_backlog` i `backlog_page_sprint_<id>` dla poszczególnych grup.
  Adres zachowuje stronę lub zakres przy odświeżaniu. Filtry, wyszukiwanie
  i sortowanie resetują pozycję w wynikach.
  Katalogi Przestrzeni i Filtrów oraz tabela i podgląd Raportów korzystają
  z tego samego komponentu. Tabele w ustawieniach zachowują szkice podczas
  zmiany strony. Liczniki na Podsumowaniu obejmują cały dostępny zbiór.
- Podsumowanie jest konfigurowalnym, osobistym pulpitem Przestrzeni.
  Można dodawać gadżety, przeciągać je na siatce 12 kolumn oraz zmieniać
  szerokość i wysokość za pomocą istniejących uchwytów. Uchwyty zachowują
  obsługę strzałkami klawiatury. Edycję kończą „Zapisz układ” lub „Anuluj”.
  Menu kafelka wraz z panelem pozycji/rozmiaru i usuwaniem zostało usunięte
  bez zastępczych wejść. Układ `SpaceDashboardLayout`
  jest zapisywany dla pary użytkownik–Przestrzeń, nie zmienia widoku innych osób.
  Odczyt i zapis sprawdzają aktualną widoczność Przestrzeni i Workspace;
  gość nie zapisuje konfiguracji. Rewizja chroni przed nadpisaniem zmian
  z innego okna; backend nadal obsługuje zapis pustego układu. Na wąskim
  ekranie kafelki układają się pionowo, a strzałki góra/dół na uchwycie
  zmieniają kolejność o jedną pozycję. Rozmiary dotyczą widoku na komputerze.
  Menu „Filtrowanie” jest wspólne z zadaniami: typ zgłoszenia, wykonawca,
  status, priorytet i blokadę. Filtry łączą się, obejmują wszystkie liczniki,
  wykresy i aktywność oraz zachowują warunki w odnośnikach do zadań.
  Licznik pokazuje liczbę pól z filtrem. Wyczyszczenie filtrów
  przywraca pełny dostępny zakres. Zmiana filtrów
  nie zmienia osobistego układu gadżetów.
  Domyślnie pokazuje cztery liczniki zakończonych, zaktualizowanych i utworzonych
  zadań w ostatnich 7 dniach oraz otwartych z terminem w najbliższych 7 dniach.
  Aktualizacja wynika z historii `SpaceTaskActivity` (dowolna akcja poza utworzeniem);
  wiele wpisów jednego zadania liczy się raz. Zakończenie opiera się na
  aktualnym statusie `closed` i `completion_date`. Przedziały są liczone od
  chwili wyświetlenia, z obiema granicami włącznie; przyszła historia i daty
  utworzenia/zakończenia są pomijane. Wykres statusów obejmuje otwarte zadania
  i zakończone w ostatnich 14 dniach, zachowując własne nazwy statusów.
  Priorytety i obciążenie wykonawców obejmują otwarte zadania, w tym
  nieprzypisane; typy zgłoszeń obejmują wszystkie zadania. Historia pokazuje
  8 ostatnich wpisów z autorem i linkiem do zadania. Przestrzenie programistyczne
  pokazują też postęp epików liczony z ich dostępnych powiązanych zadań.
  Agregacje uwzględniają podzadania i pełny zbiór dostępny użytkownikowi,
  niezależnie od wczytanego zakresu listy. Liczniki, statusy, priorytety, typy i wykonawcy
  otwierają listę z odpowiednimi filtrami; epiki i aktywność prowadzą do
  szczegółów pod trwałym kluczem przestrzeni. Lista zachowuje filtry przy szukaniu i zmianie strony,
  a zakres czasu/otwartych zadań można usunąć osobnym linkiem.
  React dodaje podgląd liczby i udziału statusu oraz podświetlenie słupka
  priorytetu po najechaniu lub fokusie, synchronizację pierścienia z legendą
  oraz klikane fragmenty pierścienia. Typy i obciążenie mają niezależny wybór procentów/liczb
  i sortowanie malejąco po liczbie zadań; nie zmienia to danych ani filtrów.
  Krótkie animacje wejścia paneli i słupków respektują ograniczenie ruchu.
  [Kontrakt interakcji i dostępności](UI.md).
  `backend/spaces/summary.py` wyznacza identyfikatory z istniejącego querysetu
  ACL i filtrów w PostgreSQL `MATERIALIZED` CTE przed agregacją. Zapobiega to
  rozwijaniu wielokrotnie zagnieżdżonych kontroli dostępu do wolnego planu
  grupowania po wykonawcy. Zakres jest obliczany na nowo w tym samym zapytaniu
  co licznik/wykres; nie ma cache ani utrwalenia uprawnień między żądaniami.
- Scrum: backlog, epiki, punkty, planowanie i rozpoczęcie sprintu, jeden aktywny
  sprint, zakończenie z powrotem niezakończonych zadań do backlogu.
  Backlog i sprinty mają zwarte sekcje Listy zadań ze zwijaniem, licznikami,
  datami i akcjami sprintu w nagłówku; pusty cel nie dodaje odstępu.
  Przeciąganie zmienia kolejność oraz przenosi zadania między backlogiem
  a planowanymi/aktywnymi sprintami; dotyk zaczyna gest na istniejącej ikonie
  priorytetu. Osobne uchwyty i ich kolumna nie są wyświetlane.
- Kanban: kolejka backlogu oddzielona od zadań na tablicy i zmiana kolejności,
  wyświetlana w tej samej zwijanej sekcji Zadań.

- „Dokumenty” (`?view=documents`) pokazują własny dysk Przestrzeni. Można tworzyć
  foldery i podfoldery, przesyłać pliki, przeszukiwać zawartość, otwierać podgląd
  i pobierać pliki. To te same foldery i pliki, które widać pod nazwą Przestrzeni
  w panelu „Dyski”. Oba wejścia stosują bieżące uprawnienia Przestrzeni i Workspace.
  Zakładka jest dostępna, gdy w Workspace włączono Dysk.

- Oś czasu: przypięte kompaktowe wiersze obok wspólnego kalendarza.
  Lista tworzy pływający panel z zaokrąglonymi rogami, obrysem i delikatnym
  cieniem. Zachowuje wspólne przewijanie pionowe i wyrównanie z paskami zadań.
  Na komputerze i telefonie wiersz pokazuje priorytet, klucz, status i tytuł.
  Szerokość panelu zmienisz, przeciągając jego prawą krawędź lub używając
  strzałek w lewo i w prawo po przejściu do uchwytu klawiszem Tab.
  Dwuklik w krawędź lub klawisz Home przywraca domyślną szerokość.
  Przeglądarka zapamiętuje ustawienie dla wszystkich Przestrzeni. Na wąskim
  ekranie panel zwęża się tak, aby pozostawić miejsce na kalendarz.
  Wykonawcę można sprawdzić na Liście zadań lub w szczegółach zadania.
  Na osi czasu nadal można filtrować zadania według wykonawcy.
  Nagłówek jest jednym ciągłym paskiem dat na całej szerokości tabeli,
  także nad zadaniami, bez osobnego pola zakresu. Daty nad kalendarzem
  pozostają wyrównane z paskami przy przewijaniu, zmianie skali i szerokości panelu.
  Gdy pasek zadania lub sprintu jest poza widoczną częścią kalendarza,
  przy krawędzi wiersza pojawia się data ze strzałką. Po lewej widać
  koniec wcześniejszego zakresu, po prawej początek późniejszego.
  Kliknięcie daty odsłania pasek i zachowuje skalę. Kliknięcie paska
  zadania otwiera edycję dat osobom z prawem zapisu.
  Wiersze nie mają pól wyboru, typu, estymacji, liczników tagów
  i załączników, ikony terminu ani menu działań.
  Oś czasu pokazuje także zadania bez dat (akcja „Zaplanuj zadanie”)
  i zachowuje filtry oraz wyszukiwanie. Jedna strona zawiera do 50 zadań.
  Zmiana strony zachowuje skalę, a `page` w adresie pozwala odtworzyć
  zakres po odświeżeniu. Skale tygodni, miesięcy i kwartałów
  zmieniają szczegółowość kalendarza wokół tej samej daty. Ponowne
  wybranie aktywnej skali zachowuje pozycję. Po wyczyszczeniu wyszukiwania
  bez wyników kalendarz wraca do poprzedniego położenia.
  „Dzisiaj” i trzy skale mają jedną wspólną
  zaokrągloną ramkę; grupa przechodzi w całości do kolejnego wiersza na telefonie.
  Przycisk „Dzisiaj” przewija
  kalendarz do bieżącego dnia bez zmiany skali. Nad tabelą nie ma licznika „Zaplanowane”,
  przycisku „Dopasuj”, strzałek okresu ani osobnej nazwy
  miesiąca. Scrum pokazuje dodatkowo pasy otwartych sprintów z obiema datami.
  Paski zadań można przesuwać i rozciągać; formularz pozwala ustawić pojedynczą
  datę, obie daty lub usunąć plan. Kreskowany pasek oznacza zadanie
  z jedną datą. Przesunięcie całego paska zachowuje brakującą datę.
  Rozciągnięcie dowolnej krawędzi zapisuje obie daty z podglądu.
  Strzałki przesuwają o dzień, Shift+strzałka
  zmienia koniec, Escape anuluje gest. Gdy po przesunięciu strzałką
  pasek wychodzi poza ekran, kalendarz odsłania go po zapisie i zachowuje
  fokus na zadaniu. Kliknięcie klucza otwiera zadanie.
  Kolumna Status nie jest wyświetlana na osi; status można zmienić w szczegółach
  zadania. Obserwatorzy mogą przeglądać kalendarz bez kontrolek zapisu.
  `spaces.timeline.update_dates` zapisuje tylko `WorkItem.start_at` i
  `SpaceTask.due_at`, po ponownym sprawdzeniu Workspace, prywatnych rodziców
  i edycji wewnątrz transakcji. Snapshot poprzednich dat chroni przed utratą
  równoległej edycji, także samej godziny (409). Formularz edytuje obie daty
  z godzinami. Przesuwanie i rozciąganie paska zachowuje lokalne godziny
  oraz precyzję obu wartości; brakujący początek otrzymuje 00:00, a koniec
  23:59 w strefie aplikacji. Nieistniejące/niejednoznaczne godziny
  przy zmianie czasu są odrzucane. Operacja zapisuje historię z faktycznym
  autorem; nie zmienia statusu ani dat zakończenia. Brak zmian nie tworzy historii.
  Pierwszy render bez Reacta zachowuje tabelę dat i link do istniejącej edycji.
- [Raporty](#raporty-przestrzeni) obejmują gotowe i własne zestawienia z podglądem i pobieraniem XLSX oraz CSV.
- Konfiguracja: typy, pola tekst/liczba/data, wymagane pola, statusy i dozwolone
  przejścia. Każdy status ma jeden z pięciu stanów `SpaceTask`.
  Stan `closed` nadal odpowiada za zakończenie i datę wykonania.

W backlogu „Przesuń wyżej/niżej” działa w zakresie widocznych zadań i tej samej grupy
sprintu. Pomija zadania na tablicy Kanbana, zadania zamknięte i wykluczone przez
filtry. URL akcji oraz powrót zachowują wyszukiwanie i filtry listy. Odczyt listy
i zmiana kolejności korzystają z tych samych funkcji filtrujących.

Przeciąganie (`backend/spaces/backlog.py`, akcja `plan` w `item_action`) waliduje
zadanie i oba sąsiednie wiersze w zakresie filtrów oraz bieżących stron
backlogu i sprintów. Cel należy do tej samej przestrzeni; zakończone sprinty,
zamknięte zadania, elementy na tablicy Kanbana i rekordy poza wczytanym zakresem
są odrzucane. Akcja planowania w backlogu Kanbana nie przyjmuje sprintów ani kart z tablicy.
Serwer porównuje również przestrzeń, sprint źródłowy i zapamiętaną kolejność
zadania; stare położenie wymaga odświeżenia listy. Blokady właściciela,
Workspace, przestrzeni i rekordu oraz ponowne sprawdzenie dostępu chronią zapis.
Zmiana ustawia wyłącznie `sprint`, `in_backlog` i `rank`, bez zmiany statusu
lub daty zakończenia zadania; historia zapisuje rzeczywistego autora.
Nowa pozycja korzysta z wolnego numeru pomiędzy sąsiadami. Gdy brak miejsca
między całkowitymi numerami, rotuje dostępne numery bieżącej grupy, sprawdzając
prawo edycji każdego zmienianego rekordu. Zadania ukryte, pominięte filtrami
lub poza wczytanym zakresem zachowują swoje numery. Zapis jest atomowy i wymaga CSRF.

Tablica (`backend/spaces/board.py`, akcja `position` w `item_action`) korzysta z tych
samych numerów `WorkItem.rank` i funkcji wyznaczania wolnego miejsca.
Obsługuje kolejność w statusie i wstawienie między sąsiadami innego statusu;
endpointy „Przesuń wyżej/niżej” zachowują zakres bieżącej kolumny, choć ich
menu nie jest renderowane. Źródło i sąsiedzi muszą
należeć do załadowanego zakresu odpowiednich kolumn po filtrach.
Po doładowaniu dostępne są również karty za setną pozycją. Scrum ogranicza
operację do aktywnego sprintu, a pozostałe tablice do zadań poza
backlogiem. Porównanie przestrzeni, źródłowego statusu, sprintu, numeru
kolejności oraz numerów obu sąsiadów odrzuca nieaktualne położenie.
Zapis zachowuje Workspace, ACL, CSRF i blokady jak planowanie; ukryte,
wykluczone zadania nie są przestawiane. Czytelny sąsiad bez prawa
edycji może wskazać miejsce, ale jego numer nie może zostać zmieniony.
Zmiana statusu przechodzi przez `set_status`, z zachowaniem sygnałów zadania,
dat zakończenia i historii rzeczywistego autora; cała operacja jest atomowa.
Zmiana samej kolejności, także w kolumnie zakończonych, zachowuje status
i datę zakończenia. Niezmienione położenie nie dopisuje historii.

Klucz przestrzeni jest unikalny w Workspace. Osoby uprawnione do edycji
przestrzeni mogą zmienić go w jej ustawieniach. Dotychczasowy klucz zachowuje
swoje znaczenie w zapisanych filtrach i jest zarezerwowany dla tej przestrzeni.
Starsze klucze mogą pozostać zapisane w dotychczasowym formacie.
Zadanie główne otrzymuje trwały klucz z aktualnego klucza Przestrzeni
i jej rosnącego licznika, np. `KK-10`. Podzadanie ma dodatkowo numer
bezpośredniego rodzica pośrodku. W kluczu `KK-10-16` liczba `10` oznacza
numer rodzica, a `16` numer podzadania z tego samego licznika.
Głębsze podzadanie może mieć np. klucz `KK-16-17`.
Zmiana klucza Przestrzeni zachowuje licznik i wcześniej nadane klucze.
Usunięcie zadania nie zmienia numerów pozostałych. Zapis modelu odrzuca
zmianę Przestrzeni i rodzica po nadaniu klucza, obcego rodzica i cykle.
Numery pochodzą z `WorkItem.number` i są niezależne od PK.
Stare adresy podzadań, w tym odnośniki do załączników, działają dzięki
zachowaniu wcześniejszego klucza w [migracji](DATABASE.md#pozostałe-migracje-przyrostowe).
Szczegóły zadań głównych są pod `/space/<slug>/tasks/<klucz>/?view=list`.
Bezpośredni adres podzadania po kontroli dostępu prowadzi do zakładki
„Podzadania” głównego przodka (`tab=subtasks`).
Kliknij klucz lub tytuł na tej liście, aby otworzyć podgląd podzadania.
Na pasku bocznym zobaczysz bieżący etap, właściwości i terminy podzadania.
Jeśli masz prawo edycji, kliknij jeden z dostępnych etapów, aby od razu
zmienić status zgodnie z procesem pracy Przestrzeni. Okno pozostaje otwarte,
a lista podzadań uwzględnia nowy status i zachowuje filtry. Status zadania
głównego pozostaje bez zmian. Obserwator widzi pasek bez przycisków zmiany etapu.
Pełny formularz otwiera „Edytuj” w podglądzie lub na pasku listy po zaznaczeniu
jednego podzadania.
Przycisk „Utwórz podzadanie” otwiera pusty formularz.

Formularze tworzenia i edycji mają te same dziewięć pól. Są to
Tytuł, Opis, Status, Priorytet, Wykonawca,
Typ zgłoszenia, Data rozpoczęcia, Termin zakończenia i Estymacja (punkty).
Daty obejmują dzień i godzinę, a termin nie może poprzedzać rozpoczęcia.
Punkty są opcjonalne (0–10000) i dostępne we wszystkich szablonach przestrzeni.
Typy i statusy pochodzą z konfiguracji przestrzeni, a wykonawcy z aktywnego
Workspace. Przypisanie wykonawcy samo nie nadaje dostępu. Nowe podzadanie
z okna zachowuje domyślną prywatność; widoczność nie jest osobną kontrolką.
W oknie edycji pole „Status” pozwala wybrać dowolny etap Przestrzeni, również
gdy w procesie pracy brakuje bezpośredniego przejścia. Nadal obowiązuje limit WIP.
Zmiana dotyczy tylko podzadania i trafia do jego historii. Zamknięcie ustawia
datę zakończenia i usuwa podzadanie z backlogu, a ponowne otwarcie czyści datę.
Edycja zachowuje tagi, sprint, epik, kategorię, przypomnienie, pola dodatkowe
i uprawnienia.
Lista obejmuje wszystkich dostępnych potomków, więc istniejące głębsze
poziomy pozostają osiągalne.
Trwałe adresy konkretnych podzadań nadal przechodzą własną kontrolę dostępu;
usunięte lub niedostępne podzadanie nie ujawnia adresu rodzica. Dane i operacje
podzadań pozostają w dotychczasowych modelach. Wspólna powłoka
zadania pokazuje strzałkę powrotu i tytuł oraz zakładki w jednym nagłówku
na całą szerokość, zgodnym z paskiem Przestrzeni. Pod nim treść jest po lewej,
a właściwości po prawej. Powrót zachowuje widok i filtry.
Wszystkie pięć zakładek używa układu starszego ekranu
Zadań i wspólnych tabel, modali oraz strumienia historii. U góry panelu
właściwości osoby z prawem edycji mogą wybrać przejście do innego etapu.
Panel pokazuje także zapisane dane, w tym kategorię, przypomnienie i pola
dodatkowe konfiguracji.
Sekcja dat pokazuje „Datę rozpoczęcia” (`WorkItem.start_at`) i „Termin
zakończenia” (`SpaceTask.due_at`), także gdy nie są ustawione. Są to te same
daty co na osi czasu; oba pola zawierają dzień i godzinę.
Edycja waliduje kolejność dat wraz z godzinami i zapisuje historię zmian.
Migracja `spaces.0004_workitem_start_at` zachowuje dotychczasowe dni
rozpoczęcia z godziną 00:00 w strefie aplikacji. „Zapisz” wysyła formularz
ze strony edycji. Lista `autosave_fields` wskazuje zmienione pola, a pozostałe
wartości pochodzą z aktualnego rekordu pod blokadą. Błąd walidacji zachowuje
szkic na stronie edycji. Bez JavaScript działa zwykły formularz POST.

„Dodaj załącznik” przesyła pliki osobną operacją, a komentarze wymagają
przycisku wysłania. Błąd wysłania zachowuje szkic lub wybrane pliki w React.
Jeśli zapis się powiódł, a zawiódł odczyt, „Odśwież zadanie” ponawia wyłącznie
GET. „Główna”, „Podzadania”, „Dziennik pracy”,
„Udostępnienia” i „Historia” mają własne operacje w `backend/spaces/task_views.py`.
Pliki są walidowane i pobierane po ponownej kontroli dostępu. Usunięcie
zadania wymaga prawa edycji wszystkich kaskadowo usuwanych potomków.

W „Załącznikach” i wysłanych wiadomościach czatu kliknij nazwę lub miniaturę
pliku, aby otworzyć podgląd bez wychodzenia z zadania. Escape i „Zamknij”
przywracają fokus na karcie pliku. Ikona pobierania na karcie oraz „Pobierz”
w oknie zapisują oryginał. Podgląd jest dostępny również dla obserwatorów.

Okno wyświetla obrazy JPG, PNG, GIF i WebP, PDF, tekst TXT, tabele CSV
oraz listy zawartości ZIP i TAR. Dla DOCX pokazuje sam tekst, a dla XLSX
zapisane wartości komórek. Duże pliki mogą mieć skrócony podgląd.
Przy nieobsługiwanym formacie, np. PPTX, można pobrać plik.

Ikony załączników zadania i komentarzy określa [wspólna mapa rozszerzeń
Dokumentów](../backend/core/file_icons.py). Dane zadania zawierają wariant
ikony każdego zapisanego pliku w polu `variant` oraz mapę `attachment_variants`
dla dozwolonych rozszerzeń. React i skrypt formularza Django korzystają z tej
mapy, aby pokazać ikonę już po wybraniu pliku.

Dziennik pracy ma własne strony po 50 wpisów (`work_log_page`). Tak samo
działają podzadania (`subtasks_page`), komentarze (`comments_page`), historia
(`history_page`), zespół (`members_page`) i załączniki (`files_page`).
Najnowsze komentarze, zmiany i załączniki są na pierwszej stronie.
Suma czasu oraz liczba wpisów dotyczą całego dostępnego dziennika.
Błąd odczytu pozostawia wczytane dane i pozwala ponowić próbę.
Osoba z prawem edycji zadania może dodać czas z paska dziennika, edytować
jeden zaznaczony wpis lub usunąć zaznaczone wpisy po potwierdzeniu.

Dane otwarcia edycji dziennika pracy zawierają zarówno `duration_minutes`,
jak i wyliczone `hours`/`minutes`. Modal Reacta pokazuje zapisany czas od razu;
zmiana samych minut zachowuje dotychczasowe godziny. Formularz nadal wylicza
przedział po stronie serwera, bez osobnych kolumn czasu w bazie.

## Tagi przestrzeni

Zakładka „Tagi” pod `/space/<slug>/?view=tags` (także scoped) korzysta z istniejącego
modelu `tasks.TaskTag`, tabeli, filtrów, sortowania i okna formularza.
Każdy tag wskazuje dokładnie jedną przestrzeń, a nazwa może powtarzać się
w innych przestrzeniach. Tabela zaczyna się od pola zaznaczenia i nazwy tagu.
Kolumna „Klucz tagu” pokazuje skrót unikalny wśród tagów Workspace.
Formularz korzysta z [generatora kluczy](MECHANISMS.md#5-identyfikatory-i-numeracja).
Starsze kody `T-…` pozostają ważne do ręcznej zmiany lub ponownego wygenerowania.
Osoby z prawem edycji tworzą tag przyciskiem „Utwórz tag”, edytują jeden
zaznaczony tag i usuwają zaznaczone tagi z paska narzędzi. Obserwator ma odczyt.
Zapisane notatki tagów są przechowywane przez `TaskTagNote`, a operacje API
na notatkach nadal podlegają kontroli dostępu i autorstwa.
Liczba zadań zachowuje zasadę starszego katalogu: dostępne zadania główne,
bez podzadań i bez ujawniania prywatnych zadań.

Lista pokazuje do 50 tagów na stronie. Wyszukiwanie, filtry i sortowanie
obejmują wszystkie widoczne tagi i rozpoczynają wyświetlanie od pierwszej
strony. Zapis tagu lub notatki zachowuje numer strony.
[Kontrakt API](FRONTEND.md#wspólna-paginacja).

Formularze nowego zadania i szczegółów oraz powiązania tagów ograniczają wybór
do zapisanej przestrzeni i Workspace. Bezpośredni zapis obcego identyfikatora
jest odrzucany, również od strony relacji odwrotnej `TaskTag.space_tasks`.
Starsze formularze Tasks nie edytują nowych zadań i nie przypisują tagów przestrzeni. Globalne wyszukiwanie
filtruje tagi przez dostęp do przestrzeni i kieruje do jej zakładki.

Nowe migracje początkowe od razu tworzą relacje tagów z Przestrzeniami.
Nie ma kopiowania starych tagów ani katalogu globalnego. Pole „Zakres” jest
klasyfikacją, a tekst reguł nie uruchamia automatyzacji.

## Uprawnienia i konfiguracje

Zakres pochodzi z `workspace_owner(request)` i `request.workplace`.
`spaces.access.visible_to` i `editable_to` wyznaczają dostęp do przestrzeni,
zadania oraz całego drzewa rodziców. Prywatne zadanie dodatkowo zawęża
dostęp do wybranych osób. Obserwatorzy zachowują tylko odczyt. Listy, liczniki i raporty liczą tylko
zadania dostępne osobie oglądającej ekran. Przypisanie wykonawcy nie nadaje dodatkowego dostępu.

Prywatną przestrzenią zarządza jej właściciel i administratorzy przestrzeni;
wyłącznie właściciel zmienia widoczność i role administratorów. Przestrzenią
publiczną zarządza właściciel/administrator Workspace lub osoba odpowiedzialna.
„Udostępnienia” pokazują skład, a prywatna Przestrzeń pozwala zarządzającym
dodawać aktywne osoby Workspace lub tworzyć „Linki do dołączenia”. Obie
operacje zapisują `SpaceMembership`. Link nadaje wyłącznie rolę członka lub
obserwatora w tej Przestrzeni po potwierdzeniu przez uprawnione konto
Workspace. Własne udostępnienia zadań pozostają niezależne.
Datę dołączenia zapisuje się przy utworzeniu członkostwa. Starsze wpisy
bez zapisanej daty mają w tabeli „—”. Publiczna Przestrzeń pokazuje
dostęp odziedziczony z Workspace. Zarządzający widzą w sekcji linków informację
o dziedziczeniu. Zmiana widoczności unieważnia istniejące linki.

`space_team.py` udostępnia odczyt tabeli i atomowy zapis widoczności i listy
osób przez `action=save` pod `space/<slug>/team/`, także w scoped Workspace
i przez JSON API stron dla dotychczasowych klientów. Zapis szkicu wysyła
nowy stan wraz z bieżącą rewizją.
Rewizja hashuje aktualny stan dostępu bez nowego pola modelu. Zapis ze starszą
rewizją zwraca 409, a zamknięcie okna po konflikcie rozpoczyna odczyt
aktualnego dostępu. Błędna pozycja powoduje odrzucenie całego zapisu.
Publiczna widoczność czyści
indywidualne członkostwa. Zmiana na prywatną ustawia wykonującego jako
`private_owner`, zgodnie z istniejącym formularzem głównym.
Właściciel nadaje wszystkie trzy role; administrator zarządza członkami
i obserwatorami, bez nadawania roli administratora ani operacji na innych
administratorach. Edytor wyszukuje przez `team/candidates/`, pomijając
właściciela i obecnych uczestników. Parametr `draft=1` jest dostępny dla
dotychczasowych klientów API. Zapis ponownie sprawdza bieżące członkostwo
Workspace, uprawnienia i odbiorców pod blokadą transakcyjną; zachowuje
czyszczenie udostępnień zadań przy odebraniu dostępu.
Starsze akcje `share`/`role`/`remove` i adres `members/` zachowują zgodność.
Aktualne UI używa wspólnego ekranu udostępniania i linków do dołączenia.

Prywatnym zadaniem zarządza jego właściciel lub administrator zadania;
tylko właściciel zmienia widoczność i role administratorów. Kandydaci muszą
mieć bieżący dostęp do przestrzeni i wszystkich rodziców. Zmiana zadania
na dziedziczące dostęp przestrzeni czyści jego członkostwa, zachowując
niezależne prywatne podzadania. Usunięcie lub dezaktywacja członka Workspace,
odebranie dostępu do prywatnej przestrzeni albo rodzica usuwa odpowiednie
udostępnienia zadań. Ponowne dołączenie ich nie przywraca. Operacje przez
`QuerySet.update()` wymagają jawnego czyszczenia, ponieważ pomijają sygnały.

Opcja „Zarządzana przez zespół” oznacza niezależną konfigurację Przestrzeni.
Opcja zarządzania przez organizację pozwala administratorowi Workspace utworzyć lub
wybrać `SpaceConfiguration.shared`. Zmiana wspólnej konfiguracji obejmuje
wszystkie powiązane przestrzenie; edycja wymaga uprawnień administratora
Workspace. Formularz chroni przed zapisem nieaktualnej wersji. Nie można usunąć
używanego statusu/typu lub zmienić kategorii statusu z zadaniami.
Zapis blokuje kolejno Workspace, wszystkie przestrzenie używające konfiguracji
(także niewidoczne dla edytora) i samą konfigurację, po czym ponawia kontrolę
dostępu. Walidacja użycia oraz zapis współdzielą blokady z operacjami zadań.
Szczegóły zadania po uzyskaniu blokady pobierają aktualną konfigurację,
aby rozpoczęty wcześniej formularz nie zapisał usuniętego statusu lub typu.

## Oddzielenie od starszych Zadań (10.10.2026)

Od resetu z 18.10.2026 schemat zawiera wyłącznie bieżące zadania.
Usunięto historyczne modele, importy i przekierowania; nowe migracje wymagają
pustej bazy. Filtry, „Dla ciebie”, Dashboard, wyszukiwanie i Kalendarz korzystają
z `SpaceTask` przez aktualne ACL. [Baza danych](DATABASE.md).

## Historyczny import Kanbana (3.10.2026)

Historyczny import i jego mapowania usunięto wraz z dawną historią migracji.
Nowy schemat nie importuje ani nie odtwarza rekordów starych systemów.
Wspólne `core.task_files` usuwa prywatny plik po ostatnim odwołaniu
`SpaceTaskFile` i zatwierdzeniu transakcji. [Baza danych](DATABASE.md).

## Granice i dalszy rozwój

To wspólny model pracy inspirowany Jira, bez integracji z usługą Atlassian.
Szablon obsługowy zapewnia kolejkę i formularze, bez portalu klientów, SLA
czy obsługi poczty. Raporty obejmują aktualny postęp, aktywność, czas pracy,
obciążenie, sprinty i CSV. Nie odtwarzają historycznego burndown ani velocity.
Automatyzacje, zależności na osi czasu oraz rozszerzone schematy uprawnień
nie są częścią tej wersji. Szablon i sposób zarządzania istniejącej
przestrzeni są zablokowane w formularzu — ich zmiana wymaga osobnej migracji
czynnych zadań. Nowe szczegóły przestrzeni obsługują pliki, komentarze,
podzadania, czas, prywatność oraz planowanie. Przypomnienia, wzmianki
powiadomień i obserwowanie starszych Tasks nie są przeniesione do nowego
systemu; sam komentarz nie wysyła powiadomienia. Dawne tabele i dostawy usunięto z nowego schematu.

## Wykonana weryfikacja (3.10.2026)

- Lokalna migracja: liczba mapowań odpowiada liczbie źródłowych kart,
  źródła pozostały w bazie, a wszystkie zadania otrzymały metadane.
- Zestaw 176 testów: 175 poprawnych wyników i błąd zamykania strumienia
  w nowym teście zdjęcia. Po naprawie samego testu powtórzono testy `spaces`
  i `core.test_file_lifecycle`: 32/32 OK. Pozostałe 144 testy przeszły
  w poprzednim przebiegu. Nie uruchamiano całego repozytorium.
- Sprawdzono uprawnienia, obserwatorów, zakres Workspace, ukryte grupy,
  stare linki, pliki, migrowaną historię, trwałe klucze, dozwolone przejścia,
  operacje zbiorcze, sprinty, prywatne zdjęcia i rollback.
- Przeglądarka na izolowanej bazie: pusty katalog, Scrum i Marketing,
  zadanie/lista/backlog/sprint, zmiana statusu z listy
  i przeciągnięciem, zakończenie sprintu, oś czasu, zapis konfiguracji,
  zduplikowany klucz z zachowaniem formularza, Escape, ponowne wejście,
  ekran referencyjny oraz rozmiary desktopowe i 390 px.
- `manage.py check`, `makemigrations --check --dry-run`, kontrola składni JS,
  `update_code_index.py --check`, linki dokumentacji i `git diff --check`: OK.

## Weryfikacja tagów przestrzeni (9.10.2026)

Zastosowano lokalne migracje po backupie bazy. Nowe 15 testów obejmuje także
pełną migrację schematu ze starszymi przypisaniami i jej cofnięcie na PostgreSQL.
Końcowe zestawy: 63 testy nowych funkcji i powiązanych uprawnień/statusów oraz
33 testy nowych i starszych operacji tagów — oba OK (15 testów jest wspólnych).
Szerszy przebieg 208 testów miał 2 wcześniejsze błędy `dashboard_totals`,
potwierdzone na HEAD. Osobno potwierdzono wcześniejszy błąd skrótu `tasks-my`
i nieaktualną asercję koloru separatora w teście stylu. Nie uruchamiano całego repozytorium.

Playwright z zainstalowanym Chrome (plugin Browser niedostępny) na osobnej bazie
sprawdził 1440×1000 i 390×844: nową zakładkę i starszy katalog, dodanie, edycję,
usunięcie z potwierdzeniem, notatkę, duplikat nazwy, wyszukiwanie, izolowany pusty
stan, Escape, częściową nawigację i ponowne wejście. Oba starsze pickery zadań
zmieniają opcje wraz z przestrzenią; nie zarejestrowano błędów JavaScript.
Kontrole Django, zgodności migracji, składni `tasks.js`, linków dokumentacji,
indeksu kodu i `git diff --check` przeszły.

## Pełne szczegóły niezależnego zadania

Przyciski statusu w przeglądzie zapisują przejście według procesu Przestrzeni.
Po zapisie szczegóły pokazują bieżący etap, datę zamknięcia oraz wpis historii.
Osobna strona edycji zbiera tytuł, opis, właściwości, terminy i pola planowania
w jednym formularzu. Dostęp sprawdza ta sama reguła edycji co w szczegółach.
Pole widoczności zależy od uprawnień użytkownika. W polu „Etap zadania” możesz
wybrać dowolny etap skonfigurowany w tej Przestrzeni, także bez bezpośredniego
przejścia w procesie pracy. Możesz np. przejść z „W toku” od razu do „Gotowe”
albo wrócić do „Do zrobienia”. Nadal obowiązują limity pracy w toku (WIP).
„Zapisz” zatwierdza zmiany i zapisuje historię. Przycisk „Edytuj” w podglądzie
podzadania otwiera krótki formularz z tym samym wyborem etapów w polu „Status”.

„Kategoria” rozwija dotychczasowe `SpaceTask.task_type`, zachowując istniejące
klucze i przypisania. „Grupa” jest opcjonalną klasyfikacją `SpaceTask.task_group`;
nie nadaje uprawnień. Oba pola wybiera się w formularzu edycji, a zapisane
wartości są widoczne w panelu szczegółów i historii zmian. Ustawienia Przestrzeni udostępniają osobne listy
„Kategorie” i „Grupy”, z nazwą, kluczem i opisem. Nazwy na listach i w polach
zadania są zwykłym tekstem, bez ikon oraz kolorowego tła. Formularze tych
słowników nie zawierają wyboru ikony ani koloru; wcześniejsze metadane
wyglądu pozostają zapisane, ale nie wpływają na prezentację.
Lista kategorii musi zawierać co najmniej jedną pozycję; lista grup może być pusta.
Konfiguracje bez tych list korzystają z dotychczasowych dziewięciu kategorii
i pustej listy grup. Nie można usunąć ani zmienić klucza używanego przez zadanie,
także prywatne w innej Przestrzeni współdzielącej konfigurację. Zmiana nazwy
zachowuje przypisania. Zapis sprawdza aktualną konfigurację i jej rewizję.
Krótki formularz podzadania zachowuje dotychczasowy zakres i nie zmienia
zapisanej kategorii ani grupy.

`backend/spaces/task_views.py` obsługuje właściwości, podzadania, wpisy czasu,
pliki i komentarze, a `backend/spaces/task_team.py` tabelę członków, kandydatów,
udostępnianie, zmianę roli i odbieranie dostępu. Wszystkie operacje zapisują
własne modele przestrzeni. Statusy
pochodzą z konfiguracji przestrzeni, numer to trwały klucz `WorkItem`.
Członkostwo zadania nadal zawęża dostęp przestrzeni oraz wszystkich rodziców;
rola administratora nie pozwala zmieniać widoczności prywatnego zadania
ani zarządzać innym administratorem. Usuwanie podzadań sprawdza całe drzewa.

Migracja `spaces.0008` dodaje kategorię, przypomnienie, datę członkostwa
oraz własne dostarczenia `SpaceTaskReminder`; kopiuje kategorię i przypomnienie
z historycznego źródła bez zmiany kluczy i planowania. `dashboard.0013`
rozszerza osobisty stan powiadomień o komentarze i przypomnienia przestrzeni.
`spaces.0009` zachowuje daty bezpośrednich członkostw ze źródłowego zadania.
Polling skrzynki dostarcza termin raz dla wykonawcy, a bez wykonawcy dla
właściciela zadania lub przestrzeni. Zamknięcie, zmiana terminu i cofnięcie
dostępu wycofują przypomnienie z wyników. Wzmianki są walidowane według
bieżącego dostępu do zadania i pojawiają się w istniejącej skrzynce.

## Migracja React (16.10.2026)

Katalog Przestrzeni, formularze, podsumowanie/lista/tablica/backlog/sprinty,
oś czasu/raporty/ustawienia, konfiguracja, Tagi i szczegóły zadania
są renderowane przez `frontend/app`.
Serializery `backend/spaces/frontend.py` i `backend/spaces/tag_frontend.py` otrzymują zakres już ograniczony przez
istniejące widoki, a API deleguje zapisy do tych samych formularzy i operacji.
Nie zmieniono modeli ani reguł ACL. Schemat, build i szczegóły cyklu życia:
[FRONTEND.md](FRONTEND.md).
