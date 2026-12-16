# Standard UI Ancore

## Obowiązujący wzorzec — zacznij tutaj

Nowy ekran składaj z komponentów Ancore i porównuj z najbliższym działającym
ekranem. Otwarta Przestrzeń jest wzorcem nagłówka i zakładek, lista zadań oraz
katalog Dysków wzorcem paska narzędzi, a Tagi wzorcem tabeli danych. Teksty
interfejsu pisz po polsku, używając nazw i etykiet danego modułu.

```text
┌─────────────────────────────────────────────────────────┐
│ Tytuł strony                           Główne działania │
│ Zakładki                              (jeśli potrzebne) │
├─────────────────────────────────────────────────────────┤
│ Licznik · kontrolki · wyszukiwanie            Działania │
├─────────────────────────────────────────────────────────┤
│ Przewijana tabela, lista, karty lub stan pusty           │
├─────────────────────────────────────────────────────────┤
│                     Pokaż więcej (20 / 65)              │
└─────────────────────────────────────────────────────────┘
```

| Element | Komponent i ekran referencyjny |
| --- | --- |
| Nagłówek i zakładki | [PageHeader](../frontend/app/src/shared/PageHeader.tsx), [PageTabs](../frontend/app/src/shared/PageTabs.tsx), [nagłówek otwartej Przestrzeni](../frontend/app/src/spaces/SpaceHeader.tsx) |
| Pasek pod nagłówkiem | [Toolbar i DirectoryToolbar](../frontend/app/src/shared/DirectoryToolbar.tsx), [lista zadań Przestrzeni](../frontend/app/src/spaces/DetailPage.tsx), [Dyski w Ustawieniach](../frontend/app/src/dashboard/DrivesSettingsDirectory.tsx) |
| Tabela danych | [Tagi Przestrzeni](../frontend/app/src/tags/TagsPage.tsx), [data-table.css](../static/css/components/data-table.css) |
| Kolejne wyniki | [LoadMore](../frontend/app/src/shared/LoadMore.tsx), [szablon Pokaż więcej](../backend/core/templates/core/includes/load_more.html), [list_window.py](../backend/core/list_window.py) |
| Okno i formularz | [Modal](../frontend/app/src/shared/Modal.tsx), [FormDialog](../frontend/app/src/forms/FormDialog.tsx), [modal-system.css](../static/css/components/modal-system.css) |
| Pusty wynik | [EmptyState](../frontend/app/src/shared/EmptyState.tsx), [katalog Dokumentów](../frontend/app/src/documents/DirectoryPage.tsx) |

### Nagłówek i zakładki

Przekaż tytuł do `PageHeader.heading`, działania do `actions`, a zakładki
`PageTabs` do `navigation`. Górny wiersz i nawigacja tworzą jedną powierzchnię
`app-page-header-group` z linią pod całością. Standardowy tytuł ma 28 px, a górny
wiersz minimum 68 px. Na telefonie te wartości wynoszą 22 i 50 px.
W widokach Pulpitu, Przestrzeni i zadania rozmiar tytułu dopasowuje się do szerokości nagłówka. Awatar obok tytułu jest zarezerwowany dla otwartej Przestrzeni.
Ikony pozostają w działaniach, odnośnikach powrotu i zakładkach. Na małej
szerokości działania mogą zawinąć się, a zakładki przewijają się wewnątrz nagłówka.

Aktywny odnośnik oznacz `aria-current="page"`. Zakładki przełączające panele
w obrębie strony zachowują semantykę i obsługę klawiaturą właściwą dla danego
komponentu. Stosuj te same klasy w pierwszym renderze.
[page-header.css](../static/css/components/page-header.css),
[szablon otwartej Przestrzeni](../backend/spaces/templates/spaces/base.html)

## Wspólny dolny pasek narzędzi

Pod nagłówkiem używaj `Toolbar` albo `DirectoryToolbar`. Pierwszy renderuje
`div` i pozwala osadzić osobny formularz. Drugi sam jest formularzem.
Kolejność w DOM i na ekranie jest wspólna dla Reacta i Django.

1. `listType` i `listCount` pokazują rodzaj i liczbę wszystkich dostępnych
   wyników po filtrach, przed doładowywaniem, np. „Zadania (36)”.
2. `filters` zawiera kontrolki widoku, „Filtruj”, „Sortuj”, a także informacje
   o zastosowanych filtrach i ich usuwanie w `app-toolbar__summary`.
3. `search` umieszcza wyszukiwarkę za kontrolkami. Przycisk z lupą ustawia
   fokus w polu, a × i Escape zwijają wyszukiwarkę, przywracając fokus na lupę
   i zachowując wpisany tekst. Szablon Django również używa `details`.
4. `actions` i `selectionActions` wyrównują działania do prawej. W trybie
   zaznaczenia `switchOnSelection` pozwala użyć tej samej powłoki dla licznika
   „Zaznaczono (n)” i odpowiednich działań. Dostępność działań wynika z liczby
   zaznaczeń, stanu modułu i uprawnień. Odznaczenie przywraca zwykły pasek
   z dotychczasowymi filtrami.

Używaj `ToolbarFilter` i `ToolbarSort` z istniejącymi polami i opcjami modułu.
`active` i `activeCount` sygnalizują aktywne filtry, a `current` pokazuje
etykietę wybranego sortowania. W formularzowym panelu filtrów `layer={false}`
pozostawia pola wewnątrz formularza. W szablonach zachowaj klasy slotów
`app-toolbar__list-count`, `app-toolbar__controls`, `app-toolbar__search`
i `app-toolbar__actions` oraz atrybuty istniejących adapterów.

Panele filtrowania i sortowania na paskach używają wspólnego układu
`space-task-query`. Komponenty `ToolbarFilterPanel`, `ToolbarFieldSort`
i `ToolbarChoiceSort` obsługują pola, opcje i fokus. Oba przyciski mają
po 112 px szerokości, na telefonie po 98 px, a w kontenerze do 325 px
po 70 px bez dodatkowej strzałki. Pokazują etykiety „Filtruj” oraz
„Sortuj”. Aktywne filtry i sortowanie inne niż domyślne mają to samo tło
i licznik w miejscu strzałki. Licznik sortowania pokazuje 1, ponieważ sortowanie
dotyczy jednego pola. Podpowiedź przycisku „Sortuj” podaje bieżące pole i kierunek.
Lista po lewej pokazuje nazwy i ikony pól. Wybrane pole ma limonkowe podświetlenie.
Po prawej wyszukiwarka nazywa wybrane pole, np. „Szukaj statusu”.
Pola wyboru pozwalają zaznaczyć wiele wartości tam, gdzie obsługuje je filtr.
Listy z jedną dopuszczalną wartością pokazują przyciski jednokrotnego wyboru.
Zmiana wartości lub wyczyszczenie filtrów odświeża wyniki i pozostawia panel
otwarty w React. Zapis warunku tekstowego w Dokumentach zachowuje przycisk
„Zastosuj” dla tego pola. Na wąskim ekranie części otwierają się kolejno,
z nazwą pola i strzałką nad wyszukiwarką opcji.
Przejście do opcji przenosi fokus do wyszukiwarki, a powrót do pól
przywraca go wybranemu polu. Escape zamyka panel i przywraca fokus
przyciskowi „Filtruj”.
W sortowaniu z osobnym kierunkiem wyszukiwarka znajduje się nad polami
po lewej, a po prawej są „Rosnąco” i „Malejąco”. Katalog z gotowymi
trybami pokazuje je w liście „Kolejność”. „Domyślnie” przywraca kolejność
właściwą dla widoku. Zmiana kryteriów zaczyna listę od pierwszej porcji.
Szablony Django zachowują odnośniki i formularze GET, a lokalne tabele
korzystają z istniejących adapterów JavaScript.
[filtry zadań Przestrzeni](SPACES.md#pozostałe-funkcje),
[wspólne panele React](../frontend/app/src/shared/ToolbarQueryPanel.tsx),
[style panelu](../static/css/components/app-toolbar.css)

Pasek pozostaje poza przewijaną listą. Kontrolki mają 40 px wysokości,
odstęp 9 px i pionowe dopełnienie paska 9 px. Do 767 px szerokości ekranu
wartości wynoszą odpowiednio 38, 6 i 8 px. Wymiary pochodzą z `--app-toolbar-*`.
Przy szerokości kontenera poniżej 768 px rozwinięta wyszukiwarka zajmuje pełny
wiersz, a działania pozostają po prawej. `app-toolbar--embedded` zeruje
poziomy padding, gdy zapewnia go kontener nadrzędny.
W ustawieniach Workspace `app-toolbar--footer` oddziela działania od treści
linią i wyśrodkowuje je. Pasek jest ostatnim elementem formularza, pod
przewijanymi polami.
[app-toolbar.css](../static/css/components/app-toolbar.css),
[licznik Django](../backend/core/templates/core/includes/toolbar_list_count.html),
[wyszukiwarka Django](../backend/core/templates/core/includes/toolbar_search_toggle.html),
[obsługa wyszukiwarki](../static/js/toolbar-search.js)

## Tabele według Tagów

Stosuj `app-data-table` dla tabel danych w stronach, panelach i oknach.
Tabela sięga krawędzi swojego panelu. Odstępy nagłówka i paska narzędzi
pozostają niezależne, a szeroką tabelę przewija jej własny kontener.

```text
┌────┬──────────────────┬─────────────────┬───────────────┐
│ □  │ ikona NAZWA      │ ikona KOLUMNA   │ ikona KOLUMNA │
├────┼──────────────────┼─────────────────┼───────────────┤
│ □  │ Wartość          │ Wartość         │ Wartość       │
└────┴──────────────────┴─────────────────┴───────────────┘
```

- **Siatka.** Stosuj `app-table-header` i `app-table-row` oraz oznaczaj
  komórki przez `data-column`, role ARIA albo `app-table-cell`.
- **Natywne `<table>`.** Dodaj `app-data-table--native`, stosuj
  `app-table-heading` wokół ikony i etykiety, a w komórkach kontrolek
  `app-table-control`.
- **Geometria.** Tokeny `--data-table-*` określają podstawowe wiersze
  46 px, tekst 14 px, ikony nagłówka 15 px i kolumny kontrolek 44 px
  (40 px na telefonie).
  Nagłówki mają wielkie litery, wiersze delikatne separatory, a najechanie
  i zaznaczenie używają wspólnego podświetlenia.
- **Zaznaczenie i skróty.** Kolumnę zaznaczenia dodawaj tam, gdzie ekran jej
  używa. Zachowuj dostępne nazwy skrótów i istniejące działania. Menu
  z ikoną trzech pasków i jego kolumna są wycofane. Wariant
  `tasks-directory-menu-sheet` obsługuje siatkę. Istniejące menu „⋯” używa
  wspólnej reguły bez obramowania dla bezpośredniego `data-icon="ellipsis"`.
- **Szerokości.** Zachowuj je dla tabel z uchwytami zmiany rozmiaru.
  `useTableWidths` zapisuje je w `localStorage`. Ustawienia kolumn Tagów
  należą do wariantu `tasks-tag-sheet`.

Grupowane listy zadań bez nagłówków kolumn, kalendarz, oś czasu, tablice
i zawartość arkuszy zachowują własną strukturę.
[tabela Tagów w Django](../backend/tasks/templates/tasks/includes/tag_directory.html),
[zmiana szerokości kolumn](../frontend/app/src/shared/table.tsx),
[buttons.css](../static/css/components/buttons.css)

W „Ustawienia Ancore → Dyski” kolumna „Typ” znajduje się po nazwie dysku.
Tabela przewija się we własnym kontenerze na wąskich ekranach.

## Jeden mechanizm kolejnych wyników: „Pokaż więcej”

Pierwsza porcja obejmuje 20 pozycji. Pasek pod listą lub grupą pokazuje
„Pokaż więcej” i licznik wczytanych oraz wszystkich wyników. Kliknięcie
doładowuje kolejne 20, zachowując widoczne wiersze i zaznaczenia. Zmiana
wyszukiwania, filtrów lub sortowania rozpoczyna nowe okno od pierwszej porcji.
Pasek zastępuje numery stron, strzałki paginacji i wybór rozmiaru strony.

Zachowaj stan „Wczytywanie…”, zablokuj ponowne żądanie w trakcie odczytu
i udostępnij ponowienie tym samym przyciskiem po błędzie. Po ostatnim odczycie
pasek pokazuje komplet wyników. Lista mieszcząca się w pierwszej porcji
może go pominąć. Obsługa klawiaturą i komunikat błędu pozostają przy liście.

Dla typowej listy serwerowej korzystaj z `core.list_window`. Kolejny URL
zachowuje parametry wyszukiwania, filtrów i sortowania, zwiększa limit
i działa również jako zwykły link w pierwszym renderze. Katalog Workspace
odsłania wyniki lokalnie, a powiadomienia używają kursora serwera.
[load-more.css](../static/css/components/load-more.css),
[kontrakt doładowywania](FRONTEND.md#wspólne-doładowywanie-wyników)

<a name="6-modale"></a>

## Modale i formularze

`Modal` udostępnia wspólną powłokę `app-modal-panel` z nagłówkiem,
przewijaną treścią i stopką. Domyślny rozmiar to `panel`. Dla krótkiej
operacji jest `size="compact"`, a `FormDialog` wybiera go z `schema.compact`.
Geometrię, powierzchnię i odstępy określają tokeny `--app-modal-*`
i `--app-dialog-*`. Tytuł standardowego panelu ma 22 px i wersaliki.
Na dużym ekranie nagłówek z bezpośrednim `h2` wyróżniają ukośne paski.
Wspólne pola mają ciemną powierzchnię, ramkę 1 px, limonkowe wskazanie
fokusu i osobne stany błędu oraz blokady. Potwierdzenia korzystają
ze wspólnego `showConfirmModal`.
Na stronie potwierdzenia Django przycisk destrukcyjny używa
`app-action-destructive`, który korzysta z tych samych kolorów co modal.

```text
┌─────────────────────────────────────────────────────┐
│ Tytuł okna                                  Zamknij │
├─────────────────────────────────────────────────────┤
│ Tytuł [pole]                   Widoczność [wybór]   │
│ Opis  [pole na pełną szerokość]                      │
│ Etykieta [kontrolka]           Etykieta [kontrolka]  │
│           Błąd pod kontrolką                        │
├─────────────────────────────────────────────────────┤
│                                    Anuluj   Zapisz  │
└─────────────────────────────────────────────────────┘
```

- `FormLayout` umieszcza tytuł lub nazwę i opcjonalną widoczność na początku.
  Opis zajmuje pełną szerokość, a dalsze pola układają się parami. Na wąskim
  ekranie formularz ma jedną parę etykieta–kontrolka w wierszu, z etykietą
  po lewej. Szablony Django korzystają z tych samych klas `app-form-*`.
- `Modal` i `AncoreTaskModals` obsługują fokus w oknie, Escape, nieaktywne tło,
  zatrzymanie zamknięcia w trakcie zapisu i potwierdzenie porzucenia szkicu.
  Przed rozpoczęciem asynchronicznego otwierania przechwyć przycisk, zanim
  stanie się nieaktywny, i przekaż go jako `returnFocus`.
- Wspólne klasy przycisków określają wygląd akcji głównej, anulowania
  i operacji destrukcyjnej. Nazwa przycisku opisuje wykonywaną akcję,
  np. „Utwórz”, „Zapisz” lub „Usuń”.

W oknie „Dodaj osoby” do Workspace wybór z podpowiedzi przenosi konto na listę
pod polem wyszukiwania. Każdy wiersz zachowuje awatar, nazwę, e-mail i przycisk
usunięcia z wyboru. Fokus wraca do wyszukiwania po dodaniu lub usunięciu osoby.
Pole „Rola” dotyczy całej listy. Na małej szerokości pola układają się pionowo.
[style listy wyboru](../static/css/components/workplace-team.css)

Workspace, Przestrzenie, Dyski, Pulpity i Filtry korzystają ze wspólnych
widoków „Udostępnienia” i „Linki do dołączenia”. W górnym menu ustawień te pozycje
prowadzą do osobnych ekranów, a pod wspólnym nagłówkiem są pasek narzędzi
i tabela. Dostęp dziedziczony ma informację o źródle uprawnień, a akcje zależą
od roli użytkownika i widoczności zasobu.
[ekrany udostępniania](../frontend/app/src/workspaces/TeamSettings.tsx),
[tabela osób](../frontend/app/src/workspaces/TeamTable.tsx)

[formularze Django](../backend/core/templates/core/includes/modal_form_fields.html),
[task-modals.js](../static/js/task-modals.js),
[modal.js](../static/js/modal.js),
[buttons.css](../static/css/components/buttons.css)

## Klawiatura i błędy formularzy

Zapewnij widoczny fokus, dostępną nazwę każdego przycisku z samą ikoną
i logiczną kolejność przejścia po kontrolkach. `Dropdown` w formularzu
obsługuje otwarcie strzałką w dół, zwijanie po wyjściu fokusu i Escape
z powrotem do przycisku. Edycja tekstu i natywne pola wyboru zachowują
własną obsługę klawiszy.

Błąd pokaż pod kontrolką i połącz z nią przez `aria-invalid` oraz
`aria-describedby`. Dla `Select` przekaż je do widocznego przycisku.
Dotyczy to również każdego błędnego pola w grupach, np. obu dat zakresu.
W Django używaj jednego ID komunikatu błędu dla danego pola.
Po nieudanym zapisie `focusFormError` przenosi fokus do pierwszego
widocznego, aktywnego pola z błędem albo do komunikatu ogólnego
`role="alert"`. Formularz zachowuje szkic i możliwość ponowienia.
[Dropdown](../frontend/app/src/shared/Dropdown.tsx),
[Select](../frontend/app/src/shared/Select.tsx),
[FormDialog i focusFormError](../frontend/app/src/forms/FormDialog.tsx)

## Wspólny wzorzec pustej strony

Główny pusty wynik zajmuje obszar treści i korzysta z `EmptyState`.
Wariant `tasks-empty-state--illustrated` pokazuje dekoracyjną ilustrację,
tytuł i opis w `role="status"`. Komunikat dopasuj do przyczyny, np. do
pustego katalogu albo braku wyników po filtrach. Na wąskim ekranie
ilustracja skaluje się do kontenera, a niska treść może się przewijać.

W ustawieniach Workspace, Przestrzeni, Dysku i Pulpitu widok „Linki do
dołączenia” pokazuje ilustrację pod nagłówkami tabeli, gdy lista aktywnych
linków jest pusta. Aktywny link jest niewygasły, nieunieważniony i ma
dostępne użycia. Pusty stan zaprasza do utworzenia linku tylko przy dostępnej
akcji. Przy dziedziczeniu widok wskazuje źródło dostępu. Brak wyników
wyszukiwania lub filtrowania ma krótki komunikat pod tabelą.

Listy Workspace, Przestrzeni, Dysków, Pulpitów i Filtrów w centrum Ustawień
pokazują dekoracyjną ilustrację, gdy lista jest pusta i nie ma aktywnego
wyszukiwania ani filtra. Przy braku dopasowań używają wariantu tekstowego
`tasks-empty-state--text-only` (`showIllustration={false}` w React).
Pierwszy render Django stosuje te same warianty.

Akcje tworzenia, przejścia i filtrowania należą do istniejącego nagłówka,
paska narzędzi lub nawigacji. Błąd zachowuje własny komunikat i akcję
ponowienia. Małe sekcje, kolumny tablicy, powiadomienia i listy wyboru
korzystają z kompaktowych stanów właściwych dla swojego układu.
[tasks.css](../static/css/components/tasks.css),
[ilustracje pustych stanów](../static/img/empty-states/README.md)

W `EmptyState` wybieraj `illustration="spaces"` dla Przestrzeni,
`illustration="drives"` dla listy Dysków i `illustration="documents"`
dla plików, folderów i Dokumentów.

Puste widoki Marathon V1 korzystają z osobnych ilustracji WebP z kanałem
alfa i proporcjami 4:3. Wyświetlaj je w ich własnych kolorach, bez filtrów.
W widoku „Dla ciebie” z dwiema pustymi sekcjami szerokość obu grafik
dopasowuje się do wysokości ekranu. Pierwszy render Django oraz React
korzystają z tych samych plików. Awatary, banery i miniatury załączników
zachowują własne kolory.

## Ilustracje szablonów Przestrzeni

Karty i podsumowanie w [kreatorze Przestrzeni](SPACES.md#tworzenie-przestrzeni-i-wybór-szablonu)
korzystają z [sześciu ilustracji WebP](../static/img/space-templates/README.md)
z przezroczystym tłem. `object-fit: contain` pokazuje cały przedmiot bez
kadrowania. Kropkowane tło należy do karty. Miniatura w drugim kroku
zachowuje oryginalne kolory i proporcje obrazu.

## Krótkie powiadomienia

Django Messages i `showNotification` korzystają ze wspólnego stosu w prawym
dolnym rogu. Zwykła informacja używa `role="status"`, a błąd `role="alert"`.
Komunikat ma przycisk zamknięcia, domyślnie znika po 5 s i wstrzymuje
odliczanie podczas najechania lub fokusu. Długi tekst zawija się, a animacje
uwzględniają `prefers-reduced-motion`.
[Toasts](../frontend/app/src/shell/Toasts.tsx),
[notifications.css](../static/css/components/notifications.css)

Komunikaty o wyniku bieżącej operacji oraz centrum powiadomień mają osobne
miejsca w powłoce. Centrum powiadomień obsługuje przegląd i filtrowanie
powiadomień użytkownika.
[NotificationPanel](../frontend/app/src/shell/NotificationPanel.tsx),
[globalne panele](FRONTEND.md#globalne-wyszukiwanie-powiadomienia-i-sticker)

## Wspólna powłoka React

Górny pasek łączy logo ANCORE, przełącznik Workspace, główną nawigację,
wyszukiwarkę, Sticker, powiadomienia, Ustawienia i profil. Logo prowadzi
do domyślnego Pulpitu lub „Dla ciebie”. Treść strony zaczyna się przy lewej
krawędzi z odstępem `--app-shell-gap`. Nie ma tam panelu ani uchwytów.

Na szerokim ekranie pozioma nawigacja zawiera linki „Dla ciebie”, „Kalendarz”,
„Dysk” i „Dokumenty” oraz rozwijane menu „Pulpity”, „Przestrzenie” i „Filtry”.
Menu tych kolekcji zawierają sekcje „Oznaczone gwiazdką” i „Ostatnie”,
wyszukiwanie pod „Więcej…” oraz akcja tworzenia dla uprawnionych osób.
W Ustawieniach to samo miejsce zajmują „Wróć” i lista dostępnych sekcji.
Przy szerokości do 1199 px „Menu” rozwija te same opcje pod paskiem.
W React klawisz Escape zamyka bieżące menu i przywraca fokus jego przyciskowi.
Przejście na inny ekran zamyka menu. Pierwszy render Django używa natywnych elementów
`details` do rozwijania menu i wyboru Workspace.
[core/base.html](../backend/core/templates/core/base.html),
[Shell](../frontend/app/src/shell/Shell.tsx),
[TopNavigation](../frontend/app/src/shell/TopNavigation.tsx),
[nawigacja Django](../backend/core/templates/core/includes/top_navigation.html),
[odnośnik „Wróć”](../backend/core/templates/core/includes/settings_back.html),
[style nawigacji](../static/css/layout/top-navigation.css)

Na pasku widać tylko przycisk „Szukaj” z ikoną lupy. Kliknięcie lupy,
⌘K, Ctrl+K lub `/` rozwija pole nad nawigacją i ustawia w nim kursor.
Wyniki zajmują tę samą szerokość co pole. Nagłówek zachowuje jeden wiersz
także na telefonie, gdzie wyszukiwarka rozwija się na całą szerokość paska.
Po prawej stronie pola jest tylko przycisk „Zamknij”. Przycisk i Escape
zwijają pole i przywracają fokus lupie. Kliknięcie poza wyszukiwarką też ją
zwija. Fraza pozostaje w polu do usunięcia tekstu lub przejścia na inny ekran.
Animacja uwzględnia `prefers-reduced-motion`.
Wyniki z Dokumentów i Dysku pokazują [ikony Marathon z katalogu](#katalog-i-edytor-dokumentów)
w rozmiarze 24 px. Pliki zachowują symbol i kolor formatu, dyski i foldery
swój kolor, a foldery z plikami także kartkę w środku. Nagłówki grup i skróty
nawigacji zachowują ikony Lucide.
[Search](../frontend/app/src/shell/Search.tsx),
[style wyszukiwarki](../static/css/components/global-search.css)

Pasek strony i obszary przewijania składaj wewnątrz istniejącej treści powłoki.
Domyślny prawy panel zawiera mini kalendarz i „Plan na dziś”. Szczegóły zadania,
wybrane ustawienia i edytor Pulpitu mogą go wykorzystać na potrzeby swojego
widoku. Domyślna szerokość wynosi 296 px lub 342 px dla właściwości zadania.
`useShellLayout` zarządza szerokością, zwijaniem i fokusem prawego panelu.
Na wąskim ekranie panel działa jako szuflada. Przeglądarka zachowuje lokalnie
ustawienia szerokości i zwinięcia prawego panelu na komputerze.
[TodaySidebar](../frontend/app/src/shell/TodaySidebar.tsx),
[useShellLayout](../frontend/app/src/shell/useShellLayout.ts),
[układ paneli](../static/css/layout/panels.css),
[responsywność powłoki](../static/css/layout/responsive.css)

<a name="ekrany-react-podczas-migracji"></a>

### Pierwszy render i nawigacja

Django dostarcza pierwszy HTML i dane startowe. Powłoka React pobiera
kolejne ekrany przez JSON, korzystając z tych samych adresów i arkuszy
ekranu. Zachowuj nazwy pól i atrybuty istniejących adapterów w szablonach.
W React kontrolki montuj w cyklu życia komponentu, a adaptery poza jego
DOM inicjalizuj przy pierwszym załadowaniu i na `ancore:content-loaded`,
jeśli działają także po przejściu wewnątrz aplikacji. Usuń nasłuchiwanie po
odmontowaniu i unikaj wielokrotnej inicjalizacji.

Ikony, selecty i nawigację obsługuj przez dostępne `AncoreIcons`,
`AncoreCustomSelect` i `AncoreApp`. Ukryte etykiety selectów zachowują
geometrię `tasks-inline-select` przez `react-select-inline`.
[shell/navigation.ts](../frontend/app/src/shell/navigation.ts),
[cykl życia frontendu](FRONTEND.md#podział-źródeł-i-cykl-życia)

## Style, tokeny i ikony

`style.css` importuje lokalne fonty, zmienne, reset, układ, komponenty
i motyw. Po `theme/elestio.css` importuje m.in. `modal-system.css`,
`page-header.css`, `data-table.css` oraz `app-toolbar.css`. Następnie zawiera
własne reguły globalne. Pierwszy render dołącza też arkusze ekranu z rejestru
`page_styles` i `react.css`. Na końcu `core/base.html` ładuje motyw Marathon V1
dla [powłoki i wspólnych kontrolek](../static/css/theme/marathon.css),
[pulpitów](../static/css/theme/marathon-pulpits.css) oraz
[Przestrzeni i zadań](../static/css/theme/marathon-spaces.css).
Końcowy styl zależy od kolejności importów,
specyficzności i `!important`. Przed zmianą sprawdź regułę, która faktycznie
wygrywa.
[style.css](../static/css/style.css),
[elestio.css](../static/css/theme/elestio.css),
[rejestr stylów ekranów](../backend/core/shell.py)

| Obszar | Tokeny i wzorzec |
| --- | --- |
| Typografia | Lokalny Funnel Sans w `--font-family-ui`, Funnel Display w `--font-family-display`, podstawowe rozmiary 13, 14 i 15 px. Duże nagłówki używają `--marathon-display`, a klucze i etykiety `--marathon-mono`. |
| Kolor | Ciemne tło `#0c0d0e`, karty `#191a1c`, limonkowy `--system-accent` (`#c0fc16`), szare interakcje `--system-interaction`, tekst `--text-primary`. Na jasnym akcencie używaj `--text-inverse`. |
| Powierzchnie | `--bg-main`, `--card-bg`, `--panel-bg`, `--border-color` i `--radius`. Statusy, tagi i terminy mają własne kolory związane z danymi. |
| Akcje i pola | Przyciski korzystają z `--marathon-button`, `--action-height`, `--action-padding`, `--action-gap` i ikon 18 px. Główna akcja tekstowa ma ścięty narożnik `--marathon-cut`. Przyciski pomocnicze używają `--control-surface` i `--control-border`, a pola `--field-surface` i `--field-border`. |
| Geometria | `--app-page-padding-x` dla odstępów stron, `--app-toolbar-*` i `--data-table-*` dla pasków i tabel, `--app-shell-*` dla powłoki. Układ uwzględnia `--app-ui-scale`. |

[variables.css](../static/css/base/variables.css),
[fonts.css](../static/css/base/fonts.css)

Stosuj lokalne ikony Lucide przez `Icon` w React i `data-icon` w Django.
Nazwę działania przypisuj przyciskowi lub odnośnikowi, a dekoracyjną ikonę
pomijaj w nazwie dostępności. Awatary, wybór koloru i emoji mają wspólne
komponenty z odpowiadającymi im wariantami Django. Wybieraj wariant
najbliższy istniejącemu zastosowaniu.
[Icon](../frontend/app/src/shared/Icon.tsx),
[mapa ikon](../scripts/assets/lucide-icon-map.json),
[Avatar](../frontend/app/src/shared/Avatar.tsx),
[ColorControl](../frontend/app/src/shared/ColorControl.tsx),
[EmojiPicker](../frontend/app/src/shared/EmojiPicker.tsx)

### Awatary Marathon V1

[AvatarControl](../frontend/app/src/shared/AvatarControl.tsx) i
[szablon Django](../backend/core/templates/core/includes/avatar_presets.html)
pokazują po 30 motywów. Przestrzenie i Workspace współdzielą przedmioty
z klasy `space-avatar-art`, a profile osób korzystają ze zwierząt z klasy
`user-avatar-art`. [Wspólna siatka](../static/css/components/space-avatars.css)
mieści dziesięć ikon w rzędzie w pełnym oknie wyboru. Na telefonie liczba
kolumn zależy od szerokości okna.

Każda seria ma dwa arkusze WebP. Pierwszy zawiera 6 × 4 motywy, drugi 3 × 2.
CSS pokazuje środkowe 180 × 180 px z każdego pola 192 × 192 px, aby przy
skalowaniu nie pokazywać sąsiednich grafik. Zachowuj kolejność kluczy
i pierwszeństwo własnych zdjęć. Prompty ImageGen i parametry eksportu
są w katalogach [Przestrzeni](../static/img/space-avatars/PROMPT.txt)
i [profili](../static/img/user-avatars/PROMPT.txt).

### Banery Marathon V1

[Panoramy](../static/img/banners/README.md) mają osobne kadry dla nagłówków
Przestrzeni i profili. W [nagłówku](../static/css/theme/marathon-spaces.css)
przyciemnij obszar za tekstem i przyciskami. Przy nazwach dłuższych niż 22 znaki
stosuj mniejszy krój i pozwól tytułowi zawinąć się na kolejne wiersze.
W [edytorze profilu](../frontend/app/src/accounts/BannerEditor.tsx) podgląd
zachowuje proporcje 4:1. Przyciski z miniaturami pojawiają się pod suwakiem
powiększenia. Zapis i anulowanie korzystają ze wspólnej stopki edytora zdjęć.

## Przestrzenie

`SpaceHeader` składa nagłówek, awatar i zakładki z danych Przestrzeni.
Dostępne widoki i nazwy zależą od konfiguracji oraz uprawnień. Wiersze
i karty identyfikują zadanie kolejno przez priorytet, klucz, stan i tytuł.
Klucz i tytuł zachowują dotychczasowe wejście do zadania. Szczegóły i osobna
edycja korzystają z widoków zadań, a panel właściwości pozostaje częścią
wspólnej powłoki. W wąskim kontenerze listy metadane przechodzą pod
tytuł. W szczegółach nazwa zadania jest nagłówkiem strony, a „Opis”,
„Załączniki” i „Czat” są nagłówkami sekcji. Karty plików w zadaniu i jego
komentarzach korzystają z tych samych ikon Marathon (24 px) co
[lista Dokumentów](#katalog-i-edytor-dokumentów), również przed wysłaniem
i przy ponawianiu próby. Miniatury obrazów ładują się na żądanie z tego
samego chronionego adresu co plik. W zadaniu miniatura jest obok ikony,
a w wysłanym komentarzu zastępuje kartę pliku.
[SpaceHeader](../frontend/app/src/spaces/SpaceHeader.tsx),
[wiersz i karta](../frontend/app/src/spaces/Item.tsx),
[szczegóły zadania](../frontend/app/src/tasks/TaskPage.tsx),
[edycja zadania](../frontend/app/src/tasks/EditPage.tsx),
[Przestrzenie](SPACES.md)

### Wspólny pasek widoków Przestrzeni

`ViewToolbar` przekazuje kontrolki widoku do wspólnego `Toolbar`. Dotyczy
to Podsumowania, Listy zadań, Tablicy, Backlogu, Osi czasu, Raportów i Tagów
stosownie do funkcji widoku. Raporty umieszczają filtrowanie po lewej,
odświeżanie i eksport po prawej. Oś czasu używa wspólnego wariantu
przełącznika segmentowego dla skali. Zakładka „Dokumenty” zachowuje
nagłówek Przestrzeni i wspólny pasek Dysku.
[ViewToolbar](../frontend/app/src/spaces/ViewToolbar.tsx),
[Raporty](../frontend/app/src/spaces/ReportsView.tsx),
[Oś czasu](../frontend/app/src/spaces/TimelineView.tsx)

### Dolny pasek stron Przestrzeni

Lista zadań doładowuje osobno 20 pozycji w każdym stanie. Backlog ma
niezależne porcje dla sekcji i sprintów. Pasek pod grupą pozostaje
w jej widocznej szerokości także wtedy, gdy same wiersze przewijają się
poziomo. Doładowanie zachowuje pozycję przewijania, zwinięcia grup
i zaznaczenia dostępnych zadań. Tablica pokazuje wszystkie zadania
z bieżącego zakresu, a „Utwórz zadanie” w kolumnie korzysta z jej stanu
i uprawnień. W Scrum to działanie jest dostępne w aktywnym sprincie.
[DetailPage](../frontend/app/src/spaces/DetailPage.tsx),
[lista zadań w Django](../backend/spaces/templates/spaces/task_list.html),
[Backlog w Django](../backend/spaces/templates/spaces/backlog.html)

### Ustawienia procesu pracy

W ustawieniach Przestrzeni „Proces pracy” udostępnia „Stany” i „Mapę”.
Tabela i mapa korzystają ze wspólnego szkicu konfiguracji. Mapa zachowuje
obsługę klawiaturą oraz sterowanie powiększeniem i przesunięciem.
[ustawienia Przestrzeni](../frontend/app/src/spaces/SettingsPage.tsx),
[mapa procesu](../frontend/app/src/spaces/WorkflowBoard.tsx),
[kontrakt procesu pracy](FRONTEND.md#proces-kanban-i-blokady-przestrzeni)

## Katalog i edytor Dokumentów

Dysk i Dokumenty współdzielą widoki listy oraz kafelków, pasek w zwykłym
trybie i trybie zaznaczenia, a także formularze plików. Wybór dotyczy
wczytanych pozycji. Akcje są dostępne zgodnie z uprawnieniami i liczbą
zaznaczeń. Lista korzysta ze wspólnej tabeli, a przełączenie na kafelki
zachowuje układ właściwy dla kart. Wybór listy lub kafelków jest zapamiętywany
w sesji Django dla użytkownika, Workspace i zakresu widoku. Osadzony Dysk
w zakładce „Dokumenty” korzysta z nagłówka Przestrzeni. Ustawienia samodzielnego
dysku używają wspólnego układu ustawień z „Wróć” w górnej nawigacji.
Ikony plików, folderów i dysków mają ścięte narożniki i ukośne pasy Marathon.
[Komponenty React](../frontend/app/src/documents/Icons.tsx) i szablony Django
korzystają z [jednego arkusza SVG](../static/img/documents/marathon.svg).
Lista i panel dysków korzystają z ikon 24 px, a skróty tworzenia z ikon 26 px.
Kafelki i podglądy koloru skalują te same symbole. Kolor i znak wewnątrz
ikony wskazują format pliku. Zwykły PDF ma napis „PDF”, a formularz PDF
znak zaznaczenia. Otwarty folder z kartką oznacza obecność plików.
[Style katalogu](../static/css/components/documents.css) rozjaśniają ciemne
kolory na ekranie, zachowując zapisaną wartość. W prawym panelu ikona
aktywnego dysku przejmuje limonkowy kolor nazwy. Przyciski działań i nagłówki
kolumn zachowują ikony Lucide.

[katalog Dysku i Dokumentów](../frontend/app/src/documents/DirectoryPage.tsx),
[wiersze i kafelki](../frontend/app/src/documents/Rows.tsx),
[ustawienia Dysku](../frontend/app/src/documents/SettingsPage.tsx),
[szablon Dysku](../backend/documents/templates/documents/library.html),
[obsługa widoku po stronie Django](../backend/documents/views.py)

Pełny edytor otwiera się w osobnej karcie. Jego własny pasek pokazuje powrót
i nazwę pliku. Nazwę można edytować z klawiatury, jeśli pozwala
na to rola, a błędy pojawiają się przy pasku. Powrót zachowuje właściwy
moduł lub folder. Starszy edytor tekstowy i podglądy korzystają ze swoich
powłok.
[SuitePage](../frontend/app/src/documents/SuitePage.tsx),
[szablon pełnego edytora](../backend/documents/templates/documents/office/suite.html),
[Dysk, Dokumenty i edytory](FRONTEND.md#dysk-dokumenty-i-edytory),
[pełne edytory](OFFICE.md)

<a name="15-pulpity"></a>

## Pulpity

Katalog Pulpitów korzysta ze wspólnego nagłówka, paska i tabeli. Przegląd
pokazuje nagłówek z ilustracją stacji i nazwą z danych Pulpitu.
Gadżet postępu z wynikiem ma limonkowe tło i segmentowany pasek.
Wykres tygodniowy ma pionowe słupki przy szerokości karty od 390 px,
a w węższych kartach poziome. Edytor
Pulpitów oraz edycja Podsumowania Przestrzeni używają `DashboardCanvas`
i `WidgetCatalog`. Katalog w prawym panelu pokazuje podglądy gadżetów.
Zachowuj obsługę klawiaturą dla dodawania, przesuwania i zmiany rozmiaru
oraz dostępne wyjścia z edycji.
Bez JavaScriptu przycisk „Działania” zachowuje wielokropek i otwiera natywne
menu przy przycisku.
Menu zmienia stronę otwarcia w pobliżu krawędzi. W przeglądarkach z natywnym
popoverem bez pozycjonowania względem kotwicy menu otwiera się na środku ekranu.
[katalog Pulpitów](../frontend/app/src/pulpits/DirectoryPage.tsx),
[przegląd i edycja](../frontend/app/src/pulpits/DetailPage.tsx),
[natywne działania](../backend/dashboard/templates/dashboard/pulpits/actions.html),
[DashboardCanvas](../frontend/app/src/shared/DashboardCanvas.tsx),
[WidgetCatalog](../frontend/app/src/shared/WidgetCatalog.tsx),
[Podsumowanie Przestrzeni](FRONTEND.md#konfigurowalny-pulpit-przestrzeni)

## Konta w React

Logowanie, rejestracja, wybór i tworzenie Workspace oraz zaproszenie
korzystają ze wspólnej powłoki Marathon V1 w `AuthLayout` i `accounts/auth_base.html`.
Na komputerze obok formularza znajduje się portret, a na telefonie grafika
tworzy niski baner nad formularzem. Obraz i znak ANCORE pochodzą z
[lokalnych zasobów](../static/img/marathon/) i działają bez JavaScriptu.
Zachowuj etykiety
formularza, autouzupełnianie, kontrolkę pokazywania hasła i komunikaty walidacji.
Profil korzysta z powłoki aplikacji, z awatarem, banerem i kontrolką
obecności w treści. Zdjęcia i baner używają istniejących edytorów obrazu.
[AuthLayout](../frontend/app/src/accounts/AuthLayout.tsx),
[auth_base.html](../backend/accounts/templates/accounts/auth_base.html),
[auth.css](../static/css/components/auth.css),
[Profil](../frontend/app/src/accounts/ProfilePage.tsx),
[API i interfejs kont](FRONTEND.md#api-i-interfejs-kont)

## Pozostałe punkty odniesienia

| Ekran | Wzorzec i źródło |
| --- | --- |
| Kalendarz | Nawigacja po datach i wyszukiwanie po lewej, przełącznik „Dzień / Tydzień / Miesiąc / Rok” po prawej we wspólnym pasku. Prawy panel pochodzi z powłoki. [CalendarPage](../frontend/app/src/calendar/CalendarPage.tsx), [calendar.css](../static/css/calendar.css) |
| Filtry | Katalog i wyszukiwanie zadań mają wspólne nagłówki i paski. Zapisany filtr ma własną stronę ustawień oraz edytor warunków. [Katalog](../frontend/app/src/filters/DirectoryPage.tsx), [wyszukiwanie](../frontend/app/src/filters/SearchPage.tsx), [Filtry](FILTERS.md) |
| „Dla ciebie” | Nawigacja wewnętrznych paneli i tabele pozostają w treści ekranu. Nagłówki dat, grupy zadań i sekcja „Przestrzenie” mają wspólne odstępy po bokach. [ForYouPage](../frontend/app/src/dashboard/ForYouPage.tsx), [dashboard.css](../static/css/components/dashboard.css) |
| Ustawienia i Workspace | Kategorie i „Wróć” w górnym menu oraz wspólne tabele członków. Dostępność działań wynika z roli. [centrum Ustawień](../frontend/app/src/dashboard/SettingsPage.tsx), [tabela członków](../frontend/app/src/workspaces/TeamTable.tsx), [role Workspace](TEAMWORK.md) |
| Błędy HTTP | Uproszczona powłoka z logo, kodem, polskim komunikatem i powrotem do strony głównej. Działa bez JavaScriptu i wspólnej powłoki zalogowanego użytkownika. [szablon błędu](../backend/core/templates/core/http_error.html), [http-error.css](../static/css/components/http-error.css) |

## Kreator w terminalu

[Instalator serwerowy](PRODUCTION.md#instalacja) wyświetla
[ekran przygotowania](../deploy/cli/bootstrap.sh) już podczas sprawdzania Dockera
i pobierania Go. Po kompilacji interfejs przejmuje [Bubble Tea](../deploy/cli/tui/view.go).
Oba widoki korzystają z motywu Marathon V1. Limonkowy znak i jasny napis
odwzorowują [logo aplikacji](../static/img/marathon/ancore-na-ciemnym.svg)
za pomocą bloków Unicode. Powłoka czyta te same pliki, które Go osadza
w programie. [Mniejszy wariant](../deploy/cli/tui/compact.txt) ma 76 × 7 znaków,
a [większy](../deploy/cli/tui/wide.txt) 104 × 10. W każdym wierszu znak `|`
oddziela symbol od napisu. Przy wyświetlaniu zastępują go cztery spacje.

Na ciemnym tle limonka (`#c0fc16`) wyróżnia bieżący krok, aktywne pole,
wybór w podsumowaniu i skróty klawiaturowe. Kolor błędu (`#ff8468`) wskazuje
pole wymagające poprawy i komunikat. Powłoka dobiera kolory w
[setup.sh](../deploy/cli/setup.sh), a Bubble Tea dopasowuje je do możliwości
terminala. Pełne bloki paska oznaczają ukończone etapy, a ruchomy znacznik
pokazuje bieżący etap. Komunikaty Dockera są ukryte. Panel końcowy
z wynikiem pozostaje w terminalu.

„Serwer” pokazuje jednocześnie IPv4 i port HTTP. Enter zatwierdza zapisany
lub wykryty adres. Wpisanie własnego IPv4 zastępuje propozycję. Przy tworzeniu konta
„Administrator” pokazuje wszystkie sześć pól na jednym ekranie. Pola tworzą
dwie kolumny lub jeden pionowy formularz. W niskim oknie etykieta i wartość
mieszczą się w jednym wierszu. W wąskim oknie tytuł i numer kroku zastępują
baner i pełną listę etapów. Znak `›` wskazuje aktywne pole lub wybór w menu,
również przy `NO_COLOR=1`. Oba pola hasła pozostają zamaskowane także po
zmianie fokusu. Hasło nie pojawia się w podsumowaniu.

Przy pierwszej instalacji po koncie administratora pojawiają się trzy
[formularze usług](PRODUCTION.md#ustawienia-usług). Każdy zajmuje osobny ekran.

| Ekran | Kolejność pól |
| --- | --- |
| Django | Klucz, port Django, procesy, wątki |
| PostgreSQL | Nazwa bazy, port, użytkownik aplikacji i jego hasło, administrator bazy i jego hasło |
| ONLYOFFICE | Klucz JWT, port zwrotny, pamięć współdzielona, wersja edytora |

[Nawigacja](../deploy/cli/tui/navigation.go) i nagłówek korzystają z tej samej
listy kroków. W terminalu o 80 kolumnach skrócony pasek pokazuje „Konto”
zamiast „Administrator”. W terminalach z obsługą myszy można kliknąć
pole, nazwę kroku, przycisk albo działanie w podsumowaniu. Powrót zachowuje
szkic, a przejście do późniejszego kroku sprawdza formularze po drodze.
„Instalacja” pokazuje stan procesu. Uruchomienie wymaga wyboru
„Rozpocznij instalację” w podsumowaniu.

Tab i ↓ przenoszą fokus do następnego pola lub przycisku, Shift+Tab i ↑
do poprzedniego. Ruch fokusu pozostaje na stronie. Enter zatwierdza pole
lub wybraną akcję. „Dalej” (F2 lub Page Down) sprawdza całą stronę.
Po błędzie fokus wraca do pierwszego niepoprawnego pola. „Wstecz” (Esc lub
Page Up) wraca o jeden krok, także z podsumowania. Na pierwszej stronie
Esc anuluje instalację. Edycja wybrana z menu podsumowania ma własne
przyciski „Odrzuć” i „Zapisz”.
Klucze i hasła są maskowane. Puste pole sekretu oznacza automatyczne
generowanie wartości. Podsumowanie pozwala wrócić do każdej usługi bez
ujawniania sekretów. Esc przy edycji odrzuca poprawki.

Przy ponownej instalacji po serwerze i ewentualnych pytaniach o konto
kreator pokazuje podsumowanie. Edycja usług pomija zablokowane pola kluczy
i haseł, nazwy bazy oraz nazw obu ról PostgreSQL.

Polecenie [update](PRODUCTION.md#aktualizacja-z-github) używa tej samej
powłoki, kontrolek i paska postępu z nagłówkiem „Aktualizacja serwera”.
[Ekran aktualizacji](../deploy/cli/tui/update.go) zawiera jedno pole na adres
repozytorium i przyciski „Anuluj” oraz „Aktualizuj”. W wąskim oknie mieści
się skrót nazwy repozytorium, a przycisk ma etykietę „Start”. Puste pole
wciąż przekazuje pełny adres domyślny. Po błędzie można poprawić wpis.
Przy podanym URL lub `--local` od razu pojawia się postęp. Nagłówek pokazuje
źródło i gałąź, a po zastosowaniu zmian również skrót rewizji. Przy małej
szerokości pierwszeństwo ma skrót rewizji. Tryb lokalny pomija etapy Git.

[Panel administracyjny](PRODUCTION.md#panel-administracyjny) wykorzystuje
ten sam baner, formularze i przyciski. [Zakładki i listy](../deploy/cli/tui/admin_view.go)
pokazują ustawienia, administratorów i usługi. Tab, Shift+Tab lub ← → zmieniają
zakładkę. ↑ ↓, Home i End przesuwają wybór, Enter otwiera działanie, Esc
wraca, a F5 pobiera stan serwera. Można klikać zakładki, pozycje i przyciski.
Wąski widok skraca nazwy zakładek, pokazuje aktywność jako ● lub ○ i dodaje
ID do skróconych adresów. Przy ryzykownych operacjach najpierw zaznaczone
jest „Anuluj”. Formularze kont mają przycisk F2 i maskują oba pola hasła.
Błąd zapisu usuwa hasła i zachowuje wprowadzone dane osobowe do poprawienia.

Zmiany kreatora sprawdzaj w terminalu, w tym po zmianie rozmiaru okna,
przy poprawianiu pól, anulowaniu i po przerwaniu instalacji lub aktualizacji.

## Weryfikacja zmian UI

1. Wskaż ekran referencyjny i odbiorców zmienianego komponentu. Sprawdź
   React, odpowiadający mu szablon Django i reguły CSS, które faktycznie
   obowiązują. Własny wariant ogranicz do miejsca użycia i opisz go tutaj.
2. W przeglądarce porównaj zmieniany ekran z referencją na tych samych
   szerokościach. Sprawdź zawijanie, przewijanie, szerokość tabeli, widoczną
   stopkę okna, rozwijane menu w górnym pasku i zachowanie prawego panelu.
3. Przejdź zwykły i pusty stan, długi tekst, zaznaczenie, błąd i ponowienie.
   Sprawdź klawiaturę, Escape, powrót fokusu oraz stan podczas zapisu.
4. Wejdź na ekran bezpośrednio i przez nawigację aplikacji. Sprawdź
   ponowne wejście, Wstecz/Dalej oraz zwykłe i scoped adresy, gdy dotyczą
   zmiany. Zweryfikuj widoczność działań dla odpowiednich ról.

Zakres testów dobierz według instrukcji developerskich. W podsumowaniu
odróżnij wynik przeglądu źródeł od sprawdzenia w przeglądarce.
[Dobór zakresu sprawdzenia](DEVELOPMENT.md#5-dobór-zakresu-sprawdzenia)
