import { t, locale } from '../shared/i18n';
import { ToolbarSelectionActions, Toolbar } from '../shared/DirectoryToolbar';
import { PageHeader } from '../shared/PageHeader';
import { EmptyState } from '../shared/EmptyState';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Avatar } from '../shared/Avatar';
import { Icon } from '../shared/Icon';
import { LoadingOverlay } from '../shared/LoadingOverlay';
import { useNativeSubmitLoading } from '../shared/useNativeSubmitLoading';
import { LoadMore } from '../shared/LoadMore';
import { navigate, pageRequest, type Page, type PageProps } from '../shared/page';
import { errorMessage } from '../shared/api';
import { useDirtyGuard } from '../shared/useDirtyGuard';
import CreateDialog from './WorkspaceForm';
import SettingsPage from './SettingsPage';
import type { DirectoryData, Workspace } from './types';
import { FormDialog, type FormDialogData } from '../forms/FormDialog';
import { DirectoryControls, nameSortChoices } from './DirectoryControls';

const statusChoices = [
  ['', t('Każdy status')],
  ['active', t('Aktywny')],
  ['available', t('Dostępny')],
] as const;
const sortChoices = [
  ...nameSortChoices,
  ['-members', t('Najwięcej członków')],
  ['members', t('Najmniej członków')],
] as const;
const columns = [
  ['name', t('Nazwa'), 'briefcase-business'],
  ['code', t('Kod miejsca pracy'), 'hash'],
  ['description', t('Opis'), 'align-left'],
  ['members', t('Członkowie'), 'users'],
  ['context', t('Twoja rola'), 'panels-top-left'],
  ['status', 'Status', 'circle-dot'],
];
export default function DirectoryPage(props: PageProps) {
  const [data, setData] = useState(props.initial.data as DirectoryData),
    [query, setQuery] = useState(''),
    [status, setStatus] = useState(''),
    [sort, setSort] = useState(''),
    [limit, setLimit] = useState(20),
    [selected, setSelected] = useState<Set<string>>(new Set()),
    [create, setCreate] = useState(data.create_open),
    [deleteDialog, setDeleteDialog] = useState<FormDialogData | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const life = useRef(new AbortController()),
    sending = useRef(false),
    all = useRef<HTMLInputElement>(null),
    search = useRef<HTMLInputElement>(null),
    deleteReturnFocus = useRef<HTMLElement | null>(null);
  const switching = useNativeSubmitLoading();
  useEffect(() => () => life.current.abort(), []);
  useDirtyGuard(false, busy);
  const searchTerm = query.trim().toLocaleLowerCase(locale);
  const filtered = data.rows.filter((row) => {
    if (status && status !== (row.active ? 'active' : 'available')) return false;
    return [
      row.name,
      row.code,
      row.description,
      String(row.members),
      row.role,
      row.active ? t('Aktywny') : t('Dostępny'),
      row.is_default ? t('Domyślny') : '',
    ]
      .join(' ')
      .toLocaleLowerCase(locale)
      .includes(searchTerm);
  });
  if (sort === 'name' || sort === '-name')
    filtered.sort((a, b) => a.name.localeCompare(b.name, locale) * (sort === 'name' ? 1 : -1));
  if (sort === 'members' || sort === '-members')
    filtered.sort((a, b) => (a.members - b.members) * (sort === 'members' ? 1 : -1));
  const visible = filtered.slice(0, limit),
    selectedRows = visible.filter((row) => selected.has(row.id)),
    count = selectedRows.length,
    selectedWorkspace = count === 1 ? selectedRows[0] : null;
  const editTitle =
    count !== 1
      ? t('Zaznacz jeden Workspace.')
      : !selectedWorkspace?.can_manage
        ? t('Nie masz uprawnień do edycji tego Workspace.')
        : undefined;
  const deleteTitle =
    count !== 1
      ? t('Zaznacz jeden Workspace.')
      : !selectedWorkspace?.can_delete
        ? selectedWorkspace?.delete_disabled_reason ||
          t('Nie masz uprawnień do usunięcia tego Workspace.')
        : undefined;
  useLayoutEffect(() => {
    if (all.current) all.current.indeterminate = count > 0 && count < visible.length;
  }, [count, visible.length]);
  async function load(url: string) {
    const response = await pageRequest<Page>(
      props.initial.api_url,
      url,
      props.csrfToken,
      life.current.signal,
    );
    if (response.type !== 'workspace-directory')
      throw new Error(t('Nie udało się odczytać Workspace.'));
    if (!life.current.signal.aborted) setData(response.data as DirectoryData);
    return response.data as DirectoryData;
  }
  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function resetResults() {
    setLimit(20);
    setSelected(new Set());
  }
  async function switchTo(row: Workspace) {
    if (sending.current || !switching.start()) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await pageRequest<{ redirect: string }>(
        props.initial.api_url,
        row.switch_url,
        props.csrfToken,
        life.current.signal,
        new FormData(),
      );
      if (life.current.signal.aborted) return;
      flushSync(() => setBusy(false));
      if ((await navigate(result.redirect)) === false) switching.reset();
    } catch (e) {
      switching.reset();
      if (!life.current.signal.aborted) setError(errorMessage(e));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  async function openDelete(row: Workspace, trigger: HTMLElement) {
    if (sending.current || !row.can_delete || !row.delete_url) return;
    deleteReturnFocus.current = trigger;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await pageRequest<Page>(
        props.initial.api_url,
        row.delete_url,
        props.csrfToken,
        life.current.signal,
      );
      if (life.current.signal.aborted) return;
      if (result.type !== 'workspace-form')
        throw new Error(t('Nie udało się otworzyć formularza.'));
      setDeleteDialog(result.data as FormDialogData);
    } catch (exception) {
      if (!life.current.signal.aborted) setError(errorMessage(exception));
    } finally {
      sending.current = false;
      if (!life.current.signal.aborted) setBusy(false);
    }
  }
  if (data.edit_open && data.team) {
    return (
      <SettingsPage
        key={data.team.id}
        team={data.team}
        initialTab={data.tab}
        addOpen={data.add_open}
        api={props.initial.api_url}
        token={props.csrfToken}
        onClose={() => void navigate(data.base_url)}
        onSaved={navigate}
        reload={async (url) => {
          await load(url);
        }}
      />
    );
  }
  return (
    <div
      className="workplaces-page workplaces-settings-page workplaces-management"
      data-react-screen="workspace-directory"
      aria-busy={busy}
    >
      <LoadingOverlay active={switching.pending} label={t('Przełączanie Workspace…')} />
      <a className="workplaces-skip-link" href="#workplaces-page-title">
        {t('Przejdź do listy miejsc pracy')}
      </a>
      <main className="workplaces-settings-main">
        <section
          className="workplaces-workspace workplaces-console"
          aria-labelledby="workplaces-page-title"
        >
          <h1 id="workplaces-page-title" className="u-sr-only">
            Workspace
          </h1>
          <PageHeader
            className="workplaces-task-topbar"
            heading={<span className="tasks-topbar-title">Workspace</span>}
          />
          <Toolbar
            className="tasks-filterbar--project-directory workplaces-management__toolbar"
            listType="Workspace"
            listCount={filtered.length}
            selectionCount={count}
            onClearSelection={() => setSelected(new Set())}
            singleSelectionOnly
            selectionReadOnly={
              count === 1 && !selectedWorkspace?.can_manage && !selectedWorkspace?.can_delete
            }
            filters={
              <DirectoryControls
                filter={{
                  label: t('Status Workspace'),
                  choices: statusChoices,
                  value: status,
                  onChange: (value) => {
                    setStatus(value);
                    resetResults();
                  },
                }}
                sort={{
                  label: t('Sortowanie Workspace'),
                  choices: sortChoices,
                  value: sort,
                  onChange: (value) => {
                    setSort(value);
                    resetResults();
                  },
                }}
              />
            }
            actions={
              <button
                type="button"
                className="tasks-filter-button app-action-pill app-action-primary"
                aria-haspopup="dialog"
                aria-expanded={create}
                disabled={busy}
                onClick={() => setCreate(true)}
              >
                <Icon name="plus" />
                <span>{t('Dodaj Workspace')}</span>
              </button>
            }
            selectionActions={
              <ToolbarSelectionActions
                edit={{
                  disabled: busy || !selectedWorkspace?.can_manage || !selectedWorkspace.edit_url,
                  title: editTitle,
                  'data-workplaces-edit-selected': '',
                  onClick: () => selectedWorkspace && void navigate(selectedWorkspace.edit_url),
                }}
                remove={{
                  disabled: busy || !selectedWorkspace?.can_delete || !selectedWorkspace.delete_url,
                  title: deleteTitle,
                  'aria-haspopup': 'dialog',
                  'data-workplaces-delete-selected': '',
                  onClick: (event) =>
                    selectedWorkspace && void openDelete(selectedWorkspace, event.currentTarget),
                }}
              />
            }
            search={
              <label className="tasks-search-field tasks-project-search">
                <Icon name="search" />
                <input
                  ref={search}
                  type="search"
                  placeholder={t('Szukaj Workspace')}
                  aria-label={t('Szukaj Workspace')}
                  autoComplete="off"
                  disabled={busy}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    resetResults();
                  }}
                />
              </label>
            }
          />
          {error ? (
            <div className="tasks-modal__errors" role="alert">
              {error}
            </div>
          ) : null}
          <div className="workplaces-console__body">
            {filtered.length ? (
              <section className="workplaces-directory" aria-label={t('Lista miejsc pracy')}>
                <div className="workplaces-directory__table tasks-table-wrap tasks-board tasks-directory-board tasks-directory-sheet tasks-project-sheet tasks-project-sheet--selectable workplaces-project-sheet app-data-table">
                  <section
                    className="tasks-issue-group tasks-directory-group"
                    role="table"
                    aria-label="Workspace"
                  >
                    <div
                      className="workplaces-directory__head tasks-directory-header tasks-directory-sheet__header tasks-project-sheet__header app-table-header"
                      role="row"
                    >
                      <span
                        className="workplaces-directory__cell tasks-directory-header-select tasks-directory-sheet__cell tasks-project-sheet__cell"
                        data-column="select"
                        role="columnheader"
                        onClick={(e) => {
                          if (e.target === e.currentTarget) all.current?.click();
                        }}
                      >
                        <input
                          ref={all}
                          type="checkbox"
                          className="tasks-row-checkbox"
                          aria-label={t('Zaznacz wszystkie miejsca pracy')}
                          checked={!!visible.length && count === visible.length}
                          disabled={busy || !visible.length}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setSelected((current) => {
                              const next = new Set(current);
                              visible.forEach((row) =>
                                checked ? next.add(row.id) : next.delete(row.id),
                              );
                              return next;
                            });
                          }}
                        />
                      </span>
                      <span
                        className="workplaces-directory__cell tasks-directory-sheet__cell tasks-project-sheet__cell"
                        data-column="action"
                        role="columnheader"
                        aria-label={t('Przełącz miejsce pracy')}
                      >
                        <span className="u-sr-only">{t('Przełącz miejsce pracy')}</span>
                      </span>

                      {columns.map(([key, label, icon]) => (
                        <span
                          key={key}
                          className="workplaces-directory__cell tasks-directory-sheet__cell tasks-project-sheet__cell"
                          data-column={key}
                          role="columnheader"
                        >
                          {label}
                          <Icon name={icon} />
                        </span>
                      ))}
                    </div>
                    <div
                      className="workplaces-directory__body tasks-issue-list tasks-project-list tasks-directory-list"
                      role="rowgroup"
                    >
                      {visible.map((row) => (
                        <article
                          key={row.id}
                          className={
                            'workplace-row tasks-issue-row tasks-project-row tasks-directory-row tasks-directory-sheet__row tasks-project-sheet__row app-table-row ' +
                            (row.active ? 'is-active ' : '') +
                            (selected.has(row.id) ? 'checked' : '')
                          }
                          role="row"
                          tabIndex={0}
                          aria-label={t('Zarządzaj') + ' ' + row.name}
                          aria-current={row.active ? 'true' : undefined}
                          onClick={(e) => {
                            if (
                              !busy &&
                              !e.defaultPrevented &&
                              e.button === 0 &&
                              !e.ctrlKey &&
                              !e.metaKey &&
                              !e.altKey &&
                              !e.shiftKey &&
                              !(e.target as Element).closest(
                                'a,button,input,select,textarea,label,[data-column=select],[data-column=action]',
                              ) &&
                              !getSelection()?.toString()
                            )
                              void navigate(data.base_url + '?workspace=' + row.id + '&tab=main');
                          }}
                          onKeyDown={(e) => {
                            if (
                              !busy &&
                              e.target === e.currentTarget &&
                              ['Enter', ' '].includes(e.key)
                            ) {
                              e.preventDefault();
                              void navigate(data.base_url + '?workspace=' + row.id + '&tab=main');
                            }
                          }}
                        >
                          <span
                            className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                            data-column="select"
                            role="cell"
                            onClick={(e) => {
                              if (!busy && e.target === e.currentTarget) toggle(row.id);
                            }}
                          >
                            <input
                              type="checkbox"
                              className="tasks-row-checkbox"
                              aria-label={t('Zaznacz miejsce pracy') + ' ' + row.name}
                              checked={selected.has(row.id)}
                              disabled={busy}
                              onChange={() => toggle(row.id)}
                            />
                          </span>
                          <div
                            className="workplaces-directory__cell workplace-row__open tasks-project-sheet__action tasks-directory-sheet__cell tasks-project-sheet__cell"
                            data-column="action"
                            role="cell"
                          >
                            <button
                              type="button"
                              className={
                                'tasks-project-sheet__edit-button workplace-table-icon-button ' +
                                (row.active ? 'workplace-table-icon-button--current' : '')
                              }
                              disabled={row.active || busy}
                              aria-label={
                                row.active
                                  ? row.name + ' ' + t('— bieżący workspace')
                                  : t('Przełącz na') + ' ' + row.name
                              }
                              onClick={() => void switchTo(row)}
                            >
                              <Icon name={row.active ? 'check' : 'arrow-up-right'} />
                            </button>
                          </div>

                          <span
                            className="workplaces-directory__cell workplace-row__name tasks-directory-name tasks-row-title tasks-project-row-title tasks-directory-sheet__cell tasks-project-sheet__cell"
                            data-column="name"
                            role="cell"
                          >
                            <Avatar
                              space
                              data={row.avatar}
                              className="profile-avatar--workplace workplace-row__avatar"
                            />
                            <span className="tasks-row-title-main">
                              <a
                                className="tasks-row-title-text workplaces-management__select"
                                href={data.base_url + '?workspace=' + row.id + '&tab=main'}
                                aria-label={t('Zarządzaj') + ' ' + row.name}
                              >
                                {row.name}
                              </a>
                              {row.active ? (
                                <span className="workplace-row__current-badge">{t('Bieżący')}</span>
                              ) : null}
                              {row.is_default ? (
                                <span
                                  className="workplace-row__current-badge"
                                  title={t('Domyślny Workspace')}
                                >
                                  {t('Domyślny')}
                                </span>
                              ) : null}
                            </span>
                          </span>
                          <span
                            className="workplaces-directory__cell workplace-row__code tasks-project-sheet__company tasks-directory-sheet__cell tasks-project-sheet__cell"
                            data-column="code"
                            role="cell"
                            title={row.code}
                          >
                            {row.code || '—'}
                          </span>
                          <span
                            className="workplaces-directory__cell workplace-row__description tasks-project-sheet__company tasks-directory-sheet__cell tasks-project-sheet__cell"
                            data-column="description"
                            role="cell"
                          >
                            {row.description || '—'}
                          </span>
                          <span
                            className="workplaces-directory__cell workplace-row__members tasks-directory-assignee tasks-directory-sheet__cell tasks-project-sheet__cell"
                            data-column="members"
                            role="cell"
                          >
                            <Icon name="users" />
                            <a
                              href={data.base_url + '?workspace=' + row.id}
                              aria-label={t('Zespół') + ' ' + row.name}
                            >
                              {row.members} {row.members === 1 ? t('członek') : t('członków')}
                            </a>
                          </span>
                          <span
                            className="workplaces-directory__cell workplace-row__context tasks-project-sheet__company tasks-directory-sheet__cell tasks-project-sheet__cell"
                            data-column="context"
                            role="cell"
                          >
                            {row.role}
                          </span>
                          <span
                            className={
                              'workplaces-directory__cell workplace-row__status tasks-project-sheet__status tasks-directory-sheet__cell tasks-project-sheet__cell ' +
                              (row.active ? 'is-active' : '')
                            }
                            data-column="status"
                            role="cell"
                          >
                            <span aria-hidden="true" />
                            {row.active ? t('Aktywny') : t('Dostępny')}
                          </span>
                        </article>
                      ))}
                    </div>
                  </section>
                  <LoadMore
                    loaded={visible.length}
                    total={filtered.length}
                    hasMore={visible.length < filtered.length}
                    onLoad={() => setLimit((current) => current + 20)}
                  />
                </div>
              </section>
            ) : (
              <EmptyState
                src={data.empty_illustration}
                showIllustration={!searchTerm && !status}
                title={
                  data.rows.length
                    ? t('Nie znaleziono Workspace.')
                    : t('Nie masz jeszcze miejsca pracy.')
                }
                description={
                  data.rows.length
                    ? t('Zmień wyszukiwanie lub wyczyść filtr.')
                    : t('Dodaj pierwsze miejsce pracy.')
                }
              />
            )}
          </div>
        </section>
      </main>
      {create ? (
        <CreateDialog
          schema={data.create_form}
          api={props.initial.api_url}
          token={props.csrfToken}
          action={data.base_url}
          onClose={() => setCreate(false)}
          onSaved={navigate}
        />
      ) : null}
      {deleteDialog ? (
        <FormDialog
          data={deleteDialog}
          api={props.initial.api_url}
          csrfToken={props.csrfToken}
          returnFocus={deleteReturnFocus.current}
          onClose={() => setDeleteDialog(null)}
          onSaved={(url) => {
            // Deletion can replace the active Workspace and invalidate its scoped API.
            window.location.assign(url);
          }}
        />
      ) : null}
    </div>
  );
}
