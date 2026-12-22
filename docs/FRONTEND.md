# Frontend React i API ekranów Django

[Dokumentacja](README.md) · [Standard UI](UI.md) · [Architektura](ARCHITECTURE.md) · [Środowisko lokalne](DEVELOPMENT.md)

Django wybiera Workspace, sprawdza uprawnienia, waliduje formularze i zapisuje dane.
React odpowiada za interakcje oraz przejścia między ekranami. Bezpośrednie wejście
przez adres strony i przejście z menu używają tego samego widoku Django.
Różnią się sposobem dostarczenia danych do przeglądarki.

[Uruchomienie](#budowanie-i-uruchamianie) · [Przykład Kalendarza](#od-adresu-do-zapisu-wydarzenia) ·
[API v1](#api-ekranów-v1) · [Nawigacja](#powłoka-i-nawigacja-json) ·
[Formularze](#formularze-i-zapis) · [Tłumaczenia](#język-interfejsu) ·
[Nowy ekran](#jak-dodać-ekran)

## Budowanie i uruchamianie

Po [konfiguracji Django i bazy](DEVELOPMENT.md) wykonaj poniższe polecenia
z katalogu głównego repozytorium. [Pakiet aplikacji](../frontend/app/package.json)
wymaga Node.js 22+ i pnpm 11+ oraz wskazuje pnpm 11.25.0. Używa Reacta 18,
TypeScriptu i esbuild.

```sh
pnpm --dir frontend/app install --frozen-lockfile
.venv/bin/python manage.py runserver 127.0.0.1:8000
```

Przy `DEBUG=true` [runserver](../backend/core/management/commands/runserver.py)
buduje aplikację przed startem i przed pierwszym żądaniem strony lub API po
zmianie źródeł. Odśwież otwartą kartę, aby pobrać nowy JavaScript.
[Kontroler kompilacji](../backend/core/dev_frontend.py) porównuje zawartość
`src/`, katalogów tłumaczeń, konfiguracji i plików zależności oraz sprawdza
manifest i obecność obu plików wejściowych. Równoległe żądania czekają na
jeden proces. Statyczne zasoby i `/health/` omijają tę kontrolę.

| Sytuacja | Co zrobić |
| --- | --- |
| Strona lub API zwraca 503 z błędem budowania | Przeczytaj wynik TypeScriptu i esbuild w terminalu Django. Popraw źródła i odśwież stronę. Dla tej samej wersji kodu serwer odczekuje co najmniej 5 s przed kolejną próbą. Limit jednej kompilacji wynosi 120 s. |
| Django uruchomione z edytora nie znajduje pnpm | W lokalnym `.env` ustaw `FRONTEND_BUILD_PATH` na katalogi z Node.js i pnpm, rozdzielone tak jak w systemowym `PATH`. Uruchom serwer ponownie. |
| Zmieniły się zależności | Ponów `install --frozen-lockfile`. Automatyczne budowanie ma wyłączoną instalację paczek. |
| Potrzebujesz osobnego procesu obserwującego pliki | Uruchom `pnpm --dir frontend/app dev` oraz w drugim terminalu `.venv/bin/python manage.py runserver --no-frontend-build`. W tym trybie sprawdzaj typy poleceniem `pnpm --dir frontend/app typecheck`. |
| Testy zgłaszają brak manifestu | Wykonaj `pnpm --dir frontend/app build` przed testami renderującymi strony. Testy i procesy WSGI/ASGI wymagają gotowych zasobów. |

[Skrypt budowania](../frontend/app/build.mjs) uruchamiany po `tsc --noEmit`
zapisuje moduły ESM z hashem w nazwie, części ładowane na żądanie i licencje
w ignorowanym przez Git katalogu `static/frontend/`. Po udanej kompilacji
podmienia `manifest.json` z wpisami `main` i `english`.
[Tag Django](../backend/core/templatetags/frontend.py) tworzy adresy skryptów
przez `static()`. [Obraz aplikacji](../deploy/Dockerfile) buduje również
osobny [edytor Excalidraw](../frontend/board/), który działa w iframe.
Lokalna konfiguracja edytorów jest w [Dokumentach](OFFICE.md).

## Od adresu do zapisu wydarzenia

Przykład pokazuje, gdzie szukać błędu, gdy Kalendarz poprawnie otwiera miesiąc,
ale brakuje wydarzeń albo nie da się ich zapisać.

1. Użytkownik otwiera `/calendar/?date=2026-03-16` lub odpowiedni adres
   z prefiksem `/workplaces/<slug>/`. [Widok `index`](../backend/planner/views.py)
   ustala dzień i adresy odczytu, tworzenia, edycji oraz usuwania. Parametr
   `event` z dostępnym wydarzeniem ma pierwszeństwo przed `date`.
2. [Serializer Kalendarza](../backend/planner/frontend.py) zwraca
   `type: "calendar"`, tytuł, `data.config` oraz `data.form`.
   [Szablon](../backend/planner/templates/planner/index.html) daje pierwszy HTML.
   [PageApp](../frontend/app/src/PageApp.tsx) wybiera komponent na podstawie `type`.
3. [CalendarPage](../frontend/app/src/calendar/CalendarPage.tsx) pobiera osobno
   wpisy dla zakresu `start` i `end`. Widok `events_list` akceptuje zakres
   do 370 dni. Łączy wydarzenia Workspace z terminami widocznych, niezakończonych
   zadań, gdy moduł Przestrzeni jest włączony. Wpis z `source: "tasks"`
   prowadzi do zadania.
4. [EventEditor](../frontend/app/src/calendar/EventEditor.tsx) przekazuje
   zmiany przez `pageRequest` na adres z konfiguracji. Django sprawdza
   [CalendarEventForm](../backend/planner/forms.py). Po poprawnym zapisie
   zwraca dane wydarzenia, przy błędzie HTTP 400 z `errors`.
5. Kalendarz odświeża zakres. Zdarzenie `ancore:calendar-changed` pozwala
   [panelowi „Plan na dziś”](../frontend/app/src/shell/TodaySidebar.tsx)
   przerwać starszy odczyt i pobrać świeże dane.

**Wskazówka diagnostyczna.** W karcie sieciowej przeglądarki sprawdź parametr
`url` każdego żądania. Dane strony, lista wydarzeń i zapis mogą używać tego
samego adresu API, ale mają różne cele w parametrze `url`.

## Podział źródeł i cykl życia

| Obszar | Dane z Django | Widok React |
| --- | --- | --- |
| Kalendarz | [planner](../backend/planner/frontend.py) | [calendar](../frontend/app/src/calendar/) |
| Dla ciebie i Ustawienia | [dashboard](../backend/dashboard/frontend.py) | [dashboard](../frontend/app/src/dashboard/) |
| Przestrzenie, zadania i Tagi | [spaces](../backend/spaces/frontend.py), [tag_frontend](../backend/spaces/tag_frontend.py) | [spaces](../frontend/app/src/spaces/), [tasks](../frontend/app/src/tasks/), [tags](../frontend/app/src/tags/) |
| Filtry i Pulpity | [filter_frontend](../backend/dashboard/filter_frontend.py), [pulpit_frontend](../backend/dashboard/pulpit_frontend.py) | [filters](../frontend/app/src/filters/), [pulpits](../frontend/app/src/pulpits/) |
| Dysk i Dokumenty | [documents](../backend/documents/frontend.py) | [documents](../frontend/app/src/documents/) |
| Workspace, zaproszenia i dostęp | [workplaces](../backend/workplaces/frontend.py) | [workspaces](../frontend/app/src/workspaces/) |
| Logowanie, rejestracja i profil | [accounts](../backend/accounts/frontend.py) | [accounts](../frontend/app/src/accounts/) |
| Nawigacja i panele | [core.shell](../backend/core/shell.py) | [shell](../frontend/app/src/shell/) |

Przy pierwszym wejściu [core.frontend.render](../backend/core/frontend.py)
wskazuje serializer na podstawie nazwy szablonu w `SCREENS`. Przekazuje
`frontend_bootstrap` do szablonu. [core/base.html](../backend/core/templates/core/base.html)
osadza dane przez `json_script` i przekazuje token CSRF w `data-csrf-token`.
Strony uwierzytelniania mają własny [auth_base.html](../backend/accounts/templates/accounts/auth_base.html).

[main.tsx](../frontend/app/src/main.tsx) uruchamia równolegle ładowanie
powłoki i kodu wybranego ekranu. Rejestr w [PageApp](../frontend/app/src/PageApp.tsx)
jest częścią modułu startowego. `preloadPage(page)` kończy się, gdy komponenty
ekranu są gotowe do renderowania. Dopiero wtedy `createRoot` i pierwszy render
Reacta zastępują HTML z Django. [Funkcja preloadable](../frontend/app/src/shared/preload.tsx)
przechowuje osobno dla każdego importu sam komponent, bez danych użytkownika.
W zalogowanej aplikacji działają dwa niezależne korzenie Reacta.

| Kontener | Co do niego należy | Kiedy się zmienia |
| --- | --- | --- |
| `[data-react-global-panels]` | [Shell](../frontend/app/src/shell/Shell.tsx), menu, panele, powiadomienia i skróty | Zachowuje stan przy przejściu między ekranami. Dostaje aktualne dane powłoki. |
| `[data-react-root="page"]` | `PageApp` i moduł załadowany dla danego `type` | Przy zmianie strony poprzedni komponent zostaje odmontowany, a kolejny dostaje własne `initial` i `csrfToken`. |

W Przestrzeni Lista, Tablica i Backlog korzystają z [DetailPage](../frontend/app/src/spaces/DetailPage.tsx).
Dla `space-detail` wartość `data.view` wskazuje dodatkowy
[moduł zakładki](../frontend/app/src/spaces/views.ts). Podsumowanie, Oś czasu, Raporty i Ustawienia
ładują się tylko wtedy, gdy są potrzebne, równolegle z `DetailPage`.
Zmiana zakładki przechodzi przez nawigację. Lokalne odświeżenie wyników
zachowuje widok. Grupowanie według statusu lub sprintu zależy od widoku
i tablicy zadań. Przy zaznaczaniu zachowaj referencje do danych i funkcji
obsługi, aby [wiersze](../frontend/app/src/spaces/Item.tsx) z niezmienionymi
właściwościami mogły pominąć renderowanie.

Na Tablicy `DetailPage` zachowuje elementy kart przy rozpoczęciu
i anulowaniu przeciągania. Kolumny aktualizują wtedy komunikaty o ograniczeniach
ruchu. [useItemMotion](../frontend/app/src/spaces/useItemMotion.ts) grupuje
zdarzenia ruchu i przewijania w `requestAnimationFrame`. Po zatrzymaniu
wskaźnika kolejne klatki są potrzebne tylko podczas przewijania przy krawędzi.
Miejsce wstawienia wyznacza wyszukiwanie binarne według środków kart.
Przy upuszczeniu sprawdzane są też współrzędne ostatniego zdarzenia,
które może nadejść przed kolejną klatką.

Podczas przesuwania znacznika na Tablicy pomiary do animacji obejmują
widoczne karty i ich bezpośrednich sąsiadów w poprzedniej i bieżącej
kolumnie. Przy zapisie i cofnięciu operacji uwzględniają wszystkie widoczne
kolumny. Backlog ma wspólny obszar przewijania, więc zmiana wysokości
jednej grupy może przesunąć kolejne grupy. Przy `prefers-reduced-motion: reduce`
pomijane są pomiary do animacji i same animacje przesunięcia.

Zachowaj jeden komponent zarządzający każdym fragmentem DOM. Zachowanie
w React wiąż w efektach i usuwaj przy odmontowaniu. Adapter poza korzeniem,
który ma działać po zmianie ekranu, inicjalizuj przy pierwszym załadowaniu
i na `ancore:content-loaded`. Sprzątaj nasłuchiwanie, obserwatory, timery
i odczyty sieciowe. Przy wymianie skryptu `AncoreReactRuntime.dispose()`
usuwa poprzednie korzenie i nasłuchiwanie.

## API ekranów v1

Jest to wewnętrzny interfejs aplikacji oparty na sesji Django.
[Routing](../backend/ancore/urls.py) udostępnia pierwsze trzy adresy również
z prefiksem `/workplaces/<slug>/`. W komponencie korzystaj z `initial.api_url`,
`shell.navigation_url` i `shell.refresh_url`, aby zachować kontekst otwartej
karty także po przełączeniu Workspace w innej karcie.

| Adres | Metoda | Zastosowanie i odpowiedź |
| --- | --- | --- |
| `/api/v1/page/` | GET, POST | Odczyt ekranu, formularza albo danych operacji. Po zapisie możliwe są dane domenowe lub `{redirect}`. |
| `/api/v1/navigation/` | GET | Przejście na stronę. Odpowiedź zawiera `page`, `shell`, `csrf_token` i `messages` lub przekierowanie. |
| `/api/v1/shell/` | GET | Odświeżenie menu. Zwraca `account_id`, `workplace_id`, `collections`, `favorites` i `default_pulpit_color`. |
| `/accounts/api/v1/page/` | GET, POST | [Oddzielny zestaw operacji kont](#api-i-interfejs-kont) z obsługą niezalogowanej sesji na wybranych trasach. |

Każdy z tych adresów przyjmuje parametr `url` z zakodowaną lokalną ścieżką
i jej parametrami. Przykładowy odczyt danych strony w aktywnej sesji wygląda tak.

```http
GET /api/v1/page/?url=%2Fcalendar%2F%3Fdate%3D2026-03-16 HTTP/1.1
Accept: application/json
```

[Typ Page](../frontend/app/src/shared/page.ts) zawiera `type`, `title`, `url`,
`api_url`, `data` i opcjonalne `styles` oraz `read_only`. Struktura `data`
zależy od widoku. Typy powłoki i pełnej odpowiedzi nawigacji są w
[navigation-types.ts](../frontend/app/src/shell/navigation-types.ts).
Operacje takie jak pobranie wydarzeń zwracają własny JSON.

[Wiersze zadań](UI.md#wiersze-zadań) korzystają z typu
[`TaskRowData`](../frontend/app/src/spaces/types.ts). W Przestrzeni,
Podzadaniach i Filtrach te pola dostarcza [`item_payload`](../backend/spaces/frontend.py).
W [„Dla ciebie”](../backend/dashboard/frontend.py) dane zadania są w `row.task`,
a klucz, tytuł, adres, etykieta stanu i termin pozostają w `row`.
Pole `scrum` określa widoczność punktów oddzielnie dla każdego zadania.
Filtry i „Dla ciebie” grupują zadania według kategorii, etykiety i koloru stanu.

W zakładce „Podzadania” [SubtaskPreview](../frontend/app/src/tasks/SubtaskPreview.tsx)
pobiera przez `useDialogRequest` dane wybranego podzadania. GET w API stron
z adresem podzadania i parametrem `preview=1` ponownie sprawdza widoczność
i zwraca wspólne dane `TaskDetailsData` z oczyszczonym opisem i właściwościami
podzadania. [TaskSidebar](../frontend/app/src/tasks/TaskDetails.tsx) korzysta
z tych samych przejść co w zadaniu głównym. Zmiana etapu wysyła `action=status`,
`status`, `source_status` i `source_in_backlog` na `item.action_url` podzadania.
Po zapisie odświeżane są podgląd i bieżąca lista rodzica. Ponowienie odczytu
po błędzie nie powtarza zapisu. Zwykłe wejście pod adres podzadania nadal
prowadzi do listy podzadań głównego przodka. „Edytuj” pobiera formularz z `edit_url`.

### Granice dostępu i błędy

[Adapter](../backend/core/frontend.py) rozwiązuje ścieżkę przez `resolve()`
i sprawdza parę moduł–funkcja w `VIEWS`. Cel ze wskazanym Workspace musi
pasować do kontekstu żądania. Przy obsłudze strony i nawigacji
[polityka Workspace](../backend/workplaces/policy.py) oraz widok domenowy
ponownie sprawdzają dostęp. Wywołanie `shell` składa dane menu bez uruchamiania
widoku docelowego. Serwer odrzuca zewnętrzne adresy i usuwa nagłówki dawnych
żądań o fragmenty HTML. [Wspólny dekorator](../backend/core/api.py) ustawia
`Cache-Control: no-store`.

- **400** oznacza m.in. niepoprawny cel, treść JSON lub błędy formularza.
  Sprawdź `message`, `errors` albo zwrócony schemat pól zależnie od operacji.
- **401** wymaga ponownego logowania. **403** może wynikać z odrzucenia CSRF,
  braku dostępu lub próby przekroczenia granicy Workspace.
- **404** występuje m.in. dla niedozwolonego celu lub niewidocznego obiektu.
  **405** wskazuje niewłaściwą metodę.
- **409** w operacjach z kontrolą rewizji wymaga obsługi konfliktu. Zachowaj
  szkic i umożliw sprawdzenie bieżącej wersji przed ponowieniem.
- **501** może wskazywać brak serializera lub odpowiedź HTML z widoku,
  który nie obsługuje jeszcze operacji przez API.

Do odczytu i zapisu strony używaj [pageRequest](../frontend/app/src/shared/page.ts).
Przyjmuje adres API, adres docelowy, token CSRF i `AbortSignal`. Bez ciała
wysyła GET, z ciałem POST. Dodaje `X-CSRFToken`, wymaga odpowiedzi JSON
i zgłasza `PageError` z `status` oraz `data` po nieudanej odpowiedzi JSON.
Domyślny limit czasu wynosi 20 s. Przy wysyłaniu partii plików na Dysk lub do
Dokumentów [DocumentDialog](../frontend/app/src/documents/DocumentDialog.tsx)
przekazuje 5 minut przez parametr `timeoutMs`.
[request](../frontend/app/src/shared/api.ts)
obsługuje bezpośrednie wywołania JSON, m.in. nawigację i odświeżanie menu.
Dla niego limit wynosi 15 s, a wyjątkiem jest `ApiError`.

## Powłoka i nawigacja JSON

[Kontroler nawigacji](../frontend/app/src/shell/navigation.ts) przejmuje
obsługiwane linki i formularze GET w obrębie tego samego źródła.
`canNavigate` sprawdza wzorce ścieżek. Pobrania plików, otwieranie nowej
karty oraz ekrany z `data-app-full-navigation` zachowują pełną nawigację.

1. Zdarzenie `ancore:before-navigate` pozwala zablokować wyjście przez
   `preventDefault()` lub poczekać na operację przez `detail.waitUntil()`.
   [useDirtyGuard](../frontend/app/src/shared/useDirtyGuard.ts) osłania
   niezapisany szkic i zapis w toku również przed zamknięciem karty.
2. Nowe przejście przerywa poprzedni odczyt. Po 180 ms pojawia się wskaźnik
   ładowania, a bieżąca treść przestaje reagować na działania użytkownika.
3. Inny Workspace w ścieżce wymaga pełnego przejścia. Zmiana konta, Workspace
   albo `build_id` wykryta w odpowiedzi również powoduje pobranie całej strony.
4. `preparePage` równolegle ładuje kod przez `preloadPage` i brakujące arkusze z `page.styles`.
   [Rejestr stylów](../backend/core/shell.py) obsługuje też pierwszy HTML.
   Arkusz pobrany z `media="not all"` zaczyna działać dopiero po przyjęciu
   odpowiedzi. Błąd pobierania pozostawia dotychczasowy ekran i komunikat.
5. Przy przejściu aplikacja aktualizuje historię, wysyła
   `ancore:content-unloading`, podmienia dane powłoki, aktywuje style
   i montuje stronę. Następnie wysyła `ancore:messages` oraz
   `ancore:content-loaded` i przywraca przewinięcie lub wskazaną kotwicę.

Do zmiany strony używaj `navigate()`. Do lokalnej zmiany parametrów lub
fragmentu adresu po odświeżeniu danych służy `setPageLocation()`. Oba
współpracują z `window.AncoreApp`, dzięki czemu Wstecz i Dalej zachowują
historię widoku. Przy usunięciu celu powrotu przekaż
`invalidated_return_paths` do `invalidateManagementReturn`.

### Globalne wyszukiwanie, powiadomienia i Sticker

| Element | Stan i sposób aktualizacji |
| --- | --- |
| [Plan na dziś](../frontend/app/src/shell/TodaySidebar.tsx) | Panel początkowo zwinięty czeka z utworzeniem kalendarza i pierwszym odczytem do otwarcia. Po zwinięciu zachowuje załadowaną listę i miesiąc. Otwarty panel odświeża bieżącą stronę w widocznej karcie co minutę oraz po powrocie do karty lub zmianie w kalendarzu. |
| [Wyszukiwarka](../frontend/app/src/shell/Search.tsx) | Puste pole pobiera ostatnie elementy przez `recent=1`. Jeden znak nie wywołuje żądania. Od dwóch znaków wyszukiwanie rusza po 180 ms, zmiana frazy anuluje starszy odczyt. |
| [Kolekcje](../frontend/app/src/shell/Collections.tsx) | Menu Przestrzeni, Pulpitów i Filtrów korzystają z bieżących uprawnień. Zmiana gwiazdki odświeża menu bez utraty filtrów i szkicu aktualnej strony. |
| [Powiadomienia](../frontend/app/src/shell/GlobalPanels.tsx) | W widocznej karcie licznik pobiera `summary=1` co 30 s i m.in. po odzyskaniu połączenia. [Panel](../frontend/app/src/shell/NotificationPanel.tsx) zachowuje filtry między otwarciami. Po potwierdzeniu pojedynczej operacji [aktualizuje listę](../frontend/app/src/shell/notificationState.ts) z uwzględnieniem bieżącej strony i podpisanego stanu listy. Operacje zbiorcze korzystają z [podpisanego stanu listy](MECHANISMS.md#11-historia-a-powiadomienia) i ponownie pobierają wyniki. |
| [Sticker](../frontend/app/src/shell/Sticker.tsx) | Treść trafia do `localStorage` pod `ancore:sticky-note:v2:user:<id>`, układ pod osobny klucz z końcówką `:layout`. Zdarzenie `storage` synchronizuje tekst między kartami. Bez dostępu do magazynu pozostaje stan w pamięci. |

## Formularze i zapis

[form_payload](../backend/core/frontend.py) buduje schemat z formularza Django.
Zachowuje dozwolone opcje relacji, wartości, błędy, typy pól, identyfikatory
i stan ukrycia lub blokady. Dla zestawu formularzy przekaż również
`management_form` i respektuj `required` każdego wiersza.

| Rodzaj danych | Co wysłać |
| --- | --- |
| Proste pola | Płaski obiekt JSON. `json_object` zamienia `null` na pusty tekst, odrzuca zagnieżdżone obiekty i listy. |
| Wybór wielu rekordów, formularz z plikiem | `FormData`. Dla powtarzanych pól stosuj `append`. Przeglądarka sama ustawia nagłówek multipart i granicę części. |
| Układ gadżetów lub Podsumowania Przestrzeni | Widoki wskazane w `JSON_BODY_VIEWS` samodzielnie sprawdzają strukturę, identyfikatory i rewizję. |

[FormDialog](../frontend/app/src/forms/FormDialog.tsx) korzysta z `field_name`
do rozmieszczania pól oraz z `name` do zapisu. Dla pola podzadania
`field_name` może mieć wartość `description`, a `name` wartość
`subtask-description`. Pominięcie prefiksu zmienia sposób odczytu przez Django.
[usePageActions](../frontend/app/src/shared/usePageActions.ts) otwiera okno
z `page.data` dla typu `form` lub z `page.data.modal` dla ekranu z własną
listą. Przekaż element wywołujący i zachowaj [powrót fokusu](UI.md#modale-i-formularze).

**Zapis i odświeżenie obsługuj osobno.** Gdy POST komentarza zakończył się
powodzeniem, a kolejny odczyt zawiódł, ponów tylko odczyt. Tak działa
[TaskPage](../frontend/app/src/tasks/TaskPage.tsx). Błąd zapisu pozostawia
szkic do poprawienia. Przykłady regresji są w
[testach odświeżania zadania](../frontend/app/tests/task-refresh.test.mjs).

Tekst użytkownika wyświetlaj jako tekst. W potwierdzeniu zawierającym nazwę
obiektu użyj `showConfirmModal({ messageText: ... })`. Formatowany opis
zadania ma osobny mechanizm [oczyszczania HTML](../backend/spaces/description.py).
Pliki pobieraj przez adresy z widoku, z zachowaniem [kontroli dostępu](TEAMWORK.md).

### Formularze na stronach ustawień

[SettingsLayout](../frontend/app/src/forms/SettingsLayout.tsx) rozmieszcza
widoczne i ukryte pola formularza. [SettingsForm](../frontend/app/src/shared/SettingsForm.tsx)
dostarcza tytuł, sekcje i stopkę. Uwzględnij `dirty`, `pending` oraz
`readOnly`. Po udanym zapisie odśwież schemat i rewizję. Gdy zmieniła się
nazwa zasobu lub dostępne sekcje, [Shell](../frontend/app/src/shell/Shell.tsx)
odbiera zdarzenia `ancore:space-settings-saved`, `ancore:drive-settings-saved`,
`ancore:pulpit-settings-saved` i `ancore:filter-settings-saved`.

W [„Dla ciebie”](../frontend/app/src/dashboard/ForYouPage.tsx) właściciel
i administrator Workspace otrzymują dodatkowo `banner_edit_url`.
`WorkspaceBannerAction` pobiera galerię, kadr i wersję dopiero przy otwieraniu
okna. [writeBannerDraft](../frontend/app/src/forms/SettingsBanner.tsx)
dodaje pola i wersję banera do `FormData`. Po POST na ten sam adres React
aktualizuje obraz i kadr bez przeładowania listy. Błąd starszej wersji pozostaje
w oknie. Odpowiednie sprawdzenia są w [testach banerów](../backend/workplaces/test_banners.py).

### Wspólna paginacja

[core.list_window](../backend/core/list_window.py) ustala `PAGE_SIZE = 50`.
Przekaż do `window_page` zbiór po kontroli dostępu, filtrowaniu i stabilnym
sortowaniu. Domyślny parametr `page` liczy strony od 1. Niepoprawny numer
prowadzi do pierwszej strony, a numer przekraczający zakres do ostatniej.
`window_payload` zwraca m.in. `page`, `total_pages`, `count`, `start`, `end`,
`pages`, `previous` i `next`. Linki zachowują adres Workspace i kryteria.

- [Pagination](../frontend/app/src/shared/Pagination.tsx) korzysta z adresów API.
  Ekran wyboru Workspace po logowaniu korzysta ze zwykłej nawigacji.
  [Pierwszy render Django](../backend/core/templates/core/includes/pagination.html)
  stosuje ten sam układ i zwykłe odnośniki. Do 50 wyników pasek jest ukryty.
- [usePaginatedPage](../frontend/app/src/shared/usePaginatedPage.ts) zmienia
  stronę katalogu bez utraty niezapisanej frazy, pomija przedawnione odpowiedzi
  i aktualizuje historię. Zmiana kryteriów zaczyna od pierwszej strony.
  Przy zmianie strony wyczyść zaznaczenia ukrytych wierszy.
- Listy na tym samym ekranie korzystają z odrębnych parametrów, np.
  `members_page` i `links_page` w Workspace, `sidebar_library_page` na Dysku
  i `sidebar_task_page` w panelu dnia. Tabele lokalnie edytowanych danych
  używają `paginationData` po filtrowaniu i sortowaniu pełnej kolekcji.
- Kolumny Tablicy korzystają z [LoadMore](../frontend/app/src/shared/LoadMore.tsx).
  Każde żądanie zwiększa zakres wybranej kolumny o 50. Odpowiedź zawiera
  także poprzednie karty. Użyj jej do zastąpienia bieżącego zestawu.

## API i interfejs kont

[API kont](../backend/accounts/api.py) dopuszcza anonimowo logowanie,
rejestrację i potwierdzanie zaproszeń. Wybór oraz tworzenie Workspace,
profil, baner, zmiana statusu i wylogowanie wymagają sesji. Zmiany banera,
statusu oraz wylogowanie wymagają POST. [Serializer](../backend/accounts/frontend.py)
czyści wartości pól haseł również po błędnej walidacji.

Po logowaniu adapter przenosi do odpowiedzi stan sesji i odnowione cookie
CSRF. [Widok logowania](../backend/accounts/views.py) kieruje do oczekującego
zaproszenia lub wyboru Workspace. Parametr `next` nie nadpisuje tego wyboru.
Profil może otworzyć się przez zwykłą nawigację aplikacji, a jego własne
akcje używają adresu API kont przekazanego w danych ekranu.

## Język interfejsu

[Widok zmiany języka](../backend/accounts/views.py) przyjmuje POST pod
`/accounts/language/` i przeładowuje dokument. Zalogowanemu użytkownikowi
zapisuje wybór na koncie. Dla osoby niezalogowanej ustawia cookie.
Middleware `core.i18n` sprawdza kolejno ustawienie konta, cookie i domyślny
polski. Po logowaniu wcześniejszy wybór z cookie może uzupełnić pustą
preferencję konta.

1. Pisz komunikat po polsku i dodaj odpowiednik angielski pod tym samym
   kluczem w jednym z plików `backend/core/translations/*.json`. Klucze są
   wspólne dla Django i Reacta. Nowy plik trzeba również zaimportować
   w `frontend/app/src/english.ts`.
2. Użyj `t` podczas żądania i `lazy_t` dla etykiet deklarowanych przy imporcie,
   np. w klasie formularza. W szablonie użyj `{% load ancore_i18n %}` i
   `{% t 'Zapisz' %}`. W React importuj `t` oraz `locale` z `shared/i18n`.
   Formatowanie dat korzysta z `pl-PL` lub `en-GB`.
3. Przetłumacz cały komunikat, a potem podstaw parametry. Zachowaj identyczne
   nazwy parametrów, np. `t('Zaznacz dysk {name}', { name: row.name })`.
   Nazwy i treści użytkowników pozostają oryginalne.
   [Domyślne etykiety Przestrzeni](../backend/spaces/defaults.py) wymagają
   zgodności szablonu, klucza i pierwotnej nazwy.
4. Sprawdź etykiety, błędy oraz nazwy dostępności w obu językach. Dla
   `<html lang="en">` Django ładuje moduł `english` przed `main`. Język
   wpływa na `build_id` powłoki, więc nawigacja wykryje zmianę dokonaną
   w innej sesji. Po udanej automatycznej kompilacji `runserver` czyści
   pamięć podręczną tłumaczeń po stronie Django.

## Jak dodać ekran

1. **Widok i dostęp.** Zacznij od tras zwykłych i z prefiksem Workspace.
   Wyznacz dane przez `workspace_owner(request)` i `request.workplace`.
   Dla Przestrzeni oraz zadań użyj [visible_to](../backend/spaces/access.py).
   Ogranicz również relacje w formularzach. Autorem operacji jest `request.user`.
2. **Pierwszy render.** Dodaj szablon i jawny serializer w aplikacji Django.
   Przez `core.frontend.render` przekaż wyłącznie potrzebne pola oraz adresy
   dozwolonych działań. Zarejestruj szablon w `SCREENS`, a cele API w `VIEWS`.
3. **Komponent.** Dodaj typ danych modułu i komponent przyjmujący `PageProps`.
   W [PageApp](../frontend/app/src/PageApp.tsx) przypisz `type` do importu
   z eksportem domyślnym. Użyj [wspólnych komponentów](UI.md).
4. **Przejście z innej strony.** Jeżeli ekran ma wspierać nawigację JSON,
   sprawdź `canNavigate`, `page_styles`, menu i zachowanie formularzy
   z niezapisanymi danymi. Porównaj bezpośrednie wejście z przejściem
   z aplikacji i ponownym wejściem przez Wstecz.
5. **Weryfikacja.** Sprawdź poprawny zapis, błędny formularz, brak sesji,
   odmowę dostępu, prywatny rekord i inny Workspace. Przykłady są w
   [testach ekranów](../backend/core/test_frontend.py),
   [nawigacji](../backend/core/test_navigation_frontend.py) i
   [testach React](../frontend/app/tests/).

```sh
pnpm --dir frontend/app build
pnpm --dir frontend/app test
.venv/bin/python scripts/run_tests.py core.test_frontend core.test_navigation_frontend core.test_form_payload
```

Przy zmianach językowych uwzględnij również testy obu wersji interfejsu.

```sh
.venv/bin/python scripts/run_tests.py core.test_i18n core.test_dev_frontend spaces.test_i18n dashboard.test_i18n
```
