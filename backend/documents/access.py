"""Drive visibility within a Workspace the actor can already access."""

from django.db.models import Q

from .models import DocumentLibrary


def visible_libraries(workplace, owner, actor):
    libraries = DocumentLibrary.objects.filter(workplace=workplace, owner=owner)
    private = libraries.filter(visibility=DocumentLibrary.Visibility.PRIVATE)
    shared = private.filter(shared_with=actor).values('pk')
    return libraries.filter(
        Q(visibility=DocumentLibrary.Visibility.WORKSPACE)
        | Q(visibility=DocumentLibrary.Visibility.PRIVATE, created_by=actor)
        | Q(pk__in=shared),
    )
