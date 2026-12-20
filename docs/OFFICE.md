# Dysk, Dokumenty i edytory

[Dokumentacja](README.md) · [Dostęp zespołu](TEAMWORK.md) · [Instalacja na serwerze](PRODUCTION.md)

Wybierz miejsce zapisu według tego, kto ma otwierać i zmieniać pliki.
Dysk i Dokumenty korzystają z tych samych edytorów biurowych, ale mają
osobne katalogi, kosze i zasady dostępu.

[Praca z plikami](#praca-z-plikami) · [Uruchomienie lokalne](#uruchomienie-lokalne) ·
[ONLYOFFICE](#połączenia-z-onlyoffice) · [Zapis](#zapis-i-granice-dostępu) ·
[Diagnostyka](#diagnostyka)

## Gdzie zapisać plik

| Potrzeba | Gdzie pracować | Kto uzyska dostęp |
| --- | --- | --- |
| Wspólny arkusz, prezentacja lub tablica dla całego Workspace | **Dokumenty** pod `/office/` | Osoby z dostępem do Workspace i włączonego modułu. Gość ma odczyt |
| Foldery, archiwa, zdjęcia lub materiały dla wybranych osób | **Dysk** pod `/documents/` | Zależnie od ustawienia dysku. Nowy niezależny dysk jest domyślnie prywatny. Można go udostępnić wybranym osobom lub całemu Workspace |
| Pliki powiązane z konkretną Przestrzenią | Zakładka **Dokumenty** w otwartej Przestrzeni, `/space/<slug>/?view=documents` | Dysk Przestrzeni dziedziczy jej widoczność i prawa edycji. Obserwator i gość mają odczyt |

**Przykład.** Jeśli specyfikację może czytać tylko zespół prywatnej
Przestrzeni, prześlij ją w zakładce **Dokumenty** tej Przestrzeni.
W module **Dysk** otworzysz ten sam plik w powiązanym dysku.
Osobny katalog **Dokumenty** w menu Workspace ma szerszy zakres dostępu.

Właściciel Workspace nie uzyskuje automatycznie dostępu do prywatnego
dysku utworzonego przez inną osobę. W prywatnym dysku uprawnienia wynikają
z autorstwa i udostępnień. Obserwator ma odczyt, a rola gościa Workspace
wyklucza edycję wspólnych danych niezależnie od praw w dysku.
Dysk Przestrzeni wymaga włączonych modułów Dysk i Przestrzenie.
[Reguły dostępu](../backend/documents/access.py) dotyczą również wyszukiwania,
pobierania, podglądu i sesji edytora.

## Praca z plikami

### Utworzenie i otwarcie

1. Wejdź do **Dokumentów**. W panelu **Tworzenie dokumentów** wybierz format
   lub **Prześlij dokumenty**.
2. Przy tworzeniu uzupełnij **Nazwę pliku** i wybierz **Utwórz i otwórz**.
   Pełny edytor otwiera się w nowej karcie. Gdy przeglądarka ją zablokuje,
   wybierz **Otwórz edytor** w oknie potwierdzenia. Plik już istnieje.
3. Aby zmienić nazwę, kliknij tytuł u góry edytora. **Enter** lub kliknięcie
   poza polem zapisuje nazwę, **Esc** anuluje. Strzałka powrotu prowadzi
   do katalogu źródłowego.

| Wybór | Format | Edytor |
| --- | --- | --- |
| Dokument | DOCX | ONLYOFFICE |
| Arkusz kalkulacyjny | XLSX | ONLYOFFICE |
| Prezentacja | PPTX | ONLYOFFICE |
| PDF lub Formularz PDF | PDF | ONLYOFFICE. Wariant formularza włącza projektowanie pól |
| Tablica | Scena Excalidraw | Wbudowany edytor tablicy, niezależny od ONLYOFFICE |

Z **Dysku** otwórz istniejący DOCX, XLSX, PPTX lub PDF. Zapis zmieni plik
w tym samym dysku i folderze. Pełne edytory korzystają z języka interfejsu
Ancore. Zmiana języka pozostawia nazwy i treść plików bez zmian.

Katalogi mają widok listy i kafelków. Na stronie mieści się do 50 pozycji
łącznie z folderami i plikami. Lista dysków w panelu bocznym ma własne strony.
Zmiana strony czyści zaznaczenie. Zmiana wyszukiwania, filtrów lub sortowania
zaczyna listę od początku. Gwiazdki są osobiste. Pliki z kosza można przywrócić.

### Starsze formaty i kopie

Przy skonfigurowanym ONLYOFFICE otwórz podgląd pliku i wybierz
**Otwórz kopię w pełnym edytorze**. Oryginał pozostanie na miejscu.
W przypadku Dysku kopia trafi do tego samego folderu.

| Oryginał | Kopia do edycji |
| --- | --- |
| DOC, RTF, TXT | DOCX |
| XLS, CSV | XLSX |
| PPT | PPTX |

Po konwersji porównaj układ i zawartość obu plików. Dla TXT z pełnym
podglądem tekstowym w Dokumentach można też wybrać **Utwórz edytowalną kopię**.
Taka kopia zawiera sam tekst. W starszym [edytorze tekstu Ancore](../frontend/app/src/documents/TextPage.tsx)
zapisz zmiany przed wyborem **Utwórz kopię w pełnym edytorze DOCX**.

W formularzu danych pliku DOCX, XLSX, PPTX lub PDF w Dokumentach dostępne
jest pole **Używaj jako szablonu**. Widok `?view=templates` pokazuje oznaczone
pliki. [Formularz tworzenia z szablonu](../backend/documents/office_extras.py)
pod `/office/templates/create/` korzysta z ostatniej zapisanej treści.
Kopia ma własny identyfikator i sesję edytora, a oznaczenie szablonu
pozostaje przy oryginale. Panel tworzenia nie zawiera osobnego kafelka
„Z szablonu”.

### Tablica

Wstawiaj tekst, kształty, strzałki i obrazy PNG, JPEG lub WebP.
[Edytor](../frontend/board/board.jsx) zapisuje scenę po około 1,2 s przerwy
w edycji. Możesz też użyć **Ctrl+S** lub **⌘S**. Pobranie dokumentu z katalogu
zwraca ostatnią zapisaną scenę jako plik `.excalidraw`. Menu główne
Excalidraw jest ukryte.

> [!IMPORTANT]
> Tablica nie obsługuje współedycji na żywo. Jeśli ktoś zapisał nowszą
> wersję, starsza karta wstrzyma zapis. Zostaw ją otwartą i porównaj sceny
> w dwóch kartach. Zamknięcie lub odświeżenie może usunąć niezapisane zmiany.

## Uruchomienie lokalne

[Instalacja serwerowa](PRODUCTION.md#instalacja) przez
`sh ancore-install.sh install` buduje oba frontendy i uruchamia ONLYOFFICE.
Poniższe kroki dotyczą [lokalnego Django](DEVELOPMENT.md).
Możesz korzystać z tablicy bez serwera dokumentów. Do edycji formatów
biurowych i konwersji potrzebujesz dostępnej instancji ONLYOFFICE Docs.

### Zasoby tablicy

W katalogu głównym repozytorium wykonaj poniższe polecenia.

```sh
pnpm --dir frontend/board install --frozen-lockfile
pnpm --dir frontend/board build
```

Powstanie `static/vendor/board/`. Git pomija ten katalog. Zbuduj go przed
`collectstatic` i po zmianach w `frontend/board/`. Automatyczne budowanie
[frontendu aplikacji](FRONTEND.md) dotyczy osobnego pakietu `frontend/app/`.

[Pakiet tablicy](../frontend/board/package.json) przypina Excalidraw 0.18.1,
React 18.3.1 i esbuild 0.25.12. [Skrypt budowania](../frontend/board/build.mjs)
kopiuje fonty lokalnie, zastępuje zapasowy adres CDN, dopasowuje ikony
i zbiera informacje licencyjne w `THIRD_PARTY_LICENSES.txt`. Po zmianie
wersji sprawdź reguły podmiany ikon i fontów oraz ukrycie menu
w [stylach tablicy](../frontend/board/board.css).

### Osobny serwer dokumentów

Jeśli masz działający serwer dokumentów, ustaw cztery wartości opisane
[poniżej](#połączenia-z-onlyoffice). [Ustawienia Django](../backend/ancore/settings.py)
wczytują `.env.office` z katalogu głównego po `.env`. Wartości już obecne
w środowisku mają pierwszeństwo. Zachowaj sekrety poza Git.

Sprawdź, czy serwer dokumentów może dotrzeć do Django, a host użyty
w `ONLYOFFICE_ANCORE_URL` jest dozwolony w `ALLOWED_HOSTS`.
Z perspektywy osobnego kontenera `127.0.0.1` odnosi się do tego kontenera.
Po zmianie konfiguracji uruchom ponownie całe polecenie `runserver`
i otwórz edytor w nowej karcie.

> [!NOTE]
> Starszy [skrypt lokalny](../scripts/office/start.sh), wywoływany też przez
> [scripts/start_office.sh](../scripts/start_office.sh), wymaga własnego
> `deploy/office.compose.yml`. Repozytorium nie zawiera tego pliku. W świeżym
> klonie skrypt zakończy pracę przed utworzeniem konfiguracji i startem Colimy.

Jeśli utrzymujesz starszą konfigurację na macOS, skrypt używa profilu
Colimy `ancore`. [Konfigurator](../scripts/office/configure.py) tworzy
`.env.office` tylko przy braku pliku, z prawami `0600` i losowym sekretem.
Domyślnie edytor nasłuchuje według tej konfiguracji na `127.0.0.1:8088`,
a Django jest osiągalne z maszyny wirtualnej pod
`http://host.lima.internal:8000`. Przy innym porcie Django zmień również
`ONLYOFFICE_ANCORE_URL`. Skrypt wymaga osobnego uruchomienia Django.

## Połączenia z ONLYOFFICE

Poniższa tabela pokazuje wartości z [serwerowego Compose](../deploy/compose.yaml).
Przy lokalnym uruchomieniu dobierz adresy osiągalne z miejsca, z którego
wychodzi dane żądanie.

| Zmienna Django | Domyślnie w Compose | Kierunek i przeznaczenie |
| --- | --- | --- |
| `ONLYOFFICE_URL` | `/onlyoffice` | Przeglądarka → Nginx → ONLYOFFICE. Skrypty i interfejs edytora |
| `ONLYOFFICE_INTERNAL_URL` | `http://onlyoffice` | Django → ONLYOFFICE. Wymuszenie zapisu, konwersja i pobranie wyniku |
| `ONLYOFFICE_ANCORE_URL` | `http://web:8081` | ONLYOFFICE → Nginx → Django. Pobranie źródła i zgłoszenie wyniku |
| `ONLYOFFICE_JWT_SECRET` | Generowany podczas instalacji | Ten sam sekret co `JWT_SECRET` serwera dokumentów, minimum 32 znaki |

Na serwerze otwórz `sh ancore-install.sh control` i wybierz
**Ustawienia → Konfiguracja serwera → Edytuj ONLYOFFICE** w podsumowaniu.
[Ustawienia usług](PRODUCTION.md#ustawienia-usług) pozwalają zmienić
tag obrazu, pamięć współdzieloną i port zwrotny. Klucz JWT zostaje zachowany.
[Nginx](../deploy/web/nginx.conf) udostępnia edytor przez ten sam port HTTP
co Ancore. Port zwrotny pozostaje wewnątrz sieci Docker.

## Zapis i granice dostępu

[Widoki Dysku](../backend/documents/urls.py) i [widoki Dokumentów](../backend/documents/workspace_urls.py)
działają też z prefiksem `/workplaces/<slug>/`. Operacje w przeglądarce
wymagają sesji, odpowiedniego dostępu w aktywnym Workspace i ochrony CSRF
przy zapisie. Właścicielem danych pozostaje właściciel Workspace.
Edytor identyfikuje osobę zalogowaną do Ancore.

### Pliki i limity

- Oba [formularze wysyłania](../backend/documents/forms.py) przyjmują
  maksymalnie **20 plików naraz**. Domyślny limit pojedynczego pliku
  i wyniku zapisu to **10 MiB** (`MAX_ATTACHMENT_SIZE`).
- [Dokumenty](../backend/documents/editor_forms.py) przyjmują PDF, DOC,
  DOCX, RTF, TXT, XLS, XLSX, CSV, PPT i PPTX. Dysk przyjmuje dodatkowo
  wybrane obrazy i archiwa. [Walidator](../backend/core/upload_validation.py)
  sprawdza rozszerzenie i zawartość. Dla TXT i CSV obsługuje UTF-8 oraz
  UTF-16 z BOM, zachowując przesłane bajty.
- Dla DOCX, XLSX i PPTX Ancore sprawdza główną część pakietu,
  `[Content_Types].xml`, brak zaszyfrowanych wpisów oraz limity
  10 000 wpisów i 100 MiB po rozpakowaniu.
- [Scena tablicy](../backend/documents/board.py) ma limit 10 MiB, 10 000
  elementów i 200 obrazów do 5 MiB każdy w ramach limitu sceny. Dane
  tablicy i teksty Ancore trafiają do PostgreSQL. Pliki biurowe pozostają
  w [prywatnym magazynie](PRODUCTION.md#magazyn-plików).

### Jak Ancore potwierdza zapis

1. [Widok edytora](../backend/documents/suite_views.py) dobiera model
   `Document` dla Dysku lub `WorkspaceDocument` dla Dokumentów. Przekazuje
   ONLYOFFICE tryb odczytu albo edycji, klucz sesji i podpisane adresy.
2. Serwer dokumentów pobiera źródło. Przy zapisie użytkownika lub po
   ustaniu zmian edytor może zapisać wynik w trakcie sesji. W aplikacji
   [useOffice](../frontend/app/src/documents/useOffice.ts) wysyła żądanie
   zapisu do `<uuid>/save/` z nagłówkiem `X-Office-Key`. Nowsze zmiany
   oczekują w kolejce podczas trwającego zapisu.
3. ONLYOFFICE zgłasza wynik do Django. Status `6` oznacza zapis podczas
   pracy, a `2` końcowy zapis ze zmianą klucza sesji. Statusy `3` i `7`
   sygnalizują błąd. Django pobiera plik z serwera dokumentów, waliduje
   go i zapisuje w prywatnym magazynie.
4. W jednej transakcji Django aktualizuje rekord pliku i tworzy
   `OfficeSaveReceipt` albo `DriveOfficeSaveReceipt`. Powtórzenie tego samego
   zgłoszenia nie tworzy drugiego zapisu. [Po zatwierdzeniu transakcji](../backend/documents/file_cleanup.py)
   poprzedni plik jest usuwany, chyba że nadal należy do dawnego archiwum.
5. Przeglądarka sprawdza `<uuid>/state/` co 4 sekundy. Wzrost `save_receipt`
   potwierdza zapis treści. Po 30 sekundach bez potwierdzenia oczekującego
   zapisu interfejs proponuje ponowienie.

Zmiana tytułu przez `<uuid>/rename/` aktualizuje `title` i `updated_at`.
Zachowuje oryginalną nazwę pliku, treść, rewizję i klucz sesji.
Przeniesienie pliku lub edycja metadanych może zwiększyć rewizję bez
potwierdzenia zapisu treści. Ancore nie tworzy historii wersji przy zapisie.
Istniejące rekordy `DocumentVersion` zachowują dawne pliki, ale aplikacja
nie udostępnia ekranu przywracania wersji.

Tablica zapisuje scenę osobnym żądaniem POST do `<uuid>/board/save/`.
Django porównuje rewizję przesłaną z przeglądarki z aktualną w bazie.
Przy różnicy zwraca HTTP 409, chroniąc nowszą scenę. W trybie odczytu
tablica zgłasza gotowość do okna nadrzędnego bez zapisu.

### Adresy serwisowe i sesje

[Główny routing](../backend/ancore/urls.py) udostępnia osobne ścieżki
serwera dokumentów, bez prefiksu Workspace. Pod każdym z poniższych adresów
`source/` służy do pobrania pliku przez GET, a `callback/` do zgłoszenia
wyniku przez POST.

- `/office-service/<uuid>/` dla Dokumentów
- `/drive-office-service/<uuid>/` dla Dysku

[Integracja](../backend/documents/office_service.py) sprawdza podpis URL
związany z operacją, modułem, plikiem, właścicielem, Workspace, sesją edytora
i użytkownikiem. Podpis jest ważny do 7 dni. Kontrola uwzględnia aktualny
dostęp i włączone moduły. Callback dodatkowo wymaga serwerowego JWT HS256.
Ancore pobiera status, klucz i adres wyłącznie z podpisanego `payload`.
Tokeny tworzone przez Ancore mają ważność 5 minut.

Pobieranie wyniku używa wyłącznie skonfigurowanego serwera wewnętrznego,
sprawdzonej ścieżki pamięci podręcznej `/cache/files/` oraz limitu czasu
20 sekund, bez podążania za przekierowaniami. Dla publicznego prefiksu
`/onlyoffice` ścieżka wyniku ma postać `/onlyoffice/cache/files/…`.

Podmiana pliku, przeniesienie do kosza i przywrócenie zmieniają klucz sesji.
[Przeniesienie między dyskami](../backend/documents/move_views.py) zmienia
go również wtedy, gdy dotyczy dysku prywatnego lub powiązanego z Przestrzenią.
[Odebranie członkostwa w Workspace](../backend/workplaces/team_views.py)
lub zmiana aktywnego administratora albo członka na gościa unieważnia
sesje obu katalogów w całym Workspace. Współautorzy muszą wtedy ponownie
otworzyć dokumenty. Odebranie prawa zapisu w [udostępnieniach dysku](../backend/documents/sharing.py)
może zakończyć wspólną sesję plików tego dysku.

## Diagnostyka

> [!TIP]
> Przy błędzie zapisu zostaw kartę edytora otwartą. Jeśli sesja ONLYOFFICE
> się zmieniła, spróbuj zachować własne zmiany przez menu **Plik** w edytorze
> przed otwarciem bieżącej wersji. Nie publikuj podpisanych adresów, tokenów
> ani zawartości prywatnych plików w zgłoszeniach błędów.

| Objaw | Co sprawdzić |
| --- | --- |
| „Edytor biurowy jest niedostępny” | Sprawdź adresy i sekret w Django. Utworzony plik można pobrać z katalogu |
| Edytor nie startuje w przeglądarce | Sprawdź, czy przeglądarka może pobrać `web-apps/apps/api/documents/api.js` spod `ONLYOFFICE_URL` |
| ONLYOFFICE działa, ale zgłasza „Pobieranie nieudane” | Z sieci serwera dokumentów sprawdź `/health/ready/` pod `ONLYOFFICE_ANCORE_URL`, port Django lub port zwrotny Nginx i dozwolony host. Samo `/healthcheck` edytora sprawdza tylko ONLYOFFICE |
| Brak potwierdzenia zapisu | Sprawdź łączność w obu kierunkach, limit pliku i logi `backend`, `onlyoffice` oraz `storage`. Po usunięciu przyczyny wybierz **Ponów zapis** |
| HTTP 409 przy zapisie tablicy | Otwórz aktualną scenę w drugiej karcie. Porównaj zmiany i przenieś je do aktualnej sceny przed zamknięciem starszej |
| Nie ładuje się tylko tablica | Sprawdź dostępność `static/vendor/board/`, ponów [budowanie](#zasoby-tablicy) i odśwież zasoby środowiska |

Na serwerze uruchom `sh ancore-install.sh control status`. Aby śledzić
logi jednej usługi, użyj np. `sh ancore-install.sh control logs onlyoffice`.
**Ctrl+C** kończy śledzenie. [Diagnostyka serwera](PRODUCTION.md#diagnostyka).

## Weryfikacja zmian

W [środowisku programistycznym](DEVELOPMENT.md) sprawdź zapis, role,
dostęp do dysków i obsługę błędów.

```sh
.venv/bin/python scripts/run_tests.py documents.test_suite documents.test_drive_office \
  documents.test_drive_visibility documents.test_space_drives documents.test_rename \
  documents.test_office_extras documents.test_text_uploads
pnpm --dir frontend/board test
pnpm --dir frontend/app test
```

Dodatkowo sprawdź zapis na działającym serwerze. Otwórz próbny plik z każdego
katalogu, zmień treść, odczekaj na zapis, otwórz plik ponownie i sprawdź
pobraną kopię. Powtórz odczyt z konta gościa i sprawdź brak możliwości zapisu.
Otwórz tablicę w dwóch kartach, żeby sprawdzić obsługę konfliktu.
