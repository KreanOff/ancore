import { t } from '../shared/i18n';
import { Toolbar } from '../shared/DirectoryToolbar';
import { EmptyState } from '../shared/EmptyState';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Modal } from '../shared/Modal';
import { PageHeader } from '../shared/PageHeader';
import { Select } from '../shared/Select';
import { useDirtyGuard } from '../shared/useDirtyGuard';
import { Icon } from '../shared/Icon';
import { FieldControl, focusFormError, FormDialog, type FormSchema } from '../forms/FormDialog';
import { pageRequest, PageError, type Page } from '../shared/page';
import { errorMessage } from '../shared/api';
import { copyText } from '../shared/clipboard';
import { ErrorList } from './WorkspaceForm';
import TeamTable from './TeamTable';
import { Pagination } from '../shared/Pagination';
import { useDirectoryQuery, type DirectoryNavigation } from './useDirectoryQuery';
import Picker, { type Candidate } from './Picker';
import { DirectoryControls } from './DirectoryControls';
import type { Person, SharingData, SharingTeam, SharingTab } from './types';

const linkColumns = [
  [t('Adres linku'), 'link'],
  [t('Rola'), 'user-round'],
  [t('Użycia'), 'hash'],
  [t('Ważny do'), 'calendar-days'],
] as const;

export default function TeamSettings({
  team,
  tab,
  addOpen,
  api,
  token,
  heading,
  notice,
  workspace = false,
  navigation,
}: {
  team: SharingTeam;
  tab: SharingTab;
  addOpen: boolean;
  api: string;
  token: string;
  heading: ReactNode;
  notice?: ReactNode;
  workspace?: boolean;
  navigation: DirectoryNavigation;
}) {
  const [pending, setPending] = useState(false),
    [error, setError] = useState(''),
    [selectedLinks, setSelectedLinks] = useState<Set<string>>(new Set()),
    [child, setChild] = useState<'add' | 'link' | null>(addOpen ? 'add' : null),
    [memberEdit, setMemberEdit] = useState<{
      person: Person;
      role: string;
      trigger: HTMLButtonElement;
    } | null>(null);
  const life = useRef(new AbortController()),
    sending = useRef(false),
    errorBox = useRef<HTMLDivElement>(null),
    addButton = useRef<HTMLButtonElement>(null),
    linkCreateButton = useRef<HTMLButtonElement>(null),
    allLinks = useRef<HTMLInputElement>(null),
    selectedAddress = useRef<HTMLInputElement>(null),
    restoreLinkFocus = useRef(false);
  useEffect(() => () => life.current.abort(), []);
  useDirtyGuard(false, pending || !!child || !!memberEdit);
  useEffect(() => {
    if (error && !memberEdit) errorBox.current?.focus();
  }, [error, memberEdit]);
  async function reload() {
    if (!(await navigation.changeQuery(navigation.url)))
      throw new Error(t('Nie udało się odczytać udostępnień.'));
  }

  async function act(url: string, values: Record<string, string>) {
    if (sending.current) return false;
    sending.current = true;
    setPending(true);
    setError('');
    try {
      const body = new FormData();
      Object.entries(values).forEach(([key, value]) => body.set(key, value));
      await pageRequest<{ redirect: string }>(api, url, token, life.current.signal, body);
      if (life.current.signal.aborted) return false;
      await reload();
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
      title: workspace ? t('Odebrać dostęp do Workspace?') : t('Odebrać dostęp?'),
      messageText: workspace
        ? t(
            '{name} utraci dostęp. Dane zespołu pozostaną bez zmian, a otwarte edytory Office zostaną zamknięte.',
            { name: person.name },
          )
        : t('Odebrać bezpośredni dostęp osobie {name}?', { name: person.name }),
      confirmText: t('Odbierz dostęp'),
      cancelText: t('Anuluj'),
      confirmClass: 'btn-danger',
      onConfirm: () => void act(person.change_url!, { action: 'remove' }),
    });
  }

  const criteria = useDirectoryQuery(team.links_query, navigation, 'links_', () =>
    setSelectedLinks(new Set()),
  );
  const matchingLinks = team.invite_links || [];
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
      if (!life.current.signal.aborted) window.showNotification?.(t('Link skopiowany.'), 'success');
    } catch {
      if (selectedAddress.current !== input) return;
      input.focus();
      input.select();
      window.showNotification?.(t('Skopiuj zaznaczony adres linku.'), 'info');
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
        data-react-screen={workspace ? 'workspace-settings' : 'resource-sharing'}
        aria-busy={pending}
      >
        <PageHeader heading={heading} />
        {notice ? (
          <p className="space-settings-message" role="status">
            {notice}
          </p>
        ) : null}
        {(error || navigation?.queryError) && !memberEdit ? (
          <div className="space-settings-message" ref={errorBox} tabIndex={-1}>
            <ErrorList message={error || navigation?.queryError} />
          </div>
        ) : null}
        <section
          id="workspace-panel-members"
          aria-label={t('Udostępnienia')}
          className="space-settings-panel space-settings-table-body"
          hidden={tab !== 'members'}
        >
          <TeamTable
            rows={team.members}
            navigation={navigation}
            query={team.members_query}
            pagination={team.members_pagination}
            busy={pending}
            canManage={team.can_manage}
            roleChoices={workspace ? undefined : memberRoleChoices(team)}
            onEdit={(person, trigger) => {
              setError('');
              setMemberEdit({ person, role: person.role, trigger });
            }}
            onRemove={removeMember}
            actions={
              team.can_manage && team.add_form ? (
                <button
                  type="button"
                  className="tasks-filter-button app-action-pill app-action-primary"
                  disabled={pending}
                  ref={addButton}
                  onClick={() => setChild('add')}
                >
                  <Icon name="plus" />
                  <span>{t('Dodaj osoby')}</span>
                </button>
              ) : null
            }
          />
        </section>
        {tab === 'links' && (team.can_manage || !workspace) ? (
          <section
            id="workspace-panel-links"
            aria-label={t('Linki do dołączenia')}
            className="space-settings-panel"
          >
            <div className="workplace-invite-links">
              <Toolbar
                listType={t('Linki do dołączenia')}
                listCount={team.links_pagination?.count ?? matchingLinks.length}
                selectionCount={selectedLinkCount}
                switchOnSelection
                filters={
                  <DirectoryControls
                    filter={{
                      label: t('Rola przypisana do linku'),
                      choices: [
                        ['', t('Każda rola')],
                        ...(team.link_form?.fields
                          .find((field) => field.name === 'role')
                          ?.choices?.map(({ value, label }): [string, string] => [value, label]) ||
                          []),
                      ],
                      value: criteria.filter,
                      onChange: (filter) => criteria.change({ filter }),
                    }}
                    sort={{
                      label: t('Sortowanie linków do dołączenia'),
                      choices: [
                        ['', t('Najnowsze')],
                        ['oldest', t('Najstarsze')],
                      ],
                      value: criteria.sort,
                      onChange: (sort) => criteria.change({ sort }),
                    }}
                  />
                }
                search={
                  <label className="tasks-search-field tasks-project-search">
                    <Icon name="search" />
                    <input
                      type="search"
                      aria-label={t('Szukaj linków do dołączenia')}
                      placeholder={t('Szukaj linków do dołączenia')}
                      value={criteria.q}
                      maxLength={254}
                      onChange={(event) => criteria.change({ q: event.target.value }, true)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') criteria.change({});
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
                      <span>{t('Utwórz link do dołączenia')}</span>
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
                      {t('Kopiuj link')}
                    </button>
                    <button
                      type="button"
                      className="tasks-filter-button"
                      disabled={pending || !selectedLink}
                      onClick={() => void revokeSelectedLink()}
                    >
                      <Icon name="ban" />
                      {t('Unieważnij link')}
                    </button>
                  </>
                }
              />
              <div
                key={team.links_pagination?.page}
                className="workplace-invite-links__scroll"
                role="region"
                tabIndex={0}
                aria-label={t('Tabela linków do dołączenia')}
              >
                <table
                  className="workplace-invite-link-table app-data-table app-data-table--native"
                  aria-label={t('Linki do dołączenia')}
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
                          aria-label={t('Zaznacz wszystkie widoczne linki do dołączenia')}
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
                            aria-label={t('Zaznacz link {number}', { number: index + 1 })}
                            checked={selectedLinks.has(link.id)}
                            disabled={pending}
                            onChange={(event) => toggleLink(link.id, event.target.checked)}
                          />
                        </td>
                        <td>
                          <input
                            ref={link.id === selectedLink?.id ? selectedAddress : null}
                            className="form-input"
                            aria-label={
                              workspace
                                ? t('Link do Workspace {name}', { name: team.name })
                                : t('Adres linku do dołączenia')
                            }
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
                <Pagination
                  data={team.links_pagination}
                  {...criteria.paging}
                  disabled={pending || criteria.paging.disabled}
                />
              </div>
              {team.invite_empty_illustration ? (
                <EmptyState
                  src={team.invite_empty_illustration}
                  title={t('Brak aktywnych linków do dołączenia.')}
                  description={
                    team.can_manage
                      ? t('Utwórz link, aby zaprosić inne osoby.')
                      : t('Tworzenie linków jest niedostępne przy dziedziczonym dostępie.')
                  }
                />
              ) : (
                <div className="workplace-invite-links__footer">
                  {!matchingLinks.length ? (
                    <p className="workplace-team__hint" role="status">
                      {criteria.q || criteria.filter
                        ? t('Nie znaleziono linków do dołączenia.')
                        : t('Brak aktywnych linków do dołączenia.')}
                    </p>
                  ) : null}
                </div>
              )}
            </div>
          </section>
        ) : null}
      </div>
      {child === 'link' && team.link_form && team.link_create_url ? (
        <FormDialog
          data={{
            title: t('Utwórz link do dołączenia'),
            action: team.link_create_url,
            return_url: window.location.pathname + window.location.search,
            form: { ...team.link_form, compact: true, submit_label: t('Utwórz link') },
          }}
          api={api}
          csrfToken={token}
          returnFocus={linkCreateButton.current}
          onClose={() => setChild(null)}
          onSaved={async () => {
            await reload();
            setChild(null);
          }}
        />
      ) : null}
      {child === 'add' && team.add_form ? (
        <TeamAction
          team={team}
          workspace={workspace}
          returnFocus={addButton.current}
          api={api}
          token={token}
          onClose={() => setChild(null)}
          onSaved={async () => {
            await reload();
            setChild(null);
          }}
        />
      ) : null}
      {memberEdit ? (
        <Modal
          title={t('Zmień rolę')}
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
                label={t('Rola')}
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
                {t('Anuluj')}
              </button>
              <button
                type="submit"
                className="tasks-modal__submit"
                disabled={pending || memberEdit.role === memberEdit.person.role}
              >
                {t('Zapisz rolę')}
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
  workspace,
  returnFocus,
  api,
  token,
  onClose,
  onSaved,
}: {
  team: SharingTeam;
  workspace: boolean;
  returnFocus: HTMLElement | null;
  api: string;
  token: string;
  onClose: () => void;
  onSaved: (url: string) => Promise<void>;
}) {
  const [schema, setSchema] = useState<FormSchema>(team.add_form!),
    [query, setQuery] = useState(''),
    [people, setPeople] = useState<Candidate[]>(() =>
      (team.add_selected || []).map((id) => ({
        id,
        name: t('Konto Ancore #{id}', { id }),
        email: '',
        avatar: {},
      })),
    ),
    [pending, setPending] = useState(false),
    [dirty, setDirty] = useState(!!team.add_form?.bound),
    [error, setError] = useState('');
  const [life] = useState(() => new AbortController());
  const form = useRef<HTMLFormElement>(null),
    errorBox = useRef<HTMLDivElement>(null),
    sending = useRef(false);
  const pickerId = useId();
  useEffect(() => () => life.abort(), [life]);
  const role = schema.fields.find((field) => field.name === 'role')!;
  const peopleErrors = schema.fields.find((field) => field.name === 'user_id')?.errors || [];

  function changeSelection(person: Candidate, remove = false) {
    if (!person.id) return;
    setPeople((current) => {
      const hasPerson = (row: Candidate) => String(row.id) === String(person.id);
      if (remove) return current.filter((row) => !hasPerson(row));
      return current.some(hasPerson) ? current : [...current, person];
    });
    if (peopleErrors.length) {
      setSchema({
        ...schema,
        fields: schema.fields.map((field) =>
          field.name === 'user_id' ? { ...field, errors: [] } : field,
        ),
      });
    }
    setDirty(true);
  }

  return (
    <Modal
      title={t('Dodaj osoby ·') + ' ' + team.name}
      returnFocus={returnFocus}
      size="compact"
      dirty={dirty}
      pending={pending}
      onClose={onClose}
    >
      <form
        className="tasks-modal__form"
        ref={form}
        onChange={() => setDirty(true)}
        onSubmit={async (e) => {
          e.preventDefault();
          if (sending.current || !people.length) return;
          sending.current = true;
          const body = new FormData(e.currentTarget);
          people.forEach((person) => body.append('user_id', String(person.id)));
          setPending(true);
          setError('');
          try {
            const result = await pageRequest<{ redirect: string }>(
              api,
              team.add_url,
              token,
              life.signal,
              body,
            );
            if (life.signal.aborted) return;
            try {
              await onSaved(result.redirect);
            } catch {
              if (life.signal.aborted) return;
              flushSync(() => {
                setPending(false);
                setDirty(false);
              });
              window.location.assign(result.redirect);
            }
          } catch (e) {
            if (!life.signal.aborted) {
              const corrected =
                e instanceof PageError
                  ? ((e.data as unknown as Page).data as SharingData)?.team?.add_form
                  : undefined;
              flushSync(() => {
                if (corrected) setSchema(corrected);
                else setError(errorMessage(e));
                setPending(false);
              });
              focusFormError(form.current, errorBox.current);
            }
          } finally {
            sending.current = false;
            if (!life.signal.aborted) setPending(false);
          }
        }}
      >
        <div className="tasks-modal__body">
          {error || schema.errors.length ? (
            <div className="tasks-modal__errors" role="alert" tabIndex={-1} ref={errorBox}>
              {error ? <p>{error}</p> : null}
              {schema.errors.map((message, index) => (
                <p key={index}>{message}</p>
              ))}
            </div>
          ) : null}
          <p className="workplace-team__hint">
            {workspace
              ? t('Wybierz istniejące konta Ancore.')
              : t('Wybierz członków tego Workspace.')}{' '}
            {t('Wszystkie wybrane osoby od razu otrzymają dostęp z tą samą rolą.')}
            {workspace ? ' ' + t('Gość ma dostęp tylko do odczytu.') : ''}
          </p>
          <fieldset className="resources-react-fieldset" disabled={pending}>
            <div className="workplace-invite__fields">
              <div className="tasks-form-field">
                <label htmlFor={pickerId}>
                  {workspace ? t('Istniejące konta Ancore') : t('Członkowie Workspace')}
                </label>
                <Picker
                  api={api}
                  url={team.candidates_url}
                  token={token}
                  sharing={!workspace}
                  inputId={pickerId}
                  errorId={peopleErrors.length ? `${pickerId}-errors` : undefined}
                  value={query}
                  selection={{ people, onRemove: (person) => changeSelection(person, true) }}
                  onSelect={changeSelection}
                  onChange={setQuery}
                />
                {peopleErrors.length ? (
                  <div className="tasks-modal__errors" id={`${pickerId}-errors`} role="alert">
                    {peopleErrors.map((message, index) => (
                      <p key={index}>{message}</p>
                    ))}
                  </div>
                ) : null}
              </div>
              <FieldControl field={role} />
            </div>
          </fieldset>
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
            {t('Anuluj')}
          </button>
          <button
            type="submit"
            className="tasks-modal__submit"
            disabled={pending || !people.length}
          >
            {pending ? t('Zapisywanie…') : workspace ? t('Dodaj do Workspace') : t('Dodaj osoby')}
          </button>
        </footer>
      </form>
    </Modal>
  );
}

function memberRoleChoices(team: SharingTeam): [string, string][] {
  const roles = new Map<string, string>([['', t('Każda rola')]]);
  team.member_roles.forEach(([role, label]) => roles.set(role, label));
  team.add_form?.fields
    .find((field) => field.name === 'role')
    ?.choices?.forEach(({ value, label }) => roles.set(value, label));
  return [...roles];
}
