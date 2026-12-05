import { Toolbar } from '../shared/DirectoryToolbar';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Modal } from '../shared/Modal';
import { PageHeader } from '../shared/PageHeader';
import { Select } from '../shared/Select';
import { useDirtyGuard } from '../shared/useDirtyGuard';
import { Icon } from '../shared/Icon';
import { FieldControl, FormDialog, type FormSchema } from '../forms/FormDialog';
import { pageRequest, PageError, type Page } from '../shared/page';
import { errorMessage } from '../shared/api';
import { copyText } from '../shared/clipboard';
import { SettingsFields, ErrorList, fieldValue } from './WorkspaceForm';
import TeamTable from './TeamTable';
import Picker from './Picker';
import { DirectoryControls } from './DirectoryControls';
import type { DirectoryData, Person, Team, Tab } from './types';

const linkColumns = [
  ['Adres linku', 'link'],
  ['Rola', 'user-round'],
  ['Użycia', 'hash'],
  ['Ważny do', 'calendar-days'],
] as const;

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
  const [tab, setTab] = useState<Tab>(initialTab),
    [schema, setSchema] = useState(team.form),
    [name, setName] = useState(team.form ? fieldValue(team.form, 'name') : team.name),
    [description, setDescription] = useState(
      team.form ? fieldValue(team.form, 'description') : team.description,
    ),
    [dirty, setDirty] = useState(!!team.form?.bound),
    [pending, setPending] = useState(false),
    [error, setError] = useState(''),
    [linkQuery, setLinkQuery] = useState(''),
    [linkRole, setLinkRole] = useState(''),
    [linkSort, setLinkSort] = useState(''),
    [selectedLinks, setSelectedLinks] = useState<Set<string>>(new Set()),
    [child, setChild] = useState<'add' | 'link' | null>(addOpen ? 'add' : null),
    [memberEdit, setMemberEdit] = useState<{
      person: Person;
      role: string;
      trigger: HTMLButtonElement;
    } | null>(null);
  const life = useRef(new AbortController()),
    sending = useRef(false),
    mainForm = useRef<HTMLFormElement>(null),
    errorBox = useRef<HTMLDivElement>(null),
    addButton = useRef<HTMLButtonElement>(null),
    linkCreateButton = useRef<HTMLButtonElement>(null),
    allLinks = useRef<HTMLInputElement>(null),
    selectedAddress = useRef<HTMLInputElement>(null),
    restoreLinkFocus = useRef(false);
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
  useDirtyGuard(dirty, pending || !!child || !!memberEdit);
  useEffect(() => {
    if (!error) return;
    const field = mainForm.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (field && tab === 'main') field.focus();
    else errorBox.current?.focus();
  }, [error, schema, tab]);
  async function act(url: string, values: Record<string, string>) {
    if (sending.current) return false;
    sending.current = true;
    setPending(true);
    setError('');
    try {
      const body = new FormData();
      Object.entries(values).forEach(([key, value]) => body.set(key, value));
      const result = await pageRequest<{ redirect: string }>(
        api,
        url,
        token,
        life.current.signal,
        body,
      );
      if (life.current.signal.aborted) return false;
      await reload(result.redirect);
      return true;
    } catch (e) {
      if (!life.current.signal.aborted) setError(errorMessage(e));
      return false;
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  function removeMember(person: Person) {
    if (!person.change_url) return;
    window.showConfirmModal({
      title: 'Odebrać dostęp do Workspace?',
      messageText: `${person.name} utraci dostęp. Dane zespołu pozostaną bez zmian, a otwarte edytory Office zostaną zamknięte.`,
      confirmText: 'Odbierz dostęp',
      cancelText: 'Anuluj',
      confirmClass: 'btn-danger',
      onConfirm: () => void act(person.change_url!, { action: 'remove' }),
    });
  }

  const linkSearch = linkQuery.trim().toLocaleLowerCase('pl');
  const matchingLinks = (team.invite_links || []).filter(
    (link) =>
      (!linkRole || linkRole === link.role_key) &&
      `${link.role} ${link.uses}/${link.limit} ${link.date} ${link.url}`
        .toLocaleLowerCase('pl')
        .includes(linkSearch),
  );
  if (linkSort === 'oldest') matchingLinks.reverse();
  const chosenLinks = matchingLinks.filter((link) => selectedLinks.has(link.id));
  const selectedLinkCount = chosenLinks.length;
  const selectedLink = selectedLinkCount === 1 ? chosenLinks[0] : undefined;
  const allLinksChecked = selectedLinkCount > 0 && selectedLinkCount === matchingLinks.length;
  useLayoutEffect(() => {
    if (allLinks.current) {
      allLinks.current.indeterminate =
        selectedLinkCount > 0 && selectedLinkCount < matchingLinks.length;
    }
  }, [selectedLinkCount, matchingLinks.length]);
  useLayoutEffect(() => {
    if (pending || !restoreLinkFocus.current) return;
    restoreLinkFocus.current = false;
    const nextFocus = allLinks.current?.disabled ? linkCreateButton.current : allLinks.current;
    nextFocus?.focus({ preventScroll: true });
  }, [pending, selectedLinks]);

  function toggleLink(id: string, checked: boolean) {
    setSelectedLinks((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function copySelectedLink() {
    const input = selectedAddress.current;
    if (!selectedLink || !input) return;
    try {
      await copyText(selectedLink.url);
      if (!life.current.signal.aborted) window.showNotification?.('Link skopiowany.', 'success');
    } catch {
      if (selectedAddress.current !== input) return;
      input.focus();
      input.select();
      window.showNotification?.('Skopiuj zaznaczony adres linku.', 'info');
    }
  }

  async function revokeSelectedLink() {
    if (!selectedLink || !(await act(selectedLink.revoke_url, {}))) return;
    if (life.current.signal.aborted) return;
    restoreLinkFocus.current = true;
    setSelectedLinks(new Set());
  }

  return (
    <>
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
          hidden={tab !== 'main'}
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
                    const corrected = ((e.data as unknown as Page).data as DirectoryData)?.team
                      ?.form;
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
            <Toolbar
              className="app-toolbar--embedded member-access-toolbar"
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
          </form>
        </section>
        <section
          id="workspace-panel-members"
          aria-label="Udostępnienia"
          className="space-settings-panel space-settings-table-body"
          hidden={tab !== 'members'}
        >
          <TeamTable
            rows={team.members}
            busy={pending}
            canManage={team.can_manage}
            onEdit={(person, trigger) => {
              setError('');
              setMemberEdit({ person, role: person.role, trigger });
            }}
            onRemove={removeMember}
            actions={
              team.can_manage ? (
                <button
                  type="button"
                  className="tasks-filter-button app-action-pill app-action-primary"
                  disabled={pending}
                  ref={addButton}
                  onClick={() => setChild('add')}
                >
                  <Icon name="plus" />
                  <span>Dodaj osobę</span>
                </button>
              ) : null
            }
          />
        </section>
        {team.can_manage ? (
          <section
            id="workspace-panel-links"
            aria-label="Linki do dołączenia"
            className="space-settings-panel"
            hidden={tab !== 'links'}
          >
            <div className="workplace-invite-links">
              <Toolbar
                listType="Linki do dołączenia"
                listCount={matchingLinks.length}
                selectionCount={selectedLinkCount}
                switchOnSelection
                filters={
                  <DirectoryControls
                    filter={{
                      label: 'Rola przypisana do linku',
                      choices: [
                        ['', 'Każda rola'],
                        ...(team.link_form?.fields
                          .find((field) => field.name === 'role')
                          ?.choices?.map(({ value, label }): [string, string] => [value, label]) ||
                          []),
                      ],
                      value: linkRole,
                      onChange: (value) => {
                        setLinkRole(value);
                        setSelectedLinks(new Set());
                      },
                    }}
                    sort={{
                      label: 'Sortowanie linków do dołączenia',
                      choices: [
                        ['', 'Najnowsze'],
                        ['oldest', 'Najstarsze'],
                      ],
                      value: linkSort,
                      onChange: (value) => {
                        setLinkSort(value);
                        setSelectedLinks(new Set());
                      },
                    }}
                  />
                }
                search={
                  <label className="tasks-search-field tasks-project-search">
                    <Icon name="search" />
                    <input
                      type="search"
                      aria-label="Szukaj linków do dołączenia"
                      placeholder="Szukaj linków do dołączenia"
                      value={linkQuery}
                      onChange={(event) => {
                        setLinkQuery(event.target.value);
                        setSelectedLinks(new Set());
                      }}
                    />
                  </label>
                }
                actions={
                  team.link_form && team.link_create_url ? (
                    <button
                      ref={linkCreateButton}
                      type="button"
                      className="tasks-filter-button app-action-pill app-action-primary"
                      aria-haspopup="dialog"
                      disabled={pending}
                      onClick={() => setChild('link')}
                    >
                      <Icon name="plus" />
                      <span>Utwórz link do dołączenia</span>
                    </button>
                  ) : null
                }
                selectionActions={
                  <>
                    <button
                      type="button"
                      className="tasks-filter-button"
                      disabled={pending || !selectedLink}
                      onClick={() => void copySelectedLink()}
                    >
                      <Icon name="copy" />
                      Kopiuj link
                    </button>
                    <button
                      type="button"
                      className="tasks-filter-button"
                      disabled={pending || !selectedLink}
                      onClick={() => void revokeSelectedLink()}
                    >
                      <Icon name="ban" />
                      Unieważnij link
                    </button>
                  </>
                }
              />
              <div
                className="workplace-invite-links__scroll"
                role="region"
                tabIndex={0}
                aria-label="Tabela linków do dołączenia"
              >
                <table
                  className="workplace-invite-link-table app-data-table app-data-table--native"
                  aria-label="Linki do dołączenia"
                  onClick={(event) => {
                    if (
                      !(event.target instanceof HTMLElement) ||
                      event.target.dataset.column !== 'select'
                    )
                      return;
                    const checkbox = event.target.querySelector<HTMLInputElement>('input');
                    if (checkbox && !checkbox.disabled) {
                      checkbox.focus({ preventScroll: true });
                      checkbox.click();
                    }
                  }}
                >
                  <thead>
                    <tr>
                      <th scope="col" className="app-table-control" data-column="select">
                        <input
                          ref={allLinks}
                          type="checkbox"
                          className="tasks-row-checkbox"
                          aria-label="Zaznacz wszystkie widoczne linki do dołączenia"
                          checked={allLinksChecked}
                          disabled={pending || !matchingLinks.length}
                          onChange={(event) =>
                            setSelectedLinks(
                              new Set(
                                event.target.checked ? matchingLinks.map((link) => link.id) : [],
                              ),
                            )
                          }
                        />
                      </th>
                      {linkColumns.map(([label, icon]) => (
                        <th key={label} scope="col">
                          <span className="app-table-heading">
                            <Icon name={icon} />
                            {label}
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {matchingLinks.map((link, index) => (
                      <tr
                        key={link.id}
                        className={selectedLinks.has(link.id) ? 'checked' : undefined}
                      >
                        <td className="app-table-control" data-column="select">
                          <input
                            type="checkbox"
                            className="tasks-row-checkbox"
                            aria-label={`Zaznacz link ${index + 1}`}
                            checked={selectedLinks.has(link.id)}
                            disabled={pending}
                            onChange={(event) => toggleLink(link.id, event.target.checked)}
                          />
                        </td>
                        <td>
                          <input
                            ref={link.id === selectedLink?.id ? selectedAddress : null}
                            className="form-input"
                            aria-label={'Link do Workspace ' + team.name}
                            value={link.url}
                            readOnly
                          />
                        </td>
                        <td>{link.role}</td>
                        <td>
                          {link.uses}/{link.limit}
                        </td>
                        <td>{link.date}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="workplace-invite-links__footer">
                {!matchingLinks.length ? (
                  <p className="workplace-team__hint" role="status">
                    {team.invite_links?.length
                      ? 'Nie znaleziono linków do dołączenia.'
                      : 'Brak aktywnych linków do dołączenia.'}
                  </p>
                ) : null}
              </div>
            </div>
          </section>
        ) : null}
      </div>
      {child === 'link' && team.link_form && team.link_create_url ? (
        <FormDialog
          data={{
            title: 'Utwórz link do dołączenia',
            action: team.link_create_url,
            return_url: window.location.pathname + window.location.search,
            form: { ...team.link_form, compact: true, submit_label: 'Utwórz link' },
          }}
          api={api}
          csrfToken={token}
          returnFocus={linkCreateButton.current}
          onClose={() => setChild(null)}
          onSaved={async (url) => {
            await reload(url);
            setChild(null);
          }}
        />
      ) : null}
      {child === 'add' ? (
        <TeamAction
          team={team}
          returnFocus={addButton.current}
          api={api}
          token={token}
          onClose={() => setChild(null)}
          onSaved={async (url) => {
            await reload(url);
            setChild(null);
            setTab('members');
          }}
        />
      ) : null}
      {memberEdit ? (
        <Modal
          title="Zmień rolę"
          size="compact"
          returnFocus={memberEdit.trigger}
          dirty={memberEdit.role !== memberEdit.person.role}
          pending={pending}
          onClose={() => {
            setMemberEdit(null);
            setError('');
          }}
        >
          <form
            className="tasks-modal__form"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!memberEdit.person.change_url) return;
              if (
                await act(memberEdit.person.change_url, { action: 'role', role: memberEdit.role })
              )
                setMemberEdit(null);
            }}
          >
            <div className="tasks-modal__body">
              <p className="workplace-team__hint">{memberEdit.person.name}</p>
              {error ? (
                <div className="tasks-modal__errors" role="alert">
                  {error}
                </div>
              ) : null}
              <Select
                label="Rola"
                value={memberEdit.role}
                options={
                  team.add_form?.fields
                    .find((field) => field.name === 'role')
                    ?.choices?.map(({ value, label }) => [value, label]) || []
                }
                disabled={pending}
                onChange={(role) => setMemberEdit({ ...memberEdit, role })}
              />
            </div>
            <footer className="tasks-modal__footer">
              <button
                type="button"
                className="btn btn-secondary app-action-pill"
                disabled={pending}
                onClick={(event) =>
                  window.AncoreTaskModals?.close(
                    event.currentTarget.closest('.tasks-modal') as HTMLElement,
                  )
                }
              >
                Anuluj
              </button>
              <button
                type="submit"
                className="tasks-modal__submit"
                disabled={pending || memberEdit.role === memberEdit.person.role}
              >
                Zapisz rolę
              </button>
            </footer>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
function TeamAction({
  team,
  returnFocus,
  api,
  token,
  onClose,
  onSaved,
}: {
  team: Team;
  returnFocus: HTMLElement | null;
  api: string;
  token: string;
  onClose: () => void;
  onSaved: (url: string) => Promise<void>;
}) {
  const [schema, setSchema] = useState<FormSchema>(team.add_form!),
    [query, setQuery] = useState(''),
    [userId, setUserId] = useState(''),
    [pending, setPending] = useState(false),
    [dirty, setDirty] = useState(false),
    [error, setError] = useState('');
  const life = useRef(new AbortController()),
    sending = useRef(false);
  useEffect(() => () => life.current.abort(), []);
  const role = schema.fields.find((field) => field.name === 'role')!;

  return (
    <Modal
      title={'Dodaj osobę · ' + team.name}
      returnFocus={returnFocus}
      size="compact"
      dirty={dirty}
      pending={pending}
      onClose={onClose}
    >
      <form
        className="tasks-modal__form"
        onChange={() => setDirty(true)}
        onSubmit={async (e) => {
          e.preventDefault();
          if (sending.current || !userId) return;
          sending.current = true;
          const body = new FormData(e.currentTarget);
          setPending(true);
          setError('');
          try {
            const result = await pageRequest<{ redirect: string }>(
              api,
              team.add_url,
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
                const corrected = ((e.data as unknown as Page).data as DirectoryData)?.team
                  ?.add_form;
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
        <div className="tasks-modal__body">
          {error ? (
            <div className="tasks-modal__errors" role="alert">
              {error}
            </div>
          ) : null}
          {schema.errors.map((text, index) => (
            <p key={index} role="alert">
              {text}
            </p>
          ))}

          <>
            <p className="workplace-team__hint">
              Wybierz istniejące konto Ancore. Osoba od razu uzyska dostęp do Workspace. Gość ma
              dostęp tylko do odczytu.
            </p>
            <fieldset className="resources-react-fieldset" disabled={pending}>
              <div className="workplace-invite__fields">
                <div className="tasks-form-field">
                  <label>Istniejące konto Ancore</label>
                  <input type="hidden" name="user_id" value={userId} />
                  <Picker
                    api={api}
                    url={team.candidates_url}
                    token={token}
                    value={query}
                    existingOnly
                    onSelect={(person) => setUserId(String(person.id || ''))}
                    onChange={(value) => {
                      setQuery(value);
                      setUserId('');
                      setDirty(true);
                    }}
                  />
                  {schema.fields
                    .find((f) => f.name === 'user_id')
                    ?.errors.map((message, index) => (
                      <p className="tasks-modal__errors" role="alert" key={index}>
                        {message}
                      </p>
                    ))}
                </div>
                <FieldControl field={role} />
              </div>
            </fieldset>
          </>
        </div>
        <footer className="tasks-modal__footer">
          <button
            type="button"
            className="btn btn-secondary app-action-pill"
            disabled={pending}
            onClick={(e) =>
              window.AncoreTaskModals?.close(e.currentTarget.closest('.tasks-modal') as HTMLElement)
            }
          >
            Anuluj
          </button>
          <button type="submit" className="tasks-modal__submit" disabled={pending || !userId}>
            {pending ? 'Zapisywanie…' : 'Dodaj do Workspace'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
