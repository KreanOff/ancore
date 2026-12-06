import { Toolbar } from '../shared/DirectoryToolbar';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { PageHeader } from '../shared/PageHeader';
import { useDirtyGuard } from '../shared/useDirtyGuard';
import { Icon } from '../shared/Icon';
import { pageRequest, PageError, type Page } from '../shared/page';
import { errorMessage } from '../shared/api';
import { SettingsFields, ErrorList, fieldValue } from './WorkspaceForm';
import TeamSettings from './TeamSettings';
import type { DirectoryData, Team, Tab } from './types';

export default function SettingsPage({
  team,
  initialTab,
  addOpen,
  api,
  token,
  onClose,
  onSaved,
  reload,
}: {
  team: Team;
  initialTab: Tab;
  addOpen: boolean;
  api: string;
  token: string;
  onClose: () => void;
  onSaved: (url: string) => unknown;
  reload: (url: string) => Promise<void>;
}) {
  if (initialTab !== 'main') {
    return (
      <TeamSettings
        team={team}
        tab={initialTab}
        addOpen={addOpen}
        api={api}
        token={token}
        title={'Ustawienia Workspace · ' + team.name}
        workspace
        reload={reload}
      />
    );
  }
  return (
    <WorkspacePreferences team={team} api={api} token={token} onClose={onClose} onSaved={onSaved} />
  );
}

function WorkspacePreferences({
  team,
  api,
  token,
  onClose,
  onSaved,
}: {
  team: Team;
  api: string;
  token: string;
  onClose: () => void;
  onSaved: (url: string) => unknown;
}) {
  const [schema, setSchema] = useState(team.form),
    [name, setName] = useState(team.form ? fieldValue(team.form, 'name') : team.name),
    [description, setDescription] = useState(
      team.form ? fieldValue(team.form, 'description') : team.description,
    ),
    [dirty, setDirty] = useState(!!team.form?.bound),
    [pending, setPending] = useState(false),
    [error, setError] = useState('');
  const life = useRef(new AbortController()),
    sending = useRef(false),
    mainForm = useRef<HTMLFormElement>(null),
    errorBox = useRef<HTMLDivElement>(null);
  useEffect(() => () => life.current.abort(), []);
  useEffect(() => {
    const form = mainForm.current!;
    // The shared avatar picker commits its selection with a native form change event.
    const changed = (event: Event) => {
      if (event.target === form) setDirty(true);
    };
    form.addEventListener('change', changed);
    return () => {
      form.removeEventListener('change', changed);
    };
  }, []);
  useDirtyGuard(dirty, pending);
  useEffect(() => {
    if (!error) return;
    const field = mainForm.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (field) field.focus();
    else errorBox.current?.focus();
  }, [error, schema]);
  return (
    <div
      className="tasks-page work-page space-settings-page workspace-settings-page"
      data-react-screen="workspace-settings"
      aria-busy={pending}
    >
      <PageHeader
        heading={<h1 className="tasks-topbar-title">Ustawienia Workspace · {team.name}</h1>}
      />
      {error || schema?.errors.length || schema?.fields.some((field) => field.errors.length) ? (
        <div className="space-settings-message" ref={errorBox} tabIndex={-1}>
          <ErrorList schema={schema} message={error} />
        </div>
      ) : null}
      <section
        id="workspace-panel-main"
        aria-label="Ustawienia Workspace"
        className="space-settings-panel"
        data-workplace-tab-panel="main"
      >
        <form
          id="workspace-edit-form"
          className="tasks-modal__form"
          ref={mainForm}
          onInput={() => setDirty(true)}
          onChange={() => setDirty(true)}
          onSubmit={async (e) => {
            e.preventDefault();
            if (sending.current || !team.can_manage) return;
            const body = new FormData(e.currentTarget);
            body.set('view', 'workspaces');
            body.set('tab', 'main');
            sending.current = true;
            setPending(true);
            setError('');
            try {
              const result = await pageRequest<{ redirect: string }>(
                api,
                team.update_url,
                token,
                life.current.signal,
                body,
              );
              if (life.current.signal.aborted) return;
              flushSync(() => {
                setPending(false);
                setDirty(false);
              });
              await onSaved(result.redirect);
            } catch (e) {
              if (!life.current.signal.aborted) {
                if (e instanceof PageError) {
                  const corrected = ((e.data as unknown as Page).data as DirectoryData)?.team?.form;
                  if (corrected) setSchema(corrected);
                }
                setError(errorMessage(e));
              }
            } finally {
              sending.current = false;
              setPending(false);
            }
          }}
        >
          <div className="tasks-modal__body space-settings-main workspace-settings-main">
            <fieldset className="resources-react-fieldset" disabled={pending}>
              <SettingsFields
                schema={schema}
                id="workspace-edit-form"
                name={name}
                description={description}
                setName={setName}
                setDescription={setDescription}
                code={team.code}
                readonly={!team.can_manage}
              />
            </fieldset>
          </div>
          <Toolbar
            className="app-toolbar--footer"
            actions={
              <>
                {team.can_manage ? (
                  <button
                    type="submit"
                    className="tasks-filter-button app-action-pill app-action-primary"
                    disabled={pending || !dirty}
                  >
                    <Icon name="check" />
                    {pending ? 'Zapisywanie…' : 'Zapisz'}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="tasks-filter-button app-action-pill"
                  disabled={pending}
                  onClick={onClose}
                >
                  {team.can_manage ? 'Anuluj' : 'Wróć'}
                </button>
              </>
            }
          />
        </form>
      </section>
    </div>
  );
}
