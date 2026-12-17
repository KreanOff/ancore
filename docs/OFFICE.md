# Pełne edytory Dokumentów

Dokumenty pozostają osobnym modułem obok Dysku. Katalog, formularze, podglądy,
edytor tekstowy Ancore i powłokę pełnych edytorów renderuje React/TypeScript
(`frontend/app/src/documents/`). Django udostępnia JSON, walidację i prywatne
pliki; interfejs zachowuje istniejący CSS. [Kontrakt migracji](FRONTEND.md).
DOCX, XLSX, PPTX i PDF
edytuje lokalny ONLYOFFICE Docs; tablice — lokalnie zbudowany Excalidraw.
To edytory zgodne z formatami Microsoft Office, a nie oryginalne aplikacje
Microsoft 365. Zgodność wszystkich funkcji desktopowego Office nie jest gwarantowana.

Dysk korzysta z tych samych edytorów dla DOCX/XLSX/PPTX/PDF. Lista, kafelki i globalna
wyszukiwarka otwierają osobną kartę; zapis aktualizuje istniejący `Document`
w jego prywatnym storage, z zachowaniem dysku i folderu. Starszy adres
podglądu przekierowuje do edytora. DOC/XLS/PPT/RTF/TXT/CSV można otworzyć jako
kopię OOXML w tym samym dysku i folderze. Nie powstaje rekord w katalogu Dokumentów.
Powłoka i JavaScript są wspólne, a przycisk powrotu prowadzi do folderu Dysku.

Katalogi Dysków i Dokumentów wczytują pierwsze 20 pozycji. Wspólny przycisk
„Pokaż więcej” pod listą lub kafelkami rozszerza widoczny zakres o kolejne 20,
zachowując zaznaczenie. Zmiana filtrów albo sortowania zaczyna listę od początku.
Limit jest zapisany w URL; błąd odczytu zachowuje wyniki i pozwala ponowić próbę.
Ta kontrolka dotyczy katalogów aplikacji, nie nawigacji stron dokumentu
wewnątrz ONLYOFFICE, PDF ani sceny tablicy.

Katalog Dokumentów bez wyników pokazuje ilustrację teczki, wspólną
z pustą listą plików Dysku. Pusta lista samych Dysków ma osobną ilustrację
nośników. Zobacz [wzorzec pustej strony](UI.md#wspólny-wzorzec-pustej-strony).

Podgląd pliku używa ciemnej powłoki okien Marathon V1. Obraz, tekst i tabele
przewijają się między nagłówkiem a stopką, a czytnik PDF wypełnia obszar treści.

## Funkcje

Kafelek tworzenia w katalogu wybiera format pliku. Skróty „Tworzenie
dokumentów”, katalog i panel ostatnich plików korzystają z lokalnych
ilustracji formatów inspirowanych Eksploratorem Windows.
W kompaktowym oknie
„Nowy dokument” o szerokości do 560 px wymagane jest tylko pole „Nazwa pliku”.
Adres formularza zachowuje wybrany format również po błędzie walidacji nazwy.

- **Dokument:** plik DOCX, formatowanie, tabele, obrazy, układ stron, komentarze
  i pozostałe narzędzia dostępne w ONLYOFFICE Document Editor.
- **Arkusz:** XLSX, komórki, formuły, arkusze, formatowanie i wykresy.
- **Prezentacja:** PPTX, slajdy, tekst, kształty, obrazy i pokaz slajdów.
- **PDF:** tworzenie pustego pliku i edycja przesłanych PDF w ONLYOFFICE.
- **Formularz PDF:** tworzenie na bazie pustego wzorca ONLYOFFICE; `isForm`
  otwiera projektowanie pól. Zapis zachowuje PDF i dane formularza.
- **Tablica:** tekst, kształty, strzałki, rysowanie, obrazy PNG/JPG/WebP,
  cofanie, powiększenie oraz zapis automatyczny i Ctrl/⌘+S. Przycisk hamburgera
  Excalidraw i całe jego menu są usunięte, wraz z wejściami do importu/eksportu,
  pobrania kopii i „Zapisz w Ancore”. Nie dodano zastępczych przycisków.
- Wysłane DOCX/XLSX/PPTX/PDF otwierają się bezpośrednio w odpowiednim edytorze.
  Upload TXT i CSV w Dysku oraz Dokumentach przyjmuje UTF-8 i UTF-16 z BOM
  (little-endian lub big-endian); zapisuje oryginalne bajty pliku.
  ONLYOFFICE i tablica BOARD otwierają się w osobnej karcie przeglądarki,
  na pełną szerokość bez nawigacji bocznej. Dotyczy to listy, kafelków,
  wyszukiwarki, tworzenia pliku, odnośnika w metadanych oraz konwersji.
  Pierwotna karta zachowuje katalog; nowa ma jednowierszowy pasek zawierający
  wyłącznie strzałkę powrotu, ikonę oraz nazwę pliku, również na telefonie.
  Kliknięcie nazwy pozwala ją zmienić bez przeładowania edytora. Enter lub
  opuszczenie pola zapisuje nazwę; Escape anuluje edycję i przywraca fokus.
  Nie ma osobnego ołówka ani potwierdzenia. Aktywne pole ma cienkie podkreślenie.
  Statusy pozostają dostępne dla czytników ekranu, a błędy pojawiają się pod
  paskiem. Zapis automatyczny jest niezależny od powłoki. ONLYOFFICE zachowuje
  własne funkcje pobierania i ręcznego zapisu; tablica zachowuje Ctrl/⌘+S.
  Dane dokumentu są dostępne w katalogu.
  Osobny POST `/<uuid>/rename/` w Dokumentach i Dysku, także pod adresem
  Workspace, wymaga właściciela, aktywnego Workspace, pliku poza koszem
  i CSRF. Zmienia tylko `title` oraz `updated_at`; zachowuje oryginalne
  `filename`, treść, rewizję i klucz sesji. Nie tworzy wersji pliku.
  Jeżeli przeglądarka blokuje nową kartę podczas tworzenia, modal pokazuje
  odnośnik do już zapisanego dokumentu, bez ponownego tworzenia pliku.
  DOC/XLS/PPT/RTF/TXT/CSV można przekonwertować do osobnej kopii OOXML;
  oryginał pozostaje w katalogu. PDF otwiera pełny edytor, zachowując kontrolowane pobieranie.
- Starsze dokumenty Ancore nadal używają prostego edytora. Przycisk nad treścią
  tworzy kopię DOCX z obsługiwanym formatowaniem i otwiera pełny edytor.
- Pliki są ograniczone do właściciela danych wyznaczonego przez
  `workspace_owner(request)` i aktywnego Workspace. Aktywni członkowie Workspace
  mają dostęp do wspólnych danych według [TEAMWORK.md](TEAMWORK.md). Integracja
  nie dodaje publicznych linków ani osobnych zaproszeń do plików.

## Szablony i wycofana historia wersji

Widok „Szablony” zachowuje zapisane oznaczenia aktywnych plików właściciela
w bieżącym Workspace. Menu oznaczania dokumentu jako szablonu i tworzenia
jego kopii zostało usunięte bez zastępczych wejść; nie ma też kafelka
„Z szablonu”. Endpointy `/<uuid>/template/` i `templates/create/` nadal
działają z dotychczasową kontrolą dostępu. Kopia utworzona przez istniejący
formularz ma ostatnio zapisaną treść, nowy UUID i klucz edytora; niezapisane
zmiany nie trafiają do kopii. Odznaczenie szablonu zachowuje dokument.
Szablony dotyczą katalogu Dokumentów.

Historia wersji została wycofana z Dysku i Dokumentów. Zwykłe i scoped
adresy `history/` oraz `versions/.../download/`
i `versions/.../restore/` nie mają aktywnego routingu (404, po ewentualnym
przekierowaniu do Workspace). Zapis ONLYOFFICE i podmiana pliku nie tworzą
nowych rekordów `DocumentVersion`.

Dotychczasowe rekordy historii i ich prywatne pliki pozostają w bazie/storage,
bez migracji ani masowego usuwania danych. Po poprawnym zapisie nowego pliku
`file_cleanup.delete_replaced_file` usuwa poprzedni plik dopiero po commit,
o ile nie jest nadal przypisany do historycznej wersji. Rollback pozostawia
bieżący plik bez zmian. Rewizje, wykrywanie konfliktów, deduplikacja callbacków
i unieważnianie sesji edytora działają nadal. Trwałe usunięcie dokumentu
zachowuje istniejący cleanup bieżącego pliku i dawnych archiwów po commit.

## Starszy wariant developerski na Macu

Kod lokalnych narzędzi znajduje się w `scripts/office/`: `start.sh` uruchamia
usługę, a `configure.py` tworzy `.env.office`. `scripts/start_office.sh`
pozostaje skrótem zgodności do `scripts/office/start.sh`.

Kompletną wersjonowaną instalację z ONLYOFFICE uruchamia `sh ancore-install.sh install`,
według [instrukcji produkcji](PRODUCTION.md). Poniższy starszy wariant wymaga
własnego `deploy/office.compose.yml`, którego nie ma w bieżącym repozytorium.
Przy jego braku skrypt kończy pracę przed tworzeniem konfiguracji i startem Colimy.

Zależności starszego wariantu: Homebrew, Colima, Docker CLI i Compose, Python z `requirements.txt`.
Serwer dokumentów używa osobnej maszyny `ancore` (2 CPU, 4 GiB RAM, dysk 40 GiB).
Start/stop nie zmienia domyślnego kontekstu Docker użytkownika. Przy pierwszym
uruchomieniu potrzebne jest połączenie z Internetem do pobrania obrazu.

```sh
brew install colima docker docker-compose
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python manage.py migrate
./scripts/start_office.sh
```

Skrypt tworzy `.env.office` z losowym kluczem i prawami 0600 tylko, jeśli pliku
jeszcze nie ma. Nie zmienia głównego `.env` ani istniejących sekretów.
`settings.py` ładuje dodatkowy plik bez nadpisywania istniejących zmiennych.
Ten starszy skrypt oczekuje lokalnego `deploy/office.compose.yml`, którego
nie ma w bieżącym drzewie repozytorium. Poniższe polecenia wymagają tego
pliku. Kompletny wersjonowany zestaw z ONLYOFFICE znajduje się w
[produkcyjnym Compose](../deploy/compose.yaml); jego uruchomienie opisuje
[instrukcja instalacji](PRODUCTION.md).

Ancore musi być dostępne z VM pod `host.lima.internal:8000`, np. przez
`manage.py runserver 0.0.0.0:8000`. Host `host.lima.internal` musi być dozwolony
w `ALLOWED_HOSTS`. Lokalny proces uruchomiony tylko na 127.0.0.1 może wymagać
zmiany bindowania. Serwer Ancore uruchamia się niezależnie od serwera dokumentów.
Po utworzeniu konfiguracji zrestartuj proces Django, jeśli nie używa autoreload.

Port w `ONLYOFFICE_ANCORE_URL` musi odpowiadać portowi uruchomionego Django.
Przy `manage.py runserver 0.0.0.0:9000` ustaw w lokalnym `.env.office`
`ONLYOFFICE_ANCORE_URL=http://host.lima.internal:9000`. Pozostawienie portu 8000
powoduje „Pobieranie nieudane” oraz błąd zapisu, mimo zdrowego kontenera
ONLYOFFICE. W logu `documentserver/docservice/out.log` pojawia się wtedy
`ECONNREFUSED` przy pobieraniu `source/` i wysyłaniu `callback/`.
Z kontenera sprawdź `/health/ready/` Ancore pod skonfigurowanym adresem;
sam `/healthcheck` ONLYOFFICE nie sprawdza tego połączenia.
Po zmianie `.env.office` zatrzymaj i uruchom ponownie całe polecenie
`runserver`, ponieważ autoreloader może dziedziczyć stare zmienne środowiska.
Następnie otwórz ponownie edytor, aby otrzymał aktualne adresy źródła i zapisu.

```sh
curl -fsS http://127.0.0.1:8088/healthcheck
DOCKER_CONTEXT=colima-ancore docker-compose --env-file .env.office -f deploy/office.compose.yml ps
colima stop --profile ancore
```

Aby wznowić po restarcie Maca, uruchom `./scripts/start_office.sh`.
Nie skonfigurowano autostartu przy logowaniu. Wolumeny `docs-data`, `docs-lib`
i `docs-logs` zachowują dane serwera przy restarcie. Dokumenty Ancore znajdują
się nadal w `private_documents/`, tablice w bazie PostgreSQL.

## Zasoby tablicy

Node i pnpm są potrzebne wyłącznie przy budowaniu lokalnych zasobów. React
tego pakietu działa w odizolowanym iframe edytora. Frontend aplikacji
buduje się niezależnie w `frontend/app` według [FRONTEND.md](FRONTEND.md).
Źródła i lockfile znajdują się w [frontend/board](../frontend/board/package.json).

```sh
pnpm --dir frontend/board install --frozen-lockfile
pnpm --dir frontend/board build
```

Wynik `static/vendor/board/` jest ignorowany w Git. Zbuduj go przed `collectstatic`
i przy wdrożeniu na nowym środowisku. Pakiety są przypięte: Excalidraw 0.18.1,
React 18.3.1 i esbuild 0.25.12. Fonty są kopiowane lokalnie. Kontrolowana poprawka w `build.mjs` zastępuje
zapasowy adres fontów CDN adresem lokalnym (sprawdza oczekiwany fragment
przypiętej wersji); aktualizacja Excalidraw wymaga ponownej weryfikacji tej poprawki. Licencje zależności
są dołączane do wygenerowanego `THIRD_PARTY_LICENSES.txt`. Wtyczki zewnętrzne,
zewnętrzne osadzane strony i zewnętrzne fonty nie są wymagane do edycji tablicy.
Prywatna scena nie jest wysyłana do excalidraw.com i nie jest utrwalana w
localStorage przeglądarki. Biblioteka kształtów w panelu Excalidraw nie jest
osobnym trwałym katalogiem Ancore — elementy dodane do sceny są zapisywane.

`board.jsx` przekazuje pusty `MainMenu`, a lokalny `board.css` ukrywa
`.main-menu-trigger` wyłącznie wewnątrz `#board-root .excalidraw`.
Przypięta wersja Excalidraw renderuje przycisk także dla pustego menu;
przy aktualizacji zależności sprawdź ten adapter. Zmiana nie modyfikuje
kodu vendora ani mechanizmu zapisu sceny.

## Konfiguracja na innym serwerze

Gotowy wariant produkcyjny z osobnym kontenerem ONLYOFFICE, proxy pod
`/onlyoffice/`, prywatnymi callbackami i trwałymi wolumenami opisuje
[Produkcja Docker Compose](PRODUCTION.md). Poniższe uwagi o pojedynczym Macu
dotyczą starszego skryptu `scripts/start_office.sh`.

| Zmienna | Znaczenie |
| --- | --- |
| `ONLYOFFICE_URL` | Adres ONLYOFFICE dostępny w przeglądarce; produkcyjny Compose używa względnego `/onlyoffice` |
| `ONLYOFFICE_INTERNAL_URL` | Adres tego samego ONLYOFFICE osiągalny z Django; domyślnie powyższy |
| `ONLYOFFICE_ANCORE_URL` | Bazowy adres Ancore osiągalny z serwera dokumentów |
| `ONLYOFFICE_JWT_SECRET` | Wspólny sekret, minimum 32 znaki, taki sam jak `JWT_SECRET` serwera |

Produkcyjny instalator `sh ancore-install.sh install` pokazuje osobny
[formularz ONLYOFFICE](PRODUCTION.md#ustawienia-usług) po ustawieniach
Django i PostgreSQL. Przy pierwszej instalacji wpisz klucz JWT lub pozostaw
pole puste, aby go wygenerować. Domyślne ustawienia to port zwrotny `8081`,
256 MB pamięci współdzielonej i tag `10.0` obrazu `onlyoffice/documentserver`.
F2 zatwierdza cały formularz. Aby zmienić port, pamięć lub wersję, uruchom
`sh ancore-install.sh admin` i wybierz **Ustawienia → Konfiguracja serwera**.
W podsumowaniu wybierz „Edytuj ONLYOFFICE”. Klucz JWT pozostaje zachowany.

Publiczny prefiks `/onlyoffice` działa pod tym samym adresem HTTP i portem
co Ancore. Django używa `ONLYOFFICE_INTERNAL_URL=http://onlyoffice` na porcie 80.
Na podstawie `ONLYOFFICE_CALLBACK_PORT` Compose ustawia wewnętrzny port
Nginx i `ONLYOFFICE_ANCORE_URL` (domyślnie `http://web:8081`). Ten port
pozostaje dostępny tylko w sieci Docker. Django obsługuje podpisane pobrania
i wywołania zwrotne edytora oraz przekazuje dane plików do kontenera `storage`.
Nie używaj `127.0.0.1` jako adresu edytora dla klientów na innych komputerach.
Nie publikuj prywatnego storage przez serwer WWW. Nie włączaj publicznego
serwera demonstracyjnego ONLYOFFICE ani wyłączania JWT.

Integracja korzysta z ONLYOFFICE Community; przed publiczną dystrybucją lub
wdrożeniem komercyjnym sprawdź warunki licencji wybranej edycji i jej limity
połączeń/urządzeń. Mobilny interfejs desktopowy może wymagać większego ekranu;
nie wdrażano płatnych funkcji mobilnych ani integracji Microsoft 365.

## Zapis i granice dostępu

- Ekrany użytkownika i zapis tablicy wymagają sesji, właściciela oraz aktywnego
  Workspace; operacje POST wymagają CSRF. Przechowywanie plików używa istniejącego
  prywatnego storage, wspólnej walidacji sygnatur i limitu 10 MiB.
- Pliki OOXML są dodatkowo sprawdzane pod kątem głównej części pakietu,
  liczby wpisów i łącznego rozmiaru po rozpakowaniu; archiwa nie są wypakowywane
  na dysk. Domyślne puste pliki w `backend/documents/blank/` powstały lokalnie i nie
  zawierają danych użytkowników ani makr.
- Dwa serwisowe endpointy `/office-service/<uuid>/source/` i `callback/` nie
  używają sesji ani aktywnego Workspace z ciasteczka. Wymagają podpisanej
  zdolności dostępu do konkretnego pliku/właściciela/Workspace/sesji edytora
  (ważność 7 dni). Po tym czasie należy ponownie otworzyć edytor.
  Dysk używa analogicznych `/drive-office-service/<uuid>/source/` i `callback/`.
  Podpisy i klucze edytora rozróżniają oba modele, także przy identycznym UUID.
  `DriveOfficeSaveReceipt` deduplikuje zapis plików Dysku, a `OfficeSaveReceipt`
  dokumentów. Rewizja, błędy zapisu oraz unieważnianie sesji po koszu/przywróceniu
  działają w obu modułach. Zapis metadanych Dysku nie nadpisuje treści z edytora.
- Callback dodatkowo wymaga poprawnego HS256 JWT z serwera; podpisane dane
  `payload` są jedynym źródłem statusu, klucza i URL wyniku. Token konfiguracji
  przeglądarki nie uprawnia do zapisu. Własne tokeny JWT wygasają po 5 minutach.
- Wynik jest pobierany wyłącznie z `/cache/files/` skonfigurowanego ONLYOFFICE,
  bez przekierowań, z limitem rozmiaru i czasem oczekiwania. Dla względnego
  publicznego prefiksu `/onlyoffice` dopuszczony wynik musi zawierać ścieżkę
  `/onlyoffice/cache/files/`; host wyniku nie jest używany do połączenia.
  Pobranie zawsze trafia do skonfigurowanego wewnętrznego ONLYOFFICE.
  Niedozwolone ścieżki, schematy i traversal są odrzucane. Błąd nie podmienia
  oryginału. Nowy plik trafia do storage, rekord jest aktualizowany transakcyjnie,
  a poprzedni plik usuwany po commit, chyba że należy do istniejącego archiwum.
- Status 6 zapisuje plik podczas pracy; status 2 kończy sesję i zmienia jej
  klucz. Ponowione callbacki są rozpoznawane przez `OfficeSaveReceipt`.
  Podmiana pliku oraz przeniesienie do/z kosza unieważniają stare sesje.
  Klucz zawiera pośrednio UUID dokumentu i sekret instalacji, więc nie zależy
  wyłącznie od numeru rewizji. Nie zmieniaj pliku w katalogu storage poza Ancore.
- Zapis w edytorze oraz zapis po ustaniu zmian wyzwalają force save.
  Usunięcie przycisku z paska Ancore nie zmienia tego mechanizmu.
  Status dla czytników ekranu potwierdza zapis po nowym potwierdzeniu callbacku
  (`save_receipt` z `OfficeSaveReceipt` albo `DriveOfficeSaveReceipt`), zapisanym
  w tej samej transakcji co plik. Bootstrap i `/state/` udostępniają ostatni
  identyfikator oraz czas tego zapisu. Rewizja metadanych pozostaje osobna:
  przeniesienie pliku/folderu lub edycja metadanych nie potwierdza zapisu treści
  ani nie wyłącza limitu oczekiwania i przycisku ponowienia;
  sam komunikat edytora o synchronizacji nie potwierdza zapisu w prywatnym
  storage. Widoczne błędy pod paskiem udostępniają „Ponów zapis”. Zamknięcie edytora może zapisać wynik po kilku
  sekundach, zgodnie z protokołem ONLYOFFICE.
  Zmiany powstałe podczas oczekiwania na poprzedni force save pozostają
  w kolejce. Nowe potwierdzenie wcześniejszego zapisu uruchamia ich zapis;
  odpowiedź o braku zmian także zwalnia kolejkę. Jednocześnie działa najwyżej
  jedno żądanie zapisu. Błąd zapisu lub unieważnienie sesji zatrzymuje automatyczne
  ponowienia, a odmontowanie usuwa timery. Reguła obejmuje React i adapter
  `office-suite.js`.
- Tablica zapisuje scenę po krótkiej przerwie w edycji oraz na żądanie,
  także skrótem Ctrl+S / ⌘S.
  Rewizja zapobiega nadpisaniu przez starsze okno (409). Przy błędzie scena
  pozostaje w przeglądarce. Akcje menu „Pobierz kopię tablicy” i „Zapisz w Ancore”
  nie są dostępne; istniejący adapter komunikatów rodzica zachowuje obsługę
  `save` i `download`, a endpoint zapisu i jego walidacja pozostają bez zmian.
  Ochrona przed wyjściem działa, gdy istnieją niezapisane zmiany.
  Podgląd gościa także potwierdza załadowanie tablicy komunikatem
  „Tablica otwarta”, bez oznaczania sceny jako zmienionej ani wywoływania
  zapisu. Dzięki temu powłoka nie zgłasza błędu po upływie limitu ładowania.
- Scena tablicy ma limit 10 MiB i 10 000 elementów. Obrazy są walidowanymi
  danymi PNG/JPEG/WebP (do 200 obrazów, po 5 MiB każdy, w ramach limitu sceny).
  Aktywne osadzenia i niebezpieczne schematy odnośników są odrzucane. Iframe ma
  CSP ograniczające połączenia, skrypty i fonty do lokalnej aplikacji.

`DocumentVersion` zachowuje wyłącznie archiwa sprzed wycofania historii; potwierdzenia callbacków
i `revision` nadal nie zawierają treści. ONLYOFFICE współdzieli sesję dokumentu
między uprawnionymi użytkownikami Workspace. Odebranie członkostwa albo zmiana
aktywnego administratora/członka na gościa unieważnia sesje obu katalogów,
także callbacki współautorów. Pozostałe zmiany ról zachowują sesję.
Tablica nie ma współedycji na żywo; nie ma OCR ani VBA.
Kopia przekonwertowana ze starego formatu może różnić się wizualnie; oryginał
pozostaje dostępny. Utworzenie pliku nie wymaga działającego serwera, ale jego
pełna edycja wymaga uruchomionego ONLYOFFICE. Tablica działa niezależnie.

## Źródła integracji

- [ONLYOFFICE — konfiguracja i architektura](https://api.onlyoffice.com/docs/docs-api/get-started/basic-concepts/)
- [ONLYOFFICE — podpisy żądań](https://api.onlyoffice.com/docs/docs-api/additional-api/signature/request/token-in-header/)
- [ONLYOFFICE — callback zapisu](https://api.onlyoffice.com/docs/docs-api/usage-api/callback-handler/)
- [Excalidraw — instalacja i lokalne fonty](https://docs.excalidraw.com/docs/@excalidraw/excalidraw/installation)

## Dostęp zespołu

Członkowie Workspace korzystają z tych samych prywatnych katalogów co właściciel.
Zapisy zachowują właściciela Workspace; tożsamość w edytorze odpowiada zalogowanej
osobie. Podpisy źródła i callbacku ponownie sprawdzają jej członkostwo.
Odebranie dostępu unieważnia klucze otwartych sesji Office w całym Workspace,
więc pozostali członkowie ponownie otwierają pliki. Szczegóły: [TEAMWORK.md](TEAMWORK.md).
