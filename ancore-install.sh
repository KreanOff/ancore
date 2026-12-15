#!/bin/sh
# One entry point for HTTP setup and the first Django administrator.
set +ax
set -eu
umask 077
ANCORE_ROOT=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd -P)
ANCORE_ENV="$ANCORE_ROOT/deploy/.env"
. "$ANCORE_ROOT/deploy/cli/runtime.sh"
cd "$ANCORE_ROOT"

# Parse the complete function before a Git update can replace this script.
ancore_main() {
    if [ "${1:-}" = --plain ]; then set -- install "$@"; fi
    ANCORE_ACTION=${1:-install}
    if [ "$#" -gt 0 ]; then shift; fi
    case "$ANCORE_ACTION" in
        help|--help|-h) ancore_help; exit 0 ;;
        install|setup|update|start|stop|restart|status|logs|admin) ;;
        *) ancore_fail 'Nieznane polecenie. Użyj sh ancore-install.sh --help.' ;;
    esac
    if [ "${1:-}" = --help ] || [ "${1:-}" = -h ]; then ancore_help; exit 0; fi
    if [ "$ANCORE_ACTION" = update ]; then
        ANCORE_UPDATE_LOCAL=0
        if [ "${1:-}" = --local ]; then
            [ "$#" -eq 1 ] || ancore_fail 'Użyj: sh ancore-install.sh update --local.'
            ANCORE_UPDATE_LOCAL=1
        else
            [ "$#" -le 2 ] || ancore_fail 'Użyj: sh ancore-install.sh update [URL [GAŁĄŹ]].'
            . "$ANCORE_ROOT/deploy/cli/update.sh"
            if [ "$#" -eq 0 ]; then
                ancore_prompt_update_url
                set -- "$ANCORE_UPDATE_URL"
            else
                ancore_update_url "$1"
            fi
            if [ "$#" -eq 2 ]; then
                [ -n "$2" ] || ancore_fail 'Nazwa gałęzi nie może być pusta.'
            fi
        fi
    elif [ "$ANCORE_ACTION" = install ] || [ "$ANCORE_ACTION" = setup ]; then
        [ "$#" -le 1 ] || ancore_fail 'Użyj: sh ancore-install.sh install [--plain].'
        . "$ANCORE_ROOT/deploy/cli/setup.sh"
        case "${1:-}" in
            --from-ui) [ ! -t 0 ] || ancore_fail 'Uruchom kreator przez sh ancore-install.sh.' ;;
            ''|--plain)
                if [ "$#" -eq 0 ] && [ -t 0 ] && [ -t 1 ] && [ "${TERM:-dumb}" != dumb ]; then
                    . "$ANCORE_ROOT/deploy/cli/bootstrap.sh"
                    ancore_launch_wizard
                fi
                ancore_banner ;;
            *) ancore_fail 'Użyj: sh ancore-install.sh install [--plain].' ;;
        esac
    elif [ "$ANCORE_ACTION" = logs ]; then
        [ "$#" -le 1 ] || ancore_fail 'Użyj: sh ancore-install.sh logs [web|backend|storage|postgres|onlyoffice].'
        case "${1:-}" in ''|web|backend|storage|postgres|onlyoffice) ;; *) ancore_fail 'Nieznana usługa.' ;; esac
    else
        [ "$#" -eq 0 ] || ancore_fail 'To polecenie nie przyjmuje opcji. Użyj sh ancore-install.sh --help.'
    fi
    ancore_require_docker </dev/null
    case "$ANCORE_ACTION" in
        install|setup)
            ancore_collect_setup "${1:-}"
            ancore_install_step 1 '[1/3] Przygotowanie konfiguracji instalacji...'
            docker run --rm --user "$(id -u):$(id -g)" -e PYTHONDONTWRITEBYTECODE=1 \
                --volume "$ANCORE_ROOT:$ANCORE_ROOT" --workdir "$ANCORE_ROOT" \
                python:3.14.8-slim-bookworm python deploy/cli/configure.py \
                "$ANCORE_INPUT_HOST" "$ANCORE_INPUT_PORT" ;;
    esac
    ancore_load_config
    ancore_compose config --quiet
    if [ "$ANCORE_ACTION" = update ] && [ "$ANCORE_UPDATE_LOCAL" -eq 0 ]; then
        ancore_update_sources "${2:-}"
    fi
    case "$ANCORE_ACTION" in
        install|setup)
            ancore_install_step 2 '[2/3] Instalacja i uruchomienie usług...'
            ancore_build
            ancore_install_step 3
            ancore_start
            ancore_install_step 4 '[3/3] Przygotowanie administratora...'
            if ! ancore_finish_admin; then
                ancore_fail 'Tworzenie administratora Django nie powiodło się. Ponów: sh ancore-install.sh admin'
            fi
            ancore_show_ready ;;
        update) ancore_build; ancore_start; ancore_show_ready ;;
        start) ancore_start; ancore_show_ready ;;
        stop) ancore_compose stop ;;
        restart) ancore_compose stop; ancore_start; ancore_show_ready ;;
        status) ancore_compose ps -a ;;
        logs) ancore_compose logs --tail=100 --follow "$@" ;;
        admin) ancore_compose exec backend python manage.py createsuperuser ;;
    esac
}

ancore_main "$@"
