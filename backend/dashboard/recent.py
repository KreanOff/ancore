"""Session-local, personal navigation history. Never cache titles or access rights."""

from uuid import UUID

from django.utils import timezone

RECENT_SESSION_KEY = 'for_you_recent'
RECENT_LIMIT = 60


def remember_view(request, obj, *, session_key=RECENT_SESSION_KEY):
    if request.method != 'GET' or obj is None:
        return
    workplace = getattr(request, 'workplace', None)
    if workplace is None:
        return
    pk = str(obj.pk) if isinstance(obj.pk, UUID) else obj.pk
    identity = [request.user.pk, workplace.pk, obj._meta.label_lower, pk]
    entries = request.session.get(session_key, [])
    request.session[session_key] = [
        {'identity': identity, 'at': timezone.now().isoformat()},
        *(entry for entry in entries if entry['identity'] != identity),
    ][:RECENT_LIMIT]


def recent_views(request, *, session_key=RECENT_SESSION_KEY):
    scope = [request.user.pk, request.workplace.pk]
    return [entry for entry in request.session.get(session_key, [])
            if entry['identity'][:2] == scope]
