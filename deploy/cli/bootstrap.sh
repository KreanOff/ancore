# The first screen needs to work before either Go or Bubble Tea is available.
# This file is sourced only for an interactive install.
ancore_bootstrap_screen() {
    ancore_banner_settings
    ANCORE_ACCENT=''
    ANCORE_DIM=''
    if [ -n "$ANCORE_LOGO_COLOR" ]; then
        ANCORE_ACCENT='\033[1;36m'
        ANCORE_DIM='\033[2m'
        case "$TERM" in *256color*) ANCORE_ACCENT='\033[1;38;5;32m' ;; esac
        case "${COLORTERM:-}" in truecolor|24bit) ANCORE_ACCENT='\033[1;38;2;24;152;206m' ;; esac
    fi

    printf '\033[2J\033[H'
    if [ "$ANCORE_BANNER_COLUMNS" -lt 32 ] || [ "$ANCORE_BANNER_ROWS" -lt 14 ]; then
        printf 'Powiększ okno do 32 × 14.'
        ANCORE_BAR_WIDTH=0
        return
    fi
    ANCORE_BAR_WIDTH=$((ANCORE_BANNER_COLUMNS - 10))
    if [ "$ANCORE_BAR_WIDTH" -gt 64 ]; then ANCORE_BAR_WIDTH=64; fi
    ANCORE_BAR_X=$(((ANCORE_BANNER_COLUMNS - ANCORE_BAR_WIDTH) / 2 + 1))
    ANCORE_LOGO_HEIGHT=1
    if [ "$ANCORE_BANNER_COLUMNS" -ge 106 ] && [ "$ANCORE_BANNER_ROWS" -ge 29 ]; then
        ANCORE_LOGO_HEIGHT=18
    elif [ "$ANCORE_BANNER_COLUMNS" -ge 78 ] && [ "$ANCORE_BANNER_ROWS" -ge 24 ]; then
        ANCORE_LOGO_HEIGHT=13
    fi
    ANCORE_TOP=$(((ANCORE_BANNER_ROWS - ANCORE_LOGO_HEIGHT - 11) / 2 + 1))
    printf '\033[%d;1H' "$ANCORE_TOP"
    case "$ANCORE_LOGO_HEIGHT" in
        18) ancore_banner_art wide "$(((ANCORE_BANNER_COLUMNS - 104) / 2))" ;;
        13) ancore_banner_art compact "$(((ANCORE_BANNER_COLUMNS - 76) / 2))" ;;
        *) printf '%*sANCORE  /  Instalator serwera\n' "$(((ANCORE_BANNER_COLUMNS - 29) / 2))" '' ;;
    esac
    ANCORE_BAR_Y=$((ANCORE_TOP + ANCORE_LOGO_HEIGHT + 5))
    # Drawing only the bar on subsequent ticks keeps SSH traffic small.
    awk -v x="$ANCORE_BAR_X" -v y="$ANCORE_BAR_Y" -v w="$ANCORE_BAR_WIDTH" '
        BEGIN {
            for (i = 0; i < w+4; i++) rule = rule "─"
            printf "\033[%d;%dHPrzygotowanie kreatora", y-4, x+int((w-22)/2)
            printf "\033[%d;%dH╭%s╮", y-3, x-3, rule
            for (i = -2; i <= 3; i++)
                printf "\033[%d;%dH│\033[%dG│", y+i, x-3, x+w+2
            printf "\033[%d;%dH╰%s╯", y+4, x-3, rule
            printf "\033[%d;%dHCtrl+C anuluj", y+5, x+int((w-13)/2)
        }'
}

ancore_bootstrap_step() {
    ANCORE_PHASE=$1
    ANCORE_LABEL=$2
    ANCORE_FRAME=0
    [ "$ANCORE_BAR_WIDTH" -gt 0 ] || return 0
    printf '\033[%d;%dHEtap %d z 4' "$((ANCORE_BAR_Y - 1))" "$ANCORE_BAR_X" "$ANCORE_PHASE"
    printf '\033[%d;%dH%*s\033[%dG%b%s%b' "$((ANCORE_BAR_Y + 2))" "$ANCORE_BAR_X" \
        "$ANCORE_BAR_WIDTH" '' "$ANCORE_BAR_X" "$ANCORE_ACCENT" "$ANCORE_LABEL" "$ANCORE_LOGO_RESET"
    ANCORE_DONE=$(((ANCORE_PHASE - 1) * ANCORE_BAR_WIDTH / 4))
    ANCORE_SPAN=$((ANCORE_PHASE * ANCORE_BAR_WIDTH / 4 - ANCORE_DONE - 1))
    printf '\033[%d;%dH%b' "$ANCORE_BAR_Y" "$ANCORE_BAR_X" "$ANCORE_ACCENT"
    awk -v n="$ANCORE_DONE" 'BEGIN { for (i=0; i<n; i++) printf "█" }'
    printf '▒%b%b' "$ANCORE_LOGO_RESET" "$ANCORE_DIM"
    awk -v n="$((ANCORE_BAR_WIDTH - ANCORE_DONE - 1))" 'BEGIN { for (i=0; i<n; i++) printf "░" }'
    printf '%b' "$ANCORE_LOGO_RESET"
    ANCORE_MARK_X=$((ANCORE_BAR_X + ANCORE_DONE))
}

ancore_bootstrap_tick() {
    if [ "$ANCORE_RESIZED" = 1 ]; then
        ANCORE_RESIZED=0
        ancore_bootstrap_screen
        ancore_bootstrap_step "$ANCORE_PHASE" "$ANCORE_LABEL"
    fi
    [ "$ANCORE_BAR_WIDTH" -gt 0 ] || return 0
    ANCORE_FRAME=$(((ANCORE_FRAME + 1) % (2 * ANCORE_SPAN)))
    ANCORE_OFFSET=$ANCORE_FRAME
    if [ "$ANCORE_OFFSET" -gt "$ANCORE_SPAN" ]; then ANCORE_OFFSET=$((2 * ANCORE_SPAN - ANCORE_OFFSET)); fi
    printf '\033[%d;%dH%b░%b' "$ANCORE_BAR_Y" "$ANCORE_MARK_X" "$ANCORE_DIM" "$ANCORE_LOGO_RESET"
    ANCORE_MARK_X=$((ANCORE_BAR_X + ANCORE_DONE + ANCORE_OFFSET))
    printf '\033[%dG%b▒%b' "$ANCORE_MARK_X" "$ANCORE_ACCENT" "$ANCORE_LOGO_RESET"
}

ancore_bootstrap_run() {
    "$@" </dev/null >/dev/null 2>&1 &
    ANCORE_CHILD=$!
    while kill -0 "$ANCORE_CHILD" 2>/dev/null; do
        ancore_bootstrap_tick
        sleep 0.12
    done
    ANCORE_STATUS=0
    wait "$ANCORE_CHILD" || ANCORE_STATUS=$?
    ANCORE_CHILD=''
    return "$ANCORE_STATUS"
}

ancore_bootstrap_close() {
    if [ -n "$ANCORE_CHILD" ]; then
        kill -TERM "$ANCORE_CHILD" 2>/dev/null || :
        wait "$ANCORE_CHILD" 2>/dev/null || :
    fi
    stty "$ANCORE_SAVED_TTY" <&4 2>/dev/null || :
    exec 4<&-
    printf '\033[?25h\033[?1049l'
    if [ "$1" -ne 0 ]; then
        case "$1" in
            129|130|143) printf '\n  Anulowano przygotowanie instalatora.\n' ;;
            *) printf '\n  %b✗ Błąd przygotowania kreatora%b\n  %s\n\n' "${ANCORE_LOGO_COLOR:-}" "${ANCORE_LOGO_RESET:-}" \
                   "${ANCORE_FAILURE:-Sprawdź dostęp do Dockera i uprawnienia do katalogu projektu.}" ;;
        esac
    fi
}

ancore_bootstrap_prepare() {
    ancore_bootstrap_step 1 'Sprawdzanie Dockera'
    ancore_require_docker </dev/null
    ANCORE_TUI_SOURCE="$ANCORE_ROOT/deploy/cli/tui"
    ANCORE_TUI_CACHE="$ANCORE_ROOT/.cache/installer"
    ANCORE_GO_IMAGE=golang:1.26.12-bookworm
    mkdir -p "$ANCORE_TUI_CACHE" || ancore_fail 'Brak dostępu do katalogu .cache/installer.'
    ancore_bootstrap_step 2 'Sprawdzanie Go'
    if command -v go >/dev/null 2>&1; then
        ancore_bootstrap_step 3 'Kompilacja kreatora'
        if ancore_bootstrap_run go -C "$ANCORE_TUI_SOURCE" build -mod=readonly -buildvcs=false -o "$ANCORE_TUI_CACHE/ancore" .; then
            return
        fi
    fi

    [ "$(uname -s)" = Linux ] ||
        ancore_fail 'Poza Linuksem kreator wymaga lokalnego Go 1.26 lub nowszego. Użyj sh ancore-install.sh --plain.'
    if ! docker image inspect "$ANCORE_GO_IMAGE" >/dev/null 2>&1; then
        # A failed local build can also need the container. Keep its progress.
        ancore_bootstrap_step "$ANCORE_PHASE" 'Pobieranie Go'
        ancore_bootstrap_run docker pull --quiet "$ANCORE_GO_IMAGE" ||
            ancore_fail 'Nie udało się pobrać obrazu Go. Sprawdź połączenie z Docker Hub lub użyj sh ancore-install.sh --plain.'
    fi
    ancore_bootstrap_step 3 'Kompilacja kreatora'
    ancore_bootstrap_run docker run --rm --user "$(id -u):$(id -g)" \
        --volume "$ANCORE_TUI_SOURCE:/src:ro" --workdir /src \
        --volume "$ANCORE_TUI_CACHE:/out" -e GOPATH=/out/go -e GOCACHE=/out/cache -e CGO_ENABLED=0 \
        "$ANCORE_GO_IMAGE" go build -mod=readonly -buildvcs=false -o /out/ancore . ||
        ancore_fail 'Nie udało się zbudować kreatora. Sprawdź sieć i uprawnienia do .cache/installer lub użyj sh ancore-install.sh --plain.'
}

ancore_launch_wizard() {
    ANCORE_CHILD=''
    ANCORE_FAILURE=''
    ANCORE_RESIZED=0
    ANCORE_SAVED_TTY=$(stty -g) || ancore_fail 'Nie można odczytać ustawień terminala.'
    # An EXIT trap can run with stdin still redirected to /dev/null by Docker checks.
    exec 4<&0
    trap 'ancore_bootstrap_close "$?"' 0
    trap 'exit 130' INT
    trap 'exit 143' TERM
    trap 'exit 129' HUP
    trap 'ANCORE_RESIZED=1' WINCH
    stty -echo
    printf '\033[?1049h\033[?25l'
    ancore_bootstrap_screen
    ancore_bootstrap_prepare 2>/dev/null
    ancore_bootstrap_step 4 'Sprawdzanie konta'
    ancore_select_env
    ancore_setup_defaults
    ANCORE_SKIP_ADMIN=0
    if ancore_existing_admin; then ANCORE_SKIP_ADMIN=1; fi
    set -- "$ANCORE_DEFAULT_HOST" "$ANCORE_DEFAULT_PORT" "$ANCORE_SKIP_ADMIN" "$ANCORE_NEW_CONFIG"
    if [ "$ANCORE_NEW_CONFIG" = 0 ]; then
        # Only non-secret defaults go to the form. Never source the env file.
        for key in DJANGO_PORT WEB_WORKERS WEB_THREADS POSTGRES_DB POSTGRES_PORT POSTGRES_USER \
            POSTGRES_ADMIN_USER ONLYOFFICE_CALLBACK_PORT ONLYOFFICE_SHM_MB; do
            set -- "$@" "$(ancore_config_value "$key")"
        done
        # A blank tag preserves a custom image or a reference pinned by digest.
        ANCORE_IMAGE=$(ancore_config_value ONLYOFFICE_IMAGE)
        ANCORE_TAG=''
        case "$ANCORE_IMAGE" in
            *@*) ;;
            onlyoffice/documentserver:*) ANCORE_TAG=${ANCORE_IMAGE#onlyoffice/documentserver:} ;;
        esac
        set -- "$@" "$ANCORE_TAG"
    fi
    ancore_bootstrap_close 0
    trap - 0 INT TERM HUP WINCH
    exec "$ANCORE_TUI_CACHE/ancore" "$@"
}
