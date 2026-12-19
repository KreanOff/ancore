# Shared operations for ancore-install.sh. POSIX sh; no host Python or Node needed.

# Compose gives shell variables precedence over --env-file. Discard inherited
# overrides before the wizard checks for an existing administrator.
unset ANCORE_PROJECT ANCORE_HOST ANCORE_PUBLIC_URL ANCORE_HTTP_PORT ANCORE_RELEASE
unset ANCORE_DOMAINS ANCORE_DOMAIN_ORIGINS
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
Ancore · zarządzanie serwerem

  sh ancore-install.sh install   Instalacja i pierwsze konto administratora
  sh ancore-install.sh control   Aktualizacje, usługi, logi, konta i ustawienia

Dodaj --plain po wybranym poleceniu, aby użyć trybu tekstowego.
HELP
}

# One choice per invocation. Use the same validation and operations as the TUI.
ancore_admin_menu() {
    cat <<'MENU'
Ancore · Panel administracyjny

  1  Stan kontenerów
  2  Logi usług
  3  Uruchom usługi
  4  Uruchom ponownie
  5  Zatrzymaj usługi
  6  Aktualizacja z GitHub
  7  Przebuduj lokalnie
  8  Konfiguracja serwera
  9  Dodaj administratora
  0  Zakończ
MENU
    printf 'Wybierz działanie [0]: '
    IFS= read -r ANCORE_CHOICE || ancore_fail 'Brak odpowiedzi. Nie wykonano żadnej operacji.'
    ANCORE_QUESTION=''
    case "$ANCORE_CHOICE" in
        0|'') return 0 ;;
        1) set -- status ;;
        2)
            printf 'Usługa (web, backend, storage, postgres, onlyoffice) [wszystkie]: '
            IFS= read -r ANCORE_SERVICE || ancore_fail 'Przerwano wybór usługi.'
            set -- logs "$ANCORE_SERVICE" ;;
        3) set -- start; ANCORE_QUESTION='Uruchomić usługi?' ;;
        4) set -- restart; ANCORE_QUESTION='Uruchomić usługi ponownie?' ;;
        5) set -- stop; ANCORE_QUESTION='Zatrzymać usługi?' ;;
        6) set -- update --plain ;;
        7) set -- update --plain --local; ANCORE_QUESTION='Przebudować i uruchomić usługi z lokalnych plików?' ;;
        8) set -- install --plain ;;
        9) set -- createsuperuser ;;
        *) ancore_fail 'Wybierz numer od 0 do 9.' ;;
    esac
    if [ -n "$ANCORE_QUESTION" ]; then
        printf '%s [t/N] ' "$ANCORE_QUESTION"
        IFS= read -r ANCORE_CONFIRM || ancore_fail 'Przerwano potwierdzenie.'
        case "$ANCORE_CONFIRM" in
            t|T|tak|Tak|TAK) ;;
            *) echo 'Anulowano.'; return 0 ;;
        esac
    fi
    ancore_run "$@"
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
    [ -r "$ANCORE_ENV" ] || ancore_fail 'Brak deploy/.env. Uruchom: sh ancore-install.sh install'
    ANCORE_PROJECT_NAME=$(ancore_config_value ANCORE_PROJECT)
    [ -n "$ANCORE_PROJECT_NAME" ] || ancore_fail 'Brak nazwy projektu w deploy/.env. Uruchom: sh ancore-install.sh install'
    case "$(ancore_config_value ANCORE_PUBLIC_URL)" in
        http://*) ;;
        *) ancore_fail 'Konfiguracja wymaga IP i portu HTTP. Uruchom: sh ancore-install.sh install' ;;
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
    ANCORE_PORT_HINT='Uruchom sh ancore-install.sh control i zmień port w sekcji Ustawienia → Konfiguracja serwera.'
    if docker ps --format '{{.Ports}}' | grep -Eq ":${ANCORE_PORT}->"; then
        ancore_fail "Port $ANCORE_PORT jest używany przez inny kontener. $ANCORE_PORT_HINT"
    fi
    if command -v ss >/dev/null 2>&1; then
        ANCORE_LISTENERS=$(ss -H -ltn "sport = :$ANCORE_PORT")
        [ -z "$ANCORE_LISTENERS" ] || ancore_fail "Port $ANCORE_PORT jest zajęty. $ANCORE_PORT_HINT"
    elif command -v lsof >/dev/null 2>&1; then
        if lsof -nP -iTCP:"$ANCORE_PORT" -sTCP:LISTEN >/dev/null 2>&1; then
            ancore_fail "Port $ANCORE_PORT jest zajęty. $ANCORE_PORT_HINT"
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
        echo 'Uruchomienie nie powiodło się. Uruchom sh ancore-install.sh control i sprawdź stan oraz logi w zakładce Usługi.' >&2
        return 1
    fi
}

ancore_show_ready() {
    echo 'Usługi Ancore są gotowe.'
    ANCORE_ADDRESS=$(ancore_config_value ANCORE_PUBLIC_URL)
    if [ "$ANCORE_ACTION" = update ]; then ancore_update_event ADDRESS "$ANCORE_ADDRESS"; fi
    printf 'Adres Ancore: %s\n' "$ANCORE_ADDRESS"
}
