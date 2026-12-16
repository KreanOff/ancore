# POSIX sh setup, shared by the terminal wizard and the plain installer.

# Unset inherited/exported values before starting the compiler or the wizard.
unset ANCORE_ADMIN_EMAIL ANCORE_ADMIN_USERNAME ANCORE_ADMIN_FIRST_NAME ANCORE_ADMIN_LAST_NAME
unset ANCORE_ADMIN_PASSWORD ANCORE_PASSWORD_CONFIRM ANCORE_PASSWORD_INPUT
unset ANCORE_DJANGO_KEY ANCORE_DB_PASS ANCORE_DB_ADMIN_PASS ANCORE_SERVICE_INPUT ANCORE_SERVICE_LINE

# Marathon V1, matching the palette in tui/view.go. The plain installer
# only colours the mark and keeps the terminal's default text and background.
ancore_banner_settings() {
    ANCORE_LIME='' ANCORE_TEXT='' ANCORE_MUTED='' ANCORE_RULE='' ANCORE_ERROR=''
    ANCORE_BASE='' ANCORE_CARD='' ANCORE_TAB='' ANCORE_RESET=''
    if [ -t 1 ] && [ "${TERM:-dumb}" != dumb ] && [ -z "${NO_COLOR:-}" ]; then
        case "${COLORTERM:-}:$TERM" in
            truecolor:*|24bit:*)
                ANCORE_LIME='\033[38;2;192;252;22m'
                ANCORE_TEXT='\033[38;2;244;244;237m'
                ANCORE_MUTED='\033[38;2;169;172;173m'
                ANCORE_RULE='\033[38;2;89;92;96m'
                ANCORE_ERROR='\033[38;2;255;132;104m'
                ANCORE_BASE='\033[48;2;12;13;14m'
                ANCORE_CARD='\033[48;2;25;26;28m'
                ANCORE_TAB='\033[1;38;2;12;13;14;48;2;192;252;22m' ;;
            *:*256color*)
                ANCORE_LIME='\033[38;5;154m'
                ANCORE_TEXT='\033[38;5;255m'
                ANCORE_MUTED='\033[38;5;248m'
                ANCORE_RULE='\033[38;5;59m'
                ANCORE_ERROR='\033[38;5;209m'
                ANCORE_BASE='\033[48;5;233m'
                ANCORE_CARD='\033[48;5;234m'
                ANCORE_TAB='\033[1;38;5;233;48;5;154m' ;;
            *)
                ANCORE_LIME='\033[92m'
                ANCORE_TEXT='\033[97m'
                ANCORE_MUTED='\033[37m'
                ANCORE_RULE='\033[90m'
                ANCORE_ERROR='\033[91m'
                ANCORE_BASE='\033[40m'
                ANCORE_CARD='\033[40m'
                ANCORE_TAB='\033[30;102m' ;;
        esac
        ANCORE_RESET='\033[0m'
    fi

    ANCORE_BANNER_ROWS=24
    ANCORE_BANNER_COLUMNS=${COLUMNS:-80}
    if [ -t 1 ]; then
        # Preserve the terminal descriptor before $() captures stdout in a pipe.
        { ANCORE_TERMINAL_SIZE=$(stty size <&3 2>/dev/null) || ANCORE_TERMINAL_SIZE=''; } 3<&1
        ANCORE_MEASURED_ROWS=${ANCORE_TERMINAL_SIZE%% *}
        case "$ANCORE_MEASURED_ROWS" in
            [1-9]|[1-9][0-9]|[1-9][0-9][0-9]) ANCORE_BANNER_ROWS=$ANCORE_MEASURED_ROWS ;;
        esac
        ANCORE_MEASURED_COLUMNS=${ANCORE_TERMINAL_SIZE##* }
        case "$ANCORE_MEASURED_COLUMNS" in
            [1-9]|[1-9][0-9]|[1-9][0-9][0-9]) ANCORE_BANNER_COLUMNS=$ANCORE_MEASURED_COLUMNS ;;
        esac
    fi
    case "$ANCORE_BANNER_COLUMNS" in
        [0-9]|[0-9][0-9]|[0-9][0-9][0-9]) ;;
        *) ANCORE_BANNER_COLUMNS=80 ;;
    esac
}

ancore_banner() {
    ancore_banner_settings
    printf '\n'
    if [ "$ANCORE_BANNER_COLUMNS" -ge 106 ]; then
        ancore_banner_art wide 2 "$ANCORE_RESET"
    elif [ "$ANCORE_BANNER_COLUMNS" -ge 78 ]; then
        ancore_banner_art compact 2 "$ANCORE_RESET"
    fi
    printf '  ANCORE · Instalator serwera\n\n'
}

# Unicode quadrants based on static/img/marathon/ancore-na-ciemnym.svg.
# The two files are also embedded in the Go wizard.
ancore_banner_art() {
    while IFS='|' read -r ANCORE_LOGO_LINE ANCORE_WORD_LINE; do
        printf '%*s%b%s%b    %s\n' "$2" '' "$ANCORE_LIME" "$ANCORE_LOGO_LINE" \
            "$3" "$ANCORE_WORD_LINE"
    done < "$ANCORE_ROOT/deploy/cli/tui/$1.txt"
}

# The wizard has already validated each answer. Read its fixed payload once:
# retrying a prompt here could shift a password into a non-secret field.
ancore_read_wizard() {
    IFS= read -r ANCORE_INPUT_HOST && IFS= read -r ANCORE_INPUT_PORT &&
        ancore_valid_ip "$ANCORE_INPUT_HOST" && ancore_valid_port "$ANCORE_INPUT_PORT" ||
        ancore_fail 'Nieprawidłowy adres lub port z kreatora.'
    IFS= read -r ANCORE_CONFIG_MODE && [ "$ANCORE_CONFIG_MODE" = "$ANCORE_NEW_CONFIG" ] ||
        ancore_fail 'Stan konfiguracji zmienił się. Uruchom kreator ponownie.'
    # New installs supply all fields. Runtime edits omit credentials and DB identities.
    ANCORE_SERVICE_LINES=7
    if [ "$ANCORE_NEW_CONFIG" = 1 ]; then ANCORE_SERVICE_LINES=14; fi
    while [ "$ANCORE_SERVICE_LINES" -gt 0 ]; do
        IFS= read -r ANCORE_SERVICE_LINE || ancore_fail 'Niepełne ustawienia usług z kreatora.'
        ancore_append_service_field "$ANCORE_SERVICE_LINE"
        ANCORE_SERVICE_LINES=$((ANCORE_SERVICE_LINES - 1))
    done
    unset ANCORE_SERVICE_LINE
    ANCORE_SKIP_ADMIN=0
    if ! IFS= read -r ANCORE_ADMIN_EMAIL; then
        ancore_existing_admin || ancore_fail 'Nie można potwierdzić konta administratora. Uruchom kreator ponownie.'
        ANCORE_SKIP_ADMIN=1
        return
    fi
    IFS= read -r ANCORE_ADMIN_USERNAME && IFS= read -r ANCORE_ADMIN_FIRST_NAME &&
        IFS= read -r ANCORE_ADMIN_LAST_NAME && IFS= read -r ANCORE_ADMIN_PASSWORD &&
        [ -n "$ANCORE_ADMIN_EMAIL" ] && [ -n "$ANCORE_ADMIN_USERNAME" ] &&
        [ -n "$ANCORE_ADMIN_FIRST_NAME" ] && [ -n "$ANCORE_ADMIN_LAST_NAME" ] &&
        [ "${#ANCORE_ADMIN_PASSWORD}" -ge 8 ] ||
        ancore_fail 'Niepełne dane konta z kreatora.'
}

ancore_setup_cleanup() {
    if [ -n "${ANCORE_TERMINAL_STATE:-}" ]; then
        stty "$ANCORE_TERMINAL_STATE" || :
        ANCORE_TERMINAL_STATE=''
        printf '\n'
    fi
    unset ANCORE_ADMIN_PASSWORD ANCORE_PASSWORD_CONFIRM ANCORE_PASSWORD_INPUT
    unset ANCORE_DJANGO_KEY ANCORE_DB_PASS ANCORE_DB_ADMIN_PASS ANCORE_SERVICE_INPUT ANCORE_SERVICE_LINE
}

ancore_answer() {
    printf '%s' "$1"
    if [ -n "$2" ]; then printf ' [%s]' "$2"; fi
    printf ': '
    IFS= read -r ANCORE_ANSWER || ancore_fail 'Przerwano instalację: brak odpowiedzi. Konfiguracja nie została zmieniona.'
    ANCORE_ANSWER=$(printf '%s' "$ANCORE_ANSWER" | sed 's/^[[:space:]]*//; s/[[:space:]]*$//')
    ANCORE_ANSWER=${ANCORE_ANSWER:-$2}
}

ancore_valid_ip() {
    printf '%s\n' "$1" | LC_ALL=C awk -F. '
        NF != 4 { exit 1 }
        { for (i = 1; i <= 4; i++)
            if ($i !~ /^[0-9]+$/ || length($i) > 3 || $i > 255 || (length($i) > 1 && substr($i, 1, 1) == "0")) exit 1
          if ($0 == "0.0.0.0" || $0 == "255.255.255.255" || ($1 >= 224 && $1 <= 239)) exit 1
        }'
}

ancore_valid_port() {
    printf '%s\n' "$1" | LC_ALL=C awk '
        $0 !~ /^[0-9]+$/ || length($0) > 5 || $0 < 1 || $0 > 65535 { exit 1 }'
}

ancore_existing_admin() {
    [ -f "$ANCORE_ENV" ] || return 1
    ANCORE_PROJECT_NAME=$(ancore_config_value ANCORE_PROJECT)
    case "$ANCORE_PROJECT_NAME" in ''|*[!a-z0-9_-]*) return 1 ;; esac
    ANCORE_BACKEND_ID=$(ancore_compose ps --status running --quiet backend 2>/dev/null) || return 1
    [ -n "$ANCORE_BACKEND_ID" ] || return 1
    ancore_compose exec -T backend python manage.py ensure_admin --check-only </dev/null >/dev/null 2>&1
}

ancore_read_password() {
    if [ -t 0 ]; then
        ANCORE_TERMINAL_STATE=$(stty -g) || ancore_fail 'Nie można odczytać ustawień terminala.'
        stty -echo || ancore_fail 'Nie można ukryć hasła w terminalu.'
    fi
    printf '%s: ' "$1"
    IFS= read -r ANCORE_PASSWORD_INPUT || ancore_fail 'Przerwano instalację: brak hasła. Konfiguracja nie została zmieniona.'
    if [ -n "$ANCORE_TERMINAL_STATE" ]; then
        stty "$ANCORE_TERMINAL_STATE"
        ANCORE_TERMINAL_STATE=''
    fi
    printf '\n'
}

ancore_select_env() {
    ANCORE_ORIGINAL_ENV=$ANCORE_ENV
    if [ ! -f "$ANCORE_ENV" ] && [ -f "$ANCORE_ROOT/deploy/.env.production" ]; then
        ANCORE_ENV="$ANCORE_ROOT/deploy/.env.production"
    fi
    ANCORE_NEW_CONFIG=1
    if [ -f "$ANCORE_ENV" ]; then ANCORE_NEW_CONFIG=0; fi
}

ancore_read_secret() {
    while :; do
        ancore_read_password "$1 (min. $2 znaków)"
        [ -n "$ANCORE_PASSWORD_INPUT" ] || return 0
        case "$ANCORE_PASSWORD_INPUT" in
            *"'"*|*\\*) printf 'Pomiń apostrof i ukośnik odwrotny.\n'; continue ;;
            "$ANCORE_DJANGO_KEY"|"$ANCORE_DB_PASS"|"$ANCORE_DB_ADMIN_PASS")
                printf 'Użyj innej wartości dla każdego pola.\n'; continue ;;
        esac
        if [ "$1" = SECRET_KEY ]; then
            case "$ANCORE_PASSWORD_INPUT" in
                django-insecure-*) printf 'Użyj klucza produkcyjnego Django.\n'; continue ;;
            esac
        fi
        if [ "${#ANCORE_PASSWORD_INPUT}" -ge "$2" ] && [ "${#ANCORE_PASSWORD_INPUT}" -le 256 ] &&
            printf '%s\n' "$ANCORE_PASSWORD_INPUT" | LC_ALL=C grep -Eq '^[!-~]+$'; then return; fi
        printf 'Wpisz od %s do 256 drukowalnych znaków ASCII bez spacji.\n' "$2"
    done
}

# Retain blank lines, including a blank last field. Command substitution would trim them.
ancore_append_service_field() {
    ANCORE_SERVICE_INPUT="${ANCORE_SERVICE_INPUT}$1
"
}

ancore_service_number() {
    while :; do
        ancore_answer "$1" "$2"
        case "$ANCORE_ANSWER" in
            ''|*[!0-9]*|0*) ;;
            *) if [ "${#ANCORE_ANSWER}" -le 5 ] && [ "$ANCORE_ANSWER" -ge "$3" ] && [ "$ANCORE_ANSWER" -le "$4" ]; then
                ancore_append_service_field "$ANCORE_ANSWER"
                return
            fi ;;
        esac
        printf 'Podaj liczbę od %s do %s.\n' "$3" "$4"
    done
}

ancore_service_name() {
    while :; do
        ancore_answer "$1" "$2"
        if ! printf '%s\n' "$ANCORE_ANSWER" | LC_ALL=C grep -Eq '^[a-z_][a-z0-9_]{0,62}$'; then
            printf 'Użyj małych liter a–z, cyfr i znaku _. Zacznij od litery lub _. Maksymalnie 63 znaki.\n'
            continue
        fi
        case "$ANCORE_ANSWER" in pg_*) printf 'Nazwa zastrzeżona.\n'; continue ;; esac
        if [ "$3" = database ]; then
            case "$ANCORE_ANSWER" in postgres|template0|template1) printf 'Nazwa bazy jest zastrzeżona.\n'; continue ;; esac
        else
            case "$ANCORE_ANSWER" in
                public|none|current_role|current_user|session_user) printf 'Nazwa roli jest zastrzeżona.\n'; continue ;;
                "${4:-}") printf 'Użytkownik aplikacji i administrator muszą mieć różne nazwy.\n'; continue ;;
            esac
        fi
        ancore_append_service_field "$ANCORE_ANSWER"
        return
    done
}

ancore_collect_services() {
    # Preserve the input sequence for unattended installations.
    [ "$ANCORE_NEW_CONFIG" = 1 ] && [ -t 0 ] && [ -t 1 ] || return 0
    while :; do
        ancore_answer 'Dostosować ustawienia usług? (t/N)' 'N'
        case "$ANCORE_ANSWER" in
            n|N|nie|Nie) return 0 ;;
            t|T|tak|Tak) break ;;
        esac
    done
    printf 'Puste pola kluczy i haseł usług oznaczają generowanie automatyczne.\n'
    printf 'Użyj do 256 drukowalnych znaków ASCII bez spacji, apostrofu i ukośnika odwrotnego.\n'
    printf '\nDjango\n'
    ancore_read_secret SECRET_KEY 50
    ANCORE_DJANGO_KEY=$ANCORE_PASSWORD_INPUT
    ancore_append_service_field "$ANCORE_DJANGO_KEY"
    ancore_service_number 'Port Django' 8000 1024 65535
    ancore_service_number 'Procesy' 2 1 32
    ancore_service_number 'Wątki' 4 1 64

    printf '\nPostgreSQL\n'
    ancore_service_name 'Nazwa bazy' ancore database
    ancore_service_number 'Port PostgreSQL' 5432 1024 65535
    ancore_service_name 'Użytkownik aplikacji' ancore role
    ANCORE_APP_ROLE=$ANCORE_ANSWER
    ancore_read_secret POSTGRES_PASSWORD 16
    ANCORE_DB_PASS=$ANCORE_PASSWORD_INPUT
    ancore_append_service_field "$ANCORE_DB_PASS"
    ancore_service_name 'Administrator bazy' postgres role "$ANCORE_APP_ROLE"
    ancore_read_secret POSTGRES_ADMIN_PASSWORD 16
    ANCORE_DB_ADMIN_PASS=$ANCORE_PASSWORD_INPUT
    ancore_append_service_field "$ANCORE_DB_ADMIN_PASS"

    printf '\nONLYOFFICE\n'
    ancore_read_secret ONLYOFFICE_JWT_SECRET 32
    ancore_append_service_field "$ANCORE_PASSWORD_INPUT"
    unset ANCORE_PASSWORD_INPUT ANCORE_DJANGO_KEY ANCORE_DB_PASS ANCORE_DB_ADMIN_PASS
    ancore_service_number 'Port zwrotny' 8081 1024 65535
    ancore_service_number 'Pamięć współdz. (MB)' 256 128 4096
    while :; do
        ancore_answer 'Wersja ONLYOFFICE' '10.0'
        if printf '%s\n' "$ANCORE_ANSWER" | LC_ALL=C grep -Eq '^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$'; then break; fi
        printf 'Podaj tag obrazu onlyoffice/documentserver, np. 10.0.\n'
    done
    ancore_append_service_field "$ANCORE_ANSWER"
}

ancore_setup_defaults() {
    ANCORE_DEFAULT_HOST=''
    ANCORE_DEFAULT_PORT=8080
    if [ -f "$ANCORE_ENV" ]; then
        ANCORE_DEFAULT_HOST=$(ancore_config_value ANCORE_HOST)
        ANCORE_DEFAULT_PORT=$(ancore_config_value ANCORE_HTTP_PORT)
        ancore_valid_ip "$ANCORE_DEFAULT_HOST" || ANCORE_DEFAULT_HOST=''
        ancore_valid_port "$ANCORE_DEFAULT_PORT" || ANCORE_DEFAULT_PORT=8080
    fi
}

ancore_collect_setup() {
    ANCORE_SETUP_MODE=$1
    ANCORE_DJANGO_KEY='' ANCORE_DB_PASS='' ANCORE_DB_ADMIN_PASS='' ANCORE_SERVICE_INPUT=''
    ANCORE_TERMINAL_STATE=''
    trap 'ancore_setup_cleanup' 0
    trap 'exit 130' INT
    trap 'exit 143' TERM
    trap 'exit 129' HUP
    ancore_select_env
    if [ "$ANCORE_SETUP_MODE" = --from-ui ]; then
        ancore_read_wizard
        ANCORE_ENV=$ANCORE_ORIGINAL_ENV
        return
    fi
    ancore_setup_defaults
    while :; do
        ancore_answer 'Adres IP serwera' "$ANCORE_DEFAULT_HOST"
        if ancore_valid_ip "$ANCORE_ANSWER"; then break; fi
        printf 'Podaj adres IPv4 serwera, np. 192.168.1.10, bez http:// i portu.\n'
    done
    ANCORE_INPUT_HOST=$ANCORE_ANSWER
    while :; do
        ancore_answer 'Port HTTP' "$ANCORE_DEFAULT_PORT"
        if ancore_valid_port "$ANCORE_ANSWER"; then break; fi
        printf 'Podaj port od 1 do 65535.\n'
    done
    ANCORE_INPUT_PORT=$ANCORE_ANSWER
    ANCORE_SKIP_ADMIN=0
    if ancore_existing_admin; then
        ANCORE_SKIP_ADMIN=1
        printf 'Administrator już istnieje. Zachowano jego konto i hasło.\n'
    fi
    ANCORE_ENV=$ANCORE_ORIGINAL_ENV
    if [ "$ANCORE_SKIP_ADMIN" = 1 ]; then return; fi

    printf '\nKonto administratora (do logowania służy adres e-mail).\n'
    while :; do
        ancore_answer 'E-mail administratora' ''
        case "$ANCORE_ANSWER" in
            *' '*|*'@'|@*) ;;
            *@*.*) ANCORE_ADMIN_EMAIL=$ANCORE_ANSWER; break ;;
        esac
        printf 'Podaj prawidłowy adres e-mail.\n'
    done
    while :; do
        ancore_answer 'Nazwa administratora' 'admin'
        case "$ANCORE_ANSWER" in
            *[![:alnum:]@.+_-]*) printf 'Użyj liter, cyfr lub znaków @ . + - _.\n'; continue ;;
        esac
        if [ "${#ANCORE_ANSWER}" -le 150 ]; then ANCORE_ADMIN_USERNAME=$ANCORE_ANSWER; break; fi
        printf 'Nazwa może mieć najwyżej 150 znaków.\n'
    done
    while :; do
        ancore_answer 'Imię administratora' ''
        if [ -n "$ANCORE_ANSWER" ] && [ "${#ANCORE_ANSWER}" -le 150 ]; then ANCORE_ADMIN_FIRST_NAME=$ANCORE_ANSWER; break; fi
        printf 'Podaj imię (do 150 znaków).\n'
    done
    while :; do
        ancore_answer 'Nazwisko administratora' ''
        if [ -n "$ANCORE_ANSWER" ] && [ "${#ANCORE_ANSWER}" -le 150 ]; then ANCORE_ADMIN_LAST_NAME=$ANCORE_ANSWER; break; fi
        printf 'Podaj nazwisko (do 150 znaków).\n'
    done
    printf 'Hasło: co najmniej 8 znaków; nie może być popularne ani podobne do danych konta.\n'
    while :; do
        ancore_read_password 'Hasło administratora'
        ANCORE_ADMIN_PASSWORD=$ANCORE_PASSWORD_INPUT
        unset ANCORE_PASSWORD_INPUT
        if [ "${#ANCORE_ADMIN_PASSWORD}" -lt 8 ]; then
            printf 'Hasło musi mieć co najmniej 8 znaków.\n'
            continue
        fi
        case "$ANCORE_ADMIN_PASSWORD" in
            *[!0-9]*) ;;
            *) printf 'Hasło nie może składać się wyłącznie z cyfr.\n'; continue ;;
        esac
        ancore_read_password 'Powtórz hasło'
        ANCORE_PASSWORD_CONFIRM=$ANCORE_PASSWORD_INPUT
        unset ANCORE_PASSWORD_INPUT
        if [ "$ANCORE_ADMIN_PASSWORD" = "$ANCORE_PASSWORD_CONFIRM" ]; then break; fi
        printf 'Hasła nie są takie same. Wpisz je ponownie.\n'
    done
    unset ANCORE_PASSWORD_CONFIRM
    ancore_collect_services
}

ancore_run_configurator() {
    docker run --rm -i --user "$(id -u):$(id -g)" -e PYTHONDONTWRITEBYTECODE=1 \
        --volume "$ANCORE_ROOT:$ANCORE_ROOT" --workdir "$ANCORE_ROOT" \
        python:3.14.8-slim-bookworm python deploy/cli/configure.py \
        "$ANCORE_INPUT_HOST" "$ANCORE_INPUT_PORT" "$@"
}

ancore_configure() {
    if [ -n "$ANCORE_SERVICE_INPUT" ]; then
        if [ "$ANCORE_NEW_CONFIG" = 1 ]; then
            set -- --services-stdin
        else
            set -- --runtime-stdin
        fi
        printf '%s' "$ANCORE_SERVICE_INPUT" | ancore_run_configurator "$@"
        unset ANCORE_SERVICE_INPUT
    elif [ "$ANCORE_NEW_CONFIG" = 1 ]; then
        printf '\n\n\n\n' | ancore_run_configurator --secrets-stdin
    else
        ancore_run_configurator </dev/null
    fi
}

# Docker build output can contain its own [n/m] lines. Keep wizard events
# distinct from logs and preserve the original headings for plain scripts.
ancore_install_step() {
    if [ "$ANCORE_SETUP_MODE" = --from-ui ]; then
        printf '\nANCORE_STEP=%s\n' "$1"
    elif [ -n "${2:-}" ]; then
        printf '\n%s\n' "$2"
    fi
}

ancore_finish_admin() {
    if [ "$ANCORE_SKIP_ADMIN" = 1 ]; then
        ancore_compose exec -T backend python manage.py ensure_admin --check-only
    else
        printf '%s\n' "$ANCORE_ADMIN_EMAIL" "$ANCORE_ADMIN_USERNAME" \
            "$ANCORE_ADMIN_FIRST_NAME" "$ANCORE_ADMIN_LAST_NAME" "$ANCORE_ADMIN_PASSWORD" |
            ancore_compose exec -T backend python manage.py ensure_admin --from-stdin
    fi
}
