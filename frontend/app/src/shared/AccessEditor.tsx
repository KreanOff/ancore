import { t } from './i18n';
import { ToolbarSelectionActions } from './DirectoryToolbar';
import { useEffect, useRef, useState } from 'react';
import type { MemberRow } from './Members';
import { MemberDirectory } from './MemberDirectory';
import SharingDialog, { type SharingChange } from './SharingDialog';
import { Dropdown } from './Dropdown';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { PageError, pageRequest } from './page';
import { errorMessage } from './api';
import type { Team } from '../tasks/types';

export interface AccessTeam extends Team {
  name: string;
  visibility: string;
  revision: string | number;
  can_change_visibility: boolean;
  can_configure?: boolean;
}

type AccessChange = {
  revision: AccessTeam['revision'];
  visibility: string;
  members: Pick<MemberRow, 'user_id' | 'role'>[];
};

export default function AccessEditor<T extends AccessTeam>({
  team,
  publicVisibility = 'workspace',
  hostId,
  initialSharing = false,
  api,
  url,
  csrfToken,
  settingsDirty,
  blocked,
  onSaved,
  onPendingChange,
  directory = false,
}: {
  team: T;
  publicVisibility?: 'workspace' | 'public';
  hostId?: string;
  initialSharing?: boolean;
  api: string;
  url: string;
  csrfToken: string;
  settingsDirty: boolean;
  blocked: boolean;
  onSaved: (team: T) => void;
  onPendingChange: (pending: boolean) => void;
  directory?: boolean;
}) {
  const [selected, setSelected] = useState<Set<number | string>>(new Set());
  const [sharing, setSharing] = useState(initialSharing);
  const [roleMembers, setRoleMembers] = useState<MemberRow[]>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    change: AccessChange;
    title: string;
    message: string;
    changesVisibility?: boolean;
  } | null>(null);
  const [life] = useState(() => new AbortController());
  const sending = useRef(false);
  const publicAccess = team.visibility === publicVisibility;
  const busy = pending || blocked;
  const canEdit = !busy && !conflict;
  const canManage = team.is_owner || team.can_manage;
  const selectedMembers = publicAccess
    ? []
    : team.members.filter((member) => member.can_change && selected.has(member.id));
  const privateMembers = publicAccess
    ? []
    : team.members.filter((member) => member.role !== 'owner');

  useEffect(() => () => life.abort(), [life]);
  useEffect(() => onPendingChange(pending), [pending, onPendingChange]);

  async function send(body?: FormData) {
    sending.current = true;
    setPending(true);
    setError('');
    try {
      const result = await pageRequest<T>(api, url, csrfToken, life.signal, body);
      if (life.signal.aborted) return;
      setSelected(new Set());
      setConflict(false);
      onSaved(result);
    } finally {
      sending.current = false;
      if (!life.signal.aborted) setPending(false);
    }
  }

  async function save(change: AccessChange) {
    const body = new FormData();
    body.set('action', 'save');
    body.set('revision', String(change.revision));
    body.set('visibility', change.visibility);
    body.set(
      'members',
      JSON.stringify(change.members.map(({ user_id, role }) => ({ user_id, role }))),
    );
    try {
      await send(body);
    } catch (exception) {
      if (!life.signal.aborted && exception instanceof PageError && exception.status === 409)
        setConflict(true);
      throw exception;
    }
  }

  async function reloadAccess() {
    if (busy || sending.current) return;
    try {
      await send();
    } catch (exception) {
      if (!life.signal.aborted) setError(errorMessage(exception));
    }
  }

  function closeAction() {
    if (sending.current) return;
    setSharing(false);
    setRoleMembers(undefined);
    setConfirmation(null);
    setError('');
    if (conflict) void reloadAccess();
  }

  async function commitSharing(change: SharingChange) {
    if (!canEdit || sending.current || publicAccess || !canManage) return;
    if ('people' in change) {
      const ids = new Set(change.people.filter((member) => member.can_change).map(({ id }) => id));
      const affected = privateMembers.some(
        (member) => member.can_change && ids.has(member.id) && member.role !== change.role,
      );
      if (affected) {
        const members = privateMembers.map((member) =>
          member.can_change && ids.has(member.id) ? { ...member, role: change.role } : member,
        );
        await save({ revision: team.revision, visibility: 'private', members });
      }
    } else {
      const userId = Number(change.person.id);
      if (!Number.isSafeInteger(userId) || userId <= 0)
        throw new Error(t('Wybierz osobę z listy.'));
      if (team.members.some((member) => member.user_id === userId))
        throw new Error(t('Ta osoba jest już na liście dostępu.'));
      const members = [...privateMembers, { user_id: userId, role: change.role }];
      await save({ revision: team.revision, visibility: 'private', members });
    }
    if (!life.signal.aborted) {
      setSharing(false);
      setRoleMembers(undefined);
      setSelected(new Set());
    }
  }

  function removeSelected() {
    if (!canEdit || sending.current || !selectedMembers.length) return;
    const ids = new Set(selectedMembers.map((member) => member.id));
    setConfirmation({
      change: {
        revision: team.revision,
        visibility: 'private',
        members: privateMembers.filter((member) => !ids.has(member.id)),
      },
      title: t('Odbierz dostęp'),
      message: t('Odebrać dostęp zaznaczonym osobom ({count})?', { count: ids.size }),
    });
  }

  async function confirmAction() {
    if (!confirmation || !canEdit || sending.current) return;
    if (confirmation.changesVisibility && (settingsDirty || !team.can_change_visibility)) return;
    try {
      await save(confirmation.change);
      if (!life.signal.aborted) setConfirmation(null);
    } catch (exception) {
      if (!life.signal.aborted) setError(errorMessage(exception));
    }
  }

  const toolbarControls = (
    <Dropdown
      label={`${t('Widoczność:')} ${publicAccess ? t('Publiczna') : t('Prywatna')}`}
      searchable={false}
      disabled={!canEdit || settingsDirty || !team.can_change_visibility}
      trigger={
        <>
          <Icon name={publicAccess ? 'users' : 'lock'} />
          <span>
            {t('Widoczność:')} {publicAccess ? t('Publiczna') : t('Prywatna')}
          </span>
          <Icon name="chevron-down" />
        </>
      }
    >
      {(close) => (
        <div className="documents-menu-actions">
          {(
            [
              { value: publicVisibility, label: t('Publiczna — cały Workspace'), icon: 'users' },
              { value: 'private', label: t('Prywatna — wybrane osoby'), icon: 'lock' },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitemradio"
              aria-checked={publicAccess === (option.value === publicVisibility)}
              className="tasks-project-menu-button"
              onClick={() => {
                if (!canEdit || sending.current || settingsDirty || !team.can_change_visibility)
                  return;
                close();
                if (publicAccess === (option.value === publicVisibility)) return;
                setConfirmation({
                  change: { revision: team.revision, visibility: option.value, members: [] },
                  title: t('Zmień widoczność'),
                  message:
                    option.value === publicVisibility
                      ? directory
                        ? t('Udostępnić przestrzeń całemu Workspace?')
                        : t('Udostępnić pulpit całemu Workspace?')
                      : t('Ograniczyć dostęp do właściciela i wybranych osób?'),
                  changesVisibility: true,
                });
              }}
            >
              <Icon name={option.icon} />
              <span>{option.label}</span>
            </button>
          ))}
        </div>
      )}
    </Dropdown>
  );
  const memberActions = (
    <ToolbarSelectionActions
      edit={{
        disabled: !canEdit || !selectedMembers.length,
        onClick: () => setRoleMembers(selectedMembers),
        'aria-haspopup': 'dialog',
        title: t('Zmień rolę'),
      }}
      remove={{
        disabled: !canEdit || !selectedMembers.length,
        onClick: removeSelected,
        title: t('Usuń dostęp wybranych osób'),
      }}
    />
  );
  const shareAction = canManage ? (
    <button
      type="button"
      className="tasks-filter-button app-action-pill app-action-primary"
      disabled={!canEdit || publicAccess}
      onClick={() => setSharing(true)}
      aria-haspopup="dialog"
    >
      <Icon name="plus" />
      {t('Udostępnij')}
    </button>
  ) : null;

  return (
    <>
      <div className="tasks-modal__body space-settings-table-body access-editor">
        {conflict && !pending && !confirmation && !sharing && !roleMembers ? (
          <div className="tasks-modal__errors" role="alert">
            {error || t('Dostęp zmienił się w innym oknie.')}
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={reloadAccess}
            >
              {t('Wczytaj aktualny dostęp')}
            </button>
          </div>
        ) : null}
        {settingsDirty && team.can_change_visibility ? (
          <p className="workplace-team__hint">
            {t('Zapisz zmiany w „Ustawieniach”, aby zmienić widoczność tutaj.')}
          </p>
        ) : null}
        <MemberDirectory
          members={team.members}
          busy={busy}
          selected={selected}
          onSelect={setSelected}
          controls={toolbarControls}
          segment={directory ? 'space-settings-members' : 'pulpit-settings-members'}
          label={directory ? t('Członkowie przestrzeni') : t('Członkowie pulpitu')}
          actions={shareAction}
          selectionActions={memberActions}
        />
      </div>
      {sharing || roleMembers ? (
        <SharingDialog
          hostId={hostId}
          name={team.name}
          schema={team.share_form}
          people={roleMembers}
          api={api}
          url={url}
          csrfToken={csrfToken}
          onCommit={commitSharing}
          commitBlocked={conflict}
          onClose={closeAction}
        />
      ) : null}
      {confirmation ? (
        <Modal
          title={confirmation.title}
          size="compact"
          className="app-confirmation-modal"
          hostId={hostId}
          pending={pending}
          onClose={closeAction}
        >
          <div className="tasks-modal__body">
            <p>{confirmation.message}</p>
            {error ? (
              <p className="tasks-modal__errors" role="alert">
                {error}
                {conflict ? ' ' + t('Wybierz „Anuluj”, aby wczytać aktualny dostęp.') : ''}
              </p>
            ) : null}
          </div>
          <footer className="tasks-modal__footer">
            <button
              type="button"
              className="btn btn-secondary app-action-pill"
              disabled={pending}
              onClick={closeAction}
            >
              {t('Anuluj')}
            </button>
            <button
              type="button"
              className="tasks-modal__submit"
              disabled={!canEdit}
              onClick={confirmAction}
            >
              {pending ? t('Zapisywanie…') : confirmation.title}
            </button>
          </footer>
        </Modal>
      ) : null}
    </>
  );
}
