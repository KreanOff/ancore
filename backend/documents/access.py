"""Drive visibility within a Workspace the actor can already access."""

from django.db.models import Q

from spaces.access import editable_to, visible_to
from spaces.models import Space
from workplaces.policy import module_enabled
from workplaces.services import workplace_role

from .models import DocumentLibrary, DocumentLibraryMembership


def visible_libraries(workplace, owner, actor):
    return _libraries_for(workplace, owner, actor, visible_to)


def writable_libraries(workplace, owner, actor):
    if workplace_role(actor, workplace) in {'owner', 'admin', 'member'}:
        return _libraries_for(workplace, owner, actor, editable_to, writable=True)
    return DocumentLibrary.objects.none()


def _libraries_for(workplace, owner, actor, space_access, *, writable=False):
    libraries = DocumentLibrary.objects.filter(workplace=workplace, owner=owner)
    if not module_enabled(workplace, 'documents'):
        return libraries.none()
    independent = Q(space__isnull=True)
    shared = DocumentLibraryMembership.objects.filter(user=actor)
    if writable:
        shared = shared.exclude(role=DocumentLibraryMembership.Role.OBSERVER)
    private = Q(visibility=DocumentLibrary.Visibility.PRIVATE) & (
        Q(created_by=actor) | Q(created_by__isnull=True, owner=actor)
        | Q(pk__in=shared.values('documentlibrary_id'))
    )
    accessible = independent & (
        Q(visibility=DocumentLibrary.Visibility.WORKSPACE) | private
    )
    if not module_enabled(workplace, 'spaces'):
        return libraries.filter(accessible)
    spaces = space_access(Space.objects.filter(workplace=workplace, user=owner), actor)
    return libraries.filter(accessible | Q(space_id__in=spaces.values('pk')))
