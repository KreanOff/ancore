# Standard UI Ancore

## Obowiązujący wzorzec — zacznij tutaj

Nowy ekran składaj z komponentów Ancore i porównuj z najbliższym działającym
ekranem. Otwarta Przestrzeń jest wzorcem nagłówka i zakładek, ustawienia
Przestrzeni wzorcem paska nad tabelą, a Tagi wzorcem tabeli danych. Teksty
interfejsu pisz po polsku, używając nazw i etykiet danego modułu. Dodawaj
angielską wersję w [katalogu tłumaczeń](FRONTEND.md#język-interfejsu).
Sprawdź oba języki także w komunikatach błędów i etykietach dostępności.

```text
┌─────────────────────────────────────────────────────────┐
│ Tytuł strony                               Opcje strony │
│ Zakładki                              (jeśli potrzebne) │
├─────────────────────────────────────────────────────────┤
│ Licznik · Filtruj · Sortuj · Szukaj      Dodaj / Utwórz │
├─────────────────────────────────────────────────────────┤
│ Przewijana tabela, lista, karty lub stan pusty           │
├─────────────────────────────────────────────────────────┤
│             51–100 z 126      ‹  1  [2]  3  ›           │
└─────────────────────────────────────────────────────────┘
```

| Element | Komponent i ekran referencyjny |
| --- | --- |
| Nagłówek i zakładki | [PageHeader](../frontend/app/src/shared/PageHeader.tsx), [PageTabs](../frontend/app/src/shared/PageTabs.tsx), [nagłówek otwartej Przestrzeni](../frontend/app/src/spaces/SpaceHeader.tsx) |
| Pasek pod nagłówkiem | [Toolbar i DirectoryToolbar](../frontend/app/src/shared/DirectoryToolbar.tsx), [Typy zgłoszeń w ustawieniach Przestrzeni](../frontend/app/src/spaces/ConfigurationTable.tsx), [lista zadań Przestrzeni](../frontend/app/src/spaces/DetailPage.tsx) |
| Tabela danych | [Tagi Przestrzeni](../frontend/app/src/tags/TagsPage.tsx), [data-table.css](../static/css/components/data-table.css) |
| Strony wyników | [Pagination](../frontend/app/src/shared/Pagination.tsx), [szablon Django](../backend/core/templates/core/includes/pagination.html), [list_window.py](../backend/core/list_window.py) |
| Kolumny Tablicy | [LoadMore](../frontend/app/src/shared/LoadMore.tsx), [szablon Django](../backend/core/templates/core/includes/load_more.html) |
| Okno i formularz | [Modal](../frontend/app/src/shared/Modal.tsx), [FormDialog](../frontend/app/src/forms/FormDialog.tsx), [modal-system.css](../static/css/components/modal-system.css) |
| Formularz na stronie ustawień | [SettingsForm](../frontend/app/src/shared/SettingsForm.tsx), [SettingsLayout](../frontend/app/src/forms/SettingsLayout.tsx), [settings-form.css](../static/css/components/settings-form.css) |
| Pusty wynik | [EmptyState](../frontend/app/src/shared/EmptyState.tsx), [katalog Dokumentów](../frontend/app/src/documents/DirectoryPage.tsx) |

### Nagłówek i zakładki

Przekaż tytuł do `PageHeader.heading`, działania do `actions`, a zakładki
`PageTabs` do `navigation`. Górny wiersz i nawigacja tworzą jedną powierzchnię
`app-page-header-group` z linią pod całością. Standardowy tytuł ma 28 px, a górny
wiersz minimum 68 px. Na telefonie te wartości wynoszą 22 i 50 px.
W widokach Pulpitu, Przestrzeni i zadania rozmiar tytułu dopasowuje się do szerokości nagłówka. Awatar obok tytułu jest zarezerwowany dla otwartej Przestrzeni.
Ikony pozostają w działaniach, odnośnikach powrotu i zakładkach. Na małej
szerokości działania mogą zawinąć się, a zakładki przewijają się wewnątrz nagłówka.
`PageTabs` odsłania aktywną pozycję po zmianie widoku i szerokości paska.
Długi tytuł zadania zachowuje pełną treść i wielkość liter, a nagłówek
rośnie wraz z liczbą wierszy. Uchwyt panelu mieści się przy górnym wierszu.

Aktywny odnośnik oznacz `aria-current="page"`. Zakładki przełączające panele
w obrębie strony zachowują semantykę i obsługę klawiaturą właściwą dla danego
komponentu. Stosuj te same klasy w pierwszym renderze.
[page-header.css](../static/css/components/page-header.css),
[szablon otwartej Przestrzeni](../backend/spaces/templates/spaces/base.html)

## Wspólny dolny pasek narzędzi

Każdy widok listy lub tablicy ma jeden pasek pod nagłówkiem. Umieść na nim
także wskazówki i działania zależne od stanu widoku. Dotyczy to również
list w oknach. Na wąskim ekranie elementy zawijają się wewnątrz tego paska.
Używaj `Toolbar` albo `DirectoryToolbar`. Pierwszy renderuje `div` i pozwala
osadzić osobny formularz. Drugi sam jest formularzem. Kolejność w DOM
i na ekranie jest wspólna dla Reacta i Django.

1. `listType` i `listCount` pokazują rodzaj i liczbę wszystkich dostępnych
   wyników po filtrach, przed podziałem na strony, np. „Zadania (36)”.
2. `filters` zawiera kontrolki widoku, „Filtruj”, „Sortuj”, a także informacje
   o zastosowanych filtrach i ich usuwanie w `app-toolbar__summary`.
3. `search` umieszcza wyszukiwarkę za kontrolkami. Przycisk z lupą ustawia
   fokus w polu. Strzałka po lewej i Escape zwijają wyszukiwarkę, przywracają
   fokus na lupę i zachowują wpisany tekst. Natywny × w polu czyści frazę.
   Szablon Django również używa `details`.
   Wyszukiwanie serwerowe na listach uruchamia się po 300 ms od wpisania
   frazy lub od razu po Enter. W formularzu paska użyj
   [liveSearch](../frontend/app/src/shared/liveSearch.ts) i pola `name="q"`.
   Wyszukiwanie lokalne, np. w aktualnym okresie Kalendarza, działa od razu.
4. `context` zajmuje wolne miejsce między wyszukiwarką i działaniami.
   Przekaż tu np. informację o dziedziczonym dostępie, wspólnym procesie
   pracy lub edycji układu. Pozostaje widoczna także po zaznaczeniu wierszy.
   W Django użyj `<div class="app-toolbar__context" role="status">`.
5. W `actions` umieść „Dodaj”, „Utwórz” lub „Nowy…” na prawym końcu tego
   samego wiersza co „Filtruj” i „Sortuj”, również przy pustej tabeli.
   Przycisk otwierający okno ma `type="button"`, żeby nie wysyłał formularza
   wyszukiwania. Na wąskim ekranie działania mogą przejść do kolejnego
   wiersza i pozostają wyrównane do prawej.
6. Po zaznaczeniu wierszy `switchOnSelection` pokazuje „Zaznaczono (n)” po lewej
   oraz „Edytuj” i „Usuń” po prawej, w tym samym wierszu. Użyj
   `ToolbarSelectionActions` w `selectionActions`. Przyciski pozostają widoczne.
   Wyłącz działanie, gdy nie pozwalają na nie liczba zaznaczeń, stan modułu
   lub uprawnienia. Tabele linków do dołączenia zachowują własne działania
   „Kopiuj link” i „Unieważnij link”. Odznaczenie ostatniego wiersza
   przywraca zwykły pasek z dotychczasowymi filtrami.
   Przekaż `onClearSelection` dla „Odznacz wszystko”. Przy działaniach
   dostępnych dla jednej pozycji `singleSelectionOnly` wyjaśnia ograniczenie.
   Przy braku uprawnień przekaż `selectionReadOnly`.
7. W `selectionTools` umieść dodatkowe kontrolki, np. przenoszenie zadań
   w Backlogu, lub informację o ograniczeniach usuwania dysku. Gdy pasek
   ma mniej niż 840 px szerokości, te elementy przechodzą pod licznik i przyciski.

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
właściwą dla widoku. Zmiana kryteriów zaczyna listę od pierwszej strony.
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
Na [stronach ustawień](#formularze-na-stronach-ustawień) pasek działań
formularza znajduje się pod przewijanymi polami.
[app-toolbar.css](../static/css/components/app-toolbar.css),
[licznik Django](../backend/core/templates/core/includes/toolbar_list_count.html),
[wyszukiwarka Django](../backend/core/templates/core/includes/toolbar_search_toggle.html),
[obsługa wyszukiwarki](../static/js/toolbar-search.js)

## Formularze na stronach ustawień

Główne ustawienia Workspace, Przestrzeni, Dysku, Pulpitu i Filtra mają wspólny
układ. W `PageHeader` umieść `SettingsTitle`. W jednym `h1` nad nazwą widać
rodzaj ustawień, np. „Ustawienia przestrzeni”. Długa nazwa zajmuje do dwóch
wierszy, a pełna treść pozostaje w atrybucie `title`.

1. W `SettingsBody` umieść błędy formularza i sekcje z nagłówkami `h2`.
   Treść ma do 1040 px szerokości. W Przestrzeni i Pulpicie pierwszą sekcją
   jest „Baner” z podglądem na całą szerokość formularza.
   W sekcji „Dane podstawowe” (`SettingsIdentity`)
   awatar, ikona lub wybór koloru zajmuje miejsce po lewej, jeśli występuje.
   Obok są nazwa, opcjonalna widoczność i klucze lub kod. Pod nimi opis
   zajmuje pełną szerokość pól.
2. Dodatkowe pola grupuj w `SettingsSection`. W Workspace jest to sekcja
   „Włączone moduły”, w Przestrzeni „Konfiguracja przestrzeni”, w Pulpicie
   „Dane i odświeżanie”, a w Filtrze „Warunki wyszukiwania”. W ustawieniach
   Dysku wystarczą „Dane podstawowe”.
3. Za `SettingsBody` umieść `SettingsActions`. Pasek
   `app-toolbar--footer app-settings-actions` pozostaje widoczny przy przewijaniu.
   „Anuluj” i „Zapisz” z ikoną są wyrównane do prawej krawędzi treści.
   W trybie odczytu pasek zawiera tylko „Wróć”.

Liczba kolumn zależy od szerokości dostępnej na pola. Przy trzech polach
jeden wiersz wymaga 660 px, przy czterech 816 px. Gdy panel ustawień ma
do 700 px szerokości, podgląd przechodzi nad pola. Na telefonie pola układają
się w jednej kolumnie. Reguły dla obu wersji widoku zawiera
[settings-form.css](../static/css/components/settings-form.css).
[Składanie formularza w React i Django](FRONTEND.md#formularze-na-stronach-ustawień)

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
  Nagłówek pozostaje widoczny przy przewijaniu pionowym tabeli. Ma tło
  `--chrome-bg-soft`, ikony i etykiety zapisane wielkimi literami (12 px).
  Wiersze mają tło `--card-bg`. Wspólny arkusz określa kolor wiersza po
  najechaniu lub uzyskaniu fokusu, wyróżnienie zaznaczenia i linię akcentu
  przy lewej krawędzi. Komórki siatki są przezroczyste.
- **Zaznaczenie i skróty.** Kolumnę zaznaczenia dodawaj tam, gdzie ekran jej
  używa. Zachowuj dostępne nazwy skrótów i istniejące działania. Menu
  z ikoną trzech pasków i jego kolumna są wycofane. Wariant
  `tasks-directory-menu-sheet` obsługuje siatkę. Istniejące menu „⋯” używa
  wspólnej reguły bez obramowania dla bezpośredniego `data-icon="ellipsis"`.
- **Szerokości.** Nagłówek i wszystkie wiersze zajmują co najmniej szerokość
  panelu i mają ten sam układ kolumn. W siatkach z uchwytami jedna kolumna
  tekstowa, zwykle „Opis”, wypełnia wolne miejsce. Przeciągnięcie uchwytu lub
  strzałki w lewo i w prawo ustawiają szerokość, którą `useTableWidths` zapisuje
  w `localStorage`. Dwuklik lub Home przywraca domyślną szerokość kolumny.
  Z wciśniętym Shift ta sama czynność przywraca cały układ tabeli.
  W tabeli Tagów o szerokości co najmniej 768 px nazwa pozostaje widoczna
  podczas przewijania, jeśli jej kolumna zajmuje najwyżej 320 px.
  Kolumna zaznaczenia zawsze korzysta z `--data-table-control-width`.

[Kontenery list i tabel](../static/css/components/data-table.css) mają tło strony
(`--bg-main`). Widać je między grupami zadań i pod ostatnim wierszem, także
w Dysku, Dokumentach, ustawieniach i udostępnieniach. Puste listy korzystają
z tego samego tła. Karty profilu, gadżety i kalendarz zachowują własne
powierzchnie, a odstępy wokół nich mają kolor strony.

Na [osi czasu](../static/css/components/spaces.css) ramka kończy się pod
ostatnim wierszem krótkiej tabeli. Dłuższa lista przewija się wewnątrz
dostępnego obszaru. Jeden wspólny uchwyt `Resize` na prawej krawędzi panelu
zadań korzysta z `useTableWidths`. Szerokość panelu i kolumny tabeli wyznacza
`--timeline-meta`. Domyślnie to 400 px, na ekranach do 1000 px to 300 px,
a do 650 px to 190 px. Po zmianie rozmiaru okna kalendarz korzysta
z rzeczywistej szerokości panelu, zachowując zapisaną preferencję.

Grupowane listy zadań bez nagłówków kolumn, kalendarz, oś czasu, tablice
i zawartość arkuszy zachowują własną strukturę.
[tabela Tagów w Django](../backend/tasks/templates/tasks/includes/tag_directory.html),
[zmiana szerokości kolumn](../frontend/app/src/shared/table.tsx),
[buttons.css](../static/css/components/buttons.css)

W „Ustawienia Ancore → Dyski” kolumna „Typ” znajduje się po nazwie dysku.
Tabela przewija się we własnym kontenerze na wąskich ekranach.

## Strony wyników

Na jednej stronie mieści się do 50 pozycji. Przy większej liczbie wyników
pasek paginacji pozostaje przy dolnej krawędzi widoku od chwili otwarcia listy,
podczas przewijania i na krótkiej ostatniej stronie. W oknie, panelu lub
grupie Backlogu pasek pozostaje w obrębie swojej listy. Umieść go w elemencie
przewijanym pionowo, poza wewnętrznymi kontenerami przewijanymi tylko w poziomie.

Pasek zajmuje całą szerokość widoku listy. Z górnymi zakładkami `PageTabs`
współdzieli tło, wysokość 46 px, odstępy i typografię (`--page-header-tab-*`).
Wyśrodkuj zakres, np. „51–100 z 126”, strzałki i numery stron. Bieżącą stronę
oznacz kolorem i podkreśleniem aktywnej zakładki. Pokaż pierwszą i ostatnią
stronę, a pominięte numery zastąp wielokropkiem. W wąskim kontenerze
między strzałkami widać podkreślony numer strony i liczbę stron, np. „2 z 3”.

Zmiana strony zastępuje widoczne wiersze. Wyszukiwanie, filtry i sortowanie
obejmują cały dostępny zbiór i rozpoczynają wyświetlanie od pierwszej strony.
Operacje na zaznaczeniu dotyczą widocznych wierszy. Po błędzie odczytu
pozostaw poprzednią stronę i umożliw ponowienie próby.
Zobacz [wspólne style](../static/css/components/pagination.css)
i [kontrakt API](FRONTEND.md#wspólna-paginacja).

Na Tablicy każda kolumna ma oddzielny przycisk „Pokaż więcej” oraz licznik
wczytanych i wszystkich kart. Kolejne kliknięcie dodaje do 50 kart w tej
kolumnie. Stosuj [load-more.css](../static/css/components/load-more.css).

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
│ Tytuł *                     Widoczność              │
│ [pole                    ]  [wybór               ]  │
│ Opis                                                │
│ [pole na pełną szerokość                         ]  │
├─────────────────────────────────────────────────────┤
│ Typ zgłoszenia    Priorytet       Wykonawca         │
│ [wybór        ]   [wybór      ]   [wybór         ]  │
│ Błąd pod polem                                      │
├─────────────────────────────────────────────────────┤
│                                    Anuluj   Zapisz  │
└─────────────────────────────────────────────────────┘
```

- `FormLayout` umieszcza tytuł lub nazwę i opcjonalną widoczność na początku.
  Opis zajmuje pełną szerokość. Etykiety są nad polami, a w przypadku
  pojedynczego pola wyboru tekst znajduje się obok kwadratu. Błędy trafiają
  pod kontrolkę. Szablony Django korzystają z tych samych klas `app-form-*`.
- W oknach `app-form-layout` i `app-form-heading` mieszczą do dwóch kolumn. W zadaniach
  `app-form-section` oddziela właściwości, terminy i pola dodatkowe.
  Każda z tych sekcji mieści do trzech kolumn. Liczba kolumn zależy od miejsca
  dostępnego w formularzu, również obok awatara i w ustawieniach. Na telefonie
  pola tworzą jedną kolumnę.
- Standardowy formularz ma maksymalną szerokość `--app-form-panel-width`
  (880 px), a krótki `--app-form-compact-width` (560 px). Przy małej wysokości
  ekranu zmniejszają się odstępy. Nagłówek i przyciski pozostają widoczne
  podczas przewijania treści okna.
- `Modal` i `AncoreTaskModals` obsługują fokus w oknie, Escape, nieaktywne tło,
  zatrzymanie zamknięcia w trakcie zapisu i potwierdzenie porzucenia szkicu.
  Przed rozpoczęciem asynchronicznego otwierania przechwyć przycisk, zanim
  stanie się nieaktywny, i przekaż go jako `returnFocus`.
  Jeśli zapis może przenieść wiersz do innej grupy, przekaż funkcję zwracającą
  bieżącą kontrolkę. Po odblokowaniu tła `Modal` wywoła ją ponownie, gdy
  poprzednia kontrolka zniknęła z dokumentu.
- Wspólne klasy przycisków określają wygląd akcji głównej, anulowania
  i operacji destrukcyjnej. Nazwa przycisku opisuje wykonywaną akcję,
  np. „Utwórz”, „Zapisz” lub „Usuń”.
- Edytowalny klucz katalogowy podpowiada skrót z nazwy. Pole jest opcjonalne.
  Ręczne wpisanie klucza zatrzymuje podpowiedzi, a wyczyszczenie pola przywraca
  generowanie. Użyj `CatalogKeyField` i [wspólnego adaptera](../static/js/catalog-keys.js)
  także w formularzach Tagów i konfiguracji Przestrzeni.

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
tytuł i opis w `role="status"`. Podpowiedź utworzenia pierwszej pozycji
pokazuj tylko wtedy, gdy użytkownik może ją utworzyć. Przy braku dopasowań
po wyszukaniu lub filtrowaniu użyj krótkiego komunikatu bez ilustracji
(`showIllustration={false}`, w Django `tasks-empty-state--text-only`).
Na wąskim ekranie ilustracja pustego katalogu skaluje się do kontenera,
a niska treść może się przewijać.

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

Tworzenie i filtrowanie pozostają na pasku nad listą, a przejścia w nagłówku
lub nawigacji. Błąd zachowuje własny komunikat i akcję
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

### Centrum powiadomień

Dzwonek otwiera wspólny `Modal` ze stałym nagłówkiem i stopką. Nad przewijaną
listą znajdują się `PageTabs` i `Toolbar` z wyborem Workspace oraz działaniami
zbiorczymi. Po wykryciu nowych wpisów przycisk odświeżania na tym samym
pasku pokazuje „Są nowe powiadomienia — pokaż”.
Na telefonie zakładki przewijają się poziomo, a przyciski działań
zachowują ikony i nazwy dostępności.

Wpisy mają wspólny nagłówek dnia. Nieprzeczytane wyróżniają pasek, kropka
i etykieta dla czytników ekranu. Awatar autora lub ikona przypomnienia,
tytuł zadania, treść i ścieżka tworzą jeden odnośnik. Obok znajdują się osobne
przyciski odczytu, archiwizacji lub przywrócenia oraz usuwania.
[NotificationPanel](../frontend/app/src/shell/NotificationPanel.tsx),
[wiersz powiadomienia](../frontend/app/src/shell/NotificationRow.tsx),
[style listy](../static/css/components/notifications-panel.css),
[globalne panele](FRONTEND.md#globalne-wyszukiwanie-powiadomienia-i-sticker)

## Wspólna powłoka React

Domyślna skala interfejsu wynosi 90% na komputerze i telefonie, również na
ekranach logowania. [Zmienna `--app-ui-scale`](../static/css/base/variables.css)
steruje [skalą całej strony](../static/css/base/reset.css) i przelicza dostępną
szerokość oraz wysokość okna. Wymiary komponentów w tym dokumencie podano
przed skalowaniem. [Pełne edytory dokumentów](../static/css/components/office.css)
zachowują skalę 100%.

Po lewej stronie górnego paska znajdują się logo ANCORE, przełącznik Workspace
i menu. Wyszukiwarka, Sticker, powiadomienia, Ustawienia i profil pozostają
przy prawej krawędzi. Powyżej 767 px krótkie pionowe linie oddzielają menu
od Workspace i profil od narzędzi. Logo zawsze prowadzi do „Dla ciebie”
w aktywnym Workspace. Treść strony zaczyna się przy lewej
krawędzi z odstępem `--app-shell-gap`. Nie ma tam panelu ani uchwytów.

[Logo w pasku i na stronach błędów](../static/img/marathon/ancore-na-ciemnym.svg)
łączy limonkowy znak z białym napisem ANCORE w stylu NuCaloric. Napis i znak
mają tę samą wysokość oraz wspólną linię górną i dolną. Te same krzywe SVG tworzą
[napis na ekranach konta](../static/img/marathon/napis-bialy.svg).
Do 767 px szerokości w górnym pasku aplikacji pozostaje sam znak.

Domyślnie `--app-page-padding-x` wyznacza boczne odstępy po 12 px,
a na ekranach do 767 px szerokości 8 px. Tytuł, zakładki, pasek narzędzi
i treść, w tym siatka gadżetów Pulpitu, korzystają z tego samego odstępu.
Obraz banera sięga do obu krawędzi nagłówka. Gdy prawy panel jest zwinięty
lub działa jako szuflada, standardowy wiersz tytułu rezerwuje po prawej
co najmniej 24 px na uchwyt panelu.

W szczegółach i edycji zadania [lokalna wartość tego samego odstępu](../static/css/components/spaces.css)
wynosi 4% szerokości dostępnej po uwzględnieniu prawego panelu, od 16 do 48 px.
Na wąskim ekranie przycisk „Edytuj” przechodzi pod tytuł i zachowuje
wyrównanie z treścią. Miejsce na uchwyt pozostaje przy ścieżce zadania.

Na wszystkich szerokościach `--app-topbar-padding-y` wynosi 8 px.
Przed skalowaniem pasek ma 57 px wysokości, a na ekranach do 767 px ma 55 px.
Treść i prawy panel korzystają ze wspólnej wysokości `--app-topbar-height`
obliczanej w [main.css](../static/css/layout/main.css).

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

Siedem pozycji głównego menu Workspace i strzałki rozwijania korzystają
z [ikon Marathon](../static/img/marathon/icons.svg). Identyfikatory symboli
odpowiadają nazwom ikon w danych powłoki. [Szablon Django](../backend/core/templates/core/includes/top_navigation_icon.html)
i `Icon` w React używają tego samego pliku i koloru tekstu (`currentColor`).
Wycięcia w symbolach pokazują tło, także na limonkowym wyróżnieniu aktywnej pozycji.
Ikony modułów mają 18 px na szerokim pasku i w rozwiniętym „Menu”.
Przy szerokości 1200–1359 px przełącznik Workspace pokazuje awatar i strzałkę
bez nazwy. W dłuższym menu ustawień konkretnej Przestrzeni przy szerokości
1200–1535 px ikona pozostaje tylko przy „Wróć”.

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
nawigacji korzystają z jednobarwnych ikon Marathon.
[Search](../frontend/app/src/shell/Search.tsx),
[style wyszukiwarki](../static/css/components/global-search.css)

Pasek strony i obszary przewijania składaj wewnątrz istniejącej treści powłoki.
Domyślny prawy panel zawiera mini kalendarz i „Plan na dziś”. Szczegóły zadania,
wybrane ustawienia i edytor Pulpitu mogą go wykorzystać na potrzeby swojego
widoku. Domyślna szerokość wynosi 296 px lub 342 px dla właściwości zadania.
`useShellLayout` zarządza szerokością, zwijaniem i fokusem prawego panelu.
Widoczny uchwyt ze strzałką ma wysokość `--action-height` (40 px, a na ekranach
do 767 px szerokości 38 px). Obszar kliknięcia ma 44 px wysokości.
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

Przy zmianach często odświeżanych list sprawdzaj w profilu przeglądarki
koszt przeliczania stylów (`Recalculate Style`). Szerokie selektory w rodzaju
`:has(…) > *` mogą objąć też niezwiązane elementy przy zmianie zaznaczenia.
W [paginacji](../static/css/components/pagination.css) reguła odpowiadająca
za rozmiar wierszy wskazuje rodzeństwo paska, a w [pasku narzędzi](../static/css/components/app-toolbar.css)
odstępy dotyczą kolejnych sekcji za paskiem.

| Obszar | Tokeny i wzorzec |
| --- | --- |
| Typografia | Lokalny Funnel Sans w `--font-family-ui`, Funnel Display w `--font-family-display`, podstawowe rozmiary 13, 14 i 15 px. Duże nagłówki używają `--marathon-display`, a klucze i etykiety `--marathon-mono`. |
| Kolor | Ciemne tło `#0c0d0e`, karty `#191a1c`, limonkowy `--system-accent` (`#c0fc16`), szare interakcje `--system-interaction`, tekst `--text-primary`. Na jasnym akcencie używaj `--text-inverse`. |
| Powierzchnie | `--bg-main`, `--card-bg`, `--panel-bg`, `--border-color` i `--radius`. Statusy, tagi i terminy mają własne kolory związane z danymi. |
| Akcje i pola | Przyciski korzystają z `--marathon-button`, `--action-height`, `--action-padding`, `--action-gap` i ikon 18 px. Główna akcja tekstowa ma ścięty narożnik `--marathon-cut`. Przyciski pomocnicze używają `--control-surface` i `--control-border`. Pola używają `--field-surface` i `--field-border`. W formularzach okien oraz ustawieniach Przestrzeni tło pola pochodzi z `--card-bg`, a ramka z `--app-modal-field-outline`. |
| Geometria | `--app-page-padding-x` dla odstępów stron, `--app-toolbar-*` i `--data-table-*` dla pasków i tabel, `--app-shell-*` dla powłoki. Układ uwzględnia `--app-ui-scale`. |

[variables.css](../static/css/base/variables.css),
[fonts.css](../static/css/base/fonts.css)

Stosuj [ikony Marathon](../static/img/marathon/icons.svg) przez `Icon`
w React i `data-icon` w Django. W interfejsie pomijaj podpis z nazwą zestawu.
Każdy symbol ma pole 24 × 24, jednobarwne
wypełnienie i przezroczyste wycięcia. Ścięte narożniki i szerokie kreski
pozostają czytelne w rozmiarze 16–18 px. Kolor pochodzi z `currentColor`,
również dla priorytetów i statusów. Kontrolki CSS używają masek i obrazów
wygenerowanych z tych samych symboli. [Ikony katalogu](#katalog-i-edytor-dokumentów)
mają osobny arkusz z kolorami i oznaczeniami formatów.

Nazwę działania przypisuj przyciskowi lub odnośnikowi, a dekoracyjną ikonę
pomijaj w nazwie dostępności. Awatary, wybór koloru i emoji mają wspólne
komponenty z odpowiadającymi im wariantami Django. Wybieraj wariant
najbliższy istniejącemu zastosowaniu.
[Icon](../frontend/app/src/shared/Icon.tsx),
[adapter ikon](../static/js/ancore-icons.js),
[generator zasobów CSS i indeksu nazw](../scripts/assets/build_marathon_icons.py),
[Avatar](../frontend/app/src/shared/Avatar.tsx),
[ColorControl](../frontend/app/src/shared/ColorControl.tsx),
[EmojiPicker](../frontend/app/src/shared/EmojiPicker.tsx)

Ikoną karty jest [favicon.svg](../static/img/marathon/favicon.svg).
Na stronach bez własnego `<link rel="icon">`, w tym w panelu Django,
przeglądarka może pobrać tę samą ikonę przez [przekierowanie z `/favicon.ico`](../backend/ancore/urls.py).

### Awatary Marathon V1

Awatary użytkowników, Workspace i Przestrzeni mają proporcje 1:1 i promień
narożników `var(--avatar-radius)` (6 px). [Wspólna klasa `.profile-avatar`](../static/css/components/profile.css)
przycina zdjęcia i gotowe grafiki. Ten sam kształt obowiązuje w podglądzie
i podczas kadrowania zdjęcia.

Okna wyboru awatara i banera zaczynają się od sekcji „Własny obraz”.
[Pole przesyłania](../static/css/components/profile.css) (`.image-picker-upload`)
obsługuje przycisk „Wybierz obraz” i upuszczenie pliku. Przy każdym otwarciu
fokus trafia na przycisk na górze okna. Poniżej znajduje się galeria z liczbą
wariantów, a pod siatką awatarów także opcja „Automatyczny awatar”.
„Anuluj” zamyka okno bez zmiany wyboru.

[AvatarControl](../frontend/app/src/shared/AvatarControl.tsx) i
[szablon Django](../backend/core/templates/core/includes/avatar_presets.html)
pokazują po 50 motywów. Przestrzenie i Workspace współdzielą zestaw
`space-avatar-art`, a profile osób korzystają z osobnej serii zwierząt
`user-avatar-art`. W obu seriach każdy z 10 kolorów tła występuje na pięciu
awatarach. Kolor, faktura sitodruku, rastry, pasy i podziałki są częścią
ilustracji. [Wspólna siatka](../static/css/components/space-avatars.css)
dopasowuje liczbę kolumn do szerokości okna wyboru.

W obu seriach pierwszy arkusz WebP ma układ 6 × 4, a drugi 3 × 2.
Ostatnie 20 motywów zajmuje trzeci arkusz w układzie 5 × 4, osobny dla
[Przestrzeni i Workspace](../static/img/space-avatars/marathon-more-v1.webp)
oraz [profili](../static/img/user-avatars/marathon-more-v1.webp).
CSS pokazuje środkowe 180 × 180 px z każdego pola 192 × 192 px, aby przy
skalowaniu nie pokazywać sąsiednich grafik. Zachowuj kolejność kluczy
i pierwszeństwo własnych zdjęć. Prompty ImageGen i parametry eksportu
są w katalogach [Przestrzeni](../static/img/space-avatars/PROMPT.txt)
i [profili](../static/img/user-avatars/PROMPT.txt).

### Banery Marathon V1

[Nagłówki Workspace, Przestrzeni i Pulpitu](../static/img/banners/README.md)
używają kadru o proporcjach 80:11 (zalecany rozmiar 1600 × 220 px).
Profil zachowuje kadr 4:1 (1600 × 400 px). Podgląd, formularz ustawień i zapisany
baner pokazują ten sam fragment obrazu z tym samym powiększeniem. Dotyczy to
też kadru domyślnego. Nagłówki zachowują kolory obrazu, a cień tekstu
i tło przycisków zapewniają kontrast.

Na ekranie „Dla ciebie”, na otwartym Pulpicie i w Przestrzeni baner zaczyna się
przy górnej krawędzi [nagłówka](../static/css/components/page-header.css), bez
dodatkowego odstępu pod nawigacją. Wysokość rozwiniętego obrazu wynika z pełnej szerokości
nagłówka i proporcji kadru, także na niskich ekranach. [Wspólny styl Marathon](../static/css/theme/marathon.css)
ustala położenie podpisu, tytułu i menu działań. Przestrzeń zachowuje awatar i klucz.
Nazwy Pulpitów i Przestrzeni dłuższe niż 22 znaki korzystają z mniejszego kroju.
Zawinięcie tytułu może wydłużyć nagłówek w dół bez przesuwania obrazu.

W otwartej Przestrzeni [SpaceHeader](../frontend/app/src/spaces/SpaceHeader.tsx)
[śledzi przewijanie treści zakładki](../frontend/app/src/spaces/bannerScroll.ts).
Po przewinięciu o 32 px w dół baner zwija się do wiersza z awatarem, nazwą
i menu. Zakładki pozostają widoczne. Powrót na początek przywraca pełny baner.
Na Tablicy wszystkie przewinięte kolumny muszą wrócić na początek.
Przewijanie w poziomie oraz wewnątrz menu i okien nie zmienia nagłówka.
Podczas animacji [otwarte menu](../static/js/dropdown-layer.js) podąża za przyciskiem.
Jeśli po zwinięciu lista przestałaby się przewijać, baner pozostaje rozwinięty.
[Styl Przestrzeni](../static/css/theme/marathon-spaces.css) uwzględnia
systemowe ograniczenie animacji.

Profil, Workspace, Przestrzeń i Pulpit otwierają [BannerPicker](../frontend/app/src/shared/BannerPicker.tsx)
w `shared/Modal`. U góry znajduje się pole przesyłania pliku i podgląd banera.
Wgranie pliku lub kliknięcie „Kadruj” na podglądzie otwiera osobne
[okno kadrowania](../frontend/app/src/shared/BannerCropDialog.tsx) w stylu edytora awatara.
Na tle szachownicy widać ramkę o proporcjach docelowego banera, a pod nią suwak powiększenia 100–400%
i przyciski −/+. Kółko myszy zmienia skalę wokół kursora. Obraz można przesuwać
myszą, dotykiem lub strzałkami. „Zmień” wybiera inny plik, „Usuń” przywraca
domyślny obraz, a „Zapisz” przenosi kadr do podglądu. Escape i × zamykają
edytor bez zmiany poprzedniego wyboru. W Workspace, Przestrzeni i Pulpicie można też
wykadrować grafikę domyślną.

Pod podglądem w oknie „Wybierz baner” widać 50 podpisanych
miniatur w 2–4 kolumnach zależnie od szerokości okna. Miniatury mają
proporcje 3:1 i korzystają z `loading="lazy"`. Ramka i znacznik wyróżniają
wybraną miniaturę. Klawisze Home i End przechodzą do pierwszego i ostatniego banera.

Wybór miniatury, zatwierdzenie kadru lub „Przywróć domyślny” zmienia podgląd
w otwartym oknie. „Zapisz” w profilu zapisuje obraz i kadr. W ustawieniach
Workspace, Przestrzeni i Pulpitu przekazuje wybór do [formularza](../frontend/app/src/forms/SettingsBanner.tsx),
który zapisuje baner i kadr razem z pozostałymi ustawieniami.
„Przywróć domyślny” przywraca również początkowe położenie i skalę obrazu.

W [ustawieniach Workspace](../frontend/app/src/workspaces/SettingsPage.tsx)
sekcja „Baner” poprzedza „Dane podstawowe”. Osoby bez uprawnień do edycji
widzą sam podgląd. Nagłówek [„Dla ciebie”](../frontend/app/src/dashboard/ForYouPage.tsx)
pokazuje baner aktywnego Workspace i jego nazwę nad tytułem.
Właściciel i administrator mają po prawej przycisk z trzema kropkami,
jak na otwartym Pulpicie. Pozycja „Zmień baner” w menu „Działania” otwiera
`BannerPicker` z informacją, że obraz zobaczą wszyscy w tym Workspace.
Po zamknięciu okna fokus wraca do przycisku z trzema kropkami.
„Zapisz” w oknie wyboru od razu aktualizuje nagłówek. Bez JavaScriptu
odnośnik prowadzi do sekcji z banerem w ustawieniach Workspace. Na niskich ekranach
[„Dla ciebie” i Pulpit](../static/css/theme/marathon-pulpits.css) zmniejszają
odstęp pod banerem.

## Przestrzenie

`SpaceHeader` składa nagłówek, awatar i zakładki z danych Przestrzeni.
Dostępne widoki i nazwy zależą od konfiguracji oraz uprawnień. Szczegóły i osobna
edycja korzystają z widoków zadań, a panel właściwości pozostaje częścią
wspólnej powłoki.

### Wiersze zadań

Lista zadań Przestrzeni, sprinty i kolejka Backlogu, Podzadania, wyniki Filtrów
oraz wszystkie zakładki „Dla ciebie” używają [TaskRow](../frontend/app/src/shared/TaskRow.tsx)
i [tego samego szablonu Django](../backend/spaces/templates/spaces/row.html).
Wiersz `work-issue-row--list` pokazuje priorytet, klucz, stan, tytuł z ewentualną
blokadą, typ zgłoszenia, punkty w Scrum, wykonawcę, liczniki tagów i załączników
oraz termin. „Dla ciebie” zachowuje wyrównanie kolumn bez pola zaznaczania.
Kolory stanu i typu pochodzą z Przestrzeni zadania, także na listach zbiorczych.

Na Liście zadań i w zakładce „Podzadania” pasek narzędzi i grupy statusów
mają wspólne krawędzie. [Kontener listy](../static/css/components/spaces.css)
ustawia odstęp od boków strony przez `--app-page-padding-x` (12 px, na telefonie
8 px). Pasek w wariancie `app-toolbar--embedded` i lista `tasks-board` nie
dodają własnego wcięcia. W układzie jednowierszowym obie listy rezerwują
na klucz co najmniej `8ch`, dzięki czemu status i tytuł zaczynają się w tych
samych kolumnach dla kluczy takich jak `KK-10` i `KK-10-16`.

[Wspólny układ](../static/css/theme/marathon-spaces.css) zależy od szerokości
listy. W jednym wierszu o wysokości co najmniej 49 px typ zajmuje od 80 do 120 px,
a wykonawca z nazwą od 128 do 160 px. Do 870 px zostają awatar i ikona terminu.
Do 640 px tytuł i awatar są u góry, a pozostałe pola wraz z datą poniżej.
[TaskMetadata](../frontend/app/src/shared/TaskMetadata.tsx) pomija zerowe liczniki.
Siatka zachowuje miejsce na liczniki i punkty także przy braku wartości.

Klucz i tytuł otwierają zadanie. W zakładce „Podzadania” otwierają
[podgląd](../frontend/app/src/tasks/SubtaskPreview.tsx) w oknie `Modal` także
dla obserwatora. Obok opisu znajduje się ten sam
[pasek boczny](../frontend/app/src/tasks/TaskDetails.tsx) co w zadaniu głównym.
Do 760 px szerokości pasek jest pod opisem. Osoba z prawem edycji może zmienić
etap bez zamykania okna lub przejść do formularza przez „Edytuj” w podglądzie
albo na pasku po zaznaczeniu jednego wiersza. Po zamknięciu podglądu fokus
wraca do klucza lub tytułu również po zmianie grupy. Jeśli filtr ukrył podzadanie,
fokus wraca do zakładki „Podzadania”.
Przy ręcznym sortowaniu na Tablicy
i w Backlogu Alt + ↑ lub Alt + ↓ na kluczu albo tytule przesuwa zadanie
w obrębie grupy i zachowuje fokus.

Na Tablicy każda kolumna wygląda jak grupa na Liście zadań. Nagłówek ma
kolorowy pasek, przycisk zwijania, nazwę statusu, licznik obok nazwy
i ukośne paski po prawej. Karty stykają się krawędziami, a sąsiednie
zadania rozdziela pojedyncza linia. Obok priorytetu, klucza i ikony statusu
widać dostępne liczniki i termin. Niżej są zawijany tytuł, typ zgłoszenia,
punkty w Scrum oraz wykonawca z nazwą lub „Nie przypisano”.
Pierwsze karty zaczynają się na tej samej wysokości pod nagłówkami,
również gdy nazwa statusu zajmuje kilka wierszy. Tablica pomija wiersz
WIP i czas w etapie. Karta zachowuje informacje o blokadzie. Kolumny
przewijają się w pionie niezależnie, a cała tablica w poziomie. Opcjonalne
„Zasady etapu” i komunikaty o niedozwolonym ruchu są pod listą kart.
[Karta w Django](../backend/spaces/templates/spaces/card.html),
[układ kolumn](../static/css/components/spaces.css)

Podczas przeciągania przy górnej lub dolnej krawędzi przewija się
kolumna pod wskaźnikiem. Przy bocznych krawędziach przesuwa się cała
Tablica. Każda lista kart ma własny znacznik miejsca upuszczenia
(`.work-board-slot`). Jest pierwszym dzieckiem listy w DOM. Ujemne
wartości `order` kart zachowują ich kolejność, a znacznik z takim samym
`order` jak karta pojawia się przed nią. Na końcu listy znacznik ma
`order: 0` i poprzedza „Pokaż więcej” oraz „Utwórz zadanie”.
Escape anuluje ruch i zatrzymuje automatyczne przewijanie.

W szczegółach nazwa zadania jest nagłówkiem strony, a „Opis”,
„Załączniki” i „Czat” są nagłówkami sekcji. Karty plików w zadaniu i jego
komentarzach korzystają z tych samych ikon Marathon (24 px) co
[lista Dokumentów](#katalog-i-edytor-dokumentów), również przed wysłaniem
i przy ponawianiu próby. Sekcje „Załączniki” i „Czat” używają wspólnej
[siatki kart](../static/css/theme/marathon-spaces.css) w [React](../frontend/app/src/tasks/Activity.tsx)
i [szablonie Django](../backend/spaces/templates/spaces/task_attachments.html).
Karty układają się od lewej w równych kolumnach z odstępem 10 px. Na wąskim
ekranie zajmują dostępną szerokość jednej kolumny. Miniatura 36 × 36 px
mieści się obok ikony, nazwy, rozmiaru i działań, więc zdjęcia i dokumenty
mają tę samą wysokość. Przed wysłaniem miniatura pochodzi z lokalnego pliku.
Po wysłaniu ładuje się na żądanie z chronionego adresu. W czacie można
usunąć plik ze szkicu. W wysłanej wiadomości pozostają podgląd i pobieranie.

Nazwa, ikona i miniatura zapisanego załącznika otwierają
[FilePreviewDialog](../frontend/app/src/documents/FilePreviewDialog.tsx)
współdzielony z Dyskiem i Dokumentami. W React i w szablonie Django
[okno podglądu](../static/css/components/documents.css) zajmuje cały ekran
z odstępem `--app-page-padding-x` od każdej krawędzi. Przewija się zawartość
pliku, a nagłówek i przyciski pozostają widoczne. Pobieranie ma osobny odnośnik.
[AttachmentPreview](../frontend/app/src/tasks/AttachmentPreview.tsx) pokazuje
stan ładowania, umożliwia ponowienie błędnego żądania i przekazuje odnośnik
do `returnFocus`. Zamknięcie okna przerywa trwający odczyt. W zadaniu okno
nie udostępnia edycji ani konwersji dokumentu.

W czacie zadania [wzmianka](MECHANISMS.md#wzmianki-i-obserwowanie) ma limonkowy
tekst na delikatnym tle już po wybraniu osoby z listy i zachowuje ten wygląd
po wysłaniu. Podświetlenie obejmuje `@` i całą nazwę osoby, także gdy nazwa
zawija się do kolejnego wiersza. Zmiana tekstu wewnątrz wzmianki usuwa
jej podświetlenie.
[SpaceHeader](../frontend/app/src/spaces/SpaceHeader.tsx),
[wiersz i karta](../frontend/app/src/spaces/Item.tsx),
[szczegóły zadania](../frontend/app/src/tasks/TaskPage.tsx),
[edycja zadania](../frontend/app/src/tasks/EditPage.tsx),
[Przestrzenie](SPACES.md)

### Wspólny pasek widoków Przestrzeni

`ViewToolbar` przekazuje kontrolki widoku do wspólnego `Toolbar`. Dotyczy
to Podsumowania, Listy zadań, Tablicy, Backlogu, Osi czasu, Raportów i Tagów
stosownie do funkcji widoku. Raporty umieszczają filtrowanie po lewej,
odświeżanie i „Utwórz raport” po prawej. [Tabela raportów](../frontend/app/src/spaces/ReportCatalog.tsx)
korzysta z natywnego wariantu tabeli Tagów. Nazwa otwiera podgląd, obok
własnych nazw są „Historia”, edycja i usuwanie. Ostatnia kolumna „Pobieranie”
zawiera przyciski „Excel” i „CSV”. W podglądzie oraz historii
[ReportDownloads](../frontend/app/src/spaces/ReportDownloads.tsx)
wyróżnia przycisk „Excel” po prawej stronie stopki.
Na wąskiej tabeli znika opis zawartości, a na telefonie zakres przechodzi
pod nazwę. Podgląd, historia i formularz raportu używają wspólnego modalu.
W formularzu „Okres raportu” określa częstotliwość, a „Zachowaj” limit
wyników. Obniżenie limitu poniżej liczby pomiarów wymaga potwierdzenia.
Historia zawiera wybór statystyki i zakresu, pola dat dla zakresu własnego,
podsumowanie zmiany, [wykres wyników](../frontend/app/src/spaces/ReportHistoryChart.tsx)
obsługiwany także dotykiem i klawiaturą oraz natywną tabelę pomiarów.
Oś czasu używa wspólnego wariantu
przełącznika segmentowego dla skali. Zakładka „Dokumenty” zachowuje
nagłówek Przestrzeni i wspólny pasek Dysku.
[ViewToolbar](../frontend/app/src/spaces/ViewToolbar.tsx),
[Raporty](../frontend/app/src/spaces/ReportsView.tsx),
[Oś czasu](../frontend/app/src/spaces/TimelineView.tsx)

### Dolny pasek stron Przestrzeni

Lista zadań pokazuje do 50 zadań łącznie we wszystkich grupach statusów.
Backlog i każdy sprint mają oddzielną nawigację. Pasek pod grupą pozostaje
w jej widocznej szerokości przy przewijaniu poziomym. Na Tablicy doładowanie
zachowuje poprzednie karty i zakresy pozostałych kolumn. „Utwórz zadanie”
w kolumnie korzysta z jej stanu i uprawnień. W Scrum to działanie jest
dostępne w aktywnym sprincie.
[DetailPage](../frontend/app/src/spaces/DetailPage.tsx),
[lista zadań w Django](../backend/spaces/templates/spaces/task_list.html),
[Backlog w Django](../backend/spaces/templates/spaces/backlog.html)

### Ustawienia procesu pracy

W ustawieniach Przestrzeni „Proces pracy” udostępnia „Stany” i „Mapę”.
Tabela i mapa korzystają ze wspólnego szkicu konfiguracji. Mapa zachowuje
obsługę klawiaturą oraz sterowanie powiększeniem i przesunięciem.
Wspólny `Toolbar` mapy zawiera „Ułóż etapy”, listę uwag, stan zapisu,
historię i działania szkicu. [Kontrolki przejść](../frontend/app/src/spaces/WorkflowControls.tsx)
pojawiają się nad mapą przy łączeniu kart albo wyborze strzałki. Lista
celów i lista uwag korzystają z `Dropdown`. Mapa oraz minimapa rysują
te same krzywe z [workflowEdges](../frontend/app/src/spaces/workflow-board.ts).
[Obsługa mapy](SPACES.md#tablica-procesu-i-etapowe-przejścia)

Wzorcem podświetlenia etapu jest etykieta w tabeli „Stany”.
[React](../frontend/app/src/shared/status-color.ts) i [Django](../backend/spaces/templatetags/space_ui.py)
przekazują kolor konkretnego etapu w `--tasks-status-color`. Tło etykiety,
nagłówka grupy, przycisku przejścia i paska osi czasu łączy 16% tego koloru
z `--card-bg`. Ikony, nazwy w nagłówkach i znaczniki wykresów korzystają
ze wspólnego [`--tasks-status-accent`](../static/css/components/tasks.css),
który łączy 43% koloru etapu z `--text-primary`. Dzięki temu także ciemny
kolor wybrany w ustawieniach pozostaje widoczny na ciemnym tle.
W prawym panelu zadania, w polu „Etap zadania” na stronie edycji oraz w polu
„Status” w oknie edycji podzadania wybrany etap ma kolorową ikonę i nazwę bez tła.
W obu formularzach edycji atrybut `data-ancore-custom-select-plain-status`
włącza ten wygląd dla wybranej wartości.
Przyciski przejść zachowują tło w kolorze etapu docelowego.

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
w zakładce „Dokumenty” korzysta z nagłówka Przestrzeni. Obok „Kosza” lub „Wróć”
jest jedno menu „⋯” z gwiazdką, ustawieniami przestrzeni i udostępnieniami dysku.
`SpaceHeader` przyjmuje dodatkowe pozycje menu przez `menuActions`, a szablon
Django przez `menu_actions_template`. Dysk otwarty z głównej nawigacji zachowuje
własne menu. Ustawienia samodzielnego dysku używają wspólnego układu ustawień
z „Wróć” w górnej nawigacji.

„Kosz” otwiera listę usuniętych pozycji w bieżącym zakresie. Lista i kafelki
pokazują datę usunięcia. Po zaznaczeniu jednej pozycji „Przywróć” jest dostępne
dla osób z prawem zapisu. „Wróć” prowadzi do katalogu.

Listy, kafelki, panel ostatnio używanych dokumentów i pasek edytora pokazują
nazwę pliku z rozszerzeniem, np. „Plan wdrożenia.docx”. Przy małej szerokości
wielokropek skraca część przed rozszerzeniem. Pełna nazwa jest też w podpowiedzi.
Ten sam układ stosują załączniki zadań i komentarzy, również przed wysłaniem.
Używaj [FileName](../frontend/app/src/shared/FileName.tsx) lub
[szablonu Django](../backend/core/templates/core/includes/file_name.html)
z [wspólnymi stylami](../static/css/components/file-upload.css).

W oknach „Prześlij pliki” i „Prześlij dokumenty”
[DocumentDialog](../frontend/app/src/documents/DocumentDialog.tsx) łączy
kolejne wybory, upuszczenia i wklejenia plików. Nazwa z rozszerzeniem,
rozmiar i przycisk usunięcia z wyboru pozostają w jednym wierszu listy
również na telefonie. Gdy nowa partia przekroczyłaby limit `max_files`
z formularza Django, okno zachowuje wcześniejszy wybór i pokazuje komunikat.
Upuszczenie plików bezpośrednio na katalog nadal uruchamia wysyłanie od razu.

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
kolumn korzystają z jednobarwnych ikon Marathon.

Okno „Dane dokumentu” ma do 640 px szerokości. Nad nazwą dokumentu pokazuje
informacje o pliku i przycisk pobierania. Opcja „Używaj jako szablonu” ma
klikalną etykietę, a wybór nowej wersji zajmuje całą szerokość. W stopce
otwieranie edytora lub podglądu jest oddzielone od anulowania i zapisu.
Tworzenie dokumentu z szablonu korzysta z wariantu `compact`.
W oknie tworzenia Dysku klucz i kolor ikony mieszczą się obok siebie, gdy jest
miejsce na dwie kolumny. W ustawieniach kolor wybiera się przy podglądzie ikony.
Wybór osób zajmuje całą szerokość.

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

Wiersze Pulpitów i zapisanych Filtrów mają przy nazwie ikonę 24 px,
tak jak Dyski. Pulpit ma zawsze cztery kafelki, a Filtr ma lejek.
Podczas tworzenia i w sekcji „Dane podstawowe” pole „Kolor ikony”
pokazuje podgląd, próbkę koloru i przycisk „Domyślny”. Wybrany kolor
obowiązuje również w menu i wynikach wyszukiwania kolekcji.

Katalog Pulpitów korzysta ze wspólnego nagłówka, paska i tabeli. Przegląd
pokazuje nazwę i baner wybranego Pulpitu. Domyślna ilustracja przedstawia stację.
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

[LanguageSwitch](../frontend/app/src/accounts/LanguageSwitch.tsx) i
[odpowiednik Django](../backend/accounts/templates/accounts/includes/language_switch.html)
pokazują bieżący język i strzałkę na pasku ekranów uwierzytelniania, przy
działaniach profilu oraz w wierszu „Język aplikacji” w ustawieniach konta.
Wspólny `Dropdown` bez wyszukiwarki wyświetla „Polski” i „English” ze znacznikiem
przy aktywnej opcji. Ponowny wybór bieżącego języka zamyka menu. Tylko zmiana
języka wysyła formularz. Pierwszy render Django korzysta z `details` i `summary`.

Logowanie, rejestracja, wybór i tworzenie Workspace oraz zaproszenie
korzystają ze wspólnej powłoki Marathon V1 w `AuthLayout` i `accounts/auth_base.html`.
Na komputerze obok formularza znajduje się portret, a na telefonie grafika
tworzy niski baner nad formularzem. Obraz i znak ANCORE pochodzą z
[lokalnych zasobów](../static/img/marathon/) i działają bez JavaScriptu.
Etykiety logowania i rejestracji są nad polami. Aktywna etykieta i obrys
pola przyjmują limonkowy kolor, a komunikaty walidacji są pod polami.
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
a [większy](../deploy/cli/tui/wide.txt) 104 × 10. W obu wariantach geometryczne
litery ANCORE mają tę samą wysokość co limonkowy znak. W każdym wierszu
znak `|` oddziela symbol od napisu. Przy wyświetlaniu zastępują go cztery spacje.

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
„Rozpocznij instalację” w podsumowaniu. Jeśli po otwarciu podsumowania
pod kursorem znajdzie się działanie, kreator ignoruje drugie kliknięcie
w obszarze poprzedniego przycisku przez 500 ms. Pozostałe miejsca
i klawiatura działają od razu.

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
Po cofnięciu kreator sprawdza powtórzone sekrety przy zatwierdzaniu
późniejszego formularza. Podczas edycji z podsumowania porównuje je
z zatwierdzonymi wartościami pozostałych usług.

Instalator i panel sprawdzają format i długość adresu e-mail oraz odrzucają
hasła złożone wyłącznie z cyfr, również spoza ASCII. Ostateczną walidację
konta wykonuje Django. Jeśli wklejony tekst zawiera tabulator, znak sterujący
lub znak zastępczy U+FFFD, formularz wyświetla błąd i zachowuje treść pola.

Przy ponownej instalacji po serwerze i ewentualnych pytaniach o konto
kreator pokazuje podsumowanie. Edycja usług pomija zablokowane pola kluczy
i haseł, nazwy bazy oraz nazw obu ról PostgreSQL.

Opcja [Usługi → Aktualizacja z GitHub](PRODUCTION.md#aktualizacja-z-github) używa tej samej
powłoki, kontrolek i paska postępu z nagłówkiem „Aktualizacja serwera”.
[Ekran aktualizacji](../deploy/cli/tui/update.go) zawiera jedno pole na adres
repozytorium i przyciski „Anuluj” oraz „Aktualizuj”. W wąskim oknie mieści
się skrót nazwy repozytorium, a przycisk ma etykietę „Start”. Po przejściu
na przycisk podgląd długiego adresu pokazuje właściciela i repozytorium.
Powrót do pola przywraca pełny wpis. Puste pole przekazuje pełny adres domyślny.
Po błędzie można poprawić wpis.
Przy podanym URL lub `--local` od razu pojawia się postęp. Nagłówek pokazuje
źródło i gałąź, a po zastosowaniu zmian również skrót rewizji. Przy małej
szerokości pierwszeństwo ma skrót rewizji. Tryb lokalny pomija etapy Git
i w najwęższym nagłówku pokazuje „Lokalnie”.
Po zastosowaniu rewizji „Weryfikacja ustawień” oznacza sprawdzanie konfiguracji
przez nowy instalator. W wąskim oknie wskazówka po błędzie budowania
zachowuje polecenie `control update --local` w formie gotowej do skopiowania.

[Panel administracyjny](PRODUCTION.md#panel-administracyjny) wykorzystuje
ten sam baner, formularze i przyciski. [Zakładki i listy](../deploy/cli/tui/admin_view.go)
pokazują ustawienia, administratorów i usługi. Tab, Shift+Tab lub ← → zmieniają
zakładkę. ↑ ↓, Home i End przesuwają wybór, Enter otwiera działanie, Esc
wraca, a F5 pobiera stan serwera. Można klikać zakładki, pozycje i przyciski.
Kółko myszy przesuwa wybór o jeden wiersz i zatrzymuje się na końcach
listy. W oknie potwierdzenia kółko nie zmienia wyboru.
Wąski widok skraca nazwy zakładek, pokazuje aktywność jako ● lub ○ i dodaje
ID do skróconych adresów. Przy ryzykownych operacjach najpierw zaznaczone
jest „Anuluj”. Panel rezerwuje miejsce na podpowiedzi i potwierdzenie,
żeby dwuklik w działanie pozostawił otwarte pytanie. Po odświeżeniu utrzymuje
wybór tego samego konta według ID lub tej samej pozycji menu. Gdy pozycja
znika, zaznacza pierwszy wiersz.

W zakładce „Usługi” operator widzi stan pięciu usług. „Stan kontenerów”
zamyka panel i pokazuje pełną listę z Compose. „Logi usług” otwierają wybór
między wszystkimi usługami a pojedynczą usługą. Esc wraca do listy, a wybór
otwiera logi w terminalu po zamknięciu panelu. „Przebuduj lokalnie” wymaga
potwierdzenia przed rozpoczęciem budowania. Bez interaktywnego panelu
`control` wyświetla [menu tekstowe](PRODUCTION.md#menu-tekstowe).

Formularze kont mają przycisk F2 i maskują oba pola hasła.
Błąd zapisu usuwa hasła i zachowuje wprowadzone dane osobowe do poprawienia.

W interaktywnym panelu, instalatorze i aktualizatorze
[wyjście Bubble Tea](../deploy/cli/tui/main.go) używa sekwencji IND do
przesuwania kursora w dół w tej samej kolumnie. Dzięki temu w terminalach
z automatycznym powrotem do pierwszej kolumny po LF skróty pozostają pod
panelem, a po zamknięciu potwierdzenia nie zostają fragmenty poprzedniego widoku.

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
