# Shared operations for ancore-install.sh. POSIX sh; no host Python or Node needed.

# Compose gives shell variables precedence over --env-file. Discard inherited
# overrides before the wizard checks for an existing administrator.
unset ANCORE_PROJECT ANCORE_HOST ANCORE_PUBLIC_URL ANCORE_HTTP_PORT ANCORE_RELEASE
unset SECRET_KEY POSTGRES_PASSWORD POSTGRES_ADMIN_PASSWORD ONLYOFFICE_JWT_SECRET ONLYOFFICE_IMAGE
unset DJANGO_PORT WEB_WORKERS WEB_THREADS POSTGRES_DB POSTGRES_USER POSTGRES_ADMIN_USER
unset POSTGRES_PORT ONLYOFFICE_CALLBACK_PORT ONLYOFFICE_SHM_MB

ancore_fail() {
    ANCORE_FAILURE=$*
    if [ "${ANCORE_ACTION:-}" = update ] && [ "${ANCORE_UPDATE_MODE:-}" = ui ]; then
        ancore_update_event ERROR "$ANCORE_FAILURE"
    fi
    echo "Błąd: $*" >&2
    exit 1
}

ancore_interactive() {
    [ -t 0 ] && [ -t 1 ] && [ "${TERM:-dumb}" != dumb ]
}

ancore_help() {
    cat <<'HELP'
Instalacja: sh ancore-install.sh
Podaj IP serwera, port HTTP i dane administratora.
Skonfiguruj Django, PostgreSQL i ONLYOFFICE. Puste pola kluczy i haseł usług
przy pierwszej instalacji oznaczają generowanie automatyczne.
W terminalu sprawdź podsumowanie i wybierz działanie strzałkami. Enter zatwierdza, Q anuluje.
Przy przekierowanym wejściu lub wyjściu instalacja rusza po ostatniej odpowiedzi.

  install / setup  Instalacja i pierwszy administrator. Zachowuje dane i hasła.
  --plain          Pytania tekstowe bez kompilacji kreatora Bubble Tea.
  update [URL [GAŁĄŹ]]  Pobierz kod z GitHub, przebuduj i uruchom.
                       Bez URL skrypt pyta o adres. Enter wybiera oficjalne repozytorium.
                       Bez podania gałęzi skrypt używa nazwy bieżącej gałęzi.
  update --local   Przebuduj obecne pliki bez pobierania kodu i pytań.
  update --plain [URL [GAŁĄŹ] | --local]
                   Aktualizacja tekstowa z komunikatami Git i Dockera.
  start            Uruchom przygotowaną instalację.
  stop             Zatrzymaj kontenery, zachowując dane.
  restart          Uruchom kontenery ponownie.
  status           Pokaż stan usług Ancore.
  logs [USŁUGA]    Pokaż logi: web, backend, storage, postgres lub onlyoffice.
  admin            Panel administracyjny serwera, konta i ustawienia usług.
  admin --plain    Utwórz administratora Django w trybie tekstowym.

Przykład: sh ancore-install.sh update
Naciśnij Enter lub wpisz własny link, np. https://github.com/WLASCICIEL/ancore
Aktualizacja z GitHub wymaga Git i czystego repozytorium pobranego przez git clone.
HELP
}

ancore_config_value() {
    sed -n "s/^$1=//p" "$ANCORE_ENV" | sed "s/^'//; s/'$//"
}

# The panel remains available when the backend is down. Never stream the
# Compose config or the environment file to the UI.
ancore_admin_info() {
    for key in ANCORE_PUBLIC_URL DJANGO_PORT WEB_WORKERS WEB_THREADS POSTGRES_PORT \
            ONLYOFFICE_CALLBACK_PORT ONLYOFFICE_SHM_MB; do
        printf '%s=%s\n' "$key" "$(ancore_config_value "$key")"
    done
    if port=$(ancore_debug status); then printf 'DEBUG_PORT=%s\n' "$port"; fi
    # Default ps excludes one-off containers such as the DEBUG server.
    # Adding --status also enables --all in Compose and includes one-offs.
    ancore_compose ps --services
}

ancore_raw_compose() {
    if [ "$ANCORE_COMPOSE" = plugin ]; then docker compose "$@" 3>&-; else docker-compose "$@" 3>&-; fi
}

ancore_require_docker() {
    command -v docker >/dev/null 2>&1 || ancore_fail 'Zainstaluj Docker Engine z Docker Compose.'
    if [ -n "${DOCKER_CONTEXT:-}" ]; then
        ANCORE_ENDPOINT=$(docker context inspect "$DOCKER_CONTEXT" --format '{{.Endpoints.docker.Host}}')
    elif [ -n "${DOCKER_HOST:-}" ]; then
        ANCORE_ENDPOINT=$DOCKER_HOST
    else
        ANCORE_ENDPOINT=$(docker context inspect --format '{{.Endpoints.docker.Host}}')
    fi
    case "$ANCORE_ENDPOINT" in unix://*) ;; *) ancore_fail 'Użyj lokalnego Dockera (socket unix://).' ;; esac
    if ! ANCORE_DOCKER_OS=$(docker info --format '{{.OSType}}'); then
        ancore_fail 'Brak dostępu do Dockera. Uruchom usługę Docker i sprawdź uprawnienia użytkownika.'
    fi
    [ "$ANCORE_DOCKER_OS" = linux ] || ancore_fail 'Wymagane są kontenery Linux.'
    if docker compose version >/dev/null 2>&1; then
        ANCORE_COMPOSE=plugin
    elif command -v docker-compose >/dev/null 2>&1; then
        ANCORE_COMPOSE=standalone
    else
        ancore_fail 'Zainstaluj Docker Compose.'
    fi
    if ! ancore_raw_compose up --help | grep -q -- '--wait-timeout'; then
        ancore_fail 'Zaktualizuj Docker Compose: wymagana obsługa up --wait --wait-timeout.'
    fi
}

ancore_load_config() {
    [ -r "$ANCORE_ENV" ] || ancore_fail 'Brak deploy/.env. Uruchom: sh ancore-install.sh'
    ANCORE_PROJECT_NAME=$(ancore_config_value ANCORE_PROJECT)
    [ -n "$ANCORE_PROJECT_NAME" ] || ancore_fail 'Brak nazwy projektu w deploy/.env. Uruchom: sh ancore-install.sh'
    case "$(ancore_config_value ANCORE_PUBLIC_URL)" in
        http://*) ;;
        *) ancore_fail 'Konfiguracja wymaga IP i portu HTTP. Uruchom: sh ancore-install.sh' ;;
    esac
}

ancore_compose() {
    # Older recovered installations used explicit volume names. Keep their data
    # mapping without retaining a recovery command or a backup service.
    if [ -f "$ANCORE_ROOT/deploy/compose.recovery.yaml" ]; then
        set -- -f "$ANCORE_ROOT/deploy/compose.recovery.yaml" "$@"
    fi
    ancore_raw_compose --project-name "$ANCORE_PROJECT_NAME" --env-file "$ANCORE_ENV" \
        -f "$ANCORE_ROOT/deploy/compose.yaml" "$@"
}

ancore_check_port() {
    ANCORE_PORT=$(ancore_config_value ANCORE_HTTP_PORT)
    ANCORE_WEB_ID=$(ancore_compose ps --status running --quiet web)
    # Reinstalling may reuse the port of this project's current web container.
    if [ -n "$ANCORE_WEB_ID" ] && docker port "$ANCORE_WEB_ID" | grep -Eq ":${ANCORE_PORT}$"; then return; fi
    if docker ps --format '{{.Ports}}' | grep -Eq ":${ANCORE_PORT}->"; then
        ancore_fail "Port $ANCORE_PORT jest używany przez inny kontener. Uruchom sh ancore-install.sh i wybierz inny port."
    fi
    if command -v ss >/dev/null 2>&1; then
        ANCORE_LISTENERS=$(ss -H -ltn "sport = :$ANCORE_PORT")
        [ -z "$ANCORE_LISTENERS" ] || ancore_fail "Port $ANCORE_PORT jest zajęty. Uruchom sh ancore-install.sh i wybierz inny port."
    elif command -v lsof >/dev/null 2>&1; then
        if lsof -nP -iTCP:"$ANCORE_PORT" -sTCP:LISTEN >/dev/null 2>&1; then
            ancore_fail "Port $ANCORE_PORT jest zajęty. Uruchom sh ancore-install.sh i wybierz inny port."
        fi
    fi
}

ancore_build() {
    ancore_check_port
    echo 'Budowanie aplikacji i pobieranie potrzebnych obrazów...'
    BUILDX_BUILDER=default ancore_compose build --pull backend web storage postgres
    if ! docker image inspect "$(ancore_config_value ONLYOFFICE_IMAGE)" >/dev/null 2>&1; then
        ancore_compose pull onlyoffice
    fi
}

ancore_start() {
    ancore_check_port
    if ! ancore_compose up -d --no-build --pull never --remove-orphans --wait --wait-timeout 600; then
        echo 'Uruchomienie nie powiodło się. Sprawdź: sh ancore-install.sh status oraz sh ancore-install.sh logs.' >&2
        return 1
    fi
}

ancore_show_ready() {
    echo 'Usługi Ancore są gotowe.'
    ANCORE_ADDRESS=$(ancore_config_value ANCORE_PUBLIC_URL)
    if [ "$ANCORE_ACTION" = update ]; then ancore_update_event ADDRESS "$ANCORE_ADDRESS"; fi
    printf 'Adres Ancore: %s\n' "$ANCORE_ADDRESS"
}
