# The first screen needs to work before either Go or Bubble Tea is available.
# Shared by the interactive installer, updater and admin panel.
ancore_bootstrap_screen() {
    ancore_banner_settings
    printf '%b%b\033[2J\033[H' "$ANCORE_BASE" "$ANCORE_TEXT"
    if [ "$ANCORE_BANNER_COLUMNS" -lt 32 ] || [ "$ANCORE_BANNER_ROWS" -lt 14 ]; then
        printf 'Powiększ okno do 32 × 14.'
        ANCORE_BAR_WIDTH=0
        return
    fi

    # Match the wizard's panel width and reserve a blank row below the art.
    ANCORE_PANEL=$((ANCORE_BANNER_COLUMNS - 4))
    if [ "$ANCORE_BANNER_COLUMNS" -ge 106 ]; then
        ANCORE_PANEL=104
    elif [ "$ANCORE_BANNER_COLUMNS" -ge 78 ]; then
        ANCORE_PANEL=76
    fi
    ANCORE_LOGO_HEIGHT=0
    if [ "$ANCORE_PANEL" -eq 104 ] && [ "$ANCORE_BANNER_ROWS" -ge 20 ]; then
        ANCORE_LOGO_HEIGHT=11
    elif [ "$ANCORE_PANEL" -ge 76 ] && [ "$ANCORE_BANNER_ROWS" -ge 17 ]; then
        ANCORE_LOGO_HEIGHT=8
    fi
    ANCORE_TOP=$(((ANCORE_BANNER_ROWS - ANCORE_LOGO_HEIGHT - 9) / 2 + 1))
    ANCORE_LEFT=$(((ANCORE_BANNER_COLUMNS - ANCORE_PANEL) / 2))
    ANCORE_BAR_WIDTH=$((ANCORE_PANEL - 6))
    ANCORE_BAR_X=$((ANCORE_LEFT + 4))
    ANCORE_BAR_Y=$((ANCORE_TOP + ANCORE_LOGO_HEIGHT + 5))
    printf '\033[%d;1H' "$ANCORE_TOP"
    case "$ANCORE_LOGO_HEIGHT" in
        11) ancore_banner_art wide "$ANCORE_LEFT" "$ANCORE_TEXT" ;;
        8) ancore_banner_art compact "$(((ANCORE_BANNER_COLUMNS - 76) / 2))" "$ANCORE_TEXT" ;;
    esac

    printf '\033[%d;%dH%b' "$((ANCORE_BAR_Y - 5))" "$((ANCORE_LEFT + 1))" "$ANCORE_LIME"
    if [ "$ANCORE_LOGO_HEIGHT" -gt 0 ]; then
        printf '╱╱╱╱╱╱  %b%s  %b' "$ANCORE_TEXT" "$ANCORE_CAPTION" "$ANCORE_RULE"
        awk -v n="$((ANCORE_PANEL - 28 - ${#ANCORE_CAPTION}))" 'BEGIN { for (i=0; i<n; i++) printf "─" }'
        printf '  %b▎▌▏▊▏▍▎▏▌▊▏▌▏▎▊▌' "$ANCORE_MUTED"
    else
        printf 'ANCORE%b / %s' "$ANCORE_MUTED" "$ANCORE_SHORT_CAPTION"
    fi

    printf '%b' "$ANCORE_CARD"
    awk -v x="$((ANCORE_LEFT + 1))" -v y="$ANCORE_BAR_Y" -v w="$ANCORE_PANEL" '
        BEGIN {
            for (i=-3; i<=1; i++) printf "\033[%d;%dH%*s", y+i, x, w, ""
        }'
    ANCORE_PREPARING='Przygotowanie kreatora'
    if [ "$ANCORE_ACTION" = control ]; then ANCORE_PREPARING='Przygotowanie panelu'; fi
    printf '\033[%d;%dH%b %s %b' "$((ANCORE_BAR_Y - 3))" \
        "$((ANCORE_LEFT + 1))" "$ANCORE_TAB" "$ANCORE_PREPARING" "$ANCORE_RESET"
    printf '\033[%d;%dH%b%bCtrl+C%b anuluj' "$((ANCORE_BAR_Y + 3))" "$((ANCORE_LEFT + 1))" \
        "$ANCORE_BASE" "$ANCORE_LIME" "$ANCORE_MUTED"
}

ancore_bootstrap_step() {
    ANCORE_PHASE=$1
    ANCORE_LABEL=$2
    ANCORE_FRAME=0
    [ "$ANCORE_BAR_WIDTH" -gt 0 ] || return 0
    ANCORE_COUNT_Y=$((ANCORE_BAR_Y - 3))
    if [ "$ANCORE_PANEL" -lt 38 ]; then ANCORE_COUNT_Y=$((ANCORE_COUNT_Y + 1)); fi
    printf '%b%b\033[%d;%dHEtap %d z 4' "$ANCORE_CARD" "$ANCORE_MUTED" \
        "$ANCORE_COUNT_Y" "$((ANCORE_BAR_X + ANCORE_BAR_WIDTH - 10))" "$ANCORE_PHASE"
    printf '\033[%d;%dH%*s\033[%dG%b› %b%s' "$((ANCORE_BAR_Y - 1))" "$ANCORE_BAR_X" \
        "$ANCORE_BAR_WIDTH" '' "$ANCORE_BAR_X" "$ANCORE_LIME" "$ANCORE_TEXT" "$ANCORE_LABEL"
    ANCORE_DONE=$(((ANCORE_PHASE - 1) * ANCORE_BAR_WIDTH / 4))
    ANCORE_SPAN=$((ANCORE_PHASE * ANCORE_BAR_WIDTH / 4 - ANCORE_DONE - 1))
    printf '\033[%d;%dH%b' "$ANCORE_BAR_Y" "$ANCORE_BAR_X" "$ANCORE_LIME"
    awk -v n="$ANCORE_DONE" 'BEGIN { for (i=0; i<n; i++) printf "█" }'
    printf '▒%b' "$ANCORE_RULE"
    awk -v n="$((ANCORE_BAR_WIDTH - ANCORE_DONE - 1))" 'BEGIN { for (i=0; i<n; i++) printf "░" }'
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
    # Only redraw the two changed cells over SSH.
    printf '\033[%d;%dH%b░' "$ANCORE_BAR_Y" "$ANCORE_MARK_X" "$ANCORE_RULE"
    ANCORE_MARK_X=$((ANCORE_BAR_X + ANCORE_DONE + ANCORE_OFFSET))
    printf '\033[%dG%b▒' "$ANCORE_MARK_X" "$ANCORE_LIME"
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
    printf '%b\033[?25h\033[?1049l' "${ANCORE_RESET:-}"
    if [ "$1" -ne 0 ]; then
        case "$1" in
            129|130|143)
                if [ "$ANCORE_ACTION" = update ]; then
                    printf '\n  Anulowano aktualizację.\n'
                elif [ "$ANCORE_ACTION" = control ]; then
                    printf '\n  Anulowano otwieranie panelu.\n'
                else
                    printf '\n  Anulowano przygotowanie instalatora.\n'
                fi ;;
            *) printf '\n  %b✗ Błąd przygotowania kreatora%b\n  %s\n\n' "${ANCORE_ERROR:-}" "${ANCORE_RESET:-}" \
                   "${ANCORE_FAILURE:-Sprawdź dostęp do Dockera i uprawnienia do katalogu projektu.}" ;;
        esac
    fi
}

ancore_bootstrap_prepare() {
    if [ "$ANCORE_ACTION" = update ]; then
        ancore_bootstrap_step 1 'Przygotowanie ekranu'
    else
        ancore_bootstrap_step 1 'Sprawdzanie Dockera'
        ancore_require_docker </dev/null
    fi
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
        ancore_fail "Poza Linuksem kreator wymaga lokalnego Go 1.26 lub nowszego. Użyj $ANCORE_PLAIN_COMMAND."
    if [ "$ANCORE_ACTION" = update ]; then ancore_require_docker </dev/null; fi
    if ! docker image inspect "$ANCORE_GO_IMAGE" >/dev/null 2>&1; then
        # A failed local build can also need the container. Keep its progress.
        ancore_bootstrap_step "$ANCORE_PHASE" 'Pobieranie Go'
        ancore_bootstrap_run docker pull --quiet "$ANCORE_GO_IMAGE" ||
            ancore_fail "Nie udało się pobrać obrazu Go. Sprawdź połączenie z Docker Hub lub użyj $ANCORE_PLAIN_COMMAND."
    fi
    ancore_bootstrap_step 3 'Kompilacja kreatora'
    ancore_bootstrap_run docker run --rm --user "$(id -u):$(id -g)" \
        --volume "$ANCORE_TUI_SOURCE:/src:ro" --workdir /src \
        --volume "$ANCORE_TUI_CACHE:/out" -e GOPATH=/out/go -e GOCACHE=/out/cache -e CGO_ENABLED=0 \
        "$ANCORE_GO_IMAGE" go build -mod=readonly -buildvcs=false -o /out/ancore . ||
        ancore_fail "Nie udało się zbudować kreatora. Sprawdź sieć i uprawnienia do .cache/installer lub użyj $ANCORE_PLAIN_COMMAND."
}

ancore_launch_wizard() {
    ANCORE_CAPTION='INSTALATOR SERWERA'
    ANCORE_SHORT_CAPTION='Instalator serwera'
    ANCORE_PLAIN_COMMAND='sh ancore-install.sh install --plain'
    if [ "$ANCORE_ACTION" = update ]; then
        ANCORE_CAPTION='AKTUALIZACJA SERWERA'
        ANCORE_SHORT_CAPTION='Aktualizacja'
        ANCORE_PLAIN_COMMAND='sh ancore-install.sh control update --plain'
        case "${1:-}" in
            --local) ANCORE_PLAIN_COMMAND="$ANCORE_PLAIN_COMMAND --local" ;;
            ?*) ANCORE_PLAIN_COMMAND="$ANCORE_PLAIN_COMMAND URL [GAŁĄŹ]" ;;
        esac
    elif [ "$ANCORE_ACTION" = control ]; then
        ANCORE_CAPTION='PANEL ADMINISTRACYJNY'
        ANCORE_SHORT_CAPTION='Administracja'
        ANCORE_PLAIN_COMMAND='sh ancore-install.sh control --plain'
    fi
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
    if [ "$ANCORE_ACTION" = update ]; then
        ancore_bootstrap_step 4 'Otwieranie kreatora'
        ancore_bootstrap_finish update "$ANCORE_UPDATE_DEFAULT_URL" "$@"
    elif [ "$ANCORE_ACTION" = control ]; then
        ancore_bootstrap_step 4 'Otwieranie panelu'
        ancore_bootstrap_finish control
    fi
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
    ancore_bootstrap_finish "$@"
}

ancore_bootstrap_finish() {
    ancore_bootstrap_close 0
    trap - 0 INT TERM HUP WINCH
    exec "$ANCORE_TUI_CACHE/ancore" "$@"
}
