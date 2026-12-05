"""Drive visibility within a Workspace the actor can already access."""

from django.db.models import Q

from spaces.access import editable_to, visible_to
from spaces.models import Space
from workplaces.policy import module_enabled
from workplaces.services import workplace_role

from .models import DocumentLibrary


def visible_libraries(workplace, owner, actor):
    return _libraries_for(workplace, owner, actor, visible_to)


def writable_libraries(workplace, owner, actor):
    if workplace_role(actor, workplace) in {'owner', 'admin', 'member'}:
        return _libraries_for(workplace, owner, actor, editable_to)
    return DocumentLibrary.objects.none()


def _libraries_for(workplace, owner, actor, space_access):
    libraries = DocumentLibrary.objects.filter(workplace=workplace, owner=owner)
    if not module_enabled(workplace, 'documents'):
        return libraries.none()
    independent = Q(space__isnull=True)
    private = libraries.filter(independent, visibility=DocumentLibrary.Visibility.PRIVATE)
    shared = private.filter(shared_with=actor).values('pk')
    accessible = independent & (
        Q(visibility=DocumentLibrary.Visibility.WORKSPACE)
        | Q(visibility=DocumentLibrary.Visibility.PRIVATE, created_by=actor)
        | Q(pk__in=shared)
    )
    if not module_enabled(workplace, 'spaces'):
        return libraries.filter(accessible)
    spaces = space_access(Space.objects.filter(workplace=workplace, user=owner), actor)
    return libraries.filter(accessible | Q(space_id__in=spaces.values('pk')))
