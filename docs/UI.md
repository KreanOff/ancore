# Standard UI Ancore

## Obowiązujący wzorzec — zacznij tutaj

Ancore ma jeden interfejs. Nowy ekran składaj z aktualnych komponentów
i poniższych układów. Nazwa modułu nie uzasadnia osobnego nagłówka, przycisku,
formularza ani okna. Wzorcami są nagłówek **otwartej Przestrzeni** (nazwa, akcje
i zakładki), dwustanowy pasek narzędzi **listy Dysków**, tabela
**Tagów** oraz wspólne `Modal` i `FormDialog`. Opisy
wycofanych Projektów, Grup i Kanbana dalej w tym pliku stanowią wyłącznie
kontekst historyczny. Nie kopiuj ich dawnych ekranów.

**W całej aplikacji nie renderujemy przycisków menu z trzema paskami
(`menu`) ani kolumn przeznaczonych wyłącznie na te przyciski.** Usunięto całe
menu wraz z jego wejściami do akcji, bez zastępowania innym przyciskiem.
Pozostają istniejące kontrolki edycji, informacji, notatek, wyboru, przełączania
Workspace, menu z wielokropkiem i uchwyty zwijania nawigacji przy krawędziach.
Historyczna nazwa klasy `tasks-directory-menu-sheet` nadal występuje
w układach tabel; nie oznacza widocznego menu ani dodatkowej kolumny.
Te same zasady obowiązują w React i pierwszym renderze Django.

Tabele pokazują kolumny w kolejności zdefiniowanej dla ekranu. Menu
„Kolumny tabeli” zostało usunięte. Tabele z uchwytami zmiany szerokości
nadal zapamiętują szerokości lokalnie.

Przyciski menu z wielokropkiem „⋯” są pozbawione obramowania w całej aplikacji,
także po najechaniu, otwarciu menu i w stanie nieaktywnym. Wspólna reguła
w `components/buttons.css` rozpoznaje bezpośrednią ikonę `data-icon="ellipsis"`
w przycisku lub linku, zarówno przed, jak i po renderowaniu ikon w React/Django.
Nadpisuje obramowanie kontrolek paska narzędzi, zachowując rozmiary, tło i fokus.

Schemat każdej strony (w obrębie wspólnej powłoki aplikacji):

```text
┌──────────────────────────────────────────────────────────────┐
│ Tytuł strony                              Główne działania    │
│ Zakładki z ikonami, jeżeli strona ma kilka widoków              │
├──────────────────────────────────────────────────────────────┤
│ Filtruj · Sortuj · Wyszukiwarka              Działania         │
├──────────────────────────────────────────────────────────────┤
│ Przewijana tabela lub karty                                   │
│ W tym samym obszarze: wyniki / stan pusty                      │
├──────────────────────────────────────────────────────────────┤
│               Pokaż więcej (20 / 65)                          │
└──────────────────────────────────────────────────────────────┘
```

Schemat formularza:

```text
┌──────────────────────────────────────────────────────────────┐
│ Tytuł okna                                          Zamknij   │
├──────────────────────────────────────────────────────────────┤
│ Tytuł [pole]                      Widoczność [wybór]           │
│ Opis  [pole wielowierszowe]                                   │
│ Etykieta [kontrolka]              Etykieta [kontrolka]         │
│ Na telefonie jedna para w wierszu; etykieta nadal po lewej     │
│ Błędy pod kontrolkami; przewijana treść                        │
│                                                              │
│                                              Anuluj   Zapisz │
└──────────────────────────────────────────────────────────────┘
```

| Element | Aktualne źródło do użycia |
| --- | --- |
| Nagłówek strony | [`shared/PageHeader.tsx`](../frontend/app/src/shared/PageHeader.tsx): `heading`, `actions`, `navigation`; te same klasy w pierwszym renderze Django |
| Zakładki strony | [`shared/PageTabs.tsx`](../frontend/app/src/shared/PageTabs.tsx) w `PageHeader.navigation`; linki/przyciski z istniejącymi ikonami i aktywnym stanem ARIA |
| Dolny pasek narzędzi | [`shared/DirectoryToolbar.tsx`](../frontend/app/src/shared/DirectoryToolbar.tsx): `Toolbar` lub formularz `DirectoryToolbar`, z `filters` i `search` po lewej oraz `actions` i `selectionActions` po prawej; wzorzec [`dashboard/DrivesSettingsDirectory.tsx`](../frontend/app/src/dashboard/DrivesSettingsDirectory.tsx) |
| Filtruj i Sortuj | `ToolbarFilter` i `ToolbarSort` z `shared/DirectoryToolbar.tsx`; istniejące pola i opcje modułu we wspólnej powłoce |
| Strona referencyjna | [`spaces/SpaceHeader.tsx`](../frontend/app/src/spaces/SpaceHeader.tsx), [`spaces/base.html`](../backend/spaces/templates/spaces/base.html) |
| Tabela danych | [`components/data-table.css`](../static/css/components/data-table.css), wzorzec [`tags/TagsPage.tsx`](../frontend/app/src/tags/TagsPage.tsx); te same klasy w React i Django |
| Kolejne wyniki | [`shared/LoadMore.tsx`](../frontend/app/src/shared/LoadMore.tsx), [`core/includes/load_more.html`](../backend/core/templates/core/includes/load_more.html), wspólny `work-list-more` |
| Powłoka okna | [`shared/Modal.tsx`](../frontend/app/src/shared/Modal.tsx): duży panel albo jawny `size="compact"` dla krótkich operacji |
| Formularz ze schematu | [`forms/FormDialog.tsx`](../frontend/app/src/forms/FormDialog.tsx): `FormLayout`, `FormFields`, `FormDialog`; rozmiar z `schema.compact` |
| Wygląd | [`base/variables.css`](../static/css/base/variables.css), [`components/page-header.css`](../static/css/components/page-header.css), [`components/app-toolbar.css`](../static/css/components/app-toolbar.css), [`components/tasks.css`](../static/css/components/tasks.css), [`components/modal-system.css`](../static/css/components/modal-system.css); uwzględnij kolejność nadpisań opisaną w rozdziale 3 |

`PageHeader` jest wspólny dla katalogów i szczegółów Przestrzeni,
Filtrów, Pulpitów, Dysków/Dokumentów, Workspace, zadania, Kalendarza,
Dla ciebie, profilu i ustawień. `SpaceHeader` układa w nim awatar Przestrzeni.
Górny wiersz zawiera tytuł i działania. **Ikona lub zdjęcie przy tytule
występuje wyłącznie w otwartej Przestrzeni**; katalog Przestrzeni, pozostałe
katalogi, Pulpity oraz edytory mają sam tytuł.
Menu „⋯” otwartej Przestrzeni jest ostatnim działaniem w nagłówku. Zawiera
osobistą gwiazdkę i odnośnik do ustawień Przestrzeni.
Ikony przycisków powrotu, działań i zakładek pozostają. Drugi wiersz,
jeśli występuje, zawiera dotychczasowe widoki strony. Nie dodawaj fikcyjnych
zakładek do ekranu, który ich nie potrzebuje. Nawigacja wewnętrznego panelu
(np. „Twoja praca”) pozostaje przy tym panelu.

W centrum Ustawień oraz w ustawieniach Przestrzeni, Workspace, Pulpitu, Filtra i Dysku
link „Wróć” ze strzałką jest pierwszą pozycją w lewym menu, nad listą sekcji.
W centrum Ustawień znajduje się tuż pod nagłówkiem „Ustawienia Ancore”.
Na wąskim ekranie menu otwiera wspólny uchwyt po lewej. Pierwszy render bez
JavaScriptu na wąskim ekranie pokazuje menu nad główną treścią.

Ustawienia samodzielnego dysku używają układu ustawień Przestrzeni. Nagłówek
„Ustawienia dysku · nazwa” ma pod sobą pasek „Zapisz” i „Anuluj”, a „Wróć”
prowadzi do kategorii „Dyski” w centrum Ustawień. Formularz ma podgląd ikony
oraz pola Dysku dostępne dla danej roli. Prawy panel pokazuje mini kalendarz.

Oba wiersze tworzą jedną białą powierzchnię `app-page-header-group`,
z linią wyłącznie pod całym nagłówkiem. Tytuł używa tokenów 17px/700,
interlinii 1.45, wiersz ma minimum 45px i padding 0.5rem / 15px.
Awatar otwartej Przestrzeni ma 32px; pozostałe tytuły nie rezerwują pola ikony.
`PageTabs` zachowuje 13.5px/400, ikony 18px i błękitne podkreślenie
aktywnego widoku, zgodnie z otwartą Przestrzenią. Na wąskich ekranach akcje
mogą przejść do kolejnego wiersza, a zakładki przewijają się poziomo wewnątrz
nagłówka. Wspólny CSS jest w `components/page-header.css`.

W Kalendarzu przełącznik „Dzień / Tydzień / Miesiąc / Rok” znajduje się po
prawej stronie paska narzędzi (`Toolbar.actions`), jako tekstowa grupa
`tasks-segments app-toolbar__segments`, zgodna z przełącznikiem skali Osi czasu.
Aktywny przycisk ma `aria-pressed` i szare podświetlenie. Nagłówek zawiera
tytuł i „Nowe wydarzenie”, bez osobnego wiersza zakładek. Nawigacja po datach,
nazwa okresu, licznik i wyszukiwarka pozostają po lewej.
Grupa widoków ma szerokość `--calendar-views-width`: 280px, a do szerokości
kontenera 1050px — 244px. Przyciski dzielą tę szerokość równo.
Pasek i treść mają ten sam boczny padding `--app-page-padding-x`.
Do szerokości kontenera 720px grupa zajmuje cały kolejny wiersz paska.
Jej szerokość jest niezależna od prawego panelu.
Pasek Kalendarza nie zawiera wyboru „Wszystkie pozycje” ani filtra „Kolory”.
Pokazuje wszystkie dostępne wydarzenia i zadania w wybranym okresie;
pozostają wyszukiwarka oraz licznik pozycji.
Kolory wydarzeń i wybór koloru w formularzu pozostają dostępne.
Pole „Kolor” w oknie wydarzenia zajmuje pełny wiersz i używa wspólnego
`shared/ColorControl`, zgodnego z kolorem nazwy w konfiguracji Przestrzeni:
próbka otwiera paletę, pole przyjmuje `#RRGGBB`, „Domyślny” przywraca
czerwień, a podgląd pokazuje oznaczenie wydarzenia. Kontrolki korzystają
z istniejących klas `documents-color-control` i `work-configuration-color`
i zawijają się na wąskich ekranach. Style próbki i układu znajdują się
w `components/shared-controls.css`, dostępnym również przy bezpośrednim
wejściu do Kalendarza. `calendar-color-preview` jest wariantem
etykiety wydarzenia o naturalnej szerokości, bez zachowania przycisku.

Prawy pasek Kalendarza jest identyczny z panelem przy Przestrzeniach i liście
zadań: wspólny `shell/TodaySidebar` pokazuje mini kalendarz i „Plan na dziś”.
Pierwszy render dziedziczy `default_today_sidebar` z `core/base.html`.
`CalendarPage` nie renderuje osobnego portalu ani „Planu dnia”. Wspólna
powłoka zachowuje szerokość 272px, zapamiętane rozszerzenie i szufladę
do 1100px. Kliknięcie dnia w mini kalendarzu otwiera odpowiednią datę
w głównym Kalendarzu. Uchwyt `right-sidebar-edge-toggle` zwija i otwiera panel,
oddając miejsce siatce bez zmiany jej widoku.
„+N więcej” w miesiącu otwiera wskazany dzień w głównej siatce, pokazując
wszystkie jego pozycje. Tworzenie wydarzeń pozostaje w nagłówku i komórkach.
Wspólne reguły w
[`calendar.css`](../static/css/calendar.css) obejmują React i pierwszy render Django.
Pozycje w komórce miesiąca przewijają się, gdy brakuje wysokości, dzięki
czemu nie zasłaniają następnego tygodnia i zachowują dostęp do „+N więcej”.

Specjalistyczne treści, np. kalendarz, tablica, edytor pliku
i kadrowanie obrazu, zachowują swój układ. Kolejne wyniki odsłania
wspólny pasek „Pokaż więcej” pod listą. Wspólne komponenty określają wygląd
kontrolek, stanów błędu i działania okna. Każdą zmianę porównaj z ekranem
referencyjnym przy tej samej szerokości, również po ponownym wejściu.

## Strony błędów HTTP

Strony błędów używają uproszczonej powłoki z logo Ancore, kodem HTTP, krótkim
komunikatem po polsku i odnośnikiem „Wróć do strony głównej”. Styl
[`http-error.css`](../static/css/components/http-error.css) współdzielą Django
i Nginx. Korzysta z tokenów aplikacji, krojów Funnel i wspólnego przycisku
głównego. Powłoka działa bez JavaScriptu. Szablon Django jest renderowany
bez kontekstu sesji i Workspace, dzięki czemu również awaria bazy może
zakończyć się czytelną stroną. [Obsługa błędów HTTP](ARCHITECTURE.md#błędy-http).

## Klawiatura i błędy formularzy

Fokus klawiatury kontrolek jest widoczny także w przewijanych listach,
formularzach oraz na logowaniu. Pola wpisywania tekstu, liczb i dat oraz
wyszukiwarki w listach wyboru zachowują zwykłe obramowanie bez obrysu w kolorze akcentu aktywnego pola. Tak samo zachowują się przyciski w oknach potwierdzenia,
w tym zamknięcie krzyżykiem; wyjątkiem jest systemowy tryb wymuszonych kolorów.
Wspólne `Dropdown` otwiera panel formularza strzałką
w dół na pierwszej widocznej kontrolce. Strzałki, Home i End nie przejmują
edycji tekstu ani obsługi natywnego selecta. Panel osadzony w formularzu
zamyka się po przeniesieniu fokusu poza niego, zachowując wartości pól.
Escape przywraca fokus przycisku; już obsłużone zdarzenie nie zamyka rodzica.
Po aktualizacji wartości wspólny `Select` przywraca fokus przycisku, jeśli
kontrolka miała fokus przed zmianą i jest nadal aktywna.

Błędy muszą być powiązane z polami przez `aria-invalid` i `aria-describedby`.
Dotyczy to również każdego checkboxa w grupie, pól Workspace, wydarzenia
Kalendarza, pliku i koloru w Dokumentach oraz obu dat nieprawidłowego zakresu
na osi czasu. Wspólny `FieldControl` utrzymuje opis pomocy również w wariancie
`bare`. `Select` przekazuje `required`, `disabled`, `invalid` i `describedBy`
na widoczny przycisk kontrolki. Po nieudanym zapisie `focusFormError`
w `FormDialog` i oknach Dokumentów przenosi fokus na pierwsze widoczne,
aktywne pole z błędem lub do
komunikatu ogólnego (`role="alert"`, `tabIndex={-1}`). Formularz zachowuje szkic
i możliwość ponowienia zapisu. Adapter HTML Dokumentów stosuje tę samą kolejność.
Pierwszy render Django nadaje komunikatowi pola jeden identyfikator
`<id_pola>_error`; nie dubluj ID generowanego przez listę błędów Django.

Dokumenty zapamiętują przycisk przed rozpoczęciem odczytu okna i przekazują
`returnFocus` do `Modal`. Zmiana podglądu na edycję zachowuje pierwotny
przycisk strony. Powrót przez historię przeglądarki odtwarza przewinięcie
katalogów Dysku i Dokumentów zarówno w tabeli, jak i w kafelkach.
Kalendarz tylko do odczytu wyłącza wszystkie wejścia do tworzenia wydarzeń;
stan pusty nie zachęca wtedy do niedostępnego dodawania.

## Wspólny dolny pasek narzędzi

Pod nagłówkiem i zakładkami znajduje się jedna powłoka `app-toolbar`.
Kontrolki tabeli i widoku, „Filtruj” i „Sortuj” trafiają do `filters`,
wyszukiwarka do `search`, a istniejące działania do `actions`.
Kontrolki, sortowanie i wyszukiwarka są po lewej; działania są wyrównane
do prawej. Do działań należą m.in. „Zapisz”, „Edytuj”, „Usuń”, „Dodaj”,
eksport, odświeżanie oraz operacje na zaznaczonych wierszach. Po lewej
stronie, przed kontrolkami, pasek listy pokazuje typ i liczbę pozycji,
np. „Zadania (36)”. Informacje o zakresie wyników pozostają przy kontrolkach.
Widoczność, wyłączenie i zakres operacji nadal wynikają z uprawnień
oraz stanu modułu.
Pasek listy w zwykłym stanie zawiera licznik wyników, „Filtruj”, „Sortuj”
i wyszukiwarkę. Po zaznaczeniu wierszy wspólna powłoka pokazuje po lewej
„Zaznaczono (n)”, a po prawej edycję, usuwanie i dostępne operacje zbiorcze.
Edycja jednej pozycji i operacje zbiorcze sprawdzają uprawnienia oraz liczbę
zaznaczeń. Odznaczenie przywraca licznik oraz kontrolki z zachowanymi wartościami.
**Aktywne filtry, ich usuwanie, informacje o zakresie wyników i operacje
zaznaczenia pozostają w tym samym pasku.** Nie renderuj pod nim drugiego
paska po zastosowaniu filtra lub zaznaczeniu wiersza. `app-toolbar__summary`
umieszcza etykiety i usuwanie filtrów w `filters`, bez własnej ramki,
paddingu ani wymuszonej pełnej szerokości. `selectionActions` przyjmuje
operacje na zaznaczeniu, gdy `actions` zawiera działania zwykłego stanu.
Gdy pasek ma same operacje zaznaczenia, `switchOnSelection` udostępnia slot
`actions` po wyborze wierszy. Długie etykiety mogą zawijać się wewnątrz
paska bez obcinania tekstu i poziomego przewijania strony.
Dotyczy to widoków Przestrzeni (w tym Raportów i Backlogu) oraz
informacji o wynikach Dysku/Dokumentów, w React i pierwszym renderze Django.
Pasek pozostaje poza przewijaną listą. Gdy wnętrze paska ma mniej niż 768 px
szerokości, rozwinięta wyszukiwarka przechodzi do pełnego wiersza także po
otwarciu paneli bocznych w szerokim oknie. Działania pozostają wyrównane do prawej.

`Toolbar` renderuje `div`. `DirectoryToolbar` renderuje `form` i przekazuje
atrybuty formularza. Oba eksportuje
[`shared/DirectoryToolbar.tsx`](../frontend/app/src/shared/DirectoryToolbar.tsx).
Licznik przyjmuje `listType` i `listCount`. W pierwszym renderze Django
używaj `core/includes/toolbar_list_count.html` z `list_type` i `list_count`.
Paski z akcjami zaznaczenia przekazują aktualne `selectionCount` w React.
W Django `selectable=True` dodaje licznik zaznaczenia, który aktualizuje
i odsłania istniejący adapter po zmianie wyboru. `app-toolbar--switch-on-selection`
przełącza widoczność kontrolek i slotów działań. Atrybut `data-toolbar-normal-actions`
oznacza slot zwykłego stanu, a `data-toolbar-selection-actions` slot zaznaczenia.
Paski z prostą listą możliwości mogą współdzielić `ToolbarQueryOptions`
i `core/includes/toolbar_query_options.html` z adresami zawierającymi aktualne
kryteria i rozpoczynającymi okno wyników od początku.
Licz wszystkie dostępne wyniki pasujące do bieżących filtrów i wyszukiwania
przed ograniczeniem „Pokaż więcej”. Dla pustej listy wyświetlaj 0.
Sloty w DOM mają kolejność `app-toolbar__list-count`, `app-toolbar__controls`,
`app-toolbar__search`, `app-toolbar__actions`. Zachowują wspólne
klasy `tasks-filterbar-*`; historyczna nazwa `tasks-filterbar-right`
wyszukiwarki nie określa jej bieżącego położenia.
Wyszukiwarka zaczyna się za kontrolkami, a grupa działań korzysta z
`margin-left: auto`. Nie dodawaj osobnej powłoki dla lewego i prawego obszaru.
`children` służy m.in. ukrytym polom formularza. Nie zagnieżdżaj formularzy:
dla osobnego formularza wyszukiwania lub filtrów wybierz `Toolbar`.
[`spaces/ViewToolbar.tsx`](../frontend/app/src/spaces/ViewToolbar.tsx) jest
adapterem tego komponentu: jego `children` trafia do `filters`.
Pierwszy render Django używa tych samych klas, nazw pól i istniejących
atrybutów obsługi JS.

Początkowo wyszukiwarka jest zwinięta do przycisku z lupą. Otwarcie przenosi
fokus do pola i zastępuje lupę przyciskiem × w tej samej ramce. Przycisk ×
i klawisz Escape zwijają pole, przenoszą fokus na lupę i zachowują wpisany
tekst. Kropka przy lupie oznacza, że w zwiniętym polu jest tekst. Każdy ekran
zachowuje swój sposób uruchamiania wyszukiwania. React i Django używają
`details`, więc przycisk rozwija pole również w pierwszym renderze bez JavaScriptu.

`ToolbarFilter` pokazuje `list-filter`, „Filtruj” i `chevron-down`.
`active` sygnalizuje zastosowane filtry, a opcjonalne `activeCount` dodaje
licznik. `ToolbarSort` pokazuje `arrow-up-down`,
„Sortuj”, bieżącą etykietę `current` za separatorem oraz `chevron-down`.
Oba przyjmują dotychczasowe opcje/pola jako `children` i `label` dla
dostępności. Zachowaj istniejący sposób zastosowania filtrów: zatwierdzenie
formularza albo automatyczne przejście po wyborze. Pola formularza muszą
pozostać skojarzone z nim również po otwarciu panelu (`layer={false}`
w formularzowym wariancie filtrów).

Styl określa [`components/app-toolbar.css`](../static/css/components/app-toolbar.css),
a wymiary tokeny w `base/variables.css`: samodzielne przyciski, selecty
i wyszukiwarka mają wspólną wysokość 36px (`--app-toolbar-control-height`)
na wszystkich szerokościach ekranu. Wyszukiwarka ma maksymalnie 420px
szerokości, odstęp między kontrolkami wynosi 8px, a pionowy padding 4px.
Sloty mają wspólną minimalną wysokość
wiersza 36px (`--app-toolbar-row-height`), także bez wyszukiwarki.
Jednowierszowy pasek ma 44px: 36px wiersza oraz po 4px u góry i dołu.
`--app-toolbar-min-height` wynika z tych tokenów; nie ustawiaj odrębnej
wysokości ani pionowych marginesów dla modułu.
`app-toolbar__segments` rozszerza wspólny wariant przełącznika Osi czasu:
jedna ramka o wysokości kontrolki, połączone przyciski z separatorami
i szare podświetlenie aktywnego stanu. Kalendarz używa go w `actions`.
Poziomy padding pochodzi z `--app-page-padding-x` (15px).
Przy mniej niż 768 px wewnątrz paska rozwinięta wyszukiwarka zajmuje pełny
wiersz. Zwinięta lupa ma wymiary 36 × 36 px.
Na wąskich ekranach i przy większej liczbie kontrolek pasek rośnie wraz
z zawiniętymi wierszami, zachowując pionowy padding 4px.
`app-toolbar--embedded` zeruje wyłącznie padding poziomy, gdy zapewnia go
rodzic; nie tworzy odrębnego stylu przycisków.

Na granicy paska i treści odstęp zapewnia sam pasek. Kontenery Przestrzeni
i Kalendarza nie dodają tam drugiego górnego paddingu. Dotyczy to także
Podsumowania Przestrzeni, gdzie `.work-summary` opakowuje `.work-summary-dashboard`
w React i pierwszym renderze Django. Mierz rzeczywistą przerwę od dolnej
krawędzi nagłówka do kontrolek i od kontrolek do treści, nie tylko padding
samego paska. Lista zadań, Oś czasu i Raporty
nie dodają `gap` bezpośrednio po pasku; odstępy między dalszymi panelami
pozostają właściwe dla danego widoku. Ta sama zasada dotyczy paska ustawień
Przestrzeni, bez dodatkowych pionowych marginesów.

Zakres kontrolek wynika z funkcji ekranu. Workspace może mieć samą
wyszukiwarkę. Zachowaj istniejące wejścia do edycji, usuwania i operacji
zbiorczych oraz ich ACL.
Ujednolicenie paska nie przywraca usuniętych przycisków trzech pasków,
menu wierszy ani ich kolumn. Specjalistyczne narzędzia edytorów dokumentów
pozostają przy edytorze.

## Jeden mechanizm kolejnych wyników: „Pokaż więcej”

W całej aplikacji listy korzystają z „Pokaż więcej”, zgodnie z listą zadań
Przestrzeni. Nie stosuj numerów stron, strzałek poprzednia/następna ani
wyboru liczby pozycji na stronę. Pierwsza porcja to 20 wyników; kliknięcie
odsłania kolejne 20 bez usuwania już widocznych wierszy i zaznaczeń.
Filtr lub nowe sortowanie rozpoczyna okno od pierwszych 20 wyników.

Używaj [`shared/LoadMore.tsx`](../frontend/app/src/shared/LoadMore.tsx),
[`shared/useLoadMorePage.ts`](../frontend/app/src/shared/useLoadMorePage.ts)
i [`components/load-more.css`](../static/css/components/load-more.css).
Wzorzec `work-list-more` ma pełną szerokość, wyśrodkowany tekst i licznik
`(wczytane / wszystkie)`, cienką górną linię oraz szare najechanie.
Stany: „Pokaż więcej”, „Wczytywanie…” oraz nieaktywny „Wszystkie wyniki”
(po doładowaniu całości); lista z maksymalnie 20 wynikami nie wymaga paska.
Zadania i Tagi przekazują własną nazwę końcowego stanu zarówno do `LoadMore`,
jak i szablonu Django. Etykieta uwzględnia nazwę listy i licznik. Po doładowaniu
zadania i Tagi ogłaszają pełny komunikat z liczbą wczytanych pozycji.
Błąd zachowuje dotychczasowe wyniki oraz pozwala ponowić ten sam odczyt.
Powtórne kliknięcia nie mogą uruchamiać równoległych odczytów tej samej porcji;
zmiana widoku lub filtra unieważnia spóźnioną odpowiedź.

Serwerowe okna z [`core/list_window.py`](../backend/core/list_window.py)
operują wyłącznie na wcześniej ograniczonych uprawnieniami i posortowanych
danych. Kolejne żądanie zwraca pełny prefiks 20 → 40 → 60; React podmienia
okno w stanie, zachowując tożsamość wierszy. Parametr `limit` utrwala wielkość
okna w URL. Dziennik pracy używa `work_log_limit`.
Stare adresy `page=2` oznaczają teraz pierwsze 40 wyników.
[`core/includes/load_more.html`](../backend/core/templates/core/includes/load_more.html)
zapewnia ten sam wygląd i kumulatywny wynik również bez JavaScriptu.
Workspace odsłania po 20 z już pobranej listy; powiadomienia zachowują kursor
oraz wspólny pasek „Pokaż więcej”.

## Tabele według Tagów

Wszystkie tabele danych aplikacji, również w oknach, używają `app-data-table`
i tokenów `--data-table-*` z `base/variables.css`. Wzorzec obejmuje katalogi
Przestrzeni, Filtrów, Pulpitów i Workspace, tabelę „Dla ciebie”, członków
Workspace, udostępnienia, konfigurację Przestrzeni, Dyski/Dokumenty,
dziennik pracy, raporty i listę plików archiwum. Zawartość importowanych
arkuszy, grupowane listy zadań bez nagłówków kolumn oraz specjalistyczne
osie czasu, kalendarze, tablice i karty zachowują własną strukturę.
Tabele sięgają bocznych krawędzi panelu, karty lub treści okna również
na telefonie. Odstępy nagłówków, pasków narzędzi i komórek są niezależne
od szerokości tabeli.

```text
┌──────┬─────────────────────┬──────────────────┬─────────────────┐
│  □   │ ikona NAZWA         │ ikona KOLUMNA    │ ikona KOLUMNA   │
├──────┼─────────────────────┼──────────────────┼─────────────────┤
│  □   │ Wartość             │ Wartość          │ Wartość         │
├──────┼─────────────────────┼──────────────────┼─────────────────┤
│  □   │ Wartość             │ Wartość          │ Wartość         │
└──────┴─────────────────────┴──────────────────┴─────────────────┘
```

Nagłówek jest biały, ma wielkie litery i ikonę 14px przed nazwą kolumny.
Nagłówek i standardowy wiersz mają 35px, tekst Funnel Sans 13px/400
z interlinią 1.45, separatory 1px `#e1e4e7`. Padding poziomy nagłówka
wynosi 0.5rem, danych 0.75rem; kontrolki są wyśrodkowane bez paddingu.
Kolumny zaznaczania oraz zachowanych skrótów edycji, informacji, notatek
i przełączania Workspace mają szerokość 40px. Nagłówki skrótów są wizualnie
puste, z nazwą dostępną dla czytnika ekranu.
Nie dodawaj zaznaczania ani działań, których dany moduł nie obsługuje.
Najechanie i zaznaczenie stosują 8% akcentu Refract oraz pasek 3px
z lewej. Istniejące skróty wierszy zachowują swoje wspólne klasy przycisków.

Siatki oznaczaj przez `app-table-header` i `app-table-row`; komórki zachowują
`data-column`, role ARIA lub jawną klasę `app-table-cell`. Natywne `<table>`
używają dodatkowo `app-data-table--native`, treść nagłówka `app-table-heading`,
a istniejące komórki kontrolek `app-table-control`.
Wspólny arkusz określa wygląd, a moduł nadal szerokości/ukrywanie kolumn,
przewijanie, wyrównanie liczb oraz sortowanie, filtry, wybór i zmianę szerokości.
Nie dodawaj `tasks-tag-sheet` do innych tabel: ta klasa ustawia kolumny Tagów.
Wiersze plików pokazują lokalizację obok nazwy.
Na telefonie przewijaj tabelę w jej kontenerze, bez rozszerzania całej strony.
Pierwszy render Django stosuje te same oznaczenia.

## Wspólna powłoka React

`frontend/app/src/shell/Shell.tsx` renderuje nagłówek, menu Workspace,
minimalne menu zarządzania, Favorites i globalne panele. `core/base.html`
zachowuje kontenery oraz pierwszy render. Istniejące klasy, font, tokeny,
szerokości i wysokości kontrolek pozostają wspólne. Minimalny wariant selektorów
w `layout/main.css` uwzględnia korzeń Reacta z `display: contents`, zachowując
wysokość topbaru i położenie sidebaru. Dropdowny korzystają ze wspólnego
adaptera; `.react-sidebar-row-menu` nie dodaje własnego pola w układzie.

Powłoka aplikacji ma jednolite jasne tło `--app-shell-bg` (`#faf9f5`).
Warstwa `body::before` wypełnia nim odstępy i odsłonięte narożniki paneli.
Wspólne tokeny
`--glass-surface-bg: var(--card-bg)` i `--glass-surface-filter: none`
zapewniają białe powierzchnie paneli bez rozmycia.

Górny pasek i lewe menu tworzą jedną powierzchnię bez obramowania,
w kształcie litery L i w kolorze tła aplikacji `--app-shell-bg`. Mają
wyrównaną lewą krawędź, również po zwinięciu menu lub otwarciu szuflady
na telefonie. Główna treść i prawy panel zaczynają się
`--app-shell-gap` (4px) pod górnym paskiem. Ich ramki
używają `--border-color`, a narożniki `--app-shell-radius` (15px).
Ten sam odstęp oddziela sąsiednie powierzchnie i zachowuje margines od
bocznych i dolnej krawędzi okna. Geometrię współdzielą React, pierwszy
render Django i zasłona ładowania nawigacji przez
[`layout/panels.css`](../static/css/layout/panels.css). Wysokość treści
uwzględnia odstępy, zachowując wewnętrzne przewijanie stron.

Uchwyty zmiany szerokości lewego i prawego panelu współdzielą reguły
w `layout/panels.css`. Oba mają pole chwytania 9px oraz linię 3px,
wyśrodkowaną w odstępie między panelem bocznym a główną treścią.
Linia jest odsunięta o 12px od góry i dołu paneli; wskazanie kursorem,
fokus klawiatury i przeciąganie pokazują ten sam `--system-interaction`.
Linia jest wskaźnikiem fokusu bez dodatkowej ramki; tryb wymuszonych kolorów
zachowuje systemowy obrys.
Pozycjonowanie `fixed` utrzymuje uchwyty poza przycinaną zawartością paneli.
Dotychczasowe zasady ukrywania po zwinięciu oraz na ekranach mobilnych
pozostają wspólne z mechanizmem zmiany szerokości.

Prawy panel ma bazową szerokość `--app-right-sidebar-width` (272px). Na stronie
zadania pokazuje jego właściwości i używa `--app-task-sidebar-width` (370px).
W Kalendarzu i pozostałych widokach korzystających z domyślnej zawartości panelu jest ten sam
miesięczny kalendarz, bez osobnego nagłówka i przycisku otwarcia.
Kalendarz korzysta z poniedziałkowego początku tygodnia, wyróżnia dzisiejszy
dzień, pozwala przełączać miesiące i wrócić przyciskiem „Dzisiaj”. Kliknięcie
dnia otwiera go w pełnym Kalendarzu. Pod kalendarzem plan dnia ma zwijane
grupy nazwane według Przestrzeni oraz końcową grupę „Kalendarz” dla wydarzeń.
Nie ma osobnego widocznego nagłówka „Plan na dziś”. Zakres nadal obejmuje
wydarzenia przypadające na dziś oraz widoczne, niezakończone zadania
z dzisiejszym terminem w aktywnym Workspace, bez ograniczenia do wykonawcy.
Grupy powstają z aktualnie doładowanego wspólnego okna; licznik grupy pokazuje
liczbę jej doładowanych pozycji. Przestrzenie są w kolejności pierwszego
zadania w tym oknie, a wpisy wewnątrz grup pozostają chronologiczne
(wydarzenia całodzienne przed godzinowymi). Tożsamość grupy wynika z ID
Przestrzeni, więc powtarzające się nazwy nie łączą ich zadań.
`shared/StatusGroup` oraz include `issue_group_header.html` zapewniają
wspólne obramowanie, licznik i przycisk zwijania. Wszystkie Przestrzenie
mają jednakowy jasnoniebieski nagłówek jak grupa „Nowe”, a grupa wydarzeń
„Kalendarz” — jasnobeżowy jak „W toku”. Kolor zależy od ID grupy `events`,
nie od jej nazwy. Wariant używa `headerClassName` / `header_class`
oraz `icon={null}` / pominiętego `icon`: etykieta jest nazwą Przestrzeni,
bez ikony statusu. Długie nagłówki mają wielokropek i pełne `title`.
Zwinięcie w React pozostaje po odświeżeniu danych i doładowaniu tej samej grupy.
Wiersz zadania używa kompaktowej tożsamości z listy Przestrzeni: ikona
priorytetu, trwały klucz, kolorowa ikona statusu, tytuł i godzina po prawej.
Nazwa Przestrzeni jest w nagłówku grupy. Priorytet współdzieli `shared/TaskPriority`
z listą Przestrzeni, a status korzysta z tej samej kategorii, etykiety i koloru
konfiguracji. Długi tytuł lub klucz ma wielokropek; pełny tekst jest w linku i jego
`title`. Wiersze używają tokenów tekstu, separatora i podświetlenia tabeli,
z akcentem po lewej przy wskazaniu lub fokusie, jak lista Przestrzeni.
Cały wiersz otwiera szczegóły zadania.
Wiersz wydarzenia pokazuje tytuł, kwadratowy znacznik 12×12px z narożnikami 3px w zapisanym kolorze
i godzinę lub „Cały dzień”; otwiera wydarzenie w Kalendarzu. Wydarzenie
rozpoczęte wcześniej pokazuje również datę rozpoczęcia.
Lista przewija się w pozostałej wysokości panelu; „Pokaż więcej” odsłania
kolejne wyniki po 20. Pusta lista pokazuje „Brak zadań i wydarzeń na dziś.”,
a błąd odczytu pozwala ponowić żądanie. Wyłączenie modułu Przestrzeni
pomija zadania, zachowując wydarzenia.
Powłokę renderuje `shell/TodaySidebar.tsx`, a pierwszy render Django
`core/includes/today_sidebar.html`; oba używają klas `today-sidebar`
z `layout/panels.css`. Wyłączenie modułu Kalendarza ukrywa domyślną zawartość.
Podczas edycji układu Pulpitu prawy panel wyświetla katalog gadżetów.
Na komputerze szerokość prawego panelu można zmieniać uchwytem po jego lewej
stronie. `right-sidebar-resizer` pozostaje w szczelinie także podczas przewijania
zawartości. Zakres wynosi 240–520px i dodatkowo zostawia co najmniej 360px
na główną treść, uwzględniając szerokość lewego menu i skalę interfejsu.
Szerokość zapisywana w `ancoreRightSidebarWidth` obowiązuje również
w Kalendarzu i właściwościach zadania. Zmniejszenie okna ogranicza bieżący
rozmiar bez zmiany zapisanej preferencji. Dwuklik przywraca domyślny rozmiar
(272px, a w zadaniu 370px). Uchwyt obsługuje klawiaturę: strzałka w lewo
poszerza panel, w prawo zwęża, Shift zwiększa krok z 8 do 24px, Home/End
wybierają granice zakresu. Do 1100px i po zwinięciu panelu uchwyt jest
ukryty; mobilna szuflada zachowuje ograniczenie do szerokości ekranu.
Oba panele używają wspólnego `shell/SidebarEdgeToggle` i stylu
`sidebar-edge-toggle`. Lewy wariant `left-sidebar-edge-toggle` znajduje się
przy prawej krawędzi nawigacji; przy rozwinięciu wskazuje w lewo, a po
zwinięciu w prawo. Na komputerze pozostaje przy pasku ikon o szerokości
64px, podążając za animacją i zmianą szerokości menu. Do 767px zamknięty
uchwyt jest przy lewej krawędzi okna i otwiera istniejącą szufladę.
Górny pasek nie zawiera przycisków zwijania paneli; dostęp zapewniają
uchwyty krawędziowe. Escape i tło szuflady przywracają fokus uchwytowi.
Nawigacja i otwarcie innych paneli zamykają menu bez przejmowania fokusu.

Pionowy przycisk `right-sidebar-edge-toggle` przy górnej części lewej krawędzi
prawego panelu zwija go, oddając miejsce treści. Po zwinięciu pozostaje przy
prawej krawędzi okna i ponownie rozwija panel. Ma szarą linię 3×56px w polu
kliknięcia 24×88px, polską etykietę, `aria-expanded` i widoczny fokus klawiatury.
Pośrodku linii jest jasnoszara zakładka 18×28px z zaokrągleniem `--radius`,
wyraźnym neutralnym obrysem i cieniem `--shadow-sm`. Linia używa pełnego
`--system-interaction`, obrys 65% tego koloru, a tło 5% na bieli `--card-bg`.
Wspólna ikona `chevron-right` ma ciemny kolor `--text-primary`,
rozmiar 12px i wskazuje w prawo przy otwartym panelu, a po zwinięciu obraca
się w lewo. Zakładka i linia mają wspólny środek, ograniczony przy krawędzi
ekranu tak, aby cały przycisk mieścił się również w mobilnej szufladzie.
Hover delikatnie przyciemnia kontrolkę bez jej przesuwania. Fokus klawiatury
ma obrys w kolorze akcentu wewnątrz zakładki; tryb wymuszonych kolorów zachowuje
systemowy obrys. Ograniczenie ruchu wyłącza przejścia kolorów.
Jest niezależny od uchwytu zmiany szerokości i ma nad nim pierwszeństwo
w swoim obszarze. Desktop zapamiętuje wybór w `ancoreRightSidebarCollapsed`; bootstrap
odtwarza klasę przed załadowaniem CSS. Przy szerokości okna do 1100px panel
jest początkowo zamkniętą szufladą, bez zmiany preferencji desktopowej.
Escape, kliknięcie tła, nawigacja i zmiana szerokości zamykają szufladę.
Zamknięcie przez Escape lub tło przywraca fokus uchwytowi przy krawędzi. Otwarcie na telefonie
zamyka lewe menu; treść pod szufladą jest `inert`. Host okien pozostaje
dostępny, aby formularz otwarty z panelu przyjmował wpisywanie i fokus.
Szuflada i `Modal` współdzielą blokowanie tła, zachowując je także po
zmianie szerokości przy otwartym oknie. Panel nie zmienia działania
Stickera ani Powiadomień. Do 600px wyszukiwarka zajmuje drugi wiersz górnego
paska, aby kontrolki i pole wyszukiwania mieściły się bez nakładania.

Podświetlenia menu nakładają się na jednolite tło: neutralne najechanie korzysta
z 6% krycia `--system-interaction`, a naciśnięcie z 10%. Aktywna pozycja
ma błękitne tło o kryciu 10%, wzmacniane do 16% przy najechaniu, fokusie
lub otwartym menu wiersza. W aktywnym wierszu tło rodzica jest przezroczyste,
więc kolory nie nakładają się. Tekst i zwykłe ikony aktywnej pozycji używają
ciemniejszego wariantu akcentu (`--sidebar-space-selection-ink`: 60% akcentu
z czernią), aby zachować czytelność na jasnym tle; znacznik i fokus zachowują
bazowy akcent. Krótkie przejście tła ma 120ms; preferencja
ograniczenia ruchu wyłącza przejścia istniejącą regułą powłoki.
Fokus klawiatury linków i „Więcej…” ma wewnętrzny obrys 2px,
również w panelu zwiniętego menu. Lokalna reguła obrysu nadpisuje globalne
`outline: none !important`; zwykłe kliknięcie nie utrzymuje fokusu wizualnego.

Nazwa Workspace w topbarze wykorzystuje dostępną szerokość przed wyszukiwarką,
niezależnie od szerokości i zwinięcia bocznego menu. Wielokropek pojawia się
dopiero po wypełnieniu tego miejsca. Menu wyboru zachowuje własną szerokość,
a na telefonie przycisk pokazuje sam awatar.

Menu ma dotychczasowe grupy i skróty, zapamiętywanie szerokości/zwinięcia,
podmenu w zwiniętym pasku oraz backdrop na telefonie. Wybór Workspace
obsługuje wyszukiwanie z normalizacją polskich znaków i klawiaturę.
Ikony podpunktów Pulpitów, Przestrzeni i Filtrów mają wspólne pole 20×20px
oraz stałą szerokość w układzie flex przez `--sidebar-subnav-icon-size`.
Dotyczy to SVG, emoji Pulpitów, awatarów Przestrzeni, pulpitu domyślnego,
wyszukiwania i przycisków „Więcej…”, także w zwiniętym i mobilnym menu.
Nagłówki sekcji zachowują token `--sidebar-icon-size` o wartości 18px.
Pickery Przestrzeni, Pulpitów i Filtrów używają istniejącej powłoki popover,
stanu pustego/błędu/ponowienia, strzałek i Escape z powrotem fokusu.
Menu mobilne wyłącza treść przez `inert` i ogranicza Tab do swoich kontrolek.
Maksymalne rozsunięcie lewego menu uwzględnia szerokość otwartego prawego
panelu, odstępy i skalę UI, zostawiając co najmniej 360px logicznej szerokości
treści. Ograniczenie chwilowe nie nadpisuje zapamiętanej preferencji szerokości.

Akcje oznaczania Przestrzeni, Pulpitów i Filtrów współdzielą
`tasks-favorite-toggle` oraz stan `aria-pressed`. Oznaczony element ma pełną
żółtą gwiazdkę `star-filled` (`#e2b203`), także przy hover/fokusie;
nieoznaczony ma zwykły kontur `star`. Dotyczy to menu bocznego i jego panelu
skrótów oraz zachowanych kontrolek gwiazdek Filtrów, w React i pierwszym
renderze Django.
Dekoracyjne gwiazdki zakładek i nagłówków pozostają konturowe.

Favorites zachowują bazę i klucze ustawień. Obsługują dodanie/usunięcie przez
przeciąganie, zmianę kolejności, anulowanie gestu oraz Alt+strzałki i akcje
dostępne klawiaturą. Dotyk używa ikony jako uchwytu, a tekst pozwala przewijać
menu. Natywny drag linku wewnątrz ulubionego wiersza jest wyłączony, by nie
przerywał gestu wskaźnika. Krótkie komunikaty renderuje `Toasts.tsx`, z tymi
samymi klasami i bez interpretacji HTML. Formularze otwierane z menu używają
`FormDialog` w `app-shell-modals`, ze wspólną obsługą fokusu i szkicu.

Historyczne odwołania do szablonów i ich kontrolerów poniżej opisują wzorzec
wyglądu oraz zgodność; aktualne interakcje przeniesionych ekranów należą do Reacta.

## Konta w React

Logowanie, rejestracja, wybór i tworzenie Workspace współdzielą wariant
Hallmark Refract (water/pool). Pierwszy render korzysta z
[auth_refract.html](../backend/accounts/templates/accounts/auth_refract.html),
a widoki React z [AuthLayout](../frontend/app/src/accounts/AuthLayout.tsx).
Styl [auth-refract.css](../static/css/components/auth-refract.css) ładuje
lokalne kroje Funnel Display i Funnel Sans, jasne tło oraz błękitny akcent.
Na szerokim ekranie krótki opis Ancore stoi po lewej, a formularz lub lista
Workspace po prawej, w półprzezroczystym panelu z jasną krawędzią i cieniem.
Nad nimi jest zaokrąglony pasek z logo Ancore. Znak logo ma 32 × 32 px.
Przy logowaniu i rejestracji pasek zawiera także zakładki bez obramowania
w kolejności „Logowanie”, „Rejestracja”.
Kolor tła wyróżnia najechaną i aktywną zakładkę. Aktywny link zachowuje
`aria-current="page"`.
Po wyłączeniu rejestracji zakładka „Rejestracja” znika z logowania,
a ekran zaproszenia pokazuje jedynie odnośnik do logowania. Bezpośredni
adres rejestracji pokazuje komunikat oraz przycisk „Zaloguj się”
w tej samej powłoce Refract.
Do 800 px formularz zajmuje jedną kolumnę, a skrócona kompozycja mieści
nawigację i wszystkie kontrolki w szerokości ekranu.

Tło kont pokazuje błękitne, zaokrąglone płaszczyzny z
`static/img/auth/material-account-background.webp`. Oryginalny shader Refract
nakłada na grafikę delikatny ruch światła. Animacja wstrzymuje się poza
widoczną stroną. Przy ograniczonym ruchu, bez WebGL lub JavaScriptu widoczna
jest statyczna grafika. Ekran dołączania przez zaproszenie korzysta z
`auth_base.html` z jednolitym tłem.

Pola mają etykiety, wysokość 48 px i jasne wypełnienie. Przy najechaniu
i ustawieniu fokusu obramowanie zachowuje swój kolor. Widoczny fokus lekko
zmienia tło pola. W logowaniu i rejestracji dodatkowy obrys wskazuje aktywne
pole, a etykiety są bez podkreślenia. W formularzu tworzenia Workspace
widoczny fokus podkreśla etykietę. Błędne pole ma czerwone obramowanie.
Email ma przykład `email@firma.pl`. Autouzupełnianie zachowuje czytelne tło
tekstu i przycisku podglądu hasła. Imię i nazwisko stoją obok siebie powyżej
380 px, hasła są w osobnych wierszach, a długi formularz przewija się w pionie.
Pierwszy render Django zachowuje ten sam układ i formularze POST.
`auth.js` obsługuje przycisk podglądu hasła w formularzach Django, a React
obsługuje go we własnych formularzach.
Błędy formularza są ogłaszane i otrzymują fokus; pola zachowują wpisany szkic.

Po utworzeniu konta ekran „Utwórz Workspace” otwiera formularz z jednym
wymaganym polem nazwy o limicie 140 znaków. Przycisk z ikoną iskier „Wylosuj nazwę Workspace”
wstawia do pola jedną ze 100 zabawnych polskich nazw. Każde losowanie zmienia
aktualną nazwę, a propozycję można edytować przed zapisaniem.
Generator korzysta ze wspólnego `workspace-name-generator.js` w React
i w pierwszym renderze Django, z tym samym układem pola co podgląd hasła.
Przycisk „Utwórz Workspace” pokazuje rzeczywisty stan zapisu
„Przygotowywanie Workspace…”.
Sukces otwiera nowe środowisko. Pod przyciskiem wiersz „Masz już Workspace?” z linkiem „Wybierz Workspace”
otwiera osobną stronę `/accounts/workspaces/` w tej samej powłoce kont.
Ta strona pojawia się również po logowaniu, niezależnie od liczby dostępnych
Workspace i zapisanej preferencji domyślnej. Wyjątkiem jest powrót do
potwierdzenia oczekującego zaproszenia.
Strona zawiera listę miejsc pracy dostępnych dla konta, bez formularza tworzenia,
oraz dwa zwarte wiersze: „Chcesz utworzyć kolejny Workspace? Utwórz Workspace”
i „Nie widzisz swojego Workspace? Wyloguj się i zmień konto”. Druga akcja
jest przyciskiem formularza POST wylogowania z CSRF; dopiero po wylogowaniu
otwiera ekran logowania. Sesja przeglądarki obsługuje jedno konto.
Podkreślone działania znajdują się pod linią oddzielającą listę.
Wiersze są rozdzielone cienką linią i pokazują wspólny awatar Workspace
(własne zdjęcie, wybraną ilustrację albo stabilny motyw automatyczny).
Dłuższa lista ma własne przewijanie, a wiersze mają widoczny fokus klawiatury.
Pusta lista wyświetla „Brak dostępnych Workspace.”. Wybór wysyła standardowy
POST z CSRF do przełącznika Workspace i otwiera jego „Dla ciebie”. Ten sam
układ i działanie zachowuje pierwszy render Django bez JavaScriptu.
Publiczny ekran linku do dołączenia korzysta z tej samej powłoki: nazwa
Workspace, rola, logowanie/rejestracja i potwierdzenie przez POST albo komunikat
niedostępnego linku. Link nie jest przypisany do adresu e-mail. GET nie nadaje dostępu.

Profil zachowuje wspólną powłokę szczegółów i przycisk „Edytuj profil”
w nagłówku. Treść jest wyśrodkowana, ograniczona tokenem `--page-max-width`
i przewija się jako całość w `profile-overview`. Sekcja otwierająca łączy
baner, częściowo zachodzący na jego dolną krawędź awatar, nazwę, ID Ancore,
status obecności i stanowisko. Kliknięcie awatara otwiera jego edytor;
brak stanowiska udostępnia akcję „Dodaj stanowisko”.

Nad awatarem znajduje się osobisty baner z przyciskiem „Zmień baner”.
Bez własnego obrazu wykorzystuje lokalną grafikę Material Design 3
`static/img/auth/material-profile-banner.webp`. [Pochodzenie i prompt](../static/img/auth/README.md).
Baner i kadr w edytorze mają proporcje 4:1. `object-fit: cover`, pozycja i skala
pokazują zapisany kadr bez zmieniania przesłanego pliku. Domyślnie obraz
jest wyśrodkowany bez dodatkowego powiększenia. Zalecany rozmiar obrazu
to 1600 × 400 px.
Osobny `BannerEditor` otwiera wspólny `Modal` w dużej powłoce edytora zdjęcia
awatara: panel pływa pośrodku ekranu, a pole z szachownicą zawiera prostokątny
kadr 4:1 z obrysem i przyciemnionym otoczeniem. Bez własnego obrazu i po
„Usuń” pokazuje pusty podgląd „Wybierz baner użytkownika”. Stopka zawiera
„Usuń”, „Zmień” i „Zapisz”. „Zmień” otwiera ukryty wybór pliku przyjmujący
PNG, JPG i WebP do 5 MB. Własny lub nowo wybrany obraz można przeciągać
w podglądzie; stale widoczne suwak „Powiększenie obrazu” oraz przyciski
minus/plus („Pomniejsz obraz” i „Powiększ obraz”) zmieniają skalę od 100%
do 300%. Kadrowanie i powiększenie są nieaktywne bez odczytanego obrazu,
przy błędzie pliku i podczas zapisu. Podgląd „Kadr banera” obsługuje też strzałki klawiatury,
a Shift zwiększa krok przesuwania. Pozycja pozostaje w granicach obrazu.
Kontrolki powiększenia używają istniejących klas `profile-photo-zoom-controls`
z edytora awatara. Zmiana zaczyna obowiązywać po „Zapisz”, także gdy edytowany
jest tylko kadr istniejącego obrazu. Przycisk zapisu jest nieaktywny bez zmian.
„Usuń” zmienia wyłącznie szkic: opróżnia podgląd, a dopiero „Zapisz”
usuwa własny baner i przywraca na profilu domyślną grafikę, środek kadru
i powiększenie 100%. Usunięcie nowo wybranego pliku przy braku zapisanego
banera pozostawia profil bez zmian. Zamknięcie edytora zachowuje zapisany obraz.
Błędy formatu, rozmiaru i odczytu obrazu blokują zapis; błąd serwera zachowuje
wybrany plik, pozycję, powiększenie i podgląd.
Modal zachowuje fokus, Escape, potwierdzenie odrzucenia szkicu i blokadę
kontrolek, w tym wyboru pliku, podczas zapisu. Pierwszy render Django udostępnia pod „Zmień baner”
rozwijany, natywny formularz z CSRF, działający bez JavaScriptu. Oprócz uploadu
i resetu zawiera pola „Pozycja pozioma (%)”, „Pozycja pionowa (%)” oraz
„Powiększenie”, z tą samą walidacją zakresów co API. Ten formularz i kontrakt
API zachowują dotychczasowe działanie.

Pod banerem i danymi użytkownika `profile-details-grid` ma dwie kolumny.
Lewa zawiera „O mnie”, opcjonalną kartę „Uzupełnij swój profil” oraz informację,
że dane są wspólne dla Workspace użytkownika. Pusty opis pokazuje „Daj się
poznać” i przycisk „Dodaj opis”. Sugestie dotyczą wyłącznie brakującego opisu,
stanowiska i telefonu; licznik wskazuje liczbę uzupełnionych pól z trzech.
Po uzupełnieniu wszystkich karta znika. Akcje Reacta otwierają wspólny edytor
z fokusem na odpowiednim polu; natywny pierwszy render otwiera formularz
przez istniejący adapter `profile.js`.

Prawa kolumna dzieli dane na „Dane kontaktowe” i „Konto i aktywność”.
Obie sekcje zachowują obrys, zaokrąglenie, cień i odstępy panelu zadania
ze wspólnej reguły `tasks.css`. Karta kończy się na ostatniej sekcji i przewija
razem z pozostałą treścią. Do 800px kolumny układają się jedna pod drugą.
E-mail i telefon są linkami `mailto:` i `tel:`. React dodaje kopiowanie
e-maila, ID Ancore i telefonu: sukces zmienia ikonę i ogłasza potwierdzenie,
a błąd wyświetla komunikat z możliwością ręcznego skopiowania tekstu.
Brak telefonu udostępnia akcję dodania numeru. Sekcja konta pokazuje zmianę
statusu, dostęp, „Rolę w aplikacji”, datę dołączenia i ostatnie logowanie.
Profil nie zawiera sekcji „Konta w sesji” ani akcji dodawania, przełączania
i usuwania kont z sesji. Zmiana tożsamości odbywa się przez wylogowanie
i ponowne logowanie.
Warianty `profile-overview`, `profile-hero`, `profile-details-grid`
i `profile-edit-avatar` w `profile.css` korzystają ze wspólnych tokenów,
kontrolek i awatarów. Układ mobilny zachowuje pełne dane kontaktowe
oraz wspólne przewijanie treści profilu.
React renderuje formularz edycji we
wspólnym `Modal` z klasami `profile-edit-overlay`, `profile-edit-dialog`
oraz `profile-edit-form`. Zachowuje Escape, fokus, inert, błędy i potwierdzenie
odrzucenia zmian. Imię i nazwisko są obok siebie, opcjonalne drugie imię
poniżej. Zapis jest nieaktywny do pierwszej zmiany. Natywny sygnał `change`
wspólnego pickera awatara także oznacza formularz jako zmieniony, umożliwiając
zapis samego awatara i potwierdzenie odrzucenia takiego szkicu.
`FieldLabel` udostępnia oznaczenia wymaganych pól i pomoc ID Ancore.
Błędy pojawiają się przy polach, statusie i awatarze oraz w podsumowaniu
otrzymującym fokus. Podczas zapisu zablokowany jest również wybór awatara;
błąd nie resetuje szkicu ani wybranego obrazu. Pierwszy render Django
zachowuje układ i pomoc pól. Wybór statusu korzysta ze wspólnego dropdownu i menu z
zaznaczeniem aktualnej opcji, obsługiwanego również klawiaturą.

`shared/AvatarControl.tsx` jest wspólnym adapterem istniejącego pickera i
kadrowania. W profilu używa puli 30 zwierzęcych ilustracji, klas
`user-avatar-art` i pól `profile_photo*`; w Workspace zachowuje osobne
ilustracje, klasy i pola `workplace_photo*`. Zagnieżdżony picker i canvas
mają własny cykl życia. Minimalne adaptery `react.css` zachowują przepływ
kontenera awatara i wielowierszowe bio. Nie dodano nowego systemu stylów.

## Dolny pasek stron Przestrzeni

`spaces/base.html` umieszcza wspólny `spaces/pagination.html` pod przewijaną
treścią w bloku `work_pagination`. Pasek pozostaje widoczny przy dolnej
krawędzi panelu, także przy krótkiej lub pustej liście. Pokazuje zakres
wyników, strzałki i numery stron; aktualny numer ma `aria-current="page"`,
a niedostępne strzałki są wyłączone. Długie zakresy skraca tag
`pagination_pages` z `space_ui`, zachowując pierwszą, ostatnią i sąsiednie strony.
Linki używają `querystring`, zachowują filtry oraz zwykłe/scoped adresy
i korzystają z istniejącej częściowej nawigacji. Bez JavaScriptu działają
jako zwykłe linki.

Wariant `work-pagination` rozszerza wspólne klasy `tasks-project-pagination`
w `spaces.css`. Na wąskim ekranie zakres i przyciski mogą przejść do dwóch
wierszy. Korzystają z niego katalog/zarządzanie Przestrzeniami oraz katalog/wyniki Filtrów.
Podsumowanie, oś czasu, raporty, ustawienia i szczegóły zadania nie pokazują tego paska.
Tagi przestrzeni korzystają z paska „Pokaż więcej” pod tabelą.

Tablica Przestrzeni nie pokazuje dolnego paska z zakresem i numerami stron,
również w pierwszym renderze Django. Wczytuje wszystkie dostępne zadania
pasujące do filtrów, bez podziału po 100 wyników; karty przewijają się
w dotychczasowych kolumnach. Nagłówki statusów zachowują liczniki.

Pod kartami każdej kolumny jest „Utwórz zadanie” z ikoną plusa, również
w pustej kolumnie. Puste kolumny nie wyświetlają ramki ani komunikatu
„Brak zadań”, zarówno w React, jak i pierwszym renderze Django.
Wariant `work-board-create` używa istniejącego
`tasks-project-menu-button`, zachowuje szare interakcje i nie kurczy się
w przewijanej kolumnie. Otwiera wspólny modal z wybranym statusem; jego
nazwa dostępności zawiera nazwę kolumny. W czasie odczytu jest wyłączony,
a obserwator go nie widzi. `aria-disabled` i blokada ponownego żądania
zachowują fokus przycisku, dzięki czemu Escape wraca do tej samej kolumny.
W Scrum akcja wymaga aktywnego sprintu.
Pierwszy render Django zachowuje ten sam wygląd i adres formularza.

Lista zadań otwartej Przestrzeni ładuje osobno po 20 pozycji w każdym statusie.
Wiersze nie pokazują przycisku trzech kresek ani menu działań i nie rezerwują
na nie osobnej kolumny. Dotyczy to Reacta oraz pierwszego renderu Django.
Tytuł nadal otwiera zadanie, a checkbox służy do zaznaczania. Backlog
również nie renderuje tego menu ani jego kolumny.
Nagłówek grupy pokazuje pełną liczbę dostępnych wyników po filtrowaniu.
Pod wierszami jest pełnej szerokości, wyśrodkowany pasek „Pokaż więcej (20 / 21)”.
Wariant `work-list-more` rozszerza `tasks-filter-button` w `spaces.css`:
wysokość co najmniej 40px (44px dla dotyku), górna ramka, neutralne tło,
szare interakcje i licznik o mniejszym kryciu. Odczyt pokazuje „Wczytywanie…”,
błąd pozostawia zadania i pozwala ponowić tym samym przyciskiem.
Po ostatniej partii pasek zmienia się w „Wszystkie zadania (21 / 21)”;
małe grupy mieszczące się w pierwszej partii nie potrzebują paska.
Na telefonie wariant `work-item-list--incremental` przewija poziomo same
wiersze; nagłówek i pasek doładowania pozostają w szerokości widocznej grupy.
React zachowuje pozycję przewijania, zaznaczenia nadal dostępnych zadań
i zwinięcia grup podczas doładowania. Zmiana filtrów/sortowania zaczyna od
20 pozycji. Lista nie ma dolnego paska numerów stron. Pierwszy render
`spaces/task_list.html` zachowuje wygląd i zwykłe linki do rozszerzonej listy.

Backlog korzysta z tego samego paska `work-list-more`, wspólnej obsługi
Reacta i szablonu `spaces/load_more.html`. Każdy otwarty sprint i sekcja
Backlog wczytują niezależnie po 20 pozycji; ich nagłówki pokazują pełną liczbę
nieukończonych zadań po filtrach. Pasek jest pod wierszami i akcją tworzenia,
poza poziomym przewijaniem wierszy, także na telefonie. Doładowanie zachowuje
zaznaczenia, zwinięcia sekcji i pozycję przewijania; filtry i sortowanie
resetują zakres. Backlog nie pokazuje dolnego paska numerów stron ani tekstu
„Na stronie”. Sprint zawierający wyłącznie ukończone zadania pokazuje
„Wszystkie zadania w tym sprincie są ukończone.”.

## Kolejność identyfikacji zadania

Wiersze i karty zadań zachowują kolejność: priorytet → klucz (np. `HELP-24`)
→ stan → tytuł. Dotyczy to Listy zadań, Backlogu, Tablicy, Osi czasu,
„Dla ciebie”, wyników Filtrów i Podzadań. Klucz ma osobny
tor siatki o szerokości treści i pozostaje klikalny tak jak tytuł; w Podzadaniach
otwiera dotychczasowy modal edycji, z zachowaniem uprawnień.
React i wspólne szablony Django `spaces/row.html` oraz `spaces/card.html`
zachowują tę samą kolejność. Kolory, ikony i metadane pozostają wspólne.

## Wspólny pasek widoków Przestrzeni

Zakładka „Dokumenty” zachowuje nagłówek i zakładki Przestrzeni oraz używa
listy, kafelków, paska narzędzi i okien Dysku. „Prześlij pliki” i „Nowy folder”
są w nagłówku, a ścieżka zagnieżdżonego folderu jest przy pasku narzędzi.

Podsumowanie, Lista zadań, Tablica, Backlog, Oś czasu, Raporty i Tagi
korzystają z `spaces/ViewToolbar.tsx`, adaptera wspólnego `Toolbar`.
Pierwszy render Django używa tych samych klas `app-toolbar` i slotów.
Wymiary oraz odstępy określają `--app-toolbar-*` i `components/app-toolbar.css`,
zgodnie z [wspólnym dolnym paskiem narzędzi](#wspólny-dolny-pasek-narzędzi).

Po lewej znajdują się „Filtruj” i „Sortuj” (jeśli dany widok je obsługuje),
dodatkowe kontrolki widoku oraz wyszukiwanie; działania znajdują się po prawej.
Kolejność wizualna odpowiada kolejności klawiatury. Tagi zachowują wyszukiwanie
po 350ms od wpisania tekstu, a Oś czasu po zatwierdzeniu. Na małych ekranach
grupy zawijają się, rozwinięta wyszukiwarka zajmuje cały wiersz, a działania
zachowują wyrównanie do prawej.

Raporty mają pasek nad nagłówkiem, z filtrowaniem, okresem, sprintem
(w Scrum) i wykonawcą po lewej oraz odświeżaniem i eksportem po prawej.
Etykiety selektorów pozostają dostępne dla czytników ekranu.
Przełączniki skali Osi czasu zachowują wspólny segment i aktywny stan.
Zakres danych, uprawnienia oraz sposób zapisu filtrów pozostają bez zmian.

## Raporty Przestrzeni

Zakładka Raporty zachowuje nagłówek i nawigację Przestrzeni. Lokalny wariant
`work-reports` w `spaces.css` rozszerza istniejące panele, przyciski,
selektory, awatary i tabele. Nie wprowadza biblioteki wykresów ani nowych
tokenów kolorystycznych. Bieżące wskaźniki są oddzielone od aktywności
w wybranym okresie; opis zakresu obejmuje także podzadania.

Wykres utworzeń i ostatnich zakończeń ma legendę, odróżnione linie oraz
przełącznik równoważnej tabeli. Rozkłady statusów i priorytetów oraz
wykonawcy i sprinty pozwalają zawęzić raport, zachowując pozostałe filtry.
Zadania po terminie mają odnośniki do szczegółów. Eksport opisuje bieżący
zakres zadań. Pusty wynik i niedostępny sprint mają własne komunikaty
oraz możliwość wyczyszczenia filtrów. Na telefonie panele układają się
w jednej kolumnie, a szerokie tabele przewijają się we własnym kontenerze.

## Oś czasu Przestrzeni

`spaces/TimelineView.tsx` rozszerza istniejący ekran o tabelę i wspólną siatkę
kalendarza. Kontrolki, ikony, awatary i kolory statusów pochodzą ze wspólnych
komponentów; lokalne reguły `work-timeline-*` są w `spaces.css`. Nagłówek
kalendarza pozostaje widoczny przy przewijaniu pionowym, a kolumna zadań
przy poziomym. Lista zadań tworzy jeden pływający panel z obrysem,
cieniem `--shadow-md` i narożnikami `--radius` (8px) na początku i końcu.
Od siatki oddziela ją 5px odstępu (na telefonie 4px). Sprinty są częścią
tej samej powierzchni. Tła podświetlenia i separatory mieszczą się w panelu;
wysokość wierszy i wyrównanie z paskami kalendarza pozostają bez zmian.
Jeden ciągły pasek dat obejmuje całą szerokość tabeli,
również nad przypiętymi zadaniami. Zachowuje poziomy miesiąca/roku i dni/okresów;
nie ma wydzielonego pola zakresu, napisu „Praca” ani licznika. Wcześniejsze
daty wypełniają część nad zadaniami, a daty nad kalendarzem pozostają wyrównane
z paskami. Nagłówek przewija się poziomo razem z kalendarzem; etykieta
miesiąca/roku utrzymuje się przy lewej krawędzi w granicach swojego okresu.
Wspólna komórka ma nazwę „Zadania i kalendarz” dla czytników ekranu;
statyczny pierwszy render Django ma osobne kolumny i ukrytą nazwę „Zadania”.
Kompaktowy `TimelineItemRow` z `spaces/Item.tsx` współdzieli
z Listą zadań priorytet, klucz, wskaźnik statusu, tytuł i awatar wykonawcy.
Obok awatara pokazuje imię i nazwisko z `assignee.label` (lub e-mail, gdy
profil nie ma nazwy); brak przypisania opisuje „Nie przypisano”. Wariant
`work-backlog-assignee--named` zachowuje wspólny awatar, skraca długi tekst
wielokropkiem i udostępnia całą nazwę w podpowiedzi.
Nie renderuje zaznaczenia, typu, estymacji, liczników tagów/załączników,
ikony terminu ani menu działań. Nie ma osobnej kolumny Wykonawca ani Status.
Kategorie nadal określają kolory pasków; kliknięcie tytułu otwiera szczegóły
zadania. Wiersze zachowują uprawnienia i bieżące sortowanie osi.
Tygodnie pokazują dni i przygaszone weekendy;
miesiące i kwartały rzeczywiste granice okresów. Linia i znacznik bieżącego
dnia używają akcentu Refract. Pasy sprintów mają obrys, a paski zadań
wypełnienie `--tasks-status-background`, takie jak nagłówki grup Listy zadań,
z delikatnym obrysem kategorii; pojedyncza data ma przerywany obrys.
Wiersze mają 40px wysokości. Najechanie, fokus i wybrany wiersz korzystają
z tego samego 8% tła akcentu i znacznika 3px przy lewej krawędzi co Lista zadań.
Siatka kalendarza jest lżejsza od poziomych separatorów. Znacznik dzisiaj
oraz dymek przeciągania ustawiają `--app-text-color`, zachowując biały tekst
również przy globalnych regułach typografii. Kontrolki mają widoczny fokus klawiatury.

Wyszukiwanie działa po zatwierdzeniu Enterem lub przyciskiem i obejmuje cały
przefiltrowany zbiór. Zachowano menu Sortowanie/Filtrowanie. Oś wczytuje początkowo
20 zadań. Pod wierszami jest wspólny pasek `work-list-more` z „Pokaż więcej”
i licznikiem wczytanych oraz wszystkich dostępnych wyników po filtrach.
Każde kliknięcie doładowuje kolejne 20; końcowa partia pokazuje „Wszystkie zadania”.
Małe i puste wyniki nie potrzebują paska. Wariant `work-timeline-results`
stosuje ten sam wygląd co Lista zadań, również w pierwszym renderze Django.
Pasek pozostaje w widocznej szerokości podczas poziomego przewijania kalendarza.
Doładowanie zachowuje skalę i przewinięcie; błąd pozostawia zadania i umożliwia
ponowienie. Odczyt i zapis dat wzajemnie blokują swoje kontrolki. Wyszukiwanie,
filtry i sortowanie resetują zakres do 20 pozycji. Nie ma
dolnego paska paginacji, legendy „Dzisiaj” ani widocznej podpowiedzi przeciągania.
Linia bieżącego dnia i pomoc dla czytników ekranu pozostają w kalendarzu.
„Dzisiaj” i trzy przełączniki skali tworzą jeden `tasks-segments` w wariancie
`work-timeline-scales`: jedna wspólna zaokrąglona ramka, bez odstępów między
segmentami, z pojedynczymi pionowymi separatorami i szarym tłem aktywnej skali
oraz najechania. Tylko zewnętrzne narożniki są zaokrąglone. Całość zachowuje
wysokość `--app-toolbar-control-height`, a fokus każdego przycisku pozostaje
widoczny. Reguły wariantu są w `components/app-toolbar.css`.
Cała grupa należy do prawego obszaru
działań paska (`ItemToolbar.actions`); filtry, sortowanie i wyszukiwarka
pozostają po lewej. Przy braku miejsca grupa przechodzi razem do kolejnego
wiersza, zachowując wyrównanie do prawej. Grupa ma nazwę „Nawigacja osi czasu”; tylko skale
używają `aria-pressed`. Przycisk „Dzisiaj” przewija kalendarz do bieżącego dnia, zachowując
wybraną skalę. Działa także po ręcznym przewinięciu osi i jest wyłączony podczas zapisu.
Nie ma licznika „Zaplanowane”,
przycisku „Dopasuj”, strzałek okresu ani osobnej nazwy miesiąca. Zakres można
przewijać poziomo, a daty odczytać z nagłówków kalendarza.
Niezaplanowany wiersz ma „Zaplanuj zadanie”; data poza oknem przycisk powrotu
do jej okresu. Kliknięcie paska otwiera wspólny kompaktowy
`Modal` z polami dat i godzin rozpoczęcia oraz zakończenia, zakresem dni
na osi, usunięciem dat i ochroną szkicu. Oba pola używają `datetime-local`
i tej samej strefy czasu co szczegóły zadania. Walidacja uwzględnia godziny,
również gdy początek i koniec wypadają tego samego dnia. Przesuwanie oraz
rozciąganie paska zachowuje zapisane godziny obu końców.
Przeciąganie oraz skróty klawiatury mają alternatywę w formularzu.
Błąd nie zmienia zapisanych dat; formularz zachowuje wpisane wartości.

Kolumna zadań ma 560px, w tym 160px na wykonawcę; do 1000px zwęża się do
430px z 130px na wykonawcę, a do 650px do 190px. Na telefonie klucz i tytuł
zajmują pierwszy wiersz, a awatar 16px i nazwa wykonawcy drugi. Priorytet
i status obejmują oba wiersze; wysokość całego wiersza tabeli pozostaje 40px.
Wiersze pozostają przypięte, a daty przewijają się wewnątrz tabeli. Wspólny pasek
„Dzisiaj” i skali mieści się w obrębie telefonu. Pełne właściwości zadania pozostają dostępne
po otwarciu jego szczegółów. Pusty wynik korzysta ze wspólnego `EmptyState`.
Pierwszy render Django w `spaces/timeline.html` ma statyczną tabelę dat,
wykonawców z linkiem edycji; interaktywny kalendarz wymaga Reacta.

## Wspólny wzorzec pustej strony

Ilustrowane puste widoki używają układu pustych Dokumentów. Wspólny wariant
`tasks-empty-state--illustrated` w `components/tasks.css` określa ilustrację
w polu 440×330px, odstęp 20px przed tekstem, nagłówek 28px/700 (24px do 767px),
opis 16px z interlinią 1.6 oraz odstępy 16px w bloku tekstu o maksymalnej
szerokości 640px. Całość jest wyśrodkowana w dostępnej treści, z paddingiem
24px; obraz maleje do szerokości kontenera, a niskie widoki pozwalają przewijać
cały komunikat. Na stronie z jednym pustym wynikiem blok wypełnia miejsce
pod nagłówkiem i paskiem narzędzi. Gdy strona zawiera kilka sekcji, każda
ilustracja jest wyśrodkowana w swojej sekcji.

`frontend/app/src/shared/EmptyState.tsx` wymaga dużego nagłówka i mniejszego opisu,
z dekoracyjnym obrazem `src` lub istniejącą ilustracją wskazaną wariantem
CSS (`spaces`, `tasks`, `people`, `work`, `drives`, `comments`). Ilustracje w stylu Material
Design 3 łączą zaokrąglone bryły w kilku odcieniach błękitu z motywem danego
ekranu. Mają przezroczyste tło, są pomijane przez czytnik ekranu i zachowują
kontener z `role="status"`. [Pliki i prompty](../static/img/empty-states/README.md).
Adresy grafik w CSS pozostają względne wobec arkusza zasobów statycznych.
Szablony Django zachowują ten sam kontrakt klas i grafik.

Podzadania, dziennik pracy i czat w szczegółach zadania korzystają z tych samych
wymiarów i typografii. Pusty czat wyświetla się pod formularzem komentarza
i przewija razem z zakładką. Te same grafiki i komunikaty pojawiają się w React
oraz w szablonie Django `tasks/includes/detail_empty_state.html`.

Katalogi Przestrzeni, Pulpitów i Filtrów przekazują do `EmptyState` własną
ilustrację oraz tekst odpowiedni do aktywnej zakładki i filtrów. Wzorzec obejmuje
także zarządzanie katalogami, pusty pulpit, Tagi przestrzeni, listy
i wyszukiwanie zadań, oś czasu,
Dysk (dyski, foldery, kosz, ulubione), Dokumenty (także szablony),
katalog Workspace i pustą tabelę członków. Puste rekomendowane
przestrzenie oraz główny pusty wynik zakładki „Dla ciebie” korzystają z niego
z własną ilustracją. Puste stany nie zawierają
przycisków ani linków akcji, również w rekomendowanych przestrzeniach,
kolumnach gadżetów i pustym katalogu gadżetów. Tworzenie, przeglądanie
i filtrowanie pozostają dostępne w nagłówkach, nawigacji i toolbarach;
przyciski ponowienia po błędzie zachowują swoje działanie. Małe sekcje
podsumowań, kolumny tablic, listy powiadomień i pickerów oraz stany wczytywania
zachowują kompaktowy układ. Pusty stan Dokumentów przewija się w obszarze
wyników, a skróty tworzenia mają osobny obszar przewijania w prawym panelu.

## Filtry zadań

Szablony dashboard/filters rozszerzają spaces/base i core/base.
Katalog pokazuje jedną listę ze wspólnym nagłówkiem strony, paskiem wyszukiwania
i tabelą tasks-directory-sheet. Wariant
task-filter-directory określa kolumny katalogu; ich szerokości mają
osobny klucz ustawień w tasks.js. Wyniki w „Wszystkie zadania” i zapisanych
filtrach korzystają z spaces/item_list.html i spaces/row.html: kolorowych
grup statusów, zwijania oraz wierszy z checkboxem, priorytetem, kluczem,
statusem, tytułem, typem, licznikami tagów/załączników i oznaczeniem terminu.
Grupy obejmują wczytane okno wyników, a sortowanie zachowuje kolejność
zadań wewnątrz grup. Wyniki nie używają tabeli z nagłówkami kolumn.

Stare zwykłe i scoped adresy `filters/manage/` prowadzą do katalogu z `?tab=mine`.
Zachowują prawidłowy parametr `tab`, wyszukiwanie i numer strony. Katalog ma jeden wariant
`task-filter-directory` z kolumnami Filtr, Twórca, Widoczność i Opis.
Nazwa filtra otwiera wyniki. Szerokości używają klucza `task-filters-directory`.
Kategoria Filtry w centrum Ustawień używa tej samej tabeli dla filtrów
dostępnych do zarządzania i dodaje kolumnę zaznaczenia. Nazwa otwiera
ustawienia filtra. Kategoria ma wyszukiwarkę i „Pokaż więcej”. Starszy adres
tworzenia otwiera modal nad katalogiem wyników. Starsze adresy edycji kierują
do centrum Ustawień.

Pusty katalog Filtrów, również przy braku pasujących wyników,
używają wspólnego wariantu `tasks-empty-state--illustrated` z dekoracyjną
ilustracją `static/img/empty-states/filters-empty.webp` z błękitnym lejkiem
i kartami reguł. Obraz ma przezroczyste tło,
pole 440×330px i skaluje się do szerokości kontenera. Cały pusty stan jest
wyśrodkowany w dostępnej treści. React otrzymuje adres przez Django `static`,
a szablon zgodności korzysta z tej samej ilustracji. Tekst zależy od zakresu
wyników i kryteriów wyszukiwania. Akcje są poza pustym stanem.

Pola filtrowania korzystają z AncoreCustomSelect, tekstowego wyszukiwania
i istniejących przycisków. Nagłówek niezapisanego wyszukiwania udostępnia
„Utwórz filtr”. Akcja „Edytuj filtr” jest w menu „⋯” po prawej stronie
nagłówka zapisanego filtra, dostępnym dla osób z prawem do edycji.
„Zapisz” dla zmienionych warunków pozostaje osobnym przyciskiem nagłówka.
Bezpośrednio pod nagłówkiem wspólny `work-content--items` wyrównuje pasek
narzędzi i listę. Pasek (`filters/SearchToolbar.tsx`) używa istniejącego wzorca
`tasks-project-query-*`. W zapisanym filtrze licznik i widoczność są po lewej,
przed „Sortuj” i „Szukaj zadań”. „Wszystkie zadania” udostępniają też „Filtruj”.
Menu „Filtruj” zawiera przewijane pola wielokrotnego wyboru i przycisk
„Szukaj” w stopce. Licznik przy menu pokazuje aktywne pola. Sortowanie
zachowuje kryteria, a „Wyczyść” prowadzi do pustego wyszukiwania.
Pierwszy render Django stosuje ten sam formularz GET z menu `details`.
W niezapisanym wyszukiwaniu wyniki zapytania wykraczającego poza możliwości
menu „Filtruj” mają licznik i „Wyczyść filtry”. Tworzenie filtra używa dużego
`app-modal-panel`. Zapisany filtr otwiera własny ekran w centrum Ustawień,
w układzie `space-settings-page`. Lewe menu zawiera „Wróć”, „Ustawienia”
i „Udostępnienia”. „Wróć” prowadzi do kategorii Filtry.
„Zapisz” i „Anuluj” są po prawej stronie paska pod nagłówkiem. Nazwa
i widoczność są w jednym wierszu na szerokim ekranie, a opis i warunki
zajmują pełną szerokość poniżej.
Formularz umieszcza `RuleBuilder` w kolumnie kontrolek `app-form-field`,
wyrównanej do „Opisu”, także po otwarciu przez „+” nad innym ekranem.
Wiersze używają wspólnych kontrolek modalu na tle formularza. Przy wąskiej
kolumnie pole, operator i wartość układają się pionowo. „Dodaj warunek”
używa pomocniczego przycisku aplikacji, a „Wyczyść” płaskiego przycisku obok.
„Zapisz” składa i zapisuje warunki, a „Wyczyść” zeruje ich szkic.
Jeżeli odwzorowanie warunków w edytorze wierszy jest niemożliwe, formularz
pokazuje informację i przekazuje dotychczasową definicję w ukrytym polu.
Stronę renderuje `filters/SettingsPage.tsx`. Wspólny formularz tworzenia i edycji
używa `EmbeddedForm`, który zachowuje szkic nazwy, opisu, warunków i widoczności
podczas przełączania sekcji. Na wąskim ekranie każda para etykieta/kontrolka
zajmuje osobny wiersz.

Udostępnienia używają tych samych `shared/Members`, `shared/SharingDialog`
i stylów `workplace-team.css` co Przestrzenie. Właściciel jest chroniony;
pozostałe wiersze mają awatar, e-mail, rolę i datę. Menu zmiany roli
i odebrania dostępu jest usunięte bez zastępczego wejścia. Istniejący przycisk
udostępnienia otwiera picker aktywnych osób Workspace i kompaktowy dialog
nadania roli. Zapis działa od razu, z obsługą błędu i ponowienia, zachowując
szkic ustawień i kontrolę rewizji. Backend zachowuje kontrolę pozostałych operacji.
Przy widoczności Workspace tabela pokazuje dziedziczenie bez przycisku
udostępnienia. Utworzenie filtra zamyka formularz i przechodzi pod adres
z odpowiedzi zapisu. Zapis ustawień pozostawia użytkownika na stronie.
Opuszczenie strony z niezapisanymi zmianami prosi o potwierdzenie.
Okna tworzenia i udostępniania korzystają z AncoreTaskModals do obsługi fokusu,
Escape, potwierdzenia odrzucenia zmian i błędów w dialogu. Częściowa nawigacja aktualizuje gwiazdki
i ulubione w menu. Na telefonie pola zawijają się, a listy przewijają się
we własnym kontenerze. [Zakres funkcji](FILTERS.md).

Przestrzenie, Pulpity i Filtry współdzielą wariant sidebar-nav-group--collection:
ta sama wysokość nagłówka, fokus, plus, trzy kropki i strzałka zastępująca
ikonę przy hover/fokusie. Wiersze Filtrów korzystają z sidebar-space-row,
sidebar-subnav-link i istniejących menu akcji. Ulubione/ostatnie mają
ten sam styl i wspólny limit sześciu skrótów. Panel „Więcej filtrów”
używa core/includes/sidebar_picker.html i space-picker.js; działa także
w zwiniętym pasku i na telefonie. filter-navigation.js obsługuje gwiazdki
z dowolnego ekranu, zachowując aktualny URL oraz przywracając fokus.

W przeniesionych ekranach powyższy układ i klasy renderują komponenty
`frontend/app/src/filters`. `task-filters.js` pomija korzeń Reacta;
stan formularza, walidację i modal obsługuje React z `AncoreTaskModals`.
Przycisk „+” Filtrów oraz „Utwórz filtr” w zwiniętym menu otwierają formularz
przez wspólny `openForm`. Adres `create_url` prowadzi do `new/`, a osobny
`task_search_url` jest adresem skrótu „Wszystkie zadania”; `search_url` pozostaje
adresem wyszukiwania definicji w pickerze.
Pola wyszukiwania korzystają z wariantu `FieldControl` bez stylu właściwości
szczegółów zadania, zachowując dotychczasowe obramowania i ikony wyboru.
Menu boczne, gwiazdki i pickery renderuje teraz `src/shell`; dawny
`filter-navigation.js` pozostaje wyłącznie dla zgodności.

Stary moduł Tablice Kanban jest wycofany. Pozostałe opisy jego modeli,
szablonów i wspólnych komponentów są referencją historyczną; nie oznaczają
aktywnych ekranów ani endpointów. Obecne tablice Przestrzeni używają `spaces.SpaceTask`.
[Szczegóły wycofania](MODULES.md#4-wycofany-moduł-tablice-kanban).

## Przestrzenie

Typy zgłoszeń w tabeli ustawień i wybrana wartość w formularzu zadania
używają tej samej zaokrąglonej etykiety `tasks-issue-type` co lista zadań.
Na liście „Stany”, w wybranej wartości pola etapu i w szczegółach zadania
`tasks-status-badge` ma ten sam kształt i wysokość co etykieta typu.
Etykiety zawierają skonfigurowaną ikonę i nazwę na tle o 16% udziału koloru.
Długie nazwy skraca wielokropek. Nazwy na mapie procesu korzystają z
`tasks-project-value-badge--tag-visual` z ikoną 16×16px.
`work-configuration-badge-label` i ograniczenie szerokości w `spaces.css`
chronią układ tabeli. Pole „Kolor nazwy” wykorzystuje `documents-color-control`
i `documents-color-input`, kod HEX, przycisk „Domyślny” oraz podgląd.
Minimalny wariant `work-configuration-color` ogranicza szerokość pola HEX;
kontrolki zawijają się na wąskim ekranie. Domyślne barwy pochodzą z istniejącej
palety ikon typów i stanów; własny kolor jest niezależny od wybranej ikony.
Kolor etapu w ustawieniach jest źródłem wyglądu w całej Przestrzeni.
`shared/status-color.ts` oraz filtr Django `status_style` przekazują wspólne
zmienne `--tasks-status-color`, `--tasks-status-background` (16% koloru)
i `--tasks-status-border` (30% koloru). Lista i tablica mają takie samo tło
nagłówka jak etykieta ustawień. Wskaźniki stanu w wierszach używają pełnego koloru.
Oś czasu i wykresy korzystają z tych samych zmiennych, zachowując swoje
istniejące proporcje mieszania. Nagłówki sprintów nadal określają stan sprintu.


Proces pracy ma podzakładki „Stany” i „Mapa” w drugim wierszu wspólnego
nagłówka Przestrzeni, przed paskiem działań. Korzystają z `notifications-tabs work-tabs work-tabs--views`,
jak widoki Przestrzeni: ikony `list-checks` i `workflow`, tekst 13,5px,
błękitne podkreślenie aktywnej pozycji i przewijanie poziome na telefonie.
W React przyciski mają role `tablist`/`tab`/`tabpanel`, `aria-selected`
oraz obsługę strzałek, Home i End; pierwszy render Django używa linków
z `aria-current="page"`. Domyślnie wybrane są „Stany”.

„Stany” pokazują istniejącą `ConfigurationTable` z zaznaczeniami i paskiem
„Edytuj”, „Usuń”, „Dodaj stan” po prawej. Lista nie pokazuje dodatkowej pary
„Zapisz” / „Anuluj”; zapis i odrzucenie całego procesu są dostępne na „Mapie”.
Przy niezapisanych zmianach lista wskazuje tę zakładkę w komunikacie.
Nazwa otwiera wspólny formularz etapu. Lista i mapa współdzielą szkic oraz
historię; przełączanie nie zapisuje ani nie odrzuca zmian. Wybór podzakładki
pozostaje po zapisie i przejściu do innej sekcji ustawień, bez zmiany adresu Reacta.
Natywny widok przekazuje wybór przez `workflow_view=states|map`.

Dodawanie i edycja etapu używają wariantu `work-type-form`, tak jak okno
„Dodaj typ zgłoszenia”: podgląd ikony 100px z „Zmień” po lewej, pełna szerokość
nazwy i opisu zasad po prawej, a poniżej klucz i WIP w dwóch kolumnach.
Na telefonie pola przechodzą pod ikonę. Menu etapu w `ConfigurationIcon`
zawiera wyszukiwarkę i przewijaną siatkę 50 ikon statusów (m.in. kolejka,
oczekiwanie, blokada i zakończenie). Wspólny komponent obsługuje pusty wynik,
klawiaturę i powrót fokusu. Typy zgłoszeń korzystają ze swojego zestawu 50 ikon.
Zapisana wcześniej ikona typu jest widoczna w podglądzie etapu do chwili
wybrania innej ikony.
Pole klucza jest zawsze widoczne; ręczne wpisanie blokuje dalsze generowanie
z nazwy. „Stan zadania” i „Etap przepływu” są ukryte z zachowaniem danych.
WIP poza pracą w toku pozostaje tylko do odczytu, z wyjaśnieniem pod „!”.
Ikona jest widoczna przed nazwą w tabeli i na mapie. Pierwszy render Django
zachowuje ten sam układ i natywny wybór ikony rozwijany przez „Zmień”.

„Mapa” pokazuje swobodny układ węzłów i kierunkowych połączeń. Lokalny wariant
`work-flow-*` w `spaces.css` zachowuje wspólny pasek ustawień, przyciski,
ikony statusów i tokeny powierzchni. Wybrany etap ma błękitny obrys oraz
wyróżnione wejścia i wyjścia; pozostałe strzałki są przygaszone. Przy karcie
jest przycisk „+” do połączenia. Mapa zajmuje całą szerokość edytora.
Mapa nie ma panelu bocznego listy ani szczegółów, liczników, przycisku „Etapy”,
starego paska sterowania mapą ani górnego i dolnego paska wskazówek.
Sama mapa pozostaje obszarem przeciągania i skalowania.

Podwójne kliknięcie lub Enter na karcie otwiera wspólny modal edycji, z nazwą na początku.
Formularz zachowuje połączenia w ukrytych polach. Przycisk dodania pierwszego
etapu pozostaje w stanie pustym; główny przycisk „Dodaj etap” jest usunięty.
Nowa karta otrzymuje automatyczny klucz i pojawia się w środku bieżącego
widoku. Alt + strzałki przesuwają etap o 10 jednostek mapy, z Shift o 40;
układ dopuszcza współrzędne ujemne.
Łączenie rozpoczyna „+” przy źródle, a kończy kliknięcie karty celu;
Escape lub ponowne kliknięcie aktywnego „+” je anuluje. Przejścia są kierunkowe, więc powrót dodaje się osobno.
Tab odsłania etap poza kadrem; przesuwanie klawiaturą utrzymuje kartę w widoku.

Przeciąganie tła przesuwa mapę w dowolnym kierunku; nad kartami tę samą
akcję wykonuje Spacja z przeciągnięciem lub środkowy przycisk myszy.
Kółko skaluje mapę wokół kursora, Shift z kółkiem przesuwa ją poziomo.
Dotyk obsługuje przesuwanie tła jednym palcem oraz przesuwanie i skalowanie
dwoma. Przy fokusie na obszarze mapy strzałki przesuwają widok,
`+`/`−` zmieniają skalę, `0` przywraca 100%, a Home dopasowuje całość.
Escape anuluje gest. Przesunięcie i skala widoku nie zmieniają szkicu
ani historii cofania.

Minimapa w prawym dolnym rogu jest lokalną nakładką na niepustej mapie.
Pokazuje uproszczone karty i połączenia oraz ramkę widocznego obszaru.
Używa istniejących tokenów powierzchni, obramowania i akcentu Refract;
na telefonie ma kompaktowy rozmiar. Kliknięcie lub przeciągnięcie przesuwa
kamerę, a Escape, anulowanie wskaźnika i utrata fokusu okna cofają gest.
Przy fokusie na podglądzie strzałki przesuwają widok, a Enter, Spacja i Home
dopasowują całość. Pod podglądem są „−”, suwak skali i „+”. Suwak obejmuje
1–200%, rozszerzając dolną granicę dla dopasowania poniżej 1%.
Kontrolki minimapy zachowują fokus klawiatury i nie zmieniają danych procesu.

Pasek pokazuje stan szkicu, cofanie i ponawianie oraz „Zapisz” i „Anuluj”.
Początkowa skala ma minimum 65% dla czytelności; Home dopasowuje wszystkie
karty, również na rozległej mapie. Akcje usuwania etapów i przejść, zmiany
kolejności, automatycznego układu i „Połącz kolejno” nie mają kontrolek
na mapie; usuwanie stanów jest dostępne na liście „Stany”. Kontrolki zapisu
zawijają się na telefonie.
Ikony ostrzeżeń przy etapach nadal sygnalizują problemy grafu; nie blokują edycji.

W szczegółach zadania `TaskWorkflowStatus` pokazuje etykietę bieżącego etapu,
a `TaskWorkflowActions` udostępnia dozwolone przejścia. `TaskStatusSelect`
w formularzach z polem etapu buduje taką samą etykietę z wybranej opcji.
Przejścia zajmują osobną sekcję na górze prawego panelu, przed widocznością.
Przyciski są ułożone pionowo i wypełniają dostępną szerokość panelu.
Używają `tasks-status-badge` z ikoną i kolorem etapu docelowego, jak na
liście „Stany”. Długie nazwy skracają się do szerokości panelu. Etykieta
dostępności „Przejdź do…” zawiera pełną nazwę celu.
Komunikaty zapisu i błędy statusu są przy akcjach. Zapis wyłącza przyciski;
błąd nie zmienia potwierdzonego etapu. Brak przejść i odczyt obserwatora
mają osobne stany. Pierwszy render Django zachowuje przyciski, a konfiguracja
bez JavaScriptu pokazuje wybraną listę lub karty etapów i linki do standardowych formularzy.

Tablica pokazuje pod nagłówkiem aktywnej kolumny licznik widocznego WIP
oraz limit. Zasady etapu rozwijają się w natywnym `details`; pełny limit
wyłącza przyjęcie karty i tworzenie w kolumnie. `work-board-wip`,
`work-board-policy` i `is-drop-unavailable` rozszerzają istniejący układ
kolumn bez nowej palety. Licznik WIP nie zmienia się po filtrowaniu tablicy.
Karta ma opcjonalny panel `work-card-blocked` z powodem, osobą odpowiedzialną
i czasem blokady oraz `work-card-age` z czasem w etapie. Lista i oś czasu
używają małej ikony blokady przy tytule, zachowując siatkę kolumn.
„Blokada” we wspólnym filtrze pozwala wyświetlić zablokowane zadania.
Menu karty otwiera standardowe kompaktowe okno `BlockDialog`; korzysta ono
z istniejących klas pól i `Modal`, fokusu, Escape, stanu zapisu oraz błędów.
Siatka `work-block-fields` pozwala polom zwężać się do szerokości panelu,
a wspólny selektor nie dodaje zewnętrznych marginesów filtra.
Po udanym zapisie i błędzie odczytu przycisk „Odśwież widok” ponawia odczyt.
Bez JavaScriptu blokadę i jej usunięcie obsługują formularze w menu.

Ustawienia Przestrzeni używają układu `space-settings-page`. Lewe menu
ustawień wybranej przestrzeni pokazuje sekcje „Ustawienia”, „Udostępnienia”,
„Typy zgłoszeń”, „Kategorie”, „Grupy” oraz „Proces pracy”, według uprawnień. Proces pracy używa
wspólnego edytora konfiguracji; pola dodatkowe pozostają ukryte w ustawieniach.
„Wróć” prowadzi do listy przestrzeni w centrum Ustawień. Link powrotu i sekcje
korzystają z `sidebar-primary-link--standalone`, ikon i aktywnego stanu menu. Sekcja procesu
ma dodatkowy pasek „Stany”/„Mapa”; pozostałe sekcje nie powielają menu
w treści.

Główny formularz rozszerza się wraz z panelem, bez stałego limitu szerokości.
Padding poziomy wynosi `max(var(--app-modal-padding-x), 10%)`. Na szerokim
ekranie formularz ma po 24px od góry i dołu (`--app-modal-padding-y`), awatar ma 100px i odstęp 32px od
pól. Nazwa i widoczność zajmują wspólny wiersz, opis pełną szerokość poniżej,
a pozostałe pola tworzą dwie kolumny z odstępem 48px. Pionowe odstępy między
wierszami wynoszą 12px, również w układzie mobilnym. Opis ma minimum 128px
wysokości. Zapytania kontenera `space-settings` reagują na szerokość panelu,
również przy zmianie szerokości menu: do 960px padding i odstępy kolumn
maleją do 24px, do 640px pola przechodzą do jednej kolumny, a awatar nad nie.
Na desktopie wejście do ustawień rozwija menu sekcji niezależnie od zapisanej
preferencji zwykłego menu. Ręczne zwinięcie obowiązuje tylko podczas tej
wizyty; powrót przywraca preferencję Workspace. Mobilne menu zachowuje
dotychczasowy przycisk otwierania i zamykanie po wyborze sekcji.
Tabele „Udostępnienia”, „Typy zgłoszeń” i „Proces pracy → Stany” używają
`LocalDirectoryTable` z klasami arkusza Tagów (`tasks-tag-sheet`,
`tasks-spreadsheet-sheet`). Mają wiersze 35px, kolumnę zaznaczeń 40px,
te same separatory i przewijanie. „Filtruj”, „Sortuj” i wyszukiwarka są
po lewej, a grupa działań po prawej we wspólnym pasku.
Na szerokim ekranie mieszczą się w jednym wierszu; przy braku miejsca zawijają
się według wspólnego wzorca `ViewToolbar`. Kontener działań wewnątrz
`settings-directory-toolbar` jest przezroczysty dla układu (`display: contents`).
Wyszukiwanie obejmuje wartości wiersza i ignoruje polskie znaki.
Sortowanie zmienia wyłącznie widok; domyślna kolejność stanów pozostaje
kolejnością procesu. Filtry typów obejmują klucz, stanów klucz, kategorię
i etap przepływu, a osób rolę. Zmiana wyszukiwania lub filtra czyści
zaznaczenie; checkbox nagłówka i Ctrl/Cmd+A zaznaczają widoczne wyniki.
Wspólne `useTableWidths` i `Resize` zapisują lokalnie szerokości kolumn
osobno dla każdej sekcji. Długie tabele przewijają się poziomo także na telefonie,
a brak wyników używa wspólnego `EmptyState`. Pierwszy render Django ma
te same domyślne szerokości; kontrolki tabeli są dostępne po uruchomieniu Reacta.

Tabela „Udostępnienia” korzysta z tego samego `shared/AccessEditor` co Pulpity.
Wypełnia szerokość panelu. Ma pięć kolumn bez menu wiersza oraz pasek
widoczności i akcji nad tabelą. Pole widoczności znajduje się po lewej,
a „Zmień rolę”, „Odbierz dostęp” i „Udostępnij” po prawej.
Pasek nie ma „Zapisz” ani „Anuluj”.
Zmiany osób i ról zapisuje zatwierdzenie formularza; zmiana widoczności
i odebranie dostępu wymagają zatwierdzenia kompaktowego okna.
Nie ma licznika członków ani dolnej stopki. Wspólne klasy `access-editor`,
`member-access-toolbar` i `member-access-save-actions` w `workplace-team.css`
zachowują odstępy, zawijanie i wyłączone kontrolki wzorca Pulpitów.
Wariant `space-settings-table-body` oddaje tabeli pozostałą wysokość oraz
przewijanie w obu kierunkach. Pierwszy render Django zachowuje ten sam układ,
a rozwijany formularz zgodności pozwala nadal korzystać ze starszych operacji.
„Typy zgłoszeń” zachowują ten sam układ co „Udostępnienia”: wspólny pasek
działań, tabelę na pełną szerokość panelu i brak dolnej
stopki. Wariant `settings-directory-sheet` korzysta z siatki i ról
tabeli Tagów. Ma checkboxy oraz kolumny klucza,
nazwy i opisu typu zgłoszenia, bez osobnej kolumny menu wiersza.
Komórka nazwy zawiera etykietę `tasks-issue-type` z ikoną i kolorem typu.
Formularze dodawania i edycji typu mają strukturę ustawień
Przestrzeni: po lewej podgląd ikony 100px i „Zmień”, po prawej nazwa u góry,
opis na całą szerokość oraz klucz poniżej. Wariant `work-type-form` korzysta
z `app-form-avatar-layout`, `app-form-heading` i `app-form-description`;
opis ma minimum 128px, a na telefonie pola przechodzą pod ikonę.
Podglądy ikon typów i etapów mają przezroczyste tło w React i pierwszym
renderze Django; wielkość ikon oraz położenie przycisku „Zmień” są wspólne.
Podgląd i menu wyboru ikony używają tego samego ciemnego koloru tekstu
co ikony etapów. „Zmień” otwiera `Dropdown` z wyszukiwarką i przewijaną siatką
50 ikon typu w ośmiu kolumnach, jak w Etapach.
Wyszukiwanie ignoruje wielkość liter i polskie znaki. Przy braku dopasowań
pojawia się komunikat „Brak pasujących ikon.”. Wpisywanie w wyszukiwarce
nie zmienia wartości formularza.
Strzałki poruszają się po siatce, Enter wybiera, a Escape zamyka picker
i przywraca fokus przycisku „Zmień”. Szerokość 400px dopasowuje się do telefonu.
Gdy pole ikony jest puste, podgląd aktualizuje się podczas wpisywania klucza.
Własna ikona pozostaje niezależna od zmiany klucza.
Pierwszy render Django zachowuje układ; „Zmień” rozwija natywne pole ikony.
Kolumna opisu ma domyślnie 320px, a pełny tekst jest dostępny
w podpowiedzi i edycji. Brak opisu jest oznaczony „—”.
Na pasku są „Edytuj”, „Usuń” i „Dodaj typ”, z klasą `member-access-toolbar`.
Nie ma prawej pary „Zapisz” / „Anuluj”. Dodawanie i edycję zapisuje przycisk
w formularzu; zbiorcze usuwanie ma kompaktowe okno potwierdzenia.
„Edytuj” wymaga dokładnie jednego zaznaczenia; „Usuń” obejmuje wszystkie
zaznaczone pozycje. Nazwa typu również otwiera standardowy `Modal`.
Checkboxy, Ctrl/Cmd+A i Escape obsługują zaznaczenie. Opis konfiguracji
oraz licznik typów nie są wyświetlane. Pusta grupa pokazuje komunikat,
zachowując pasek działań. Tabela przewija się we własnym kontenerze, także
poziomo na małych ekranach; pasek pozostaje poza przewijaną treścią.
Pierwszy render Django ma ten sam układ. Link nazwy i „Dodaj typ” zachowują
natywne formularze, a rozwijana sekcja zgodności udostępnia usuwanie bez Reacta.
Wspólna powłoka okna zachowuje fokus, Escape, blokadę podczas zapisu
i potwierdzenie odrzucenia zmian. Wariant wysokości opisu głównych ustawień korzysta ze
wspólnego `--app-form-textarea-min-height`, ustawionego wyłącznie wewnątrz
strony ustawień przestrzeni.

Zmiany wspólnego CSS formularzy wymagają odświeżenia wersji importu
`modal-system.css` w `style.css` oraz wersji `style.css` w `core/base.html`.
Sama zmiana adresu arkusza nadrzędnego nie unieważnia cache jego importów.

Wspólny `AvatarControl` pokazuje pod awatarem przycisk „Zmień”. Wybór
ilustracji, upload i kadrowanie zachowują istniejący picker; szkic awatara
zapisuje się dopiero z całym formularzem ustawień. Nie ma osobnej sekcji
awatara. `space-settings-panel` jest elastycznym kontenerem istniejącej
treści; ukrycie głównych ustawień zachowuje ich formularz i szkic.
Główne ustawienia mają nad formularzem pasek z przyciskami po prawej:
„Zapisz” z ikoną `check`, następnie „Anuluj”, zgodnie z mapą Procesu pracy.
Pasek korzysta z `member-access-toolbar` i `member-access-save-actions`;
wariant formularza zeruje tylko jego dolny margines. Nie ma dolnej stopki.
W React zapis jest nieaktywny przed zmianą danych i podczas wysyłania;
natywny formularz Django zachowuje aktywny submit. Nagłówek i pasek pozostają
poza przewijaną treścią. „Zapisz” głównych ustawień
pozostawia stronę otwartą i aktualizuje nazwę w nagłówku i tytule dokumentu.
W sekcjach typów, kategorii i grup zatwierdzenie okna zapisuje dodanie lub
edycję, a usuwanie wymaga potwierdzenia. „Anuluj” w oknie odtwarza stan
sprzed jego otwarcia, pozostając w sekcji.
Żądanie przekazuje pełne formsety, w tym nienaruszone statusy i pola dodatkowe,
wraz ze wspólną rewizją do dotychczasowej walidacji Django. Błąd zachowuje szkic;
błędne pola otwierają edytor z fokusem, a konflikt wymaga wybrania
„Wczytaj aktualną konfigurację”. Po zapisaniu i błędzie odczytu ponowienie tylko pobiera dane.
Nawigacja i przeładowanie chronią szkic głównych ustawień i typów,
a `Modal` chroni szkic otwartego okna.
Zmiana widoczności w ustawieniach i udostępnieniach wymaga wcześniejszego
zapisania lub anulowania szkicu typów, aby zmiana uprawnień go nie usunęła.
„Anuluj” głównego formularza zachowuje kontekst powrotu
formularza, np. katalog; domyślnie, podobnie jak strzałka w nagłówku, prowadzi
do przestrzeni. Zmiana sekcji aktualizuje adres `?view=settings#<sekcja>`
(`main`, `members`, `types`, `statuses`) oraz historię Wstecz/Dalej
z zachowaniem formularza głównych ustawień. Starsze `#configuration`
i `#fields` otwierają typy zgłoszeń; `#statuses` otwiera Proces pracy.
Udostępnianie i zmiana roli otwierają
kompaktowe okno z pickerem osoby. Bezpośrednie URL ustawień i konfiguracji
renderują tę samą stronę. Pierwszy render Django również zawiera formularze
i tabelę członków; jego menu przekazuje sekcję członków przez `&section=members`
oraz wybiera typy przez `configuration/?section=types`. Bezpośrednie adresy
usuniętych sekcji również pokazują typy, bez otwierania ich edytorów.
Po błędzie zapisu konfiguracji Django zachowuje formularz z błędami w oknie;
błędy ukrytych formsetów statusów i pól są komunikatami ogólnymi.
Szczegóły:
[Strona ustawień](SPACES.md#strona-ustawień-przestrzeni).

Menu wierszy Przestrzeni w nawigacji nie zawierają „Dodaj osoby”.
Udostępnianie pozostaje w sekcji „Udostępnienia” strony ustawień przestrzeni.

Zakładka „Udostępnienia” używa `shared/MemberDirectory` z kontrolowanym zaznaczeniem
wszystkich wierszy, Ctrl/Cmd+A i Escape. Akcje obejmują tylko `can_change`,
więc właściciel i chronieni administratorzy pozostają bez edycji. Model
członkostwa Przestrzeni nie zapisuje daty dołączenia; brak daty pokazuje „—”.
`SharingDialog` obsługuje picker Workspace i zbiorczą zmianę roli.
„Udostępnij” i „Zapisz rolę” w oknie od razu zapisują operację.
Widoczność i „Odbierz dostęp” mają oddzielne potwierdzenie; „Anuluj” w oknie
odrzuca niezapisaną operację. Tabela przyjmuje dane po pomyślnym zapisie.
Błąd pozostawia okno do poprawy lub ponowienia. Po konflikcie zamknięcie
okna uruchamia wczytanie aktualnego dostępu. Nawigacja chroni niezapisane
ustawienia, a okna zachowują wspólny fokus, Escape i `inert`.
Wyszukiwanie obejmuje aktywnych członków Workspace spoza tabeli dostępu.
Publiczna Przestrzeń pokazuje „Dostęp z Workspace” i wyłącza indywidualne
akcje. Zmiana na prywatną ustawia nowego właściciela według reguł Przestrzeni.
Style tabeli i pickera pochodzą z `workplace-team.css`.

Pasek zadań Listy, Tablicy, Backlogu i Osi czasu ma dwa menu:
„Sortowanie” i „Filtrowanie”. Lista, Tablica i Backlog nie mają osobnego pola wyszukiwania zadań; Oś czasu dodaje wyszukiwanie opisane poniżej.
W otwartej Przestrzeni pasek jest pierwszą częścią obszaru zadań
`work-content--items`, a w Liście i Backlogu przewija się razem z wynikami.
Wspólny kontener wyrównuje menu i treść do tych samych marginesów strony,
z wewnętrznym odstępem 5px u góry i dołu oraz 8px między częściami.
Pionowe 5px obowiązuje również w Podsumowaniu i wynikach Filtrów korzystających
z `work-content--items`, także na telefonie. Tabele nie dodają drugiego
wewnętrznego paddingu. Pasek nie ma osobnej ramki ani separatora;
ramki przycisków i separator pod nagłówkiem Przestrzeni pozostają zachowane.
Ten sam układ obejmuje Tablicę i Oś czasu oraz pierwszy render Django.
`spaces/ItemToolbar.tsx` używa wspólnego `Dropdown` oraz klas
`tasks-project-query-*`, tak jak Dysk. Sortowanie ma wybór pola,
kierunku i powrót do domyślnej kolejności. Filtrowanie zawiera typ zgłoszenia,
wykonawcę, status, priorytet i blokadę, wyszukiwanie opcji, licznik aktywnych
warunków oraz czyszczenie. Wybór od razu odświeża wyniki, zachowuje pozostałe
warunki i usuwa numer strony. Escape zamyka panel i przywraca fokus.
Pierwszy render Django używa dwóch `details` i tych samych klas;
formularz filtrów oraz linki kolejności działają także bez JavaScriptu.

Nagłówek otwartej Przestrzeni łączy awatar, nazwę, działania i zakładki widoków
w jeden `work-space-header`, również w Tagach. React współdzieli
`src/spaces/SpaceHeader.tsx`; pierwszy render Django zachowuje tę samą powłokę
w `spaces/detail.html`. Nazwa i działania pozostają w górnym wierszu, zakładki
poniżej. Jedna dolna ramka oddziela cały nagłówek od treści; między wierszami
nie ma separatora. Podkreślenie aktywnej zakładki, polskie etykiety, wspólne
kontrolki i poziome przewijanie zakładek na telefonie pozostają zachowane.
Ustawienia korzystają z tej samej powłoki, typografii i odstępów, z tytułem
„Ustawienia przestrzeni · nazwa” i linkiem powrotu w lewym menu. Podzakładki
„Stany” i „Mapa” są częścią nagłówka, bez dodatkowej ramki między tytułem
a zakładkami. Tytuł dokumentu również określa kontekst „Ustawienia przestrzeni”.
Długie tytuły zawijają się jak w zwykłej Przestrzeni.

Szczegóły nowego zadania (`spaces/task_detail.html`) zachowują powłokę,
kontrolki i współdzielone include'y dawnego ekranu Tasks przez
`spaces/base.html` oraz `core/base.html`. Nagłówek współdzieli z Przestrzenią
`work-space-header`, `tasks-topbar--directory` i `work-tabs`: strzałka powrotu
i tytuł 17px/700 są w pierwszym wierszu, zakładki w drugim, ponad obiema
kolumnami zadania. Jedna dolna ramka oddziela
cały nagłówek od treści, bez separatora między wierszami. Długie tytuły
zawijają się; zakładki przewijają się poziomo. React i pierwszy render Django
zachowują ten sam układ. Adres i nawigacja zachowują przestrzeń, a powrót `view`
i filtry. Prawy panel pokazuje dozwolone przejścia przy prawie edycji,
a dalej osobną sekcję widoczności. Właściwości
zadania mają kolejność: status, priorytet, przypisane do, typ zgłoszenia,
kategoria zadania i tagi. Następna sekcja zawiera terminy: datę rozpoczęcia,
termin zakończenia i przypomnienie. Ostatnia sekcja informacji o zadaniu
zawiera trwały klucz z kopiowaniem, autora, datę utworzenia i datę zamknięcia.
Sekcje mają odpowiednio nazwy dostępności „Widoczność zadania”, „Właściwości
zadania”, „Terminy zadania” i „Informacje o zadaniu”.
„Data rozpoczęcia” i „Termin zakończenia” pokazują zapisane daty i godziny
albo informację o braku wartości. Panel pokazuje również bieżący etap,
widoczność, grupę i pola dodatkowe konfiguracji. Na wąskim ekranie
powłoka otwiera panel jako szufladę, a zakładki przewijają się poziomo.

Wariant panelu właściwości w `spaces.css` ogranicza kolumnę etykiet do 128px
i 36% szerokości wiersza. Sekcje mają odstęp `0.25rem` między wierszami.
Etykiety i wartości mogą się zawijać, a do 360px etykieta znajduje się nad
wartością. Pierwszy render Django używa tych samych klas co React.

„Edytuj” w nagłówku szczegółów otwiera stronę edycji z własnymi działaniami
„Zapisz” i „Anuluj”. Formularze komentarza i załącznika należą do zakładki
„Główna”. Adapter `spaces.js` inicjalizuje przesyłanie załączników także po
`ancore:content-loaded` i sprząta listenery po opuszczeniu strony.

Wszystkie pięć paneli jest renderowane razem. Wspólny `task-work-log.js`
przełącza przyciski zakładek, URL `tab`, ARIA i fokus klawiatury, zachowując
szkic tytułu, opisu i pól. W zakładce „Podzadania” wspólny `Toolbar` pokazuje
licznik, filtr statusu, sortowanie, wyszukiwarkę i „Dodaj podzadanie” dla osób z prawem
edycji. Zaznaczenie podzadań dostępnych do edycji przełącza ten sam pasek na
licznik „Zaznaczono” i przycisk „Usuń”. Przy zaznaczeniu jednego podzadania
przycisk „Edytuj” otwiera jego formularz nad listą. Odznaczenie ostatniej
pozycji przywraca widok listy z wybranym sortowaniem. Sortowanie działa
wewnątrz grup statusów i pozwala przywrócić domyślną kolejność lub uporządkować
tytuły od A do Z albo od Z do A. Podzadania nie mają osobnej pełnej strony.
Kliknięcie tytułu z prawem edycji otwiera istniejący `FormDialog` nad zakładką
rodzica. Obserwator widzi tytuł jako tekst. Tworzenie i edycja mają
dziewięć pól: Tytuł, Opis, Status, Priorytet, Wykonawca, Typ zgłoszenia,
Data rozpoczęcia, Termin zakończenia i Estymacja (punkty), również poza Scrumem.
Tytuł i opis zajmują pełne wiersze; pozostałe pola korzystają ze wspólnych
dwóch kolumn `app-form-layout`, na telefonie z jednej. Widoczność nowego
podzadania pozostaje domyślnie prywatna i nie zajmuje miejsca w formularzu.
Status i priorytet używają istniejącego `VisualSelect` oraz podglądów
`select_status.html` i `select_priority.html`, także z prefiksem `subtask-`.
Własny status ma oznaczenie swojej kategorii, a wykonawca dotychczasowy awatar.
Okno zachowuje walidację, ochronę szkicu, Escape i powrót fokusu. Zapis odświeża listę
bez opuszczania rodzica; błąd odświeżenia pozwala ponowić sam odczyt.
Pierwszy render używa tego samego linku edycji z `data-work-open`.
Wiersze podzadań mają minimalną szerokość 520px i przewijają się poziomo
wewnątrz grupy, tak jak lista zadań Przestrzeni. Tytuł zachowuje miejsce
również na telefonie; nagłówek statusu pozostaje w szerokości panelu.
Stare adresy podzadań prowadzą po kontroli dostępu do „Podzadań” zadania
głównego. Istniejące dalsze poziomy są widoczne w tej samej płaskiej liście.
Dziennik pracy korzysta
z `tasks/includes/work_log_list.html`, `work_log_modal.html` i wspólnego
`core.work_logs.TimeLogForm`. Pasek filtruje wpisy według autora, sortuje według
daty lub czasu trwania i wyszukuje według autora lub opisu przed doładowaniem.
Dodawanie i edycja otwierają formularz nad listą. Zakładka „Udostępnienia”
używa `project_members_panel.html`, wspólnej tabeli Workspace oraz modali
udostępniania i ról. Bez zaznaczenia pasek pokazuje „Członkowie (n)”, filtr roli,
sortowanie, wyszukiwarkę, a osobie
zarządzającej zadaniem prywatnym także „Udostępnij”. Zaznaczenie dozwolonych
osób przełącza pasek na „Zaznaczono (n)”, „Edytuj” i „Usuń”. „Edytuj” otwiera
formularz roli jednej osoby, a „Usuń” potwierdzenie odebrania dostępu.
Zadanie publiczne pokazuje dostęp odziedziczony.
Endpointy tabeli i pickera należą do Przestrzeni.
Historia i komentarze współdzielą `task_activity_item.html`, z awatarami,
datami, zmianami pól i kartami/miniaturami załączników.

Załączniki zadania przesyła osobny formularz. Czat używa wspólnego composera,
pickera wzmianek i własnych załączników. Pliki mają chronione adresy
Przestrzeni. Inicjalizacja działa również po `ancore:content-loaded`,
z usuwaniem poprzednich listenerów.


`spaces/base.html` rozszerza `core/base.html` i wspólny kontener katalogu.
Pierwszy render katalogu korzysta z `spaces/directory.html` i klas
`tasks-directory-sheet`, `tasks-project-sheet`
oraz `tasks-spreadsheet-sheet`. Wariant `work-space-sheet`
określa kolumny katalogu: zaznaczenie, klucz, nazwa, widoczność, rodzaj,
szablon, opis i liczba zadań. Kolumna zaznaczenia ma 40px.
Checkboxy `tasks-row-checkbox` są stale widoczne dzięki
`tasks-project-sheet--selectable`; zaznaczenie podświetla wiersz wspólnym stylem.
Checkbox może być wewnątrz komórki `data-column="select"` z rolą `cell`.
Checkbox nagłówka zaznacza wczytane wiersze i pokazuje stan częściowego wyboru.
Zaznaczenie jest lokalne, bez operacji zbiorczych. Katalog nie zawiera menu
wiersza ani jego kolumny. Nazwa nadal otwiera przestrzeń; menu boczne zachowuje
istniejące wejścia do gwiazdki i ustawień.
Wysokości wierszy, separatory, zmiana szerokości kolumn, poziome przewijanie
oraz pasek filtrów, wyszukiwania i „Pokaż więcej” pod listą pozostają wspólne.
Pusty wynik ukrywa nagłówki i pokazuje komunikat zależny od filtrów.
Pusty katalog przestrzeni używa wariantu `work-space-empty-state`
wspólnego `tasks-empty-state` z ilustracją Material Design 3
`static/img/empty-states/spaces-empty.webp`, tekstu `tasks-empty-state__copy`
bez przycisków i linków akcji w pustym stanie.
Ilustracja przedstawia błękitną planszę koordynacji i karty zadań, ma przezroczyste
tło, maksymalną szerokość 440px i skaluje się do kontenera na telefonie.
Jest dekoracyjna (`alt=""`, `draggable="false"`), a pusty stan ma `role="status"`.
Katalogi Przestrzeni, Pulpitów i Filtrów (także zarządzanie) oraz przegląd pustego pulpitu
współdzielą `tasks-empty-state--illustrated` i `tasks-empty-state__illustration`:
obraz zajmuje pole 440×330px, z proporcjami 4:3 i `object-fit: contain`.
Cały pusty stan jest wyśrodkowany poziomo i pionowo w dostępnej treści pod
nagłówkiem, zakładkami i filtrami. Na wąskim ekranie obraz proporcjonalnie
maleje, a zbyt niska treść pozostaje przewijana bez ucinania opisu i akcji.
Przyciski zachowują wspólny styl bez podkreślenia tekstu.
Przestrzeń ma kontekstowe zakładki
Podsumowanie, Backlog (Kanban/Scrum), Lista, Tablica/Aktywny sprint, Oś czasu,
Raporty, Tagi, Ustawienia. Główna nawigacja pokazuje katalog, ulubione/ostatnie
przestrzenie i Filtry z wyszukiwaniem zadań.

Wiersze Backlogu i jego sprintów nie mają przycisku menu ani dodatkowej
kolumny działań. Pozostały linki do zadania oraz przeciąganie zgodne
z prawem edycji, wybranym sortowaniem i filtrami.

Backlog, Lista zadań przestrzeni i kafelki Aktywnego sprintu współdzielą
`spaces/item_planning.html`: awatar przypisanego wykonawcy lub ikonę osoby
oraz, w Scrum, małą etykietę punktów. Zero wyświetla się jako `0`, a brak
estymacji jako `—`. Wariant `work-issue-row--planning` rezerwuje kolumny
punktów i awatara na liście/backlogu. `show_work_metadata` włącza metadane
dla listy otwartej przestrzeni;
pozostali odbiorcy `row.html` (Filtry, Dla ciebie i podzadania)
zachowują dotychczasowy wariant.
Nie ma osobnego nagłówka „Planowanie sprintów” ani stałego paska zaznaczania.
Po zaznaczeniu zadań Backlog pokazuje licznik „Zaznaczono (n)” po lewej.
Grupa `app-toolbar__selection` zawiera przyciski oraz `AncoreCustomSelect`.
Pierwszy render Django zachowuje formularz `data-backlog-bulk` jako sąsiada
formularza filtrów we wspólnej powłoce. Odznaczenie ostatniego zadania lub
„Odznacz” ukrywa grupę działań, zachowując pasek filtrów; fokus adaptera JS wraca
do checkboxu wiersza. Zadania tylko do odczytu są pomijane.
Nagłówki sprintów i Backlogu nie mają checkboxów. Zachowują kolory według stanu,
zwijanie i licznik strony, dodając `work-planning-summary` dla pełnych
agregacji po filtrach. Sekcje mają link do wspólnego modalnego tworzenia
zadania z wybranym backlogiem/sprintem. „Utwórz sprint” znajduje się po prawej
stronie nagłówka sekcji Backlog, przed licznikiem, i pozostaje
widoczne po jej zwinięciu; przycisk widzi osoba zarządzająca przestrzenią Scrum.
Akcje edycji, rozpoczęcia/zakończenia oraz tworzenia sprintu w nagłówkach
mają kompaktową wysokość 28px, jak przycisk zwijania, przezroczyste tło i ramkę.
Ikony mają 16px, a przyciski tekstowe odstęp wewnętrzny 8px po bokach.
Najechanie i fokus klawiatury dodają neutralne `--system-interaction-soft`;
niedostępna akcja ma 45% krycia i nie podświetla się. Wariant dotyczy wyłącznie
bezpośrednich przycisków nagłówków backlogu/sprintów w React i renderze Django.
Formularze sprintu używają tej samej powłoki, z opcjonalnym podsumowaniem
`work-sprint-preview` i etykietą zapisu.
Bezpośredni adres formularza pokazuje go nad pełnym backlogiem; Escape wraca
do backlogu. Nowa logika odnawia się na `ancore:content-loaded`, usuwa poprzednie
listenery przez `AbortController` i zachowuje częściową nawigację.
Na telefonie kontrolki i metadane zawijają się, a wiersze przewijają wewnątrz sekcji.

Backlog i otwarte sprinty używają `spaces/backlog.html` oraz tej samej powłoki
`tasks-table-wrap tasks-board`, sekcji `tasks-issue-group tasks-status-block`
i nagłówka `tasks/includes/issue_group_header.html` co Lista zadań.
Treść ma wariant `work-content--tasks`, bez dodatkowego paddingu paneli;
wiersze dochodzą do krawędzi sekcji. Nagłówki mają standardową wysokość 40px,
przycisk zwijania i pełny licznik nieukończonych zadań po filtrach.
Sprint planowany korzysta z koloru kategorii `new`, a aktywny z jasnego zielonego
tła (`#e8eee4`, jak w kategorii `resolved`), zachowując ikonę zegara `in_progress`.
Lokalna reguła `work-sprint` obejmuje React i pierwszy render Django; nie zmienia
kolorów statusów zadań. Backlog ma szary nagłówek grupy i ikonę warstw. Wspólny include obsługuje
opcjonalne `label_suffix` i `details_template`; sprint dodaje nimi stan, daty
i dotychczasową akcję rozpoczęcia/zakończenia. Na wąskim ekranie nagłówek
zawija metadane i przyciski, a wiersze przewijają się poziomo wewnątrz sekcji.
Cel sprintu pojawia się tylko, gdy został podany, i zwija się razem z listą.
Puste sekcje używają `tasks-empty-section` z `role="status"`; brak wyników
backlogu po filtrach ma osobny komunikat. Zwijanie aktywnych grup obsługuje
React `StatusGroup`; `tasks.js` zachowuje obsługę pierwszego renderu zgodności.
Kolejność planowania jest zachowana; hamburgerów wierszy nie ma.

W aktywnym ekranie React tablicę i backlog renderują
`spaces/DetailPage.tsx`, `spaces/Item.tsx` oraz wspólny `StatusGroup`.
Szablony `spaces/card.html` i `spaces/row.html` zachowują pierwszy render;
`spaces/sprint_card.html` jest aliasem wspólnej karty. Starsze kontrolery
`spaces.js`/`tasks.js` nie obsługują interakcji korzenia Reacta. Zwijanie grup
należy do `StatusGroup`.

Wszystkie tablice Przestrzeni używają wariantu `work-sprint-board`, wspólnego
z „Aktywnym sprintem”. Dotyczy to Kanbana, Scrum, Zarządzania zadaniami,
Marketingu, Rekrutacji i Obsługi zgłoszeń. Kolumny rozszerzają
`tasks-issue-group tasks-status-block` z Listy zadań. Mają te same kolory
kategorii, wysokość nagłówka 40px, ikony statusów, liczniki i przyciski zwijania.
Szerokość kolumny dodaje 10px do wspólnego `--tasks-kanban-column-width`:
zakres wynosi 240–310px, z dotychczasową responsywnością i przewijaniem poziomym.
Karta `tasks-issue-row work-issue-row work-sprint-card` zawiera priorytet,
klucz, status i zawijany tytuł w pierwszym wierszu oraz metadane poniżej:
typ, wykonawcę, tagi, załączniki i oznaczenie terminu. Karty nie pokazują
przycisku trzech kresek ani menu działań, również w pierwszym renderze Django.
Siatka ma cztery kolumny; klucz ma własny tor o szerokości treści, a tytuł wykorzystuje pozostałe miejsce.
Punkty są widoczne tylko w Scrum, zgodnie z formularzami planowania.
Każdy kafelek ma białą powierzchnię, pełne obramowanie
`--border-color` i zaokrąglenie nagłówka Kanbana. Odstęp kart wynosi `0.55rem`,
a odstęp nagłówka od listy `0.65rem`. Karty mają `flex: 0 0 auto`, dzięki
czemu długa lista przewija się bez ściskania metadanych. Pusty stan ma własną
ramkę, a cała wysokość kolumny przyjmuje upuszczenie. Powłoka ogranicza tablicę
do dostępnego miejsca pod paskiem sortowania/filtrowania. Widok
„Aktywny sprint” nie pokazuje dodatkowego wiersza z nazwą, datami i celem sprintu;
te informacje pozostają w Backlogu. Przy braku aktywnego sprintu nadal pokazuje
komunikat z linkiem do Backlogu. Na wąskim ekranie kolumny przewijają się poziomo.
React renderuje jeden `ItemCard` i jeden `StatusGroup` dla każdego szablonu,
bez osobnej karty i szarego nagłówka Kanbana. Pierwszy render Django używa
`spaces/card.html` oraz wspólnego `issue_group_header.html`. Historyczne nazwy
klas z prefiksem `work-sprint-` oznaczają teraz wspólny wzorzec tablic.
Przeciąganie, animacje, zwijanie i pola docelowe mają to samo zachowanie.

`spaces/useItemMotion.ts` obsługuje efekty natywnego przeciągania kart i wierszy
backlogu. Elementy mają `data-work-motion-item`, a sekcje docelowe
`data-work-drop-group`. Linki i obrazy wewnątrz nie uruchamiają osobnego drag;
kliknięcie tytułu nadal otwiera zadanie. Kontrolki i menu nie rozpoczynają gestu.
Obserwator i widok sortowany inaczej niż rosnąca kolejność ręczna nie
udostępniają przeciągania. W backlogu pierwszą kontrolką pozostaje checkbox;
nie dodano osobnego uchwytu. Menu Backlogu „Przesuń wyżej/niżej” i przeniesienia między
sprintami pozostają alternatywą klawiaturową.

Podgląd `work-board-drag-preview` jest nieinteraktywną kopią całej karty lub
wiersza, z istniejącymi cieniami, lekkim przechyleniem i powiększeniem.
Śledzi kursor z uwzględnieniem zoomu UI i pozostaje w granicach okna.
Kopia zachowuje dekoracyjne atrybuty ikon, ale nie zawiera ID ani aktywnych
hooków aplikacji; ma `inert` i `aria-hidden`. Przezroczysty obraz natywnego drag
usuwa drugi podgląd przeglądarki. Źródło zachowuje rozmiar i jest przygaszone.
Cel ma błękitny obrys i delikatne tło. `work-item-drop-slot` tworzy miejsce
w wysokości zadania; sąsiednie karty płynnie przesuwają się, gdy zmienia się
miejsce wstawienia. Pusta i zwinięta sekcja przyjmują zadanie na końcu.
Przy krawędziach gest przewija kolumnę lub backlog pionowo i tablicę poziomo.

Po upuszczeniu React od razu pokazuje nową kolejność/status i blokuje kolejną
operację na czas zapisu. Animacja FLIP (320ms) przesuwa sąsiadów; przy przenoszeniu
między sekcjami kopia ponad interfejsem dolatuje do celu (360ms), dzięki czemu
nie jest obcinana przez przewijane listy. Zmiany z menu również animują układ
po odpowiedzi serwera. Zapis nadal używa JSON API i istniejących akcji
`position`/`plan`, z pozycją źródła i sąsiadów. Po potwierdzeniu odświeża
liczniki, metadane i uprawnienia, zachowując URL i filtry. Odrzucony zapis
przywraca poprzedni układ i pokazuje błąd. Błąd samego odczytu po przyjętym
zapisie zachowuje przeniesienie i pozwala odświeżyć widok. Upuszczenie bez
zmiany pozycji nie wysyła zapisu. `aria-busy` oraz region live opisują stan.

Escape, zakończenie gestu, utrata fokusu okna i odmontowanie ekranu usuwają
podgląd, cel oraz przewijanie. Hook usuwa również listenery i animacje przy
częściowej nawigacji. `prefers-reduced-motion` wyłącza przechylenie,
powiększenie i animacje ruchu; pozostawia czytelny podgląd i obrys celu.

Zakładka „Tagi” zachowuje nagłówek i nawigację otwartej przestrzeni.
`spaces/tags.html` korzysta ze wspólnych include'ów `tag_directory`,
`tag_sort`, `tag_filters` i `tag_modal`. Katalog w `frontend/app/src/tags`
korzysta z tych samych klas CSS i wspólnej powłoki formularza. W tabeli
po polu zaznaczenia znajduje się „Nazwa tagu”. Przycisk „Dodaj tag” jest w
nagłówku, a „Edytuj” i „Usuń” pojawiają się na pasku po zaznaczeniu.
`tasks.js` zachowuje obsługę szablonów zgodności i pomija korzeń Reacta.
Inicjalizacja działa również po `ancore:content-loaded`. Obserwator ma dostęp
do odczytu tabeli.
Katalog wczytuje po 20 tagów. Pod wierszami jest wspólny pasek `work-list-more`
„Pokaż więcej (20 / 45)”, ze stanami „Wczytywanie…” i „Wszystkie tagi (45 / 45)”.
Lista mieszcząca się w pierwszych 20 wierszach nie pokazuje paska.
Przycisk pozostaje w szerokości widocznej tabeli również przy poziomym
przewijaniu na telefonie. Błąd pozwala ponowić odczyt bez utraty wierszy,
a sukces zachowuje zaznaczenia i przewinięcie. Wyszukiwanie, filtry i sortowanie
resetują zakres do 20. Toolbar nie ma strzałek stron ani wyboru „/ stronę”.
Pierwszy render Django zachowuje ten sam pasek jako zwykły link.
Kontener tabeli tagów wypełnia szerokość i pozostałą wysokość panelu
oraz obsługuje przewijanie w obu kierunkach.
Poziomy pasek jest przy dolnej krawędzi panelu także przy krótkiej liście;
nagłówek przestrzeni i pasek filtrów pozostają poza przewijaną treścią.
Reguła obejmuje React i pierwszy render Django. W formularzu zadania
przestrzeni picker „Tagi” korzysta z `AncoreCustomSelect` i lokalnego wyszukiwania.
Modal tworzenia zadania przełącza opcje tagów po wyborze przestrzeni
przez `AncoreTaskTags` w `tasks.js`, zachowując własne dropdowny. Szczegóły
zadania korzystają wyłącznie z tagów jego zapisanej przestrzeni. Dane opcji
są filtrowane przez widoczność projektów; etykiety trafiają do DOM jako tekst.

Osobny ekran „Zarządzaj przestrzeniami” jest usunięty wraz z jego menu bocznym,
wejściem w nagłówku Przestrzeni i wierszem w Ustawieniach. Stare zwykłe/scoped
`spaces/manage/` otwierają katalog „Przestrzenie”, z zachowaniem wyszukiwania,
rodzaju, parametru `tab` i numeru strony. Katalog ma jeden wariant listy.
Stary filtr sposobu zarządzania i klucz szerokości `spaces-management` są wycofane.
Nagłówek katalogu zawiera tytuł i „Utwórz przestrzeń”. Bezpośrednio pod nim
znajduje się pasek narzędzi z filtrem rodzaju i wyszukiwarką. Lista korzysta
ze wspólnej tabeli i paska „Pokaż więcej”. Menu konkretnej przestrzeni pozostaje
wyłącznie w istniejącej nawigacji bocznej.
Formularz tworzenia zachowuje powłokę modalną nad katalogiem oraz zwykłą
nawigację Workspace. Edycja, dostęp i konfiguracja zadań korzystają z osobnej
strony ustawień konkretnej przestrzeni. Uprawnienia: [SPACES.md](SPACES.md).
Katalog Workspace korzysta z menu Ustawień z aktywną kategorią „Workspace”.

Centrum „Ustawienia” (`/workplaces/<slug>/settings/`) jest osobną stroną z własnym
wariantem głównego paska bocznego (`core/includes/settings_sidebar.html`). Zastępuje
menu Workspace kategoriami Ogólne, Konto i dostęp, Workspace, Przestrzenie,
Dyski, Pulpity i Filtry.
Ustawienia konta prowadzą do profilu i wylogowania; nie zawierają
„Kont w sesji” ani „Dodaj konto”.
Kategoria Workspace otwiera bezpośrednio katalog `/workplaces/`: nagłówek
„Workspace”, „Dodaj Workspace”, wyszukiwarkę i dotychczasową tabelę.
W oknie „Nowe miejsce pracy” przycisk z ikoną iskier przy nazwie losuje
propozycję z tej samej puli co ekran „Utwórz Workspace”. Losowanie aktualizuje
edytowalną nazwę i jej licznik. Przycisk zapisu zatwierdza formularz.
W menu pozostają wszystkie kategorie z aktywną pozycją Workspace.
Widok Ogólne zachowuje skrót „Zarządzaj Workspace”, dla personelu także „Panel
administracyjny”, oraz skróty do kategorii „Przestrzenie”, „Pulpity” i „Filtry”.
Kategoria „Przestrzenie”, oznaczona ikoną warstw, otwiera
`?section=spaces` pod adresem ustawień tego Workspace. Katalog widocznych
przestrzeni używa `PageHeader`, wyszukiwarki w `DirectoryToolbar` oraz
kompaktowej tabeli `app-data-table`, tak jak katalog Workspace.
Kolumny obejmują zaznaczenie, nazwę z awatarem, klucz, opis, rodzaj, szablon
i liczbę zadań. Awatary korzystają ze wspólnego `Avatar`. Checkbox nagłówka
zaznacza wczytane wiersze; zaznaczenie nie wykonuje operacji zbiorczych.
„Utwórz przestrzeń” znajduje się w nagłówku. Po zaznaczeniu po prawej stronie
`DirectoryToolbar` pojawiają się „Edytuj” i „Usuń”. Te dwa działania
wymagają dokładnie jednej zaznaczonej przestrzeni oraz uprawnienia do
zarządzania nią. Edycja otwiera dotychczasową stronę ustawień, tworzenie
dotychczasowy kreator we wspólnym `FormDialog`, a usuwanie kompaktowe okno
z potwierdzeniem aktualnej nazwy. Okno wyjaśnia, że usunięta zostanie także
zawartość przestrzeni. Gość i wyłączony moduł nie udostępniają tych operacji.
Opcjonalne `form.confirmation_message` rozszerza wspólny formularz o widoczny
akapit nad polami, na pełną szerokość `app-form-wide`. Usuwanie Przestrzeni
pokazuje w nim nazwę oraz zakres trwałego usunięcia. React i pierwszy render
Django wyświetlają ten sam tekst bez otwierania tooltipa; pozostałe formularze
nie wymagają tego pola.
Anulowanie kreatora wraca do katalogu ustawień, a utworzenie przestrzeni
otwiera jej ustawienia. Zatwierdzone usunięcie wraca do katalogu z bieżącymi
kryteriami i czyści zaznaczenie.
Kliknięcie nazwy lub wiersza, również Enter i Spacja na wierszu, prowadzi
do istniejących ustawień wybranej przestrzeni. Checkboxy, pozostałe kontrolki
i zaznaczanie tekstu zachowują własne działanie. Wszystkie operacje są
ponownie autoryzowane przez Django.
Filtr rodzaju, sortowanie oraz wyszukiwanie po nazwie, kluczu i opisie działają
po stronie serwera przed oknem wyników. Zmiana kryteriów rozpoczyna okno od 20. Kolejne wyniki odsłania
wspólne „Pokaż więcej”, zachowując dotychczasowe wiersze i zaznaczenia.
Brak przestrzeni oraz brak dopasowań mają odrębne komunikaty.
Katalog nie jest powielany w widoku Ogólne; pozostaje tam tylko skrót.
Wyłączenie modułu Przestrzeni ukrywa tę pozycję menu i skrót w Ogólnych;
bezpośredni adres nie ujawnia wtedy katalogu.
Prawo zarządzania i konfigurowania jest sprawdzane na stronie wybranej przestrzeni.
W katalogach Dyski, Pulpity i Filtry pierwsza kolumna służy do zaznaczania
wierszy. Checkbox nagłówka obejmuje wszystkie wczytane wyniki i pokazuje
stan częściowy, gdy zaznaczono tylko część. Bez zaznaczenia pasek pokazuje
liczbę wyników, filtr widoczności, sortowanie i wyszukiwarkę. Po zaznaczeniu
pasek pokazuje „Zaznaczono (n)” po lewej i „Edytuj” oraz „Usuń” po prawej.
Wariant `app-toolbar--switch-on-selection` ukrywa kontrolki listy w stanie
zaznaczenia, zachowując ich wartości po powrocie do zwykłego stanu.
Działania są aktywne dla jednej pozycji zgodnie z jej uprawnieniami. „Edytuj” otwiera
ustawienia pozycji. „Usuń” wymaga potwierdzenia i wraca do tej samej
kategorii Ustawień z bieżącym wyszukiwaniem. Można usunąć pusty dysk,
własny pulpit inny niż domyślny albo własny filtr.
W React „Pokaż więcej” zachowuje dotychczasowe zaznaczenia,
a nowe wyszukiwanie lub ponowne wejście zaczyna od pustego zaznaczenia.
Nazwa wiersza prowadzi do ustawień wybranej pozycji.
Kategoria „Filtry” otwiera `?section=filters`. Wyłączenie modułu Filtrów
ukrywa pozycję i skrót oraz blokuje bezpośrednie wejście do kategorii.
Lewe menu centrum pokazuje „Wróć” nad kategoriami.
Treść nie ma dodatkowej wewnętrznej nawigacji;
wiersze, podsumowanie konta i kontrolki zachowują dotychczasowy wygląd.
`dashboard/SettingsPage.tsx` i `shell/Sidebar.tsx` obsługują kategorie w stałej
powłoce, aktywne pozycje, adresy
z fragmentem (`#account` i skrót `#security`) oraz kategorie katalogów,
historię Wstecz/Dalej i ponowne wejście po częściowej nawigacji. Wybór kategorii
zamyka menu na telefonie; stan zwinięcia i szerokość są wspólne z resztą aplikacji.
Wyjście ze strony usuwa jej listenery; `settings.js` zachowuje obsługę
starszego renderowania HTML. Fragment `#workspace` w adresie ustawień otwiera
katalog Workspace przez zastąpienie bieżącego wpisu historii.
Sekcja Preferencje i jej opcje są usunięte z Ustawień; zwijanie menu i panel
powiadomień pozostają dostępne przez kontrolki wspólnej powłoki aplikacji.
Profil nie odsyła już do usuniętych opcji. Dla zgodności
stare fragmenty `#preferences`, `#appearance`, `#notifications` i `#region`
otwierają widok Ogólne.

Sekcja „Starsze widoki” wraz z Projektami, Ulubionymi projektami, Grupami,
Zadaniami i Szablonami projektów jest usunięta. Menu zachowuje Przestrzenie,
Filtry i pozostałe aktywne moduły, także po częściowej nawigacji,
zwinięciu sidebaru i na telefonie.
Globalny katalog „Tagi” nie ma pozycji menu, skrótów Favorites ani modali
w katalogu Zadań; tagi są dostępne wyłącznie w zakładce przestrzeni.
Stary Kanban nie ma pozycji menu; jego dawne adresy służą wyłącznie
przekierowaniom do Przestrzeni i zaimportowanych zadań.
Katalogi Kontaktów, Firm, Użytkowników i Gości zostały wycofane także
z wyszukiwania, ulubionych i częściowej nawigacji; stare adresy zwracają 404.

Nagłówek otwartej przestrzeni pokazuje awatar i nazwę, bez strzałki powrotu
i klucza obok niej. Nazwa ma rozmiar 17px i grubość 700 (`work-space-title`).
Ten sam nagłówek obowiązuje we wszystkich jej zakładkach.
Tytuł „Przestrzenie” w katalogu również ma rozmiar 17px i grubość 700.
Nagłówek otwartej przestrzeni, pasek zakładek i treść podsumowania mają po 15px
odstępu z lewej i prawej strony, również na telefonie. Wspólna zmienna
`--work-space-inline-padding` obejmuje też nagłówek, zakładki i filtry katalogu
Przestrzeni. Tabele katalogów w `work-content--directory` sięgają krawędzi
panelu również na telefonie. Lista zadań i tablica wewnątrz przestrzeni
korzystają z pełnej szerokości.
Awatar ma 32px w nagłówku, 24px w katalogu, 20px w codziennym menu bocznym
i 21px w panelu zwiniętego paska.
Przycisk zmiany awatara (`space-avatar-trigger`) nie dodaje natywnej ramki,
tła ani paddingu: jego rozmiar odpowiada awatarowi 32×32px, tak jak dla
linku w szablonie. Fokus klawiatury używa tej samej zmiany przezroczystości
co hover, zgodnie ze wspólną zasadą bez dodatkowej ramki;
kliknięcie nadal otwiera standardowy wybór awatara.
W katalogu odstęp między awatarem a nazwą przestrzeni wynosi 8px.
Include `spaces/avatar.html` rozszerza wspólny `profile-avatar`; globalny
`space-avatars.css` zapewnia jego wygląd również poza modułem Przestrzeni.
Zapis odświeża awatar w menu przy częściowej nawigacji.
Przy każdej częściowej nawigacji `layout.js` synchronizuje całe podmenu
przestrzeni z HTML serwera: dodaje nowe pozycje, usuwa nieobecne, aktualizuje
nazwy, awatary, grupy, dozwolone akcje i kolejność. Nowo utworzona przestrzeń pojawia się od razu po
zapisie, bez ręcznego odświeżenia. Grupa, stan zwinięcia i „Więcej przestrzeni”
pozostają zachowane; nowy link także zamyka menu na telefonie po wyborze.

Osoby zarządzające przestrzenią klikają jej awatar lub „Zmień awatar”
w ustawieniach. Okno korzysta z `app-modal-panel--compact`, standardowej
stopki i `AncoreTaskModals`. Zawiera 30 kolorowych ilustracji, wybór automatyczny
oraz upload z podglądem i przeciąganiem. Natywna grupa radio zapewnia wybór
klawiaturą; zaznaczenie ma ramkę w kolorze akcentu. Na telefonie siatka dopasowuje
liczbę kolumn. Zapis, błędy, szkic, Escape i fokus obsługuje `spaces.js`.
Ilustracje mają pełnokolorowe tła i wypełnione kształty. Korzystają z dwóch
lokalnych atlasów PNG w `static/img/space-avatars/` i klas `space-avatar-art--*`.
Atlas `illustrations-extra-v1.png` dodaje aparat, słuchawki, góry, diament, kawę
i balon. Wybór automatyczny nadal korzysta z pierwotnych 24 ilustracji,
dzięki czemu rozszerzenie nie zmienia istniejących przypisań.
Zachowują stabilne identyfikatory wcześniejszych ikon. W pickerze mają 56px
(40px na telefonie); pozostałe rozmiary awatarów pozostają bez zmian.
Zestaw jest współdzielony z Workspace, a ikony kontrolek nadal używają
`AncoreIcons`. Wybór ilustracji czyści niezapisany plik, a zamknięcie zwalnia jego podgląd.
Zakładki widoków otwartej przestrzeni używają
wspólnego `work-tabs`: tekst 13,5px/400 również na telefonie, tę samą wysokość
i odstępy z `notifications-tabs`. Dekoracyjne ikony z `AncoreIcons` mają we
wspólnym pasku 18px i odstęp 8px od etykiety. Widoki przestrzeni
(`work-tabs--views`) mają własne ikony. Wszystkie paski zachowują
wspólne podkreślenie aktywnej zakładki i przewijanie poziome na wąskim ekranie.
Najechanie na nieaktywną zakładkę pokazuje szare
podkreślenie (`--system-interaction`), tak jak w katalogu Zadań; po odsunięciu
kursora podkreślenie znika. Aktywna zakładka zachowuje błękitne podkreślenie
także pod kursorem.

Nagłówek „Przestrzenie” zwija i rozwija podmenu przez wspólny
`data-sidebar-group="spaces"` w `layout.js`. Stan zapisuje istniejąca
preferencja `ancoreSidebarCollapsedGroups`; pozostaje zachowany po odświeżeniu
i częściowej nawigacji. Przycisk ma `aria-controls` i `aria-expanded`
oraz obsługuje Enter/Spację. Przed nazwą jest ikona warstw (`layers`), która
przy najechaniu lub fokusie klawiatury zmienia się w strzałkę zwijania (`chevron-down`),
obróconą w prawo dla zwiniętej sekcji. Fokus klawiatury zaznacza całą powłokę
nagłówka ramką w kolorze akcentu. W trybie zwiniętego całego paska ikona nadal otwiera
panel skrótów. Ikona warstw oznacza również Przestrzenie
w Favorites (także dla starszych zapisanych skrótów), nagłówku kolumny katalogu
oraz jego pustym stanie. Wspólny wariant `sidebar-group-header` umieszcza
obok przycisku zwijania „+” otwierający kreator i „…” z opcją „Zarządzaj
przestrzeniami” (według uprawnień). Obie ikony mają 13px w przyciskach 28px
(`--control-height` minus 4px). Nagłówek ma wspólne zaokrąglone szare tło
oraz wysokość 32px, tak jak pozostałe pozycje codziennego menu. Minimalna
wysokość jego powłoki korzysta z `--dropdown-menu-item-height`, jak sam
przycisk; nie powiększa tła do 36px z wariantu zwiniętego paska.
Szare tło pojawia się
po najechaniu, przy fokusie klawiatury lub otwartym menu. Token
`--sidebar-interaction-bg` (6% krycia `--system-interaction`) zapewnia ten sam kolor hover dla Dashboardu
i pozostałych pozycji menu; obejmuje też szare podświetlenia wierszy przestrzeni,
otwarty przycisk „Więcej przestrzeni” oraz zwinięty pasek i jego panel skrótów.
Fioletowe zaznaczenie wybranej pozycji pozostaje odrębne. Fokus pozostający
po kliknięciu myszą nie utrzymuje tła ani strzałki po odsunięciu kursora.
Plus i trzy kropki otrzymują
dodatkowe szare podświetlenie bez ramki przy najechaniu, fokusie klawiatury
lub otwarciu menu. Dodatkowa warstwa ikon używa `--system-interaction-soft`.
Menu korzysta z `row-actions.js`, natywnego popovera i stylów
menu Zadań; obsługuje klawiaturę, Escape i przywrócenie fokusu. Skrót katalogu
w Favorites zachowuje klucz `spaces`. Podmenu używa wariantu
`sidebar-subnav--spaces`: płaskie wiersze o wysokości 32px, bez
linii drzewa, z podpisami „Oznaczone gwiazdką” i „Ostatnie”. Gwiazdki są
osobiste; ostatnie przestrzenie uwzględniają kolejność odwiedzin z sesji,
z uzupełnieniem przez najnowsze. Łączny limit pozostaje równy sześć.
Puste bloki ukrywają podpisy. Podlista ma wcięcie 14px względem nagłówka;
podpisy i awatary stoją w tej samej kolumnie, 6px od jej krawędzi. Awatar ma
20px, a odstęp do nazwy wynosi 6px. Nazwy przestrzeni i pozycji codziennej
nawigacji mają wagę 600 również na wewnętrznych `span`, pomimo globalnej
reguły wagi 400. Pozycje codziennej nawigacji również mają wysokość 32px;
zwinięty pasek zachowuje dotychczasowe wymiary. Główny pasek boczny i górny
pasek korzystają z koloru `--app-shell-bg`, także w codziennym menu Workspace,
po zwinięciu i na telefonie.
Wybrana pozycja (`a.nav-link.active`) ma jasne błękitne
tło, tekst i ikonę w kolorze akcentu i krótki znacznik przy lewej krawędzi. Ta sama reguła
obejmuje Dashboard, pozostałe moduły, Favorites oraz kategorie
Ustawień i menu zarządzania. Wybrana pozycja zachowuje wyróżnienie pod
kursorem; szary hover i fokus nieaktywnej pozycji nie oznaczają wyboru.
Otwarcie menu lub rozwinięcie sekcji także nie wybiera punktu nawigacji.
Dotychczasowa klasa `active` pochodzi z serwera i jest synchronizowana przy
częściowej nawigacji; Ustawienia przełączają ją przy wyborze kategorii.
Lokalne zmienne
`--sidebar-space-selection`, `--sidebar-space-selection-bg`, `--sidebar-space-focus`
i `--sidebar-space-marker` są współdzielone przez cały główny pasek boczny
i jego panel skrótów. Kolor zaznaczenia, ramki fokusu i znacznika wynosi
`--system-accent`. Tekst i zwykłe ikony mają ciemniejszy wariant `--sidebar-space-selection-ink`,
a półprzezroczyste tło używa akcentu z kryciem 10%
(16% przy interakcji). Wariant menu korzysta ze wspólnego akcentu Refract.
Przy zwiniętym pasku nagłówek grupy z aktywnym podpunktem
także używa koloru akcentu. Długie nazwy zachowują wielokropek
oraz pełną nazwę w `title`. Pozostałe podmenu zachowują dotychczasowe drzewka.

Wariant `sidebar-space-row` dodaje „…” widoczne przy najechaniu/fokusie
i otwartym menu; na urządzeniach dotykowych i telefonie przycisk jest stały.
Szare tło wiersza pojawia się przy najechaniu, fokusie klawiatury lub otwartym
menu; sam fokus po kliknięciu myszą go nie utrzymuje. Aktywna przestrzeń
zachowuje własne błękitne zaznaczenie niezależnie od fokusu.
`sidebar-space-menu` rozszerza wspólne `tasks-section-menu` i `row-actions.js`:
osobista gwiazdka, dodawanie osób według praw zarządzania prywatną przestrzenią,
ustawienia oraz neutralna stopka z rodzajem i sposobem zarządzania.
Zachowuje Escape, strzałki, powrót fokusu i pozycjonowanie wewnątrz viewportu.
`space-navigation.js` obsługuje formularz gwiazdki także poza modułem Przestrzeni,
odświeża bieżący ekran bez zmiany adresu i przywraca fokus do menu wiersza.
Podział, wiersze i ich akcje działają także w panelu zwiniętego sidebaru;
klony otrzymują osobne identyfikatory powiązane z etykietami i popoverami.

Na końcu znajduje się przycisk „Więcej przestrzeni” z ikoną `align-left`
i strzałką w prawo. Otwiera niemodalny panel `sidebar-space-picker` obok menu,
z tytułem, zamknięciem, wyszukiwaniem i linkiem „Wyświetl wszystkie przestrzenie”.
Przycisk ma przezroczyste tło w spoczynku; podświetla się przy najechaniu,
fokusie klawiatury lub otwartym panelu.
Wariant rozszerza komponenty wyszukiwania Workspace i nagłówka panelu skrótów.
Tytuł „Przestrzenie” w tym panelu ma grubość 700.
Wiersz wyniku ma stałą kolumnę awatara 24×24px, odstęp 8px i elastyczną nazwę
z wielokropkiem. Reguły rozciągania tekstu nie obejmują awatarów.
Wyszukiwanie po nazwie lub kluczu obejmuje wszystkie dostępne przestrzenie
bieżącego Workspace, z limitem 20 wyników; link do katalogu zachowuje zapytanie.
Bez zapytania panel pokazuje samą wyszukiwarkę i link, także przy pustym Workspace.
`core/includes/sidebar_picker.html` i `space-picker.js` są wspólnym komponentem
paneli Przestrzeni i Pulpitów (`data-sidebar-picker` i `data-sidebar-picker-toggle`).
Skrypt obsługuje opóźnienie 200ms, anulowanie nieaktualnych żądań,
stan pusty/błąd, strzałki klawiatury, Enter, Escape oraz powrót fokusu.
Błąd pokazuje wyłącznie komunikat; zmiana zapytania uruchamia nowe wyszukiwanie.
Natywny popover zamyka się po kliknięciu poza panelem; wybór linku zamyka menu na
telefonie. Panel działa po częściowej nawigacji i mieści się w wąskim ekranie.
Wariant `sidebar-subnav--extended` mieści sześć przestrzeni oraz przycisk
bez przycinania wysokości. Przy zwiniętym
całym sidebarze ikona otwiera panel skrótów zawierający także tworzenie
i zarządzanie przestrzeniami (`data-sidebar-group-action`). Na telefonie
zwijanie działa wewnątrz otwartego menu, a wybór akcji nawigacyjnej je zamyka.

`spaces/form.html` korzysta z `AncoreTaskModals`, wspólnych klas formularza,
ikon i `AncoreCustomSelect`. `spaces.js` obsługuje fokus, Escape, ostrzeżenie
o szkicu, błędy zapisu, inert tła i ponowne wejście przez `ancore:content-loaded`.
Tworzenie przestrzeni ma dwa kroki we wspólnym `Modal` i `FormDialog`.
Wariant `work-space-wizard` ogranicza szerokość okna do 1080px i pokazuje
wskaźnik postępu przy nazwie kroku. React i `spaces/template_picker.html`
pokazują sześć zaokrąglonych przycisków-kafelków w stylu Material Design 3.
Grafikę wpuszczono w kartę, a strzałka przy nazwie wskazuje przejście dalej.
Każda karta zachowuje opis i lokalną ilustrację SVG z `static/img/space-templates/`.
Ilustracje mają własne kolory akcentu i dopasowane jasne tła: Kanban — niebieski, Scrum —
fioletowy, Zarządzanie zadaniami — zielony, Marketing — pomarańczowy,
Rekrutacja — różowy, Obsługa zgłoszeń — turkusowy. Ten sam plik jest używany
w podsumowaniu wyboru w drugim kroku. Kolory ilustracji są dekoracyjne;
kontrolki i zaznaczenie zachowują wspólny akcent aplikacji. Wariant
`work-template-card` rozszerza `work-space-card`; siatka ma trzy kolumny na
desktopie, dwie na tablecie i jedną na telefonie. Enter/Spacja wybierają
szablon i przenoszą fokus do nazwy. Rodzaj przestrzeni wynika z szablonu.
Pola danych pozostają ukryte i wyłączone przed wyborem; przycisk tworzenia
jest widoczny tylko w drugim kroku. Podsumowanie na błękitnej powierzchni
pokazuje ilustrację, szablon i rodzaj. „Zmień szablon” wraca do kafelków bez
kasowania danych, podświetla wybrany kafelek i przywraca mu fokus.
Pole „Klucz przestrzeni” podpowiada wartość podczas wpisywania nazwy.
Ręczny wpis pojawia się wielkimi literami i zostaje w formularzu przy zmianie
nazwy lub szablonu. Po wyczyszczeniu klucza kolejna zmiana nazwy aktualizuje podpowiedź.
Błędy zapisu zachowują drugi krok, wybór i szkic. Nieznany szablon przywraca
pierwszy krok z komunikatem błędu. Edycja istniejącej
przestrzeni oraz inne formularze nadal używają dotychczasowego układu.
Kreator przestrzeni otwierany bezpośrednio przez URL pokazuje modal nad pełnym
katalogiem (`spaces/index.html`). Po zamknięciu
`data-work-directory-url` przywraca adres katalogu bez przeładowania i bez
dodatkowego wpisu w historii. Plus w menu bocznym oraz w panelu zwiniętego
sidebaru używa `data-work-open`; na ekranach Przestrzeni działa nad
bieżącą treścią. W innych modułach otwiera kreator nad katalogiem.
Listy zadań w przestrzeni i „Wszystkie zadania” w Filtrach zachowują
wygląd Zadań: `tasks-status-block` z kolorowym nagłówkiem i zwijaniem oraz
wiersze `tasks-issue-row` z priorytetem, stanem, tagami, załącznikami i terminem.
Wspólny `work-issue-row` w `spaces.css` podświetla cały wiersz przy najechaniu
lub fokusie klawiatury wewnątrz: 8% `--system-accent` na białym tle, pasek 3px
po lewej i przejście 0,12s, tak samo jak w „Dla ciebie”. Link nazwy nie ma
podkreślenia przy najechaniu. Wzorzec obejmuje też backlog i sprinty;
zaznaczenie checkboxa utrzymuje to samo błękitne tło i pasek również po
odsunięciu kursora i utracie fokusu, tak jak zaznaczenie w katalogu Projektów.
Include `spaces/issue_type.html` i komponenty React używają `tasks-issue-type`
do wyświetlenia ikony z `AncoreIcons` i nazwy na pastelowym tle o 16% udziału
koloru z konfiguracji. Etykieta z nazwą ma wysokość, zaokrąglenie i odstępy
liczników tagów i załączników. Ikona ma neutralny kolor tekstu.
Oznaczenie jest widoczne po prawej stronie wiersza, bezpośrednio przed licznikiem
tagów, oraz w metadanych karty; długą nazwę skraca wielokropek, a pełną udostępnia
`title` i etykieta dostępności. Wspólny wiersz `work-issue-row` ma osobną kolumnę
typu również w backlogu i sprintach; „Dla ciebie” zachowuje ten układ bez checkboxa.
Kolumna klucza i tytułu może się zwężać, zachowując wielokropek i jedną linię metadanych.
`IssueTypeSelect` pokazuje wybraną wartość jako etykietę `tasks-issue-type`
w `AncoreCustomSelect` w formularzach dodawania i edycji zadania. Po wyborze
innej opcji kontrolka od razu aktualizuje nazwę, ikonę i tło etykiety.
Kolor typu jest rozwiązywany przez `configuration_name_color('types', ...)`,
nie przez symbol ikony. Domyślne Zadanie jest niebieskie, Błąd czerwony,
Historyjka zielona, a Epik fioletowy; własny kolor nadpisuje tę paletę.
Etykiety używają `issueTypeBadgeStyle` w React i filtra `type_badge_style`
w Django. Zmienna `--tasks-type-icon-color` pozwala zachować ciemną ikonę
etykiety i pełny kolor typu w opcjach formularzy oraz podsumowaniu.
Lista opcji używa ikon 16×16px z `tasks-type-option`. Natywne pole wyboru
przechowuje wartość wysyłaną z formularzem.
Picker ikon nadal pokazuje dotychczasową paletę symboli; ich wybór nie zmienia
koloru zapisanego typu. Bez metadanych koloru wspólny komponent zachowuje
wygląd domyślny. Filtr typu w Przestrzeni korzysta z jej konfiguracji.
Toolbar zawiera filtr „Typ zgłoszenia”;
szczegóły pokazują „Kategorię” i opcjonalną „Grupę”. Formularz edycji udostępnia
oba pola we wspólnych selektorach. Ich listy
w ustawieniach Przestrzeni używają tabeli i modali Typów zgłoszeń:
wyszukiwania, zaznaczeń oraz edycji nazwy, klucza i opisu. Nazwy kategorii
i grup są zwykłym tekstem, bez ikon i tła etykiety, również w selektorach
zadań. Modale nie mają kolumny podglądu ikony ani kontrolek koloru;
korzystają ze wspólnego układu formularza. Pierwszy render Django zachowuje
tę samą prezentację oraz siatkę kolumn listy co Typy zgłoszeń.
Pierwsza kolumna wiersza zawiera stale widoczny, standardowy `tasks-row-checkbox`
z etykietą zawierającą kod i tytuł zadania. Zaznaczenie myszą lub Spacją podświetla
wiersz przez wspólne style; nie zmienia statusu zadania. Wiersze list,
Backlogu i sprintów nie pokazują menu trzech pasków. W zwykłej liście
checkbox służy lokalnemu zaznaczeniu bez utrwalania wyboru po zmianie widoku;
Backlog zachowuje istniejący pasek planowania zaznaczonych zadań.
Grupowanie dotyczy dostępnej strony wyników; rozróżnia nazwy własnych statusów
nawet wtedy, gdy mają tę samą kategorię. Backlog zachowuje kolejność planowania.
Na telefonie lista zachowuje kolumny i przewija się poziomo we własnym obszarze.
Tablica używa dotychczasowych `tasks-kanban-column` i `tasks-kanban-card`,
włącznie z oznaczeniem zakończonych kart. Nie ma osobnej tabeli ani szarych
paneli zastępujących te komponenty. Filtry korzystają z paska Zadań,
a kolejne wyniki odsłania pasek „Pokaż więcej” pod listą.

Karty tablicy nie mają menu działań; tytuł otwiera zadanie.
Przeciąganie tablicy nadal obsługuje istniejący mechanizm Przestrzeni.
Elementy nie mają klasy `task-row` ani danych dawnego API Kanbana.
`tasks.js` pomija lokalne filtrowanie
grup na `data-work-page`, aby nie ukrywać wyników filtrowanych przez serwer.

`spaces.css` zawiera tylko adaptery kontekstu przestrzeni oraz style katalogów,
podsumowania, osi czasu, raportów i konfiguracji. Geometria wierszy, kolumn, kart i menu
pochodzi ze wspólnych komponentów. [Funkcje](SPACES.md).

Zakładka „Podsumowanie” używa `spaces/summary.html` i lokalnego wariantu
`work-summary` wspólnych `work-panel`. Jest osobistym, konfigurowalnym pulpitem
Przestrzeni. `SummaryDashboard.tsx` umieszcza dotychczasowe dane na siatce
12 kolumn (wiersz 48px, odstęp 12px), a `summaryLayout.ts` rozwiązuje kolizje
przez przesuwanie sąsiednich kafelków w dół. Domyślnie zachowuje
cztery liczniki u góry, przegląd statusów i ostatnia aktywność w pierwszym rzędzie,
priorytety i typy zgłoszeń w drugim, a obciążenie zespołu i opcjonalny postęp
epików poniżej. Panel statusów centruje pierścień SVG o grubości 16 jednostek
(24 dla aktywnego segmentu) w polu `viewBox="0 0 100 100"` obok
zwartej legendy z separatorami wierszy i licznikami na neutralnym tle.
Na telefonie pierścień zmniejsza się do 120px; aktywny podgląd ma liczbę 24px
i ciaśniejszy układ tekstu, by dwuwierszowa nazwa mieściła się w grubszym pierścieniu.
Nagłówek zawija odnośnik,
gdy brakuje miejsca; do 360px legenda przechodzi pod wykres. Wysokość panelu wynika z zapisanego rozmiaru kafelka.
Pierścień i legenda zachowują odcienie statusów zadań, ze wzmocnieniem
przez `color-mix(in srgb, tło 66.9%, kolor statusu 33.1%)` wyłącznie
na segmentach i kropkach. Mieszanie z mocniejszym kolorem statusu zwiększa
widoczność także szarego segmentu; nie używa filtra `saturate`, który
praktycznie nie zmienia bardzo jasnych pasteli. Tekst, tło panelu i lista
zadań zachowują swoje kolory.
Wspólny `--tasks-status-background`
w `theme/elestio.css` jest zdefiniowany raz dla kategorii `status-*`
oraz odpowiadających im nagłówków `tasks-status-block-header--*`
i `tasks-status-subgroup-header--*`. Token `--work-summary-status-color`
łączy to tło z `--tasks-status-color`, również w pierwszym renderze Django.
Własne statusy korzystają z obu wartości swojej kategorii.
„Podział priorytetów” używa szarych słupków opartych na
`--system-interaction`, wspólnych osi oraz poziomej siatki. Skala zaczyna się
od zera i ma trzy oznaczenia, dopasowane do największej liczby otwartych zadań.
Wysokości są liniowe; zero nie tworzy słupka. Kolorowe ikony priorytetów stoją
obok polskich etykiet, a na telefonie nad nimi. „Typy zgłoszeń” mają kolumny
„Typ” i „Rozkład” oraz szare, prostokątne paski o wysokości 24px.
Procenty są wewnątrz pasków; przy małym udziale stoją w jasnej części, a zero
pozostawia pusty pasek z `0%`. Liczby zadań są również obok nazw,
w etykiecie dostępności i podpowiedzi.
Na telefonie rozkład przechodzi pod nazwę typu. Panel zawiera
podkreślony odnośnik do wszystkich zadań. Pozostałe natywne
`progress` w postępie epików korzystają z akcentu Refract.
„Obciążenie zespołu” korzysta z tego samego wariantu
`work-summary-bars--distribution`: kolumny „Osoba przypisana” i „Rozkład prac”,
szare paski 24px i procenty wewnątrz. Nazwy zachowują awatary; nieprzypisane
zadania mają neutralną ikonę osoby. Liczby otwartych zadań są obok nazw,
w podpowiedzi i etykiecie dostępności. Podkreślony link „Zmień przypisanie zadań” otwiera listę;
wiersz osoby otwiera jej otwarte zadania. Dłuższe listy przewijają się w kafelku,
na telefonie paski przechodzą pod osoby, a pusty stan nie pokazuje nagłówków kolumn.
Ikony priorytetów i awatary pochodzą ze standardowych include'ów. Panele
zachowują font, ramki, tło, zaokrąglenie i odstępy Ancore. Tytuły paneli,
etykiety liczników oraz nazwy widżetów w edycji i panelu opcji mają
`font-weight: 700`; opisy i wartości zachowują dotychczasową wagę. Przy szerokości
kontenera poniżej 700px wszystkie kafelki tworzą jedną kolumnę w kolejności
położenia na pulpicie, z wysokością dopasowaną do treści. Na telefonie poziome paski
przenoszą się pod etykiety. Długie nazwy zadań, epików i wykonawców zachowują
pełny tekst w `title`; aktywność i dłuższe listy przewijają się w panelu.
Całe podsumowanie przewija się we wspólnym `work-content`.
Korzysta z tego samego wariantu `work-content--items` co lista zadań:
5px nad paskiem filtrów i na dole oraz wspólny odstęp boczny
`--work-space-inline-padding`. Pomiędzy paskiem a pierwszym rzędem gadżetów jest 8px,
tak jak pomiędzy paskiem a listą zadań.

Pasek Podsumowania zawiera to samo menu „Filtrowanie” co w zadaniach
(`ItemFiltering` w `ItemToolbar.tsx`): typ zgłoszenia, wykonawca, status,
priorytet i blokada, wyszukiwanie pól/opcji, licznik aktywnych warunków i „Wyczyść”.
Wybór aktualizuje URL i dane wszystkich gadżetów, zachowując zapisany układ.
Warunki można łączyć, a linki wykresów zachowują pozostałe filtry. Podsumowanie
nie pokazuje menu sortowania zadań. Pierwszy render Django wykorzystuje
wariant `filters_only` wspólnego formularza `spaces/item_toolbar.html`.

W trybie podglądu po lewej jest „Filtruj”, a po prawej „Edytuj pulpit”.
„Edytuj pulpit” pokazuje uchwyty i przełącza pasek. Po lewej pojawia się
„Dodaj widżet”, który otwiera katalog w istniejącym `Modal` z wyszukiwaniem
i stanem już dodanych pozycji. Po prawej są „Anuluj” i „Zapisz”. Pasek w tym
trybie ukrywa kontrolki filtrowania, a kafelki nadal pokazują przefiltrowane dane.
Kafelki przesuwa się za nagłówek i skaluje prawym dolnym uchwytem; strzałki
na uchwytach zapewniają obsługę klawiaturą. Escape anuluje bieżący gest.
Na wąskim ekranie kafelki układają się pionowo, a strzałki góra/dół na
zachowanym uchwycie zmieniają ich kolejność. Przeciąganie i uchwyt rozmiaru
są tam wyłączone. Menu kafelka, jego panel pozycji/rozmiaru i wejście
„Usuń gadżet” zostały usunięte bez zastępowania innymi kontrolkami.
„Zapisz” utrwala szkic, a „Anuluj” przywraca poprzedni układ. Obie akcje
przywracają pasek podglądu z aktywnymi filtrami. Wspólny mechanizm
chroni niezapisane zmiany podczas nawigacji. Konflikt rewizji zachowuje szkic
i udostępnia wczytanie aktualnego układu po potwierdzeniu odrzucenia zmian.
Backend nadal obsługuje zapis pustego układu.
Edycja jest osobistą preferencją dostępną
dla członka z widocznością Przestrzeni; gość zachowuje tryb tylko do odczytu.
Pierwszy render Django odtwarza zapisany układ i odnośniki. Dodane ponownie
wykresy rejestrują się w obserwatorze animacji, także po zmianie preferencji ruchu.

React `spaces/Summary.tsx` synchronizuje najechanie lub fokus legendy
z pierścieniem: wybrany fragment pogrubia się i zachowuje pełny kolor.
Skalowanie `transform` wokół środka SVG zwiększa widoczny promień z 40 do 44,
a skorygowana grubość daje po skalowaniu 24 zamiast 16 jednostek. Fragment
powiększa się na zewnątrz, zachowując miejsce na tekst w środku. Promień ścieżki
pozostaje stały. Każdy segment jest osobnym łukiem SVG, bez kreskowania zamkniętego
koła, które powodowało dodatkowe fragmenty przy animacji i skalowaniu interfejsu.
Pełne 100% tworzą dwa półokręgi, a zerowy udział nie rysuje łuku. Pierwszy render
Django i React używają tych samych ścieżek z podsumowania. SVG pozwala wyświetlić wysunięty fragment poza
polem wykresu. Zmiana skali i grubości trwa 160ms i respektuje ograniczenie ruchu,
a pozostałe segmenty oraz ich kropki w legendzie przechodzą do 30% krycia.
Środek pokazuje liczbę, nazwę i udział statusu. Nazwa w środku ma limit
dwóch wierszy i 60% szerokości pierścienia, aby nie nachodziła na pogrubiony
segment; pełna nazwa pozostaje w legendzie. Kliknięcie fragmentu otwiera
filtrowaną listę przez wspólny `navigate`; te same akcje są dostępne
klawiaturą przez linki legendy. Escape przywraca łączny wynik.
Zejście kursora, opuszczenie fokusu i Escape przywracają pełne kolory,
gdy nie ma drugiego aktywnego podglądu z myszy lub klawiatury.
Teksty legendy zachowują pełną czytelność. Przejście krycia trwa 160ms;
przy ograniczeniu ruchu zmiana jest natychmiastowa. Panel i pierścień
nie mają animacji przezroczystości podczas wejścia; wyciszenie dotyczy
wyłącznie nieaktywnych segmentów i kropek podczas podglądu statusu.
Priorytety podświetlają wybrany słupek; liczby pozostają nad słupkami,
a liczba i udział są dostępne w etykietach linków dla czytników ekranu.
Pod wykresem nie ma paska „Otwarte zadania” ani podpowiedzi wyboru priorytetu.
Przy pustym zbiorze pozostaje komunikat „Brak otwartych zadań.”.
Karty liczników mają neutralne podświetlenie
i skrót „Wyświetl zadania”. Fokus klawiatury używa wewnętrznego obrysu
przez `box-shadow`, niezależnie od globalnego wyłączenia `outline`.

`SummaryDistribution.tsx` dodaje niezależne kontrolki `%`/„Liczba”
oraz wspólny `Dropdown` sortowania: kolejność domyślna lub najwięcej zadań.
Zmiany dotyczą prezentacji danych już dostępnych użytkownikowi i nie
wykonują zapisów. Szerokości pozostają udziałem w sumie również w trybie
liczbowym; niezerowy udział zaokrąglony do zera ma etykietę `<1%`.
Animowany element wizualny paska zachowuje dokładny udział, a ukryty
natywny `progress` dostarcza wartości technologiom asystującym.
`useSummaryMotion` uruchamia krótkie wejście paneli, rozwinięcie słupków
i pierścienia raz, kiedy panel pojawi się w przewijanej treści.
Wejście paneli zmienia tylko krycie, bez przesuwania całej karty; panel
statusów nie animuje także krycia. Dzięki temu animacja nie powiększa
przewijanej wysokości kafelka i nie wywołuje chwilowych pionowych pasków.
Kafelki nadal przewijają rzeczywiście długą treść lub zawartość niemieszczącą
się w zapisanym rozmiarze.
Hook odłącza obserwator po wyjściu z ekranu. `prefers-reduced-motion` wyłącza
animacje i przesunięcia; bez obserwatora wartości są od razu widoczne.
Szablon Django zachowuje podstawowe wykresy i linki pierwszego renderu.

Liczniki i linki legendy, słupków oraz wierszy pozostają natywnymi linkami
GET obsługiwanymi przez `AncoreApp`. Lista przestrzeni oferuje
standardowe selecty statusu, priorytetu i wykonawcy, także „Nieprzypisane”.
Opcje wykonawców pochodzą wyłącznie z dostępnych zadań tej przestrzeni.
Zakres czasu lub otwartych zadań w drill-downie ma widoczną etykietę oraz
„Usuń filtr”, które zachowuje pozostałe filtry. Toolbar zawija kontrolki.
Puste podsumowanie pokazuje zera i opisy bez pustej tabeli ani paginacji.


## 1. Cel i punkt odniesienia

Nowe funkcje mają wyglądać i zachowywać się jak część obecnego Ancore.
Punktem odniesienia są istniejące ekrany i komponenty opisane poniżej.

Historyczne modale projektów oraz wspólne tabele pozostają źródłem komponentów
używanych przez bieżące moduły. Katalog i edytor Szablonów projektów są wycofane;
ich endpointy nie udostępniają formularzy. Szablony tworzenia Przestrzeni
zachowują dotychczasowy kreator. Kalendarz pokazuje terminy zadań Przestrzeni
z linkami do ich aktualnych szczegółów.
Ten dokument utrwala aktualny styl; zmiana całego stylu wymaga zadania
obejmującego redesign.

Pierwszy opis powstał z przeglądu szablonów, CSS i JS. Nie jest pomiarem
wszystkich końcowych stylów w przeglądarce. Przed zmianą wizualną obejrzyj
referencyjny ekran w tej samej szerokości i stanie co ekran zmieniany.

**Kontekst historyczny:** poniższy opis formularzy Projektów i Grup dotyczy
wycofanych ekranów. Bieżące formularze korzystają ze wspólnych komponentów,
a ich zachowanie opisują rozdziały właściwych modułów powyżej.

Formularze „Nowy projekt” i „Edytuj projekt” miały pole „Widoczność” po prawej
stronie „Nazwa projektu”, w pierwszym wspólnym wierszu `tasks-project-heading-fields`.
Na ekranach do 600px pola układają się pionowo: nazwa, następnie widoczność.
W formularzu tworzenia dalej znajdują się „Opis”, „Szablon projektu” i parametry projektu.
Kontrolka używa istniejącego `tasks-inline-select` i `AncoreCustomSelect`:
„Publiczny — cały Workspace” oraz „Prywatny — wybrane osoby”. Domyślny nowy projekt
jest prywatny, także po wyborze publicznego szablonu. Otwarcie edycji z wiersza, zaznaczenia lub menu projektu pobiera
bieżącą widoczność przez `data-project-visibility`; błędy zachowują wybór.
„Prywatny” ma ikonę `lock`, a „Publiczny” ikonę `users`, zarówno w zamkniętym
polu, jak i na liście. `ProjectVisibilitySelect` nadaje opcjom
`data-ancore-option-icon`; wspólny `AncoreCustomSelect` renderuje ten opcjonalny
atrybut przez `AncoreIcons`, zachowując tekst i wskaźnik zaznaczenia. Ikony są
dekoracyjne (`aria-hidden`), mają 16px i dziedziczą kolor kontrolki.
Wspólny select obsługuje także `data-ancore-option-preview` wskazujący ID
lokalnego `<template>`. Klonuje jego pierwszy element jako dekoracyjną
miniaturę w opcji i przy jednej wybranej wartości. Brak szablonu zachowuje
zwykłą ikonę lub tekst; ponowne odświeżenie zastępuje poprzednią miniaturę.
Pole wykonawcy w szczegółach oraz formularzach zadań i Przestrzeni używa
`accounts.widgets.UserChoiceField` i `UserSelect`: imię i nazwisko (także zapisane
drugie imię), z e-mailem lub nazwą konta jako zastępstwem przy braku danych.
W opcjach i wybranej wartości pojawia się awatar 24px ze wspólnego
`accounts/includes/user_avatar.html`: zdjęcie profilowe albo istniejący awatar konta.
Lokalne szablony podglądów są generowane tylko z użytkowników dopuszczonych
przez queryset pola; tooltip awatara udostępnia pełną nazwę i e-mail.
„Brak osoby” pozostaje opcją bez awatara. Wartością formularza nadal jest PK osoby.
Nowy projekt ma formularz główny. Po utworzeniu okno „Edytuj projekt” ma
zakładki „Główna” i „Członkowie”. `notifications-tabs` obsługuje strzałki,
Home i End. Członkowie korzystają ze wspólnego `members_table.html` Workspace:
zaznaczenie, menu, avatar i nazwa, e-mail, rola, data dołączenia. Parametr
`project_team` wybiera akcje projektu; układ sześciu kolumn i przewijanie są wspólne.

„Udostępnij” otwiera kompaktowe okno z pickerem konta
(`AncoreTeamInvitationPicker` z `workplace-team.js`) oraz rolą. Wariant
`data-sharing-picker` ma komunikaty udostępniania, bez treści o zaproszeniach.
Wyszukiwanie obejmuje aktywnych członków Workspace poza obecnymi uczestnikami.
Po zapisie osoba od razu trafia do tabeli członków, a projekt jest dla niej
widoczny przy kolejnym odczycie listy. Nie ma zakładki wysłanych zaproszeń ani
okna akceptacji projektu/grupy. Workspace dodaje istniejące konta lub udostępnia
link do dołączenia, zgodnie z sekcją zarządzania Workspace.

Menu członka pozwala zmienić rolę i odebrać dostęp zgodnie z uprawnieniami.
Checkboxy zaznaczają wiersze. Publiczny projekt pokazuje zespół Workspace
oraz informację o wspólnym dostępie, bez osobnego udostępniania.
`project-team.js` pobiera tabelę i zapisuje operacje przez AJAX, zachowując
niezapisane pola głównej zakładki. Błędy pozostają w aktualnym oknie.
W zakładce zespołu stopka ma „Zamknij”; zapis pól projektu jest na „Główna”.
Widoczność prywatnego projektu zmienia wyłącznie jego właściciel.
Okna udostępnienia i roli używają `AncoreTaskModals`, `inert`, Escape i przywrócenia
fokusu. Ponowna inicjalizacja po `ancore:content-loaded` anuluje stare listenery,
pickery i żądania. Wybór innego projektu zeruje stan i ignoruje spóźnione odpowiedzi.
`project-access-data` zawiera uprawnienia do edycji i widoczności oraz URL zespołu
projektów dostępnych odbiorcy. Układ pól zachowuje `modal-system.css`.

Udostępnianie i zmiana roli oferują „Członek”, „Administrator” oraz „Obserwator”;
administrator projektu nadaje tylko role członka i obserwatora. `TeamRoleSelect`
używa ikon `user-round`, `shield-check` i `eye` przez `AncoreCustomSelect`.
Obserwator otwiera „Podgląd projektu” z ikoną `eye`, wyłączonymi polami,
listą członków i stopką „Zamknij”. Zadania używają istniejącego wariantu
`tasks-issue-form--readonly`, bez kompozytora czatu, edycji czasu i plików.
Notatki pozostają widoczne bez formularzy zapisu. Uprawnienia wierszy wyłączają
przeciąganie i operacje zbiorcze. Otwarcie edytowalnego projektu przywraca kontrolki.

Formularze grup korzystają z tego samego wiersza nazwy i widoczności co projekty.
„Nowa grupa” domyślnie wybiera „Prywatna — wybrane osoby”; „Publiczna — uczestnicy
projektu” zachowuje ograniczenia projektu nadrzędnego. Po utworzeniu „Edytuj grupę”
ma wspólne zakładki „Główna” i „Członkowie”, picker osoby, tabelę oraz modale
roli/udostępnienia. `project-team.js` inicjalizuje osobne instancje projektu, grupy i zadania,
zachowując kontrakt `data-project-*` wewnątrz formularza. Prefiksy identyfikatorów
pozwalają obu oknom współistnieć na stronie. `section-access-data` przekazuje
widoczność, uprawnienia oraz URL zespołu. Menu obserwatora udostępnia „Podgląd grupy”
z wyłączonymi polami i listą członków. Obsługa błędów, szkicu, fokusu, Escape
i ponownego wejścia po częściowej nawigacji pozostaje wspólna.

W szczegółach zadania „Widoczność” znajduje się przed sekcją właściwości.
Zakładka „Udostępnienia” korzysta z istniejącego systemu zakładek `task-work-log.js`
i wspólnej tabeli zespołu. `project-team.js` używa hosta modali
`data-project-team-modal-host="task"` i adresu zespołu ze szczegółów zadania.
Modale zachowują błędy, fokus, Escape i inicjalizację po `ancore:content-loaded`.
Bieżący formularz podzadania używa pełnego wiersza tytułu i ukrytej
widoczności, domyślnie prywatnej, zgodnie z opisem Przestrzeni powyżej.
Historyczny wzorzec tworzenia zadania używa wiersza tytułu z widocznością,
domyślnie „Prywatne — wybrane osoby”. Publiczne zadanie pokazuje dostęp
odziedziczony. „Udostępnienia” → „Udostępnij” przyznaje dostęp do prywatnego
zadania od razu po wyborze osoby i zapisaniu formularza.

## 2. Powłoka aplikacji

Domyślny odstęp poziomy treści stron wynosi **15px z obu stron**. Wspólny
token `--app-page-padding-x` w `base/variables.css` określa padding nagłówków,
pasków narzędzi oraz treści Przestrzeni, Filtrów,
Pulpitów, Dla ciebie, Ustawień i siatek Dysku/Dokumentów. Zmienne modułów
`--work-space-inline-padding`, `--dashboard-inline-padding` i
`--documents-index-padding-x` odwołują się do tego tokenu. Reguła obowiązuje
także na telefonie; nagłówki rezerwują dodatkowe miejsce na przycisk menu.
Tabele danych sięgają krawędzi swoich paneli.
Tablice oraz wewnętrzne odstępy kart, modali i szczegółów zadania zachowują
własną geometrię.

„Dla ciebie” jest osobną pozycją nad Dashboardem, z ikoną `user-round-check`
i obsługą ulubionych menu. Widok rozszerza `core/base.html` i komponenty
Dashboardu: nagłówek katalogu, panele, wiersze i podkreślane zakładki.
Górny pasek zawiera tylko tytuł „Dla ciebie”, bez przycisku „Moje zadania”.
Nagłówek strony i główna treść mają po 15px odstępu z lewej i prawej strony,
także na telefonie, zgodnie ze wspólnym wariantem `.dashboard-overview`.
Treść zaczyna się od nagłówka „Rekomendowane przestrzenie” i kart, bez powitania
oraz dodatkowego opisu. Po prawej pozostaje link do wszystkich przestrzeni.
Nagłówek sekcji oraz tytuł „Dla ciebie” na górnym pasku mają 17px i wagę 700;
lokalne warianty nadpisują wspólne reguły typografii.
Wariant `for-you-project` to pionowy kafelek przestrzeni: wspólny awatar 32px
z `spaces/avatar.html` znajduje się u góry po lewej, a pod nim nazwa 15px/700
i rodzaj 13px/400. Kafelek ma minimum 120px wysokości, padding 16px i odstęp
16px między awatarem a tekstem. Zachowuje wspólną ramkę i zaokrąglenie panelu.
Cała powierzchnia linku otwiera przestrzeń; nie ma oznaczenia gwiazdką,
dolnych skrótów do przypisanych zadań i tablicy/aktywnego sprintu ani licznika.
Ulubione nadal decydują o kolejności. Siatka ma 4, 2 lub 1 kolumnę zależnie od
szerokości. Brak skrótów pokazuje wspólny `EmptyState` bez obramowania
(`for-you-spaces-empty`): ilustrację 440×330px, nagłówek „Brak rekomendowanych
przestrzeni” i opis, z typografią i odstępami pustego pulpitu, bez przycisków.
Gdy rekomendacje i aktywna zakładka są jednocześnie puste, oba komunikaty
zachowują wspólny rozmiar ilustracji, nagłówka i opisu. Panele rosną w ramach
dostępnej wysokości, a w krótszym oknie całą treść przewija wspólny obszar strony.
Pięć zakładek jest linkami z `aria-current`; adresy zachowują kategorię,
Workspace oraz aktualne wyszukiwanie, przestrzeń i sortowanie.
„Polecane”, „Przypisane do mnie”, „Ulubione” i „Ostatnia praca” pokazują
20 pozycji łącznie we wszystkich grupach, domyślnie najnowszych, bez dolnego licznika
wyników i strzałek paginacji. Wybór opiera się na dacie utworzenia, a w ostatniej
pracy — na czasie aktywności zalogowanej osoby. „Ostatnio oglądane” pokazuje
pierwsze 20 pozycji z ostatnich 7 dni i wspólny pasek „Pokaż więcej” pod listą,
wewnątrz jej przewijanego obszaru. Licznik pokazuje wczytane i wszystkie wyniki.
Pasek używa wspólnych `notifications-tabs work-tabs`, tak jak widoki Przestrzeni:
tekstu 13,5px/400, ikon 18px, odstępu ikona–tekst 8px, wysokości i podkreślenia.
Ikony zakładek to `sparkles`, `user-round-check`, `star`, `clock` i `eye`.
Licznik przypisanych zachowuje szare tło; nieaktywne zakładki pokazują szare
podkreślenie przy najechaniu, a aktywna — błękitne. Wewnętrzny odstęp paska
wynosi 15px również na telefonie, zgodnie z Przestrzeniami.
Pod zakładkami pasek listy pozwala filtrować według dostępnej Przestrzeni,
wybrać kolejność według daty i szukać po nazwie lub kluczu zadania.
Brak wyników dla parametrów w adresie ma osobny
pusty stan z podpowiedzią o wyczyszczeniu filtrów. Linki poza pustym stanem korzystają ze wspólnej nawigacji
`AncoreApp`, także przy Wstecz/Dalej i ponownym wejściu.
Panel „Twoja praca” używa wariantu `for-you-work-panel` bez zewnętrznego
obramowania; grupy zadań/przestrzeni i poziome separatory zachowują swoje ramki.
`for-you.js` utrzymuje aktywną zakładkę w widocznej części paska po wejściu,
częściowej nawigacji i zmianie szerokości. Przewija wyłącznie zakładki, bez
przesuwania strony lub fokusu; odłącza obserwator rozmiaru przy opuszczeniu widoku.
Puste stany wyjaśniają źródło danych każdej zakładki. Wspólny komponent `EmptyState`
pokazuje `spaces-empty.webp` przy braku rekomendowanych
przestrzeni, a każda zakładka ma własny obrazek: Polecane — lista z zielonym
znacznikiem (`for-you-tasks-empty.webp`), Przypisane do mnie — karty z symbolem
osoby (`for-you-assigned-empty.webp`), Ulubione — folder z gwiazdką
(`for-you-starred-empty.webp`), Ostatnia praca — zegar i ołówek
(`for-you-worked-empty.webp`), Ostatnio oglądane — dokumenty z symbolem oka
(`for-you-viewed-empty.webp`). `EMPTY_ILLUSTRATIONS` w `backend/dashboard/for_you.py`
wybiera ilustrację aktywnej zakładki, również przy braku wyników filtrów.
Obrazki z `static/img/empty-states/` mają przezroczyste tło i skalują się do
kontenera: do 440px zarówno w sekcji rekomendowanych przestrzeni, jak i w głównym
pustym wyniku zakładki. Oba korzystają ze wspólnego `EmptyState`. Są dekoracyjne (`alt=""`,
`draggable="false"`); kontener ma `role="status"`, a tekst
korzysta ze wspólnego `tasks-empty-state__copy`. Puste stany nie pokazują linków akcji.
Zakładki pozostają w jednym wierszu i przewijają się poziomo,
gdy brakuje miejsca, także na telefonie. Etykiety i licznik nie zawijają się.
Zadania we wszystkich pięciu zakładkach używają wspólnego `spaces/row.html`,
tak jak „Wszystkie zadania” w Filtrach: wiersza `tasks-issue-row` z priorytetem,
kluczem, ikoną statusu, tytułem, oznaczeniem typu zgłoszenia, licznikami tagów
i załączników oraz ikoną terminu. Linki klucza i tytułu w „Dla ciebie”
nie mają podkreślenia tekstu, również po najechaniu kursorem.
Wariant `hide_selection=True` nie renderuje
checkboxa ani jego toru siatki w „Dla ciebie”. Lokalizacja i czas ostatniej aktywności są dostępne w `title` linku,
a własna nazwa statusu i termin w etykietach ikon. Liczniki są pobierane zbiorczo
dla zadań bieżącej strony. Przestrzenie w zakładkach „Ulubione” i „Ostatnio oglądane”
używają wspólnego `spaces/directory.html` w wariancie `directory_compact=True`:
trzy kolumny danych w kolejności Przestrzeń z awatarem, Klucz i Opis.
Wariant kompaktowy, tak jak pełny katalog, nie zawiera komórek menu
ani ich toru siatki, także bez JavaScriptu.
`hide_selection=True` usuwa checkboxy wierszy,
checkbox nagłówka i kolumnę wyboru z siatki. Nagłówek kolumn „PRZESTRZEŃ”,
„KLUCZ” i „OPIS” jest ukryty w `for-you-space-sheet`. Katalog Przestrzeni
zachowuje pełny wariant tabeli z widocznym nagłówkiem.
`spaces.services.decorate_directory_spaces` wspólnie przygotowuje
dane tabel w katalogu i „Dla ciebie”; licznik obejmuje tylko widoczne
zadania przestrzeni. Nazwa otwiera przestrzeń. W każdej grupie dat tabela
znajduje się w sekcji
`for-you-space-group`, z taką samą ramką, zaokrągleniem, odstępami i wysokością
nagłówka jak grupy zadań. Wspólny `tasks/includes/issue_group_header.html`
pokazuje neutralny nagłówek „Przestrzenie”, ikonę, liczbę przestrzeni na stronie
w tej grupie dat i przycisk zwijania (mysz/Enter/Spacja). Nagłówki statusów
korzystają z tego samego include przez `status_group_header.html`.
W React obie sekcje renderuje wspólny `shared/StatusGroup`: sekcja Przestrzeni
używa neutralnego wariantu z ikoną warstw, licznikiem po prawej i tym samym
przyciskiem zwijania oraz kontenerem `tasks-issue-list` co zadania. Nie używa
osobnego nagłówka `h3`, który pomijał styl i obsługę wspólnej grupy.
Wiersze mają wspólne 35px wysokości i tekst 13px, zgodnie z `app-data-table`
i tokenami `--data-table-*`. Wariant `for-you-space-sheet` zachowuje wyłącznie
poziome separatory między wierszami, bez pionowych linii między kolumnami.
Komórki danych mają 0,75rem odstępu z obu boków i zawartość wyśrodkowaną
pionowo. Lokalna siatka `320px 150px minmax(320px, 1fr)` wyrównuje wszystkie
wiersze: nazwa zajmuje 320px, klucz 150px, a opis minimum 320px
i pozostałą szerokość tabeli. Długie nazwy mają wielokropek, a pełny tekst
pozostaje w linku i jego `title`. Awatar i nazwa zachowują odstęp 8px.
Wariant `for-you-space-sheet` wyłącza warstwę `::before` przeznaczoną dla
kolumny wyboru, dzięki czemu nie zasłania ona awatara w tabeli bez checkboxów.
Zachowuje wysokość tabeli według liczby wierszy oraz lokalny schemat kolumn,
bez odtwarzania zapisanych preferencji szerokości. Układ jest wspólny dla Reacta,
pierwszego renderu Django oraz zwykłego i scoped URL. Na telefonie tabela
przewija się poziomo we własnym kontenerze.
Grupy nadal używają wierszy Dashboardu, a górne rekomendowane przestrzenie — kart.
Zadania bieżącej strony są grupowane według kategorii i własnej nazwy statusu,
w kolejności konfiguracji przestrzeni. Wewnątrz statusu pozostaje kolejność
właściwa dla zakładki. Nagłówki używają wspólnego
`tasks/includes/status_group_header.html`, również na listach Przestrzeni:
kolorowego tła, ikony, nazwy, liczby zadań w grupie oraz przycisku zwijania.
`tasks.js` obsługuje zwijanie po pierwszym wejściu i częściowej nawigacji;
lokalne filtrowanie nie ukrywa grup obliczonych przez serwer w „Dla ciebie”.
Historia i oglądane zachowują nagłówki grup dat (`for-you-date-heading`),
a statusy są grupowane osobno wewnątrz każdej daty. „Ostatnio oglądane” obejmuje
ostatnie 7 dni od bieżącej chwili, z grupami Dzisiaj, Wczoraj i Ostatnie 7 dni;
pusty stan wyjaśnia ten zakres oraz zapis w sesji przeglądarki. „Ostatnia praca”
zachowuje również grupę Wcześniej. Nagłówki dat rozszerzają
`tasks-space-group-title`: mają sam tekst 13px/400
i cienki separator po etykiecie, bez ikony, tła i ramki. Margines 1rem u góry
i 0,95rem po bokach wyrównuje je do grup i oddziela kolejne przedziały dat.
Przestrzenie mają osobną
sekcję bez statusu, a grupy pozostają poza sekcjami statusów. Na telefonie lista zadań przewija się
poziomo we własnym obszarze.
Adaptery `for-you-*` w `components/dashboard.css` zachowują geometrię wspólnego wiersza.
Wiersze zadań oraz pozostałe linki do grup w liście mają takie samo podświetlenie
jak wiersze tabeli przestrzeni: tło z `--system-accent` zmieszanym w 8% z bielą
i pasek 3px po lewej. Efekt pojawia się po najechaniu na cały wiersz lub przy
fokusie klawiatury (także na linku wewnątrz zadania), z przejściem 0,12s.
Pasek jest pozycjonowany absolutnie i nie przechwytuje kliknięć ani nie przesuwa treści.

Dawne katalogi „Przestrzenie Kanban” i „Tablice” są wycofane. Ich pozostałe
szablony, klasy CSS i współdzielony JavaScript stanowią kod historyczny, nie
aktywny interfejs. Nie usuwamy wspólnych komponentów używanych przez Zadania
ani obecne tablice w Przestrzeniach. Kalendarz pokazuje wydarzenia i zadania;
wyszukiwanie zawęża pozycje w wybranym okresie.

**Historyczny układ wycofanego modułu Zadań:** dawne menu używało nazw
„Projekty”, „Grupy” i „Zadania”, w tej kolejności. Poniższy opis zakładek
i ulubionych nie dotyczy bieżących zadań Przestrzeni.
„Nieprzydzielone” jest ostatnią zakładką katalogu „Zadania”, po „Ulubione”,
bez osobnej pozycji w menu. Pokazuje dostępne zadania główne bez projektu
i grupy, niezależnie od wykonawcy. Zachowuje filtr wykonawcy, gwiazdki ulubionych
oraz paginację po statusach, ale pomija filtry projektu i grupy.
Pusty stan wyjaśnia brak zadań bez projektu i grupy. Stary adres
`view=unassigned-tasks` oraz zapisane skróty sidebaru otwierają tę zakładkę.
Nagłówek pozostaje „Zadania”, a aktywna pozycja menu to również „Zadania”.

Katalogi „Projekty”, „Grupy” i „Zadania” mają zakładki „Prywatne”,
„Udostępnione”, „Publiczne” i „Ulubione” w nagłówku, po prawej stronie tytułu.
Wariant `tasks-topbar--with-tabs` umieszcza je w `tasks-titlebar-left` z odstępem
1.5rem od tytułu. `notifications-tabs tasks-directory-tabs` korzysta ze wspólnego
błękitnego podkreślenia i tekstu 15px/400, bez osobnej dolnej ramki całego paska.
Najechanie na nieaktywną zakładkę pokazuje identyczne podkreślenie w szarym
kolorze `--system-interaction`; aktywna zakładka zachowuje błękitny pasek.
Na wąskim ekranie zakładki przechodzą do kolejnego wiersza wewnątrz nagłówka;
tytuł pozostawia miejsce na mobilny przycisk menu. Poniżej pozostaje pasek filtrów,
wyszukiwania i paginacji. Zakładki są linkami z `aria-current="page"`,
obsługiwanymi przez wspólną częściową nawigację i historię przeglądarki.
Parametr `tab` zachowuje się podczas wyszukiwania, sortowania, filtrowania
i paginacji; przełączenie kategorii zeruje numer strony, zachowując filtry.
Nieznana lub pominięta wartość wybiera „Prywatne”; adres
`view=unassigned-tasks` wybiera osobno zakładkę „Nieprzydzielone”.
Menu wiersza zawiera „Dodaj do ulubionych” / „Usuń z ulubionych”. Zapis przez POST
jest wspólny ze stale widoczną gwiazdką po prawej stronie wiersza zadania.
Wariant `tasks-issue-row--with-favorite` dodaje kolumnę 30px, a przycisk
`tasks-icon-button tasks-row-favorite` korzysta z akcentu Refract dla
`aria-pressed="true"`. Jego kliknięcie i użycie klawiatury nie otwierają szczegółów.
Gwiazdkę pokazuje wyłącznie katalog „Zadania”. Zapis ulubionych
blokuje przycisk do zakończenia żądania, pokazuje potwierdzenie albo błąd bez
zmiany oznaczenia. Usunięcie z zakładki „Ulubione” odświeża jej wyniki i liczniki,
zachowując URL i przywracając fokus aktywnej zakładce. Puste stany odróżniają
brak elementów kategorii, brak ulubionych i brak wyników wyszukiwania.

Źródło: [core/base.html](../backend/core/templates/core/base.html).

- Stały pasek u góry całej aplikacji (`app-topbar`) współdzieli z lewym
  menu kolor tła aplikacji `--app-shell-bg` i ma wysokość
  `--app-topbar-height`
  (44px przed skalowaniem UI, 84px w dwóch wierszach do 600px).
  Po lewej zawiera przełącznik Workspace
  z avatarem i nazwą, na środku jedno pole globalnego wyszukiwania,
  a po prawej Sticker, powiadomienia, ustawienia i profil z avatarem.
  Symetryczne boczne kolumny utrzymują wyszukiwarkę na środku całego paska,
  niezależnie od szerokości sidebaru oraz długości nazw Workspace i profilu.
  Pole ma maksymalnie 672px i na desktopie zajmuje do 46% szerokości wewnętrznej paska.
  Powyżej 600px i do 767px pole wypełnia miejsce między bocznymi kontrolkami,
  których kolumny dopasowują się do zawartości. Na tablecie prawa kolumna mieści
  wszystkie cztery kontrolki, zachowując odstęp od wyszukiwarki.
  Kontrolki paska mają wspólną wysokość `--app-topbar-control-height`
  (36px z `--dropdown-control-height`), ikony 20px, a tekst nazw i pola 14px.
  Przyciski menu, Stickera, powiadomień, ustawień oraz link profilu nie mają
  stałego tła dla aktywnej strony ani otwartego panelu (`active`, `is-open`,
  `aria-expanded="true"`). Szare tło pojawia się przy hover/fokusie klawiatury.
  Awatary Workspace i profilu mają po 33px (`--app-topbar-avatar-size`)
  i są wyśrodkowane pionowo w kontrolkach. Wspólna reguła rozmiaru obejmuje
  bezpośredni awatar przycisku Workspace, z pierwszeństwem przed bazowym
  rozmiarem `space-avatar` (24px); nie obejmuje opcji rozwijanego menu.
  Nad kontrolkami i między nimi a panelami treści jest po 6px. Pod ostatnim
  wierszem na tę odległość składają się padding paska (`--app-topbar-padding-y`,
  2px) i odstęp powłoki (`--app-shell-gap`, 4px). Odstęp powłoki rozdziela
  też wiersze na telefonie. Przełącznik Workspace i profil mają taki sam
  wewnętrzny odstęp poziomy. Do 767px oba awatary są wyśrodkowane w polach 36px.
  Odsunięcie treści i menu oraz wysokość panelu wyszukiwania uwzględniają wysokość paska.
  Wysokość pola wyszukiwania obejmuje ramkę; wewnętrzny input wypełnia jej wnętrze.
  Ramka pola używa `--app-shell-radius` (15px), tak jak główny panel Przestrzeni.
  Do 600px aktywna wyszukiwarka pozostaje w drugim wierszu. Powyżej 600px
  i do 767px rozwija się na szerokość wewnętrzną paska w tym samym wierszu.
  Zwijanie i rozwijanie paneli obsługują wyłącznie wspólne uchwyty
  `SidebarEdgeToggle` przy ich krawędziach, również na telefonie.
  Górny pasek zaczyna się od przełącznika Workspace i kończy profilem.
  Zmiana stanu aktualizuje etykietę uchwytu i `aria-expanded`;
  użycie uchwytu zamyka otwarte panele wyszukiwania i powiadomień.
  Pole używa istniejącego `global-search-form`; wpisywanie, strzałki i skrót
  Ctrl/Cmd+K otwierają panel szybkiego wyszukiwania. Na telefonie nazwy Workspace
  i profilu oraz podpowiedź skrótu są ukryte; wszystkie kontrolki pozostają
  dostępne. Zwinięcie sidebaru nie zmienia przełącznika Workspace ani
  położenia jego menu, które rozwija się pod avatarem w górnym pasku.
  Przycisk Workspace dopasowuje szerokość do zawartości, z ograniczeniem
  do dostępnego miejsca w lewej kolumnie górnego paska; w ciasnym układzie
  skraca nazwę. Jego szerokość nie zależy od szerokości sidebaru.
  Menu zachowuje szerokość docelową 280px (`--app-topbar-workspace-width`)
  z ograniczeniem do szerokości ekranu.
  Na telefonie menu Workspace wyrównuje się do lewej krawędzi paska,
  aby mieściło się w szerokości ekranu.
  Menu, treść, zasłona ładowania oraz panel wyszukiwania zaczynają się
  pod nim, także na telefonie. Modal powiadomień przykrywa również górny pasek,
  zgodnie ze wspólną powłoką „Utwórz zadanie”.
  Wysokość treści uwzględnia pasek, zachowując przewijanie i widoczną dolną
  krawędź. Pasek należy do bloku `app_navigation`, więc nie występuje w osobnym
  edytorze Dokumentów ani na ekranach uwierzytelniania.
- Wyszukiwanie używa wariantu `global-search-panel--quick` wewnątrz formularza
  górnego paska. Panel jest wyśrodkowany pod polem, dopasowany do jego szerokości
  (na węższym desktopie rozszerza się do 640px w granicach ekranu).
  Ma maksymalnie 620px wysokości, własne przewijanie i cień dropdownów.
  Pole i panel wyników mają wspólny promień narożników `--app-shell-radius` (15px).
  Nie przyciemnia ani nie blokuje treści strony.
  Przed wpisaniem frazy pokazuje do 8 ostatnio oglądanych elementów bieżącego
  Workspace bezpośrednio pod polem, z ponowną kontrolą dostępu. Pustą historię
  zastępuje podpowiedź. Po wpisaniu frazy dostępne są „Wszystko”, „Zadania”,
  „Przestrzenie”, „Dokumenty” i „Pliki”; pozostałe typy pojawiają się przy
  dopasowaniach lub gdy pozostają wybrane. Filtry mają liczniki i przewijają się
  poziomo. Wybór pozostaje aktywny podczas dopisywania frazy, również przy braku
  wyników; pusty stan pozwala wrócić do wszystkich typów. Wyczyszczenie frazy
  resetuje wybór. Pasujące fragmenty tytułu i metadanych mają delikatne tło
  akcentu. Przestrzenie i Workspace pokazują własne ilustracje lub zdjęcia przez
  wspólny `Avatar` (30px); zdjęcia Przestrzeni zachowują kontrolowany adres pobrania.
  Zadania i podzadania pokazują ikonę swojego typu oraz kolory `tasks-issue-type`,
  tak jak Lista zadań. Dotyczy to wyników oraz ostatnio oglądanych.
  Pozostałe typy zachowują swoje ikony. Wiersze mają tekst 13px i metadane 12px;
  na telefonie typ przechodzi pod tytuł. Stan wyszukiwania jest przekazywany
  czytnikom ekranu przez `role="status"`.
  Strzałki przenoszą fokus na linki, Enter otwiera wynik, Escape zamyka panel
  i przywraca fokus polu. Najechanie myszą nie zmienia wyboru klawiaturą.
  Enter lub strzałka w zamkniętym polu tylko otwiera panel; nie uruchamia
  ukrytego wyniku. Fokus kontrolek ma widoczny obrys wspólnego akcentu.
  Tab zachowuje naturalną kolejność, a kliknięcie lub
  przeniesienie fokusu poza formularz zamyka wyszukiwanie. Na telefonie aktywne
  pole zajmuje szerokość paska, a panel mieści się w ekranie.
  Do 480px zamknięte pole zachowuje klikalną powierzchnię także
  przy niepustej frazie; przycisk czyszczenia pojawia się po jego otwarciu.
  `ancore:content-unloading` w React czyści frazę i wyniki bez ponownego podpinania
  listenerów. Zmiana frazy od razu usuwa stare wyniki, aby Enter nie otworzył
  elementu z poprzedniego zapytania; anulowane odpowiedzi i błędy są ignorowane.
- Stała nawigacja z modułami i ulubionymi.
  Menu zaczyna się od Favorites, bez osobnego przycisku domu.
  Do strony głównej prowadzi istniejący link Dashboard.
  Przy braku wysokości menu przewija się razem ze wszystkimi pozycjami.
- Stan zwinięty/rozwinięty i regulowana szerokość sidebaru. Odsunięcie i szerokość
  treści korzystają z `--app-sidebar-total-width`, także przy szerokości
  768–1024px; zwinięcie menu do ikon zwalnia miejsce dla treści. Na telefonie
  menu otwiera się nad treścią, która zachowuje pełną szerokość. Cień menu
  występuje wyłącznie w stanie otwartym (`sidebar--visible`); schowane menu
  nie zacienia lewej krawędzi ani narożnika treści.
- Biały obszar treści w `.main-content > .page-container`.
- Na ekranach katalogów `full-width`, pasek tytułu, akcje, filtry, wyszukiwanie,
  przewijana lista i pasek „Pokaż więcej” pod jej wynikami.
- Osobny host `#app-page-modals` oraz komunikaty `#app-notifications`.
- Wspólne panele wyszukiwania i powiadomień oraz Sticker.

Zwykła nawigacja między ekranami podmienia treść przy zachowaniu bocznego menu,
także pod adresami Workspace. Działają historia Wstecz/Dalej, filtry GET,
powrót ze szczegółów i ponowna inicjalizacja kontrolek. Podczas pobierania obszar
główny ma `aria-busy`. Po 180 ms pojawia się biała zasłona z wyśrodkowanym
wskaźnikiem: cztery szare kwadraty w siatce 2×2 kolejno rozjaśniają się
i wygaszają zgodnie z ruchem wskazówek zegara. Cały wskaźnik ma 24px,
odstęp 3px, a cykl trwa 1,6s; kolor pochodzi z `--system-interaction`,
tło z `--bg-main`. Menu boczne oraz mobilny przycisk menu pozostają aktywne.
`core/includes/content_skeleton.html` zachowuje historyczną nazwę i stały host
poza podmienianą treścią; wspólny `core/includes/loading_indicator.html` służy
również pełnoekranowej zasłonie przeładowania strony, bez ramki i widocznej
etykiety. Style obu wariantów są w `layout/main.css`; geometrię treści
nadal wyznacza `layout/panels.css`. Szybkie odpowiedzi nie pokazują wskaźnika
i nie czekają na animację. Ukryte wskaźniki mają wstrzymaną animację,
a `prefers-reduced-motion` pokazuje cztery nieruchome kwadraty. Zasłonięta
treść ma tymczasowe `inert` przez wspólny mechanizm blokad, a czytnik ekranu
otrzymuje „Wczytywanie widoku…”. Kolejne żądanie zachowuje tę samą blokadę;
błąd usuwa zasłonę i przywraca dostęp oraz wcześniejszy fokus treści,
o ile inny panel nadal jej nie blokuje.

Logowanie, rejestracja oraz tworzenie Workspace po rejestracji pokazują ten sam
pełnoekranowy wskaźnik od wysłania formularza do przekierowania.
`shared/LoadingOverlay.tsx` używa `data-loading-active`, wspólnej animacji
i tekstu statusu dla czytników ekranu. Portal do `body` utrzymuje zasłonę
poza transformacjami okna oraz formularzem z `aria-busy`; współdzielony
`acquireInert` tymczasowo blokuje pozostałą treść. Formularz blokuje ponowne
wysłanie. Błąd usuwa zasłonę, zachowuje dane
i pozwala ponowić zapis. Powrót z pamięci historii przeglądarki resetuje
stan oczekiwania. Pierwszy render Django korzysta z tego samego include'u
i adaptera `auth.js`; bez JavaScriptu pozostaje zwykły POST.
Wybór Workspace po logowaniu, przełącznik w górnym menu i przełączanie
w katalogu Workspace również używają `LoadingOverlay`. Wspólny hook
`useNativeSubmitLoading` zachowuje natywny POST menu i wyboru, blokuje
ponowne wysłanie oraz usuwa zasłonę po powrocie z historii lub anulowaniu
wyjścia z niezapisanymi zmianami. W katalogu stan zasłony jest niezależny
od blokady zapisu, więc obejmuje również przekierowanie do nowego Workspace.
Kreator Przestrzeni używa tego komponentu podczas zapisu wybranego szablonu;
po sukcesie przekazuje sterowanie istniejącej nawigacji. Inne formularze
zachowują swój dotychczasowy stan zapisu. Nie dodajemy sztucznego czasu oczekiwania.

Logowanie, wylogowanie, zmiana Workspace, edytory i adresy spoza listy ekranów
zachowują pełną nawigację. Szczegóły zadania przestrzeni czekają na automatyczny
zapis przed podmianą i zatrzymują nawigację przy błędzie. Pełne wyjście z
niezapisanymi zmianami chroni `beforeunload`. Po podmianie ekran usuwa poprzednie
listenery. Kontrakt i wyjątki opisuje
[cykl życia strony](MECHANISMS.md#12-nawigacja-i-cykl-życia-frontendowej-strony).

Globalne wyszukiwanie pokazuje najwyżej 20 wyników w każdej kategorii danych.
Jeśli dopasowań jest więcej, istniejący licznik kategorii pokazuje „20+”,
a pod wynikami pojawia się prośba o doprecyzowanie frazy. Komunikat czytnika
ekranu podaje wtedy liczbę pokazanych wyników, nie całkowitą liczbę dopasowań.
Wygląd panelu, obsługa klawiatury i stany pusty/błąd pozostają wspólne.

Sticker otwiera przycisk z ikoną `sticky-note` po prawej stronie górnego paska,
przed dzwonkiem, z etykietą dostępną i podpowiedzią „Sticker”. Używa wspólnego
`tasks-icon-button app-topbar__action`; `aria-expanded` oznacza otwartą notatkę.
Menu boczne nie zawiera już tego przycisku ani pustej stopki z separatorem.
Sticker zachowuje wygląd i kontrolki oraz zapisuje treść i geometrię osobno
dla zalogowanego konta. Po wylogowaniu i zalogowaniu na inne konto pojawia się
jego własna notatka (pusta przy pierwszym użyciu); ponowne logowanie na
wcześniejsze konto przywraca poprzednią. Dane starej notatki
bez właściciela nie są automatycznie przypisywane ani wyświetlane innemu kontu.
Powtórna inicjalizacja po nawigacji nie powiela obsługi przycisku.

Przełącznik Workspace w górnym pasku pokazuje avatar i nazwę bez strzałki.
Kliknięcie avatara lub nazwy otwiera dotychczasowe menu wyboru Workspace
z wyszukiwaniem, stanem „Brak wyników” i linkiem zarządzania.
Escape zamyka menu i przywraca fokus na przełączniku. Wybór zachowuje
istniejący formularz POST i pełne przeładowanie kontekstu Workspace.

Nagłówek strony profilu pokazuje tekst „Profil użytkownika” bez poprzedzającej
go ikony. Avatar użytkownika pozostaje w treści profilu. Do 767px nagłówek
zachowuje wspólny odstęp 15px po bokach, jak pozostałe nagłówki stron.

Otwarty dzwonek używa
`color-mix(in srgb, var(--system-accent) 15%, #ffffff)`, także przy zwiniętym
sidebarze. Pozostałe interakcje w górnym pasku korzystają z szarego
`--system-interaction-soft`. Linki profilu i ustawień zachowują aktywny stan
po częściowej nawigacji. Menu Workspace, wyszukiwanie i powiadomienia zamykają się przed
podmianą strony oraz wzajemnie przy przełączaniu, bez przejmowania fokusu
przez zamykany panel.

Nową stronę modułu oprzyj na aktywnych blokach `title`, `extra_head`,
`page_container_class`, `content` i `page_modals`. Niektóre starsze szablony
definiują bloki `secondary_menu`/`page_header`, których aktualny base nie
wywołuje. Sprawdź rzeczywiste dziedziczenie, zanim skopiujesz cały szablon.

Ekrany logowania, rejestracji i wyboru lub tworzenia Workspace korzystają z
[auth_base.html](../backend/accounts/templates/accounts/auth_base.html) przez
wspólny szablon Refract. Układ i typografię opisuje rozdział
[Konta w React](#konta-w-react).

## 3. Skąd bierze się końcowy styl

Źródła:
[style.css](../static/css/style.css),
[variables.css](../static/css/base/variables.css),
[elestio.css](../static/css/theme/elestio.css),
[modal-system.css](../static/css/components/modal-system.css).

```text
base/fonts.css (lokalne kroje Funnel Sans i Funnel Display)
  → base/variables.css
  → base/reset.css
  → layout/*.css
  → komponenty (m.in. buttons, forms, tables, tasks, shared-controls, workplaces)
  → theme/elestio.css
  → profile, modal-system, global-search, notifications-panel
  → reguły bezpośrednio w style.css
  → arkusze ekranu z rejestru page_styles
  → wspólne uzupełnienia React w components/react.css
```

Kolejność importów, specyficzność selektora i `!important` współtworzą wynik.
`style.css` zawiera dużo aktywnych reguł, nie jest tylko listą importów.
Później dołączony arkusz nie zawsze wygrywa z wcześniejszym `!important`.
Paleta głównych przycisków i jej stany są w `components/buttons.css`
i korzystają z tokenów `--primary-button-*`.
Pierwszy render Django i nawigacja JSON używają tych samych wersjonowanych
adresów i kolejności arkuszy ekranu. Częściowa nawigacja włącza arkusze celu
dopiero przy zmianie ekranu. Przeglądarka zachowuje pobrane arkusze.

`elestio.css` to nazwa historyczna motywu w tym repozytorium. Nie oznacza
zależności od zewnętrznego systemu UI. Podobnie `bootstrap.html` zawiera
komentarz ostrzegający przed konfliktem pełnego Bootstrap CSS, a nie import
tej biblioteki. Nie dodawaj frameworka UI tylko na podstawie nazw plików.

Wspólne menu profilu, selecty i kadrowanie obrazów należą do
`components/shared-controls.css`. Prefiksy klas `contacts-actions-menu`,
`contacts-custom-select` i `contacts-photo-editor` są zachowanym kontraktem
komponentów. Nie oznaczają modułu Kontaktów; jego style katalogów usunięto.

## 4. Tokeny i język wizualny

Wartości poniżej pochodzą z aktualnych deklaracji CSS. Preferuj użycie
zmiennej zamiast powielania wartości liczbowej.

| Obszar | Token / obecna wartość |
| --- | --- |
| Typografia Refract | `--font-family-ui`: Funnel Sans do tekstu i kontrolek, `--font-family-display`: Funnel Display do nagłówków |
| Mały/podstawowy/większy tekst | `--font-size-sm: 13px`, `--font-size-base: 14px`, `--font-size-lg: 15px` |
| Zwykły tekst | `--text-primary: #40444C` |
| Tekst na akcencie | `--text-inverse: #FFFFFF` |
| Główny akcent | `--system-accent: oklch(50% 0.12 234)`, `--system-accent-rgb: 0, 108, 156` |
| Interakcje | `--system-interaction: #6f7580`, miękkie tło z alfa 0.1 |
| Szare podświetlenie menu bocznego | `--sidebar-interaction-bg` (6% krycia `--system-interaction`), naciśnięcie: `--sidebar-interaction-pressed-bg` (10%) |
| Wybrana pozycja menu bocznego | `--sidebar-space-selection: var(--system-accent)`, tekst/ikony: `--sidebar-space-selection-ink` (60% akcentu z czernią), tło `--sidebar-space-selection-bg` (10% krycia akcentu), `--sidebar-space-selection-hover-bg` (16%); znacznik i ramka fokusu zachowują bazowy akcent |
| Główna powierzchnia | `--bg-main: #ffffff`, `--card-bg: #ffffff` |
| Tło powłoki za panelami | `--app-shell-bg: #faf9f5` |
| Nawigacja pomocnicza | `--secondary-menu-bg: #FBFBFC` |
| Tło panelu | `--panel-bg: #f7f6f4` |
| Delikatna ramka | `--border-color: #e0ddd9` |
| Standardowa kontrolka | `--control-height: 32px` |
| Dropdown | kontrolka 36px, radius 6px; menu radius 7px, element 32px |
| Checkbox | `--checkbox-size: 18px` |
| Standardowe zaokrąglenie | `--radius: var(--radius-max)`, bazowo 8px |
| Pasek narzędzi | `--toolbar-height: 52px` |
| Odstęp treści stron od lewej i prawej krawędzi | `--app-page-padding-x: 15px` |
| Sidebar | bazowo 272px; zwinięty 64px; JS pozwala regulować 220–420px |
| Odstęp paneli powłoki | `--app-shell-gap`: 4px na każdej szerokości |
| Padding pionowy górnego paska | `--app-topbar-padding-y`: 2px, nad pierwszym wierszem dodatkowo `--app-shell-gap` |
| Promień paneli powłoki | `--app-shell-radius`: 15px |
| Prawy panel boczny | `--app-right-sidebar-default-width`: 272px (zadanie 370px); `--app-right-sidebar-user-width` zapisany wybór 240–520px; `--app-right-sidebar-width` bieżący rozmiar; do 1100px szuflada |
| Skala UI | `--app-ui-scale: 0.98`, stosowana przez `zoom` w resecie |

Główny akcent pochodzi z palety Hallmark Refract (water/pool).
`--system-accent-hover` przyciemnia błękit, a `--system-accent-soft` daje jasne
tło zaznaczeń. Znak Ancore w `static/img/logo.png` używa wiśniowej
czerwieni `#EB4D59`.
Edytor tablicy w iframe ładuje `base/variables.css`, a paleta kontrolek
Excalidraw korzysta z tych samych tokenów. Kolory statusów zadań, tagów,
awatarów oraz komunikatów o błędach mają osobne znaczenie i tokeny.

Neutralne obramowania i separatory są przyciemnione o kolejne 3% względem
palety po wcześniejszej korekcie 2% (kanały sRGB × 0,97, zaokrąglone do liczb
całkowitych). Dotyczy to wspólnych tokenów oraz lokalnych odcieni ramek
i tabel w komponentach. Grubości linii,
przezroczystość, białe obwódki i kolory stanów/akcentów pozostają bez zmian.

Ważne wyjątki:

- `--text-muted`, `--text-main`, `--text-strong` są aliasami tej samej podstawowej
  barwy. Nazwa „muted” nie upoważnia do wprowadzania nowego jasnoszarego tekstu.
- `--accent-red`, `--accent-blue`, `--accent-peach` są historycznymi aliasami;
  wskazują wspólny błękitny akcent Refract.
- Globalne reguły w `style.css` wymuszają wagę tekstu 400 w szerokim zakresie,
  także dla wielu nagłówków i `strong`. Nie dodawaj lokalnych boldów jako
  domyślnego sposobu wyróżniania nowego ekranu.
- Kolory statusów, tagów, avatarów i terminów mają osobne znaczenie
  i często pochodzą z danych. Zachowuj te wyjątki.
- Nie ma jednej uniwersalnej skali spacingu dla całej historycznej bazy.
  Odstępy bierz z właściwego istniejącego komponentu; dla modali z tokenów powłoki.

## 5. Referencje komponentów

| Element | Wzorzec do ponownego użycia | Styl / zachowanie |
| --- | --- | --- |
| Katalog Przestrzeni | [spaces/directory.html](../backend/spaces/templates/spaces/directory.html) | `components/tasks.css`, `tasks.js`, React `spaces/DirectoryPage.tsx` |
| Tytuł i toolbar katalogu | [toolbar Dysku](../backend/documents/templates/documents/toolbar.html) jako przykład użycia wspólnych klas | `tasks-topbar`, `tasks-filterbar`, `tasks-filter-button`, `tasks-search-field` |
| Kolejne wyniki | [load_more.html](../backend/core/templates/core/includes/load_more.html), [LoadMore.tsx](../frontend/app/src/shared/LoadMore.tsx) | Po 20 wyników, licznik wczytane/wszystkie, zachowanie wierszy |
| Zmiana szerokości kolumn | [table.tsx](../frontend/app/src/shared/table.tsx) | `Resize`, szerokości w `localStorage` |
| Agregat filtrów | [directory_filter_aggregate.html](../backend/tasks/templates/tasks/includes/directory_filter_aggregate.html) | Wspólne menu i aktywny stan |
| Wiersz zadania | [spaces/row.html](../backend/spaces/templates/spaces/row.html) | Stan, uprawnienia, `data-task-*`, ikony, JS listy |
| Karta tablicy Przestrzeni | [spaces/card.html](../backend/spaces/templates/spaces/card.html) | Status, kolejność i przeciąganie |
| Standardowy modal formularza | [form.html Dysku](../backend/documents/templates/documents/form.html), modale projektów/zadań | `tasks-modal*` + `modal-system.css` |
| Potwierdzenie | [modal.js](../static/js/modal.js) | `showConfirmModal`, `dialogs.css` |
| Zwykłe przyciski | [buttons.css](../static/css/components/buttons.css) | `.btn`, `.btn-primary`, `.btn-secondary`, `.btn-sm`, `.btn-cancel` |
| Formularz/dropdown | [forms.css](../static/css/components/forms.css), [custom-select.js](../static/js/custom-select.js) | `.form-input`, `.form-select`, `.ancore-custom-select*` |
| Checkbox | [checkboxes.css](../static/css/components/checkboxes.css) | Wspólna geometria i stany |
| Avatar konta | [user_avatar.html](../backend/accounts/templates/accounts/includes/user_avatar.html) | Helper `accounts.avatar`, zdjęcie/fallback/status |
| Priorytet | [priority_icon.html](../backend/core/templates/core/includes/priority_icon.html) | Istniejąca symbolika priorytetów |
| Ikony załączników | [attachment_icon.html](../backend/core/templates/core/includes/attachment_icon.html) | `attachment-icons.js`, format i typ pliku |
| Wiersz ustawień | [settings_row.html](../backend/dashboard/templates/dashboard/includes/settings_row.html) | `settings.css` |

Referencje pokazują bieżące wzorce kodu, a nie polecenie skopiowania całych
ekranów. Szablony mają wymagany kontekst i kontrakt z JS. Przy użyciu include'a
sprawdź wszystkie jego zmienne oraz miejsca wywołania.

### Pełna szerokość tabel

Pełne listy Przestrzeni, Pulpitów, Filtrów, Tagów, Workspace,
Dysków i Dokumentów oraz lista plików na Dysku sięgają bocznych krawędzi
panelu. Dotyczy to również katalogów Przestrzeni i Dysków w centrum Ustawień.
Ten sam układ obejmuje tabele udostępnień i konfiguracji, dziennik pracy,
skrót „Dla ciebie”, raporty i podglądy plików. Wspólne style tabel oraz reguły
kontenerów obejmują React i pierwszy render Django. Szeroka tabela przewija się
wewnątrz kontenera również na telefonie. Kolejne wyniki udostępnia wspólny
pasek „Pokaż więcej”.

### Zaznaczenie w tabeli Tagów

Pole zaznaczenia bezpośrednio poprzedza nazwę tagu. Stała szerokość pola
oraz zapisane szerokości pozostałych kolumn obowiązują również po ponownym
wejściu. Tabela przewija się poziomo na wąskim ekranie.

Dawne osobne katalogi Projektów, Grup, Kontaktów i Kanbana są wycofane.
Ich historyczne kolumny menu oraz dawne układy skrótów nie stanowią wzorca
aktywnej aplikacji.

### Powrót i zamykanie okien

Linki powrotu `tasks-issue-close` oraz krzyżyki standardowych modali,
potwierdzeń, edycji profilu i zdjęć korzystają ze wspólnej geometrii
w `modal-system.css`: kwadrat `--control-height` (32px), zaokrąglenie
`--dropdown-control-radius` (6px) i ikona `--app-navigation-icon-size` (18px).
Domyślnie mają przezroczyste tło i kolor `--text-primary`; hover oraz fokus
klawiatury dodają szare tło `--system-interaction-soft`, bez obrysu.
Powrót i zamknięcie korzystają z lokalnych masek Lucide
`arrow-left.svg` i `x-mask.svg`, generowanych przez `build_lucide_icons.py`.
Nagłówki przestrzeni i konfiguracji przestrzeni używają tego samego
`tasks-issue-close`; lokalne style fokusu Przestrzeni nie nadpisują tego przycisku.
Wspólna reguła obejmuje także puste przyciski zamknięcia doładowywanych
formularzy Dysku i Dokumentów. Pozycja przycisków, etykiety, Escape,
powrót fokusu i dotychczasowa nawigacja pozostają odpowiedzialnością
istniejących szablonów oraz JS.
Na telefonie nagłówek szczegółów pozostawia 3.5rem miejsca po lewej na
przycisk nawigacji aplikacji, aby nie zasłaniał strzałki powrotu.
Lewa część nagłówka zadania i podzadania zawiera wyłącznie przycisk powrotu
i bieżący tytuł, także dla zadań w Przestrzeniach; bez nazwy przestrzeni
i klucza zgłoszenia. Powrót zachowuje dotychczasowy kontekst nawigacji,
a tytuł odświeża się podczas edycji.

### Paski listy grup

Lista grup otwartego projektu używa tych samych dwóch pasków co „Grupy”: `tasks-topbar--directory` z tytułem i akcjami oraz
`tasks-filterbar--directory` z kolumnami, „Filtruj”, „Sortuj”, wyszukiwaniem
i wspólnym `directory_pagination_toolbar.html`. Projekt zachowuje nazwę
i strzałkę powrotu. Pasek „Pokaż więcej” znajduje się pod wynikami.
Filtry i sortowanie używają wspólnego mechanizmu grup; wewnątrz projektu
nie ma dodatkowego wyboru projektu w filtrach. Czyszczenie filtrów,
wyszukiwanie i zmiana strony zachowują otwarty projekt oraz Workspace.
Na telefonie nagłówek projektu pozostawia miejsce po lewej na przycisk
nawigacji aplikacji, aby strzałka powrotu pozostała dostępna.

### Limit zadań według stanu

Historyczne listy „Zadania” i „Zadania nieprzydzielone” oraz ich przełącznik
„/ stan” są wycofane. Aktualne zadania Przestrzeni mają osobne okna po 20
w grupach statusów, doładowywane przez „Pokaż więcej”. Pozostałe listy
korzystają z tego samego wzorca opisanego na początku tego dokumentu.

### Krótkie powiadomienia

Komunikaty Django Messages i `showNotification(message, type, options)` używają
wspólnych stylów [notifications.css](../static/css/components/notifications.css).
Komunikaty pojawiają się w prawym dolnym rogu, 20px od dołu i 24px od prawej
krawędzi, z uwzględnieniem bezpiecznych obszarów urządzenia. Najnowszy
komunikat jest na dole stosu.
Wspólny stos ma szerokość 280–420px na komputerze. Do 767px odsuwa się
o co najmniej 1rem od krawędzi i zajmuje dostępną szerokość do 420px.
Długi tekst, również bez spacji, zawija się obok przycisku zamknięcia.

Wszystkie typy mają białą powierzchnię `--card-bg`, jednolitą ramkę 1px
`--border-color` na wszystkich krawędziach, zaokrąglenie `--radius`,
cień `--shadow-md` i tekst 14px/400 z `--text-primary`.
Komunikat domyślnie znika po 5 s. Odliczanie zatrzymuje się po najechaniu
wskaźnikiem lub ustawieniu fokusu na przycisku „Zamknij powiadomienie”.
Przycisk korzysta z tej samej ikony co wspólne okna. Tekst otrzymuje
rolę `status`, a treść błędu rolę `alert`. Animacje wejścia i wyjścia
respektują `prefers-reduced-motion`.

### Przyciski zapisu, anulowania i tworzenia

Akcje „Zapisz”, „Anuluj” i tworzenie mają kapsułowy kształt Refract z tokenu
`--refract-radius-pill`. W `components/buttons.css` wspólne klasy przycisków
formularzy dostają ten kształt bezpośrednio. Wariant `app-action-pill` stosuje
go do przycisków tych akcji, które współdzielą klasę z innymi kontrolkami.
Wzorzec obowiązuje w nagłówkach, paskach narzędzi, formularzach, oknach,
menu i panelach bocznych. Obejmuje też samodzielne ikony tworzenia, w tym
przyciski dodawania w Kalendarzu. React, pierwszy render Django i przyciski
generowane przez JavaScript używają tych samych reguł.

„Zapisz”, „Utwórz” i ich warianty, np. „Dodaj tag”, „Nowe wydarzenie”
i „Nowy dysk”, korzystają z głównego stylu w `components/buttons.css`.
Tło bierze `--primary-action-bg` (`#006d9c` w sRGB), a tekst i ikony
używają `--text-inverse`. Najechanie i fokus wybierają ciemniejszy
`--system-accent-hover`. W paskach narzędzi, panelach bocznych i innych
kontrolkach współdzielących neutralną klasę wariant `app-action-primary`
włącza tę samą kolorystykę.
Skróty tworzenia w grupach Backlogu i kolumnach Tablicy, „Utwórz sprint”
w nagłówku Backlogu oraz akcje tworzenia w lewym menu Pulpitów, Przestrzeni
i Filtrów korzystają z neutralnego stylu swojego widoku.
Kafelki w panelu „Tworzenie dokumentów” korzystają z neutralnego stylu
`documents-card`, z jasnym tłem i zaokrągleniem `--radius`.

Te same kolory obowiązują dla głównych przycisków tworzenia i zapisu
w formularzach, modalach i Workspace oraz dla akcji „Zastosuj” w filtrach.
Jasne warianty `--primary-button-bg` i `--primary-button-hover-bg` są tłem
m.in. liczników, podglądów i elementów zaznaczenia. Potwierdzenia usuwania
w `showConfirmModal` używają czerwonego tła z `--error-color`. Zapis zadania
zachowuje własne kolory stanów `saved` i `error`.

Przyciski drugorzędne `.btn-secondary`, `.btn-cancel` i `.tasks-btn-cancel`
korzystają w `buttons.css` z szarego tła `--system-interaction-soft` po najechaniu
i przy fokusie klawiatury. Obramowanie zachowuje zwykły kolor i grubość, bez
przyciemnienia. Dotyczy to m.in. „Oznacz wszystkie jako przeczytane”, „Pokaż starsze”
oraz „Anuluj” w modalach. Przyciski wyłączone nie otrzymują podświetlenia.
Okna potwierdzania usuwania również korzystają z tego wspólnego stylu „Anuluj”,
bez lokalnego nadpisania tła i obramowania w `tasks.css`.

Interakcja myszą nie dodaje zewnętrznego obrysu ani poświaty. Klawiatura
korzysta natomiast ze wspólnego wskaźnika `:focus-visible` w `style.css`:
wewnętrzny obrys 2px, uwzględniający skalę UI. Obrys ma kolor akcentu
na jasnych kontrolkach i kolor `--text-inverse` na pełnym błękitnym tle.
Ujemny offset utrzymuje go wewnątrz kontrolki, również przy przewijanych
tabelach i zakładkach. Checkboxy i radio mają obrys odsunięty o 2px na zewnątrz,
aby był widoczny także na błękitnym zaznaczeniu i stanie pośrednim.
W trybie wymuszonych kolorów używa systemowego
`Highlight`. Dotyczy to także uwierzytelniania, formularzy i okien.
Pola tekstowe, liczbowe, daty i `textarea`, w tym wyszukiwarki list wyboru,
nie otrzymują tego obrysu w zwykłym trybie kolorów. Zachowują dotychczasowe
obramowania, kolory błędów i fokus. Przyciski potwierdzenia, anulowania
i zamknięcia w `.confirm-modal` również nie otrzymują obrysu w kolorze akcentu;
zachowują dotychczasowe tła interakcji i obsługę klawiatury.
Potwierdzenia zbudowane przez wspólny `Modal` stosują w tym celu klasę
`app-confirmation-modal`, m.in. zmiany dostępu i usuwanie konfiguracji Przestrzeni.
Pozostałe przyciski, opcje, checkboxy i radio nadal używają wskaźnika klawiatury.
Nie wyłączaj fokusu pozostałych kontrolek i nie dodawaj lokalnej poświaty;
tokeny cieni `--focus-ring` i `--checkbox-focus-ring` nadal mają wartość `none`.
Zwykłe obramowania i geometria kontrolek pozostają bez zmian.

### Tabele i formularze Dysku

Nawigacja główna i ulubione używają nazwy „Dysk” oraz ikony Lucide o nazwie aplikacji `hard-drive`.
Indeks nosi tytuł „Dyski”, tworzenie — „Nowy dysk”, edycja — „Ustawienia dysku”.
Każdy dysk zawiera własne foldery i pliki. Zdjęcia referencyjne ilustrują tę
organizację i układy lista/kafelki; wygląd zachowuje tokeny oraz komponenty Ancore.

Adresy Dysku i Dokumentów obsługują `display=list|grid`. Serwer renderuje
jeden układ. Kafelki tworzą semantyczną
listę w `documents-grid`, z ikoną, nazwą do dwóch linii, pełnym tekstem w linku
i metadanymi. Układy dotyczą zawartości dysków
i Dokumentów. Wspólny komponent
`documents-card` zachowuje proporcje kwadratu (`aspect-ratio: 1`). Pole podglądu
wypełnia dostępną wysokość, z minimum 100 px. Ikony plików oraz pustych
i pełnych folderów mają wspólny rozmiar 80 × 80 px oraz 72 × 72 px
do szerokości ekranu 767 px. Ikony są wyśrodkowane na białej powierzchni
kafelka.
W ciasnych kolumnach zawartość kafelka można przewinąć w obrębie kwadratu.
Siatka dopasowuje liczbę kolumn do miejsca z minimalną szerokością kolumny
248px (lub całą dostępną szerokością, gdy jest węższa), również na telefonie.
Kafelek zajmuje całą szerokość kolumny, więc odstępy między kafelkami wynikają
wyłącznie z `gap`: 16px w obu kierunkach, a na ekranach do 767px — 12px.
Dotyczy folderów, plików i Dokumentów.
Stopka kafelka pokazuje datę, bez przycisku menu i jego akcji.
Kafelki używają tokenów powierzchni, ramek i fontów Ancore. Pasek Dysków nie zawiera
przycisku „Zarządzaj tabelą”; listy plików pokazują wszystkie kolumny,
także przy zapisanych wcześniej preferencjach ich ukrywania. „Nowy folder” używa
istniejącego drugorzędnego przycisku w pasku, obok „Prześlij pliki”. Wyszukiwanie ma widoczny
opis zakresu obejmującego podfoldery i akcję czyszczenia pustych wyników.

`documents.css` zachowuje semantyczne tabele plików, dopasowane do
katalogu projektów: tekst 13px, nagłówki 35px, wiersze plików minimum 36px, białe tło,
delikatne podziały poziome i pionowe z tokenu `--tasks-directory-column-separator` oraz szare
podświetlenie hover/focus. Wiersze plików mogą być wyższe, aby pomieścić
drugą linię z lokalizacją. Lista nie wyświetla pod nazwą etykiety „Folder” ani
typu pliku (np. „PDF”, „JPEG”); bez lokalizacji nie tworzy drugiej linii.
Tabela plików i folderów Dysku (`documents-main`) zaczyna się od kolumny
zaznaczenia `app-table-control`. Checkbox nagłówka wybiera wczytane wiersze.
Wybór pokazuje „Zaznaczono (n)” po lewej oraz „Edytuj” i „Usuń” po prawej.
Przyciski włączają się dla jednej pozycji poza koszem, jeśli użytkownik może
ją zmienić. Filtry, sortowanie i wyszukiwarka są wtedy ukryte.
Odznaczenie przywraca te kontrolki z zachowanymi wartościami, tak jak w Dokumentach.
Edycja otwiera istniejący formularz pliku lub folderu. Usunięcie wymaga potwierdzenia.
Komórka nazwy zaczyna się od ikony pliku lub folderu. Odnośniki nazw otwierają
pozycje i działają obok istniejącej obsługi przeciągania. W zbiorczym widoku gwiazdek folder
pokazuje nazwę dysku jako link, tak jak lokalizacja pliku.
Pusty stan gwiazdek obejmuje pliki i foldery.
Pusty stan zachowuje własne wyśrodkowanie i padding. Nazwy mają
ellipsis; pełna nazwa pozostaje w tekście linku i jego `title`. Ikony nie mają
ozdobnych ramek. Foldery na listach i kafelkach Dysku używają
wspólnego include'a `documents/includes/folder_icon.html` z parametrem `has_files`.
React i Django rysują foldery z tych samych lokalnych masek SVG
inspirowanych Eksploratorem Windows. Pusty folder ma zamknięty przód,
a folder z plikami jest otwarty i pokazuje kartki. Oba warianty bazują
na zapisanym kolorze folderu (domyślnie `#ffd855`).
Stan uwzględnia aktywne pliki w podfolderach,
również dokumenty 0 B; pomija kosz. Same puste podfoldery nie zmieniają ikony.
Wspólny `folder_stats.py` ustala obecność plików niezależnie od ich rozmiaru
i aktualnych filtrów listy, w zakresie właściciela, Workspace oraz dysku.
Wspólna właściwość modeli `icon_variant` wybiera ilustrację pliku według
formatu lub natywnego typu dokumentu. Ilustracje inspirowane Eksploratorem
Windows łączą sylwetkę pliku z kolorowym oznaczeniem typu. Dokument jest
niebieski, arkusz zielony, prezentacja pomarańczowa, a PDF czerwony.
Obrazy, archiwa, audio, wideo, kod, tekst i tablice mają własne oznaczenia.
Nieznany format używa neutralnej kartki. React i Django przypisują te same
lokalne SVG przez `documents.css`, także bez JavaScriptu. Katalog plików
i skróty tworzenia współdzielą ilustracje dostępnych formatów.
Ikony są dekoracyjne, z `aria-hidden`. Występują na listach, kafelkach,
w ostatnio używanych, formularzu danych, zastępczym widoku podglądu oraz
przy przeciąganiu.
Ikony plików w tabelach Dysku i Dokumentów oraz folderów Dysku mają 32×32px w polu 32×32px.
Dyski w prawym panelu mają ilustrację srebrnej obudowy inspirowaną
Eksploratorem Windows. Maska na przedniej ściance używa koloru zapisanego
dysku (domyślnie `#4285d4`). React i pierwszy render Django używają tych
samych lokalnych SVG w polu 30 × 30 px, również na telefonie. Podgląd koloru,
nawigacja i globalne wyszukiwanie używają symbolu `hard-drive`.

W formularzu tworzenia dysku „Nazwa” i „Widoczność” są w pierwszym wierszu.
Nazwa zajmuje szerszą lewą część, a widoczność jest po prawej. Na wąskim
ekranie oba pola są jedno pod drugim. Opis i kolor są poniżej.
Wspólny wybór „Widoczność” ma ikonę kłódki dla „Prywatny — wybrane osoby”
i ikonę Workspace dla „Cały Workspace”. W trybie prywatnym pojawia się
opcjonalny wybór osób. W ustawieniach dysku te same pola dostępu są widoczne
dla twórcy dysku lub właściciela Workspace w przypadku dysku bez twórcy.
Formularz tworzenia korzysta ze standardowego okna i wspólnego
`app-form-heading`, a pole koloru zajmuje w nim pełny wiersz. Na stronie
ustawień podgląd i wybór koloru zajmują miejsce awatara z ustawień
Przestrzeni. React i Django stosują ten sam układ pól.
Tworzenie oraz edycja folderów Dysku zawierają nazwę i kolor.
Przycisk ołówka ma etykietę „Edytuj folder”. Wspólny include
`documents/includes/color_field.html` używa natywnego pola `type="color"`
z własną klasą `documents-color-input`, podglądu ikony 64×64px
i przycisku „Domyślny”. Wybrany kolor widać od razu w podglądzie; zapis
aktualizuje listy i kafelki folderów oraz panel dysków. Formularz zachowuje kolor
przy błędzie nazwy. `documents.js` obsługuje pole przez delegację zdarzeń
i `AbortController`, także po `ancore:content-loaded` i otwarciu modala.
Nazwy pozostają widoczne niezależnie od koloru.
Nie udostępnia wyboru zdjęcia ani kadrowania. Wcześniej zapisane zdjęcia
nie są wyświetlane; panel dysków zawsze używa wspólnej ikony.

Indeks „Dyski” pokazuje w głównej części semantyczną tabelę `app-data-table`
z licznikiem oraz kolumnami „Dysk”, „Zmodyfikowano” i „Opis”. Nazwa i kolorowa
ikona tworzą link do zawartości dysku. Tabela korzysta z tych samych stylów
wierszy i nagłówków co katalog Przestrzeni. Na wąskim ekranie przewija się
poziomo we własnym obszarze. „Pokaż więcej” doładowuje po 20 dysków.
Pole w pierwszej kolumnie zaznacza dysk, a pole w nagłówku przełącza
zaznaczenie wszystkich wczytanych dysków. Przy częściowym zaznaczeniu pole
w nagłówku wskazuje stan mieszany. Bez zaznaczenia pasek pokazuje „Dyski (n)”
oraz „Filtruj”, „Sortuj” i wyszukiwarkę. Kontrolki dotyczą tabeli w głównej
części ekranu. Po zaznaczeniu tabela przełącza pasek na „Zaznaczono (n)”
i ukrywa kontrolki wyszukiwania, filtrowania i sortowania. Po prawej
„Edytuj” i „Usuń” włączają się przy wyborze jednego samodzielnego dysku
z prawem do zarządzania. „Edytuj” otwiera pełną stronę w centrum Ustawień. Usunięcie pustego
dysku wymaga potwierdzenia. Dla dysku Przestrzeni
pasek wyjaśnia powiązanie, wyłącza „Usuń”, a osobie z prawem zarządzania
udostępnia „Edytuj” prowadzące do ustawień Przestrzeni. Zaznaczenie pozostaje
po doładowaniu wierszy.
Nagłówek udostępnia „Nowy dysk” zgodnie z uprawnieniami.
Przycisk „Wybierz dysk” w nagłówku otwiera prawy panel przez `openRightSidebar`, również
na telefonie i po zwinięciu panelu. Pierwszy render używa tego samego wzorca
oraz `data-document-open-sidebar` w adapterze JS.
Pusty Workspace pokazuje „Utwórz pierwszy dysk” z ilustracją dysku i folderu
we wspólnym `EmptyState` w wariancie `drives`. Pusty wynik wyszukiwania
lub filtrowania pokazuje „Brak pasujących dysków”.

Pasek zawartości dysku, folderu i zbiorczych widoków plików zawiera filtry,
sortowanie i wyszukiwarkę. Nazwa dysku lub folderu jest w ścieżce nawigacyjnej
nad paskiem. Wyniki korzystają z „Pokaż więcej”.
Lista folderów i plików pokazuje „Nazwa”, „Zmodyfikowano” i „Rozmiar”,
bez kolumny tagów i menu w nazwie. Minimalna szerokość tabeli wynosi 690px;
węższy obszar zachowuje kolumny przez przewijanie poziome.
Rozmiar folderu sumuje aktywne pliki w podfolderach w zakresie właściciela
oraz Workspace. W koszu data usunięcia pozostaje w `title` komórki daty.
Foldery pokazują datę utworzenia, ponieważ model nie zapisuje daty modyfikacji.

W module Dysk listę dysków renderuje wspólny prawy panel aplikacji.
Jest dostępna na stronie wszystkich dysków, w listach/kafelkach plików,
wewnątrz dysku i folderu oraz w widokach ostatnich plików, gwiazdek i kosza.
Zastępuje tam kalendarz i „Plan na dziś”; nie tworzy drugiego panelu w treści.
Panel ma białe tło `--bg-main`, nagłówek „Dyski”, dodawanie dysku (zgodnie
z uprawnieniami) oraz autoryzowaną listę Workspace. Pierwsza pozycja
„Wszystkie dyski” prowadzi do indeksu z tabelą i jest na nim wyróżniona.
Licznik i doładowanie obejmują pozycje poszczególnych dysków.
Aktywny dysk jest wyróżniony także w podfolderze. Lista doładowuje się po 20
przez „Pokaż więcej”, niezależnie od tabeli i jej zaznaczeń; wejście do
późniejszego dysku odsłania część listy obejmującą jego aktywny wiersz.
Pusty panel pokazuje „Brak dysków w tym Workspace.”, a błąd doładowania
zachowuje dotychczasowe wyniki i umożliwia ponowienie.
Panel Dysków używa `RightSidebarNavigation`
z `shared/RightSidebarContent`. Pierwszy render korzysta ze wspólnego
szablonu [`right_sidebar_navigation.html`](../backend/core/templates/core/includes/right_sidebar_navigation.html).
Reguły `.app-sidebar-navigation` w `layout/panels.css` zapewniają stały
nagłówek, przewijaną listę i wiersze o minimalnej wysokości 40px.
Pole ikony ma 30×30px i odstęp 10px od nazwy. W panelu Dysków wariant
`app-sidebar-navigation__icon--large` wypełnia pole ikoną dysku w zapisanym
kolorze. Długie nazwy mają wielokropek i pełny tekst w `title`.
Zwijanie, zapamiętana szerokość i szuflada do 1100px korzystają ze wspólnej
powłoki i uchwytu przy krawędzi panelu. Lokalny przełącznik w toolbarze, własne tło
szuflady i preferencja `ancore:documents:sidebar-collapsed:v1` nie są używane.
Przeciąganie plików/folderów na dysk zachowuje istniejący mechanizm
przenoszenia i kontrolę uprawnień również po przeniesieniu panelu.
Panel dysków używa `tasks-rail-link`, a akcje ikonowe `tasks-icon-button`.
Formularze korzystają z `form-input`, `tasks-inline-input`,
`form-select`/`tasks-inline-select` oraz
`tasks-modal__errors`. Lokalne reguły odpowiadają za układ modułu i upload;
wspólne komponenty za kontrolki, stany interakcji i powłokę okna.

Przeciąganie w Dysku i Dokumentach inicjalizuje `initDocumentDragDrop` w
`documents.js`, również po `ancore:content-loaded`; poprzednie listenery usuwa
wspólny `AbortController`. Kafelki i wiersze aktywnych plików/folderów Dysku
mają `data-document-drag`, a miejsca docelowe `data-document-drop` (`folder:<pk>`
lub `library:<pk>`). W Dokumentach pozostaje wyłącznie upload do katalogu
(`root`), bez przeciągania wierszy i kafelków między lokalizacjami. Prawidłowy cel podświetla się kolorem akcentu
z przerywanym obrysem; komunikat `role=status` podaje nazwę miejsca docelowego.
Podczas przenoszenia elementu przy kursorze podąża nieprzezroczysta karta
`documents-drag-preview` (320px): własna ikona pliku/folderu, nazwa do trzech
linii, typ i rozmiar oraz wskazany cel. Zastępuje natywną miniaturę linku;
nie zawiera adresu URL. Nie przechwytuje wskaźnika, uwzględnia skalę UI
i mieści się w oknie. Źródło przygasa, a ikona folderu docelowego lekko się unosi.
Po upuszczeniu karta pokazuje „Przenoszenie…”; dopiero po zapisie animuje się
w stronę celu (180ms), przed odświeżeniem listy. Ustawienie
`prefers-reduced-motion` wyłącza animacje. Escape, błąd, opuszczenie okna
i podmiana treści sprzątają podgląd oraz wyróżnienia.
Upuszczenie plików w katalogu otwiera i wysyła standardowy formularz uploadu;
błąd pozostawia pliki w oknie. Upuszczenie w otwartym formularzu zastępuje
bieżący wybór plików, a zapis odbywa się jego przyciskiem.
Kosz nie udostępnia przeciągania. Usunięte menu nie udostępnia już
formularza „Przenieś”; nie dodano innego wejścia w wierszu.

Filtry Dysku używają panelu `tasks-project-filter-builder` i wspólnych
szablonów warunków tekstowych oraz wyboru wartości. Lista pól i aktywne warunki
pochodzą z `backend/documents/query.py`; obsługę wyszukiwania, czyszczenia i nawigacji
zapewnia `tasks.js`. Panel sortowania
[directory_sort_builder.html](../backend/tasks/templates/tasks/includes/directory_sort_builder.html)
jest wspólny dla Dysku i Wszystkich projektów: wyszukiwanie pola,
wybór kierunku i zaznaczenie aktualnego ustawienia. Dysk, folder i widok
stanowią kontekst nawigacji; przycisk „Wyczyść” w panelu filtrów ich nie usuwa.

### Katalog i edytor Dokumentów

Pliki DOCX/XLSX/PPTX/PDF w Dysku używają tej samej powłoki pełnego edytora
`documents/office/suite.html` co Dokumenty. Linki nazwy i kafelka otwierają
osobną kartę (`target="_blank"`, `rel="noopener"`), podobnie jak wyniki wyszukiwania.
„Wróć do dysku” prowadzi do folderu pliku. Pozostałe formaty zachowują
modal podglądu. Dla starszych formatów biurowych wspólna akcja „Otwórz kopię
w pełnym edytorze” tworzy kopię w tym samym dysku i otwiera nową kartę.

Pasek pełnego edytora (`office-suite-topbar`) ma jeden wiersz i wysokość
40px (`--control-height` + 8px) także na telefonie. Kontrolki i ikona
zachowują 32px wysokości. Pasek pokazuje wyłącznie strzałkę
powrotu `tasks-issue-close`, wspólną ikonę typu pliku oraz nazwę.
Nie zawiera separatora, rozszerzenia, statusu, ołówka, potwierdzenia ani
przycisków pobierania, zapisu i menu. Długa nazwa ma ellipsis; pełna pozostaje
w tekście oraz `title`. Układ obejmuje Dokumenty, Dysk, tablicę i stan
niedostępnego edytora; katalogi oraz starszy edytor zachowują swoje układy.

Podświetlenie nazwy (`office-suite-title-button`) ma standardowe zaokrąglenie
6px (`--dropdown-control-radius`) i szare tło `--system-interaction-soft`,
spójne z kontrolkami aplikacji. Kliknięcie nazwy, Enter lub Spacja odsłania
płaskie pole `form-input` z cienkim podkreśleniem. Enter i opuszczenie pola
zapisują nazwę; Escape przywraca ostatnią zapisaną wartość i fokus nazwy.
Pusta nazwa lub błąd zapisu pozostawiają tekst do poprawienia i pokazują
alert pod paskiem. Zapis blokuje ponowne wysłanie, aktualizuje tytuł karty
bez przeładowania iframe i nie wpływa na treść dokumentu.
Gość Workspace widzi nazwę jako zwykły tekst `office-suite-title-text`,
bez przycisku, pola edycji i instrukcji zapisu. Wariant zachowuje wymiary,
odstępy i wielokropek nazwy, bez hover ani dodatkowego punktu fokusu.
Dotyczy Reacta oraz pierwszego renderu Django w Dokumentach i Dysku.

Statusy nazwy i dokumentu pozostają w regionach `role=status` ukrytych
wizualnie przez `u-sr-only`. Automatyczny zapis ONLYOFFICE i tablicy działa
bez przycisku w powłoce. Błędy pozostają widoczne pod paskiem; błędy zapisu
udostępniają tam „Ponów zapis”. Pobieranie i ręczny zapis są dostępne wewnątrz
edytora, a historia i dane pliku w katalogu. W stanie niedostępnego edytora
akcje pobierania i powrotu znajdują się w treści komunikatu.
`office-suite.js` inicjalizuje obsługę także na `ancore:content-loaded`,
z istniejącą ochroną przed duplikacją. Nie zależy od usuniętych kontrolek.

Osobna pozycja „Dokumenty” używa ikony `file-text`. Katalog w
`documents/office/index.html` zachowuje paski `tasks-topbar`/`tasks-filterbar`,
tabelę projektów i kafelki Dysku. Pasek narzędzi Dokumentów i Dysku zawiera
filtry, sortowanie i wyszukiwarkę. Adresy obu modułów obsługują parametry
`view` i `display`.
Upload używa tego samego `documents/form.html` oraz obsługi fokusu, Escape
i błędów w `documents.js`. Wariant uploadu `office_upload` wyświetla wyłącznie
formaty dokumentów.

Upload w Dokumentach i Dysku pokazuje pod polem wyboru listę nazw oraz rozmiarów
wybranych plików, opartą na wspólnych klasach `file-list`, `file-item` i `file-details`.
Wariant `documents-upload-files` zawija długie nazwy i ukrywa pustą listę.
Lista odzwierciedla bieżący wybór oraz przeciągnięte pliki; nazwy są zwykłym tekstem.
`documents.js` odtwarza ją z zachowanego pola plikowego po błędzie walidacji
i przy inicjalizacji po `ancore:content-loaded`, bez powielania listenerów.

Lista Dokumentów używa komponentu `tasks-directory-sheet tasks-project-sheet`
z katalogu „Projekty”, z wariantem `office-document-sheet` w `office.css`.
Wiersze mają 35px wysokości; nagłówki z ikonami, tekst, separatory, błękitne
podświetlenie oraz pasek przy lewej krawędzi po najechaniu pochodzą ze wspólnego CSS.
Pierwsza kolumna 40px zawiera stale widoczne checkboxy w wariancie
`tasks-project-sheet--selectable`, tak jak lista Dysków. Wspólna obsługa
`data-document-selection` w `documents.js` zaznacza pojedyncze wiersze lub
wszystkie wczytane wiersze, pokazuje częściowy wybór w nagłówku i podświetla wiersze.
Cała kolumna wyboru jest klikalna. Działa również w koszu i po częściowej
nawigacji. React zachowuje wybór podczas doładowania; filtr, sortowanie
lub pełne przeładowanie zaczynają nowy wybór.
Po kolumnie wyboru występuje nazwa z kolorową ikoną pliku 32×32px.
Dokumenty mają jeden płaski katalog, bez folderów i ścieżki lokalizacji.
Link nazwy otwiera dokument. Zaznaczenie jednego aktywnego dokumentu
przez osobę z prawem zapisu ukrywa filtrowanie, sortowanie i wyszukiwarkę.
Pasek pokazuje licznik „Zaznaczono (1)” po lewej oraz „Edytuj” i „Usuń”
po prawej. Po odznaczeniu wracają kontrolki z zachowanymi
ustawieniami. „Edytuj” otwiera okno „Dane dokumentu” lub edytor
starszego dokumentu tekstowego. „Usuń” wymaga potwierdzenia przeniesienia
do kosza. Działania są dostępne w widoku listy w React i szablonie Django.
Pusty widok gwiazdek dotyczy dokumentów.
Pusty stan zachowuje własne odstępy i wyśrodkowanie.
Lista pokazuje trzy kolumny danych: „Nazwa”, „Zmodyfikowano” i „Rozmiar”.
Nazwa wypełnia wolne miejsce, długi tekst ma wielokropek i pełną treść w `title`.
Data ma 176px, rozmiar 120px z wyrównaniem do prawej. Minimalna szerokość
wynosi 616px; na telefonie wszystkie kolumny pozostają w przewijanym obszarze.
Wariant ma `data-directory-resize="false"` i semantykę ARIA tabeli, wierszy oraz
komórek. Pusty stan nie renderuje nagłówków i mieści się w szerokości ekranu.
Tagi nie są dostępne w kafelkach, filtrach, oknie „Dane dokumentu” ani
starszym edytorze tekstu. Aktywne filtry pozostałych pól mają nad listą akcję
czyszczenia i pozostają przy wyszukiwaniu, sortowaniu, doładowaniu i zmianie
układu oraz akcjach gwiazdki/kosza.

Siatki kafelków w obu katalogach mają wspólny odstęp boczny
(`--documents-index-padding-x` na `.documents-page`). Nagłówki tabel plików Dysku
są tekstowe, bez ikon. Lista Dokumentów nie pokazuje historycznej lokalizacji w folderach.
Kafelki Dokumentów mają tę samą powierzchnię podglądu,
nazwę, metadane i stopkę co pliki Dysku oraz własny przewijany kontener.
Dokumenty używają wspólnego z Dyskiem include'a `documents/filter_sort.html`:
przycisku „Filtruj” z licznikiem, wyszukiwaniem pól, warunkami tekstowymi,
wyborem wartości oraz etykietami aktywnych filtrów z usuwaniem. Wariant
przyjmuje `filter_title`, `filter_heading` i `sort_title`, aby zachować nazwy
modułu. Sortowanie używa `directory_sort_builder.html` z wyszukiwaniem pól,
kierunkiem rosnąco/malejąco i aktualnym ustawieniem w przycisku, identycznie
jak w Dysku. Pusty wynik filtrów ma akcję czyszczenia.
Pod wynikami znajduje się wspólny pasek „Pokaż więcej”, po 20 pozycji.
React zachowuje wyszukiwanie z opóźnieniem i Enter, układ oraz widok.
Układ należy do adresu formularza wyszukiwania, a nie do zbioru
czyszczonych filtrów. Filtry i sortowanie rozpoczynają okno od pierwszych
20 pozycji; doładowanie zachowuje bieżące filtry i zaznaczenia. Na telefonie
wiele akcji nagłówka zawija się do kolejnych rzędów we wspólnym wariancie
Dysku i Dokumentów; tabela zachowuje własne przewijanie poziome.

Starszy edytor tekstu jest pełnym ekranem z nazwą, paskiem formatowania,
powierzchnią dokumentu oraz jawnym zapisem. `office.css` dodaje wyłącznie układ
tej części; kontrolki i kolory pochodzą ze wspólnych komponentów. Szerokości
dropdownów określa także na wrapperach `AncoreCustomSelect`. Przyciski na telefonie
zawijają się do szerokości paska. Lokalne reguły dla pogrubienia/kursywy w treści
autora celowo nadpisują globalną wagę 400; nie zmieniają typografii nawigacji.
Status zapisu używa `role=status`, błędy `role=alert`, a pole treści jest opisanym
`contenteditable` z rolą wielowierszowego pola tekstowego. Pobieranie niezapisanych
zmian jest blokowane komunikatem z prośbą o zapis.

Nowe pliki mają wspólny ekran `office/suite.html`: pasek Ancore z nazwą,
formatem, metadanymi, pobraniem i statusem zapisu oraz iframe pełnego edytora.
Pliki ONLYOFFICE i tablice BOARD otwierają ten ekran w osobnej karcie (`target="_blank"`,
`rel="noopener"`), również z globalnego wyszukiwania. Wariant
`office-editor-window` rozszerza `core/base.html`, pomija blok `app_navigation`
i wykorzystuje pełną szerokość bez bocznego menu i skalowania iframe.
Tworzenie pliku rezerwuje kartę podczas zatwierdzenia modalu, a po zapisie
odświeża katalog w pierwotnej karcie. Błąd zamyka pustą kartę; blokada okien
pokazuje odnośnik do utworzonego pliku. Ten sam mechanizm obejmuje tablice.
ONLYOFFICE zachowuje własny polski interfejs, Excalidraw jest izolowany od
CSS aplikacji i używa turkusowego akcentu. Tablica nie pokazuje hamburgera
ani jego menu: pusty `MainMenu` oraz lokalny selektor
`#board-root .excalidraw .main-menu-trigger` usuwają tę kontrolkę bez zmian
w kodzie vendora. Zapis automatyczny i Ctrl/⌘+S pozostają aktywne.
Główna część katalogu pokazuje tytuł, pasek narzędzi i wyniki z „Pokaż więcej”.
W prawym panelu „Tworzenie dokumentów” zastępuje mini kalendarz i „Plan na dziś”.
Sekcja `office-quick-create` pokazuje sześć typów plików (dokument, arkusz
kalkulacyjny, prezentację, PDF, formularz PDF i tablicę) oraz „Prześlij dokumenty”.
Kompaktowe kafelki `office-create-card` układają się w przewijaną kolumnę.
Korzystają z powierzchni `documents-card` i lokalnych ilustracji SVG
inspirowanych ikonami typów plików Eksploratora Windows. PDF i formularz
PDF mają odrębne oznaczenia. Kompaktowe ikony mają 30 × 30 px w React
i w pierwszym renderze Django. Dodawanie i przesyłanie używają Lucide.
Uchwyt przy krawędzi otwiera ten sam
panel po zwinięciu i w mobilnej szufladzie. Skróty działają także w pustym
katalogu, wynikach wyszukiwania i widoku kafelków.
Pod skrótami sekcja „Ostatnio używane” pokazuje do 10 plików używanych przez
bieżące konto w aktywnym Workspace, od najnowszego użycia. Wiersz z nazwą i ikoną
pliku otwiera jego podgląd lub edytor tak samo jak w katalogu. Przy braku historii
sekcja pokazuje stan pusty. Gość widzi tylko tę sekcję, a w koszu katalog zajmuje
również miejsce prawego panelu.
Bez JavaScriptu przy szerokości do 1100px ten sam panel pojawia się nad katalogiem,
a odnośniki prowadzą bezpośrednio do formularzy i plików.
Kliknięcie kafelka otwiera wspólny modal z wybranym typem lub formularz przesyłania
w bieżącym Workspace. Przy tworzeniu fokus trafia do nazwy, a po błędzie do
pierwszego nieprawidłowego pola. Zamknięcie okna przywraca fokus skrótowi.
Typ nadal można zmienić w formularzu, a zapis otwiera edytor w osobnej karcie.
`office-suite.js` inicjalizuje ekran także po `ancore:content-loaded`;
`data-app-full-navigation` wymusza bezpieczne opuszczanie aktywnych edytorów.
Tekstowy Dokument Ancore otwierany przez gościa ma tytuł „Podgląd dokumentu”,
nieedytowalną nazwę i treść oraz status „Dostęp tylko do odczytu”. Brakuje
przycisku zapisu, narzędzi formatowania i konwersji; Ctrl/⌘+S nie zapisuje.
Pobranie DOCX pozostaje dostępne. Treść HTML przechodzi przez `clean_content`,
również w pierwszym renderze Django. Wyjątek odczytu tekstu nie odblokowuje
formularzy tworzenia ani metadanych plików; serwer odrzuca zapis także przez API.
Obecność gościa nie wyłącza edycji pozostałym uprawnionym osobom.

Statusy zapisu są potwierdzane przez serwer. Tablica przy błędzie zachowuje
scenę; usunięte menu nie udostępnia już pobrania jej kopii. Iframe zachowuje
adapter zapisu/pobrania i przyjmuje wyłącznie komunikaty z okna rodzica
tego samego originu.

Listy i kafelki Dysków, plików, folderów oraz Dokumentów nie renderują
hamburgerów ani powiązanych paneli menu. Tabele Dysków i Dokumentów nie
rezerwują ich kolumn. Puste stany nadal ukrywają nagłówki. Nie przeniesiono
usuniętych akcji w inne miejsce; istniejące endpointy i ich kontrola dostępu
pozostają niezależne od widocznych kontrolek. Ekran historii wersji jest wycofany.

### Dashboard bieżącego Workspace

`dashboard/home.html` rozszerza `dashboard/pulpits/detail.html`, a przez niego
wspólną powłokę `core/base.html`. Strona główna i `/dashboards/default/` używają
tych samych nagłówków, siatki, pustych stanów, CSS i `pulpits.js` co nowe pulpity.
„Edytuj pulpit” prowadzi do wspólnego edytora z menu „Gadżety i układ”
i „Ustawienia”. Pierwsze wejście pokazuje jeden „Postęp pracy”; kolejne odczytują
zapisany układ i gadżety. Przegląd nie pokazuje kontrolek zmiany gadżetów.
Nazwa i opis są edytowalne, a osobista pozycja „Pulpit domyślny” pozostaje w menu.
Nie ma akcji „Usuń pulpit” dla rekordów domyślnych. Menu usuwania pojedynczych
gadżetów jest usunięte; backend zachowuje możliwość zapisu pustego układu.
Wspólne odstępy, tokeny, responsywność, modale i częściowa nawigacja pozostają
takie jak w systemie Pulpitów opisanym w rozdziale 15.

## 6. Modale

„Nowe zadanie” otwiera się z pustymi polami „Projekt” i „Grupa”, również
na ekranie konkretnego projektu lub grupy i po ponownym otwarciu.
Wybór projektu nie wybiera automatycznie pierwszej grupy. Opcje „Brak projektu”
i „Brak grupy” pozwalają wyczyścić wybór; usunięcie projektu zeruje też grupę.
Zapis obu pustych pól kieruje do „Zadań nieprzydzielonych”, także w pustym Workspace.
Wybrany projekt wymaga wskazania jego grupy; błąd zachowuje tytuł i wybrane pola.
Wariant `data-allow-unassigned` dotyczy wyłącznie formularza Zadań; Kanban
zachowuje istniejący wybór przestrzeni i tablicy.

Zakładka „Główna” szczegółów zadania i podzadania nie pokazuje „Powodu blokady”,
dawnych kontrolek „Czasu pracy”, „Szacowanego czasu” ani bocznej „Historii statusu”. Modal tworzenia
zadania również nie zawiera powodu blokady ani szacowanego czasu; zachowuje
termin wykonania i przypomnienie. Edytor szablonów projektów nie
pokazuje pola szacowanego czasu ani kolumny „Czas (min)”. Zmiany statusu są nadal
widoczne w zakładce „Historia”.
Wspólne style czasu pracy i historii są nadal używane przez Kanban.

Zakładki „Główna”, „Podzadania”, „Dziennik pracy”, „Udostępnienia” i „Historia”
znajdują się w nagłówku głównej treści zadania. Panel właściwości zajmuje
prawy pasek wspólnej powłoki, obok nagłówka i treści. Pasek `notifications-tabs work-tabs` ma boczny odstęp
`--app-page-padding-x` i tekst 13,5px, tak jak w Przestrzeni. Wspólne style
obejmują linki widoków i przyciski zakładek; aktywny przycisk zachowuje
`aria-selected` i błękitne podkreślenie. Treść lewej kolumny bieżącego zadania
Przestrzeni ma od krawędzi strony odstęp `--app-page-padding-x` (15px), przez lokalny
`--tasks-issue-content-padding-x`, i całą pozostałą szerokość bez limitu 980px.
Treść zachowuje po 15px z obu stron na wszystkich szerokościach. Wyjątkiem
jest sekcja tematu i opisu (`tasks-issue-overview`), która ma po 50px wcięcia.
Po przeniesieniu właściwości do prawego paska `tasks-issue-main` ma jedną
kolumnę, więc czat, historia i pozostałe zakładki wypełniają główny obszar.
Dekoracyjne ikony z `AncoreIcons` oznaczają dokument
przy „Główna”, listę przy „Podzadania”, zegar przy „Dziennik pracy”, osoby
przy „Udostępnienia” i strzałkę historii przy „Historia”. Mają 18px i odstęp 8px
od etykiety, tak jak zakładki Przestrzeni; dziedziczą kolor tekstu. Pasek
zachowuje przewijanie poziome na telefonie i obsługę klawiatury.
Na wszystkich szerokościach tytuł w treści ma 24px, a opis i komunikat
„Brak opisu” mają 15px (`--font-size-lg`).
Pod paskiem zakładek jest wspólna dolna ramka nagłówka na całą szerokość.
Temat i opis (`tasks-issue-overview`) są widoczne tylko w „Głównej”,
przed załącznikami i czatem. „Dziennik pracy” zaczyna się od podsumowania
i listy wpisów, również przy bezpośrednim wejściu z `tab=work-log`.
Tytuł i opis są treścią do odczytu. Wspólny obszar `tasks-issue-primary-body` przewija zawartość wybranej
zakładki. Lista w „Historii” nie ma limitu wysokości ani własnego przewijania:
wypełnia dostępną wysokość treścią, a dłuższą historię przewija wspólny obszar
zakładki (na wąskich ekranach główny obszar szczegółów). Czat zachowuje własny
limit wysokości. Zapis wpisu czasu odświeża dane dziennika i historii.
Panel szczegółów jest wspólny dla wszystkich zakładek otwartego zadania.
`TaskPage` renderuje zapisane wartości przez `shared/RightSidebarContent` do
trwałego `#app-right-sidebar-content`, poza korzeniami strony i powłoki React.
Pierwszy render korzysta z bloku `right_sidebar` oraz
`spaces/task_sidebar.html`. Podczas montowania strony usuwana jest tylko
zawartość `[data-right-sidebar-fallback]`; portal jest usuwany razem z ekranem,
więc następna strona nie pokazuje danych poprzedniego zadania.

Panel ma obrys i promień wspólnego prawego paska, bez drugiej karty wewnątrz.
Panel ma szerokość 370px i własne przewijanie, a na wąskim ekranie otwiera
się jako szuflada. U góry panelu osoby z prawem edycji widzą przyciski
dozwolonych przejść, z ikonami i kolorami etapów docelowych. Wybranie przycisku
zapisuje status i aktualizuje bieżący „Etap zadania” oraz Historię.
Pozostałe właściwości są wyświetlane jako tekst i ikony. Numer zadania można kopiować.
Podzadania są dostępne przez zakładkę rodzica i istniejące okno edycji.

„Edytuj” jest działaniem w nagłówku szczegółów dostępnym dla osób z prawem
edycji. Otwiera pełną stronę z `PageHeader`, wspólnym układem pól i akcjami
„Zapisz” oraz „Anuluj” po prawej. Formularz wykorzystuje miejsce prawego panelu
i przechodzi do jednej kolumny na wąskim ekranie. Błędy są widoczne w formularzu
z wpisanymi danymi. Po zapisie lub anulowaniu wraca bieżąca zakładka szczegółów
zadania.

ARIA tablist/tab/tabpanel, strzałki, Home i End obsługują klawiaturę.
Wybrany widok jest zapisywany w parametrze `tab=subtasks`, `tab=work-log` lub `tab=history`, bez przeładowania.
„Podzadania” są dostępne dla zadania głównego, także przy pustej liście.
Panel pokazuje dotychczasowy licznik, sortowanie, usuwanie zaznaczonych
i modal dodawania oraz listę grupowaną według statusu. Lista i grupy statusów są
stale rozwinięte, bez przycisków zwijania; „Podzadania” z licznikiem to zwykły
nagłówek. Nie pokazuje tematu, opisu
ani czatu. Pusta lista wyświetla „Brak podzadań.”, a dodawanie pozostaje dostępne.
Zapis podzadania i błąd formularza pozostawiają wybraną zakładkę.
W bieżących Przestrzeniach podzadanie korzysta z okna edycji nad listą rodzica;
nie ma osobnego ekranu szczegółów ani własnego paska zakładek.

„Główna” zawiera wyłącznie komentarze w sekcji „Czat”, z dotychczasowym
formularzem i wzmiankami. Nie ma menu filtrowania aktywności. Zakładka
„Historia” pokazuje wyłącznie zdarzenia zadania, bez tematu, opisu ani formularza
komentarza. Ukrycie pól nie usuwa ich niezapisanych wartości; błąd walidacji
ukrytego pola przywraca „Główną”, aby umożliwić poprawę. Obie listy korzystają
z `task_activity_item.html` i pokazują najnowsze wpisy jako pierwsze; mają osobne
stany puste. Serwer rozdziela komentarze (`kind=comment`) od pozostałych zdarzeń,
a `prependTaskDetailActivityItems` kieruje nowe wpisy po zapisie zadania lub czasu
do odpowiedniej listy, również gdy zakładka jest ukryta. Dotyczy to zadań
oraz podzadań, pod zwykłymi i scoped adresami. Kanban zachowuje własną Aktywność.

`tasks-work-log` wykorzystuje wariant `tasks-work-log-sheet` wspólnej tabeli
katalogu projektów: wiersze 35px,
nagłówki z ikonami, separatory oraz błękitne podświetlenie z paskiem po lewej.
Cały dziennik korzysta z `tasks-issue-content`. Pasek narzędzi, tabela, pusty
stan i „Pokaż więcej” mają szerokość panelu. Osadzony pasek używa odstępów
zapewnianych przez panel. Tabela zachowuje poziome przewijanie kolumn.
Pierwsza kolumna 40px zawiera wspólne checkboxy katalogu projektów, zawsze
widoczne. Osoby z prawem edycji mogą zaznaczać wpisy. Checkbox w nagłówku
zaznacza lub odznacza wczytane wiersze i pokazuje
stan częściowego zaznaczenia. Kliknięcie pustego miejsca w kolumnie wyboru
również przełącza wpis. Zaznaczenie utrzymuje podświetlenie wiersza oraz
pozostaje po edycji i odświeżeniu fragmentu; usunięte i niewidoczne wpisy
wypadają z wyboru. Doładowanie zachowuje wybór; pełne przeładowanie zaczyna nowy wybór.
Delegacja w `task-work-log.js` obsługuje także nowe wiersze po zapisie i
ponowną inicjalizację, bez wpływu na checkboxy pozostałych modułów.
Bez zaznaczenia pasek pokazuje „Wpisy”, łączny czas i „Dodaj czas”.
Zaznaczenie przełącza go na licznik „Zaznaczono” i „Usuń”. „Edytuj” pojawia
się przy jednym wybranym wpisie. Usunięcie zaznaczonych wpisów wymaga potwierdzenia.
Autor korzysta ze wspólnego avatara katalogów. Wąskie ekrany zachowują wszystkie
kolumny w przewijanym poziomo obszarze, a opis wypełnia wolną szerokość.
Wariant ma `data-directory-resize="false"`: szerokości ustala CSS, a wspólny
mechanizm zmiany szerokości kolumn pomija tę tabelę także po ponownej inicjalizacji.
Suma minut i licznik wpisów obejmują także pozostałe strony. Długi opis ma
wielokropek i pełną treść w `title`; edytor pozwala przeczytać i zmienić całość.
Pusty stan pokazuje instrukcję dodania czasu. Modal `task-work-log-modal`
używa `tasks-modal app-modal-panel`, wspólnych pól, fokusu, Escape i stopki.
„Czas poświęcony” używa dwóch edytowalnych pól „Godziny” i „Minuty” we wspólnym
układzie `tasks-issue-time-spent` znanym z Kanbana. Edycja dat przelicza tę parę;
edycja godzin lub minut wylicza rozpoczęcie względem zakończenia, domyślnie
bierze bieżącą chwilę. Daty liczone są w Europe/Warsaw niezależnie od strefy
przeglądarki. Pola pozostają w jednym rzędzie także na telefonie. Dodawanie
i edycja rozpoczynają się z fokusem w godzinach. Ostatnia edytowana strona
określa kierunek obliczeń; nie ma dodatkowego przełącznika.
`task-work-log.js` obsługuje inicjalizację i `ancore:content-loaded`, sprząta
listenery i żądania, ustawia `inert` na tle i blokuje ponowny zapis oraz
zamknięcie w trakcie żądania. Błędy serwera pozostają w formularzu z wpisanymi
danymi. Zapis odświeża dziennik i Historię.

`modal-system.css` dostarcza wspólną powłokę Material Design 3 dla dużych
i małych okien, potwierdzeń, edycji profilu i kadrowania zdjęć. Powłoka odpowiada
za powierzchnię, przyciemnienie, szerokość, cień, nagłówek, stopkę, zamknięcie
i stan kontrolek. Moduł odpowiada za treść oraz specjalistyczne układy pól.

Duże formularze używają wariantu `app-modal-panel` na istniejącym elemencie
`tasks-modal` (lub `profile-edit-overlay` w profilu). Dotyczy tworzenia i edycji
projektów/przestrzeni, grup/tablic, tagów, zadań i podzadań, edytora szablonów
projektów, kontaktów/firm, wydarzeń, Workspace, profilu oraz formularzy Dysku
i Dokumentów. Wariant jest jawnie oznaczony w szablonach; nie wymaga nowej
inicjalizacji JS i działa również po częściowej nawigacji oraz błędach formularza.

Panel jest wyśrodkowany poziomo i pionowo względem całego ekranu, niezależnie od
szerokości i stanu menu bocznego. Na desktopie dopasowuje się do dostępnego
obszaru do 1200px, a kreator Przestrzeni ma limit 1080px. Wysokość dopasowuje
się do treści, z minimum 24px odstępu od góry
i dołu; dłuższy formularz przewija się wewnątrz okna. Odstępy po lewej
i prawej oraz od góry i dołu są równe. Panel jest pływającą kartą z pełnym
obramowaniem, rogami 28px i wspólnym cieniem okna. Nagłówek, przewijana treść
i stopka mają białe tło (`#ffffff`).
Na desktopie nagłówek ma co najmniej 68px i tytuł Funnel Display 20px/600.
Okrągły przycisk zamknięcia ma 40px. Stopka ma co najmniej 64px
i cienki separator. Zaokrąglone akcje po prawej zachowują
dotychczasową kolejność i znaczenie, w tym odrębny kolor działań usuwania.
Oba paski pozostają poza przewijaną treścią. Przycisk zamknięcia, akcje,
kontrolki, obsługa fokusu, Escape, list wyboru i zapisu korzystają
z dotychczasowych mechanizmów. Panel pojawia się i znika z krótkim pionowym
przesunięciem równym `--app-panel-viewport-gap` w 320ms, z łagodnym wyhamowaniem
i zmianą przyciemnienia tła. CSS używa
`@starting-style` oraz dyskretnego przejścia `display`, więc usunięcie
`is-open`/`active` pozostawia okno widoczne do końca animacji. Szybkie ponowne
otwarcie odwraca ruch bez opóźnionych callbacków. W Dysku i Dokumentach
usunięcie formularza z DOM czeka na zakończenie animacji samej powłoki;
w tym czasie ponowne zamknięcie, zapis i otwarcie są blokowane, a nawigacja
przerywa oczekiwanie na sprzątanie starego ekranu. Potwierdzenia i podglądy
plików zachowują własne zachowanie. `prefers-reduced-motion` wyłącza ruch
i oczekiwanie; starsze przeglądarki bez dyskretnych przejść mają animację
otwierania oraz natychmiastowe zamknięcie.

Formularze tworzenia i edycji korzystają ze wspólnego układu `app-form-layout`
w `modal-system.css`. Pierwszy wiersz `app-form-heading` zawiera nazwę/tytuł
oraz widoczność po prawej, jeżeli formularz udostępnia to pole. Bez widoczności
nazwa wypełnia wiersz. Opis zajmuje pełną szerokość bezpośrednio pod nazwą;
dotyczy to także celu sprintu i Bio profilu. Pozostałe pola
tworzą dwie równe kolumny z odstępem `--app-modal-field-gap`. Etykiety są
po lewej stronie kontrolek, także na telefonie; ich kolumna zajmuje do 32%
szerokości pola, maksymalnie 180px, a długie nazwy mogą się zawijać.
W kompaktowych formularzach pola z pomocą rezerwują szerszą kolumnę etykiety,
żeby mieścił się tekst i przycisk „!”.
Etykieta opisu jest wyrównana do pierwszego wiersza kontrolki. Błędy zajmują
kolumnę kontrolki pod właściwym polem. Dotyczy to wspólnego renderowania
React i Django; etykiety zawierające checkbox zachowują swój układ inline.
Pomoc przy polu nie zajmuje osobnego wiersza: znak „!” obok etykiety otwiera
dymek po najechaniu
lub fokusie, a kliknięcie/dotknięcie utrzymuje go do zamknięcia. Escape zamyka
najpierw dymek; kliknięcie poza nim i zamknięcie formularza również go usuwają.
Dymek zachowuje powiązanie `aria-describedby` z kontrolką i korzysta ze wspólnej
warstwy dropdownów, więc nie jest obcinany przez przewijaną treść okna.
Preferuje miejsce nad etykietą, aby pozostawić samą kontrolkę dostępną;
gdy go brakuje, warstwa dopasowuje położenie do widocznego ekranu.
`shared/FieldLabel.tsx` oraz `core/includes/field_help.html` współdzielą klasy
i delegowaną obsługę `static/js/field-help.js`, także po podmianie treści.
Pola „Opis”, komunikaty błędów i istotne instrukcje uploadu pozostają widoczne.
Kolejność DOM
i przechodzenia Tab odpowiada układowi wizualnemu. Awatar/ikona zajmuje osobną
kolumnę 68px po lewej (`app-form-avatar-layout`), bez zwężania opisu względem
pozostałych pól; osobna strona ustawień przestrzeni używa wariantu 100px.
Profil zachowuje grupę imienia, drugiego imienia i nazwiska.

Układ obejmuje zadania i podzadania, sprinty, tagi, Przestrzenie, Pulpity,
Filtry, Kalendarz, formularze Dysku/Dokumentów, Workspace
i profil. `app-form-wide` oznacza treści wymagające pełnego wiersza, np.
upload lub wybór modułów. W React wspólny `FormLayout` porządkuje pola schematu;
rozpoznaje ich bazową nazwę (`field_name`), również w formularzach z prefiksem
`subtask-` lub `worklog-`. Podzadanie zachowuje tytuł i widoczność w pierwszym
wierszu, pełny opis poniżej oraz status i termin w kolejnej parze pól.
Osobne edytory stosują te same klasy. Pierwszy render Django używa wspólnych
include'ów `core/includes/modal_form_fields.html` i `modal_form_field.html`
oraz tych samych klas w formularzach specjalistycznych. Pola ukryte i warunkowe
zachowują dotychczasowe mechanizmy. Wariant dotyczy formularzy, nie tabel
udostępniania, podglądów plików ani edytorów w szczegółach zadania.

Do 720px pola i nazwa z widocznością przechodzą do jednej kolumny; do 600px
awatar znajduje się nad polami. Do 900px panel ma minimum 16px odstępu od góry
i dołu oraz po 20px z boków. Do 600px pozostaje pływającą kartą z minimum 12px
odstępu od każdej krawędzi, z odstępami treści 12px, większą
stopką przy zawijaniu akcji i uwzględnieniem bezpiecznego obszaru ekranu.

Okna „Informacje” oraz „Notatki” projektów, grup i tagów w Zadaniach oraz
przestrzeni i tagów w Kanbanie również używają `app-modal-panel`.
Wspólny `project_info_modal.html` zachowuje podsumowanie i siatkę danych.
Notatki zachowują formularz i listę wpisów. Cała treść przewija się razem.
Okna mają stałą stopkę „Zamknij” oraz
dotychczasowe zamykanie krzyżykiem i Escape, fokus i obsługę zapisu.

Małe okna formularzy używają `app-modal-panel app-modal-panel--compact`,
jak „Utwórz pulpit”, „Dodaj osobę”, „Zmień rolę” oraz wybór awatara.
Są wyśrodkowane poziomo i pionowo względem całego ekranu, z wysokością
dopasowaną do treści oraz szerokością do 760px. Dziedziczą odstęp od każdej
krawędzi jak duże panele: minimum 24px, do 900px — 16px, do 600px — 12px.
Wysokość jest ograniczona również dostępnym obszarem wewnątrz tych odstępów.
Pojawiają się i znikają z krótkim przesunięciem `--app-panel-enter-offset`
równym `var(--app-panel-viewport-gap)` w 320ms, jak duże panele.
Mały panel dziedziczy promień, cień, nagłówek, białe tło i stopkę ze wspólnej
powłoki.
`AncoreTaskModals` kończy zamykanie małego formularza po zakończeniu ruchu,
zanim moduł usunie jego HTML. Ponowne otwarcie anuluje poprzednie sprzątanie
i zachowuje pierwotny punkt powrotu fokusu.
Położenie etykiet wynika z układu formularza. W formularzu dodawania osoby
konto i rola są obok siebie. Długi tytuł zawija się.
Na telefonie zachowuje margines od krawędzi, a stopka może zawijać akcje.
Potwierdzenia `showConfirmModal` i edytory zdjęć konta, firmy oraz logo Workspace
korzystają z tego samego wyśrodkowanego, pływającego panelu oraz reguł
powierzchni, nagłówka, treści i stopki w `modal-system.css`, zachowując
własne szerokości i mechanizmy otwierania. Potwierdzenie jest usuwane z DOM
po zakończeniu ruchu, a powrót fokusu następuje po zamknięciu. Kadrowanie
używa istniejącego atrybutu `hidden` i dyskretnego przejścia `display`.
`prefers-reduced-motion` wyłącza ruch również w małych oknach.
Nagłówki mają minimum 68px i tekst 20px/600. Stopki mają minimum 64px oraz akcje
po prawej. Do 600px jest to odpowiednio 60px, 18px i 60px, z odstępami 12px.
Długie komunikaty przewijają się w treści, a przyciski potwierdzeń mogą się
zawijać. Potwierdzenia mają krzyżyk zamykania bez wykonania operacji;
Tab obejmuje krzyżyk i oba przyciski, a Escape i powrót fokusu działają jak wcześniej.
Kadrowanie zachowuje płótno, powiększenie i zapis; przewijana sekcja mieści się
między stałym nagłówkiem i stopką. Nowe małe okna powinny korzystać z tego wzorca.
Podglądy plików mają wspólne powierzchnie i przyciski z własnym obszarem
na podgląd zawartości. Zakotwiczone pickery emoji i ikon korzystają
z białego tła i tonalnych zaznaczeń we wspólnej warstwie list wyboru.
Poniższe tokeny opisują bazową powłokę i podglądy; nie wyznaczają wysokości
i szerokości paneli ani ujednoliconych małych okien.

| Token powłoki | Wartość bazowa |
| --- | --- |
| `--app-dialog-surface` | `var(--card-bg)` — `#ffffff` |
| `--app-dialog-footer-surface` | `var(--app-dialog-surface)` — `#ffffff` |
| `--app-dialog-outline` | Obramowanie z 10% akcentu |
| `--app-modal-scrim` | `var(--modal-scrim-bg)` — `rgba(20, 23, 29, 0.24)` |
| `--app-modal-scrim-filter` | `var(--modal-scrim-filter)` — `blur(1px)` |
| `--app-dialog-radius` | 28px dla powłoki |
| `--app-dialog-elevation` | `var(--shadow-lg)` |
| `--app-dialog-action-height` | 40px |
| `--app-modal-width` | `min(760px, calc(100vw - 2rem))` |
| `--app-modal-padding-x` | `24px` |
| `--app-modal-bar-min-height` | `50px` (stała wysokość nagłówka i stopki) |
| `--app-modal-bar-padding-y` | `4px` |
| `--app-modal-control-height` | 40px w zwykłych formularzach i 36px w kompaktowych |
| `--app-modal-field-gap` | `16px` |

Nagłówki i stopki bazowej powłoki mają po 50px wysokości CSS,
również na telefonie. Panele i ujednolicone małe okna mają wymiary opisane powyżej.
Paski nie kurczą się przy przewijaniu treści.
Na ekranach do 600px stopka może zwiększyć wysokość i zawinąć akcje,
aby ich etykiety pozostały dostępne. Podgląd plików zachowuje pojedynczy rząd.

Pola tekstowe, daty i listy wyboru w formularzach okien mają tekst 13px,
promień 12px i kontrastową ramkę. Fokus oraz otwarta lista używają błękitnej
ramki z wewnętrznym obrysem. Błąd walidacji daje czerwony obrys także w
przycisku listy, kiedy błąd dotyczy jej ukrytego pola źródłowego.
Opisy mają minimum 84px i możliwość zmiany wysokości. Kolory, checkboxy,
pola ukryte i źródła niestandardowych selectów zachowują własną obsługę.
Opcje w listach używają jasnego tonalnego zaznaczenia.

Listy wyboru korzystają ze wspólnej warstwy
[dropdown-layer.js](../static/js/dropdown-layer.js) i
[dropdown-layer.css](../static/css/components/dropdown-layer.css).
`AncoreDropdownLayer.open(menu, button, onClose)` wyświetla menu przez natywne
`popover="manual"` w najwyższej warstwie przeglądarki, ponad oknem i jego stopką.
Menu pozostaje w DOM formularza, więc zachowuje delegację zdarzeń i pułapkę fokusu.
Nie wyłączaj `overflow` przewijanej treści modala ani nie zwiększaj lokalnie
`z-index`, aby ominąć przycinanie. Warstwa dobiera kierunek góra/dół według
miejsca w widocznym obszarze ekranu, ogranicza wysokość listy i uwzględnia skalę UI.
Lista ma co najmniej szerokość kontrolki i wspólną szerokość bazową 240px
(`--dropdown-menu-min-width`, domyślne `--dropdown-menu-width`). Dłuższe opcje
mogą rozszerzyć ją do 360px
(`--dropdown-menu-max-width`); szersze pola formularzy zachowują wyrównanie
do kontrolki. Widoczna szerokość ekranu ogranicza wszystkie te wartości,
także po zmianie rozmiaru okna. Długi tekst opcji zawija się, zamiast ucinać
nazwę; tooltip udostępnia jej pełną treść.
`dropdown-layer.css` określa wspólną powierzchnię list wyboru i menu akcji:
ramkę, tło, cień, zaokrąglenia, font, odstępy i podświetlenie pozycji.
Przełącznik Workspace korzysta z tych samych tokenów. Wielopolowe panele
filtrów zachowują układ, a listy ich pól używają wspólnej warstwy.
Aktualizuje pozycję przy przewijaniu i zmianie rozmiaru; gdy kontrolka znika
z przewijanego obszaru lub modal zostaje zamknięty/usunięty, zamyka też menu.
Escape zamyka najpierw listę i przywraca fokus kontrolce; kliknięcie poza listą,
przeniesienie fokusu lub `ancore:content-loaded` również ją zamyka.
Przy własnym zamykaniu kontrolka wywołuje `AncoreDropdownLayer.hide(menu)`.
Adapter zachowuje opcjonalny wariant pozycjonowania panelu:
można ustawić
`data-dropdown-positioning="fixed"` (`Dropdown positioning="fixed"` w React).
Warstwa dobiera położenie przy otwarciu, potem zachowuje te współrzędne
i ogranicza panel do widocznego ekranu. Przesunięcie kontrolki poza przewijany
obszar nie zamyka takiego panelu; ukrycie lub usunięcie kontrolki nadal go zamyka.
Ponowne otwarcie ustala pozycję od nowa. Domyślne menu nadal śledzą kontrolkę.
Każda lista wyboru w oknie formularza ma wyszukiwarkę, również przy niewielu
opcjach (np. status, priorytet, kolor). `AncoreCustomSelect` dodaje ją domyślnie
w oknach; wspólna warstwa uzupełnia pozostałe listy, które nie mają własnego
wyszukiwania. Pole używa wyglądu `ancore-custom-select__search`, filtruje opcje
bez zmiany wybranej wartości i pokazuje „Brak wyników”. Strzałki nawigują
po widocznych opcjach, Enter zatwierdza wybór, a Escape zamyka listę.
Ponowne otwarcie czyści zapytanie. Istniejące wyszukiwarki firm/osób i źródeł
zachowują własną obsługę wyszukiwania oraz dodawania wartości.
Listy wielokrotnego wyboru i zwykłe selecty z ponad ośmioma opcjami mają
wyszukiwarkę również poza modalami; wyszukiwanie pomija polskie znaki.
`AncoreCustomSelect` zachowuje podglądy `data-ancore-option-preview`, ikony
`data-ancore-option-icon` i oznaczenia właściwe dla konkretnych wartości,
np. priorytetów. Pozostałe opcje wyświetla tekstowo. Atrybut
`data-ancore-custom-select-icon` przypisuje ikonę wyłącznie przyciskowi pola,
gdy wybrana wartość nie ma własnego oznaczenia. Pola klasyfikacji zadania
`task_type` i `task_group` wyświetla tekstowo. W menu filtrów i sortowania
ikony wynikają z definicji poszczególnych opcji.
`core.widgets.VisualSelect/VisualSelectMultiple` przekazują serwerowe ikony
lub podglądy przez lokalne szablony, bez zmiany wartości opcji i walidacji.
Filtry zadań pokazują awatary/zdjęcia widocznych przestrzeni i wykonawców,
kolorowe typy zgłoszeń, statusy i priorytety. Podglądy korzystają
z tych samych include'ów co szczegóły i zachowują kontrolowane adresy obrazów.
„Brak priorytetu” (`none`) ma neutralną ikonę pustego okręgu `circle` z tego
samego zestawu Lucide co statusy. Wspólny select używa jej w menu oraz przy
wybranej wartości, zgodnie z listami zadań i podglądami z szablonów.
`UserSelectMultiple` rozszerza podglądy kont o wybór osób w dostępie Pulpitów
i Filtrów. `SpaceSelect` zachowuje queryset formularza. Brak zdjęcia pokazuje
obecny awatar lub ikonę. Miniatury kont i przestrzeni mają 24 px.
Warstwa obejmuje `AncoreCustomSelect`, priorytety/statusy/tagi oraz wybór projektu
i grupy w zadaniach, listy firm/osób, Kontaktów, Kalendarza i Profilu,
również w szczegółach zadań/Kanbana. Ta sama zasada obowiązuje w listach
filtrów i prostego sortowania, warunkach tekstowych w panelach filtrów
(także Dysku i Dokumentów), wyborze liczby wierszy we wszystkich katalogach
i Workspace oraz filtrze aktywności zadania/karty. Lista filtra w zbiorczym
panelu otwiera się ponad panelem i stosuje wspólną minimalną szerokość bez zmiany
układu pozostałych pól. Wielopolowe panele konfiguracji filtrów/sortowania
zachowują własną szerokość; menu działań mają wspólną szerokość bazową,
zawarte w nich listy wyboru korzystają z tej samej warstwy co formularze.
Rozwijane panele edycji firmy/osoby z
`position: static` zachowują swój układ wewnątrz formularza.

`tasks-form-field` łączy widoczną etykietę z kontrolką w pionie z odstępem
6px. Nazwy i opisy używają tego samego wariantu w tworzeniu i edycji.
Parametry projektów/przestrzeni mają dwie kolumny, do 600px jedną;
tak samo zawężają się pola zadań, kontaktów i wydarzeń. Przyciski „Anuluj”
korzystają z dotychczasowych akcji zamykania danego modułu. Upload Dysku
i Dokumentów grupuje wskazówki oraz wybór plików w `documents-upload-control`,
z jedną delikatną ramką i listą wybranych plików poniżej.

`showConfirmModal` używa wspólnego nagłówka, treści i stopki opartej na tych
samych tokenach. Dynamiczne nazwy i inne dane użytkownika przekazuj przez
`messageText`, które escapuje tekst przed wstawieniem do HTML. `message`
pozostaje wariantem dla zaufanego, stałego HTML; nie interpoluj w nim nazw
Workspace, przestrzeni, filtrów ani pulpitów. Potwierdzenia usunięcia notatki projektu/grupy/tagu i kontaktu
lub firmy korzystają z niego zamiast natywnego `confirm()`. Delegacja działa
także dla nowych notatek oraz po `ancore:content-loaded`. Escape zamyka
najwyższe potwierdzenie, zachowując okno notatek pod nim; ponowne kliknięcie
potwierdzenia podczas zamykania nie wysyła drugiego żądania. Błędy operacji
w szczegółach zadań i Kanbana używają wspólnych powiadomień zamiast `alert()`.

Modal ma nazwę dostępną dla czytnika, sensowny fokus po otwarciu, obsługę
klawiatury i powrót fokusu. Błędy formularza zachowują wpisane dane. Podczas
zapisu użytkownik dostaje stan oczekiwania, a powtórne wysłanie jest kontrolowane.

Dysk jest przykładem dialogu HTML pobieranego nagłówkiem `X-Document-Modal`.
Obsługa aktywuje `inert` na tle i przywraca je po zamknięciu. Nie należy
dodawać drugiej równoległej powłoki tylko dlatego, że nowy formularz jest w innym module.

Podgląd Dysku używa tej samej powłoki i obsługi `data-document-dialog`.
Wariant `documents-preview-modal` zajmuje niemal całą szerokość i wysokość ekranu,
z marginesem 1rem z każdej strony i uwzględnieniem skali UI oraz dynamicznej
wysokości viewportu. Treść wypełnia miejsce między nagłówkiem a stałą stopką;
nie ma limitu szerokości 1100px ani wysokości treści 650px.
Nagłówek pokazuje nazwę dokumentu. Pod nim zaczyna się zawartość podglądu;
nie ma dodatkowego paska metadanych ani stałego komunikatu nad czytnikiem PDF.
Czytnik PDF i tabele sięgają bocznych krawędzi treści okna na komputerze
i telefonie. Tekst i komunikaty mają standardowy padding.
Przewijana treść mieści obraz/PDF, tekst, tabele arkuszy albo listę archiwum;
stopka zawiera „Edytuj dane”, „Pobierz” i „Zamknij”. Nagłówek i stopka mają
po 50px wysokości CSS i po 4px paddingu pionowego. Stopka zachowuje jeden rząd
przycisków, z mniejszymi odstępami bocznymi na telefonie. Tabele mają własny
poziomy scroll, a tekst zawija się.
Podgląd i formularz mogą zastępować się w jednym hoście. Fokus, Escape, Tab
i powrót do wybranego pliku korzystają ze wspólnej obsługi Dysku.
Pusty, nieobsługiwany, uszkodzony i niedostępny plik mają osobne komunikaty;
obraz sygnalizuje ładowanie i błąd. Natywny czytnik PDF obsługuje własną klawiaturę.

## 7. Ikony i typografia

Typografia Hallmark Refract łączy **Funnel Sans** w powłoce, tabelach,
formularzach i kontrolkach z **Funnel Display** w nagłówkach. Tokeny
`--font-family-ui` i `--font-family-display` są w `base/variables.css`.
`base/fonts.css` ładuje lokalne pliki WOFF2 Latin i Latin Extended z polskimi
znakami, wagi 300–800 oraz kursywę Funnel Sans. Bazowe szablony Django
wstępnie pobierają podstawowe pliki Funnel Sans. [Licencja SIL OFL 1.1](../static/vendor/funnel/OFL.txt)

Strony błędów Django i Nginx korzystają z tych samych zasobów. Kontrolki
tablicy Excalidraw używają Funnel Sans. Tekst tworzony na płótnie i w edytorach
ONLYOFFICE zachowuje ustawienia danego dokumentu.

Biblioteka ikon to **Lucide**, ładowana lokalnie w bazowych szablonach
aplikacji i uwierzytelniania. Zaokrąglony obrys o grubości 1,7
w polu 24 × 24 odpowiada lekkiej typografii Funnel Sans. Pełna gwiazdka
`star-filled` oznacza aktywny stan ulubionych. Lokalny adapter
[ancore-icons.js](../static/js/ancore-icons.js) normalizuje nazwy i udostępnia
`AncoreIcons.render(scope)`, `create`, `html`, `safeName` i `normalize`.
Nazwy używane przez moduły i zapisane ustawienia pozostają stabilne.
Ich odpowiedniki Lucide określa
[mapowanie](../scripts/assets/lucide-icon-map.json).
`data-icon` jest wspólnym atrybutem placeholdera i wygenerowanego SVG;
`data-icon-source` wskazuje glif źródłowy. Ponowne renderowanie jest idempotentne,
obejmuje również przekazany element główny i działa na `ancore:content-loaded`.
Nieznane nazwy używają podanego fallbacku lub `circle`.

Uchwyty paneli używają wspólnej ikony `chevron-right`, obracanej zgodnie
z kierunkiem zwinięcia lub rozwinięcia. Dawne glify `panel-left` i `panel-right`
pozostają w zestawie ikon, ale przyciski z nimi usunięto z górnego paska.
React i pierwszy render Django zachowują te same uchwyty krawędziowe.

Kontury ikon Lucide dziedziczą `currentColor`.
Checkboxy, strzałki selectów, wskaźniki statusu i kontrolki
powrotu, wyszukiwania oraz zamykania korzystają z lokalnych SVG przez tokeny `--icon-*`.
Zestaw, licencja i instrukcja odtworzenia znajdują się w
[static/vendor/lucide](../static/vendor/lucide/README.md).
Oznaczenie źródła ikon jest widoczne w Ustawieniach.

```html
<button type="button" class="btn btn-secondary btn-sm" aria-label="Odśwież listę">
    <i data-icon="refresh-cw" aria-hidden="true"></i>
    Odśwież
</button>
```

To przykład użycia istniejących klas, bez nowej stylistyki. Ikona dekoracyjna
ma `aria-hidden`; przycisk z samą ikoną wymaga etykiety. Projekty i grupy mają
wycofane edytowalne ikony encji — nie przywracaj dawnych pickerów.

## 8. JavaScript jako część komponentu

| API / zdarzenie | Zastosowanie |
| --- | --- |
| `AncoreIcons.render(scope)` | Ikony po wstawieniu HTML |
| `AncoreCustomSelect.init/refresh/closeAll` | Dropdowny i odświeżanie opcji |
| `AncoreDropdownLayer.open/hide/dismiss` | Wspólna szerokość, pozycjonowanie i najwyższa warstwa list wyboru w całej aplikacji |
| `AncoreApp.canNavigatePartially(url)` | Sprawdzenie, czy adres obsługuje częściową nawigację |
| `AncoreApp.navigate(url, options)` | Istniejąca nawigacja aplikacji |
| `AncoreApp.invalidateManagementReturn(paths)` | Usunięcie lokalnych celów powrotu po potwierdzonym skasowaniu obiektu |
| `showConfirmModal(options)` | Wspólne potwierdzenie operacji |
| `ancore:content-loaded` | Ponowne uruchomienie logiki po podmianie widoku |
| `ancore:file-upload-updated` | Zmiana listy dodawanych plików |
| `ancore:task-description-ready` | Gotowość opisu zadania po inicjalizacji |

Obsługa `data-*`, nazwy pól, ukryty select, klasy stanu i URL są częścią
kontraktu komponentu. Samo odtworzenie wyglądu bez tego kontraktu może zepsuć
filtrowanie, zapis, dostępność albo częściową nawigację.

Nie każda klasa `tasks-*` jest specyficzna dla Zadań: wiele z nich jest już
używanych w Kontaktach, Workspace i Dysku. Przed zmianą selektora
przeszukaj całe repozytorium.

## 9. Responsywność i geometria

Układ używa zmiennych viewportu skorygowanych o skalę UI oraz kontrolowanego
przewijania. `html`/`body` mają reguły `overflow`, a listy i dialogi własne
obszary scrollowania. Dodanie przypadkowego `100vh`, globalnego `overflow:auto`
albo zmiana `position` może naruszyć całą powłokę.

Sprawdź [responsive.css](../static/css/layout/responsive.css), końcowe reguły
`style.css` oraz media queries komponentu. JS rozróżnia m.in. 1024px i 767px.
Przy zmianie szerokości/sidebaru testuj stan zwinięty i rozwinięty, tablet,
wąski ekran oraz duży desktop. Istnieją również reguły dla ograniczenia ruchu.

## 10. Procedura zmiany UI

1. Wskaż istniejący ekran/komponent o podobnej funkcji.
2. Obejrzyj go w przeglądarce; sprawdź szablon, CSS, JS i końcowe style.
3. Wykorzystaj istniejący include/klasę/token. Dopiero przy rzeczywistym braku
   wzorca dodaj mały wariant komponentu.
4. Styl specyficzny dla modułu ogranicz do jego kontenera. Nie dopisuj globalnego
   `button`, `input`, `h2` lub szerokiego `!important` jako lokalnej poprawki.
5. Zachowaj wspólny rozmiar, wyrównanie, ikony, stany hover/focus/disabled,
   błędy walidacji i sposób zapisu.
6. Przy zmianie importowanego CSS/JS sprawdź istniejące parametry `?v=`
   i zaktualizuj właściwe odwołania, jeśli wymaga tego odświeżenie cache.
7. Sprawdź zmieniany ekran i co najmniej najbliższego odbiorcę wspólnego komponentu.
8. Dopisz nowy wariant/wzorzec do tego dokumentu, jeśli ma być stosowany dalej.

## 11. Zakres wizualnej weryfikacji

- Pierwsze wejście, ponowne wejście, reload, back/forward i częściowa nawigacja,
  jeśli dana ścieżka ją obsługuje.
- Pusta lista, zwykłe dane, długi tekst, brak obrazka, zaznaczone wiersze.
- Otwarty/zamknięty dropdown i modal, błędny formularz oraz stan zapisu.
- Klawiatura, widoczny fokus, etykiety ikon i powrót fokusu.
- Responsywność i scrollowanie bez uciętych przycisków/stopki.
- Porównanie rozmiarów, odstępów, fontu i kolorów z ekranem referencyjnym.

Wynik weryfikacji zapisuj w podsumowaniu zadania. Jeśli nie oglądano ekranu
w przeglądarce, nazwij weryfikację przeglądem kodu, a nie wizualnym testem.

## 12. Zarządzanie Workspace i zespołem

Katalog `/workplaces/` jest stroną kategorii „Workspace” we wspólnym menu
„Ustawienia Ancore” (tryb `settings`, `settings_category=workspace`).
Menu zawiera „Ogólne”, „Konto i dostęp”, aktywną pozycję „Workspace”, „Przestrzenie” oraz
powrót do przestrzeni. Treść katalogu zajmuje środkowy panel aplikacji.
Wybranie Workspace otwiera pełną stronę ustawień z trybem
`workspace-settings`: główne menu zastępują sekcje „Ustawienia”, „Udostępnienia”
i dostępne zarządzającym „Linki do dołączenia”. Pierwszy render używa
`core/includes/workspace_settings_sidebar.html`, a React `shell/Sidebar`.
`render_workplaces` utrzymuje wybraną sekcję także po walidacji formularza.
Strzałka nagłówka i „Anuluj” wracają do katalogu `/workplaces/`;
historia przeglądarki zachowuje adresy odwiedzanych sekcji.
Oglądanie lub edycja wybranego Workspace nie przełącza aktywnego kontekstu pracy.

Etykieta „Domyślny” z opisem „Domyślny Workspace” wskazuje zapisaną
osobistą preferencję Workspace; „Bieżący” nadal oznacza aktualny kontekst.
Menu ustawienia i usunięcia tej preferencji zostało usunięte z wiersza
katalogu bez zastępczego wejścia. Zapisane preferencje pozostają w bazie.

Profil użytkownika korzysta ze wspólnego okna `core/includes/avatar_picker.html`
i `workplace-avatars.js`, z osobną pulą 30 zwierzęcych maskotek w
`backend/accounts/avatar_presets.py`. Lokalne atlasy `static/img/user-avatars/illustrations-v1.png`
oraz `illustrations-extra-v1.png` zachowują proste wypełnione kształty i kolorystykę
Przestrzeni i Workspace; nie zawierają portretów ludzi. Dodatkowe sześć ilustracji
to ośmiornica, wieloryb, żółw, nietoperz, pszczoła i dinozaur. Pierwotne 24 grafiki
i wybór automatyczny pozostają niezmienione. Klasy `user-avatar-art--*` są oddzielone od motywów
Workspace. Siatka wyboru zachowuje kwadratowe kafelki, a awatary użytkownika
w aplikacji pozostają okrągłe w dotychczasowych rozmiarach.
Kliknięcie awatara na profilu otwiera edycję oraz okno wyboru; w edycji dostępny
jest także przycisk „Zmień”. Zapis w pickerze zatwierdza szkic, a „Zapisz” profilu
utrwala go. Wspólna obsługa zapewnia wybór automatyczny, upload z kadrowaniem,
przeciąganie, anulowanie, Escape, fokus i inicjalizację po częściowej nawigacji.
Pula kont nie zmienia dostępnych motywów Przestrzeni ani Workspace.

Workspace korzysta z tych samych 30 ilustracji co Przestrzenie. Wspólne
`backend/core/avatars.py` i `core/includes/avatar_presets.html` definiują motywy
oraz siatkę radio; `space-avatars.css` obsługuje atlasy i zaznaczenie.
W formularzach tworzenia i edycji kliknięcie awatara albo „Dodaj”/„Zmień”
otwiera osobne okno „Wybierz awatar” z powłoką `app-modal-panel--compact`,
tak jak w Przestrzeniach. Siatka nie jest widoczna w głównym formularzu.
Okno zawiera ilustracje, wybór automatyczny i własny obraz z przyciskiem
„Wybierz obraz”, przeciąganiem oraz istniejącym kadrowaniem. Zatwierdzenie
kadru zaznacza „Własny obraz”. „Zapisz” w oknie zatwierdza wybór w formularzu
Workspace; zapis Workspace utrwala go w bazie. „Anuluj”, krzyżyk, tło i Escape
przywracają poprzedni wybór wraz z obrazem, pozostawiając formularz otwarty
i zachowując jego pozostałe pola. Fokus wraca do klikniętego awatara lub przycisku.
Na czas otwarcia okno jest przenoszone nad formularz, a tło staje się `inert`.
Pola zachowują powiązanie z formularzem przez atrybut `form`; po zamknięciu
wracają na swoje miejsce. Tab pozostaje w najwyższym oknie, także przy kadrowaniu.
Awatar automatyczny jest stabilnie dobierany według ID, dotychczasowe obrazy
pozostają widoczne. Błędy zachowują wybrany motyw.
Edycja wymaga właściciela lub administratora.
Ilustracje mają zaokrąglone kwadratowe tło; rozmiary tabeli i przełącznika
pozostają dotychczasowe. Te same motywy pojawiają się w katalogu, bieżącym
Workspace i menu przełączania. `workplace-avatars.js` inicjalizuje picker
również po `ancore:content-loaded`, bez powielania listenerów.
`profile.js` udostępnia snapshot/restore zaakceptowanego kadru oraz zdarzenia
`ancore:photo-preview`, `ancore:photo-saved` i `ancore:photo-error`. Pozwala to
cofnąć szkic obrazu przy anulowaniu okna awatara i wyświetlić błąd odczytu.
Spóźniony odczyt anulowanego obrazu nie otwiera ponownie kadrowania.


Ekran `/workplaces/` rozszerza `core/base.html` i pokazuje katalog Workspace.
Nazwa może się powtarzać. Kolumna „Kod miejsca pracy” pokazuje stały losowy
identyfikator `w_` + 26 małych liter/cyfr; ma minimum 250px i pełną wartość
w `title`. Tworzenie pokazuje „Generowany automatycznie”, a edycja zapisany
kod tylko do odczytu. Zmiana nazwy nie zmienia kodu ani adresu.
Tytuł „Workspace” ma rozmiar 17px i grubość 700. Dwa wspólne paski
`tasks-topbar--directory` oraz `tasks-filterbar--directory` zachowują tytuł,
akcje i wyszukiwanie. Tabela zaczyna się pod paskami, a pod wynikami
znajduje się „Pokaż więcej”, odsłaniające po 20 kolejnych Workspace.
Po prawej stronie paska wyszukiwania są „Edytuj” i „Usuń”, zgodnie z katalogiem
Przestrzeni w Ustawieniach. Działania dotyczą dokładnie jednego zaznaczonego,
widocznego wiersza. „Edytuj” wymaga właściciela albo administratora wybranego
Workspace i otwiera `?workspace=<id>&tab=main`. „Usuń” jest dostępne wyłącznie
właścicielowi, jeżeli pozostanie co najmniej jeden jego własny Workspace.
Kompaktowy `FormDialog` pokazuje nazwę i zakres usunięcia przez
`confirmation_message` oraz wymaga przepisania aktualnej nazwy.
Prawa dotyczą wybranego wiersza: rola gościa w aktywnym Workspace nie odbiera
możliwości zarządzania innym Workspace, którego użytkownik jest właścicielem.
Nie ma zbiorczej edycji ani usuwania; „Dodaj Workspace” pozostaje w nagłówku.

Nazwa Workspace otwiera główną sekcję strony ustawień, liczba członków —
sekcję „Udostępnienia”. Tabela nie zawiera hamburgera ani kolumny jego menu.
Znacznik „Bieżący” oraz przycisk przełączenia zachowują oddzielne działanie.
Kliknięcie reszty wiersza, Enter i Spacja otwierają ustawienia; zaznaczenie tekstu,
checkboxy i pozostałe linki zachowują własne akcje. Hover i fokus ikon
wypełniają komórkę istniejącym akcentem bez zmiany siatki tabeli.

Strona ustawień Workspace korzysta z układu ustawień Przestrzeni.
`PageHeader` zawiera tytuł „Ustawienia Workspace · <nazwa>”. Menu po lewej
zaczyna się od powrotu do katalogu, a następnie pokazuje „Ustawienia” (`main`),
„Udostępnienia” (`members`) i — tylko dla zarządzających — „Linki do dołączenia”
(`links`). Aktywna sekcja ma
`aria-current="page"` i ten sam styl co menu ustawień Przestrzeni.
Menu zaczyna wizytę rozwinięte; na telefonie korzysta ze wspólnej szuflady.
„Zapisz” i „Anuluj” są po prawej we wspólnym `Toolbar` nad formularzem,
a „Dodaj osobę” i licznik „Udostępnienia (n)” na pasku nad tabelą członków.
Awatar, nazwa, opis, niezmienny kod i włączone moduły zachowują dotychczasowe
kontrolki. Formularz chroni
niezapisane zmiany przy nawigacji. Członek i gość odczytują ustawienia
oraz członków bez przycisków zarządzania. Błąd zachowuje formularz;
tworzenie Workspace i dodawanie osoby nadal korzystają ze wspólnych modali.

Powłoka strony współdzieli `.space-settings-page`, przewijanie paneli
i kontener responsywny `space-settings` z ustawieniami Przestrzeni.
Minimalny wariant `.workspace-settings-main` w `components/workplace-team.css`
układa awatar wewnątrz wspólnych pól (`.app-form-avatar-layout`): kolumna
awatara ma 100px, a resztę zajmują pola. Do szerokości kontenera 960px karty
modułów przechodzą do jednej kolumny, a do 640px formularz układa awatar
nad polami. Opis modułu zajmuje wtedy pełny wiersz karty pod nazwą i
przełącznikiem. Wariant nie zmienia formularza tworzenia ani innych ekranów.

Tabela członków używa `tasks-directory-board tasks-directory-sheet
tasks-project-sheet workplace-team-sheet` oraz pięciu kolumn: zaznaczenie
40px, nazwa z awatarem, e-mail, rola i data dołączenia.
Zachowuje wiersze 35px, tekst 13px/400, cienką siatkę, jasnobłękitne
podświetlenie oraz awatary 30×30px. Checkbox nagłówka obejmuje własną tabelę
i pokazuje stan częściowy; zaznaczenie nie wykonuje operacji. Nazwa i e-mail
mają ellipsis i pełną treść w `title`. Na telefonie tabela przewija się poziomo
we własnym kontenerze. Pusty stan korzysta ze wspólnego komponentu.
Menu zmiany roli i odebrania dostępu zostało usunięte bez zastępczego
wejścia w tabeli. Backend zachowuje dotychczasowe kontrole ról i ochronę
właściciela.

Formularze dodawania osoby i zmiany roli używają `tasks-modal app-modal-panel
app-modal-panel--compact`, pól `tasks-form-field` i wspólnej stopki.
Pole istniejącego konta jest obok roli w `workplace-invite__fields`;
kolumna roli ma 180px, a do 600px pola przechodzą do jednej kolumny.
Picker wyszukuje od 2 znaków imienia, drugiego imienia, nazwiska, ID Ancore
lub e-maila i pokazuje do 10 aktywnych kont z nazwą, adresem oraz awatarem.
Wybór zapisuje `user_id`; zmiana tekstu czyści wybrane konto. Komunikat
„Dodajesz” potwierdza wybór, a „Dodaj do Workspace” natychmiast nadaje dostęp.
Sam wpisany e-mail nie jest zaproszeniem ani tożsamością zapisu.
Właściciel wybiera `admin`, `member` lub `guest`, administrator tylko
`member` lub `guest`; podpowiedzi i zapis blokują mu także nieaktywnych
administratorów. Lista zachowuje combobox/listbox/option, strzałki, Enter,
Escape, anulowanie starszych pobrań i stan błędu. Bez JavaScriptu zakładka
„Udostępnienia” zawiera natywny formularz z dokładnym ID Ancore (`@username`)
i rolą. Zapis wymaga POST i CSRF; błąd zachowuje dane i punkt powrotu fokusu.

„Linki do dołączenia” używa tabeli `app-data-table app-data-table--native`
z kolumną zaznaczenia oraz kolumnami „Adres linku”, „Rola”, „Użycia”,
„Ważny do”. Checkbox nagłówka obejmuje widoczne wiersze
i pokazuje zaznaczenie częściowe. Po zaznaczeniu wspólny pasek pokazuje
licznik „Zaznaczono” oraz działania „Kopiuj link” i „Unieważnij link”
włączone dla jednego wybranego wiersza. Odznaczenie przywraca filtry,
sortowanie, wyszukiwarkę i przycisk „Utwórz link do dołączenia” po prawej.
Adres ma wygląd tekstu w komórce i można go zaznaczyć oraz skopiować.
Fokus klawiatury wyróżnia adres. Nagłówki są widoczne również w pustym
stanie, a na telefonie tabela przewija się we własnym kontenerze.
Przycisk tworzenia otwiera kompaktowy formularz React, a w renderze
Django rozwija natywny formularz. Formularz pozwala wybrać rolę
`member` lub `guest`, 1–30 dni ważności i 1–1000 użyć.
Posiadacz linku loguje się lub rejestruje i potwierdza dołączenie przez POST.
Wygasły, unieważniony lub wykorzystany do limitu link pokazuje niedostępność;
nie ma dopasowywania do adresu odbiorcy.

Nie ma zakładek otrzymanych/wysłanych zaproszeń, formularza wysyłki e-mail,
okna przyjęcia/odrzucenia e-maila ani licznika takich zaproszeń pod dzwonkiem.
Dawne parametry `view=received`, `view=invitations` i `invitation` nie otwierają
wycofanych ekranów. Odebranie dostępu nadal wymaga `showConfirmModal`
wyjaśniającego wpływ na sesje Office. React oraz szablony zgodności zachowują
wspólny fokus, `inert`, Escape i inicjalizację po `ancore:content-loaded`.
Kategoria „Workspace” w Ustawieniach prowadzi bezpośrednio do katalogu,
bez pośredniego ekranu „Zarządzaj Workspace”. Skrót pozostaje w widoku Ogólne.
[Funkcje, role i migracje](TEAMWORK.md).

## 13. Centrum powiadomień

Powiadomienia są dostępne wyłącznie w panelu dzwonka. Panel renderuje
`src/shell/NotificationPanel.tsx` z jawnymi danymi JSON i dotychczasowym
`notifications-panel.css`. Include'y `notification_controls.html`,
`notification_list.html`, `notification_pagination.html` oraz
`notifications-panel.js` pozostają wzorcem i trybem zgodności. Panel używa tej samej powłoki
`tasks-modal app-modal-panel` co „Utwórz zadanie”: szerokiego okna z jednolitym
białym tłem, wspólnymi odstępami i animacją. Nagłówek zawiera tytuł
„Powiadomienia” i standardowy krzyżyk. Stała stopka zawiera „Zamknij”,
a pasek „Pokaż więcej” jest pod wpisami wewnątrz przewijanej listy.
Wariant `notifications-panel__body`
układa filtry i niezależnie przewijaną listę pionowo we wspólnej białej powierzchni.
Avatary kont, przyciski, ikony i tokeny kolorów pozostają wspólne.
Białe karty mają delikatne ramki; nieprzeczytane dodatkowo kropkę i 5% akcentu
w tle. Dzwonek sygnalizuje nieprzeczytane wpisy kropką
`notifications-toggle__indicator` i opisem dostępnym dla czytnika ekranu.

Zakładki „Wszystkie”, „Nieprzeczytane”, „Przypomnienia”, „Wzmianki”,
„Obserwowane” i „Archiwum” używają przycisków z `aria-pressed`; filtr Workspace
korzysta ze wspólnego selecta. Źródłami są komentarze Przestrzeni (`spaces`)
i osobiste przypomnienia (`space-reminders`). Nie ma źródła ani filtra
zaproszeń; summary nie zawiera `pending_invitation_count`, a karty nie mają
pola `is_invitation`. Odświeżanie po operacji, powrocie do karty i pollingu
aktualizuje stan nieprzeczytanych oraz sygnalizuje nowe wpisy.
Filtr Workspace zachowuje zwykłą cienką ramkę po najechaniu, uzyskaniu fokusu
i otwarciu listy, bez dodatkowego obrysu ani poświaty, tak jak pola w modalach.
Karty pokazują podgląd komentarza lub przypomnienia, Workspace, moduł, klucz
zadania i czas z pełną datą w tooltipie. Komentarze grupują się według daty,
a przypomnienia zachowują własną etykietę grupy.
Wpisy historii zmian nie pojawiają się w żadnym filtrze ani liczniku panelu.
Puste stany „Wszystkie” i „Obserwowane” opisują komentarze i pozostałe dostępne
typy powiadomień, bez zapowiadania historii zmian.
Karty nie mają menu z trzema paskami ani jego akcji pojedynczego odczytu,
archiwizacji/przywracania i usuwania. Zachowane linki otwierają powiązaną
treść, a istniejące akcje zbiorcze pozostają w pasku panelu.
„Oznacz wszystkie jako przeczytane” obejmuje bieżący filtr, również starsze strony;
przycisk jest nieaktywny, gdy wszystkie wpisy w tym widoku są przeczytane.
Kosz w pasku usuwa powiadomienia z bieżącego filtra, także ze starszych
stron. Jest nieaktywny, gdy filtr nie ma
usuwalnych wpisów. Usunięcie zbiorcze otwiera `showConfirmModal`
z informacją o osobistym zakresie,
zachowaniu komentarzy i zapisów przypomnień w danych źródłowych.
Potwierdzenie zbiorcze pokazuje liczbę wpisów i zachowuje snapshot z chwili otwarcia.
Tab i Escape dotyczą wtedy potwierdzenia, bez zamykania panelu pod spodem.
Zapis blokuje ponowne wysłanie; błąd zachowuje wpis i umożliwia ponowienie.
Po potwierdzonym odczycie/usunięciu wyświetla się wspólny komunikat sukcesu.
„Pokaż więcej” doczytuje kolejną porcję 20 wpisów, zachowując kursor.
Stopka nie zawiera dodatkowego opisu zakresu aktywności.
Dzwonek w górnym pasku jest przyciskiem otwierającym panel. Osobna strona powiadomień
i jej link w wyszukiwarce zostały usunięte; dawny adres przekierowuje do Dashboardu.

Stan odczytu zmienia się po potwierdzonym zapisie; samo otwarcie panelu niczego
nie oznacza. Nowe zdarzenia sygnalizuje przycisk nad listą, bez automatycznego
przesuwania treści. Stany puste mają opis zależny od filtra. Błąd pobrania ma
akcję ponowienia; błąd zapisu pozostawia wpis i komunikat `role=alert`.
Żądania mają limit czasu, a zmiana filtra anuluje starsze pobranie.

Panel deklaruje `aria-modal="true"` i blokuje treść strony, menu boczne oraz
górny pasek przez `inert`. Korzysta z `AncoreTaskModals.open/close` i zdarzeń
otwarcia/zamknięcia, więc Tab i Shift+Tab pozostają w oknie, a Escape, krzyżyk,
„Zamknij” i kliknięcie tła zamykają je z powrotem fokusu do przycisku otwierającego.
Listy wyboru i potwierdzenie usunięcia obsługują Escape przed oknem powiadomień.
Skrót wyszukiwania zamyka powiadomienia i ustawia fokus w wyszukiwarce.
Na telefonie okno zajmuje ekran, a toolbar zawija kontrolki.
Inicjalizacja po `ancore:content-loaded` nie powiela listenerów; polling działa
wyłącznie w widocznej karcie. Dane są prywatne dla konta i nie trafiają do localStorage.

Panele globalne mają trwały korzeń `[data-react-global-panels]` i osobny host
modali, poza podmienianą treścią strony. Wyszukiwarka używa tego samego pola,
grup, filtrów oraz skrótów Ctrl/⌘+K i `/`, strzałek, Home/End i Escape.
Po nawigacji czyści frazę i anuluje pobranie. Sticker zachowuje dotychczasowy
wygląd, klucz zapisu konta, geometrię i zmianę rozmiaru klawiaturą. Jego treść
trwa podczas częściowej nawigacji. Stare skrypty tych trzech paneli nie są
ładowane razem z Reactem; helpery ikon, selectów, modali i toastów pozostają wspólne.

### Załączniki czatu
Wspólny `comment_composer.html` rozszerza obecne pole komentarza Zadań i Kanbana.
„Dodaj pliki” używa `tasks-issue-tool` i ikony `paperclip`; przycisk wysyłania
pozostaje po prawej, także na telefonie. `tasks-comment-images` pokazuje
miniatury wiadomości, a wariant `--pending` mniejsze podglądy z krzyżykiem
usuwania przed wysłaniem. Obrazy zachowują proporcje (`object-fit: contain`).
Kliknięcie wysłanego zdjęcia otwiera kontrolowany URL w nowej karcie.
Pozostałe pliki używają `tasks-attachment-card` i wspólnych ikon załączników.
Minimalny wariant `tasks-comment-file` ogranicza kartę do 260px i szerokości
kontenera, zachowuje skracanie długich nazw, rozmiar oraz przycisk usunięcia
przed wysłaniem. Po wysłaniu karta pobiera plik (atrybut `download`).
Lista wyboru formatów w `accept` pochodzi ze wspólnego walidatora serwera.

`comment-images.js` obsługuje wybór plików, wklejenie załącznika udostępnionego
przez schowek przeglądarki do pola tekstu,
przeciągnięcie do kompozytora i zapis bez przeładowania. Błędy są przy polu
(`role=alert`), a wybór i wysyłka mają komunikaty czytnika ekranu.
W trakcie wysyłki kontrolki są zablokowane; błąd pozostawia tekst, wzmianki
i podglądy do poprawienia lub ponowienia. Sukces czyści wyłącznie szkic czatu.
Inicjalizacja działa także po `ancore:content-loaded`, nie powiela listenerów
i zwalnia lokalne URL podglądów. Synchronizacja wzmianek na `submit` działa
w fazie capture, przed utworzeniem multipart `FormData`.

### Wzmianki i obserwowanie

Nagłówek szczegółów zadania i podzadania nie zawiera przycisku „Obserwuj”.
W szczegółach kart/podkart oraz w nagłówku otwartego projektu lub przestrzeni
Kanbana standardowy przycisk `btn-secondary btn-sm`
przełącza „Obserwuj” / „Obserwujesz”. `aria-pressed` odzwierciedla zapisany
stan. Błąd zachowuje stan i używa wspólnego komunikatu z możliwością ponowienia.

Podpowiedzi osób z bieżącego Workspace pojawiają się po wpisaniu `@` oraz
co najmniej jednej litery lub cyfry. Samo `@`, spacje lub znaki interpunkcyjne
nie otwierają listy. Usunięcie wyszukiwanej frazy ponownie ukrywa podpowiedzi.
Wybór wstawia `@Imię Nazwisko`. Lista pokazuje `Imię Nazwisko · e-mail`,
pozwalając rozróżnić osoby o tych samych nazwach; wyszukiwanie obejmuje nazwę
oraz adres e-mail. Przy braku imienia i nazwiska
używany jest login z pojedynczym `@`. Ukryte pole komentarza przechowuje ID
wybranej osoby i pozycję wzmianki. Dopisywanie tekstu przesuwa pozycje,
a edycja wewnątrz wzmianki lub jej usunięcie odłącza wybór. W takiej sytuacji
trzeba ponownie wybrać osobę z listy.
Wspólny wariant `tasks-mention-menu` korzysta z `tasks-filter-menu` i tokenów
menu; `tasks-issue-comment--mentions` pozwala pokazać listę poza ramką pola.
Strzałki wybierają osobę, Enter wstawia wzmiankę, Escape zamyka bez utraty treści.
Działa także wybór myszą. Pusta lista wyświetla komunikat, a nazwy są
wstawiane jako tekst. Dane osób są przekazywane przez bezpieczne `json_script`.
`collaboration.js` inicjalizuje UI także po `ancore:content-loaded` i usuwa
stare listenery przez `AbortController`. Centrum używa istniejących zakładek
z dodatkowymi filtrami „Wzmianki” i „Obserwowane”, w tym stanami pustymi.

## 15. Pulpity

System „Pulpity” rozszerza Dashboard przez `dashboard/pulpits/base.html`,
wspólne paski, przyciski, `row-actions.js` i `AncoreCustomSelect`.
Od 16.10.2026 interaktywne ekrany renderuje `frontend/app/src/pulpits/`.
Zachowuje te same klasy, tokeny i układy; poniższe szablony są również
referencją oraz początkowym HTML. React obsługuje zaznaczenie, szerokości,
formularze, katalog i układ. `pulpits.js` pomija korzeń Reacta; wspólne
menu boczne i wyszukiwarka Pulpitów nadal należą do powłoki.
Małe adaptery w `react.css` zachowują łamanie opisu oraz geometrię pól
renderowanych przez wyspy kontrolek DOM.
Katalog korzysta z `dashboard/pulpits/directory.html`
oraz tabeli Przestrzeni w powłoce `work-page`:
`tasks-directory-sheet tasks-project-sheet tasks-project-sheet--selectable
tasks-directory-menu-sheet tasks-spreadsheet-sheet work-space-sheet`.
Minimalny wariant `pulpit-directory-sheet` w `components/pulpits.css` określa
kolumny zaznaczenia, nazwy, twórcy, widoczności, liczby gadżetów i opisu
oraz ikonę pulpitu 24px. Tabela ma po bokach 15px odstępu i zachowuje
wspólne wysokości wierszy, separatory, podświetlenia oraz przewijanie.
Nagłówek oraz toolbar mają 15px odstępu. Katalog nie ma zakładek
Wszystkie, Ulubione i Moje; pokazuje wszystkie dostępne pulpity.
Przycisk „Filtruj” po lewej otwiera pole widoczności i zatwierdzenie
formularza; wyszukiwarka znajduje się obok niego po lewej. Pod tabelą pasek „Pokaż więcej"
odsłania kolejne porcje po 20 wyników. Checkboxy zaznaczają wczytane
wiersze, bez operacji zbiorczych; doładowanie zachowuje wybór.
React (a w szablonach zgodności `tasks.js`) obsługuje zaznaczenie, stan częściowego wyboru i szerokości kolumn
z osobnym kluczem `pulpits-directory`, wspólnym dla zwykłego i scoped URL.
Katalog nie zawiera menu wiersza ani jego kolumny. Nazwa otwiera pulpit.
Opis jest osobną kolumną,
a pełne teksty są dostępne w `title`. Puste wyniki ukrywają nagłówki i pokazują
komunikat odpowiedni do filtrów lub pustego katalogu. Przegląd pulpitu nadal używa
`dashboard-overview` i gadżetów. Pozostałe warianty `pulpit-*` zachowują tokeny.
Puste stany katalogu używają `pulpit-directory-empty-state`:
ilustracji Material Design 3 `static/img/empty-states/dashboard-empty.webp`
o maksymalnej szerokości 440px, wspólnego `tasks-empty-state__copy` oraz
opisów i akcji dla pustego katalogu lub filtrów. Ilustracja jest
dekoracyjna (`alt=""`), ma przezroczyste tło i skaluje się do szerokości
kontenera na telefonie. Przyciski zachowują `tasks-filter-button` bez
podkreślenia tekstu. Wiersze niepustej tabeli używają dotychczasowych ikon.

Gadżety Pulpitów mają białe, zaokrąglone karty Material Design 3 z delikatnym
obramowaniem. Wewnętrzne powierzchnie korzystają z istniejących tokenów
Ancore. Nagłówek umieszcza ikonę po lewej stronie tytułu, a opis zakresu
pojawia się na początku treści. React i pierwszy render Django współdzielą klasy
`pulpit-gadget`, `pulpit-gadget-header` i `pulpit-gadget-body` oraz ich
style z `components/pulpits.css`. Miniatury w katalogu React używają
tej samej karty. W przeglądzie karty dopasowują wysokość do treści.
Na dużym ekranie zapisana wysokość wyznacza limit, a dłuższa treść
przewija się w karcie. Wiersze przeglądu dopasowują się do wysokości kart.

„Postęp pracy” pokazuje procent, „Zamknięte: X z Y” i pięć liczników
statusów z istniejącymi ikonami. Wizualny wskaźnik liniowy ma odstęp
pomiędzy wypełnieniem i torem oraz punkt na końcu. Natywny `progress`
udostępnia wartość technologiom asystującym. Widok Django współdzieli
`dashboard/includes/work_progress.html` z pulpitem domyślnym. Pusty zakres
pokazuje wszystkie statusy z zerami. „Najbliższe terminy” i „Zaległe zadania”
pokazują segmentowaną listę z tytułem, kluczem zadania, nazwą Przestrzeni i datą.
Cały segment otwiera zadanie. Pusta lista wyświetla komunikat wewnątrz karty.
„Priorytety zadań” używają tego samego układu liczników co „Postęp pracy”
i istniejących ikon priorytetów zadań.
Nowe listy stosują te same segmenty i opcjonalnie pokazują datę lub szczegół,
taki jak wysoki priorytet albo planowane rozpoczęcie. Zestawienia
używają układu liczników, z jednostką przy punktach i minutach. „Tygodniowy
przepływ zadań” pokazuje parę pasków i liczby utworzonych oraz zamkniętych
zadań na każdy dzień. Karta bez wyników zawiera komunikat właściwy dla danego rodzaju.
Menu z wielokropkiem w nagłówku przeglądu zaczyna się od „Odśwież” dostępnego
dla wszystkich oglądających. Następne pozycje to „Edytuj pulpit” i „Ustawienia”,
zgodnie z uprawnieniami. „Usuń pulpit” znajduje się na końcu, pod separatorem.
Po anulowaniu lub zapisaniu układu fokus wraca do wielokropka.
Opis pulpitu pozostaje w ustawieniach i katalogu; przegląd oraz edytor nie
wyświetlają go pod nagłówkiem.
Menu z wielokropkiem nie zawiera „Kopiuj pulpit”. Nawigacja i gwiazdki
pozostają w menu bocznym. Podgląd nie pokazuje uchwytów ani opcji układu.

Aktywny edytor React współdzieli `DashboardCanvas` i klasy `work-summary-*`
z Podsumowaniem Przestrzeni. Siatka ma 12 kolumn, a w edytorze wiersz
ma 48px i odstępy 12px.
W edycji pokazuje kropkowane tło, uchwyt przeciągania po lewej i ikonę
kosza „Usuń gadżet” po prawej w nagłówku kafelka. Uchwyt rozmiaru jest
w prawym dolnym rogu. Uchwyty obsługują także strzałki klawiatury.
Górny pasek zawiera „Dodaj gadżet”, „Anuluj” i „Zapisz układ”. Przyciski
anulowania i zapisu mają wysokość 36px i kapsułowy kształt Refract.
Siatka zaczyna się bezpośrednio pod górnym paskiem. Nie ma wyboru gotowych
układów ani automatycznego
zapisu geometrii. Na wąskim ekranie kafelki układają się pionowo, a zachowany
uchwyt pozwala zmieniać kolejność strzałkami góra/dół.

Dodawanie, usuwanie, pozycja i rozmiar tworzą jeden szkic. Przycisk
usuwania od razu zdejmuje kartę z siatki. „Zapisz układ” zatwierdza
cały szkic, a „Anuluj” przywraca poprzedni stan. Błąd zachowuje szkic.
Pobranie aktualnej wersji wymaga potwierdzenia odrzucenia zmian. Nawigacja
chroni niezapisany szkic. Nowa karta przed zapisem informuje, że dane
pojawią się po zapisaniu układu.

Nagłówki gadżetów zachowują dekoracyjne ikony z `AncoreIcons`, np.
`chart-no-axes-combined` dla „Postępu pracy”. `GadgetKindSelect` przekazuje
ikony do wspólnego dropdownu przez `data-ancore-option-icon`.
Tworzenie pulpitu nie wymaga wybrania dawnego układu kolumn.
Formularz rodzaju gadżetu zawiera `pulpit-gadget-preview`: miniaturę z ikoną
oraz krótki opis, aktualizowane po wyborze rodzaju. Niedostępne źródło ma ikonę
kłódki i komunikat bez nazwy przestrzeni oraz liczników. Opisy oraz standardowa
walidacja formularza pozostają tekstowe.

Pusty pulpit używa wariantu `pulpit-empty-state` wspólnego `tasks-empty-state`:
kolorowa ilustracja `static/img/empty-states/dashboard-empty.webp` i opis
są wyśrodkowane w wolnej przestrzeni pod nagłówkiem. Przegląd kieruje do edycji.
Edytor pokazuje wspólny pusty stan, gdy układ nie zawiera gadżetów.
Przycisk „Dodaj gadżet” na pasku nad siatką przenosi fokus do wyszukiwarki
w prawym panelu i rozwija go w razie potrzeby.
Ilustracja przeglądu pulpitu ma przezroczyste tło i wspólne pole 440×330px,
tak jak puste katalogi Przestrzeni i Pulpitów. Skaluje się do dostępnej szerokości
i wraz z opisem jest wyśrodkowana w treści. Jest dekoracyjna (`alt=""`,
`draggable="false"`); stan opisuje polski tekst.
Typografia pustego pulpitu nawiązuje do wskazanego wzorca Jiry: nagłówek
28px/700 (24px na telefonie), opis 16px z interlinią 1,6 i odstępem 16px
od nagłówka. Używa wspólnego Funnel Sans i koloru `--text-primary`.
Lokalna waga nagłówka nadpisuje globalne 400 wyłącznie w tym pustym stanie.
Przegląd pustego pulpitu zachowuje wyśrodkowaną ilustrację.
W trybie tylko do odczytu ilustracja pozostaje, a opis dotyczy twórcy pulpitu.

Tworzenie pulpitu i konfiguracja gadżetu używają standardowego `app-modal-panel--compact` i
`AncoreTaskModals`: fokus, Escape, inert tła, błędy zapisu, zachowanie szkicu
oraz potwierdzenie zamknięcia niezapisanych zmian. „Osoby z dostępem” jest
widoczne dla „Wybrane osoby”. Formularz gadżetu udostępnia wybór rodzaju,
tytuł, Przestrzeń i przypisanie. Podgląd w formularzu korzysta z nazwy,
opisu i ikony rodzaju z tego samego katalogu co panel dodawania.
Porównywanie szkicu pomija token CSRF, który może się zmienić po błędzie walidacji.
Bezpośredni URL gadżetu otwiera to samo okno nad edytorem, pozostałe nad
katalogiem albo pulpitem;
zamknięcie przywraca adres ekranu tła. `pulpits.js` inicjalizuje się po pierwszym
ładowaniu i `ancore:content-loaded`, odłączając poprzednie listenery.
Utworzenie przechodzi do zapisanego pulpitu z aktualizacją adresu.
Odświeżenie i zapis zachowują częściową nawigację. Bezpośrednie formularze
zachowują istniejącą kontrolę dostępu.

Menu „Pulpity” wykorzystuje istniejący wariant nagłówka Przestrzeni, listy
`sidebar-space-list` i wiersze z `row-actions.js`. Ikona nagłówka zmienia się
na chevron przy hover/fokus; plus otwiera tworzenie pulpitu. Nagłówek nie ma
menu zarządzania. Sekcje pokazują gwiazdki, ostatnie oraz przycisk
„Więcej pulpitów” z ikoną `align-left` i strzałką w prawo, jak „Więcej przestrzeni”.
Otwiera ten sam niemodalny panel z tytułem „Pulpity”, zamknięciem, polem
„Wyszukaj wszystkie pulpity” i linkiem „Wyświetl wszystkie pulpity”.
Wyszukiwanie po nazwie/opisie obejmuje dostępne pulpity aktywnego Workspace
i pokazuje do 20 wyników. Link zachowuje zapytanie i otwiera katalog pulpitów.
Przycisk podświetla się na szaro po otwarciu, bez zaznaczenia aktywnej strony.
„Pulpit domyślny” prowadzi do scoped `/dashboards/default/` osobistego pulpitu
aktywnego Workspace, bez duplikowania go w gwiazdkach i ostatnich twórcy.
Jest aktywny także na `/` oraz w przeglądzie własnego domyślnego rekordu po PK.
Grupy pulpitów i akcje przypisania są usunięte z katalogu, przeglądu, menu
bocznego oraz zarządzania.

Akcja gwiazdki w menu wiersza używa wspólnego `tasks-favorite-toggle` i `aria-pressed`:
oznaczony pulpit ma wypełnioną żółtą ikonę `star-filled` (`#e2b203`), także przy hover/fokusie,
a nieoznaczony zachowuje obrys `star` i zwykły kolor ikony. Ten wariant działa
w menu bocznym i jego zwiniętym panelu, w React oraz pierwszym renderze Django.

`layout.js` synchronizuje zawartość sekcji po częściowej nawigacji, zachowując
stan zwinięcia i fokus. Zwinięte menu otwiera flyout z tymi samymi sekcjami,
unikalnymi ID i działającymi menu wierszy. Globalny `pulpit-navigation.js`
obsługuje osobistą gwiazdkę także poza modułem i po `ancore:content-loaded`,
odłączając listenery. Zapis tworzenia pulpitu i konfiguracji gadżetu aktualizuje menu.
Wspólny flyout ma nagłówek poza przewijanym obszarem,
aby linki i akcje pozostały dostępne również przy wielu pozycjach.

Osobny ekran „Zarządzaj pulpitami”, jego menu boczne oraz wejście w Ustawieniach
Ancore są usunięte. Stare zwykłe/scoped adresy `dashboards/manage/` otwierają
zwykły katalog „Pulpity”, z zachowaniem wyszukiwania, widoczności i numeru strony.
Katalog ma jeden wariant listy i klucz szerokości `pulpits-directory`.
Menu pulpitu w nawigacji bocznej zawiera „Gadżety i układ” oraz „Ustawienia”.
Nie ma osobnej pozycji „Dostępy”; udostępnieniami zarządza się w zakładce
„Udostępnienia” strony ustawień.

„Pulpity” w centrum Ustawień otwierają tabelę zarządzanych pulpitów.
Tabela korzysta z układu katalogu Pulpitów, filtra widoczności, sortowania, wyszukiwarki
i „Pokaż więcej”. Nazwa prowadzi do ustawień wybranego pulpitu.
Formularz renderuje `src/pulpits/SettingsPage.tsx`. Wspólne klasy
`space-settings-page` i `space-settings-panel` zapewniają nagłówek, przewijaną
treść i stopkę formularza. Lewe menu zaczyna się od „Wróć” i pokazuje sekcje
„Ustawienia” i „Udostępnienia” na tym samym poziomie. Menu otwiera się rozwinięte,
zachowując zapisaną preferencję zwinięcia zwykłego menu Workspace.
Ukryty formularz pozostaje zamontowany i zachowuje szkic przy zmianie sekcji,
także przez Wstecz/Dalej. Wyjście chroni dotychczasowe potwierdzenie niezapisanych zmian.
Menu przeglądu i nawigacji przechodzą na tę stronę. Bezpośrednie
zwykłe/scoped URL oraz wariant zarządzania używają tej samej powłoki.
Zapis nie zamyka strony; aktualizuje nazwę w nagłówku i dane menu.
„Wróć” otwiera tabelę w centrum Ustawień z zachowanymi filtrami.
Szablony Django również pokazują pełną stronę i zachowują formularze POST.

„Ustawienia” zawierają nazwę, opis, ikonę, zakres danych, automatyczne
odświeżanie i widoczność („Prywatny — wybrane osoby” albo „Cały Workspace”).
„Udostępnienia” używają tych samych `shared/MemberDirectory`, `shared/SharingDialog`
i pickera osób Workspace co Przestrzenie. Tabela zawiera chroniony wiersz
twórcy, a pasek narzędzi udostępnia przycisk „Udostępnij” i wyszukiwarkę osób.
Tabela wypełnia szerokość i pozostałą wysokość panelu.
Wspólny `space-settings-table-body` zapewnia własne przewijanie tabeli,
a pasek zawiera widoczność, filtr roli, sortowanie i wyszukiwarkę oraz
akcję „Udostępnij”. Po zaznaczeniu „Edytuj” otwiera okno zmiany roli,
a „Usuń” prosi o potwierdzenie odebrania dostępu. Pasek zawija kontrolki na
wąskim ekranie.
Checkboxy pozwalają zaznaczyć każdy wiersz, także właściciela i nagłówek
na liście zawierającej wyłącznie właściciela. Sam wybór nie zmienia uprawnień.
Przyciski roli i odebrania dostępu są wyłączone bez zaznaczenia edytowalnej
osoby. Przy mieszanym zaznaczeniu operują wyłącznie na dozwolonych osobach.
Wyłączone przyciski mają krycie 55%, kursor niedostępnej akcji i nie zmieniają
tła ani ramki po najechaniu. Zaznaczenie edytowalnej osoby przywraca zwykły
wygląd oraz działanie; wariant dotyczy akcji w paskach dostępu Pulpitów i Przestrzeni.
Właściciel, dostęp odziedziczony i niedozwolone dla administratora wiersze
pozostają chronione przy wykonywaniu akcji.
Publiczna widoczność oznacza cały Workspace; prywatna — wybrane osoby.
Przyciski „Udostępnij” i „Zapisz rolę” zapisują operację w jej oknie. Zmiana
widoczności i odebranie dostępu zapisują się po potwierdzeniu w osobnych
oknach. Tabela pokazuje nowy dostęp po pomyślnej odpowiedzi serwera. Błąd
pozostawia okno otwarte do ponowienia operacji. Po konflikcie z innym zapisem
zamknięcie okna uruchamia wczytanie aktualnego dostępu. Ekran umożliwia
ponowienie nieudanego odczytu.
Przy szkicu ustawień kontrolka widoczności wymaga najpierw zapisania
ustawień, a wskazówka wyjaśnia blokadę. Po zapisaniu zmiany widoczności czysty
formularz ustawień pobiera aktualne dane przy kolejnym wejściu.
Układ obejmuje React i pierwszy render Django (przyciski aktywuje React);
formularz zgodności pod tabelą zachowuje własny przewijany obszar.
Udostępnienie i „Zmień rolę” używają ról „Administrator”, „Członek”
i „Obserwator”, z domyślnym członkiem.
Właściciel wybiera wszystkie role; administrator tylko członka i obserwatora,
bez możliwości zmiany innych administratorów i właściciela. Ustawienia są dostępne
właścicielowi i administratorowi; pole widoczności jest wyłączone dla administratora.
Gadżety i układ edytuje również członek, a obserwator ma tylko odczyt.
Usunięcie Pulpitu jest dostępne wyłącznie właścicielowi. Daty nowych udostępnień
są zapisywane, a brak historycznej daty jest pokazywany jako „—”.
Przy widoczności Workspace tabela pokazuje dostęp odziedziczony, bez indywidualnych
akcji. Dawne formularze `access/` pozostają zgodne dla starszych klientów.
Strona ustawień korzysta z układu formularza Przestrzeni: nazwa i widoczność
obok siebie, opis na pełną szerokość pól, następnie zakres danych
i odświeżanie w dwóch kolumnach. Etykiety znajdują się nad kontrolkami,
a opisy i błędy pod nimi. Na wąskim ekranie pola przechodzą do jednej kolumny.
Po lewej jest podgląd ikony 100×100px bez dodatkowego tła,
z przyciskiem „Zmień” pod spodem; tworzenie zachowuje podgląd 68×68px.
Korzysta ze wspólnego `profile-edit-body` oraz
`profile-photo-control`; na telefonie podgląd przechodzi nad pola. Dotyczy to
ustawień i tworzenia Pulpitu. Domyślny wybór to konturowa ikona czterech
kafelków `layout-dashboard`, wyświetlana wspólnym rendererem ikon w podglądzie,
menu i katalogu. Nagłówek strony pulpitu zawiera samą nazwę.
Wybrane emoji zachowują własną grafikę.
Kliknięcie podglądu lub „Zmień” otwiera wspólny `shared/EmojiPicker`:
3145 emoji i wariantów Microsoft Fluent Emoji 3D, dziewięć kategorii,
wyszukiwanie po polskich i angielskich nazwach oraz samym emoji. Wyszukiwanie
ignoruje polskie znaki i wielkość liter. „Ostatnio używane” przechowuje lokalnie
do 32 wyborów, osobno dla konta i Workspace. Siatka pokazuje po 120 elementów;
„Pokaż więcej” udostępnia kolejne. Katalog jest pobierany dopiero po otwarciu
pickera, a błędny odczyt można ponowić. Opcja „Domyślna ikona pulpitu” przywraca
cztery kafelki. Wszystkie nazwy i komunikaty są polskie.

Picker używa wspólnego `Dropdown` i jego top layer, zachowuje modal w tle,
obsługuje strzałki siatki i kategorii, Escape oraz powrót fokusu. Rezerwuje
szerokość 400px już przed wczytaniem katalogu; na wąskim ekranie adapter
ogranicza ją do dostępnego miejsca. Pierwsze i ponowne otwarcie, wyszukiwanie
oraz błąd/ponowienie zachowują tę samą szerokość. Wariant flex ma pierwszeństwo
przed siatką zwykłych menu: przewijają się wyniki, a nagłówek i dolny pasek
pozostają widoczne. Wybrany
symbol jest widoczny w dużym podglądzie, a jego nazwa w pickerze; zapis pozostaje częścią formularza
Pulpitu. Ta sama grafika trafia do nagłówka, katalogu, menu i wyszukiwarki.
`ancore-emoji` używa lokalnych atlasów WebP (64px na symbol), dzięki czemu
wygląd jest niezależny od fontu systemu. Grafika jest dekoracyjna, a przyciski
mają polskie nazwy dla czytników ekranu. Cały zestaw zajmuje około 5 MiB.
Zapisane wcześniej identyfikatory ośmiu ikon nadal działają. Nowe wybory
zapisują Unicode; backend akceptuje wyłącznie symbole z lokalnego katalogu.
Źródła, licencje i generator: [biblioteka emoji](../static/vendor/fluent-emoji/README.md).
Zakres ma opcje „Cały Workspace”,
„Wybrane Przestrzenie” i „Zapisany filtr”. Odpowiedni wybór źródła pojawia
się po wyborze zakresu; ukrycie zachowuje szkic do ponownego przełączenia.
Odświeżanie ma opcje „Wyłączone”, „Co minutę”, „Co 5 minut” i „Co 15 minut”.
Zakres pokazuje budynek Workspace, warstwy Przestrzeni albo lejek filtra,
zarówno w wybranej wartości, jak i na liście opcji. Wyłączone odświeżanie
ma przekreślone koło, a aktywne interwały strzałki odświeżania. Wybór
Przestrzeni używa ich własnych avatarów przez wspólny `SpaceSelectMultiple`;
pusty i zbiorczy wybór mają ikonę warstw. Zapisane filtry mają ikonę lejka.
Domyślnie pozostaje wyłączone; działa w widocznym podglądzie, z pauzą
podczas edycji lub otwarcia modalu. W konfiguracji gadżetu pusta Przestrzeń
ma etykietę „Zakres danych pulpitu”; wybór własnej zastępuje ten zakres.
Wspólny `EmbeddedForm` zapisuje tylko bieżącą sekcję i pozostawia okno otwarte.
Błędy walidacji zachowują szkic i ustawiają fokus na nieprawidłowym polu.
Zamknięcie przez Escape, tło lub przycisk chroni szkice wszystkich zakładek.
Zamknięcie po zapisie odświeża także otwarty edytor i jego rewizję.
Widoczność używa wspólnego selecta z ikonami: `lock` dla „Prywatny”, `users`
dla „Wybrane osoby” i `building-2` dla „Cały Workspace”. Pole „Osoby z dostępem”
pojawia się po wyborze „Wybrane osoby”. Gadżety i ich układ korzystają
z `DashboardView` bezpośrednio na stronie; „Gadżety i układ” otwiera ten sam
edytor. Bezpośredni adres konfiguracji pojedynczego gadżetu używa standardowego
formularza modalnego; menu kafelka nie udostępnia już tego wejścia.

W edycji Pulpitu `shared/WidgetCatalog.tsx` wypełnia prawy panel aplikacji
przez `RightSidebarContent`, z nagłówkiem „Dodaj gadżet”, stałą
wyszukiwarką i osobno przewijaną listą. Wiersze we wspólnej ramce
pokazują ikonę, nazwę, zawijany opis i przycisk dodawania z plusem na
końcu. „Podgląd” rozwija w wierszu rzeczywisty gadżet z oznaczonymi danymi
przykładowymi. Rozwinięty może być jeden podgląd, a zmiana zapytania go zwija.
Przy braku wyników „Wyczyść wyszukiwanie” przywraca listę i fokus pola.
Komunikat o dodaniu pojawia się pod listą.

Katalog korzysta z szerokości i zwijania wspólnego panelu. Do 1100px
„Dodaj gadżet” otwiera szufladę i ustawia fokus w wyszukiwarce. Zapis lub
anulowanie kończy edycję i przywraca domyślną zawartość panelu. Przejście
na inny ekran odmontowuje katalog.

W Podsumowaniu Przestrzeni ten sam komponent pokazuje katalog w `Modal`,
z widocznymi miniaturami, danymi bieżącej Przestrzeni i stanem „Dodano”. Wariant
`widget-catalog-modal` ma do 900px szerokości i 840px wysokości oraz
jednokolumnowe wiersze poniżej 620px. Escape i przycisk zamknięcia modalu
przywracają fokus przyciskowi otwarcia.

Wyszukiwanie ignoruje wielkość liter i polskie znaki. Podglądy skalują się
przez `ResizeObserver` i wyłączają interakcje przez `inert` i `aria-hidden`.
Katalog Pulpitu zawiera 25 rodzajów. Wybrany rodzaj można dodać wielokrotnie,
do limitu 25 kart na pulpit.
Pierwszy render Django pokazuje zapisane pozycje, a `catalog.html`
i kolumnowy kontroler obsługują starsze wejścia.

## Ekrany React podczas migracji

Aktualny zakres i kontrakt danych opisuje [FRONTEND.md](FRONTEND.md).
Przeniesione ekrany zachowują klasy istniejących szablonów. Małe adaptery
są w `static/css/components/react.css`: kontenery `display: contents`,
wyspy selectów i jawne ukrywanie paneli z `hidden`, których dawny
CSS był związany z atrybutami starszego JavaScriptu. Wariant
`tasks-issue-select-wrap` zapewnia kontrolkom zadania ten sam wygląd co wcześniej.
Modale, pasek „Pokaż więcej”, tabela członków i grupy statusów mają współdzielone
komponenty React. Ikony korzystają ze wspólnego zestawu Lucide.

`shared/Icon` renderuje bezpośredni SVG, pobierając glif przez `AncoreIcons`
w odłączonym kontenerze. React zachowuje własność korzenia, a helper nie
podmienia zamontowanego elementu. Brak dodatkowego wrappera zachowuje
selektory `> svg`, rozmiary, kolejność i wyrównanie ikon wspólnego CSS.
Strzałkę grupy obraca istniejący CSS według `aria-expanded`.
`Select.hideLabel` używa `tasks-inline-select` i wariantu `react-select-inline`:
kontenery nie dodają marginesów ani własnych pól do układu flex. Filtry
Przestrzeni zachowują nazwy pól, ikony i zawijanie jak w szablonie.

`react-field-control` jest przezroczysty dla układu; pomoc i błędy należą
do kolumny kontrolki. Kompaktowe modale zachowują układ pionowy.
Backlog i kolumny aktywnego sprintu renderują `StatusGroup` bez dodatkowej
sekcji: działają odstępy między grupami, wysokości list i kolejność
metadanych, akcji oraz końcowego licznika. Komórki miesiąca Kalendarza
używają dotychczasowego tekstowego „+”, dopasowanego do szerokości na telefonie.

Dysk i Dokumenty używają `src/documents/`: zachowane klasy katalogów, ikon SVG,
paneli filtrów/sortowania, osobnego wyboru liczby wierszy i modali. Adapter CSS
odwzorowuje rozmiary bezpośrednich ikon SVG oraz desktopowy układ
etykieta–pole w formularzu. React i include’y Django używają wspólnych
ilustracji SVG typów plików oraz tych samych ikon folderów i dysków.
React obsługuje listę/kafelki, zaznaczenia, panel dysków
z fokusem i Escape, przenoszenie oraz podglądy. Opisy wcześniejszych funkcji
`documents.js`, `office.js` i `office-suite.js` dotyczą szablonów zgodności;
te skrypty pomijają korzeń Reacta. Tekstowy edytor treści oraz zewnętrzne
edytory mają odrębne wyspy DOM. Tworzenie pliku zachowuje katalog i otwiera
nową kartę; blokada popupu pokazuje jeden link do zapisanego dokumentu.

Zarządzanie Workspace renderuje `src/workspaces/`. Zachowuje katalog, lokalne
wyszukiwanie, odsłanianie po 20 przez „Pokaż więcej”, zaznaczenia wczytanych
wierszy i oddzielne przełączanie
kontekstu. Ustawienia korzystają z pełnej strony, menu sekcji po lewej,
wspólnego `PageHeader` oraz `Toolbar`, zgodnie z ustawieniami Przestrzeni.
Tworzenie zachowuje `workplace-create-modal`; dodawanie osoby pozostaje
kompaktowym oknem nad stroną członków. `shared/Modal` ma opcjonalny nagłówek
i klasy dialogu dla powłoki Projektów, z tą samą obsługą fokusu i Escape.
Picker awatara/kadrowania jest wyspą DOM z dotychczasowym wyglądem i helperami.
Escape w kadrze lub podpowiedziach osoby zamyka najpierw ten element.
Pozycjonowanie dropdownu pomija kontenery za przodkiem `position: fixed`,
które nie przycinają kontrolek pełnego modala nad boczną nawigacją.
Powłoka modala wybiera początkowy fokus wyłącznie spośród własnych kontrolek
w widocznych panelach; pomija schowany picker awatara i preferuje aktywną zakładkę.


Lista modułów Workspace używa wariantu `workplace-module-fields` z siatką
`workplace-module-grid`: dwie kolumny kart, a do 767px jedna. Karta zawiera
ikonę ze wspólnego zestawu, nazwę, krótki polski opis i istniejący przełącznik
`tasks-toggle` w kolorze `--system-accent`. Cała etykieta przełącza natywny
checkbox z rolą `switch`; Tab i spacja zachowują obsługę klawiatury, a fokus
wyróżnia kartę. Powierzchnie, obramowanie i odstępy korzystają ze wspólnych
tokenów. Wyłączony moduł ma tło `--panel-bg` oraz przygaszoną ikonę i tekst
(krycie 55%); przełącznik pozostaje w pełni widoczny i aktywny.
Włączenie natychmiast przywraca pełne krycie. Zmiany zapisuje przycisk formularza;
dane modułu pozostają zachowane. React oraz widget `WorkplaceModuleSelect`
pierwszego renderu Django współdzielą opisy i ikony z `MODULE_DETAILS`.
Tabela linków do dołączenia korzysta z tych samych klas w React i w pierwszym
renderze Django. Kontener `workplace-invite-links__scroll` przewija tabelę
poziomo, a formularz tworzenia linku znajduje się pod tabelą.
