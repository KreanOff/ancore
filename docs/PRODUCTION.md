# Instalacja na serwerze

[Dokumentacja](README.md) · [Praca lokalna](DEVELOPMENT.md) · [Dysk i Dokumenty](OFFICE.md)

Ten przewodnik zakłada jeden serwer z Linuksem. [Instalator](../ancore-install.sh)
buduje aplikację na serwerze, uruchamia pięć usług Docker Compose i tworzy
pierwsze konto administratora Ancore. Do późniejszej obsługi wystarczy ten sam
katalog z kodem oraz dostęp do Dockera i zapisanej konfiguracji.

[Instalacja](#instalacja) · [Polecenia](#obsługa) · [Aktualizacja](#aktualizacja-z-github) ·
[Konfiguracja](#ustawienia-usług) · [Dane](#konfiguracja-i-dane) · [Diagnostyka](#diagnostyka)

> [!IMPORTANT]
> Instalator publikuje **HTTP na wszystkich interfejsach IPv4**. Adres wpisany
> w kreatorze służy do otwierania aplikacji. Nie ogranicza nasłuchu do tego IP.
> Przed udostępnieniem aplikacji przygotuj reguły zapory i ochronę ruchu.
> Instalator nie konfiguruje HTTPS, automatycznych kopii ani odtwarzania danych.

## Instalacja

### Wymagania

- Przygotuj Git, lokalny Docker Engine obsługujący kontenery Linux przez
  gniazdo `unix://` oraz Docker Compose z opcjami `up --wait --wait-timeout`.
  [Skrypt](../deploy/cli/runtime.sh) rozpoznaje `docker compose` i `docker-compose`.
- Użyj konta z dostępem do Dockera i prawem zapisu w katalogu projektu.
  Serwer musi mieć połączenie z internetem do pobrania obrazów i zależności.
- Wybierz dostępny z sieci zespołu adres IPv4 serwera i wolny port TCP.
  Domyślny port to `8080`. Instalator nie zmienia zapory.

Python, Node.js, PostgreSQL i Nginx działają w kontenerach. Na Linuksie
[skrypt startowy](../deploy/cli/bootstrap.sh) kompiluje kreator lokalnym Go,
a w razie potrzeby używa obrazu `golang:1.26.12-bookworm`. Pierwszy start
może potrwać dłużej. [Tryb tekstowy](#tryb-tekstowy) pomija kompilację kreatora.

### Pierwszy start

Na serwerze wykonaj poniższe polecenia. Jeśli masz już klon repozytorium,
uruchom tylko ostatnie polecenie z jego katalogu głównego.

```sh
git clone https://github.com/the-krian/ancore.git
cd ancore
sh ancore-install.sh install
```

1. **Serwer** — sprawdź proponowany adres. Wpisz sam IPv4, np. `192.168.1.20`,
   a port HTTP podaj osobno. Przy połączeniu przez SSH upewnij się, że
   [wykryty adres](../deploy/cli/tui/network.go) jest osiągalny także dla zespołu.
2. **Administrator** — podaj e-mail do logowania, nazwę użytkownika, imię,
   nazwisko i dwukrotnie hasło. Użyj co najmniej ośmiu znaków. Django
   sprawdza też m.in. popularność hasła i podobieństwo do danych konta.
3. **Django → PostgreSQL → ONLYOFFICE** — wybierz **Dalej** na każdym
   ekranie, jeśli odpowiadają Ci [domyślne wartości](#ustawienia-usług).
   Pozostaw puste pola sekretów usług, aby wygenerować je automatycznie.
4. **Podsumowanie** — sprawdź adres, konto i parametry. Dopiero wybór
   **Rozpocznij instalację** zapisuje konfigurację i rozpoczyna budowanie.
5. Otwórz adres wyświetlony po zakończeniu, np. `http://192.168.1.20:8080`.
   Zaloguj się e-mailem i hasłem. Utwórz pierwszy [Workspace](TEAMWORK.md)
   lub dołącz do istniejącego.

W kreatorze **Tab** i **Shift+Tab** zmieniają pole, **Enter** zatwierdza
wybór, **F2** lub **Page Down** przechodzi dalej, a **Esc** wraca.
Na pierwszym ekranie **Esc** anuluje instalację. W podsumowaniu możesz
poprawić dane lub wyjść klawiszem **Q**. Przerwanie przez **Ctrl+C** po
rozpoczęciu instalacji pozostawia wykonane operacje w mocy.

### Tryb tekstowy

```sh
sh ancore-install.sh install --plain
```

Wpisz IPv4, port i dane konta. Przy pierwszej instalacji w terminalu
naciśnij **Enter** przy pytaniu o dostosowanie usług, aby zachować ustawienia
domyślne, lub wpisz `t`, aby je zmienić. **Po ostatniej odpowiedzi instalacja
rusza od razu**, bez ekranu podsumowania. Terminal pokazuje logi Dockera.

Przy przekierowanym wejściu lub wyjściu, pustym `TERM` albo `TERM=dumb`
skrypt sam wybiera tryb tekstowy. Przy przekierowaniu pomija pytania
o parametry usług i używa domyślnych wartości nowej instalacji.
Przy ponownej instalacji tekstowej zachowuje ustawienia usług.

### Jak sprawdzić wynik

```sh
sh ancore-install.sh control status
```

Sprawdź, czy wszystkie usługi mają stan `healthy`. Instalator czeka na gotowość
zestawu do 600 sekund po uruchomieniu przez Compose.

| Usługa | Co robi | Co sprawdza kontrola gotowości |
| --- | --- | --- |
| `postgres` | PostgreSQL 17 przechowuje dane aplikacji | Czy serwer przyjmuje połączenia |
| `storage` | Zapisuje i odczytuje pliki | Dostępność magazynu pod `/health/ready/` |
| `backend` | Django i Gunicorn obsługują aplikację i API | Czy Django wykonuje zapytanie do bazy |
| `onlyoffice` | Otwiera i zapisuje dokumenty biurowe | Czy `/healthcheck` zwraca `true` |
| `web` | Nginx udostępnia aplikację, statyczne zasoby i edytor | Czy wewnętrzny port Nginx przekazuje `/health/ready/` do Django |

Dla przykładowego adresu z kreatora poniższe żądanie powinno zwrócić HTTP 200
i `{"status": "ok"}`. Podstaw własny adres i port.

```sh
curl -fsS http://192.168.1.20:8080/health/ready/
```

[Kontrola Django](../backend/core/health.py) wykonuje `SELECT 1`.
Sprawdź też pełną drogę zapisu. Prześlij próbny plik na Dysk, pobierz go,
zmień treść dokumentu w ONLYOFFICE i otwórz go ponownie z katalogu.
Po aktualizacji sprawdź dodatkowo plik zapisany przed zmianą.

## Obsługa

Uruchamiaj polecenia z katalogu projektu. Pomoc wyświetlisz przez
`sh ancore-install.sh --help`. Polecenie `install` służy do instalacji
i ponownej konfiguracji. Polecenie `control` otwiera panel lub wykonuje
wskazaną operację. W starszych skryptach zastąp nazwę polecenia panelu przez
`control`, zachowując działanie i argumenty.

### Panel administracyjny

```sh
sh ancore-install.sh control
```

Panel działa w terminalu serwera. Korzysta z uprawnień użytkownika systemowego
do Dockera i `deploy/.env`. Nie wymaga otwartej sesji Django.
**Tab** lub **← →** zmienia zakładkę, **↑ ↓** wybiera pozycję,
**Enter** otwiera działanie, **Esc** wraca, **F5** odświeża stan.
W oknie potwierdzenia domyślna opcja to **Anuluj**.

| Chcę… | Gdzie to zrobić |
| --- | --- |
| Zmienić IP, port lub parametry usług | **Ustawienia → Konfiguracja serwera**. W podsumowaniu wybierz usługę i zatwierdź ponowną instalację |
| Dodać lub usunąć domenę, także dla ngrok | **Ustawienia → [Domeny serwera](#domeny-serwera)**. Zapis dotyczy tylko backendu |
| Zamknąć rejestrację nowych kont | **Ustawienia → Rejestracja kont**. Obejmuje również zakładanie kont z zaproszeń |
| Wyłączyć panel Django w przeglądarce | **Ustawienia**. Wyłączenie `/admin/` powoduje odpowiedź 404 również przy logowaniu. Przywrócisz dostęp w terminalu |
| Utworzyć administratora lub zmienić jego hasło | **Administratorzy**. Zapisz formularz przez **F2**. Tu również zmienisz aktywność konta |
| Zatrzymać, uruchomić lub zrestartować aplikację | **Usługi**. Start korzysta z istniejących obrazów |
| Obejrzeć stan lub logi w terminalu | **Usługi → Stan kontenerów** albo **Logi usług**. Wybór zamyka panel |
| Wdrożyć kod | **Usługi → Aktualizacja z GitHub** albo **Przebuduj lokalnie**. [Różnice i warunki](#aktualizacja-z-github) |
| Uruchomić dodatkową instancję diagnostyczną | **Ustawienia → Tryb DEBUG**. [Zasady dostępu](#tryb-debug) |

Rejestracja i strona `/admin/` są domyślnie włączone. Zmiany kont i ustawień
stron wymagają działającej bazy i Django. [Obsługa kont](../backend/accounts/management/commands/server_admin.py)
chroni ostatniego aktywnego administratora z hasłem przed dezaktywacją.
Przy niedostępnym backendzie nadal możesz uruchomić usługi.

### Domeny serwera

1. Uruchom `sh ancore-install.sh control` i wybierz **Ustawienia → Domeny serwera**.
2. W polu **Własne domeny** dopisz nazwę do istniejącej listy, np.
   `app.example.org, team.example.org`. Wpisuj nazwy w formacie ASCII,
   a domeny ze znakami narodowymi w zapisie Punycode. Możesz też wkleić
   adres w postaci `https://app.example.org/`. Pomiń port, ścieżkę i symbole
   wieloznaczne. Dodawaj wyłącznie domeny, które kontrolujesz.
3. Naciśnij **F2** lub **Enter**, wybierz **Potwierdź** i naciśnij **Enter**.
   Aby usunąć domenę, wykasuj ją z listy. Wyczyszczenie pola usuwa wszystkie
   dodatkowe domeny. Adres IP serwera oraz `localhost` pozostają dostępne.
4. Sprawdź logowanie pod dodanym adresem. Przy zmianie listy panel odtwarza
   działający kontener `backend` bez budowania obrazów. Powoduje to krótką
   przerwę w dostępie. Jeśli Django jest zatrzymane, ustawienia zaczną działać
   przy następnym uruchomieniu usług.

Panel dopuszcza wskazane nazwy w Django i dodaje odpowiadające im adresy HTTPS
do zaufanych źródeł formularzy. O rozwiązywanie nazw DNS, certyfikat i skierowanie
ruchu do portu HTTP Ancore zadbaj w swoim proxy lub tunelu. Dla ngrok użyj
domeny publicznego adresu tunelu. Zmiana listy nie uruchamia agenta ngrok.

Przy pierwszej zmianie listy panel przenosi rozpoznane ustawienia z prostego
`deploy/compose.recovery.yaml`, który zawiera wyłącznie wpisy domen backendu.
Zachowuje prywatną kopię tego pliku w `deploy/backups/`. Plik z samymi mapowaniami
wolumenów nadal działa bez zmian. Jeśli ten sam plik wymusza domeny i zawiera też
inne ustawienia, panel blokuje edycję, aby zachować konfigurację.

### Menu tekstowe

`sh ancore-install.sh control --plain` wykonuje jedną operację z listy.
Wybierz **1–2** dla stanu lub logów, **3–5** dla uruchomienia, restartu
lub zatrzymania, **6–7** dla aktualizacji lub lokalnej przebudowy, **8** dla
ponownej konfiguracji, **9** dla `createsuperuser` i **10** dla domen serwera.
W opcji **10** wpisz całą listę po przecinku lub `-`, aby ją wyczyścić,
i potwierdź przez `t`. Sam **Enter** zachowuje obecną listę. **0** lub **Enter**
zamyka menu. Zmianę stanu usług lub przebudowę potwierdź przez `t`.
Pełna edycja usług, istniejących kont i przełączników wymaga panelu interaktywnego.

### Wywołania w skryptach

Poniższe polecenia pomijają menu oraz jego potwierdzenia.

| Polecenie | Wynik |
| --- | --- |
| `sh ancore-install.sh control status` | Stan wszystkich kontenerów projektu, również zatrzymanych |
| `sh ancore-install.sh control logs` | Ostatnie 100 wierszy z każdego kontenera i kolejne wpisy. **Ctrl+C** kończy śledzenie |
| `sh ancore-install.sh control logs backend` | Logi jednej usługi. Możesz też podać `web`, `storage`, `postgres` lub `onlyoffice` |
| `sh ancore-install.sh control start` | Start z gotowych obrazów i oczekiwanie na gotowość |
| `sh ancore-install.sh control restart` | Zatrzymanie i ponowny start bez budowania |
| `sh ancore-install.sh control stop` | Zatrzymanie usług z zachowaniem wolumenów |
| `sh ancore-install.sh control update --local` | Budowanie i start z plików serwera bez pobierania kodu z Git |
| `sh ancore-install.sh control update` | Wybór repozytorium i aktualizacja |

## Aktualizacja z GitHub

> [!WARNING]
> [Skrypt aktualizacji](../deploy/cli/update.sh) proponuje
> `https://github.com/KreanOff/ancore.git` niezależnie od `origin`.
> Jeśli klon pochodzi z pierwszego kroku tej instrukcji, wpisz jawnie
> `https://github.com/the-krian/ancore.git`, aby pobrać kod z tego samego źródła.
> Sprawdź adres przed zatwierdzeniem. Po scaleniu uruchomi się kod instalatora
> z pobranej wersji.

1. Przygotuj kopię [danych i konfiguracji](#konfiguracja-i-dane).
   Sprawdź nazwę gałęzi, repozytorium i lokalne zmiany.

   ```sh
   git branch --show-current
   git remote get-url origin
   git status --short
   ```

   Wymagany jest klon z aktywną gałęzią, zapisanym `deploy/.env` i pustym
   wynikiem `git status --short`. Pliki nieśledzone poza `.gitignore` też
   zatrzymają aktualizację. Katalog z instalatorem musi być głównym katalogiem
   repozytorium.
2. Otwórz **Usługi → Aktualizacja z GitHub** lub podaj adres i gałąź bezpośrednio.
   Ten przykład pobiera gałąź `main`.

   ```sh
   sh ancore-install.sh control update https://github.com/the-krian/ancore.git main
   ```

   W formularzu **Enter** lub **F2** rozpoczyna pobieranie, a **Esc** anuluje
   przed pobraniem. Bez argumentu gałęzi skrypt wybiera nazwę bieżącej gałęzi
   lokalnej. Jawna gałąź określa źródło zmian. Lokalna nazwa gałęzi i `origin`
   pozostają takie same.
3. Po zakończeniu [sprawdź gotowość i dane](#jak-sprawdzić-wynik).

Skrypt przyjmuje adres repozytorium GitHub przez HTTPS lub SSH, np.
`git@github.com:the-krian/ancore.git`. Pomiń ścieżki `/tree/` i `/blob/`,
hasła i tokeny. Przy prywatnym repozytorium użyj klucza SSH lub menedżera
poświadczeń Git. Jeśli logowanie wymaga terminala albo potrzebujesz pełnych
logów, dodaj `--plain` bezpośrednio po `update`, przed adresem lub `--local`.

Aktualizacja dopuszcza wyłącznie **fast-forward**. Pobrana rewizja musi
zawierać bieżącą historię. Skrypt sprawdza wymagane pliki Ancore, chronione
ścieżki konfiguracji i danych oraz kolizje z plikami ignorowanymi przez Git.
Błąd pobierania lub scalania zatrzymuje proces przed budowaniem i zmianą usług.

### Gdy kod pobrano, ale wdrożenie się nie powiodło

Instalator nie cofa pobranej rewizji. Po usunięciu przyczyny błędu wybierz
**Usługi → Przebuduj lokalnie** albo uruchom poniższe polecenie.
Budowanie nadal może wymagać internetu do pobrania obrazów i zależności.

```sh
sh ancore-install.sh control update --plain --local
```

To polecenie dokończy też aktualizację rozpoczętą starszym skryptem, jeśli
po scaleniu zatrzymał się na poprzedniej nazwie polecenia panelu.
Aktualizacje rozpoczęte w kreatorze lub z jawnym `--plain` wznawiają się
automatycznie po zmianie nazwy.

### Uprawnienia źródeł po aktualizacji

Git stosuje `umask 022` podczas scalania. Pozostałe kroki instalatora działają
z `umask 077`. [Dockerfile](../deploy/Dockerfile) ustawia prawa odczytu źródeł
w obrazie dla użytkownika aplikacji. Jeśli starszy obraz zgłasza
`PermissionError` przy odczycie `/app/backend/ancore/settings.py`, przebuduj
go z bieżących źródeł. Sam restart zachowuje stary obraz. Nie rozszerzaj
uprawnień do konfiguracji ani wolumenów danych.

## Ustawienia usług

Publiczny adres `ANCORE_PUBLIC_URL` powstaje z `ANCORE_HOST` i `ANCORE_HTTP_PORT`
(1–65535, domyślnie `8080`). Pozostałe porty w tabeli dotyczą połączeń
wewnątrz sieci Docker. Ich numery mogą być już używane przez inne usługi hosta.

| Parametr w `deploy/.env` | Domyślnie | Znaczenie i zakres |
| --- | --- | --- |
| `ANCORE_DOMAINS` | brak | Dodatkowe nazwy DNS rozdzielone przecinkami. Pole przyjmuje do 4096 znaków ASCII |
| `ANCORE_DOMAIN_ORIGINS` | brak | Adresy HTTPS wyliczone z [listy domen](#domeny-serwera) |
| `DJANGO_PORT` | `8000` | Port Gunicorna, 1024–65535 |
| `WEB_WORKERS` | `2` | 1–32 procesy Gunicorna |
| `WEB_THREADS` | `4` | 1–64 wątki na proces |
| `POSTGRES_DB` | `ancore` | Nazwa bazy, do 63 znaków |
| `POSTGRES_USER` | `ancore` | Rola aplikacji, do 63 znaków |
| `POSTGRES_ADMIN_USER` | `postgres` | Administrator bazy, do 63 znaków |
| `POSTGRES_PORT` | `5432` | Port PostgreSQL, 1024–65535 |
| `ONLYOFFICE_CALLBACK_PORT` | `8081` | Port Nginx dla serwera dokumentów, 1024–65535 |
| `ONLYOFFICE_SHM_MB` | `256` | 128–4096 MB pamięci współdzielonej |
| `ONLYOFFICE_IMAGE` | `onlyoffice/documentserver:10.0` | W kreatorze podaj sam tag, do 128 znaków |

Nazwy bazy i ról zaczynaj od małej litery ASCII lub `_`. Dalej dopuszczalne
są też cyfry. Pomiń prefiks `pg_` i nazwy zastrzeżone przez
[konfigurator](../deploy/cli/configure.py). Role muszą się różnić.
W kontenerze bazy Compose przekazuje rolę aplikacji jako `ANCORE_DB_USER`,
a administratora jako `POSTGRES_USER`. [Inicjalizacja PostgreSQL](../deploy/postgres/init.sh)
ustawia konta przy pierwszym uruchomieniu pustego wolumenu.

### Klucze i hasła

Puste pola sekretów przy pierwszej instalacji dają osobne losowe wartości
po 96 znaków. Własne wartości muszą się różnić. Używaj drukowalnych znaków
ASCII bez spacji, apostrofu i ukośnika odwrotnego. Limit to 256 znaków.

| Sekret | Minimalna długość |
| --- | --- |
| `SECRET_KEY` | 50 znaków, bez prefiksu `django-insecure-` |
| `POSTGRES_PASSWORD` i `POSTGRES_ADMIN_PASSWORD` | Po 16 znaków |
| `ONLYOFFICE_JWT_SECRET` | 32 znaki |

Hasło administratora Ancore podajesz osobno. Instalator przekazuje je przez
standardowe wejście do [polecenia Django](../backend/accounts/management/commands/ensure_admin.py).
Nie zapisuje go w `deploy/.env` ani w argumentach polecenia.

### Ponowna konfiguracja

W panelu `control` wybierz **Ustawienia → Konfiguracja serwera**.
W podsumowaniu możesz zmienić porty wewnętrzne, liczbę procesów i wątków,
pamięć współdzieloną i tag obrazu. Aby zachować własny obraz ONLYOFFICE,
pozostaw jego pole bez zmian. Przy budowaniu skrypt pobiera obraz ONLYOFFICE
tylko wtedy, gdy brakuje go lokalnie. [Połączenia z edytorem](OFFICE.md#połączenia-z-onlyoffice).

Ponowna instalacja zachowuje sekrety, nazwę bazy, role PostgreSQL, nazwę
projektu i wolumeny. Zmiana samego pliku konfiguracji nie zmieni kont
istniejącej bazy. Jeżeli backend potwierdzi aktywnego administratora z hasłem,
kreator pominie pytania o konto. Gdy sprawdzenie jest niedostępne, zbierze
dane ponownie. Po starcie usług zachowa istniejące konto i hasło.

## Konfiguracja i dane

[Przykład konfiguracji](../deploy/production.env.example) opisuje format
`deploy/.env`. Instalator zapisuje ten plik z prawami `0600`. Trzymaj jego
kopię poza repozytorium razem z zabezpieczoną kopią danych. Zatrzymanie usług
zachowuje wolumeny, ale usunięcie wolumenów usuwa dane. Nie używaj
`docker compose down --volumes` podczas zwykłej obsługi.

| Wolumen w [Compose](../deploy/compose.yaml) | Zawartość |
| --- | --- |
| `postgres` | Baza Ancore, w tym metadane plików, dokumenty tekstowe i sceny tablic |
| `private` | Pliki Dysku i Dokumentów, załączniki oraz prywatne obrazy |
| `media` | Zdjęcia i banery profili oraz zdjęcia Workspace |
| `temporary`, `static` | Pliki tymczasowe oraz zasoby zebrane przez Django |
| `office_data`, `office_cache`, `office_database`, `office_rabbitmq`, `office_redis`, `office_logs` | Dane robocze i logi ONLYOFFICE |

Domyślny projekt to `ancore-prod`, więc np. pliki prywatne znajdują się
w `ancore-prod_private`. Uwzględnij spójny stan bazy i plików przy planowaniu
kopii. Przed przerwą poproś zespół o dokończenie zapisu otwartych dokumentów.
Sprawdź odtwarzanie w oddzielnym środowisku.

Jeżeli brakuje `deploy/.env`, ponowna instalacja może odczytać starszy
`deploy/.env.production`. Zachowaj też istniejący `deploy/compose.recovery.yaml`,
który wskazuje wolumeny odzyskanej instalacji. Wcześniejsze instalacje bez
osobnego magazynu nadal używają tych samych wolumenów `private` i `media`.
Instalator nie importuje lokalnej bazy ani plików ze środowiska programisty.

### Magazyn plików

Django sprawdza uprawnienia i waliduje przesyłane pliki. Łączy się
z [magazynem](../deploy/storage/file_service.py) pod `storage:8000` przez
sieć `files`. Backend i magazyn działają jako UID/GID 10001.
Magazyn montuje `/data/private` i `/data/media`. [Nginx](../deploy/web/nginx.conf)
czyta `media` w trybie tylko do odczytu i udostępnia wybrane ścieżki obrazów.
Prywatne pliki pobiera się przez aplikację. Limit całego żądania w publicznym
proxy wynosi 225 MiB. [Limity pojedynczych plików](OFFICE.md#zapis-i-granice-dostępu)
obowiązują osobno.

[Start backendu](../deploy/backend/entrypoint.sh) po sprawdzeniu bazy i magazynu
obejmuje `check`, `migrate` i `collectstatic`. [Gunicorn](../deploy/backend/gunicorn.conf.py)
uruchamia [zbieranie pomiarów raportów](../backend/spaces/report_scheduler.py)
przy starcie i co minutę. Nie wymaga to dodatkowej usługi.

## Diagnostyka

| Objaw | Co sprawdzić |
| --- | --- |
| Kreator się nie otwiera | Sprawdź uprawnienia do lokalnego Dockera i `.cache/installer/`. Uruchom odpowiednie polecenie z `--plain`, aby ominąć kompilację |
| Port HTTP jest zajęty | Wybierz wolny port przez **Ustawienia → Konfiguracja serwera**. Sprawdź nasłuch innych usług i reguły zapory |
| Adres IP działa, a domena zwraca 400 lub formularz przez HTTPS zwraca 403 | Sprawdź [Domeny serwera](#domeny-serwera) i upewnij się, że proxy przekazuje oryginalny nagłówek `Host` |
| Aplikacja nie odpowiada lub Nginx pokazuje 502, 503 albo 504 | Wykonaj `control status` i sprawdź `control logs backend`. Przy problemie ze startem przejdź do logów `postgres` i `storage`. Start `web` wymaga również gotowości `onlyoffice` |
| Usługi działają, lecz brakuje pierwszego konta | Otwórz **Administratorzy → Dodaj administratora** i uzupełnij dane. Sprawdź, czy e-mail i nazwa są wolne |
| Edytor nie pobiera pliku lub nie potwierdza zapisu | Otwórz [diagnostykę edytorów](OFFICE.md#diagnostyka) i sprawdź oba kierunki połączeń |
| Kod jest nowy, ale nadal działa poprzednia wersja | Sprawdź log budowania i [ponów przebudowę](#gdy-kod-pobrano-ale-wdrożenie-się-nie-powiodło) |

### Tryb DEBUG

[Tryb DEBUG](../deploy/cli/debug.sh) wymaga Docker Engine 28 lub nowszego.
Panel uruchamia dodatkowy kontener Django na losowym porcie `127.0.0.1`
serwera. Publiczny backend zachowuje `DEBUG=False`.

> [!CAUTION]
> Instancja diagnostyczna korzysta z **tej samej bazy i tych samych plików**.
> Zmiany danych są rzeczywiste. Strony błędów mogą zawierać dane aplikacji.

Aby uzyskać dostęp z własnego komputera, zastąp `PORT` liczbą z panelu
i wstaw swoje dane SSH. Otwórz `http://127.0.0.1:8800/`.

```sh
ssh -N -L 127.0.0.1:8800:127.0.0.1:PORT użytkownik@serwer
```

Ten serwer omija Nginx, więc proxy edytora i publiczne zdjęcia mogą być
niedostępne. Po diagnostyce **wyłącz DEBUG w panelu**. Zamknięcie terminala
lub tunelu pozostawia kontener uruchomiony. Instalacja, przebudowa,
restart i zatrzymanie usług wyłączają go automatycznie.

## Testy instalatora

Po zmianach w skryptach użyj [środowiska programistycznego](DEVELOPMENT.md).
Testy skryptów korzystają z zastępczego klienta Docker. Sprawdzenie usług
na właściwym serwerze opisuje [kontrola po instalacji](#jak-sprawdzić-wynik).

```sh
(cd deploy/cli/tui && go test ./... && go vet ./...)
.venv/bin/python manage.py test core.test_production_installer core.test_installer_domains core.test_admin_debug \
  core.test_installer_secrets core.test_production core.test_project_layout core.test_file_storage
.venv/bin/python scripts/run_tests.py accounts.test_ensure_admin accounts.test_server_admin
```
