# Private Django diagnostics. The public backend keeps its production settings.
# Source after runtime.sh and call after ancore_load_config.

ancore_debug_find() {
    # Match the exact name and labels, then act only on the immutable ID.
    # A missing container is normal. A failed Docker query is not.
    ANCORE_DEBUG_ID=$(docker ps -aq --no-trunc \
        --filter "name=^/$ANCORE_DEBUG_NAME$" \
        --filter "label=io.ancore.debug=$ANCORE_PROJECT_NAME" \
        --filter "label=com.docker.compose.project=$ANCORE_PROJECT_NAME" \
        --filter 'label=com.docker.compose.service=backend' \
        --filter 'label=com.docker.compose.oneoff=True' "$@") || return 1
    case "$ANCORE_DEBUG_ID" in
        '') return 0 ;;
        *[!0-9a-f]*) return 1 ;;
    esac
    [ "${#ANCORE_DEBUG_ID}" -eq 64 ]
}

ancore_debug_remove() {
    if [ -n "$ANCORE_DEBUG_ID" ]; then
        docker rm -f "$ANCORE_DEBUG_ID" >/dev/null
    fi
}

ancore_debug_ready() {
    ANCORE_DEBUG_BIND=$(docker port "$ANCORE_DEBUG_ID" 8000/tcp) || return 1
    case "$ANCORE_DEBUG_BIND" in
        127.0.0.1:*) ANCORE_DEBUG_PORT=${ANCORE_DEBUG_BIND#127.0.0.1:} ;;
        *) return 1 ;;
    esac
    case "$ANCORE_DEBUG_PORT" in
        ''|0*|*[!0-9]*) return 1 ;;
    esac
    [ "$ANCORE_DEBUG_PORT" -le 65535 ] || return 1

    # Probe the app and its database without waiting for Compose's 30 s interval.
    docker exec "$ANCORE_DEBUG_ID" python -c '
from http.client import HTTPConnection, HTTPException
import sys, time

deadline = time.monotonic() + int(sys.argv[1])
while True:
    conn = HTTPConnection("127.0.0.1", 8000, timeout=2)
    try:
        conn.request("GET", "/health/ready/")
        if conn.getresponse().status == 200:
            break
    except (HTTPException, OSError):
        pass
    finally:
        conn.close()
    if time.monotonic() >= deadline:
        sys.exit(1)
    time.sleep(0.25)
' "$1" >/dev/null
}

# Keep traps and diagnostics private to this operation. The caller receives
# only a verified loopback port or 0, never Docker logs or Django tracebacks.
ancore_debug() (
    case "${ANCORE_PROJECT_NAME:-}" in
        ''|[!a-z0-9]*|*[!a-z0-9_-]*) exit 1 ;;
    esac
    ANCORE_DEBUG_NAME="$ANCORE_PROJECT_NAME-debug"
    ancore_debug_find || exit 1
    case "${1:-}" in
        off|stop)
            ancore_debug_remove || exit 1
            printf '0\n' ;;
        status)
            if [ -z "$ANCORE_DEBUG_ID" ]; then
                printf '0\n'
            else
                ancore_debug_ready 0 || exit 1
                printf '%s\n' "$ANCORE_DEBUG_PORT"
            fi ;;
        on)
            # Older engines may expose localhost-published ports on the LAN.
            version=$(docker version --format '{{.Server.Version}}') || exit 1
            [ "${version%%.*}" -ge 28 ] || exit 1
            if [ -n "$ANCORE_DEBUG_ID" ]; then
                ancore_debug_ready 15 || exit 1
                printf '%s\n' "$ANCORE_DEBUG_PORT"
                exit 0
            fi

            # On cancellation or a failed start, only clean up our own attempt.
            # A concurrent operator may have won the race to reserve the name.
            owner="io.ancore.debug.owner=$$"
            trap 'ancore_debug_find --filter "label=$owner" && ancore_debug_remove' 0
            trap 'exit 1' HUP INT TERM
            ancore_compose run -d --rm -T --no-deps --pull never \
                --name "$ANCORE_DEBUG_NAME" --label "io.ancore.debug=$ANCORE_PROJECT_NAME" --label "$owner" \
                -p 127.0.0.1::8000 -e DEBUG=true -e DJANGO_PORT=8000 \
                -e ALLOWED_HOSTS=127.0.0.1,localhost -e CSRF_TRUSTED_ORIGINS= -e TRUST_PROXY_HEADERS=false \
                backend sh -c 'exec python manage.py runserver 0.0.0.0:8000 --noreload --no-frontend-build >/dev/null 2>&1' \
                >/dev/null || exit 1
            ancore_debug_find --filter "label=$owner" || exit 1
            [ -n "$ANCORE_DEBUG_ID" ] && ancore_debug_ready 15 || exit 1
            printf '%s\n' "$ANCORE_DEBUG_PORT" || exit 1
            trap - 0 HUP INT TERM ;;
        *) exit 1 ;;
    esac
) </dev/null 2>/dev/null
