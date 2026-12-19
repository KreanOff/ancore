"""Adapt Dashboard and SavedTaskFilter membership to the shared settings."""

from core.i18n import t
from workplaces.policy import read_only
from workplaces.sharing import SharingTarget


def settings_target(request, item, *, role, label, settings_url, destination_url, back_url, settings_query):
    visibility = item.Visibility
    inherited = item.visibility == visibility.WORKSPACE
    guest = read_only(request)
    can_manage = role in {'owner', 'admin'} and not guest

    def prepare_add():
        if item.visibility == visibility.PRIVATE:
            item.shared_with.clear()
        item.visibility = visibility.SELECTED

    def changed():
        if item.visibility == visibility.SELECTED and not item.memberships.exists():
            item.visibility = visibility.PRIVATE
        item.revision += 1
        item.save(update_fields=['visibility', 'revision', 'updated_at'])

    return SharingTarget(
        object=item, name=getattr(item, 'display_name', item.name), label=label, settings_url=settings_url if can_manage else '',
        destination_url=destination_url, back_url=back_url if can_manage else destination_url, owner=item.created_by,
        memberships=None if inherited else item.memberships,
        can_manage=can_manage, can_view=bool(role) and not guest,
        inherited=inherited, direct_members=item.visibility == visibility.SELECTED,
        settings_query=settings_query if can_manage else '',
        notice=t('Dostęp mają aktywni członkowie Workspace. Aby udostępniać wybranym osobom, zapisz widoczność „Prywatny — wybrane osoby” w sekcji „Ustawienia”.') if inherited else '',
        prepare_add=prepare_add, changed=changed,
    )
