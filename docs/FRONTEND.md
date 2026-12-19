# Frontend React i backend Django

## Zakres migracji

Interfejs aktywnej aplikacji korzysta z Reacta i TypeScriptu. Przeniesione ekrany:

- **Kalendarz:** miesiąc/tydzień/dzień/rok, plan, wyszukiwanie, wydarzenia i terminy zadań.
- **Dla ciebie** oraz centrum **Ustawień**.
- **Przestrzenie:** katalog, kreator szablonu, formularze, awatary,
  podsumowanie, lista zadań, tablica, backlog, sprinty, oś czasu, raporty,
  ustawienia dostępu i konfiguracja statusów/typów/pól.
- **Zadanie Przestrzeni:** przegląd właściwości i osobna strona edycji,
  komentarze ze wzmiankami i plikami, załączniki, podzadania, dziennik pracy,
  członkowie/role oraz historia.
- **Tagi Przestrzeni:** katalog, wyszukiwanie, filtry, sortowanie, doładowywanie po 20,
  szerokości kolumn, tworzenie oraz edycja i usuwanie z paska zaznaczenia.
- **Filtry zadań:** wyszukiwanie, katalog, edytor warunków, tworzenie i edycja
  definicji, osobiste gwiazdki i udostępnianie.
- **Pulpity:** katalog, pulpit domyślny, przegląd, ustawienia,
  dostępy oraz edytor gadżetów z katalogiem, siatką 12 kolumn, przeciąganiem i zmianą rozmiaru.
- **Dysk i Dokumenty:** listy/kafelki, filtry i wyszukiwanie, formularze, upload,
  podglądy, przenoszenie, gwiazdki, kosz, szablony, edytor tekstowy Ancore
  i powłoka pełnych edytorów z edycją nazwy oraz stanem zapisu.
- **Zarządzanie Workspace:** katalog, tworzenie, ustawienia, awatary/kadrowanie,
  członkowie i role, ręczne dodawanie istniejących kont, linki do dołączenia
  z potwierdzeniem oraz jawne przełączanie kontekstu.
- **Konta:** logowanie, rejestracja, profil i edycja danych,
  50 awatarów użytkownika oraz zdjęcie z kadrowaniem, osobisty baner, status obecności,
  wylogowanie; jedna tożsamość w sesji przeglądarki.
- **Globalne panele:** wyszukiwanie z ostatnio oglądanymi i filtrami typów,
  centrum powiadomień z licznikami, filtrami, doładowywaniem i akcjami oraz Sticker.

- **Wspólna powłoka:** górna nawigacja, wybór Workspace, prawy panel,
  wyszukiwanie w kolekcjach, oznaczanie zasobów gwiazdką,
  komunikaty oraz nawigacja z historią i powrotem z zarządzania.

Zakres migracji aktywnych modułów i powłoki jest zaimplementowany. Django
zachowuje szablony pierwszego renderowania i zgodności; po uruchomieniu UI
ich interakcje należą do Reacta. Osobny `frontend/board` pozostaje edytorem
React/Excalidraw, a ONLYOFFICE i Django admin zachowują własne interfejsy.
Helpery ikon, dropdownów, awatarów, canvas, plików i modali oraz heartbeat
obecności są adapterami/usługami używanymi przez React. Ich obecność nie
jest pozostałym modułem do migracji. Stan wdrożenia produkcyjnego nie był sprawdzany.

Django pozostaje odpowiedzialne za sesję, CSRF, Workspace, uprawnienia,
walidację, ORM i PostgreSQL. React obsługuje stan i renderowanie przeniesionego
modułu oraz komunikuje się z JSON API. Wspólny origin pozwala zachować obecną
sesję bez nowego systemu tokenów ani konfiguracji CORS.

Kalendarz przypisuje wydarzenia do lokalnych dni z wyłączną granicą końca:
wydarzenie kończące się o północy nie pojawia się w następnym dniu ani jego
kolumnie godzinowej. Punktowe terminy zadań (`start == end`), również o północy,
pozostają widoczne w dniu terminu. Granice dni zachowują zmianę czasu letniego
i zimowego; wydarzenia całodzienne pozostają poza siatką godzinową.
Godziny wydarzeń są wyświetlane w strefie przeglądarki i wysyłane z jawnym
offsetem/UTC. Zapis samego opisu zachowuje oryginalne chwile, sekundy oraz
drugie wystąpienie godziny po cofnięciu zegara. Nowe lub zmienione godziny
nieistniejące/dwuznaczne przy zmianie czasu wymagają poprawienia w formularzu.
Wydarzenia całodzienne zachowują daty kalendarzowe z API niezależnie od strefy
przeglądarki; ich zapis nadal normalizuje granice w Django. Te same zasady
obowiązują w React i adapterze `calendar.js`.

Edytor wydarzenia używa `shared/ColorControl`: natywnej palety, pola HEX,
przycisku „Domyślny” i podglądu. Ten sam komponent obsługuje kolor nazwy
w `ConfigurationColor` Przestrzeni, z dotychczasowymi klasami Dokumentów.
`calendar/colors.ts` rozwiązuje pięć starszych nazw i sześciocyfrowy HEX,
udostępniając zmienne CSS dla siatki. W motywie Marathon V1 `calendar.css`
łączy 20% koloru wydarzenia z ciemnym tłem karty i używa jasnego tekstu.
Pełny kolor pozostaje na krawędzi wydarzenia. W wąskim widoku data i licznik
pozycji są nad przyciskami nawigacji, a rozwinięta wyszukiwarka ma własny wiersz.
W widoku miesiąca do 720 px kolorowe punkty oznaczają dni z wpisami,
a pod siatką są pełne nazwy pozycji wybranego dnia. W widokach dnia
i tygodnia krótkie wydarzenia mają jednoliniową etykietę. Strzałki pozwalają
przechodzić między datami, godzinami i nagłówkami miesięcy. Page Up i Page Down
na dacie zmieniają miesiąc. Po przejściu przez granicę okresu fokus podąża za wyborem.
Adapter `calendar.js` oraz pierwszy render formularza Django zachowują ten sam
wybór i podgląd.
Backend waliduje kolor; puste pole przywraca `#e04f63`. Migracja
`planner.0002_custom_event_color` zmienia domyślną wartość i walidację
bez przepisywania istniejących rekordów.
Po zapisie edytor przekazuje zwrócone wydarzenie do stanu Kalendarza przed
ponownym odczytem listy, więc natychmiastowe otwarcie pokazuje już nowy kolor.

## Proces Kanban i blokady Przestrzeni

Sekcja `statuses` ma podzakładki „Stany” i „Mapa” na wspólnym pasku
`notifications-tabs work-tabs work-tabs--views`. `ConfigurationForm`
renderuje w nich odpowiednio `ConfigurationTable` i `WorkflowBoard`.
Domyślnie otwiera „Stany”; lista udostępnia „Dodaj stan”, „Edytuj” i „Usuń"
z istniejącym formularzem etapu. „Zapisz” i „Anuluj” pozostają na mapie.
Przy niezapisanych zmianach lub konflikcie lista kieruje użytkownika do mapy.
Oba widoki współdzielą `data` i historię `ConfigurationForm`.
Wybraną podzakładkę utrzymuje `SettingsPage`, więc pozostaje ona po zapisie
i przełączaniu sekcji. Jest to lokalny stan Reacta, bez zmiany URL.
Początkowy wybór pochodzi z `ConfigurationData.workflow_view` (`states` lub
`map`); Django odczytuje parametr GET o tej samej nazwie i domyślnie zwraca
`map`, także dla nieznanej wartości. Natywne linki zachowują ten wybór podczas
edycji, usuwania i zapisu. Ponowne zamontowanie mapy po zmianie podzakładki
inicjalizuje jej kamerę; szkic węzłów i przejść pozostaje wspólny.

`spaces/workflow-board.ts` przekształca ten sam formset w węzły
i przejścia oraz aktualizuje szkic `ConfigurationForm`; zapis nadal wysyła
pełną konfigurację i rewizję. Ukryte pola `position_x`/`position_y` przyjmują
liczby całkowite od −1 000 000 do 1 000 000 i odpowiadają opcjonalnemu
`position: {x, y}` statusu. `StatusForm` odrzuca wartości poza zakresem,
ułamkowe, nieliczbowe i nieskończone; nie zmienia to schematu bazy.
Pominięcie tych pól w starszym żądaniu zachowuje zapisany układ. Oba puste
pola usuwają położenie; pojedyncza współrzędna jest błędem. Istniejące
konfiguracje bez położenia otrzymują domyślny układ przy renderowaniu.
Węzły HTML i strzałki SVG korzystają z istniejącego Reacta, bez biblioteki grafów.

`spaces/useWorkflowCamera.ts` zarządza lokalnym przesunięciem i skalą widoku;
`workflow-viewport.ts` przelicza współrzędne ekranu i mapy, skaluje wokół
wskazanego punktu oraz dopasowuje granice kart, także przy ujemnych
współrzędnych. Warstwa kart i SVG używa wspólnego `translate`/`scale`
w obszarze z obciętym przepełnieniem. Przesuwanie tła, Spacja z przeciągnięciem,
środkowy przycisk myszy, kółko oraz gesty dotykowe zmieniają wyłącznie kamerę.
Kółko zachowuje punkt mapy pod kursorem; dwa palce pozwalają jednocześnie
skalować i przesuwać widok. Pointer capture utrzymuje gest po wyjściu
wskaźnika z mapy; Escape, anulowanie wskaźnika i utrata fokusu okna
anulują bieżący gest. Przeliczenia uwzględniają wspólną skalę CSS aplikacji.
Zmiana rozmiaru obszaru zachowuje środek widoku.
Kamera nie trafia do `ConfigurationData`, historii cofania ani żądania zapisu.

Mapa nie ma panelu bocznego listy ani szczegółów, liczników, dawnego paska sterowania
ani pasków wskazówek. Zachowuje historię szkicu i zapis, gesty oraz skróty
kamery. Podwójne kliknięcie lub Enter na karcie otwiera edycję etapu, a „+” przy źródle
i kliknięcie karty celu dodają przejście; Escape lub ponowne kliknięcie aktywnego „+” anuluje łączenie.
Mapa nie ma głównego przycisku „Dodaj etap” ani panelowych akcji usuwania,
zmiany kolejności, powrotu i „Połącz kolejno”. Dodanie pierwszego etapu pozostaje
w stanie pustym i przekazuje do `ConfigurationForm` pozycję środka bieżącego
widoku. Po zastosowaniu formularza `moveWorkflowNode` przypisuje ją nowemu
etapowi; pozycja karty, w odróżnieniu od kamery, należy do szkicu.

`WorkflowMinimap.tsx` pokazuje w prawym dolnym rogu niepustej mapy uproszczone
karty, połączenia i ramkę widocznego obszaru. `workflow-minimap.ts` wylicza
wspólną projekcję kart oraz aktualnego widoku i przelicza punkt minimapy
na współrzędne mapy. `useWorkflowCamera` udostępnia `viewportSize` i `panTo`;
minimapa przesuwa tę samą kamerę bez mutowania konfiguracji, rewizji ani
historii. Podczas przeciągania zachowuje projekcję z początku gestu,
aby zmiana kadru nie przesuwała układu współrzędnych pod wskaźnikiem.
Escape, anulowanie wskaźnika i utrata fokusu okna przywracają kamerę sprzed
gestu. Strzałki klawiatury przesuwają widok; Enter, Spacja i Home dopasowują
proces. Przyciski powiększenia i pomniejszenia oraz suwak używają `zoomTo`.
Zakres suwaka wynosi 1–200%, z obniżeniem minimum dla skali dopasowania
poniżej 1%. Pusta mapa pomija nakładkę; CSS zmniejsza ją na wąskich ekranach.

`ConfigurationForm` utrzymuje historię 50 szkiców procesu, wspólną dla
zmian grafu, listy stanów, formularzy etapów i położenia kart. Historia nie zmienia
rewizji API, jest blokowana podczas zapisu/konfliktu i czyszczona po sukcesie
lub odrzuceniu. Błąd zapisu zachowuje szkic. `WorkflowStageFields` zachowuje
stabilną tożsamość pól adaptera `FieldControl`, aby wpisywanie nazwy nie
odtwarzało inputu. Klucz nowego etapu podpowiada wspólny adapter kluczy
katalogowych. Edycja samej nazwy istniejącego etapu nie zmienia klucza.
`configurationStage` odrzuca duplikat klucza przed aktualizacją grafu,
a przy dopuszczonej zmianie klucza zachowuje odwołania przejść.

`WorkflowStageFields` używa układu typu zgłoszenia: ikona po lewej, nazwa,
opis zasad oraz klucz i WIP po prawej. `ConfigurationIcon` wyświetla wyszukiwarkę
i siatkę ikon w obu formularzach. Puste pole ikony etapu używa domyślnej ikony
kategorii. Typy i statusy mają oddzielne katalogi po 50 ikon. Opcje i ich
walidację dostarcza Django.
Wcześniej zapisana ikona typu ma `preserve_only`. `ConfigurationIcon` używa
jej w podglądzie etapu, a do siatki pobiera 50 ikon statusów.
`configurationAdd` pomija opcję zgodności w nowym formularzu, także po
zmianie kolejności etapów.
Formularz ukrywa kategorię i etap przepływu, zachowując ich wartości, przejścia i położenie.
Nowe etapy otrzymują `in_progress`/`active`; WIP poza `active` ma `readonly`.
Wspólny `form_payload` przekazuje bezpieczne atrybuty `pattern` i `readonly`,
pomijając wyłączony atrybut logiczny, aby ograniczenia Reacta odpowiadały Django.
Własna ikona trafia do `WorkflowNode` i tabeli stanów przez opcje schematu.
Zmiana klucza etapu nie przelicza ikony według domyślnych ikon typów zgłoszeń.

Helpery układu i diagnostyki grafu pozostają w `workflow-board.ts`, ale
edytor nie udostępnia przycisku automatycznego układu ani listy diagnostyki.
`workflowIssues` nadal steruje ikonami ostrzeżeń przy etapach. Serwer waliduje
wymagane etapy, używane statusy, limity WIP, uprawnienia i rewizję konfiguracji.

`tasks/TaskWorkflow.tsx` pokazuje bieżący etap i przyciski dozwolonych
przejść z `item.transitions`. Akcja `status` przesyła etap docelowy oraz
snapshot bieżącego statusu i backlogu. Wspólny zapis sprawdza aktualny proces
i uprawnienia pod blokadą. React odczytuje potwierdzony etap i historię,
zachowując otwartą zakładkę i szkic komentarza. Pierwszy render Django
wysyła te same wartości przez formularz POST.

Kolumny Page API udostępniają `flow_stage`, `wip_limit`, `wip_count`,
`wip_full` oraz `policy`. Licznik obejmuje dostępne karty przed filtrowaniem,
a serwer egzekwuje pojemność całej kolumny bez ujawniania prywatnych kart.
`src/spaces/kanban.ts` współdzieli podpowiedzi i wstępną walidację ruchu
z menu, przeciągania oraz tworzenia. Zmiana kolejności w tej samej kolumnie
nie wymaga wolnego miejsca. Walidacja Django pozostaje rozstrzygająca.

`BlockDialog` używa wspólnego `Modal`, `Select` i API stron. Odczyt
`tasks/<key>/?block=1` zwraca typ `space-block` z konkretnym zadaniem,
również podzadaniem, i osobami mającymi do niego dostęp. Zwykły adres
podzadania nadal przekierowuje do zakładki podzadań rodzica. Zapis wysyła
`source_status`, `source_in_backlog` i `source_blocked_revision`; zmiany
statusu/planowania wysyłają dwa pierwsze pola. Po udanym POST i błędzie
odświeżania dialog ponawia tylko GET. Autosave szczegółów zachowuje nowy
snapshot także wtedy, gdy zamknięcie automatycznie usuwa kartę z backlogu,
a następujący odczyt się nie uda.

Tablica odświeża dane po odzyskaniu fokusu okna, gdy nie trwa zapis,
otwarty dialog ani przeciąganie. Nie jest to synchronizacja w czasie
rzeczywistym. Pierwszy render Django zachowuje natywne formularze blokady
i jej usuwania oraz pola snapshotu. Semantykę pól i migracji opisuje
[proces Kanban](SPACES.md#kanban-proces-pracy-wip-i-blokady).

## Raporty Przestrzeni

`src/spaces/ReportsView.tsx` renderuje zakładkę Raporty we wspólnej powłoce
Przestrzeni. Dane `data.reports` dostarcza `backend/spaces/reports.py` przez
istniejące API stron i `spaces/frontend.py`; obliczenia i kontrola dostępu
pozostają w Django. Widok raportów ma osobną ścieżkę odczytu w `detail_context`,
bez dekorowania i limitowania zwykłej listy zadań. Pierwszy render zachowuje
szablon `spaces/reports.html`.

[ReportCatalog](../frontend/app/src/spaces/ReportCatalog.tsx) wyświetla
`data.reports.catalog`. `list_limit_reports` kontroluje okno tabeli,
a `limit` okno podglądu `report_export=preview`. Oba korzystają z `core.list_window`.
[ReportDialog](../frontend/app/src/spaces/ReportDialog.tsx) wysyła przez
`pageRequest` pola `name`, `collection_period`, `retention_count`, powtarzane
`metrics` i `statistics` jako tekst JSON z listą obiektów `{label, field, value}`.
Katalog dostarcza `period_choices` i liczbę zapisanych wyników `snapshot_count`
do potwierdzenia skrócenia historii. [Widoki zapisu](../backend/spaces/report_views.py)
przyjmują POST pod `reports/create/`, `reports/<id>/edit/` i `reports/<id>/delete/`
w obrębie adresu Przestrzeni. Adresy pochodzą z serwera.
Po zmianie React ponownie pobiera dane bieżącej zakładki.

[ReportHistory](../frontend/app/src/spaces/ReportHistory.tsx) korzysta z `history_url`
własnego raportu i tego samego mechanizmu żądań co podgląd. Parametr
`report_export=history` zwraca serie, wybraną statystykę, punkty kalendarzowe
oraz okno tabeli. Adresy `report_export=history_xlsx` i `report_export=history_csv`
pobierają tę samą serię.
[API historii](../backend/spaces/report_history.py) przyjmuje `statistic` oraz
`report_period` lub parę `date_from`, `date_to`. Tryb `report_period=recent`
pokazuje wyniki do ustawionego limitu albo ostatnie 20 przy braku limitu.
Punkty przekazują `period_start`, `date` i `collection_period`. Wykres obejmuje cały okres,
a `limit` zwiększa liczbę widocznych wierszy z pomiarami po 20. Wartość
`null` oznacza brak pomiaru. Luka między okresami lub zmiana harmonogramu
przerywa linię i obliczanie różnicy.

Wykres SVG ma równoważną tabelę danych i opis serii. Filtry korzystają
ze wspólnego selektora, a przejścia i odświeżanie z istniejącego API stron.
[ReportDownloads](../frontend/app/src/spaces/ReportDownloads.tsx) korzysta z pól
`xlsx_url` i `export_url` w wierszach katalogu, podglądzie i odpowiedzi historii.
Oba formaty są pobierane bezpośrednio z adresu przestrzeni, z ponowną kontrolą
ACL, bez przechwytywania pobrania przez nawigację Reacta. Znaczenie okresów,
przypisań i ograniczenia historii opisują [Raporty przestrzeni](SPACES.md#raporty-przestrzeni).

## Wspólne doładowywanie wyników

Listy, które wcześniej miały numery stron, strzałki i wybór liczby pozycji,
używają jednego `shared/LoadMore.tsx` pod wynikami. Przycisk „Pokaż więcej”
zwiększa widoczną listę o 20; licznik pokazuje wczytane i wszystkie wyniki.
Przycisk znajduje się bezpośrednio po wynikach wewnątrz ich kontenera
przewijania, a nie w stałej stopce. Doładowanie zachowuje ten sam kontener.
Po końcu większej listy pozostaje nieaktywny „Wszystkie wyniki”; przy najwyżej
20 wynikach dodatkowy przycisk nie jest potrzebny. Obejmuje to katalogi
Przestrzeni, Filtrów, Pulpitów, Dysków, Dokumentów i Workspace, wyniki
Filtrów, ostatnio oglądane, powiadomienia i dziennik pracy zadania. Nawigacja dat kalendarza i stron
wewnątrz edytorów dokumentów pozostaje osobnym mechanizmem.

`backend/core/list_window.py` oblicza kumulatywny prefiks po ACL, filtrach
i sortowaniu. Parametr `limit` rozszerza go 20 → 40 → 60; odpowiedź zawiera
cały nowy prefiks. React podmienia dane okna bez ponownego montowania strony,
więc wcześniejsze wiersze pozostają widoczne i nie są dublowane. Katalogi
z kontraktem `pagination` zachowują `count`, `start`, `end`, `next`; `previous`
jest pusty, a `pages` puste. Dyski i Dokumenty przekazują analogiczne
`count`, `start`, `end`, `has_next`, `next_url` w swoim obiekcie okna.
Dziennik pracy używa `work_log_limit`.
Starszy `page=2` oznacza prefiks 40 wyników; rozmiar partii pozostaje 20.

`shared/useLoadMorePage.ts` obsługuje katalogi korzystające z Page API.
Blokuje powtórne kliknięcie podczas odczytu, anuluje żądanie po wyjściu
i zachowuje listę przy błędzie, umożliwiając powtórzenie tego samego odczytu.
Zmiany z paska używają `changeQuery`. Scalają oczekujące wybory z różnych
pól, anulują starszy odczyt i zapisują nowy adres po przyjęciu odpowiedzi.
Wyszukiwarka Filtrów dostaje przyjęte kryteria osobno od kolejnego okna
wyników, żeby doładowanie zachowywało bieżący tekst wyszukiwania.
`shared/liveSearch.ts` uruchamia wysłanie formularza po 300 ms od wpisania
frazy w polu `q`. Enter anuluje oczekiwanie i wysyła formularz bez zwłoki.
`useLoadMorePage.search` scala wpisaną frazę z oczekującą zmianą kryteriów.
W Przestrzeni lista zadań, Tablica, Backlog i Oś czasu używają `ItemToolbar`.
Dokumenty i Tagi zachowują własną obsługę żądań z tym samym opóźnieniem.
Po zmianie zapytania wcześniejsza odpowiedź jest pomijana. Dopiero sukces zapisuje
limit w URL. Zmiana filtra lub sortowania zaczyna od pierwszych 20 pozycji.
Workspace rozszerza prefiks lokalnie, bo API przekazuje już dostępną listę.
Dziennik pracy podmienia tylko `work_log`, zachowując aktywną zakładkę.
Kolejne odświeżenia zachowują wczytany limit.
Pierwszy render Django udostępnia równoważny link do większego prefiksu.

## Doładowywanie listy zadań Przestrzeni

Page API dla `view=list` zwraca `pagination: null` oraz w każdej pozycji
`columns` pełne `count`, bieżące `loaded_count` i `more_url` (pusty po końcu).
Domyślnie wczytuje 20 zadań na status. Parametry `list_limit_<klucz statusu>`
określają liczbę pozycji danej grupy; serwer ogranicza je do liczby dostępnych
wyników. `spaces/list_window.py` stosuje `ROW_NUMBER()` po statusie już po
widoczności, filtrowaniu i sortowaniu. Stary parametr `page` jest ignorowany
na tej liście. Pozostałe katalogi korzystają z opisanego wyżej wspólnego okna wyników.

Oś czasu (`view=timeline`) zwraca `pagination: null` i ignoruje `page`.
Domyślnie wczytuje 20 zadań po ograniczeniu widoczności, filtrach i sortowaniu.
`timeline_limit` rozszerza ten sam uporządkowany zakres; `group_limit` ogranicza
wartość do liczby dostępnych wyników. Obiekt `timeline` zawiera `count`,
`loaded_count` i `more_url` obok dat. Kolejne odczyty zwiększają limit o 20
i ponownie sprawdzają dostęp; `more_url` jest pusty po ostatniej partii.

Backlog (`view=backlog`) również zwraca `pagination: null`. Wczytuje po 20
otwartych zadań osobno dla kolejki bez sprintu i każdego otwartego sprintu.
`spaces/backlog_window.py` stosuje okno SQL po `sprint_id` po ograniczeniu
widoczności, filtrów i kolejności. Parametry `backlog_limit_backlog` oraz
`backlog_limit_sprint_<id>` rozszerzają wyłącznie wskazaną grupę, ignorując `page`.
API zwraca `backlog_loaded_count` i `backlog_more_url`, a sprinty mają
`loaded_count` i `more_url`. Pełny licznik sprintu w kolejce planowania to
`visible_count - finished_count`; ukończone zadania pozostają w podsumowaniu
postępu. Planowanie zbiorcze i zmiana kolejności walidują ten sam wczytany
zakres. Limit pojedynczej operacji zbiorczej nadal wynosi 100 zadań.

Tablica (`view=board`) również zwraca `pagination: null` i ignoruje `page`,
ale wczytuje od razu wszystkie dostępne, przefiltrowane zadania tablicy.
React i pierwszy render Django nie pokazują dolnego paska stron.
Przeciąganie i menu kolejności używają tego samego pełnego zakresu tablicy.

Kolumny tablicy udostępniają `create_item_url` dla uprawnionych osób
(w Scrum tylko przy aktywnym sprincie). Adres formularza `items/create/`
zawiera `view=board`, osobny `initial_status` i parametry filtrów/sortowania.
`initial_status` ustawia początkową wartość pola Status, bez nadpisywania
filtra `status`. `DetailPage` otwiera istniejący `FormDialog`; zapis wraca
do tablicy, a parametry inicjalizacji nie trafiają do adresu powrotu.
Serwer ponownie waliduje status, planowanie i dostęp podczas zapisu.

`DetailPage` pobiera rozszerzony obraz listy, backlogu lub osi czasu z `more_url` przez istniejący
`pageRequest`, bez ponownego montowania grup/wierszy. Jednoczesne odczyty
i zapisy są blokowane, a odejście ze strony anuluje żądanie. Dopiero sukces
aktualizuje URL, liczniki i dane; błąd pozwala powtórzyć ten sam odczyt.
Aktualny adres zachowuje zakres również przy odświeżeniu po akcji i otwieraniu
formularza zadania. Zmiana sortowania lub filtrów usuwa limity grup i osi czasu.
`TimelineView` zachowuje zamontowaną tabelę, skalę i przewinięcie, przekazując
stan zapisu dat do wspólnego przycisku; odczyt blokuje edycję dat, a zapis doładowanie.
Wyszukiwanie osi także usuwa `timeline_limit`.
Pierwszy render Django pokazuje te same limity i linki, z pełną nawigacją
po ich kliknięciu bez Reacta.

## Doładowywanie tagów Przestrzeni

Page API dla `view=tags` zwraca w `window` pełne `total_tags`, bieżące
`loaded_count` i `more_url`. `tasks.tag_directory` wczytuje pierwsze 20 tagów
po ograniczeniu do dostępnej Przestrzeni, wyszukiwaniu, filtrach i sortowaniu.
Parametr `tags_limit` rozszerza ten sam uporządkowany zakres, korzystając
z istniejącego `group_limit`; stare `page` i `page_size` są ignorowane.
Kolejny URL zwiększa zakres o 20, zachowuje filtry i zwykły/scoped adres,
a po końcu jest pusty. Każdy odczyt ponownie sprawdza dostęp.

`TagsPage` używa `pageRequest` i wspólnego paska `work-list-more` pod tabelą.
Doładowanie zachowuje zamontowane wiersze, zaznaczenia dostępnych tagów
oraz pionowe i poziome przewinięcie. Żądanie jest anulowane po odejściu;
błąd pozostawia dane i URL, umożliwiając ponowienie. Rozszerzony URL trafia
także do tworzenia, edycji, usuwania i notatek, aby zapis nie skracał listy.
Zmiana wyszukiwania, filtrów lub sortowania usuwa `tags_limit`.
Pierwszy render Django używa `spaces/load_more.html` z etykietą końcową
„Wszystkie tagi”; nie wyświetla strzałek stron ani wyboru liczby wierszy.

## Formularze na stronach ustawień

[Wspólny układ](UI.md#formularze-na-stronach-ustawień) głównych ustawień
Workspace, Przestrzeni, Dysku, Pulpitu i Filtra składa się z komponentów
[shared/SettingsForm](../frontend/app/src/shared/SettingsForm.tsx).
`SettingsTitle` trafia do nagłówka strony. Przewijany `SettingsBody` zawiera
`SettingsIdentity` i opcjonalne `SettingsSection`. Pod nim `SettingsActions`
renderuje `Toolbar` z przyciskami „Anuluj” i „Zapisz” po prawej. Zapis jest
aktywny po zmianie danych. Podczas wysyłania oba przyciski są zablokowane.
W trybie `readOnly` dostępne jest tylko „Wróć”.

[EmbeddedForm](../frontend/app/src/forms/FormDialog.tsx) z `variant="settings"`
obsługuje ustawienia Przestrzeni, Dysku, Pulpitu i Filtra.
[SettingsLayout](../frontend/app/src/forms/SettingsLayout.tsx) grupuje pola
według `field_name` lub `name`. Zachowuje ukryte pola formularza, w tym
rewizję. Ukryte w Django pole `query` obsługuje w React edytor warunków
[FilterForm](../frontend/app/src/filters/FilterForm.tsx). Pulpit pokazuje
wybór przestrzeni lub filtra zależnie od zakresu danych. Strona edycji
zadania używa `variant="toolbar"`, a okna domyślnego wariantu `dialog`.
[WorkspaceForm](../frontend/app/src/workspaces/WorkspaceForm.tsx) składa
sekcje ustawień bezpośrednio ze wspólnych komponentów i zachowuje własną
obsługę awatara, kodu i modułów.

W edycji Workspace, Przestrzeni i Pulpitu obiekt `form.banner` zawiera adres obrazu, kadr `crop`,
aktualny i domyślny wybór, limit rozmiaru oraz wspólną listę [50 gotowych panoram](../static/img/banners/README.md).
[SettingsBanner](../frontend/app/src/forms/SettingsBanner.tsx) otwiera
[BannerPicker](../frontend/app/src/shared/BannerPicker.tsx) z bieżącym
podglądem, również w oknie edycji otwartym z listy Przestrzeni.
„Zapisz” w oknie przekazuje wybór do formularza. Dla nowego pliku formularz
tworzy własny URL `blob:`, dzięki czemu zamknięcie okna lub anulowanie
kolejnej zmiany zachowuje podgląd. Formularz zwalnia ten adres po zmianie
pliku albo przy odmontowaniu. Zapis ustawień wysyła jeden POST. Pole `banner_choice`
przyjmuje klucz panoramy, pusty tekst dla domyślnej grafiki lub `custom`
dla własnego obrazu. Plik `banner_file` ma pierwszeństwo. Pominięcie obu pól
zachowuje obecny wybór. Po błędzie walidacji React zachowuje plik i kadr
do ponownego zapisu. Po udanym zapisie Przestrzeni i Pulpitu serwer zwraca
aktualny formularz. Workspace ładuje go pod adresem zwróconym w `redirect`.

[BannerCropDialog](../frontend/app/src/shared/BannerCropDialog.tsx) otwiera się
po wybraniu pliku lub kliknięciu „Kadruj” w podglądzie. Na czas edycji
galeria jest nieaktywna (`inert`). Edytor ma własną kopię wyboru i wspólne
z awatarami style ramki, szachownicy, suwaka i stopki.
[BannerCropper](../frontend/app/src/shared/BannerCropper.tsx) oblicza kadr
`{x, y, zoom}` na podstawie wymiarów ramki. `SettingsBanner` włącza wariant
`compact` w galerii i osobnym oknie kadrowania dla Workspace, Przestrzeni
i Pulpitu. Profil korzysta z wariantu domyślnego. „Zapisz” przekazuje
wybór do galerii, a Escape i × przywracają fokus bez zmiany jej zawartości.
[Obsługa plików](../frontend/app/src/shared/banner-upload.tsx) sprawdza obraz
i zwalnia lokalny URL każdego podglądu przy jego zmianie lub odmontowaniu.
Formularz ustawień wysyła `banner_x` i `banner_y` (0–100%) oraz `banner_zoom` (1–4).
Przy zmianie banera React dołącza `banner_version` z `form.banner.version`.
Formularz Django przekazuje tę samą wartość w ukrytym polu. Wersja obejmuje
obraz i kadr. Serwer sprawdza ją pod blokadą wiersza Workspace, Przestrzeni
lub Pulpitu. Jeśli druga karta zapisała zmianę wcześniej, serwer zwraca błąd
pola `banner_choice` (HTTP 400 w API) i zachowuje nowszy obraz. React zachowuje
szkic ze starą wersją do czasu odświeżenia ustawień. Starszy formularz bez
wersji może jawnie zresetować obraz bez kadru. Wysłanie kadru ilustracji
w miejsce zapisanego pliku wymaga aktualnej wersji.
Zmiana samego kadru zachowuje plik i adres. Pominięte wartości pozostają
bez zmian dla tego samego obrazu, a przy zmianie obrazu przyjmują wartości
domyślne (50, 50, 1). Dane nagłówków zawierają `banner_crop`.
[PageHeaderBanner](../frontend/app/src/shared/PageHeader.tsx) i
[szablon Django](../backend/core/templates/core/includes/page_banner.html)
stosują pozycję, powiększenie i punkt skalowania z edytora także dla wartości
domyślnych. Edytor, podglądy i zapisany obraz korzystają z klasy `profile-banner-image`
i proporcji `--banner-ratio`. Profil ma proporcje 4:1, a nagłówki i wariant
`compact` używają `--page-banner-ratio` (1600 × 220 px, czyli 80:11). Obramowanie edytora nie zmniejsza pola obrazu.
[Nagłówek](../static/css/components/page-header.css) rezerwuje na baner całą szerokość
kontenera i wylicza wysokość z proporcji kadru. Zmiana wysokości okna nie zwęża
obrazu. Zawinięcie tytułu może zwiększyć wysokość nagłówka bez zmiany kadru.
W szerokich i niskich oknach można przewinąć nagłówek, aby odsłonić treść.

[Wspólna obsługa banerów](../backend/core/banners.py) używa walidatora
`validate_image_upload` (JPG, PNG, WebP do 5 MB) i prywatnego magazynu.
Adresy `space/<slug>/banner/` i `dashboards/<slug>/banner/` sprawdzają dostęp
do obiektu w aktywnym Workspace przy każdym pobraniu. Poprzedni plik jest
usuwany po zatwierdzeniu transakcji, jeśli żaden rekord go już nie używa.
[Natywny formularz](../backend/core/templates/core/includes/settings_banner.html)
udostępnia listę, pole pliku i trzy pola liczbowe kadru także bez JavaScriptu.

Pierwszy render Django korzysta z szablonów
[settings_title.html](../backend/core/templates/core/includes/settings_title.html)
i [settings_actions.html](../backend/core/templates/core/includes/settings_actions.html).
[settings_fields.html](../backend/core/templates/core/includes/settings_fields.html)
grupuje wspólne pola poza Workspace, który ma własny formularz. Natywne
formularze zachowują adresy POST, pola ukryte i token CSRF. Bez JavaScriptu
zapis Filtra zachowuje dotychczasowe warunki wyszukiwania.

## Strona ustawień Przestrzeni

`ConfigurationColor` współdzieli z Dokumentami próbkę koloru i przycisk
„Domyślny”, dodając pole HEX oraz podgląd etykiety. `configuration-appearance.ts`
udostępnia klasę etykiety Tagów i rozwiązywanie koloru. `ConfigurationTable`
ukrywa techniczne pole `color` jako kolumnę i wyświetla je w nazwie; mapa
korzysta z tego samego koloru. Django przekazuje domyślny kolor w `placeholder`
pola, waliduje sześciocyfrowy HEX i zapisuje opcjonalne `color` w konfiguracji.
Pominięte pole zachowuje poprzedni kolor przy żądaniach starszych klientów;
jawnie puste usuwa nadpisanie. Pierwszy render Django pokazuje te same
etykiety, a formularz bez JavaScriptu pozwala wpisać HEX. Migracja nie jest potrzebna.

Funkcja `status_appearance` rozwiązuje kolor etapu przez `configuration_name_color`
bez zmieniania zapisanej konfiguracji. Payload zadań zawiera `status_color`
i `status_icon`, a dozwolone przejścia zawierają rozwiązane `color` i `icon`
etapu docelowego. Kolumny oraz statusy podsumowania i raportów przekazują `color`.
Pole `status_appearance` w danych Przestrzeni zawiera kolor i ikonę
każdego etapu po kluczu. Panel „Filtruj” używa tej mapy także dla etapów bez zadań.
Zastosowane filtry wielokrotnego wyboru wracają w tablicach `filter_values`.
Adres powtarza klucz parametru dla każdej wartości, np.
`?view=list&status=new&status=in_progress`. Jeden parametr bez powtórzeń
działa również w istniejących adresach. Django stosuje OR w obrębie pola
i AND między polami po ograniczeniu do widocznych zadań. Okna wyników
i odnośniki do raportów zachowują powtórzone parametry.
Zmiana w „Filtruj” lub „Sortuj” odczytuje wyniki przez Page API w obrębie
otwartej Przestrzeni. React zachowuje panel i wyszukiwarkę. Nowsze żądanie
zastępuje wcześniejszy odczyt i przenosi oczekujące zmiany z drugiego
panelu. Adres zmienia się po przyjęciu odpowiedzi.
`TaskStatusSelect` przekazuje kolor, ikonę i kategorię opcji. Atrybut
`data-ancore-custom-select-status` włącza etykietę `tasks-status-badge`
wybranej wartości w React i Django. Wspólny helper `shared/status-color.ts`
i filtr Django `status_style` nadpisują
kolory kategorii na konkretnych elementach. Optymistyczne przeniesienie karty
na Tablicy aktualizuje również jej kolor. Grupy zadań w Filtrach uwzględniają kolor w kluczu, aby nie łączyć różnie oznaczonych etapów.
Ikony statusu w `ForYouTaskRow`, używanym przez Dla ciebie i Filtry,
nadal korzystają z koloru kategorii; komponent nie odczytuje `status_color`.

Odczytowa właściwość `WorkItem.type_color` rozwiązuje kolor typu w konfiguracji
jego Przestrzeni. Payload zadania i Dla ciebie przekazuje `type_color`,
filtry Przestrzeni — `type_colors`, a podsumowanie — `types[].color`.
`IssueTypeSelect` rozszerza `VisualSelect` o podgląd `spaces/type_option.html`;
`form_payload` przekazuje `type_color` i ikonę opcji oraz atrybut
`data-ancore-custom-select-issue-type`. `AncoreCustomSelect` używa ikony
i koloru podglądu do złożenia etykiety wybranej wartości w React i Django. Helper
`shared/issue-type-color.ts` i filtr Django `type_badge_style` zachowują
kolor etykiety zgodny z ustawieniami również po zmianie typu lub doładowaniu
zadań. To wyłącznie dane prezentacji; nie ma nowych pól ani migracji.


[`spaces/SettingsPage.tsx`](../frontend/app/src/spaces/SettingsPage.tsx) łączy
pola główne, awatar oraz konfigurację zadań na osobnej stronie.
Nagłówek używa wspólnego `SpaceHeader` z `SettingsTitle` pokazującym nazwę
pod etykietą „Ustawienia przestrzeni”. `navigationContent` pozwala umieścić podzakładki
„Stany”/„Mapa” w tej samej powłoce co zwykła nawigacja Przestrzeni,
z jedną dolną ramką. Przyciski podzakładek należą do `SettingsPage`,
a `ConfigurationForm` otrzymuje wyłącznie wybrany `workflowView`.
Powłoka otrzymuje tryb `space-settings` i `space_settings`.
`shell/TopNavigation.tsx` wyświetla „Wróć” oraz linki do dostępnych sekcji
`main` („Ustawienia”), `members` („Udostępnienia”), `links` („Linki do dołączenia”),
`types` („Typy zgłoszeń”) i `statuses` („Proces pracy”), a także `categories`
(„Kategorie”) i `groups` („Grupy”). „Wróć” prowadzi do katalogu ustawień
przestrzeni. Udostępnienia i linki otwierają wspólną stronę zarządzania,
a dostęp do linków wynika z widoczności i roli w Przestrzeni. Słowniki i proces
zależą od uprawnień konfiguracji. Sekcja `fields` pozostaje ukryta.
Kategorie i grupy używają `ConfigurationTable`, `TypeFields` oraz tego samego
zapisu całej konfiguracji z rewizją co typy zgłoszeń. Zatwierdzenie okna zapisuje
wiersz; błąd zachowuje szkic, a usuwanie wymaga potwierdzenia we wspólnym modalu.
Ich schemat zawiera wyłącznie nazwę, klucz i opis. Tabela renderuje nazwy
bez ikon i tła etykiety, a modal używa zwykłego układu formularza bez kolumny
awatara. Zachowane w starszej konfiguracji ikony i kolory są pomijane w UI.
`TaskPage` wyświetla zapisane etykiety kategorii i grupy. Opcje dla formularza
edycji pochodzą z konfiguracji bieżącej Przestrzeni i mają postać zwykłego tekstu.
Na wąskim ekranie przycisk „Menu” rozwija listę sekcji ustawień.
React normalizuje wejścia do `settings/?section=spaces&space=<slug>#<sekcja>`.
Fragment wybiera sekcję
i zachowuje historię Wstecz/Dalej; starsze `#configuration`
i `#fields` mapują na `types`, a `#statuses` na Proces pracy.
Zdarzenie `ancore:space-settings-tab` synchronizuje aktywną
pozycję menu. Pierwszy render używa `core/includes/space_settings_sidebar.html` i
parametru `tab` w adresach sekcji. Kategoria „Przestrzenie” w centrum
Ustawień otwiera `/workplaces/<slug>/settings/?section=spaces`.
Kontrakt `settings` przekazuje `category=spaces` oraz `spaces` z widocznymi
przestrzeniami aktywnego Workspace.
Katalog używa wspólnego `PageHeader`, `DirectoryToolbar`, `Avatar`,
`app-data-table` i `LoadMore`, zgodnie z katalogiem Workspace. Wiersze zawierają
identyfikator, nazwę i awatar, etykietę widoczności (`visibility_label`), klucz,
opis, rodzaj, szablon, liczbę widocznych zadań oraz adres istniejących ustawień.
Nazwa i kliknięcie wiersza prowadzą pod ten adres; checkboxy zaznaczają
wczytane wiersze bez działań zbiorczych.
Po prawej stronie paska z filtrami jest „Utwórz przestrzeń”. Po zaznaczeniu
wierszy w tym miejscu są „Edytuj” i „Usuń”. Oba przyciski są aktywne tylko
dla jednej przestrzeni z prawem zarządzania.
Formularze tworzenia i potwierdzenia usunięcia używają wspólnego
`FormDialog`, a edycja prowadzi do istniejących ustawień. Przyciski zapamiętują
`returnFocus` przed odczytem formularza i wyłączeniem na czas żądania.
Gość nie otrzymuje możliwości zapisu; Django ponownie sprawdza uprawnienia
przy wykonywaniu operacji. Serwer ogranicza dane przez `visible_spaces`,
wyszukuje po nazwie, kluczu i opisie przed zastosowaniem okna wyników po 20.
`create_url` wskazuje istniejący scoped kreator z `?return_to=settings`:
anulowanie wraca do katalogu ustawień, a zapis otwiera ustawienia nowej
przestrzeni. Wiersz przekazuje `can_manage`, `edit_url` do bieżących ustawień
i autoryzowany `delete_url`. Usunięcie potwierdza aktualną nazwę przez
kompaktowy formularz i po zapisie wraca do kategorii `?section=spaces` tego
Workspace, resetując wyszukiwanie i zaznaczenie.
`form_payload` przekazuje opcjonalny `confirmation_message` formularza.
Wspólny `FormSchema` i `FormDialog` renderują go jako zwykły tekst w akapicie
nad polami; szablon formularza Django zachowuje ten sam układ. `SpaceDeleteForm`
używa go do widocznego wskazania nazwy i zakresu nieodwracalnej operacji,
niezależnie od pomocy pojedynczego pola.

Pola kluczy katalogowych przekazują znacznik `data-catalog-key`.
Wspólny [adapter formularzy](../static/js/catalog-keys.js) pokazuje skrót
podczas wpisywania nazwy w React i Django. W katalogach, w tym w Tagach
(pole `code`), automatyczna podpowiedź wysyła puste pole, żeby Django
przydzielił wolny klucz. Ręczna zmiana zachowuje wpisaną wartość.
W konfiguracji Przestrzeni `data-catalog-key-name="label"` wskazuje nazwę
z prefiksem bieżącego wiersza. React przekazuje aktywne klucze pozostałych
wierszy w `data-catalog-key-taken`. Adapter zapisuje w szkicu wolny skrót,
aby można było użyć go na mapie przed zapisem. Django sprawdza każdą sekcję
przy zapisie i uzupełnia klucze pozostawione puste przez formularze HTML.

Zmiana wyszukiwania zaczyna okno od nowa; `useLoadMorePage` zachowuje wiersze
i zaznaczenia podczas doładowania. Widok Ogólne zawiera jedynie skrót do
katalogu. `settings_spaces_url` wskazuje adres kategorii, a `pagination`
opisuje serwerowe okno wyników. Wyłączenie modułu
Przestrzeni ukrywa skrót i pozycję menu oraz pozostawia pusty wynik pod
bezpośrednim adresem. Kategoria „Workspace” prowadzi bezpośrednio do istniejącego
`workspace-directory` pod `/workplaces/`, zachowując wspólne menu Ustawień.
Kontrakt powłoki `settings_category` (`workspace`, `spaces` lub `pulpits`) ustawia aktywną
pozycję odpowiedniego katalogu także po odświeżeniu. Pozostałe kategorie
zachowują obsługę fragmentów konta. Fragment `#workspace` w adresie ustawień
prowadzi do katalogu Workspace bez dodawania pośredniego wpisu historii.
W trybach Ustawień powłoka przekazuje `settings_back` z etykietą i adresem
powrotu. `shell/TopNavigation` oraz szablony Django umieszczają „Wróć”
przed sekcjami ustawień na górnym pasku.
Kliknięcie przechodzi przez wspólną nawigację i ochronę niezapisanego formularza.

Wybrany Workspace otwiera pełną stronę ustawień przez dotychczasowe parametry
`?workspace=<pk>&tab=main`, `?workspace=<pk>&view=members` lub
`?workspace=<pk>&view=links`. Kontrakt `workspace-directory` zachowuje dane
formularza i członkostw; `edit_open` wybiera stronę ustawień zamiast katalogu.
Powłoka używa trybu `workspace-settings` i obiektu `workspace_settings`
z nazwą, aktywnym `tab` oraz autoryzowanymi adresami w `links` (`main`,
`members`, opcjonalnie `links`). `shell/TopNavigation` pokazuje „Ustawienia”,
„Udostępnienia” i dostępne zarządzającym „Linki do dołączenia”. Zwykłe linki
zachowują bezpośrednie wejście i historię przeglądarki; formularz chroni
niezapisane zmiany przy opuszczaniu sekcji.
`PageHeader` zawiera `SettingsTitle` z etykietą „Ustawienia Workspace”
i nazwą. „Wróć” w górnym menu prowadzi do katalogu Workspace.
Pierwszy render Django zachowuje tę samą stronę i nawigację.
Formularze, endpointy oraz zakresy dostępu pozostają wspólne z dotychczasowym
katalogiem; wybór ustawień nie przełącza aktywnego Workspace.
Pasek katalogu Workspace włącza „Edytuj” i „Usuń” dla jednej zaznaczonej
pozycji zgodnie z uprawnieniami przekazanymi dla konkretnego wiersza.
Edycja otwiera istniejącą stronę ustawień, usuwanie wspólny kompaktowy
`FormDialog` z widocznym `confirmation_message` i aktualną nazwą do przepisania.
Kontrakt `workspace-form` korzysta z tego samego `forms/FormDialog` co zwykły
formularz; odróżnia uprawnienia zarządzania wskazanym Workspace od trybu
tylko do odczytu aktywnego środowiska. Po skutecznym usunięciu zarówno okno
katalogu, jak i bezpośrednio otwarta strona formularza wykonują pełne przejście
przez `location.assign`, aby odtworzyć powłokę i adres scoped API po możliwej
zmianie aktywnego Workspace.
Spóźnione odczyty formularza nie mogą otworzyć okna po opuszczeniu katalogu;
przycisk jest zapamiętywany jako `returnFocus` przed rozpoczęciem żądania.
Uprawnienia formularza Workspace wynikają z wybranego Workspace, niezależnie
od roli gościa w aktywnym kontekście. Backend nadal chroni ostatni własny
Workspace. Usunięcie bieżącego środowiska wybiera inne własne i odświeża
powłokę z nowym kontekstem; usunięcie pozostałego zachowuje aktywne środowisko.

Dane sekcji Przestrzeni są ładowane przy jej pierwszym otwarciu, a formularz głównych
ustawień pozostaje zamontowany po ukryciu panelu. `EmbeddedForm`
z `forms/FormDialog.tsx` współdzieli pola, upload,
walidację i zapis z `FormDialog`.
Główny formularz używa [wariantu ustawień](#formularze-na-stronach-ustawień).
Anulowanie korzysta z dotychczasowego adresu powrotu oraz ochrony niezapisanych zmian.
`SpaceForm.inline_avatar` udostępnia
w „Ustawienia” ten sam `shared/AvatarControl` co Profil, z wariantem `space`,
nazwami pól `avatar_photo*` i dotychczasową pulą ilustracji Przestrzeni. Wybrany
awatar i kadr należą do formularza głównego, a picker pozostaje oknem nad stroną.
Zapis łączy pola Przestrzeni i awatar w jednej transakcji.
`ConfigurationForm` renderuje typy zgłoszeń i podzakładkę „Stany” przez
[`spaces/ConfigurationTable.tsx`](../frontend/app/src/spaces/ConfigurationTable.tsx).
Podzakładka „Mapa” procesu pracy korzysta z `WorkflowBoard` opisanego wyżej.
`ConfigurationTable` i `MemberDirectory` korzystają ze wspólnego
[`shared/LocalDirectoryTable.tsx`](../frontend/app/src/shared/LocalDirectoryTable.tsx),
który używa arkusza Tagów, `ViewToolbar`, `useTableWidths` oraz `Resize`.
Przyciski działań przekazane jako `children`
trafiają do `ViewToolbar.actions` po prawej, a narzędzia tabeli pozostają
po lewej w tym samym pasku; `MemberDirectory`
przekazuje je z `AccessEditor`. Sortowanie, filtrowanie i wyszukiwanie
operują na już załadowanych wierszach; nie zmieniają formsetów ani uprawnień.
Identyfikatory zaznaczeń pozostają indeksami formularzy lub ID członkostw,
nie pozycjami w posortowanym wyniku. Zmiana zapytania lub filtra czyści zaznaczenie.
Szerokości kolumn mają osobne klucze `space-settings-types`,
`space-settings-statuses` i `space-settings-members` w localStorage.
`AccessEditor.directory` włącza ten wariant tylko dla Przestrzeni;
Pulpity i pozostałe listy członków zachowują `Members`.
Tabela zachowuje pasek działań i boczne odstępy „Udostępnień”. Zaznaczenie jednego wiersza włącza
„Edytuj”, jednego lub kilku — „Usuń”. „Dodaj typ” wraca po prawej po odznaczeniu
wszystkich wierszy. Typy używają wariantu
`ConfigurationForm.commitOnSubmit`: formularz lub potwierdzenie usuwania
wysyła konfigurację. Lista stanów nadal odkłada zapis i odrzucenie na mapę.
Tabela nie ma menu wierszy ani dolnej stopki.
Tabele typów, stanów i udostępnień używają wariantu `space-settings-table-body`: wypełniają dostępną
wysokość i przewijają się we własnym kontenerze, z `--app-page-padding-x`
po bokach. Odpowiada za to wspólny wariant `settings-directory-sheet`.
Pierwszy render Django ma te same klasy i układ; rozwijany fallback zachowuje
linki natywnego usuwania.
Typy mają kolumny `key`, `label` i `description`; ikona jest przed nazwą
w komórce `label`, jak na liście Przestrzeni. Glif tabeli pochodzi z `choices[].icon` wybranej opcji pola
formularza. `TypeForm` udostępnia ikony przez wspólny `VisualSelect`, w tym
domyślną opcję zależną od klucza; opis jest opcjonalnym polem tekstowym.
React otrzymuje `type_icon_defaults` z kanonicznego `ISSUE_TYPE_ICONS`
w `spaces.defaults`, aby także szkic zmienionego klucza miał poprawny symbol.
Nie utrzymuje osobnej mapy ikon typów. Przycisk „Dodaj typ”, nazwa lub „Edytuj”
otwierają pojedynczy formularz we wspólnym `Modal`.
[`spaces/TypeFields.tsx`](../frontend/app/src/spaces/TypeFields.tsx) układa
podgląd ikony z „Zmień” po lewej, a nazwę, opis i klucz po prawej.
Pola tekstowe nadal używają `FieldControl`.
`label` jest jawnie w `app-form-heading`, bez zmiany nazwy przesyłanej do Django.
Wspólny `Dropdown` wyświetla wyszukiwarkę i przewijaną siatkę 50 ciemnych ikon
w ośmiu kolumnach. Opcje pochodzą z `choices` dostarczanych przez Django.
Wyszukiwanie normalizuje polskie znaki i wielkość liter; jego zdarzenia nie
oznaczają szkicu formularza. Klawiatura obsługuje strzałki, Home/End, Enter
oraz Escape. Ukryte pole
zachowuje prefiks formsetu, a zmiana wartości zgłasza standardowe zdarzenia
formularza. Domyślna ikona reaguje na zmianę klucza, jawnie wybrana pozostaje.
Pierwszy render Django zachowuje ułożenie pól i używa natywnego pola wyboru
w rozwijanej sekcji „Zmień”.
Pusty dodatkowy formularz Django służy jako schemat dodawania i nie jest
wierszem tabeli. Kolejne pozycje klonują ten schemat z nowym prefiksem
i zwiększają `TOTAL_FORMS`; obowiązuje serwerowy limit 30 aktywnych typów.
„Usuń” otwiera potwierdzenie; dopiero jego zatwierdzenie przesyła `DELETE`.

[`spaces/configuration-form.ts`](../frontend/app/src/spaces/configuration-form.ts)
obsługuje lokalne dodawanie, edycję i usuwanie oraz buduje końcowe żądanie
z pełnych formsetów szkicu i wspólnej rewizji.
Kontrakt JSON i zapis zachowują wszystkie trzy formsety, w tym statusy,
przejścia i pola dodatkowe używane przez zadania. Wielokrotne wartości przejść
i stan checkboxów są zachowane; niezaznaczony checkbox nie trafia do `FormData`.
„Dodaj” lub „Zapisz” w formularzu typu wykonują jeden istniejący POST całej
konfiguracji i odświeżają listę. Żądanie zachowuje również wcześniejszy szkic
procesu. Formularze etapów nadal aktualizują szkic zapisywany na mapie.
Anulowanie nieudanego zapisu typu przywraca stan sprzed otwarcia jego okna,
z zachowaniem wcześniejszych zmian procesu. Błąd zapisu zachowuje szkic, a błędna pozycja
otwiera się w oknie z fokusem na błędnej kontrolce. Konflikt rewizji (obecny
backend zwraca 400 z komunikatem) blokuje ponowny zapis; typy udostępniają
„Wczytaj aktualną konfigurację”, a mapa — „Anuluj”. Gdy POST się uda, a odświeżenie
listy zawiedzie, ponowienie wykonuje wyłącznie odczyt.
Przy uruchomieniu Reacta po błędnym natywnym POST odrzucenie szkicu pobiera
czysty stan konfiguracji przed zamknięciem okna, aby odrzucone wartości
i zaznaczenia `DELETE` nie trafiały do kolejnego zapisu.
`Modal` chroni szkic okna przed zamknięciem i przeładowaniem. Rodzic
chroni szkic głównych ustawień oraz typów przez `useDirtyGuard` i blokuje nawigację
podczas zapisu konfiguracji.
Zapis odświeża dane, nagłówek i tytuł dokumentu, pozostając na stronie;
zdarzenie `ancore:space-settings-saved` aktualizuje także kontekst powłoki
`shell/Shell.tsx`. `onCancel` w osadzonych formularzach zachowuje
`initialForm.return_url`, np. powrót do katalogu; gdy brak adresu lub prowadzi
on do ustawień, kieruje do przestrzeni. Nie dodano endpointu zapisu.

Serializer formularza edycji/awatara/członków zwraca opcjonalne `space_settings`
(`space_url`, `tab`), kierujące wszystkie wejścia do tej samej strony.
`FormPage` i `FormDialog` ładują `SettingsPage` dynamicznie dla tego kontraktu;
pozostali odbiorcy zachowują standardową powłokę. `?view=settings` i bezpośredni
URL konfiguracji również renderują tę stronę. Wejście `avatar/` otwiera picker
nad „Ustawienia”, zamiast osobnej sekcji. Udostępnienie i zmiana roli zachowują
kompaktowy `SharingDialog`, a lista członków zawiera serwerowe `can_remove`,
odpowiadające regułom właściciela i administratora Przestrzeni.

Sekcja udostępnień współdzieli `shared/AccessEditor` z Pulpitami, z parametrem
`publicVisibility="public"`. `SharingDialog` zapisuje rolę lub dostęp osoby,
a widoczność i odebranie dostępu używają kompaktowego `Modal`. Tabela przyjmuje
dane z pomyślnej odpowiedzi. Nieudany zapis pozostawia okno do ponowienia.
Po konflikcie zamknięcie okna uruchamia odczyt aktualnego dostępu. Ponowienie
nieudanego odczytu jest dostępne w sekcji udostępnień.
Payload `space_team.py` zawiera nazwę, widoczność,
rewizję dostępu, `can_change_visibility`, `can_configure` i opcjonalny wiersz
`private_owner` dla osoby prywatyzującej publiczną Przestrzeń.
`action=save` wysyła oczekiwany stan `visibility=private|public` oraz JSON
`members=[{user_id,role}]`, bez właściciela. Rewizja jest hashem bieżącego
stanu dostępu. Konflikt zwraca 409. Zapis jest atomowy, z walidacją ról,
Workspace i aktywnych odbiorców przed zmianami. Starsze operacje pozostają zgodne.
`team/candidates/` zwraca aktywne osoby Workspace spoza tabeli dostępu.
`useDirtyGuard` chroni niezapisane ustawienia i blokuje przejście do innego
ekranu w trakcie zapisu dostępu. Zmiana widoczności wymaga czystych
ustawień i typów; po zapisie unieważnia cache głównego formularza.
Główny formularz również blokuje zmianę widoczności przy szkicu typów,
ale pozwala zapisać pozostałe pola bez zmiany widoczności.
Aktualne uprawnienia odświeżają
podgląd i dostęp do konfiguracji, również w górnym menu. Odświeżenie po
głównym zapisie również usuwa nieuprawnione formularze, cache konfiguracji
i ich stan szkicu, przekazując `canConfigure` do powłoki. Nawigacja pozostaje
zablokowana do zakończenia odczytów po zapisie.

Szablony Django również renderują pełną stronę: `spaces/settings_form.html`
zawiera formularz główny lub bezpośredni formularz edycji, awatara i członków,
`spaces/settings_members.html` tabelę, a `spaces/configuration.html` tabelę
typów zgłoszeń i okno edycji lub potwierdzenia usunięcia.
Menu pierwszego renderu używa `fallback_url`; sekcja członków przekazuje
`&section=members`, a konfiguracja `configuration/?section=types`,
więc wybór działa także bez obsługi fragmentów przez React. Linki dodawania
i edycji przekazują indeks przez `edit`, a usuwania przez `remove`.
Stare `section=fields|configuration` wybierają typy i pomijają
indeks edycji lub usunięcia ze starej sekcji. Szablon pokazuje kontrolki
wybranego typu w oknie, a pozostałe formsety przekazuje jako pola ukryte.
Błędny POST zachowuje okno, wartości i błędy;
walidacja ukrytych formsetów pokazuje komunikaty ogólne, bez otwierania
edytora pola. Udany zapis wraca do edytowanej sekcji typów albo procesu. Ograniczenia odczytu
i uprawnień są ustalane przez ten sam backend.

## Konfigurowalny pulpit Przestrzeni

`spaces/SummaryDashboard.tsx` zarządza szkicem i zapisem układu, katalogiem
`shared/WidgetCatalog.tsx`, błędami oraz ochroną wyjścia. `shared/DashboardCanvas.tsx`
współdzieli z Pulpitami uchwyty pointer/klawiatura oraz zmianę rozmiaru.
`Summary.tsx` zachowuje źródła danych i interakcje wykresów. Przycisk trzech
pasków oraz jego panel opcji (`SummaryWidgetControls`) zostały usunięte.
W trybie edycji kolejność węzłów DOM jest stabilna, a CSS `order` zachowuje
kolejność wizualną na telefonie; po zakończeniu edycji DOM wraca do kolejności
położenia. `summaryLayout.ts` wyznacza pozycje i rozwiązuje kolizje bez zależności
UI; helpery `moveWidget` i `resizeWidget` pilnują kierunków i krawędzi.
`ResizeObserver` rozpoznaje pionowy układ poniżej 700px. Wtedy
`moveWidgetInOrder` obsługuje klawiaturowy uchwyt przesuwania góra/dół,
układając siatkę ponownie z zachowaniem rozmiarów i bez kolizji.
`summary.dashboard` zawiera `widgets: [{id,x,y,w,h}]`, `catalog`, `revision`,
`save_url`, `columns`, `max_rows` i `max_h`. Wspólny page API przekazuje JSON
`{revision, widgets}` do zwykłego/scoped `space/<slug>/dashboard/layout/`.
Odpowiedź zawiera aktualny `dashboard`; 400 oznacza błędną geometrię/identyfikatory,
a 409 konflikt rewizji. Serwer waliduje rozmiary, granice i brak kolizji;
`SpaceDashboardLayout` ma unikalność użytkownika i Przestrzeni. Wymagana jest
migracja `spaces.0003_space_dashboard_layout`. Nie zmienia agregacji ani ACL
zadań. Pierwszy render korzysta z tego samego zapisanego układu.

Podsumowanie i zadania współdzielą `ItemFiltering` z `spaces/ItemToolbar.tsx`.
Widok `overview` dostarcza te same opcje i aktywne warunki co lista;
zmiana/wyczyszczenie filtrów używa istniejącej nawigacji GET/JSON. Agregacje
nadal otrzymują queryset po filtrach i kontroli widoczności. Filtry z URL
nie są zapisywane jako część osobistego układu gadżetów.

## Animacje zadań Przestrzeni

Wszystkie sześć szablonów tablic Przestrzeni w `spaces/DetailPage.tsx` używa
`shared/StatusGroup` i `ItemCard` z `spaces/Item.tsx`. Kolumny `work-sprint-board`
mają nagłówki Listy zadań. Karta i wiersz współdzielą `ItemIdentity`, `ItemType`,
`Planning` i `TaskMetadata`. Kolumny współdzielą wysokość nagłówków dzięki
CSS `subgrid`. Zasady etapu i komunikaty przeciągania zajmują dolny wiersz.
Karta pokazuje opis i czas blokady. Tablica pomija czas w etapie i wiersz WIP.
W pierwszym renderze `spaces/card.html` i `spaces/row.html` używają tych samych
fragmentów `item_identity.html`, `issue_type.html`, `item_planning.html`
i `item_metadata.html`. Plik `spaces/sprint_card.html` pozostaje aliasem karty.

`spaces/useItemMotion.ts` łączy natywne przeciąganie z podglądem karty,
animowanym miejscem wstawienia i FLIP po zmianie danych Reacta. `DetailPage`
pokazuje lokalnie nową kolejność po upuszczeniu, zapisuje ją przez dotychczasowe
API i cofa po odrzuceniu zapisu. Autoryzacja, status/zakończenie i historia
nadal należą do Django. Kopie wizualne nie mają ID ani hooków aplikacji,
a `data-icon*` zachowuje właściwy wygląd ikon. Hook sprząta kopie, listenery,
klatki przewijania i animacje przy odmontowaniu. `prefers-reduced-motion`
wyłącza ruch. Nie dodano zależności; szczegóły interakcji: [UI](UI.md#przestrzenie).

## Budowanie i uruchamianie

Wymagania frontendu: Node.js 22 lub nowszy oraz pnpm 11. Repozytorium przypina
wersje zależności w `frontend/app/package.json` i `pnpm-lock.yaml`.
React 18.3.1 jest zgodny z wersją używaną przez odizolowany edytor tablicy.

```sh
cd frontend/app
pnpm install --frozen-lockfile
cd ../..
.venv/bin/python manage.py runserver 127.0.0.1:8000
```

Przy `DEBUG=true` własne polecenie [`runserver`](../backend/core/management/commands/runserver.py)
buduje frontend przed startem HTTP i automatycznie przed pierwszym żądaniem
po zmianie kodu. [`core.dev_frontend`](../backend/core/dev_frontend.py) porównuje
zawartość źródeł, konfiguracji budowania, lockfile i metadanych zależności.
Wykrywa także cofnięcie treści przez Git, brak manifestu i podmianę bundla.
Uruchamia pełny skrypt `pnpm build` z kontrolą TypeScript (z wyłączoną automatyczną
instalacją zależności przez pnpm), a równoległe żądania czekają
na tę samą kompilację. Zmiana źródeł w jej trakcie powoduje ponowienie przed
obsługą żądania. Nie buduje przy każdym odczycie bez zmian.

Jeśli edytor uruchamia Django bez Node/pnpm w `PATH`, opcjonalne
`FRONTEND_BUILD_PATH` w lokalnym `.env` dodaje katalogi narzędzi wyłącznie do
środowiska kompilatora. Rozdziel je separatorem `PATH` systemu (`:` na macOS/Linux,
`;` na Windows) i uruchom ponownie serwer po zmianie tej konfiguracji.
Bez tego ustawienia kompilator dziedziczy zwykły `PATH` procesu Django.

Nieudana kompilacja blokuje obsługę stron i API. `runserver` zwraca stronę
błędu 503 albo JSON dla API. Obie odpowiedzi zawierają opis problemu,
a szczegóły kompilatora pozostają w terminalu. Serwer nadal działa. Popraw kod
i odśwież stronę — nowe źródła są sprawdzane od razu. Ponowienie tej samej
nieudanej kompilacji ma odstęp co najmniej 5 sekund. Pliki statyczne i healthchecki
nie uruchamiają buildu. Mechanizm działa też z `--noreload`, bez osobnego procesu
watchera, ale nie przeładowuje otwartych kart ani nie zapewnia HMR. Po zmianie
odśwież przeglądarkę, aby pobrać nowy JavaScript.

Opcjonalnie można uruchomić `pnpm --dir frontend/app dev` w drugim terminalu,
a Django przez `manage.py runserver --no-frontend-build`. Ten wariant obserwuje
źródła przez esbuild; nie sprawdza typów i wymaga odświeżenia przeglądarki.
Nie łącz obu mechanizmów budowania. Automatyczna kompilacja dotyczy wyłącznie
developerskiego `runserver` z `DEBUG=true`; WSGI/ASGI, migracje, testy i produkcja
zachowują jawny build. Nie obejmuje osobnego `frontend/board`.
Sprawdzanie typów wykonuje
`pnpm --dir frontend/app typecheck`; produkcyjny `build` też je uruchamia.
`pnpm --dir frontend/app test` uruchamia testy kontrolera nawigacji w Node.js,
z rzeczywistym kodem TypeScript bundlowanym przez esbuild i zastąpionymi
granicami HTTP/renderowania. Obejmują zmianę Workspace, przekierowania,
oczekiwanie na zapis i odrzucenie wyjścia po błędzie zapisu.
Regresje podsumowania Przestrzeni wykonują rzeczywiste callbacki wykresów,
przełączania liczb/procentów i sortowania, a także cykl obserwatora animacji,
fokus, Escape, zera i ograniczenie ruchu. Interakcje i style podsumowania
opisuje [standard UI](UI.md).
Każdy status w `summary.statuses` zawiera `path`: geometrię łuku SVG wyliczaną
przez `spaces.summary.status_arc_path`. React i pierwszy render Django używają
tej samej ścieżki; wcześniejsze `arc`, `gap` i `offset` pozostają w odpowiedzi
dla zgodności. Testy backendu obejmują granice segmentów oraz udziały 0% i 100%.
`pnpm --dir frontend/app format:check` sprawdza format źródeł;
`pnpm --dir frontend/app format` go poprawia.

Przestrzeń i Dysk korzystają ze wspólnej strony „Udostępnienia” i „Linki do
dołączenia”. Adaptery `spaces.space_team.sharing_target` i
`documents.sharing.sharing_target` wyznaczają odziedziczony lub bezpośredni
dostęp. Stary kontrakt Przestrzeni `team` nadal obsługuje dotychczasowe adresy
i zapis szkicu, a ustawienia nowego dysku zachowują wybór osób przy tworzeniu.

esbuild zapisuje lokalne pliki z hashem, osobne chunki i informacje licencyjne
w ignorowanym katalogu `static/frontend/`. `manifest.json` wskazuje bieżący
plik wejściowy, a tag `backend/core/templatetags/frontend.py` buduje jego URL przez
mechanizm Django `static`. Brak buildu daje jawny błąd konfiguracji.
Zbuduj frontend także przed testami renderującymi przeniesione ekrany.

Git nie cofa ignorowanego `static/frontend/manifest.json` ani bundli.
Automatyczny build w `runserver` zapobiega użyciu plików z innej wersji źródeł.
Przy wyłączonym mechanizmie po zmianie gałęzi lub przywróceniu kodu wykonaj
`pnpm --dir frontend/app build` i odśwież otwarte karty. Niezgodny bundle może
oczekiwać pól nieobecnych w API i wyświetlić „Nie udało się wyświetlić ekranu.”
mimo poprawnej odpowiedzi serwera.

Wdrożenie wymaga `pnpm install --frozen-lockfile`, `pnpm build`, a następnie
`manage.py collectstatic` i standardowego wdrożenia Django. Zachowaj poprzednie
chunki podczas wymiany wersji, aby otwarte karty mogły dokończyć ich pobieranie.
Node i pnpm są potrzebne podczas budowania; nie są procesami aplikacji w produkcji.
Domyślna instalacja produkcyjna obsługuje HTTP przez IP na porcie 8080.
Kopiowanie ID zadania używa `shared/clipboard.ts`: przy braku Clipboard API
korzysta z istniejącego wzorca `execCommand('copy')`, usuwa pole tymczasowe
i przywraca fokus; niepowodzenie pokazuje dotychczasowy komunikat błędu.
Pakiet tablicy nadal buduje się osobno według [OFFICE.md](OFFICE.md).

[Produkcyjny Dockerfile](../deploy/Dockerfile) buduje oba pakiety w etapie Node,
a następnie kopiuje bundle do obrazu backendu. Django wykonuje `collectstatic`
do trwałego wolumenu serwowanego przez Nginx. [Instalator i pięć usług](PRODUCTION.md).

## Podział źródeł i cykl życia

Nagłówki wszystkich aktywnych stron współdzielą `shared/PageHeader.tsx`;
wzorcem jest otwarta Przestrzeń. `heading` i `actions` trafiają do
istniejących `tasks-titlebar-left` i `tasks-titlebar-actions`. Opcjonalne
`navigation` zawiera `shared/PageTabs.tsx`: cały nagłówek staje się jedną
grupą z linią pod zakładkami. `className` dotyczy wiersza tytułu,
`groupClassName` całej grupy. Strony bez zakładek mają pojedynczy wiersz.
`PageHeader` nie dodaje ikony przy tytule. Tylko nagłówek otwartej Przestrzeni
przekazuje własny awatar w `heading`; pozostałe strony mają tekstowy tytuł.
`PageTabs` przekazuje ref i atrybuty ARIA, zachowując linki, obsługę klawiatury,
stan i działania modułu. Jego użycie wewnątrz panelu nie przenosi nawigacji
panelu do góry strony.

`components/page-header.css` i tokeny `--page-title-*` / `--page-header-*`
wiążą tytuł, odstępy oraz aktywne zakładki z jednym wzorcem, także
w pierwszym renderze Django.

Dolne paski narzędzi współdzielą `shared/DirectoryToolbar.tsx` i
`components/app-toolbar.css`, zgodnie z [ustawieniami Przestrzeni](UI.md#wspólny-dolny-pasek-narzędzi).
Po lewej są licznik, kontrolki widoku, filtry i sortowanie w `filters` oraz
wyszukiwarka w `search`. W tym samym wierszu po prawej `actions` zawiera
działania listy, np. eksport i „Utwórz”. Po zaznaczeniu wierszy
`selectionActions` zajmuje ich miejsce. `Toolbar` renderuje `div` i pozwala
osadzić osobny formularz wyszukiwania. `DirectoryToolbar` sam jest formularzem,
a `children` może zawierać ukryte pola. Domyślny przycisk wysłania obsługuje
Enter w wyszukiwarce listy także po otwarciu paneli z własnymi polami
wyszukiwania. `spaces/ViewToolbar` jest adapterem przekazującym `children`
do `filters`. Aktywne filtry i informacja o zakresie wyników używają
`app-toolbar__summary` wewnątrz `filters`. Przenoszenie zaznaczonych zadań
w Backlogu korzysta z `app-toolbar__selection` w `selectionTools`.
`ItemSummaryFilter` współdzieli opis i usuwanie filtra podsumowania między
widokami Przestrzeni, z resetem limitów przez istniejący `changeQuery`.
Django Backlog umieszcza formularze GET filtrów i POST operacji jako sąsiadów
we wspólnej powłoce, zachowując obsługę `data-backlog-bulk`.
`shared/ToolbarQueryPanel.tsx` współdzieli przyciski, listę pól, wyszukiwanie
opcji, stan aktywny oraz „Domyślnie”. Wybór opcji aktualizuje dane w miejscu.
Katalogi z adresami od serwera przekazują je do `changeQuery`, a lokalne
tabele filtrują lub sortują wczytane wiersze. Opcje zachowują semantykę
danego ekranu. W formularzu z natywnymi polami `layer={false}` pozostawia
je wewnątrz formularza.

Pierwszy render Django używa `app-toolbar` oraz slotów w kolejności DOM
`app-toolbar__controls`, `app-toolbar__search`, `app-toolbar__actions`,
obok dotychczasowych klas i atrybutów JS. Ta sama kolejność w React odpowiada
kolejności klawiatury, bez dodatkowej powłoki grup. Wyszukiwarka zaczyna się
za kontrolkami, a działania są odsuwane do prawej przez `margin-left: auto`.
`Toolbar` i `DirectoryToolbar` przełączają stany listy według `selectionCount`.
Licznik „Zaznaczono (n)” z `role="status"` pozostaje po lewej.
`ToolbarSelectionActions` w `selectionActions` wyświetla „Edytuj” i „Usuń”
po prawej. Moduł przekazuje obsługę obu działań i ustala, które są wyłączone.
Szablony używają `data-toolbar-selection-count`, `data-toolbar-selection-actions`
i opcjonalnie `data-toolbar-selection-tools` dla dodatkowych kontrolek.
Klasę `app-toolbar--switch-on-selection` i atrybuty slotów współdzieli pierwszy
render Django. Kontrolki pozostają zamontowane, więc odznaczenie odtwarza stan
wyszukiwarki. `ToolbarQueryOptions` i `toolbar_query_options.html` konsumują
ten sam zestaw opcji adresowanych przez serwer. Zmiana kryteriów resetuje okno
wyników, a „Pokaż więcej” zachowuje kryteria i bieżące zaznaczenie.
Slot `search` opakowuje istniejące pola i formularze w `details`. Zwinięcie
ukrywa pole, które zachowuje wartość i powiązanie z formularzem. Wspólny
`static/js/toolbar-search.js` obsługuje fokus i klawisz Escape. Gdy wyszukiwanie
przeładowuje bieżący ekran podczas pisania, pole pozostaje rozwinięte i ma
fokus. W pierwszym renderze szablony współdzielą
`core/includes/toolbar_search_toggle.html`.
Token `--app-toolbar-control-height` pobiera wysokość przycisków, pól wyboru
i wyszukiwarki z `--action-height`. Wartość domyślna to 40 px, a na ekranie
do 767 px wynosi 38 px. Minimalna wysokość paska obejmuje jeden wiersz
i dwa odstępy `--app-toolbar-padding-y`. Poniżej 768 px szerokości paska
rozwinięta wyszukiwarka zajmuje pełny wiersz. Działania pozostają po prawej.
W Raportach pola okresu i sprintu zwężają się razem z paskiem, żeby zostawić
miejsce na odświeżanie i „Utwórz raport”. Każdy wiersz ma własne pobieranie XLSX i CSV.
`app-toolbar--embedded` zeruje wyłącznie padding poziomy, gdy zapewnia go
rodzic. Kontenery treści nie dokładają górnego paddingu ani odstępu `gap`
na granicy z paskiem; odstępy między dalszymi panelami pozostają domenowe.
Pasek ustawień Przestrzeni również nie ma dodatkowych pionowych marginesów.
Komponenty nie przejmują stanu filtrów, adresów, uprawnień ani działań
modułu; zachowują również warunki dostępności akcji zaznaczonych wierszy.
Nie dodają nowych funkcji ani usuniętych menu trzech pasków.
[Schematy i bieżące punkty odniesienia](UI.md#obowiązujący-wzorzec--zacznij-tutaj).

Tabele danych React i pierwszego renderu Django współdzielą
`components/data-table.css`, `app-data-table` oraz tokeny `--data-table-*`.
Wzorcem wizualnym jest `tags/TagsPage.tsx`. Siatki oznaczają nagłówek
`app-table-header`, wiersz `app-table-row`, a komórki przez `data-column`,
role ARIA albo `app-table-cell`. Natywne tabele używają dodatkowo
`app-data-table--native` i `app-table-heading` wokół ikony oraz etykiety.
W siatkach z regulacją szerokości ustaw `grow: true` na jednej kolumnie
tekstowej. [useTableWidths](../frontend/app/src/shared/table.tsx) traktuje
jej `width` jako minimum, a do podziału reszty panelu używa `1fr`.
Pierwszy render Django powinien mieć taki sam tor `minmax(…px, 1fr)`.
Uchwyt mierzy bieżącą szerokość komórki. Ręczna zmiana zastępuje elastyczny
tor stałym do czasu przywrócenia wartości domyślnej dwuklikiem lub klawiszem
Home. W połączeniu z Shift taki reset obejmuje wszystkie kolumny. Kolumna
`select` pobiera szerokość z CSS również po odtworzeniu preferencji.

`LocalDirectoryTable`, `Members`, katalogi i natywne tabele raportów/plików
zachowują własne dane, kolumny, przewijanie i działania. Kontrakt nie dotyczy
Gantta ani treści importowanych arkuszy. [Szkic i parametry](UI.md#tabele-według-tagów).

Przyciski trzech pasków oraz całe powiązane menu są usunięte z katalogów,
członków, dziennika pracy, plików/kafelków, Backlogu, powiadomień i gadżetów.
W tabelach usunięte są także ich nagłówki, komórki i tory siatki.
Pozostałe istniejące skróty (np. ołówek, informacje, notatki i przełączanie
Workspace) zachowują swoje funkcje. `tasks-directory-menu-sheet` pozostaje
historyczną nazwą wariantu sterującego siatką i zmianą szerokości; nie tworzy
przycisku menu. `useTableWidths` i `tasks.js` odczytują
preferencje dawnych schematów kolumn i pomijają usuniętą kolumnę.
Usunięcie kontrolek nie usuwa endpointów ani zasad uprawnień backendu.

Formularze modalne współdzielą `forms/FormDialog.tsx`. `FormLayout` układa
nazwę lub tytuł i opcjonalną widoczność, opis na pełną szerokość oraz
pozostałe pola w jednej lub dwóch kolumnach. Wspólny CSS umieszcza
`FieldLabel` i zwykłe etykiety nad kontrolkami, etykiety pojedynczych pól
wyboru obok nich, a błędy pod kontrolkami. Obejmuje pierwszy render Django
oraz kontrolki w kontenerze `react-field-control`.

`ItemForm.field_sections` grupuje widoczne właściwości zadania, terminy
i pola dodatkowe po uwzględnieniu konfiguracji Przestrzeni. Szablon
`core/includes/modal_form_fields.html` odczytuje te grupy bezpośrednio.
`form_payload` przekazuje je do Reacta w opcjonalnym `field_sections`
jako listy nazw HTML z prefiksami. `FormLayout` renderuje niepuste grupy
w kolejności klawiatury, w maksymalnie trzech kolumnach. Pola ukryte
pozostają w formularzu. Podział na sekcje nie zmienia kolejności walidacji.

`FormFields` włącza ten układ przez `layout`; domyślny wariant pozostaje
bez kontenera dla konfiguracji i osadzonych kontrolek. `PulpitFields` oraz
zakładki Filtrów zachowują warunkową widoczność swoich pól we wspólnym układzie.
Osobne edytory Kalendarza, Dysku, Workspace i profilu stosują klasy
`app-form-*` z `modal-system.css`. Zmiana kolejności jest częścią renderowania,
bez przenoszenia kontrolek przez JS i bez zmiany zapisu lub ACL.
Szczegóły i responsywność: [standard modali](UI.md#6-modale).

`shared/Modal` przyjmuje jawny rozmiar `size="panel"` (domyślny) albo
`size="compact"`. `FormDialog` i `tasks/SchemaDialog` odczytują go ze
`schema.compact`; udostępnianie zadania i zmiana roli zachowują małe okno
zgodne z pierwszym renderem Django. Escape, krzyżyk, tło i przyciski
`data-close-modal` przechodzą przez `AncoreTaskModals`. React odmontowuje
okno po `ancore:task-modal-closed`, po zakończeniu animacji zarówno małego,
jak i dużego panelu. Ochrona szkicu i blokada podczas zapisu pozostają
w zdarzeniu `ancore:task-modal-before-close`.
Przy pobieraniu formularza `usePageActions` oraz ekrany Przestrzeni i zadań
zapamiętują kontrolkę otwierającą przed jej wyłączeniem. `returnFocus`
przekazuje ją do `FormDialog`/`Modal` i wspólnego managera okien; zamknięcie
wraca do tej kontrolki, jeżeli nadal istnieje, zamiast do `body`.

`shared/FieldLabel.tsx` renderuje etykietę i opcjonalny znak „!” z pomocą pola.
`static/js/field-help.js` obsługuje wspólny kontrakt Reacta i szablonów Django
przez delegowane zdarzenia, bez ponownego podpinania listenerów przy nawigacji.
Treść dymka pozostaje w formularzu i jest pozycjonowana przez
`AncoreDropdownLayer`; zachowuje ID używane w `aria-describedby` kontrolki.
Pomoc otwiera się przez hover/fokus oraz kliknięcie/dotyk, nie wysyła formularza
i nie zmienia jego szkicu. Escape zamyka dymek przed oknem formularza.

- `frontend/app/src/main.tsx` montuje moduł na pierwszym wejściu i
  `ancore:content-loaded`, a odmontowuje na `ancore:content-unloading`.
  Import modułu jest odroczony; odłączony kontener nie zostaje zamontowany.
  `AncoreReactRuntime.dispose()` odłącza poprzednią wersję entry pointu
  przed rejestracją nowego hasha podczas częściowej nawigacji.
- Osobny korzeń `[data-react-global-panels]` montuje `src/shell/Shell.tsx`
  z menu, nagłówkiem i `GlobalPanels.tsx`; pozostaje aktywny podczas nawigacji.
  React tworzy hosty wyszukiwania, przycisków, powiadomień, komunikatów i Stickera.
  `dispose()` odłącza także ten korzeń po zmianie bundla. Szablon udostępnia
  konfigurację przez `global_panels_bootstrap` i bezpieczny `json_script`.
  `shell/TopNavigation` dostosowuje menu w nagłówku do trybu strony.
  Aktywna powłoka nie odczytuje ani nie zapisuje preferencji dawnego
  lewego panelu. `useShellLayout` zachowuje preferencję zwinięcia prawego
  panelu na komputerze w `ancoreRightSidebarCollapsed`. Otwarcie szuflady
  na wąskim ekranie jest tymczasowe. `shell/SidebarEdgeToggle` korzysta
  z `toggleRight`, etykiety i `aria-expanded`. Uchwyt pozostaje poza panelem,
  a po zwinięciu jest przy prawej krawędzi okna. Escape i kliknięcie tła
  przywracają fokus przyciskowi, który otworzył szufladę.
  Bootstrap odtwarza klasę przed CSS. Wspólny `layout/panels.css`
  oraz `useShellLayout` obsługują też stały uchwyt lewej krawędzi prawego
  panelu, renderowany przez Shell poza przewijaną zawartością. Preferencja
  `ancoreRightSidebarWidth` jest wspólna dla zwykłego panelu, planu Kalendarza
  i zadania. Dwuklik przywraca domyślną szerokość z tokenów CSS.
  Bootstrap po odczycie tokenów CSS odtwarza poprawną liczbę z zakresu
  240–520px, ograniczoną dostępną przestrzenią. Hook zachowuje oryginalną
  preferencję po zwężeniu okna, uwzględnia `--app-ui-scale` w przeciąganiu
  oraz sprząta przechwycenie wskaźnika po anulowaniu, zwinięciu i zmianie
  rozmiaru okna. `shell/sidebarSizing.ts` ogranicza szerokość prawego panelu
  z uwzględnieniem skali, odstępów i przestrzeni na treść. W trybie szuflady
  zmiana rozmiaru jest wyłączona. `layout/panels.css` pozostawia po lewej
  tylko `--app-shell-gap` dla treści i zasłony ładowania.
  [Kontrakt UI](UI.md#wspólna-powłoka-react).
  Host `#app-right-sidebar-content` znajduje się poza oboma korzeniami React.
  `shared/RightSidebarContent` przekazuje do niego właściwości zadania
  bez utraty stanu przy montowaniu Shell. Pierwszy render
  Django umieszcza tę zawartość w bloku `right_sidebar`; montowanie strony
  usuwa `[data-right-sidebar-fallback]`. `TaskPage` pokazuje w portalu wartości
  do odczytu. Opuszczenie strony usuwa portal.
  `CalendarPage` utrzymuje wybór dnia i widoku niezależnie od widoczności
  panelu. Zwijaniem steruje wyłącznie powłoka. „+N więcej” otwiera dany dzień
  w głównym kalendarzu, udostępniając wszystkie pozycje; adapter `calendar.js`
  zachowuje to samo działanie. Na stronie Kalendarza, Przestrzeni i pozostałych
  stronach poza Dyskiem `shell/TodaySidebar.tsx` renderuje identyczny mini kalendarz oraz
  listę „Plan na dziś”. Kalendarz nie tworzy własnego portalu „Plan dnia”;
  jego szablon dziedziczy domyślny blok prawego paska. `shell.sidebar_url`
  wskazuje scoped `calendar/sidebar/`, odczytywany przez istniejące API stron.
  Jest pusty dla szczegółów zadania, katalogów Dysku i przy wyłączonym
  module Kalendarza. Podczas edycji układu Pulpitu katalog zajmuje ten sam
  host, a CSS ukrywa `TodaySidebar` do czasu odmontowania katalogu.
  `planner/sidebar.py` zwraca `today`,
  `time_zone`, `tasks_enabled`, `entries`, `groups` i `pagination`. Wspólna lista obejmuje
  `CalendarEvent` zachodzące na dzisiejszy lokalny dzień oraz niezakończone
  `SpaceTask` z dzisiejszym terminem. Dane są ograniczone do właściciela
  i aktywnego Workspace, a zadania także przez `spaces.access.visible_to`.
  Przypisanie wykonawcy nie zmienia zakresu dostępu. Przedział dnia jest
  lewostronnie domknięty; wydarzenie kończące się o jego początku jest pomijane,
  a punktowe wydarzenie w tym dniu jest uwzględnione. Całodzienne są pierwsze,
  następnie obowiązuje czas rozpoczęcia/terminu i stabilny identyfikator.
  Każdy wpis ma `id` z prefiksem źródła, `source`, `title`, `url`, `subtitle`,
  `starts_at`, `time_label` oraz `color` (bezpieczny HEX dla wydarzeń).
  Zadania dodatkowo przekazują `key`, `space_id`, `space_name`, `priority`, `priority_label`,
  `status`, `status_label` i `status_color` dla kompaktowego wiersza zgodnego
  z listą Przestrzeni. `status` określa kategorię ikony; etykieta i kolor
  pochodzą z konfiguracji etapu `WorkItem.status`. Te same dane i wspólny
  styl ikon wykorzystuje pierwszy render Django. Dotychczasowe `subtitle`
  zachowuje klucz i nazwę Przestrzeni, a dla wydarzeń „Kalendarz”.
  Po zastosowaniu wspólnego okna `groups` układa te same wpisy w obiekty
  `{id, label, entries}`: `space:<pk>` w kolejności pierwszego wystąpienia
  zadania, a `events` („Kalendarz”) na końcu. Puste grupy są pomijane,
  identyczne nazwy Przestrzeni pozostają osobne. `entries` zachowuje płaski
  kontrakt chronologiczny i służy do licznika doładowania; licznik grupy
  określa liczbę jej doładowanych wpisów. React i SSR używają tych samych grup.
  `StatusGroup` ma stabilny klucz z adresu panelu i ID grupy, zachowując
  zwinięcie podczas odświeżenia lub rozszerzenia okna.
  `sidebar_task_limit`
  steruje wspólnym oknem `core.list_window` po 20 wyników bez kolizji
  z listą głównej strony. React używa `shared/LoadMore`, a pierwszy render
  Django zachowuje parametry strony w linku kolejnej porcji.
  Pierwszy render korzysta z tagu `default_today_sidebar` tylko w domyślnym
  bloku. React anuluje odczyt po opuszczeniu strony i odświeża listę oraz datę
  otwartego panelu co minutę i po powrocie fokusu okna, zachowując doładowane
  okno. Błąd odczytu zachowuje wyniki i pozwala ponowić żądanie; odmowa dostępu
  usuwa poprzednie wiersze. `ancore:calendar-changed` po zapisie/usunięciu
  wydarzenia odświeża panel i anuluje odczyt rozpoczęty przed zmianą.
  Wyłączenie Przestrzeni pomija zadania, ale pozostawia wydarzenia.
  Błąd nie blokuje nawigacji po kalendarzu. Kliknięcie dnia używa istniejącego
  `calendar/?date=YYYY-MM-DD`.
  Mini kalendarz i przewijany plan dnia wypełniają wysokość prawego paska;
  wygląd i szerokość określa wspólna powłoka, bez wewnętrznej pływającej karty.
  Mobilna szuflada blokuje zawartość strony z pominięciem `#app-page-modals`.
  `shared/inert.ts` liczy aktywne blokady tła wspólne dla `useShellLayout`
  i `Modal`; przywraca wcześniejszy stan dopiero po zwolnieniu ostatniej.
  Otwarty formularz pozostaje dostępny, również przy zmianie
  szerokości, a zamknięcie okna nie odblokowuje tła nadal otwartej szuflady.
- `PageApp.tsx` ładuje osobne chunki ekranów z `src/calendar/`, `src/dashboard/`,
  `src/spaces/`, `src/tasks/`, `src/tags/`, `src/filters/`, `src/pulpits/`, `src/documents/`, `src/workspaces/`, `src/accounts/` i `src/forms/`.
  `backend/core/frontend.py` jawnie rejestruje
  wspierane szablony oraz serializery; pozostałe ekrany zachowują dotychczasowy tryb.
- `src/shared/` zawiera klienta API oraz adaptery istniejących ikon,
  dropdownów i custom selectów. Zmiany DOM wykonywane przez wspólne helpery
  są zamknięte w osobnych kontenerach, których wnętrza nie renderuje React.
  `shared/Icon` odczytuje nazwę symbolu z `AncoreIcons.safeName` i renderuje
  bezpośrednio `<svg><use … /></svg>`. Szablony aplikacji i logowania podają
  adres [arkusza Marathon](../static/img/marathon/icons.svg) w `data-icon-sprite`
  na `body`. [Adapter](../static/js/ancore-icons.js) zamienia znaczniki `data-icon`
  na SVG i pomija gotowe ikony z pasującym `data-icon-source` przy kolejnych
  zdarzeniach `ancore:content-loaded`.
  [CatalogIcon](../frontend/app/src/shared/CatalogIcon.tsx) i
  [szablon Django](../backend/core/templates/core/includes/catalog_icon.html)
  pokazują stały symbol `layout-dashboard` lub `filter` oraz zapisany `color`.
  Katalog, menu i wyniki wyszukiwania korzystają z tych samych pól `icon` i `color`.
  [IconColorField](../frontend/app/src/documents/IconColorField.tsx) obsługuje
  Dyski, foldery, Pulpity i Filtry. Wartość domyślną przekazuje `default_color`.
  [IconColorForm](../backend/core/icon_colors.py) sprawdza format i zachowuje
  zapisany kolor przy braku pola w starszym formularzu.
  Selecty z ukrytą etykietą zachowują geometrię `tasks-inline-select` przez
  `react-select-inline`; adapter formularzy uwzględnia techniczne fieldsety
  oraz kontenery kontrolek. [Szczegóły układu](UI.md#ekrany-react-podczas-migracji).
  `useTableWidths` obsługuje szerokości kolumn Tagów z osobnymi
  kluczami localStorage dla zwykłego i scoped adresu (`tasks`/`workplaces`).
- Powłokę zapewnia `core/base.html`, a modal używa `AncoreTaskModals`,
  obsługi Escape, fokusu, `inert` i potwierdzenia porzucenia zmian.
  Wspólny kontrakt okna jest w `static/js/task-modals.js`; `tasks.js` korzysta
  z niego także na starszych ekranach. Styl pochodzi z istniejącego CSS. Nie wprowadzono nowego systemu UI.
- `tasks.js`, `spaces.js`, `calendar.js`, `for-you.js`, `settings.js`,
  `task-filters.js`, `pulpits.js`, `documents.js`, `office.js`, `office-suite.js`, `workplace-team.js`
  i `task-work-log.js` pomijają interakcje strony
  z `[data-react-root="page"]`.
  Nie mogą przestawiać ani podmieniać DOM należącego do Reacta.

Szablon zawiera podstawową listę przed zamontowaniem Reacta. Interakcje Reacta
wymagają JavaScriptu. Dotychczasowe endpointy formularzy HTML i POST pozostają
zgodne; nie stanowią osobnego nowego modułu biznesowego.

Po porządkowaniu z 18.10.2026 stare ekrany Tasks/Kanbana/Kontaktów i skrypt
`project-templates.js` są usunięte. Wspólne include'y Tasks, adaptery JS
oraz CSS pozostają częścią pierwszego renderu i aktualnych ekranów Reacta.
Serializer tagów korzysta z `tasks.tag_directory`, bez importowania
historycznych widoków. Kontrakt API i klasy interfejsu pozostały zachowane.

## API ekranów v1

`GET /api/v1/page/?url=<lokalny_adres>` i scoped wariant
`/workplaces/<slug>/api/v1/page/` zwracają `{type, title, url, api_url, data}`.
`POST` pod ten sam endpoint deleguje formularz do jawnie dopuszczonej
operacji domenowej. Przekierowanie po zapisie staje się `{redirect: adres}`;
walidacja zachowuje HTTP 400 i definicję pól/błędy danego ekranu. JSON nie
zawiera wyrenderowanych fragmentów interfejsu. Opis zadania zachowuje HTML
użytkownika, filtrowany w edytorze tą samą listą dozwolonych znaczników co wcześniej. Nieznana trasa/operacja nie jest dowolnym proxy.
Adresy zewnętrzne są odrzucane, a scoped cel musi należeć do bieżącego Workspace.

`core/frontend.render` używa jawnego serializera dla przeniesionego szablonu.
Przy zwykłym wejściu zachowuje jego kontekst i podstawowy HTML oraz przekazuje
bezpieczny `json_script` do Reacta. Przy żądaniu API zwraca wyłącznie dane.
Dzięki temu te same widoki i formularze zachowują ACL, blokady transakcyjne,
sygnały, walidację relacji, numerację i historię. Ten adapter jest warstwą
migracji, a nie niezależnym drugim zestawem operacji biznesowych.

`form_payload` serializuje wyłącznie pola i opcje dozwolone przez oryginalny
formularz. Zachowuje typy kontrolek, ukryte/wyłączone pola, wybory wielokrotne,
błędy, awatary i ikony, a dla formsetów także management form oraz brak
przeglądarkowego `required` w pustych wierszach. `name` pozostaje nazwą HTML
używaną w POST (np. `subtask-description`), a `field_name` zawiera nazwę pola
Django bez prefiksu (`description`). Wspólny układ korzysta z `field_name`,
z fallbackiem do `name` dla schematów bez tych metadanych; nie zmienia nazw
ani ID kontrolek. Dotyczy to również schematów zwracanych po błędzie walidacji.
Pliki są wysyłane jako
`FormData`, bez ręcznego nagłówka multipart. Pobieranie pozostaje pod
kontrolowanymi adresami domenowymi, z dotychczasowym prywatnym storage.

Strona `space-task-edit` otwiera `TaskEditForm`, wariant `DetailForm` z wyborem
etapu, w ramach wspólnej nawigacji, również pod adresem scoped. Formularz
wysyła zmienione pola po wybraniu „Zapisz”. Django używa wspólnego zapisu
właściwości zadania i zwraca schemat z błędami walidacji albo przekierowanie
do szczegółów po sukcesie.
Pierwszy render Django zawiera działający formularz POST.

`space-task` przekazuje zapisane dane i bezpieczny HTML opisu do przeglądu.
Opis zachowuje akapity i podstawowe formatowanie. Formularze współpracy
używają jawnych operacji szczegółów, np. `comment` i `attachment`.
Po udanym POST błąd kolejnego GET udostępnia „Odśwież zadanie”, które
ponawia odczyt. Wysłany komentarz i zapisane pliki są usuwane ze szkicu.
Formularz zapisanego podzadania lub wpisu czasu blokuje kolejną wysyłkę
i potwierdza zapis. Błąd POST zachowuje niezapisany szkic do ponowienia.
`TaskPage` pokazuje `start_at` i `due_at` razem w sekcji dat. Formularz
edycji waliduje zakres dat razem z godzinami i zapisuje zmianę rozpoczęcia
w historii. Oś czasu używa tych samych wartości.
Podzadanie nie montuje własnego `TaskPage`: jego adres zwraca przekierowanie
do `tab=subtasks` zadania głównego po kontroli dostępu. Tytuł na liście rodzica
otwiera istniejący `FormDialog` przez `edit_url`.
Zapis okna odświeża dane rodzica bez nawigacji. Błąd samego odczytu po zapisie
pokazuje „Odśwież zadanie” i nie powtarza mutacji. Obserwator widzi tytuł bez
linku edycji. Formularz podzadania ma osobne identyfikatory kontrolek, także
po walidacji, aby etykiety i podglądy wyborów nie wskazywały formularza rodzica.
`SubtaskForm` dostarcza wspólny schemat dodawania (`SchemaDialog`, prefiks
`subtask-`) i edycji (`FormDialog`): tytuł, opis, status, priorytet, wykonawca,
typ zgłoszenia, rozpoczęcie, termin zakończenia i punkty. Oba okna korzystają
z istniejącego `FormLayout` oraz tych samych kontrolek; punkty pozostają
dostępne również poza Scrumem. Ukryta widoczność tworzenia zachowuje domyślną
prywatność i zgodność wcześniejszych żądań. Zapis edycji zmienia tylko pola
schematu, zachowując wcześniejsze powiązania i pozostałe dane planowania.
Pola dodatkowe zadania są widoczne w panelu właściwości. Strona „Edytuj zadanie”
udostępnia ich kontrolki i pokazuje błędy walidacji.
Niezmieniane relacje zachowują wartości również po odebraniu dostępu do epika
lub usunięciu wykonawcy z Workspace, bez dodawania ich do dostępnych wyborów.
Niewysłany tekst komentarza albo wybrane pliki uruchamiają wspólne ostrzeżenie
przed opuszczeniem zadania i zamknięciem karty. Anulowanie pozostawia szkic;
udane wysłanie lub ręczne wyczyszczenie usuwa ostrzeżenie. Zgoda na odrzucenie
zmian formularza dotyczy jednej próby nawigacji, więc błąd pobrania lub blokada
innego formularza nie wyłącza ochrony przy następnej próbie.
Tablica/backlog przekazują istniejące migawki statusu, sprintu, rankingu
oraz sąsiadów. Odrzucony konflikt nie zmienia częściowo kolejności.
Konfiguracja zachowuje kontrolę rewizji i ochronę używanych statusów/typów.

Tagi i Filtry mają jawne serializery `backend/spaces/tag_frontend.py` oraz
`backend/dashboard/filter_frontend.py`. Formularz otwierany nad katalogiem/wynikami
jest w `data.modal`, z autoryzowanym schematem pól i dodatkowymi wartościami
akcji/powrotu. Nieprawidłowy zapis zwraca HTTP 400 z tym samym modalem;
React pokazuje błędy bez zamykania okna. Puste notatki w API zwracają HTTP 400.
Endpoint zbiorczego usuwania tagów przyjmuje wielokrotny `tag_ids` w FormData
i zachowuje atomową kontrolę wszystkich identyfikatorów. Katalog otwiera
formularz edycji z paska narzędzi po zaznaczeniu jednego wiersza. Wiersze
zawierają pole zaznaczenia i dane tagu. API notatek nadal wymaga autorstwa
przy edycji wpisu.
Wyniki Filtrów zawsze przechodzą przez bieżące ACL zadań; udostępnienie definicji
nie rozszerza dostępu. Rewizje i blokady nadal obsługują oryginalne widoki.
W niezapisanym wyszukiwaniu `basic_available` pokazuje „Filtruj”, gdy pasek
może odtworzyć warunki lub gdy zostały z niego przesłane. Pozostałe zapytania
wyświetlają wynik i pozwalają wyczyścić kryteria. Zapisany filtr używa `q` i `sort`
do wyszukiwania i sortowania wyników swojej definicji. Oba parametry przechodzą
do okna kolejnych wyników i nie zmieniają `jql` używanego przy zapisie.
Pasek zachowuje jawne warunki `jql` przekazane w starszym adresie. Serwer ignoruje `mode`.
Starsze nagłówki `X-Filter-Modal` i `X-Filter-Navigation` są usuwane przez
adapter, więc nie mogą przełączyć odpowiedzi API na fragment HTML.

Tworzenie filtra otrzymuje `filter_settings: "create"`. Wspólny `FormDialog`
otwiera formularz z bieżącymi warunkami niezapisanego wyszukiwania. Edycja
otrzymuje ekran `filter-settings` pod `settings/?section=filters&filter=<pk>`
z tym samym schematem formularza i powłoką ustawień Przestrzeni. Górne menu
trybu `filter-settings` prowadzi do wspólnych ekranów udostępnień i linków.
Adres z `tab=members` nadal otwiera wcześniejszy panel zgodności.
„Wróć” i „Anuluj” prowadzą do katalogu ustawień, a wspólna blokada
nawigacji pyta o porzucenie niezapisanych zmian.

`settings/?section=filters` używa ekranu `filter-directory` w wariancie
katalogu ustawień. Wyniki ograniczają się do filtrów dostępnych do zarządzania
w bieżącym Workspace. Linki wierszy otwierają ustawienia, a wyszukiwarka
i `LoadMore` zachowują kategorię. Starsze wejścia `edit/` oraz ich warianty
scoped przekierowują do wspólnego adresu. Formularz zachowuje dotychczasowy
endpoint zapisu.

Schemat `filter_rule_editor` zasila `RuleBuilder` w formularzach tworzenia
i edycji. Jeżeli edytor nie może przedstawić warunków, formularz przekazuje
pierwotną wartość `query` w ukrytym polu. Szablon zgodności Django również
przekazuje tę wartość w ukrytym polu. Zapisy ustawień zwracają świeży `form` i
`filter_team`. React aktualizuje formularz i tabelę na tej samej stronie.
Po utworzeniu filtra React korzysta z adresu `redirect`. API zwraca również
`filter_modal` dla zgodności ze starszymi odbiorcami.
Operacja udostępnienia zwraca poprzednią i nową rewizję. `EmbeddedForm`
aktualizuje token przy zgodności poprzedniej wartości, zachowując szkic
i wykrywanie zewnętrznych konfliktów. Endpointy `filter_sharing` sprawdzają
role oraz aktywny Workspace tak samo jak zwykły routing.
Globalne menu Filtrów, jego picker i wyszukiwanie definicji renderuje
`src/shell`; wyniki API zachowują ten sam zakres widoczności.

Pulpity używają `backend/dashboard/pulpit_frontend.py` i `src/pulpits/`. Odczyt gadżetu
zwraca dane odpowiednie dla rodzaju karty. `progress` zwraca liczniki i statusy,
`priorities` zwraca `priorities: [{key, label, count}]`, a `upcoming` i `overdue`
zwracają `items: [{key, title, space, due, url}]` z datą `due` w formacie `YYYY-MM-DD`.
Niedostępne źródło zwraca wyłącznie metadane gadżetu i `unavailable`, bez nazwy
prywatnej Przestrzeni ani jej liczników. Udostępnienie pulpitu nie rozszerza ACL
danych. Edycja gadżetów wymaga roli właściciela, administratora lub członka
konkretnego Pulpitu, niezależnie od roli Workspace.
Widok Django inicjalizuje pulpit domyślny przy pierwszym wejściu i później
odczytuje zapisany zestaw gadżetów. Po usunięciu pulpitu odpowiedź nawigacji zwraca
`redirect` do „Dla ciebie”, a powłoka pomija jego skrót. Katalog Pulpitów
w Ustawieniach używa istniejącego zaznaczenia wiersza i okna potwierdzenia
także dla pulpitu domyślnego.

`src/pulpits/DetailPage.tsx` renderuje edycję gadżetów i układu bezpośrednio
w głównej treści pulpitu. „Edytuj pulpit” przełącza szkic na tej samej stronie
i aktualizuje adres przez adapter nawigacji; „Gadżety i układ” oraz bezpośrednie
adresy otwierają ten sam edytor. `shared/DashboardCanvas.tsx` zapewnia siatkę
12 kolumn, uchwyty, rozmiary i mobilną kolejność jak w Podsumowaniu.
Pulpity wyświetlają w nagłówku edytowanego kafelka akcję usunięcia ze szkicu.
`src/pulpits/SettingsPage.tsx` zawiera tabelę dostępów i formularz ustawień
na osobnej stronie, z układem `space-settings-page` współdzielonym z Przestrzeniami.
Powłoka `pulpit-settings` otrzymuje `pulpit_settings` z linkami „Ustawienia”,
„Udostępnienia” i „Linki do dołączenia”. Wspólne ekrany dostępu mają własne
adresy, a pierwszy render menu zapewnia `core/includes/pulpit_settings_sidebar.html`.
„Wróć” prowadzi do katalogu ustawień pulpitów.
Katalog `settings/?section=pulpits` używa widoku `pulpit-directory` z linkami
do ustawień zarządzanych pulpitów, filtrem, wyszukiwarką i `LoadMore`.
Kolumna „Klucz” obok nazwy pokazuje istniejący liczbowy identyfikator pulpitu.
Wejścia z katalogu, podglądu i górnego menu korzystają ze zwykłej nawigacji JSON.
Bezpośrednie `edit/` i `access/`, także scoped, zarządzania oraz numeryczne,
otwierają tę samą stronę. `settings_tabs` zachowuje adresy i filtry, a zgodne
lokalne sekcje używają `#settings`, `#access` lub `tab=access` pod adresem
`settings/?section=pulpits&pulpit=<slug>`.
Zmiana fragmentu i zdarzenie `ancore:pulpit-settings-tab` synchronizują górne
menu z historią Wstecz/Dalej i zachowują zamontowany formularz ustawień.
`useDirtyGuard` chroni niezapisane ustawienia przy wyjściu. Zapis ustawień
pozostaje na stronie i odświeża nagłówek,
tytuł dokumentu oraz dane powłoki przez `ancore:pulpit-settings-saved`.
Zamknięcie respektuje `return_url`; nie dodano nowych endpointów zapisu.
Sekcja „Udostępnienia” używa `shared/MemberDirectory`, `shared/SharingDialog` oraz
pickera Workspace, tak jak Przestrzenie. Tabela ma po bokach odstępy
`--app-page-padding-x`, wyrównane do nagłówka i paska działań. Wypełnia pozostałą
wysokość i przewija się niezależnie od zwartego paska działań.
Sekcja nie ma dolnej stopki. Wariant `space-settings-table-body`
i pasek `tasks-filterbar--directory` obejmują React i pierwszy render Django;
istniejący formularz zgodności pod tabelą ma osobny obszar przewijania.
Pulpity i Przestrzenie używają `MemberDirectory` z pięcioma kolumnami,
kontrolowanym zaznaczaniem wierszy, Ctrl/Cmd+A oraz Escape. Akcje obejmują
wiersze oznaczone `can_change`. Po lewej są widoczność, filtr roli, sortowanie
i wyszukiwanie. Po prawej jest „Udostępnij” albo akcje zaznaczenia.
`SharingDialog` zatwierdza przyznanie dostępu i indywidualną lub zbiorczą
zmianę roli. Zmiana widoczności i odebranie dostępu mają okna potwierdzenia.
Po zatwierdzeniu operacji `shared/AccessEditor` wysyła FormData `action=save`,
`revision`, `visibility=private|workspace` oraz
`members=JSON.stringify([{user_id,role}])`, bez właściciela. Po pomyślnym
zapisie tabela przyjmuje dane z odpowiedzi. Backend waliduje całą listę przed
zapisem, chroni administratorów, sprawdza aktywne członkostwo Workspace
i podnosi rewizję raz. Błąd pozostawia okno do ponowienia operacji. Po 409
zamknięcie okna uruchamia odczyt aktualnego dostępu. Ekran umożliwia ponowienie
nieudanego odczytu.
Starsze POST `action=role|remove|visibility|share` pozostają zgodne.
`can_change_visibility` ogranicza kontrolkę do twórcy. Zmiana widoczności
wymaga czystego formularza ustawień i po zapisie unieważnia jego cache.
Zapis samych ustawień może uaktualnić rewizję dostępu. Pierwszy render
pokazuje pasek z przyciskami aktywowanymi przez React i formularz zgodności.
`pulpit_sharing.py` obsługuje
zwykłe/scoped `dashboards/<slug>/team/` i `team/candidates/`, także przez API strony.
Serializer przekazuje `team` z rewizją i `team_url`; tabela odświeża się po zapisie,
bez odmontowania szkicu ustawień. Wspólny `EmbeddedForm` obsługuje zapis,
błędy i fokus ustawień, w tym widoczności. Prywatny pulpit z odbiorcami zachowuje
wewnętrzną widoczność `selected`; pierwszy odbiorca ją ustawia, a usunięcie ostatniego
przywraca `private`. Zmiana na Workspace usuwa indywidualne udostępnienia.
Operacje blokują pulpit i ponownie weryfikują rolę oraz aktywne osoby Workspace.
`DashboardMembership` jest jawnym modelem istniejącej relacji `shared_with`;
migracja zachowuje dawnych odbiorców jako obserwatorów. Tabela i `SharingDialog`
obsługują zmianę roli. Administrator zarządza członkami i obserwatorami,
bez promowania administratorów i operacji na innych administratorach lub właścicielu.
Kontrakt `editable`/`manageable`/`deletable` rozdziela menu gadżetów, ustawień
i usuwania także w powłoce i szablonach. Widoczność i usunięcie Pulpitu są
zastrzeżone dla właściciela. Źródła danych nadal stosują uprawnienia oglądającego.
Po zapisie okno pozostaje otwarte. Bezpośrednio otwarte okno odmontowuje się przed
nawigacją, także po potwierdzeniu odrzucenia szkicu, aby uniknąć ponownego zamknięcia.
Zamknięcie chroni wszystkie szkice i po zmianie odświeża stronę w tle.
Konfiguracja pojedynczego gadżetu używa standardowego formularza modalnego
nad edytorem; zapis wraca do siatki z aktualną rewizją.

`data.grid` zawiera `{widgets: [{id,x,y,w,h}], revision, save_url, columns}`
i granice siatki. Edytor wysyła do `arrange` JSON `{revision, widgets}`;
nowy gadżet ma tymczasowy identyfikator `new-*` i `kind` wybrany w katalogu.
Brak istniejącego ID oznacza usunięcie, a odpowiedź `{saved, revision, page}`
zawiera aktualne dane i trwałe ID. Dodanie, usunięcie oraz geometria są jednym
zapisem; „Anuluj” odrzuca cały szkic. Błąd zachowuje szkic, a „Wczytaj aktualny
układ” po potwierdzeniu pobiera wersję serwera. Konfiguracja istniejącego gadżetu
jest dostępna po zapisaniu układu i odświeża rewizję bez opuszczania edytora.
Nowe karty pokazują dane dopiero po zapisie. Wspólny `shared/WidgetCatalog.tsx`
filtruje przewijaną listę według nazwy i opisu. W edycji Pulpitu
`RightSidebarContent` montuje wariant z kompaktowymi wierszami i ikonowymi
przyciskami dodawania. Przycisk nagłówka korzysta z `openRightSidebar`
i przenosi fokus do wyszukiwarki. Rozwinięcie jednego „Podglądu”
montuje `GadgetCard` z jawnymi danymi przykładowymi. Zmiana zapytania
zwija podgląd i czyści komunikat dodawania. Stan bez wyników pozwala
wyczyścić pole i odzyskać w nim fokus. Wynik dodawania jest widoczny
pod listą i ogłaszany w regionie statusu.

Podsumowanie korzysta z wariantu `Modal` i pokazuje wszystkie miniatury
przez ten sam `renderWidget` co siatka, z bieżącymi danymi i stanem „Dodano”.
`ResizeObserver` skaluje podglądy, a `inert` i `aria-hidden` wyłączają
interakcje. Pułapki fokusu modalu i szuflady pomijają elementy wewnątrz
`inert`. Katalog Pulpitów zawiera 25 rodzajów, a układ mieści do 25 kart.

Nowe karty przekazują listę zadań w `items`, zestawienie w `metrics` albo
dzienny wykres w `series`. `empty` opisuje pusty stan, a `unit` dodaje
jednostkę do licznika. `gadget_catalog` dostarcza przykładowe dane nowych
kart w `sample`, które przechodzą przez ten sam renderer co zapisane gadżety.

`dashboard.0008_dashboard_gadget_grid` dodaje `x/y/w/h` do `DashboardGadget`
i przenosi dotychczasowe kolumny na siatkę, zachowując konfiguracje.
`dashboard.0010_expand_gadget_catalog` rozszerza wybór do 25 rodzajów i
wydłuża pole `kind` bez modyfikowania zapisanych kart.
Odczyt starszych rekordów bez geometrii ustala pozycje bez zapisu. Serwer sprawdza
identyfikatory, kolizje, granice 12×200, rozmiary 4–12×5–16, limit i rewizję
pod blokadą pulpitu. Role i widoczność źródeł pozostają sprawdzane osobno.
Pierwszy render korzysta z tych samych prostokątów. Starsze API
`{layout, columns, revision}` i `gadget_quick_add` pozostają zgodne i aktualizują
geometrię; aktywny React nie używa kolumnowego autosave.
Jawna lista `JSON_BODY_VIEWS` przekazuje strukturalny JSON do widoków domenowych;
formularze nadal używają FormData. Adapter usuwa starsze nagłówki `X-Pulpit-Modal`
i `X-Pulpit-Navigation`. Usunięcie przekazuje `invalidated_return_paths`
do istniejącej powłoki przed nawigacją. Tabele zachowują dotychczasowe klucze
szerokości. Menu „Pulpity” w nagłówku, picker i wyszukiwanie pozostają częścią powłoki.

Ustawienia pulpitu obejmują kolor ikony, domyślny zakres
danych (Workspace, wybrane Przestrzenie albo zapisany filtr) i odświeżanie
wyłączone lub co 60/300/900 sekund. Ikona jest używana w katalogu,
skrótach menu i wynikach pickera; tytuł strony pozostaje bez ikony. `PulpitFields` zachowuje szkice
źródeł przy przełączaniu zakresu; formularze Django ograniczają wybór do
widocznych źródeł aktywnego Workspace.
Widżety przekazują semantyczne ikony zakresu i odświeżania oraz avatary
wybranych Przestrzeni. Wielokrotny wybór korzysta z `SpaceSelectMultiple`,
tej samej serializacji `space_avatar` i istniejącego adaptera custom selecta.

Gadżet bez własnej Przestrzeni dziedziczy zakres pulpitu. Odczyt ponownie
sprawdza widoczność Przestrzeni, filtra i wynikowych zadań dla oglądającego;
zapisany filtr korzysta z istniejącego kompilatora zapytań. Usunięcie albo
utrata dostępu do źródła daje niedostępny gadżet, bez rozszerzenia na Workspace
i bez ujawnienia prywatnych nazw. Własna Przestrzeń gadżetu zastępuje zakres.

`src/pulpits/autoRefresh.ts` planuje odczyty wyłącznie widocznego podglądu,
bez nakładających się żądań. Ukrycie karty usuwa timer; powrót uruchamia
pełny nowy interwał. Edytor, otwarty modal, trwająca operacja i brak sieci
wstrzymują automatyczny odczyt. Odmontowanie usuwa listener i timer,
a cykl życia strony anuluje niedokończone żądania. Błąd pozostawia ostatnie
dane, pokazuje alert i zachowuje możliwość ręcznego ponowienia.

## Dysk, Dokumenty i edytory

`backend/documents/frontend.py` i `src/documents/` obsługują osobno katalogi Dysku oraz
Dokumentów. Dane zawierają autoryzowane metadane, schemat formularza i kontrolowane
URL, bez ścieżek storage. API deleguje upload, przenoszenie, metadane i szablony
do istniejących formularzy/widoków. Zachowuje ograniczenia folderów, sygnatury
plików, limity uploadu, niezależne kopie szablonów oraz prywatne pobieranie.
Link `trash_view_url` otwiera Kosz Dysku, Dokumentów lub bieżącej Przestrzeni.
W widoku `view=trash` lista i kafelki pokazują datę usunięcia. Przywracanie
korzysta z `restore_url` dla jednej wskazanej pozycji i dotychczasowych kontroli
zapisu. Powrót do katalogu zachowuje kontekst folderu.
Starsze nagłówki `X-Document-Modal`, `X-Document-Move` i `X-Office-Editor` nie
przełączają API na HTML. Konflikt rewizji tekstu lub metadanych Dokumentów daje
HTTP 409; formularz i wybrany plik pozostają w oknie. Metadane Dysku nie
nadpisują rewizji ani treści pełnego edytora.

Pole `name` pliku w katalogu, panelu ostatnich dokumentów i podglądzie pochodzi
z `display_name` w [modelach Dokumentów](../backend/documents/models.py).
Wyszukiwarka globalna używa tej samej wartości jako etykiety wyniku.
Do tytułu dochodzi końcowe rozszerzenie z `filename`, chyba że już w nim
występuje na końcu, niezależnie od wielkości liter. Tablice mają rozszerzenie
`.excalidraw`. Starszy dokument tekstowy Ancore oraz plik bez rozszerzenia
zachowują sam tytuł. W pełnym edytorze `document.title` zawiera wartość
do edycji. Odpowiedź `rename/` zwraca `title` i `name`, aby po zapisie
odświeżyć nagłówek i tytuł karty bez zmiany oryginalnego `filename`.

`?view=documents` w Przestrzeni deleguje katalog do `documents.views` i używa
tego samego ekranu `document-directory`. Opcjonalne `space` wnosi nagłówek
i zakładki Przestrzeni, a `directory_url` zachowuje trasę Przestrzeni przy
filtrowaniu i otwieraniu folderów. Operacje plików używają tras Dysku,
sprawdzają bieżące uprawnienia i wracają do zakładki po zapisaniu z niej.

Przeciąganie aktywnych plików/folderów korzysta z dotychczasowego `move/` i
walidacji celu; animacja kończy się po potwierdzonym zapisie. Zrzut plików z
systemu otwiera ten sam formularz uploadu. Stan listy/kafelków pozostaje w sesji,
filtry w URL. Dysk używa wspólnego prawego panelu aplikacji poprzez
`documents/Sidebar.tsx` i `shared/RightSidebarContent`, także na indeksie dysków.
Indeks z `libraries: true` zwraca dostępne dyski w `rows` wraz z opisem oraz
okno głównej tabeli w `window`. `_library_index` stosuje wyszukiwanie, filtry
i sortowanie w zakresie widocznych dysków. Domyślna kolejność jest według
nazw, a `limit` steruje porcjami po 20. Zmiana zapytania zaczyna tabelę od
pierwszej porcji i zachowuje okno prawego panelu. React i Django odróżniają
stan tworzenia pierwszego dysku od pustych wyników.
Wiersze samodzielnych dysków z prawem zapisu zawierają adres edycji
`settings/?section=drives&drive=<pk>` w bieżącym Workspace. Kategoria „Dyski”
w centrum Ustawień listuje wszystkie widoczne dyski. React i pierwszy
render Django pokazują typ na podstawie `space_linked`, klucz z `key`
i widoczność z `visibility_label`. `url` prowadzi do odpowiednich ustawień
albo zawartości dysku, a `edit_url` i `delete_url` sterują działaniami na
pasku. Dysk Przestrzeni można edytować w jej ustawieniach zgodnie z jej
uprawnieniami. Edytor dysku samodzielnego wyświetla schemat `LibraryForm`
w pełnej powłoce ustawień i korzysta z dotychczasowej operacji zapisu.
Adres usunięcia zawiera `from_catalog=1`. Po usunięciu serwer wraca do indeksu
w bieżącym Workspace, zachowując parametry zapytania i okien z adresu. Próba usunięcia dysku z
zawartością zwraca w API `409` i komunikat pod paskiem bez utraty zaznaczenia.
`space_linked` oznacza dysk Przestrzeni, a `space_settings_url` jest dostępne
dla uprawnionych osób. Pasek zaznaczenia używa tego adresu dla „Edytuj”.
Pozycja „Wszystkie dyski” prowadzi do indeksu
pod `base_url`. Wybranie konkretnego dysku otwiera zawartość `library=...`.
Adresy plików obsługują wybór układu i widoku przez parametry `display` i `view`.
Powłoka odpowiada za szerokość, zwijanie, szufladę mobilną i fokus; moduł
nie tworzy osobnej szuflady ani przełącznika w toolbarze. `planner.sidebar_url`
wyłącza domyślny kalendarz dla katalogów Dysku i ich formularzy osadzanych
w tle.
`documents._sidebar` zwraca autoryzowane `sidebar_libraries` oraz niezależne
okno `sidebar_window`; API przekazuje `sidebar` i `sidebar_window`.
Parametry `sidebar_library_limit`/`sidebar_library_page` korzystają z
`core.list_window`, zachowując główne filtry w URL kolejnej porcji. Otwarty
późniejszy dysk rozszerza początkowe okno tak, aby był widoczny na liście.
React doładowuje główną tabelę i panel niezależnie przez API stron.
Doładowanie tabeli dysków zachowuje zaznaczenia widocznych wierszy.
Doładowanie panelu zachowuje zaznaczenia w tabelach oraz filtry plików.
Błąd zachowuje wcześniejsze dyski;
zmiana danych strony i odmontowanie anuluje spóźniony odczyt.
Przenoszenie przez portal zachowuje propagację zdarzeń React do katalogu;
adapter HTML obejmuje tylko cele globalnego panelu aktywnego modułu Dysk.
Podglądy renderują tekst jako tekst, ograniczone dane arkusza/archiwum oraz
kontrolowany obraz/PDF. Poprawiono zgodność rodzaju podglądu ZIP (`archive`)
także w szablonie HTML.

Katalog Dokumentów wraz z osadzonymi formularzami zastępuje domyślny kalendarz
panelem tworzenia i przesyłania oraz listą ostatnio używanych plików. React
umieszcza skróty w `shared/RightSidebarContent`, a pierwszy render Django w bloku
`right_sidebar` szablonu `documents/office/index.html`. Kafelki tworzenia
i przesyłania są dostępne poza koszem dla osób z uprawnieniami do zapisu.
W tych samych warunkach „Utwórz dokument” po prawej stronie paska otwiera
panel i ustawia fokus na pierwszym kafelku wyboru typu dokumentu.
Zwijanie, szerokość i szufladę
na mniejszych ekranach obsługuje wspólna powłoka. Skróty korzystają z istniejących
formularzy i adresów aktywnego Workspace.

„Ostatnio używane” korzysta z `dashboard.recent` i osobnego klucza sesji dla
Dokumentów. Lista wypełnia się po pierwszych otwarciach i pobraniach w sesji.
Serwer zapisuje uprawnione otwarcia dokumentów i udane pobrania,
a przy odczycie rozwiązuje identyfikatory w zakresie bieżącego konta i Workspace.
Do panelu trafia do 10 aktywnych dokumentów według ostatniego użycia, również
na koncie gościa. Pierwszy render zawiera listę. React odświeża ją przez
`/office/recent/` lub adres scoped po otwarciu podglądu i powrocie do karty
katalogu, zachowując filtry i zaznaczenie głównej listy. Odpowiedzi katalogu
i historii używają `Cache-Control: no-store`, aby odczytywać aktualne dane
także po powrocie z edytora.

Tworzenie i kopia szablonu zwracają `{redirect, editor_url}`. React rezerwuje
nową kartę w gestach użytkownika; blokada popupu pokazuje link do już utworzonego
pliku, bez ponownego zapisu. Starszy edytor tekstowy zachowuje czyszczenie HTML,
Ctrl+S, rewizje i ochronę szkicu. Pełne edytory są wyspami DOM: ONLYOFFICE
`DocEditor` i odizolowany iframe istniejącego `frontend/board`. React obsługuje
ich powłokę, nazwę, komunikaty, ponowienie zapisu i sprzątanie sesji.
Edytor tablicy również nie pokazuje hamburgera: pusty `MainMenu` zastępuje
domyślną zawartość Excalidraw, a `frontend/board/board.css` ukrywa jego
obowiązkowy w wersji 0.18 przycisk. Rysowanie, autosave i Ctrl+S działają
niezależnie od menu. Zmiana wymaga także `node frontend/board/build.mjs`.
Gość widzi nazwę jako zwykły tekst bez kontrolek jej zmiany, zarówno w React,
jak i pierwszym renderze Django. Kolejka ONLYOFFICE zachowuje nowsze zmiany
powstałe podczas oczekiwania na zapis i wysyła je po jego potwierdzeniu.
Potwierdzeniem jest nowy `save_receipt` utworzony przez callback zapisujący plik;
zmiana ogólnego `revision` przy przeniesieniu albo edycji metadanych nie kończy
oczekiwania. React i adapter `office-suite.js` korzystają z tego samego kontraktu.
Pełny edytor wyłącza `global_panels_bootstrap` przez `disable_react_shell`,
ponieważ jego szablon pomija całą nawigację. Istniejący `layout.js` obsługuje
wtedy sam cykl ładowania strony bez sidebara, także usunięcie zasłony po
przeładowaniu i `pageshow`; korzeń Reacta strony pozostaje aktywny.
Pobieranie, źródła/callbacki usługi oraz zapis sceny tablicy pozostają pod
oryginalnymi chronionymi endpointami; nie są dopuszczone do proxy API ekranów.
Przy przejściu do pełnego edytora helper nawigacji sprawdza
`AncoreApp.canNavigatePartially`; pełny adres otwiera zwykłą nawigacją.
Szczegóły integracji i uruchomienia: [OFFICE.md](OFFICE.md).

## Zarządzanie Workspace

`backend/workplaces/frontend.py` i `src/workspaces/` obsługują katalog oraz okna
Workspace. Wyszukiwanie, strony i zaznaczenia katalogu pozostają lokalne,
jak w dotychczasowym ekranie. Wybrany Workspace do zarządzania jest niezależny
od aktywnego kontekstu danych. API wskazuje jawne adresy z identyfikatorem
Workspace, a oryginalne widoki sprawdzają dostęp i role przy każdym zapisie.
Jawne przełączenie lub potwierdzenie linku zmienia aktywny Workspace; ręczne
dodanie osób nie zmienia kontekstu zarządzającego.
Zarządzanie innym dostępnym Workspace może korzystać z API aktywnego kontekstu;
nie udostępnia obcych Workspace ani nie rozszerza ACL Przestrzeni.

Główne [ustawienia](../frontend/app/src/workspaces/SettingsPage.tsx) pokazują
baner wybranego Workspace. Właściciel i administrator otrzymują `team.form.banner`
i korzystają z tego samego edytora co Przestrzeń i Pulpit. Zatwierdzenie wyboru
oznacza formularz jako zmieniony. Dopiero zapis ustawień przesyła wybór i kadr
razem z pozostałymi danymi. Formularz tworzenia pomija baner.
Członek i gość mają tylko podgląd z `team.banner_url` i `team.banner_crop`.
[„Dla ciebie”](../frontend/app/src/dashboard/ForYouPage.tsx) pobiera
`workspace_name`, `banner_url`, `banner_preset` i `banner_crop` z aktywnego
`request.workplace`. Tę samą prezentację stosuje [pierwszy render Django](../backend/dashboard/templates/dashboard/for_you.html).

Dane obejmują ograniczone schematy formularzy, awatary i dozwolone akcje.
Członek otrzymuje ustawienia tylko do odczytu i listę członków, bez formularza
dodawania i tokenów linków. Administrator dodaje wyłącznie członków i gości;
nie zarządza właścicielem ani administratorami, także nieaktywnymi.
`add_form`, `add_url` i `add_open` opisują ręczne dodawanie. POST zawiera
powtarzane pole `user_id` z identyfikatorami kont z pickera oraz jedną wspólną
`role`. Bez JS można wpisać jedno dokładne ID Ancore. Serwer waliduje wszystkie
pozycje i zapisuje je w jednej transakcji.
Podpowiedzi wymagają co najmniej 2 znaków i mają limit 10; zawierają `id`, nazwę,
e-mail i awatar, bez HTML w API Reacta. Formularz nie serializuje całego katalogu
kont. Błędny zapis daje HTTP 400, utrzymując wybór w otwartym oknie. Pole
`team.add_selected` zwraca jedynie numeryczne identyfikatory kont, które
można odtworzyć po pełnym renderze błędu.
Zakładka `links` korzysta z `link_form`, `link_create_url` i `invite_links`;
nie zawiera domeny e-mail. Nie ma `incoming`, wysyłania ani odbioru zaproszeń e-mail.

[AvatarControl](../frontend/app/src/shared/AvatarControl.tsx) obsługuje awatary
Workspace, Przestrzeni i użytkownika przez `AncorePhotoEditors`
i `AncoreWorkplaceAvatars` w wydzielonej części DOM. Okno otwiera się
na polu własnego obrazu z możliwością kadrowania. Dalej pokazuje 50 ilustracji
i wybór automatyczny. Przy zmianie z pliku na ilustrację lub awatar automatyczny
formularz Przestrzeni pomija poprzedni plik i kadr podczas zapisu.
Komponent inicjalizuje widget po montażu, a przy odmontowaniu zamyka okna,
odłącza listenery i zwalnia obraz. Formularz zachowuje wybór po błędzie zapisu.
Zmiany nazw nie zmieniają stałego kodu. Usunięcie członka zachowuje istniejące
czyszczenie dostępów Przestrzeni i unieważnienie sesji Office.
Przełącznik Workspace renderuje trwała powłoka `src/shell`.

### Wspólne ekrany dostępu zasobów

`workplaces.sharing` obsługuje ekrany zasobów pod
`/workplaces/<slug>/sharing/<moduł>/<pk>/members/` i `links/`. Są dostępne
przez pierwszy render Django, Page API oraz API nawigacji. Powłoka
`resource-sharing` używa menu ustawień i adresu powrotu przekazanych przez
backend. `TeamSettings` współdzieli z Workspace tabele, filtry, picker osób,
edycję ról i tworzenie linków. Payload `resource-sharing` zawiera zakładkę,
`team` z dozwolonymi akcjami oraz opcjonalną informację o dziedziczeniu.

Tokeny zasobów otwierają `/workplaces/join-resource/<uuid>/`, obsługiwany także
przez jawny adapter kont. Odczyt pokazuje ekran dołączenia, a POST zamienia
poprawny token na grant domenowy pod blokadami Workspace, zasobu i linku.
Zakres osób i reguły potwierdzenia opisuje [Praca zespołowa](TEAMWORK.md#udostępnianie-przestrzeni-dysków-pulpitów-i-filtrów).

Wiersze katalogu zawierają osobiste `is_default` i `default_url`. Katalog
pokazuje etykietę „Domyślny”; dawne menu ustawiania preferencji zostało usunięte.
Endpoint POST `default_url` z `action=set/remove` zachowuje kontrolę dostępu
i CSRF; JSON zwraca `default_workplace_id` (tekst lub null). Zapis preferencji
nie przełącza aktywnego Workspace.
Zapisany, nadal dostępny domyślny Workspace służy do ustalenia kontekstu,
gdy sesja nie wskazuje dostępnego Workspace. Nie pomija wyboru po logowaniu.

## API i interfejs kont

`GET/POST /accounts/api/v1/page/?url=<adres_konta>` ma osobną, zamkniętą
listę adresów: logowanie, rejestracja i jej krok nazwy Workspace, wybór Workspace, profil,
zmiana banera, zmiana statusu i wylogowanie. Wycofane adresy dodawania, przełączania
i usuwania kont z sesji zwracają 404 zarówno bezpośrednio, jak i przez to API.
Logowanie, włączona rejestracja i publiczny ekran zaproszenia działają bez
uwierzytelnienia. Tworzenie Workspace i ogólny `/api/v1/page/` wymagają sesji.
Trasy Accounts są dostępne w osobnym API.
Operacje zapisu wymagają CSRF. Walidacja zwraca JSON 400, a brak sesji 401.
Po wyłączeniu rejestracji w panelu Django widok rejestracji zwraca HTTP 403
z komunikatem w HTML lub JSON. Logowanie i ekran zaproszenia dla niezalogowanej
osoby pomijają odnośnik rejestracji w szablonie i w `urls.register` payloadu React.
Odpowiedzi mają `Cache-Control: no-store`; hasła nigdy nie są serializowane do klienta.

`backend/accounts/frontend.py` dostarcza jawny schemat formularza i dane aktualnego
użytkownika; payload profilu nie zawiera listy `accounts`. Przy błędzie
edycji podsumowanie profilu pokazuje dane z bazy, a szkic pozostaje w formularzu.
`backend/accounts/api.py` deleguje do dotychczasowych widoków i formularzy Django.
Zachowuje rotację sesji i cookie CSRF także wtedy, gdy `LoginView` już zapisał
cookie do odpowiedzi przekierowania. Parametr `next` nadal nie zastępuje
ekranu wyboru Workspace po logowaniu. Wybór pojawia się także przy jednym
Workspace, zapisanej preferencji domyślnej oraz pustej liście z linkiem do
tworzenia. Sesja z linkiem zaproszenia wraca do jego potwierdzenia. Zalogowana
osoba otwierająca logowanie pozostaje na swoim koncie i przechodzi do wyboru
Workspace; rejestracja przekierowuje ją do profilu. Zmiana konta wymaga
POST wylogowania z CSRF i ponownego logowania. Middleware usuwa stare klucze
przełącznika bez wylogowania bieżącej osoby; nie ogranicza sesji na innych
urządzeniach. `account-auth`
z `mode: workspace` zawiera wymagane pole `name`, flagę `has_workspaces` i link
`select_workspace` do `/accounts/workspaces/`. Osobny ekran
`account-workspace-picker` zawiera listę `workspaces` (id, nazwa, `avatar`, `switch_url`)
ograniczoną przez `workplaces_for_user`; nie zawiera formularza tworzenia.
`avatar` pochodzi ze wspólnego `workplace_avatar` i zachowuje zdjęcie, wybraną
ilustrację lub automatyczny motyw również na pierwszym renderze Django.
Wybór używa istniejącego natywnego POST przełącznika Workspace z CSRF.
Akcja „Wyloguj się i zmień konto” wysyła osobny POST do `urls.logout`
z CSRF, a następnie otwiera logowanie. Formularz
tworzenia osoby z dostępnym Workspace wysyła `create_another=1`, aby jawnie
utworzyć kolejne środowisko; ponowiony pierwszy POST bez tej flagi zachowuje
dotychczasowe przekierowanie do istniejącego Workspace. `account-join` obsługuje
potwierdzenie dołączenia w React. Tożsamość i CSRF zachowują pełne przeładowanie.
Logowanie, rejestracja i krok utworzenia Workspace wyświetlają wspólny `LoadingOverlay`
podczas POST oraz oczekiwania na pełną nawigację. Błąd przywraca aktywny
formularz bez utraty danych; `pageshow` z pamięci historii resetuje blokadę.
Zgodne formularze Django korzystają z adaptera `static/js/auth.js`.
Wybór Workspace po logowaniu i menu powłoki używają wspólnego
`useNativeSubmitLoading` oraz tego samego `LoadingOverlay`, zachowując
natywny POST i ochronę niezapisanych zmian. Katalog Workspace utrzymuje
osobny stan ładowania od POST API do przekierowania; stan blokady zapisu
jest zwalniany przed nawigacją. Powrót z historii i anulowane opuszczenie
strony przywracają kontrolki, a błąd API katalogu pozwala ponowić operację.
Kontrakt strony zawiera `read_only`; gość nie otrzymuje uprawnień/URL edycji.
Ustawienia Workspace zawierają moduły oraz formularz i listę linków zaproszeń.

Logowanie, rejestracja, wybór i tworzenie Workspace oraz zaproszenie
korzystają ze wspólnej powłoki Marathon V1 w `src/accounts/AuthLayout.tsx`
i `accounts/auth_base.html`. Układ, statyczny portret i logo obsługuje
`static/css/components/auth.css`. Pierwszy render Django i React używają
tych samych zasobów z `static/img/marathon/`.
Szczegóły zawiera [standard UI](UI.md#konta-w-react).
Profil pozostaje w `core/base.html`. `ProfilePage.tsx` i pierwszy render Django
zachowują wyśrodkowaną treść o szerokości ograniczonej przez `--page-max-width`
oraz wspólne przewijanie całego podsumowania. Sekcja otwierająca łączy baner
4:1, awatar, nazwę, ID Ancore, status i stanowisko. Pod nią dwie kolumny
przechodzą do jednej przy szerokości do 800px. Lewa pokazuje „O mnie”
i opcjonalne sugestie uzupełnienia opisu, stanowiska i telefonu; karta sugestii
znika po uzupełnieniu tych pól. Przyciski edycji i sugestii przekazują
`focusField` do wspólnego `ProfileEditor`, który ustawia fokus w odpowiedniej
kontrolce. Prawa kolumna zachowuje kartę panelu zadania, z sekcjami „Dane
kontaktowe” i „Konto i aktywność”, bez osobnego przewijania. Rola jest opisana
jako „Rola w aplikacji”. Linki `mailto:` i `tel:` uruchamiają kontakt;
przyciski Reacta kopiują e-mail, ID Ancore lub telefon przez `shared/clipboard`.
Sukces pokazuje ikonę zaznaczenia i komunikat `role="status"`, a błąd
jest ogłaszany lokalnie przez `role="alert"` i podpowiada ręczne skopiowanie
tekstu. Udane ponowienie usuwa poprzedni błąd. Natywny pierwszy render
zachowuje linki i akcje edycji przez `profile.js`, bez przycisków kopiowania.

Formularze zachowują szkic po błędach i blokują równoległy zapis.
Przycisk „Edytuj profil” jest dostępny bezpośrednio w nagłówku.
Profil i Ustawienia nie zawierają sekcji „Konta w sesji” ani akcji „Dodaj konto”.
Edytor stosuje `FieldLabel`, pomoc ze schematu,
powiązania błędów z kontrolkami oraz blokadę pól i awatara podczas zapisu.
Wybrany awatar i kadr nie są resetowane przez odpowiedź walidacji.
Edytor profilu korzysta ze wspólnego modalu: Escape, fokus,
inert oraz potwierdzenie odrzucenia zmian. `shared/AvatarControl.tsx` współdzieli
z Workspace okno wyboru i narzędzie kadrowania. Profil ma własne pola przesyłania
zdjęcia i etykiety. API zwraca listę 50 awatarów zwierzęcych w `form.avatars`.
Pole `form.automatic_avatar` wskazuje stały dla danego konta motyw spośród pierwszych 24.
`auth.js` pomija kontener Reacta. Po zapisie
profilu lub zmianie tożsamości React wykonuje pełne przejście na otrzymany
adres, aby odświeżyć powłokę, awatar, Workspace i token formularzy. Heartbeat
obecności nadal jest wspólnym serwisem Django/JS.

Baner ma osobny POST `/accounts/profile/banner/`, dostępny również przez API
Accounts jako `urls.update_profile_banner`. Żądanie multipart zawiera plik
`profile_banner` lub klucz gotowej ilustracji `banner_preset`, pola `profile_banner_x`, `profile_banner_y`,
`profile_banner_zoom` albo `remove_banner` przy przywracaniu domyślnego obrazu.
Pozycje mają zakres 0–100, a powiększenie 1–4. Wartości domyślne to 50, 50 i 1.
Samą zmianę kadru można zapisać dla istniejącego własnego banera bez uploadu:
aktualizuje wyłącznie podane metadane, zachowując plik, URL i pozostałe wartości.
Nowy upload bez metadanych oraz reset przywracają domyślny kadr.
Wymaga sesji i CSRF; serwer zawsze zapisuje aktualnego użytkownika.
Payload profilu zawiera `banner` z `url`, `default_url`, `custom`, `max_size`
i `crop: {x, y, zoom}`, schemat `banner_form` i listę `banner_presets` z polami
`key`, `label` i `url`. Domyślny obraz to `img/banners/profile-eclipse.webp`.
Formularz Django i API pobierają 50 motywów z [`PROFILE_BANNER_PRESETS`](../backend/accounts/forms.py).
Lista jest niezależna od galerii Przestrzeni i Pulpitów. Domyślne „Zaćmienie”
przywraca się przez reset. Nie zajmuje miejsca na liście.
Łączenie gotowego motywu z uploadem lub resetem powoduje błąd walidacji.
Po wyborze motywu serwer odczytuje lokalny WebP i zapisuje osobną kopię
w dotychczasowym magazynie banerów. Dozwolone są JPG, PNG i WebP do 5 MB, sprawdzane wspólnym
walidatorem uploadu. Sukces zwraca przekierowanie do profilu; błąd HTTP 400
zachowuje błędy formularza banera, pozostawiając zwykły formularz profilu
niezwiązany z żądaniem. Zapis i reset nie modyfikują awatara ani danych
kontaktowych. Poprzedni plik jest sprzątany po zatwierdzeniu transakcji.

`src/accounts/BannerEditor.tsx` korzysta z tego samego `shared/BannerPicker`
co ustawienia Przestrzeni i Pulpitu. Okno obsługuje wybór lub upuszczenie
pliku, weryfikuje format, rozmiar i odczyt obrazu, a pod podglądem wyświetla
galerię. Zwalnia lokalny URL `blob:` po zmianie obrazu lub odmontowaniu.
Osobny edytor obsługuje przeciąganie wskaźnikiem i strzałki. Suwak i przyciski
minus/plus zmieniają powiększenie względem środka kadru, a kółko myszy względem
kursora. Domyślne tło profilu nie ma przycisku „Kadruj”. Zmiana grafiki
przywraca środkowy kadr.
Kadrowanie i powiększenie są zablokowane do poprawnego odczytu obrazu,
przy błędzie pliku oraz podczas zapisu. Obliczenia w [banner-crop.ts](../frontend/app/src/shared/banner-crop.ts) uwzględniają proporcje obrazu,
ramkę 4:1 i skalę UI. Wspólna funkcja stylu stosuje pozycję, powiększenie
i punkt skalowania w podglądzie oraz na profilu, bez przetwarzania oryginału.
Wybrany `File`, kadr i podgląd pozostają dostępne po błędzie walidacji lub sieci;
zapis blokuje równoległe wysyłki, zmianę kadru i błędny obraz.
„Przywróć domyślny” czyści wybór i pokazuje domyślny podgląd. Dla zapisanego własnego banera
ustawia `remove_banner`, a dopiero „Zapisz” przywraca na profilu domyślne tło
i kadr. Usunięcie nowego pliku przy braku własnego banera nie wymaga zapisu.
Anulowanie zachowuje dotychczasowy obraz. Natywny formularz pierwszego renderu Django
korzysta z tego samego endpointu, listy motywów, trzech pól numerycznych kadru, walidacji
i ochrony CSRF; błędna edycja nie zmienia zapisanego podsumowania.

## Globalne wyszukiwanie, powiadomienia i Sticker

Panele `src/shell/` korzystają z tego samego, uwierzytelnionego API ekranów.
Jawna lista `dashboard.views` obejmuje `global_search`, `notifications` oraz
`notification_action`. Wywołanie przez scoped API utrzymuje Workspace wyszukiwania,
nawet gdy inna karta zmieni aktywny kontekst sesji. Dotychczasowe ACL, limity
wyników i historia ostatnich pozostają w usługach Django.

Lista powiadomień dla Reacta zawiera `items`, jawne pola kart, daty, szczegóły,
aktualnie dostępne Workspace z awatarami, liczniki, podpisany `snapshot`
i `next_cursor`; serializer `backend/dashboard/notification_frontend.py` nie renderuje
fragmentów HTML. Starszy endpoint XHR zachowuje kontrakt HTML dla zgodności.
Wszystkie filtry, osobisty odczyt, archiwum, usunięcie i operacje zbiorcze używają
oryginalnego `notification_service`. Każdy odczyt/zapis ponawia kontrolę dostępu.
Powiadomienia obejmują komentarze i osobiste przypomnienia Przestrzeni.
Nie ma źródła ani filtra zaproszeń, `is_invitation` ani licznika oczekujących.
`deletable_count` podaje liczbę usuwalnych wpisów wszystkich stron bieżącego
filtra i steruje przyciskiem oraz potwierdzeniem usunięcia.

React obsługuje stan paneli, anulowanie pobrań i limit czasu, menu kart,
potwierdzenia oraz ponowienie błędu. Dzwonek odpytuje serwer co 30 sekund
w widocznej karcie i po powrocie/odzyskaniu połączenia/nawigacji. Odczyt
`/notifications/?summary=1` bezpośrednio lub przez API ekranu nie zmienia
aktywnego Workspace w sesji ani czasu ostatniej aktywności. Nowe wpisy
sygnalizuje przycisk odświeżenia, bez przestawiania listy. Filtry panelu
pozostają wybrane po zamknięciu i ponownym otwarciu. Modal ma osobny host
`app-global-modals`, ale korzysta ze wspólnego `Modal` i `AncoreTaskModals`.
Przejście po odczycie zamyka modal przed uruchomieniem częściowej nawigacji.

[Sticker](../frontend/app/src/shell/Sticker.tsx) zapisuje treść pod kluczem
`ancore:sticky-note:v2:user:<id>`. Stan otwarcia, położenie i rozmiar trafiają
pod osobny klucz z końcówką `:layout`. Starszy wspólny zapis v2 nadal jest
odczytywany. Zdarzenie `storage` synchronizuje tekst między kartami tego
samego konta. Przeciąganie i zmiana rozmiaru (także klawiaturą) uwzględniają
skalę interfejsu. Bez dostępu do `localStorage` notatka działa w pamięci.
Dane starej notatki bez właściciela nie są przypisywane kontu.
Podmiana treści nie usuwa szkicu. Wyniki wyszukiwania i powiadomienia nie są
zapisywane w localStorage. `global-search.js`, `notifications-panel.js`
i `sticky-note.js` nie są ładowane przy aktywnym korzeniu Reacta; ich szablony
i kontrakty pozostają fallbackiem zgodności. Krótkie komunikaty renderuje
`Toasts.tsx`, a na ekranach logowania i w powłoce bez Reacta obsługuje je
`notifications.js`. Obie ścieżki używają API `showNotification`,
`hideNotification` i `closeNotification`, obsługują deduplikację i własny
czas wyświetlania. Komunikaty przyjmują zwykły tekst i używają wspólnego
[położenia i wyglądu](UI.md#krótkie-powiadomienia).
Heartbeat obecności pozostaje oddzielną usługą.

## Powłoka i nawigacja JSON

`backend/core/shell.py` jawnie serializuje kontekst powłoki: konto, aktywny Workspace,
listę rzeczywistych członkostw, kolekcje z aktualnym ACL, adresy,
tryb zarządzania i menu edytora pulpitu. Bootstrap jest przekazywany przez
bezpieczny `json_script`. Nie serializuje modeli ani fragmentów HTML.

`GET /api/v1/navigation/?url=...` i scoped odpowiednik zwracają `page`, `shell`,
`csrf_token` oraz komunikaty Django. Korzystają z tego samego zamkniętego
rejestru widoków i serializerów co API ekranów. Żądanie ponawia autoryzację
Workspace i domenową kontrolę dostępu. `GET /api/v1/shell/?url=...` odświeża
kolekcje bez resetowania szkicu strony. Przy odświeżaniu gwiazdek powłoka
zachowuje aktywną pozycję w znanych kolekcjach, a dla nowo włączonych
modułów przyjmuje stan z odpowiedzi. Oba endpointy wymagają
sesji, obsługują tylko GET i zwracają `Cache-Control: no-store`.

`src/shell/navigation.ts` udostępnia zgodne `AncoreApp.navigate`,
`canNavigatePartially` i `invalidateManagementReturn`. Pobiera JSON, anuluje
poprzednie żądanie, czeka na `ancore:before-navigate`/`waitUntil`, ładuje chunk
oraz brakujące style, po czym montuje Reacta w kontenerze strony. Nie parsuje
HTML ani nie wykonuje skryptów z odpowiedzi. Błąd pozostawia aktualny ekran
z komunikatem i możliwością ponowienia. Konto, Workspace lub inny hash bundla
w odpowiedzi wymagają pełnego przeładowania. Logowanie, przełączanie tożsamości,
pliki, nowe karty i pełne edytory zachowują własne przepływy.
Rejestr `core.shell.page_styles` podaje te same adresy i kolejność arkuszy
dla HTML Django i nawigacji JSON. `src/main.tsx` pobiera arkusz z nieaktywnym
`media` i włącza go dopiero podczas zatwierdzonej nawigacji. Przy zmianie ekranu
wyłącza arkusze spoza listy celu i ponownie wykorzystuje pobrane pliki.
Adres z innym segmentem Workspace (również z globalnych powiadomień)
otwiera się w pełni już przed żądaniem API bieżącego Workspace. Nadal czeka
na zapis i respektuje odrzucenie wyjścia; tę samą kontrolę stosuje do przekierowań.
Backend docelowej strony ponownie sprawdza członkostwo i dostęp do obiektu.

Wstecz/Dalej odtwarza ekran oraz przewinięcie. `setPageLocation()` łączy lokalne
zmiany query/hash (np. Dokumenty, zakładki zadania i zarządzanie Workspace)
z tą samą historią. Minimalne menu zarządzania zachowuje zagnieżdżony powrót,
query/hash, przewinięcie oraz klucze `ancoreManagementReturn` w historii
i `sessionStorage`, w zakresie konta i Workspace. Usunięty cel jest unieważniany,
a 404 przy powrocie uruchamia domyślny katalog.

[TopNavigation](../frontend/app/src/shell/TopNavigation.tsx) umieszcza
bezpośrednie linki i rozwijane menu w nagłówku obok logo, przełącznika
Workspace, wyszukiwarki i narzędzi. Na wąskim ekranie „Menu” udostępnia
te same pozycje pod paskiem. Escape i przejście na kolejny ekran zamykają menu.
[Pierwszy render Django](../backend/core/templates/core/includes/top_navigation.html)
korzysta z natywnych `details`. Oba warianty współdzielą
[style nawigacji](../static/css/layout/top-navigation.css).

[Collections](../frontend/app/src/shell/Collections.tsx) obsługuje „Pulpity”,
„Przestrzenie” i „Filtry”. Kolekcje pokazują niepuste sekcje „Oznaczone gwiazdką”
i „Ostatnie” oraz akcję tworzenia zgodną z uprawnieniami.
„Więcej…” otwiera `CollectionPicker.tsx`. Kolekcje korzystają z typowanych wyników
`spaces:search`, `pulpits:search`, `filters:lookup` przez API ekranów, z debounce,
anulowaniem, błędem/ponowieniem, klawiaturą i powrotem fokusu. Gwiazdka
odświeża menu bez utraty szkicu/filtrów strony. Formularze z menu mają osobny
host `app-shell-modals` i wspólny `FormDialog`/`Modal`.

W React i pierwszym renderze Django usunięto „Ulubione” z górnego paska
i spod przycisku „Menu” na wąskich ekranach. Usunięto też przeciąganie skrótów.
Osobiste skróty Workspace i ich kolejność pozostają w bazie. Operacje zapisu są nadal
dostępne w [widokach Django](../backend/workplaces/views.py).

`layout.js`, `space-navigation.js`, `filter-navigation.js`, `pulpit-navigation.js`,
`space-picker.js` i `notifications.js` nie są ładowane z powłoką Reacta.
Pozostają tylko dla szablonów zgodności. Historyczne systemy Tasks/Kanban
usunięto również z modeli, migracji i routingu. Nowe funkcje rozwijaj w istniejących komponentach
React i usługach Django, z aktualnym ACL oraz wspólnym systemem UI.

## Poprawki bezpieczeństwa po przeglądzie (25.10.2026)

Dynamiczne nazwy w potwierdzeniach odebrania dostępu przechodzą przez
`showConfirmModal({messageText: ...})`; helper escapuje tekst przed wstawieniem do HTML.
Dotychczasowe kontrolowane komunikaty HTML zachowują osobny parametr `message`.
Gość otwiera istniejący dokument tekstowy w trybie odczytu: React i pierwszy
render nie pokazują zapisu, konwersji ani edytowalnej treści. Stary HTML jest
sanityzowany; serwer nadal odrzuca zapisy. [Uprawnienia](TEAMWORK.md).

## Interaktywna oś czasu Przestrzeni

`spaces/TimelineView.tsx` korzysta z `DetailData.items`, również pozycji bez dat.
`item_payload` przekazuje pełne `start_at` i `due_at`, lokalne projekcje dni
`start_on` i `end_on` oraz `update_dates_url`. Timestampy są źródłem snapshotu,
a projekcje dni służą geometrii kalendarza. Zakres jest
ograniczany na serwerze przez te same filtry/ACL co inne widoki. Oś zwraca
pierwsze 20 pasujących zadań z możliwością doładowania kolejnych 20 przez
`timeline.more_url` i `pagination: null`; `page` jest ignorowany.
`spaces/timeline.ts` liczy dni kalendarzowe w UTC, bez przesunięć DST, nagłówki,
paski, dopasowanie i granice resize. Dzisiejszy dzień jest wyznaczany dla
Europe/Warsaw. Nie dodano biblioteki wykresów ani modeli danych.

POST do zwykłego/scoped `space/<slug>/tasks/<key>/dates/` przyjmuje formularz:
`start_at`, `due_at`, `source_start_at`, `source_due_at` przy zapisie okna dat.
Pierwsze dwa pola mają lokalny format `YYYY-MM-DDTHH:mm`, a snapshoty pełny
ISO timestamp ze strefą; brak wartości oznacza pusty ciąg. Kontrolki formatują
czas w Europe/Warsaw niezależnie od strefy przeglądarki. Niezmienione wartości
minutowe zachowują zapisane sekundy. Przesuwanie/rozciąganie paska zamiast
`start_at` i `due_at` wysyła `start_on` i `end_on` (`YYYY-MM-DD`), z tymi samymi
pełnymi snapshotami, a serwer zachowuje obie godziny i precyzję.
Endpoint jest również zarejestrowany w page API.
Odpowiedź 200: `saved`, `changed`, `start_at`, `start_on`, `end_on`, `due_at`, `due_urgency`;
400 walidacja, 409 konflikt dat, 403/404 brak uprawnień. Błędy mają `message`
i `error`. Po zapisie React aktualizuje wiersz bez przestawiania przewiniętej
listy; ponowne wejście stosuje aktualne sortowanie. Stan oczekiwania chroni
przed równoległym wysłaniem, a błąd pozostawia poprzednie daty i szkic formularza.
Przypięta kolumna zadań renderuje kompaktowy `TimelineItemRow` z `Item.tsx`.
Jej pływającą powierzchnię tworzą pseudoelementy komórek `work-timeline-heading`:
wspólny obrys, cień przycięty między wierszami i zaokrąglenia pierwszej/ostatniej
komórki `tbody`, także przy sprintach i pojedynczym wyniku. Przezroczyste komórki
zachowują `sticky` i oryginalną geometrię; tło najechania/fokusu należy do
powierzchni panelu. Nie ma drugiej listy, scrolla ani dodatkowych listenerów.
Nagłówek tabeli ma jedną komórkę obejmującą obie kolumny, z nazwą
„Zadania i kalendarz” dla czytników ekranu. `TimelineCalendarHeader`
mierzy szerokość przypiętych danych przez `ResizeObserver` i przekazuje ją
do `timelineHeaders(window, leadingWidth)`. Wcześniejsze daty wypełniają
lewą część paska, zachowując jednostki oryginalnego okna i współrzędne
względem początku kalendarza. CSS dodaje szerokość danych do etykiet
i znacznika dzisiaj; nagłówek przewija się razem z tabelą bez listenera
przewijania ani renderowania zadań. Obserwator jest usuwany przy wyjściu.
Wspólny z `ItemRow` komponent `ItemIdentity` zachowuje priorytet, status oraz
klucz/tytuł; `Planning` bez estymacji i z `showAssigneeName` pokazuje awatar
oraz pełną nazwę wykonawcy z `assignee.label` lub „Nie przypisano”. Pozostałe
widoki zachowują domyślny wariant samego awatara. Kompaktowy
wiersz nie renderuje zaznaczenia, typu, liczników, ikony terminu ani menu.
Nie wymaga stanu zaznaczeń ani akcji z `DetailPage`. Kliknięcie paska lub
„Zaplanuj zadanie” nadal otwiera okno dat z dotychczasową blokadą zapisu.
Nie ma oddzielnej kolumny Wykonawca ani Status. Kategorie nadal kolorują paski
i służą filtrowaniu.
„Dzisiaj” i trzy skale są bezpośrednimi przyciskami jednej grupy
`tasks-segments` o nazwie „Nawigacja osi czasu”. Tylko skale mają `aria-pressed`;
wspólny kontener zachowuje istniejące callbacki i blokadę podczas zapisu.
