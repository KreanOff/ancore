"""Share independent Drives and describe inherited access to Space Drives."""
import uuid

from spaces.services import space_settings_url
from core.i18n import t
from workplaces.policy import read_only
from workplaces.services import scoped_workplace_app_path

from .access import visible_libraries, writable_libraries
from .models import Document, DocumentLibrary, DocumentLibraryMembership


def invalidate_library_office_sessions(library):
    # Existing coauthors also hold callback URLs for the shared editor session.
    library.documents.filter(owner_id=library.owner_id, workplace_id=library.workplace_id).update(office_key=uuid.uuid4())


def invalidate_space_drive_office_sessions(space):
    Document.objects.filter(library__space=space, owner_id=space.user_id,
                            workplace_id=space.workplace_id).update(office_key=uuid.uuid4())


def can_manage_library_sharing(request, library):
    if library.space_id or read_only(request):
        return False
    return request.user.pk == (library.created_by_id or library.owner_id) or library.memberships.filter(
        user=request.user, role=DocumentLibraryMembership.Role.ADMIN,
    ).exists()


def sharing_target(request, library):
    from workplaces.sharing import SharingTarget, encode_sharing_settings_query, sharing_url
    from .views import library_settings_filters, library_settings_url

    workspace = library.workplace
    destination_url = scoped_workplace_app_path(workspace, 'documents') + f'?library={library.pk}'
    shared = dict(
        object=library, name=library.name, label=t('Dysk'), destination_url=destination_url,
        can_view=visible_libraries(workspace, library.owner_id, request.user).filter(pk=library.pk).exists(),
    )
    if library.space_id:
        space = library.space
        return SharingTarget(
            **shared, owner=space.private_owner or space.user, memberships=None,
            can_manage=False, inherited=True, settings_url=space_settings_url(request, space),
            inherited_members=space.memberships.all() if space.visibility == 'private' else None,
            notice=t('Dysk dziedziczy dostęp z Przestrzeni.'),
            notice_url=sharing_url(workspace, 'spaces', space.pk), notice_link_label=t('Udostępnienia Przestrzeni'),
        )
    inherited = library.visibility == DocumentLibrary.Visibility.WORKSPACE
    writable = writable_libraries(workspace, library.owner_id, request.user).filter(pk=library.pk).exists()
    filters = library_settings_filters(request) if writable and request.GET.get('return_to') == 'settings' else {}
    return SharingTarget(
        **shared, owner=library.created_by or library.owner,
        settings_url=library_settings_url(request, library.pk, **filters) if writable else '',
        back_url=library_settings_url(request, **filters) if writable else destination_url,
        settings_query=encode_sharing_settings_query(filters),
        memberships=None if inherited else library.memberships, inherited=inherited,
        can_manage=can_manage_library_sharing(request, library),
        notice=t('Dysk dziedziczy dostęp z Workspace.') if inherited else '',
        write_revoked=lambda: invalidate_library_office_sessions(library),
    )
