# POSIX sh setup, shared by the terminal wizard and the plain installer.

# Pregenerated from static/img/logo.png; no graphics tools are needed on the server.
# Unicode quadrants retain the mark's diagonal cuts and rounded ends.
ancore_banner() {
    ANCORE_LOGO_COLOR=''
    ANCORE_LOGO_RESET=''
    if [ -t 1 ] && [ "${TERM:-dumb}" != dumb ] && [ -z "${NO_COLOR:-}" ]; then
        case "${COLORTERM:-}" in
            truecolor|24bit) ANCORE_LOGO_COLOR='\033[38;2;255;46;46m' ;;
            *)
                case "$TERM" in
                    *256color*) ANCORE_LOGO_COLOR='\033[38;5;196m' ;;
                    *) ANCORE_LOGO_COLOR='\033[91m' ;;
                esac ;;
        esac
        ANCORE_LOGO_RESET='\033[0m'
    fi

    ANCORE_BANNER_COLUMNS=${COLUMNS:-80}
    if [ -t 1 ]; then
        # Preserve the terminal descriptor before $() captures stdout in a pipe.
        { ANCORE_TERMINAL_SIZE=$(stty size <&3 2>/dev/null) || ANCORE_TERMINAL_SIZE=''; } 3<&1
        ANCORE_MEASURED_COLUMNS=${ANCORE_TERMINAL_SIZE##* }
        case "$ANCORE_MEASURED_COLUMNS" in
            [1-9]|[1-9][0-9]|[1-9][0-9][0-9]) ANCORE_BANNER_COLUMNS=$ANCORE_MEASURED_COLUMNS ;;
        esac
    fi
    case "$ANCORE_BANNER_COLUMNS" in
        [0-9]|[0-9][0-9]|[0-9][0-9][0-9]) ;;
        *) ANCORE_BANNER_COLUMNS=80 ;;
    esac
    if [ "$ANCORE_BANNER_COLUMNS" -lt 78 ]; then
        printf '\n  ANCORE · Instalator serwera\n\n'
        return
    fi
    ANCORE_BANNER_VARIANT=compact
    if [ "$ANCORE_BANNER_COLUMNS" -ge 106 ]; then ANCORE_BANNER_VARIANT=wide; fi

    printf '\n'
    # The word uses the terminal's foreground, readable on light and dark themes.
    while IFS='|' read -r ANCORE_LOGO_LINE ANCORE_WORD_LINE; do
        printf '  %b%s%b    %s\n' "$ANCORE_LOGO_COLOR" "$ANCORE_LOGO_LINE" \
            "$ANCORE_LOGO_RESET" "$ANCORE_WORD_LINE"
    done < "$ANCORE_ROOT/deploy/cli/tui/$ANCORE_BANNER_VARIANT.txt"
    printf '\n'
}

ancore_launch_wizard() {
    ANCORE_TUI_SOURCE="$ANCORE_ROOT/deploy/cli/tui"
    ANCORE_TUI_CACHE="$ANCORE_ROOT/.cache/installer"
    mkdir -p "$ANCORE_TUI_CACHE"
    printf 'Przygotowanie kreatora instalacji Ancore…\n'
    # Only the compiler runs in Docker. The wizard needs the host terminal,
    # not a Docker socket mounted in another container.
    if ! command -v go >/dev/null 2>&1 ||
        ! (cd "$ANCORE_TUI_SOURCE" && go build -mod=readonly -buildvcs=false -o "$ANCORE_TUI_CACHE/ancore" .); then
        [ "$(uname -s)" = Linux ] ||
            ancore_fail 'Poza Linuksem kreator wymaga lokalnego Go 1.26 lub nowszego. Użyj sh ancore-install.sh --plain.'
        printf 'Kompilacja kreatora w kontenerze Go…\n'
        docker run --rm --user "$(id -u):$(id -g)" \
            --volume "$ANCORE_TUI_SOURCE:/src:ro" --workdir /src \
            --volume "$ANCORE_TUI_CACHE:/out" -e GOPATH=/out/go -e GOCACHE=/out/cache -e CGO_ENABLED=0 \
            golang:1.26.12-bookworm go build -mod=readonly -buildvcs=false -o /out/ancore . ||
            ancore_fail 'Nie udało się zbudować kreatora. Sprawdź Dockera lub użyj sh ancore-install.sh --plain.'
    fi
    ANCORE_SKIP_ADMIN=0
    if ancore_existing_admin; then ANCORE_SKIP_ADMIN=1; fi
    exec "$ANCORE_TUI_CACHE/ancore" "$ANCORE_DEFAULT_HOST" "$ANCORE_DEFAULT_PORT" "$ANCORE_SKIP_ADMIN"
}

# The wizard has already validated each answer. Read its fixed payload once:
# retrying a prompt here could shift a password into a non-secret field.
ancore_read_wizard() {
    IFS= read -r ANCORE_INPUT_HOST && IFS= read -r ANCORE_INPUT_PORT &&
        ancore_valid_ip "$ANCORE_INPUT_HOST" && ancore_valid_port "$ANCORE_INPUT_PORT" ||
        ancore_fail 'Nieprawidłowy adres lub port z kreatora.'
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

ancore_collect_setup() {
    ANCORE_SETUP_MODE=$1
    # Unset inherited/exported values so credentials stay shell-local.
    unset ANCORE_ADMIN_EMAIL ANCORE_ADMIN_USERNAME ANCORE_ADMIN_FIRST_NAME ANCORE_ADMIN_LAST_NAME
    unset ANCORE_ADMIN_PASSWORD ANCORE_PASSWORD_CONFIRM ANCORE_PASSWORD_INPUT
    ANCORE_TERMINAL_STATE=''
    trap 'ancore_setup_cleanup' 0
    trap 'exit 130' INT
    trap 'exit 143' TERM
    trap 'exit 129' HUP
    ANCORE_ORIGINAL_ENV=$ANCORE_ENV
    if [ ! -f "$ANCORE_ENV" ] && [ -f "$ANCORE_ROOT/deploy/.env.production" ]; then
        ANCORE_ENV="$ANCORE_ROOT/deploy/.env.production"
    fi
    if [ "$ANCORE_SETUP_MODE" = --from-ui ]; then
        ancore_read_wizard
        ANCORE_ENV=$ANCORE_ORIGINAL_ENV
        return
    fi
    ANCORE_DEFAULT_HOST=''
    ANCORE_DEFAULT_PORT=8080
    if [ -f "$ANCORE_ENV" ]; then
        ANCORE_DEFAULT_HOST=$(ancore_config_value ANCORE_HOST)
        ANCORE_DEFAULT_PORT=$(ancore_config_value ANCORE_HTTP_PORT)
        ancore_valid_ip "$ANCORE_DEFAULT_HOST" || ANCORE_DEFAULT_HOST=''
        ancore_valid_port "$ANCORE_DEFAULT_PORT" || ANCORE_DEFAULT_PORT=8080
    fi
    if [ "$ANCORE_SETUP_MODE" != --plain ] && [ -t 0 ] && [ -t 1 ] && [ "${TERM:-dumb}" != dumb ]; then
        ancore_launch_wizard
    fi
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
