#!/bin/sh
# One entry point for setup, server maintenance and administration.
set +ax
set -eu
umask 077
ANCORE_ROOT=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd -P)
ANCORE_ENV="$ANCORE_ROOT/deploy/.env"
. "$ANCORE_ROOT/deploy/cli/runtime.sh"
cd "$ANCORE_ROOT"

# Keep the public commands separate from the operations selected in the panel.
ancore_main() {
    # Route both legacy rebuild requests through the same update-mode check.
    if [ "$#" -eq 3 ] && [ "$1" = admin ] && [ "$2" = update ] && [ "$3" = --local ]; then
        shift
    fi
    case "${1:-}" in
        ''|--help|-h) ancore_help ;;
        install) ancore_run "$@" ;;
        control)
            shift
            case "${1:-}" in
                --help|-h) ancore_help ;;
                update|start|stop|restart|status|logs) ancore_run "$@" ;;
                --from-ui) ancore_run control "$@" ;;
                ''|--plain)
                    [ "$#" -le 1 ] || ancore_fail 'Użyj: sh ancore-install.sh control [--plain].'
                    if [ "$#" -eq 0 ] && ancore_interactive; then
                        ANCORE_ACTION=control
                        . "$ANCORE_ROOT/deploy/cli/setup.sh"
                        . "$ANCORE_ROOT/deploy/cli/bootstrap.sh"
                        ancore_launch_wizard
                    fi
                    ancore_admin_menu ;;
                *) ancore_fail 'Nieznana operacja. Otwórz panel przez sh ancore-install.sh control.' ;;
            esac ;;
        update)
            if [ "$#" -eq 2 ] && [ "$2" = --local ]; then
                case "${ANCORE_UPDATE_MODE:-}" in
                    ui|plain) ancore_run update --local; return ;;
                esac
                ancore_fail 'Aby przebudować usługi lokalnie, uruchom sh ancore-install.sh control update --local'
            fi
            ancore_fail 'Uruchom sh ancore-install.sh control i wybierz Usługi → Aktualizacja z GitHub.' ;;
        *) ancore_fail 'Nieznane polecenie. Użyj sh ancore-install.sh install lub sh ancore-install.sh control.' ;;
    esac
}

# Parse the complete function before a Git update can replace this script.
ancore_run() {
    ANCORE_ACTION=$1
    shift
    if [ "$ANCORE_ACTION" = update ]; then
        . "$ANCORE_ROOT/deploy/cli/update.sh"
        case "${1:-}" in
            --help|-h) ancore_help; return ;;
            --plain) export ANCORE_UPDATE_MODE=plain; shift ;;
            --from-ui)
                [ ! -t 0 ] || ancore_fail 'Uruchom aktualizację w panelu sh ancore-install.sh control.'
                # Only the updater writes events on fd 3. Git and Docker logs
                # stay off the terminal, also after exec into the new checkout.
                exec 3>&1 >/dev/null
                export ANCORE_UPDATE_MODE=ui
                shift ;;
        esac
        ANCORE_UPDATE_LOCAL=0
        if [ "${1:-}" = --local ]; then
            [ "$#" -eq 1 ] || ancore_fail 'Użyj: sh ancore-install.sh control update --local.'
            ANCORE_UPDATE_LOCAL=1
        else
            [ "$#" -le 2 ] || ancore_fail 'Użyj: sh ancore-install.sh control update [URL [GAŁĄŹ]].'
            if [ "$#" -gt 0 ]; then ancore_update_url "$1"; fi
            if [ "$#" -eq 2 ]; then
                [ -n "$2" ] || ancore_fail 'Nazwa gałęzi nie może być pusta.'
            fi
        fi
        if [ -z "${ANCORE_UPDATE_MODE:-}" ] && ancore_interactive; then
            . "$ANCORE_ROOT/deploy/cli/setup.sh"
            . "$ANCORE_ROOT/deploy/cli/bootstrap.sh"
            ancore_launch_wizard "$@"
        fi
        if [ "$#" -eq 0 ]; then
            if [ "${ANCORE_UPDATE_MODE:-}" = ui ]; then
                IFS= read -r ANCORE_UPDATE_INPUT || ancore_fail 'Brak adresu repozytorium.'
                ancore_update_url "$ANCORE_UPDATE_INPUT"
            else
                ancore_prompt_update_url
            fi
        fi
        ancore_update_event STEP check
    elif [ "$ANCORE_ACTION" = install ]; then
        [ "$#" -le 1 ] || ancore_fail 'Użyj: sh ancore-install.sh install [--plain].'
        . "$ANCORE_ROOT/deploy/cli/setup.sh"
        case "${1:-}" in
            --help|-h) ancore_help; return ;;
            --from-ui) [ ! -t 0 ] || ancore_fail 'Uruchom kreator przez sh ancore-install.sh install.' ;;
            ''|--plain)
                if [ "$#" -eq 0 ] && ancore_interactive; then
                    . "$ANCORE_ROOT/deploy/cli/bootstrap.sh"
                    ancore_launch_wizard
                fi
                ancore_banner ;;
            *) ancore_fail 'Użyj: sh ancore-install.sh install [--plain].' ;;
        esac
    elif [ "$ANCORE_ACTION" = control ]; then
        [ ! -t 0 ] && [ "$#" -le 2 ] || ancore_fail 'Uruchom panel przez sh ancore-install.sh control.'
        if [ "$#" -eq 2 ]; then
            case "$2" in
                info|debug-on|debug-off|domains) ;;
                *) ancore_fail 'Nieznane polecenie panelu.' ;;
            esac
        fi
    elif [ "$ANCORE_ACTION" = logs ]; then
        [ "$#" -le 1 ] || ancore_fail 'Użyj: sh ancore-install.sh control logs [web|backend|storage|postgres|onlyoffice].'
        case "${1:-}" in
            '') set -- ;;
            web|backend|storage|postgres|onlyoffice) ;;
            *) ancore_fail 'Nieznana usługa.' ;;
        esac
    else
        [ "$#" -eq 0 ] || ancore_fail 'To polecenie nie przyjmuje opcji. Użyj sh ancore-install.sh --help.'
    fi
    ancore_require_docker </dev/null
    case "$ANCORE_ACTION" in
        install)
            ancore_collect_setup "${1:-}"
            ancore_install_step 1 '[1/3] Przygotowanie konfiguracji instalacji...'
            ancore_configure ;;
    esac
    ancore_load_config
    # Stopping our own diagnostics only needs the project name and Docker.
    # It must still work when the Compose file no longer validates.
    if [ "$ANCORE_ACTION" = control ] && [ "${2:-}" = debug-off ]; then
        . "$ANCORE_ROOT/deploy/cli/debug.sh"
        ancore_debug off
        return
    fi
    ancore_compose config --quiet </dev/null
    if [ "$ANCORE_ACTION" = update ] && [ "$ANCORE_UPDATE_LOCAL" -eq 0 ]; then
        ancore_update_sources "${2:-}"
    fi
    case "$ANCORE_ACTION" in
        install|update|stop|restart)
            . "$ANCORE_ROOT/deploy/cli/debug.sh"
            ancore_debug stop >/dev/null || ancore_fail 'Nie można potwierdzić wyłączenia trybu DEBUG. Sprawdź Docker.' ;;
    esac
    case "$ANCORE_ACTION" in
        install)
            ancore_install_step 2 '[2/3] Instalacja i uruchomienie usług...'
            ancore_build
            ancore_install_step 3
            ancore_start
            ancore_install_step 4 '[3/3] Przygotowanie administratora...'
            if ! ancore_finish_admin; then
                ancore_fail 'Tworzenie administratora Django nie powiodło się. Ponów: sh ancore-install.sh control'
            fi
            ancore_show_ready ;;
        update)
            ancore_update_event STEP build
            ancore_build
            ancore_update_event STEP start
            ancore_start
            ancore_show_ready ;;
        start) ancore_start; ancore_show_ready ;;
        stop) ancore_compose stop ;;
        restart) ancore_compose stop; ancore_start; ancore_show_ready ;;
        status) ancore_compose ps -a ;;
        logs) ancore_compose logs --tail=100 --follow "$@" ;;
        createsuperuser) ancore_compose exec backend python manage.py createsuperuser ;;
        domains) ancore_plain_domains ;;
        control)
            . "$ANCORE_ROOT/deploy/cli/debug.sh"
            case "${2:-}" in
                info) ancore_admin_info ;;
                domains) ancore_save_domains ;;
                debug-on) ancore_debug on ;;
                '') ancore_compose exec -T backend python manage.py server_admin ;;
            esac ;;
    esac
}

ancore_main "$@"
