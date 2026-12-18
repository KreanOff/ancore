# Instalacja na serwerze

Ancore działa przez HTTP na jednym serwerze Linux. Interaktywny kreator
**Bubble Tea** zbiera adres IPv4 serwera, port HTTP i dane administratora
Ancore. Pozwala też skonfigurować Django, PostgreSQL i ONLYOFFICE.
Po potwierdzeniu podsumowania instalator zapisuje konfigurację, buduje
aplikację i uruchamia pięć kontenerów.

| Kontener | Rola |
| --- | --- |
| `web` | Nginx: HTTP, zasoby aplikacji i proxy ONLYOFFICE |
| `backend` | Django/Gunicorn: aplikacja, API i kontrolowane pobieranie plików |
| `storage` | Odczyt, zapis i usuwanie plików w trwałych wolumenach |
| `postgres` | PostgreSQL 17: baza danych |
| `onlyoffice` | Edytor dokumentów |

Instalacja nie zawiera backupu, harmonogramu kopii, odtwarzania ani konfiguracji
HTTPS. Baza i pliki pozostają w trwałych wolumenach Docker.

Po migracji `spaces.0014` procesy Gunicorna usługi `backend` uruchamiają
[harmonogram raportów](../backend/spaces/report_scheduler.py) przez
[konfigurację Gunicorna](../deploy/backend/gunicorn.conf.py). Przy starcie
i co minutę sprawdza on, które raporty wymagają odświeżenia. Blokada wiersza
raportu i unikalność pomiaru w danym dniu chronią przed podwójnym zapisem.
Nie potrzeba dodatkowej usługi ani crona. W przypadku przerwy w działaniu
serwera obowiązują zasady [historii raportów](SPACES.md#historia-własnych-raportów).

## Wymagania

- Serwer Linux z lokalnym Docker Engine i Docker Compose obsługującym
  `up --wait --wait-timeout` (polecenie `docker compose` lub `docker-compose`).
- Dostęp użytkownika do Dockera i zapisu w katalogu projektu.
- Źródła projektu na serwerze i internet do pobrania obrazów oraz zależności.
- Do aktualizacji z GitHub: Git na hoście oraz projekt pobrany przez `git clone`.
- Dostęp do wybranego portu HTTP z urządzeń użytkowników.

Python, Node, Nginx i PostgreSQL działają w kontenerach. Nie trzeba instalować
ich osobno na hoście. Instalator nie instaluje Dockera i nie zmienia zapory.
Wersje obrazów i zależności wskazują [Dockerfile](../deploy/Dockerfile),
[Compose](../deploy/compose.yaml) oraz lockfile frontendów.

Go na serwerze Linux jest opcjonalne. Instalator kompiluje kreator przed
pierwszym pytaniem. Używa dostępnego polecenia `go`, a jeśli go brakuje lub
kompilacja się nie powiedzie, korzysta z kontenera `golang:1.26.12-bookworm`.
Pierwsze uruchomienie może wymagać pobrania obrazu Go i zależności wskazanych
w [go.mod](../deploy/cli/tui/go.mod) i [go.sum](../deploy/cli/tui/go.sum).
Kontener kompilatora dostaje tylko źródła kreatora do odczytu i katalog
`.cache/installer/` do zapisu. Program działa w terminalu na hoście.

## Instalacja

Po pobraniu lub skopiowaniu projektu na serwer uruchom kreator instalacji.

```sh
cd ancore
sh ancore-install.sh install
```

Ekran „Przygotowanie kreatora” pojawia się przed sprawdzeniem Dockera.
Pokazuje też pobieranie obrazu Go, jeśli jest potrzebny, kompilację kreatora
i sprawdzanie konta administratora. Pełne segmenty paska oznaczają ukończone
etapy. Ruchomy znacznik wskazuje trwającą pracę, także gdy Docker nie podaje
rozmiaru pobieranych danych. Następnie otwiera się formularz Bubble Tea.

**Aby przyjąć domyślne ustawienia usług, wybierz „Dalej” na każdym z ekranów
Django, PostgreSQL i ONLYOFFICE.** W terminalu z obsługą myszy możesz
klikać pola, przyciski, kroki w nagłówku i działania w podsumowaniu.

| Klawisz | Działanie |
| --- | --- |
| Tab lub ↓, Shift+Tab lub ↑ | Przejdź do następnego lub poprzedniego pola albo przycisku na tej samej stronie. |
| Enter | Zatwierdź pole lub wykonaj wybrane działanie. Na ostatnim polu Enter sprawdza całą stronę. |
| F2 lub Page Down | Sprawdź formularz i przejdź dalej. Podczas edycji z podsumowania zapisz poprawki w kreatorze. |
| Esc lub Page Up | Wróć do poprzedniego kroku bez utraty szkicu. W trybie edycji z podsumowania odrzuć poprawki. Na pierwszej stronie Esc anuluje instalację. |
| ← i → | Przesuń kursor w polu lub wybierz przycisk, gdy fokus jest na dole formularza. |

1. W formularzu „Serwer” zatwierdź wykryty IPv4 klawiszem Enter lub wpisz
   własny adres. W drugim polu wybierz port HTTP (domyślnie `8080`).
2. W formularzu „Administrator” wypełnij na jednym ekranie e-mail do logowania,
   nazwę użytkownika (domyślnie `admin`), imię, nazwisko, hasło i jego potwierdzenie.
3. Na ekranie „Django” ustaw klucz aplikacji, wewnętrzny port oraz liczbę
   procesów i wątków Gunicorna.
4. W formularzu „PostgreSQL” sprawdź nazwę bazy, port i dwa konta bazy
   danych. Aplikacja korzysta z osobnej roli o ograniczonych uprawnieniach.
5. Na ekranie „ONLYOFFICE” ustaw klucz JWT, port zwrotny, pamięć współdzieloną
   i wersję edytora. Puste pola kluczy i haseł usług oznaczają
   [generowanie automatyczne](#klucze-i-hasła).
6. W podsumowaniu sprawdź dane. Strzałkami ↑ i ↓ wybierz działanie i zatwierdź
   je klawiszem Enter. Możesz poprawić adres, dane konta, hasło lub
   [ustawienia każdej usługi](#ustawienia-usług). Esc w trakcie edycji odrzuca poprawki.
7. Kliknij „Rozpocznij instalację” lub zaznacz tę opcję i naciśnij Enter.
   Samo przejście do podsumowania nie uruchamia instalacji. Kiedy usługi
   i konto będą gotowe, zobaczysz adres aplikacji.

Przy ponownej instalacji kreator przechodzi z ekranu serwera do podsumowania,
pytając po drodze o konto, jeśli nie udało się potwierdzić administratora.
Formularze usług można wtedy otworzyć z podsumowania.

Kreator odczytuje IPv4 z aktywnych interfejsów serwera, pomijając pętlę
zwrotną, adresy link-local i typowe interfejsy Dockera. Jeśli sesja SSH
udostępnia adres serwera i ten adres jest lokalny, ma on pierwszeństwo.
Przy kilku adresach kreator sprawdza, który adres źródłowy wybrałby system
do komunikacji poza siecią lokalną. Jeśli nie może ustalić trasy, proponuje
pierwszy dostępny adres. Gdy nie wykryje IPv4, trzeba go wpisać ręcznie.
Przy ponownej instalacji domyślny jest adres zapisany w konfiguracji.
Jeśli różni się od wykrytego, kreator pokazuje aktualny IPv4 w podpowiedzi.

Kliknięcie późniejszego kroku sprawdza kolejno formularze po drodze.
Kreator zatrzymuje się na pierwszym polu wymagającym poprawy.
Z podsumowania możesz wrócić do wcześniejszych kroków przez „Wstecz”.
W podsumowaniu Q anuluje instalację bez zapisu `deploy/.env` i budowania
obrazów aplikacji. Po zatwierdzeniu ekran pokazuje postęp konfiguracji,
budowania obrazów, startu usług i przygotowania administratora. Logi Dockera
pozostają ukryte. Po zakończeniu w terminalu zostaje panel z adresem Ancore
lub nazwą etapu i wskazówką dotyczącą błędu.
Ctrl+C przerywa pracę. Jeśli instalacja już się
rozpoczęła, przerwanie nie cofa wykonanych operacji.

Ekran przygotowania i kreator korzystają z [motywu Marathon V1](UI.md#kreator-w-terminalu).
Minimalny rozmiar okna to 32 × 14 znaków. Od 78 kolumn pojawia się logo
Ancore, a od 106 jego większy wariant, jeśli pozwala na to wysokość okna.
Gdy brakuje miejsca na logo, kreator pokazuje sam tytuł.
`NO_COLOR=1` wyłącza kolory. Znak `›` nadal wskazuje aktywne pole lub
wybraną opcję, a `!` oznacza błąd formularza.

### Ustawienia usług

Jedyny port publikowany na hoście to port HTTP z formularza „Serwer”
(`ANCORE_HTTP_PORT`, domyślnie `8080`). Porty poniżej służą do komunikacji
między kontenerami. Możesz pozostawić te wartości bez zmian, nawet gdy host
używa takich samych numerów portów do innych celów.

| Ekran | Pole w kreatorze | Zmienna w `deploy/.env` | Domyślnie | Dopuszczalna wartość |
| --- | --- | --- | --- | --- |
| Django | SECRET_KEY | `SECRET_KEY` | losowy klucz | 50–256 znaków |
| Django | Port Django | `DJANGO_PORT` | `8000` | 1024–65535 |
| Django | Procesy | `WEB_WORKERS` | `2` | 1–32 |
| Django | Wątki | `WEB_THREADS` | `4` | 1–64 na proces |
| PostgreSQL | Nazwa bazy | `POSTGRES_DB` | `ancore` | 1–63 znaki |
| PostgreSQL | Port PostgreSQL | `POSTGRES_PORT` | `5432` | 1024–65535 |
| PostgreSQL | Użytkownik aplikacji | `POSTGRES_USER` | `ancore` | 1–63 znaki |
| PostgreSQL | Hasło aplikacji | `POSTGRES_PASSWORD` | losowe hasło | 16–256 znaków |
| PostgreSQL | Administrator bazy | `POSTGRES_ADMIN_USER` | `postgres` | 1–63 znaki |
| PostgreSQL | Hasło administratora | `POSTGRES_ADMIN_PASSWORD` | losowe hasło | 16–256 znaków |
| ONLYOFFICE | ONLYOFFICE_JWT_SECRET | `ONLYOFFICE_JWT_SECRET` | losowy klucz | 32–256 znaków |
| ONLYOFFICE | Port zwrotny | `ONLYOFFICE_CALLBACK_PORT` | `8081` | 1024–65535 |
| ONLYOFFICE | Pamięć współdz. (MB) | `ONLYOFFICE_SHM_MB` | `256` | 128–4096 MB |
| ONLYOFFICE | Wersja ONLYOFFICE | `ONLYOFFICE_IMAGE` | tag `10.0` | tag obrazu, do 128 znaków |

Nazwy bazy i ról PostgreSQL mogą zawierać małe litery od `a` do `z`, cyfry
i znak `_`. Pierwszy znak to litera lub `_`. Pomiń prefiks `pg_`. Dla bazy
zastrzeżone są nazwy `postgres`, `template0` i `template1`. Nazwy ról muszą
się różnić. Nie można użyć `public`, `none`, `current_role`, `current_user`
ani `session_user`.

W polu wersji ONLYOFFICE wpisz sam tag, np. `10.0`. Instalator zapisze
`ONLYOFFICE_IMAGE=onlyoffice/documentserver:10.0`. Tag może zawierać litery
angielskiego alfabetu, cyfry, `_`, `.` i `-`. Kropka i łącznik są dozwolone
od drugiego znaku. [Ruch między aplikacją a edytorem](#onlyoffice).

Przy istniejącej konfiguracji w podsumowaniu wybierz „Edytuj Django”,
„Edytuj PostgreSQL” lub „Edytuj ONLYOFFICE”. Zmienisz trzy porty wewnętrzne,
liczbę procesów i wątków, pamięć współdzieloną oraz wersję edytora.
Zapisane klucze i hasła, nazwa bazy i nazwy obu ról są zablokowane.

### Klucze i hasła

Przy pierwszej instalacji na każdym ekranie usługi możesz wpisać własny
klucz lub hasło. Po zatwierdzeniu instalacji konfigurator wygeneruje dla
każdego pustego pola sekretu osobną losową wartość o długości 96 znaków.
Kreator maskuje wpisywane znaki i pomija wartości sekretów w podsumowaniu.

Każda ręcznie podana wartość musi być inna i może mieć do 256 drukowalnych
znaków ASCII. Pomiń spacje, apostrofy i ukośniki odwrotne. Klucz Django
nie może zaczynać się od `django-insecure-`. Hasło do logowania administratora
Ancore ustawiasz osobno na ekranie „Administrator”.

Jeśli istnieje `deploy/.env` lub `deploy/.env.production`, instalator zachowuje
zapisane sekrety. Nazwy i hasła ról PostgreSQL są ustawiane podczas inicjalizacji
nowego wolumenu. Sama edycja pliku nie zmieni kont w działającej bazie.

### Tryb tekstowy

`sh ancore-install.sh install --plain` pomija kompilację, uruchamia pytania w `sh`
i wyświetla komunikaty Dockera podczas instalacji. Przy pierwszej instalacji
w terminalu po pytaniach o administratora zobaczysz „Dostosować ustawienia usług?”.
Naciśnij Enter, aby użyć wartości domyślnych i wygenerować sekrety. Wpisz `t`,
aby przejść po kolei przez pola Django, PostgreSQL i ONLYOFFICE.
Przy ponownej instalacji tryb tekstowy zachowuje ustawienia usług.
Ten sam tryb działa automatycznie przy przekierowanym wejściu lub wyjściu,
braku `TERM` oraz `TERM=dumb`. Przy przekierowaniu instalator zachowuje kolejność
odpowiedzi dla skryptów i pomija pytania o usługi. Przy pierwszej instalacji
używa wtedy wartości domyślnych i generuje sekrety.
Po ostatniej odpowiedzi od razu rozpoczyna instalację bez podsumowania.

### Zapis i uruchomienie

W obu trybach instalator zapisuje `deploy/.env`, buduje obrazy i oba frontendy,
uruchamia usługi i czeka na ich gotowość. Backend startuje po sprawdzeniu
gotowości bazy oraz magazynu plików, wykonuje migracje i `collectstatic`.
Gdy wszystkie usługi są gotowe, instalator tworzy konto z wcześniej podanych
danych, stosując walidację pól i hasła Django. Kreator maskuje hasło i pomija
je w podsumowaniu. Przekazuje dane w pamięci przez standardowe wejście
instalatora, a następnie polecenia `ensure_admin --from-stdin`.
Hasło nie jest zapisywane w `deploy/.env`
ani przekazywane w argumentach polecenia lub zmiennych środowiska.
Dopiero gotowe usługi i konto administratora dają komunikat o zakończeniu
oraz adres, np. `http://192.168.1.20:8080`. Błąd dowolnego etapu kończy
polecenie kodem błędu. Jeśli usługi już działają, a utworzenie konta się nie
powiodło, uruchom `sh ancore-install.sh admin` w terminalu i wybierz
**Administratorzy → Dodaj administratora**. Przerwanie odpowiedzi na początku wymaga ponownego uruchomienia
instalatora.

Nginx publikuje wybrany port na `0.0.0.0`. Na innym komputerze użyj podanego
IP serwera; sieć i zapora muszą dopuszczać połączenia na wybrany port.
Tylko kontener `web` publikuje port aplikacji w sieci.

Ponowne uruchomienie instalatora podpowiada zapisany IPv4 i port. Zachowuje
sekrety, nazwę projektu oraz wolumeny, więc służy także do zmiany adresu
lub portu. Jeśli zapisano konfigurację i backend działa, instalator sprawdza
istnienie aktywnego administratora z hasłem przez `ensure_admin --check-only`.
Po udanym sprawdzeniu pomija pytania o konto. Zatrzymany, niedostępny lub
starszy backend, który nie obsługuje tego sprawdzenia, powoduje zebranie danych
administratora przed instalacją. Po uruchomieniu usług ponownie sprawdzane
jest istnienie administratora: jego konto i hasło zawsze pozostają zachowane,
niezależnie od podanych odpowiedzi.
Nie importuje lokalnej bazy developerskiej ani uploadów z repozytorium.

## Obsługa

| Polecenie | Działanie |
| --- | --- |
| `sh ancore-install.sh install` | [Instalacja Ancore](#instalacja) i utworzenie pierwszego administratora |
| `sh ancore-install.sh admin` | [Panel administracyjny](#panel-administracyjny) z konfiguracją serwera, kontami, usługami i aktualizacjami |

Bez argumentów oraz z opcją `-h` lub `--help` skrypt wyświetla krótką pomoc.
Do obu poleceń możesz dopisać `--plain`, aby pracować bez kompilowania kreatora.

## Panel administracyjny

W katalogu wdrożonej aplikacji na serwerze uruchom `sh ancore-install.sh admin`.
Panel korzysta z uprawnień operatora do lokalnego Dockera i pliku `deploy/.env`.
Nie wymaga sesji w przeglądarce ani logowania do Django. Dostęp do serwera
i Dockera powierz wyłącznie zaufanym administratorom.

Zakładki zmieniasz klawiszem Tab lub strzałkami ← →. Klawisze ↑ ↓ wybierają
pozycję, Enter otwiera działanie, a Esc wraca. Zmiany przełączników, start,
restart, zatrzymanie usług i lokalna przebudowa wymagają wyboru **Potwierdź**.
Domyślnie zaznaczone jest **Anuluj**. F5 odczytuje bieżący stan.
W niskim oknie ukryte wiersze listy możesz odsłonić kółkiem myszy.
Panel potwierdza start lub restart po wykryciu wszystkich pięciu działających
usług, a zatrzymanie po zniknięciu ich z listy uruchomionych usług.
Ctrl+C w trakcie operacji przerywa pracę panelu z kodem 130.
Wykonane zmiany mogą pozostać na serwerze. Otwórz panel ponownie, żeby sprawdzić stan.

| Zakładka | Dostępne działania |
| --- | --- |
| Ustawienia | Przełączaj [rejestrację kont](MODULES.md#1-konta-i-profil--accounts), stronę Django `/admin/` i lokalny DEBUG. Obie strony są domyślnie włączone. Wyłączenie `/admin/` zwraca HTTP 404 także przy logowaniu. Możesz ją przywrócić w terminalu. |
| Ustawienia → Konfiguracja serwera | Otwórz kreator dla zapisanej konfiguracji. Zmień IP i port HTTP, a w podsumowaniu edytuj [ustawienia usług](#ustawienia-usług) Django, PostgreSQL i ONLYOFFICE. Dopiero zatwierdzenie instalacji zapisuje konfigurację i przebudowuje usługi. Istniejące sekrety, nazwa bazy i role PostgreSQL pozostają zablokowane. |
| Administratorzy | Utwórz pełne konto administratora Django albo wybierz istniejące, by zmienić hasło lub przełączyć aktywność. F2 zapisuje formularz. Panel chroni ostatniego aktywnego administratora z hasłem przed wyłączeniem. |
| Usługi | Sprawdź, które usługi działają. Uruchom, zrestartuj lub zatrzymaj cały zestaw. Start wymaga wcześniej zbudowanych obrazów. |
| Usługi → Stan kontenerów | Opuść panel i wyświetl pełny wynik `docker compose ps -a`, również dla zatrzymanych kontenerów. |
| Usługi → Logi usług | Wybierz „Wszystkie usługi” lub jedną usługę. Panel zamknie się, a terminal pokaże ostatnie 100 wierszy logów każdego wybranego kontenera i kolejne wpisy. Ctrl+C kończy śledzenie. |
| Usługi → Przebuduj lokalnie | Przebuduj i uruchom aplikację z plików na serwerze bez pobierania kodu. |
| Usługi → Aktualizacja z GitHub | Wybierz repozytorium i [zaktualizuj aplikację](#aktualizacja-z-github). |

Przy zatrzymanym backendzie dostępne są operacje na usługach. Zarządzanie
kontami i stronami wymaga działającego Django oraz bazy. Przy starszym
backendzie najpierw zaktualizuj aplikację, aby Django zastosowało migrację
`accounts.0006`. Start, restart i aktualizacja nie pytają o konto administratora.

### Menu tekstowe

`sh ancore-install.sh admin --plain` wyświetla ponumerowane menu. Ten sam
tryb działa przy przekierowanym wejściu lub wyjściu, braku `TERM` oraz
`TERM=dumb`. Wybierz numer i naciśnij Enter. Skrypt kończy pracę po jednej
operacji. Sam Enter lub `0` zamyka menu bez zmian.

- **1–2** pokazują stan kontenerów lub logi. Przy wyborze usługi pozostaw
  puste pole, aby śledzić wszystkie logi.
- **3–5** uruchamiają, restartują lub zatrzymują usługi. Potwierdź przez `t`.
- **6** rozpoczyna aktualizację z GitHuba od pytania o repozytorium.
  **7** przebudowuje lokalne źródła po potwierdzeniu przez `t`.
- **8** otwiera [tekstowy instalator](#tryb-tekstowy) z zapisanymi ustawieniami.
  **9** uruchamia `createsuperuser` w terminalu, aby dodać administratora.

Pełna edycja usług, zarządzanie istniejącymi kontami i przełączniki ustawień
są dostępne w panelu interaktywnym.

### Wywołania w skryptach

Aby pominąć menu i jego potwierdzenia, podaj działanie po `admin`.
W dotychczasowych skryptach dodaj `admin` przed `start`, `stop`, `restart`,
`status`, `logs` lub `update`. Instalację uruchamiaj przez `install`.
Przykładowo `sh ancore-install.sh admin logs storage` śledzi logi magazynu
plików. Po `logs` możesz podać nazwę dowolnej usługi z [tabeli kontenerów](#instalacja-na-serwerze)
lub pominąć nazwę, aby śledzić wszystkie usługi. [Opcje aktualizacji](#aktualizacja-z-github)
pozwalają wskazać repozytorium i gałąź albo przebudować lokalne pliki.

Jeżeli starszy skrypt bez terminala pobrał już nowy kod i zatrzymał się
przy przebudowie, wybierz **Usługi → Przebuduj lokalnie**. Aktualizacje
rozpoczęte w kreatorze lub z jawną opcją `--plain` wznawiają się automatycznie.

### Tryb DEBUG

Przełącznik uruchamia osobny kontener Django z `DEBUG=True`, dostępem do
tej samej bazy i magazynu plików. Zmiany danych są rzeczywiste. Publiczny
backend zachowuje `DEBUG=False` zgodnie z [zaleceniami Django](https://docs.djangoproject.com/en/6.0/howto/deployment/checklist/#debug).
Wymagany jest Docker Engine 28 lub nowszy ze względu na
[izolację portów lokalnych](https://docs.docker.com/engine/network/port-publishing/#publishing-ports).

Panel pokazuje port przyznany przez Docker na `127.0.0.1` serwera. Aby połączyć
się z własnego komputera, zastąp `PORT` wyświetloną liczbą, podaj użytkownika
i host SSH, a następnie otwórz `http://127.0.0.1:8800/`.

```sh
ssh -N -L 127.0.0.1:8800:127.0.0.1:PORT użytkownik@serwer
```

Serwer diagnostyczny omija Nginx, więc proxy ONLYOFFICE i publiczne
zdjęcia mogą być niedostępne. Strony błędów mogą ujawnić dane aplikacji.
Do kontenera mogą też dotrzeć inne kontenery w jego sieciach. Po diagnostyce
wyłącz DEBUG w panelu. Samo zamknięcie panelu lub tunelu pozostawia proces
uruchomiony. Instalacja, przebudowa przy aktualizacji, restart i zatrzymanie
usług automatycznie kończą ten proces.

## Aktualizacja z GitHub

W katalogu istniejącej instalacji pobranej przez `git clone` uruchom
`sh ancore-install.sh admin`. Wybierz **Usługi → Aktualizacja z GitHub**.
Po zamknięciu panelu pojawi się [ekran aktualizacji](UI.md#kreator-w-terminalu).
Kompilacja kreatora przebiega jak przy instalacji. Jeśli lokalne Go jest niedostępne
lub kompilacja się nie powiedzie, na Linuksie skrypt może pobrać i uruchomić
kontener Go przed wyświetleniem formularza.

W polu „Repozytorium GitHub” sprawdź adres i w razie potrzeby wpisz własny.
Domyślna propozycja to `https://github.com/KreanOff/ancore.git` niezależnie
od adresu `origin` w lokalnym klonie. Enter w polu,
F2 lub kliknięcie „Aktualizuj” od razu rozpoczyna pracę. Tab i strzałki
przenoszą fokus między polem i przyciskami. Esc anuluje przed pobraniem.
Spacje wokół odpowiedzi są pomijane. Po błędnym adresie możesz poprawić wpis.

Kreator pokazuje sprawdzanie ustawień, pobieranie kodu, weryfikację zmian,
budowanie obrazów i uruchamianie usług. Po zastosowaniu zmian w Git trzeci
etap pokazuje „Weryfikacja ustawień”, gdy nowa wersja instalatora sprawdza
konfigurację przed budowaniem. W nagłówku widać repozytorium,
gałąź oraz skrót zastosowanej rewizji. Po zakończeniu w terminalu zostaje
adres aplikacji lub opis błędu i etap, na którym przerwano pracę.
Ctrl+C przerywa trwającą aktualizację. Otwórz wtedy panel ponownie i sprawdź
zakładkę **Usługi**.

Przy przekierowaniu wejścia lub wyjścia, braku `TERM`, `TERM=dumb` lub opcji
`admin update --plain` skrypt pomija kompilację kreatora i pokazuje komunikaty
Git oraz Dockera. W tym trybie pytanie o adres poprzedza wywołanie Dockera.
Koniec wejścia (EOF) podczas pytania kończy polecenie bez zmiany kodu,
konfiguracji i usług. Tryb tekstowy umożliwia też obsługę pytań Git lub SSH
w terminalu. W kreatorze dostęp do repozytorium powinien już być skonfigurowany.

Skrypt pobiera z wybranego repozytorium gałąź o tej samej nazwie co bieżąca
lokalna gałąź. Aby pominąć pytanie o link, podaj adres jako argument
`admin update`. Po adresie możesz wskazać gałąź.

```sh
sh ancore-install.sh admin update https://github.com/WLASCICIEL/ancore main
```

Link może mieć końcówkę `.git` lub `/`. Obsługiwany jest także adres SSH,
np. `git@github.com:WLASCICIEL/ancore.git`. Podaj adres repozytorium,
bez `/tree/` ani `/blob/`; nazwę gałęzi wpisz jako osobny argument.
Dostęp do prywatnego repozytorium skonfiguruj w Git przez menedżer poświadczeń
lub klucz SSH. Link nie może zawierać tokenu ani hasła.

Aktualizacja wymaga Git na hoście, zapisanej konfiguracji `deploy/.env`
i czystego repozytorium: bez lokalnych zmian oraz nieśledzonych plików,
których nie obejmuje `.gitignore`. Katalog projektu musi być katalogiem
głównym repozytorium z aktywną gałęzią; kopia ZIP i odłączony HEAD nie są
obsługiwane w tym wariancie. Aktualizacja dopuszcza wyłącznie fast-forward:
pobrana rewizja musi być kontynuacją lokalnej historii. Lokalne commity,
których nie ma w pobranej gałęzi, zatrzymują proces. Wybrana zdalna gałąź
aktualizuje obecną lokalną gałąź, zachowując jej nazwę i ustawienie `origin`.

Po pobraniu skrypt sprawdza podstawowe pliki Ancore oraz brak konfiguracji
i danych lokalnych w chronionych ścieżkach pobranej wersji. Zachowuje
`deploy/.env`, mapowanie `deploy/compose.recovery.yaml` i wolumeny danych;
kolizja z lokalnym ignorowanym plikiem również zatrzymuje aktualizację.
Błąd pobrania lub zastosowania zmian nie uruchamia budowania ani zatrzymania
usług. Po aktualizacji kodu skrypt uruchamia nową wersję instalatora
z `admin update --local`, bez ponownego pytania o link, przebudowuje obrazy
i uruchamia usługi ze sprawdzeniem gotowości.

Instalator nie cofa automatycznie pobranego kodu. Aby ponowić budowanie
po błędzie, wybierz **Usługi → Przebuduj lokalnie** i potwierdź.
Kreator pominie pobieranie kodu. Pokaże tylko sprawdzanie ustawień,
budowanie i start. W skryptach użyj `sh ancore-install.sh admin update --local`.
Dla pełnych logów Git i Dockera dodaj `--plain` po `update`, przed `--local`
lub przed adresem repozytorium.

Po aktualizacji instalacji bez osobnego magazynu kontener `storage` przejmuje
zapis w dotychczasowych wolumenach `private` i `media`. Zachowuje ich zawartość
i ścieżki plików zapisane w bazie, także przy użyciu `compose.recovery.yaml`.
Aktualizacja uruchamia usługę automatycznie.

### Uprawnienia źródeł po aktualizacji

Zastosowanie zmian Git używa lokalnie `umask 022`: nowe i zastępowane pliki
źródeł mają uprawnienia `0644`, a katalogi i wykonywalne skrypty `0755`.
Pozostałe kroki instalatora zachowują `umask 077`; konfiguracja i istniejące
prywatne pliki nie zmieniają uprawnień.

Podczas budowania Docker normalizuje prawa odczytu źródeł w obrazie backendu,
także dla checkoutu utworzonego starszym instalatorem. Kod pozostaje własnością
roota, bez prawa zapisu dla UID 10001. Konfiguracja Nginx i skrypt inicjalizacji
PostgreSQL również otrzymują jawne uprawnienia w swoich obrazach.

Jeżeli backend po aktualizacji zgłasza `PermissionError: [Errno 13]` przy
odczycie `/app/backend/ancore/settings.py`, pobierz wersję zawierającą tę
poprawkę przez **Usługi → Aktualizacja z GitHub**. Jeśli poprawiony kod
jest już na serwerze, wystarczy **Usługi → Przebuduj lokalnie**.
Sam restart nie zmienia uprawnień zapisanych w obrazie. Naprawa odbywa się
w nowym obrazie i nie wymaga zmiany praw konfiguracji ani wolumenów danych.

## Konfiguracja i dane

Plik `deploy/.env` ma uprawnienia `0600` i zawiera klucz Django,
osobne hasła ról PostgreSQL oraz sekret JWT ONLYOFFICE. Pola opisuje
[production.env.example](../deploy/production.env.example).
Sekrety, pliki lokalne i dane nie trafiają do Git ani kontekstu budowania.
Starszy plik `deploy/.env.production` jest odczytywany, jeśli nie ma `deploy/.env`.
Instalator zachowuje jego sekrety. Istniejący `deploy/compose.recovery.yaml`
z dawnej odzyskanej instalacji nadal wskazuje jej wolumeny; skrypt zachowuje
to mapowanie. Nie tworzy nowych pakietów odzyskiwania.
Przy uruchomieniu nowego zestawu Compose usuwa stary kontener backupu
tego projektu. Nie usuwa jego archiwów ani wolumenów danych.

Wolumeny przechowują bazę, media, prywatne dokumenty, zasoby statyczne,
pliki tymczasowe oraz dane robocze ONLYOFFICE. Nazwa projektu domyślnie wynosi
`ancore-prod` i pozostaje bez zmian przy istniejącej konfiguracji. Zatrzymanie
usług nie usuwa danych. Nie używaj `docker compose down --volumes`, jeśli mają pozostać.

Backend i magazyn plików działają jako UID/GID 10001. W `deploy/.env`
`POSTGRES_USER` oznacza ograniczoną rolę aplikacji (domyślnie `ancore`).
Compose przekazuje ją do kontenera bazy jako `ANCORE_DB_USER`. W tym kontenerze
`POSTGRES_USER` przyjmuje nazwę administratora z `POSTGRES_ADMIN_USER`.
[Skrypt inicjalizacji](../deploy/postgres/init.sh) odczytuje hasło aplikacji
z `ANCORE_DB_PASSWORD` wewnątrz klienta
[`psql` przez `\getenv`](https://www.postgresql.org/docs/17/app-psql.html).

Publiczne proxy aplikacji pokazuje strony błędów 502, 503 i 504, gdy samo
zwraca któryś z tych kodów. Strony i ich zasoby są częścią obrazu `web`,
dzięki czemu działają także podczas awarii Django. Dla API i żądań z nagłówkiem
`Accept: application/json` proxy zwraca błąd w JSON. Odpowiedzi otrzymane
od Django przechodzą przez proxy bez zastępowania treści.

### Magazyn plików

| Wolumen | Montowanie w `storage` | Zawartość |
| --- | --- | --- |
| `private` | `/data/private` | Załączniki zadań i komentarzy, pliki Dysku i Dokumentów, prywatne obrazy |
| `media` | `/data/media` | Zdjęcia i banery profili oraz zdjęcia Workspace |

Dla domyślnego projektu Docker nazywa te wolumeny `ancore-prod_private`
i `ancore-prod_media`. Django łączy się z `storage:8000` przez sieć Docker
wspólną tylko dla `backend` i `storage`. Sprawdza dostęp i waliduje każdy
upload. Prywatne pliki pobiera się przez dotychczasowe adresy Ancore.
Nginx czyta z wolumenu `media` zamontowanego tylko do odczytu i udostępnia
obrazy przez istniejące dozwolone ścieżki. Publiczny limit żądania wynosi
225 MiB.

Metadane plików, treść dokumentów tekstowych Ancore i tablic pozostają
w PostgreSQL. Backend korzysta z własnego wolumenu `temporary` na pliki
tymczasowe. Dane robocze ONLYOFFICE mają własne wolumeny, a po zapisie
edytowanego pliku Django przekazuje jego zawartość do magazynu.

## ONLYOFFICE

Domyślnie nowa instalacja używa obrazu ONLYOFFICE Docs Community
`onlyoffice/documentserver:10.0`. Tag `10.0` wskazuje serię wydań 10.0.
Na działającym serwerze aktualizacja zachowuje wartość `ONLYOFFICE_IMAGE`
z `deploy/.env`. Aby zmienić wersję, w panelu **admin** wybierz
**Ustawienia → Konfiguracja serwera**. W podsumowaniu wybierz „Edytuj
ONLYOFFICE”, podaj tag i zatwierdź instalację.
Jeśli masz niestandardowy obraz, pozostaw pole wersji bez zmian, aby go zachować.

Przeglądarka używa `/onlyoffice/` pod tym samym adresem HTTP i portem co Ancore.
Django łączy się z `http://onlyoffice` na porcie 80. Podpisane pobrania
i wywołania zwrotne edytora trafiają do Nginx w kontenerze `web`
(domyślnie `http://web:8081`). Port `ONLYOFFICE_CALLBACK_PORT` obsługuje
również kontrolę gotowości. Jest dostępny tylko wewnątrz sieci Docker.
JWT pozostaje włączony. Wyniki callbacków są pobierane ze stałego wewnętrznego
cache po walidacji ścieżki. Szczegóły opisuje [integracja edytora](OFFICE.md).

## Weryfikacja

Testy instalatora, konfiguracji i magazynu plików.

```sh
(cd deploy/cli/tui && go test ./... && go vet ./...)
.venv/bin/python manage.py test core.test_production_installer core.test_admin_debug core.test_installer_secrets core.test_production core.test_project_layout core.test_file_storage
.venv/bin/python scripts/run_tests.py accounts.test_ensure_admin accounts.test_server_admin
.venv/bin/python scripts/update_code_index.py --check
```

Po instalacji wybierz **Usługi → Stan kontenerów** w panelu **admin** i sprawdź
gotowość usług, w tym `storage`. Sprawdź też logowanie, upload, pobranie i zapis
dokumentu w ONLYOFFICE. Przy aktualizacji
sprawdź także pobranie pliku zapisanego przed zmianą. Ponowna instalacja powinna
zachować konto i hasło administratora, a przy działającym backendzie pominąć
pytania o jego dane. Ponowny start powinien zachować dane.
Testy skryptów z zastępczym Docker CLI nie zastępują
uruchomienia pełnego zestawu na docelowym serwerze.
