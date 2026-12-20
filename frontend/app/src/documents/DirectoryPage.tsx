import { t } from '../shared/i18n';
import { ToolbarSelectionActions, Toolbar } from '../shared/DirectoryToolbar';
import { PageHeader } from '../shared/PageHeader';
import { openRightSidebar } from '../shared/RightSidebarContent';
import { abortReadOnNavigation, setPageLocation } from '../shared/page';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Avatar } from '../shared/Avatar';
import { Dropdown } from '../shared/Dropdown';
import { Icon } from '../shared/Icon';
import { errorMessage } from '../shared/api';
import { type Page, type PageProps, navigate, pageRequest } from '../shared/page';
import { SpaceHeader } from '../spaces/SpaceHeader';
import Filters from './Filters';
import { Pagination } from '../shared/Pagination';
import Rows from './Rows';
import DocumentDialog from './DocumentDialog';
import OfficeSidebar from './OfficeSidebar';
import Sidebar from './Sidebar';
import { useActions } from './useActions';
import { useDrag } from './useDrag';
import type { DirectoryData } from './types';

export default function DirectoryPage(props: PageProps) {
  const [data, setData] = useState(props.initial.data as DirectoryData),
    [search, setSearch] = useState(data.query),
    [reading, setReading] = useState(false),
    [pendingSort, setPendingSort] = useState<string>(),
    [error, setError] = useState(''),
    [pageError, setPageError] = useState(''),
    [selected, setSelected] = useState<Set<string>>(new Set());
  const actions = useActions(props, data.modal),
    all = useRef<HTMLInputElement>(null),
    read = useRef<AbortController>(),
    serial = useRef(0),
    desired = useRef(data.query),
    pendingTarget = useRef<string>(),
    scheduledSearch = useRef<ReturnType<typeof setTimeout>>(),
    first = useRef(true),
    retry = useRef('');
  const canWrite = !props.initial.read_only && data.can_write !== false;
  const trash = data.view === 'trash';
  useLayoutEffect(() => {
    if (all.current)
      all.current.indeterminate = selected.size > 0 && selected.size < data.rows.length;
  }, [selected, data.rows]);
  const selectedRow =
    (trash || data.display === 'list') && selected.size === 1
      ? data.rows.find((row) => selected.has(row.id))
      : undefined;
  const linkedDrive = data.libraries && selectedRow?.space_linked;
  const selectedFolder = selectedRow?.row_kind === 'folder';
  const canManageSelected = canWrite && selectedRow?.can_write !== false;
  const restoreUrl = trash && canManageSelected && selectedRow?.restore_url;
  const editUrl = linkedDrive
    ? canWrite && selectedRow.space_settings_url
    : canManageSelected && selectedRow?.edit_url;
  const deleteUrl =
    canManageSelected && !linkedDrive
      ? data.libraries || selectedFolder
        ? selectedRow?.delete_url
        : selectedRow?.trash_url
      : undefined;
  const busy = reading || actions.busy;
  const searchLabel = trash
    ? t('Szukaj w koszu')
    : data.libraries
      ? t('Szukaj dysków')
      : data.office
        ? t('Szukaj dokumentów')
        : data.library
          ? t('Szukaj na dysku')
          : t('Szukaj plików');
  const editText = data.office && selectedRow?.kind === 'text';
  const confirmDelete = data.libraries
    ? t('Usuń dysk')
    : selectedFolder
      ? t('Usuń folder')
      : t('Przenieś do kosza');
  useEffect(() => () => read.current?.abort(), []);
  useEffect(() => abortReadOnNavigation(() => read.current), []);
  function url(changes: Record<string, string> = {}) {
    const params = pendingTarget.current
      ? new URLSearchParams(pendingTarget.current.split('?', 2)[1])
      : new URLSearchParams({
          ...data.filter_params,
          sort: data.sort,
          ...(!data.libraries ? { display: data.display, view: data.view } : {}),
          ...(data.library && !data.space ? { library: data.library.id } : {}),
          ...(data.folder ? { folder: data.folder.id } : {}),
        });
    params.set('q', desired.current);
    for (const [key, value] of Object.entries(changes)) params.set(key, value);
    for (const [key, value] of [...params]) if (!value) params.delete(key);
    const [path, directoryQuery] = (data.directory_url || data.base_url).split('?', 2);
    for (const [key, value] of new URLSearchParams(directoryQuery)) params.set(key, value);
    if (data.sidebar_window?.page)
      params.set('sidebar_library_page', String(data.sidebar_window.page));
    return path + '?' + params;
  }
  async function load(target: string, paging = false) {
    if (paging && (read.current || actions.busy || search.trim().slice(0, 120) !== data.query))
      return;
    if (scheduledSearch.current !== undefined) {
      clearTimeout(scheduledSearch.current);
      scheduledSearch.current = undefined;
    }
    read.current?.abort();
    const controller = new AbortController();
    read.current = controller;
    const id = ++serial.current;
    setReading(true);
    setError('');
    setPageError('');
    if (!paging) {
      retry.current = target;
      pendingTarget.current = target;
      setPendingSort(new URLSearchParams(target.split('?', 2)[1]).get('sort') ?? '');
    }
    try {
      const result = await pageRequest<Page>(
        props.initial.api_url,
        target,
        props.csrfToken,
        controller.signal,
      );
      if (result.type !== 'document-directory')
        throw new Error(t('Nie udało się odczytać katalogu.'));
      if (controller.signal.aborted || serial.current !== id) return;
      const next = result.data as DirectoryData;
      if (data.libraries && !next.libraries)
        throw new Error(t('Nie udało się odczytać listy dysków.'));
      if (next.query !== desired.current) return;
      setData(next);
      setSelected(new Set());
      setPageLocation(result.url, true);
    } catch (e) {
      if (!controller.signal.aborted && serial.current === id)
        (paging ? setPageError : setError)(errorMessage(e));
    } finally {
      if (serial.current === id) {
        read.current = undefined;
        if (!paging) {
          pendingTarget.current = undefined;
          setPendingSort(undefined);
        }
        setReading(false);
      }
    }
  }
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timer = setTimeout(() => void load(url()), 300);
    scheduledSearch.current = timer;
    return () => clearTimeout(timer);
  }, [search]);
  function query(value: string) {
    desired.current = value.trim().slice(0, 120);
    serial.current++;
    read.current?.abort();
    read.current = undefined;
    setReading(false);
    setSearch(value);
  }
  function change(values: Record<string, string>) {
    void load(url(values));
  }
  function open(target: string, files: File[] = [], trigger?: HTMLElement) {
    void actions.open(target, files, trigger);
  }
  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const drag = useDrag(
    data,
    actions.busy || !!actions.modal || !canWrite,
    (target, destination, settle) =>
      actions.act(target, { target: destination }, location.pathname + location.search, settle),
    open,
  );
  const hasLibraries = (data.sidebar_window?.count ?? data.sidebar.length) > 0;
  const hasOfficeSidebar = data.office && !trash;
  const sidebarError =
    hasOfficeSidebar && actions.returnFocus?.closest('.office-sidebar') ? actions.error : '';
  const rows = (
    <Rows
      key={data.window.page}
      data={data}
      selected={selected}
      toggle={toggle}
      selectAll={(value) => setSelected(new Set(value ? data.rows.map((row) => row.id) : []))}
      allRef={all}
      open={open}
      dragged={drag.dragged}
      drop={drag.drop}
      canWrite={canWrite}
      footer={
        <Pagination
          label={data.libraries ? t('Dyski na liście') : undefined}
          data={data.window}
          loading={reading}
          disabled={actions.busy || search.trim().slice(0, 120) !== data.query}
          error={pageError}
          onChange={(target) => void load(target, true)}
        />
      }
    />
  );
  const mainTarget = data.office
    ? 'root'
    : data.folder
      ? `folder:${data.folder.id}`
      : data.library
        ? `library:${data.library.id}`
        : undefined;
  const officeActions =
    hasOfficeSidebar && canWrite ? (
      <button
        type="button"
        className="tasks-filter-button app-action-pill app-action-primary"
        aria-controls="office-quick-create"
        disabled={actions.busy}
        onClick={() => {
          openRightSidebar();
          requestAnimationFrame(() =>
            document
              .querySelector<HTMLElement>('#office-quick-create .office-create-card')
              ?.focus(),
          );
        }}
      >
        <Icon name="plus" />
        <span>{t('Utwórz dokument')}</span>
      </button>
    ) : null;
  const driveActions =
    !data.office && !trash && canWrite ? (
      data.library ? (
        <>
          <button
            type="button"
            className="tasks-filter-button app-action-pill"
            aria-haspopup="dialog"
            onClick={(event) => open(data.upload_url, [], event?.currentTarget)}
            disabled={actions.busy}
          >
            <Icon name="upload" />
            <span>{t('Prześlij pliki')}</span>
          </button>
          <button
            type="button"
            className="tasks-filter-button app-action-pill app-action-primary"
            aria-haspopup="dialog"
            onClick={(event) => open(data.folder_create_url, [], event?.currentTarget)}
            disabled={actions.busy}
          >
            <Icon name="folder-plus" />
            <span>{t('Nowy folder')}</span>
          </button>
        </>
      ) : (
        <button
          type="button"
          className="tasks-filter-button app-action-pill app-action-primary"
          aria-haspopup="dialog"
          onClick={(event) => open(data.create_url, [], event?.currentTarget)}
          disabled={actions.busy}
        >
          <Icon name="plus" />
          <span>{t('Nowy dysk')}</span>
        </button>
      )
    ) : undefined;
  const driveMenuActions = (close: () => void) => (
    <>
      {data.library?.edit_url ? (
        <a
          className="tasks-project-menu-button"
          role={data.space ? undefined : 'menuitem'}
          href={data.library.edit_url}
          onClick={close}
        >
          <Icon name="settings-2" />
          <span>{t('Ustawienia dysku')}</span>
        </a>
      ) : null}
      {data.library_sharing_url ? (
        <a
          className="tasks-project-menu-button"
          role={data.space ? undefined : 'menuitem'}
          href={data.library_sharing_url}
          onClick={close}
        >
          <Icon name="users" />
          <span>{t('Udostępnienia dysku')}</span>
        </a>
      ) : null}
    </>
  );
  const headerActions = (
    <>
      <a
        className="tasks-tag-topbar-button tasks-tag-topbar-button--secondary"
        href={trash ? data.folder_url : data.trash_view_url}
      >
        <Icon name={trash ? 'arrow-left' : 'trash-2'} />
        <span>{trash ? t('Wróć') : t('Kosz')}</span>
      </a>
      {data.libraries && hasLibraries ? (
        <button
          type="button"
          className="tasks-tag-topbar-button tasks-tag-topbar-button--secondary"
          onClick={openRightSidebar}
        >
          <Icon name="panel-right" />
          <span>{t('Wybierz dysk')}</span>
        </button>
      ) : null}
      {!data.space && (data.library?.edit_url || data.library_sharing_url) ? (
        <Dropdown
          label={t('Więcej opcji')}
          className="tasks-section-actions"
          triggerClassName="tasks-icon-button"
          menuClass="tasks-section-menu"
          trigger={<Icon name="ellipsis" />}
        >
          {driveMenuActions}
        </Dropdown>
      ) : null}
    </>
  );
  const selectionActions = trash ? (
    <button
      type="button"
      className="tasks-filter-button"
      disabled={busy || !restoreUrl}
      onClick={() => {
        if (restoreUrl && !busy) void actions.act(restoreUrl, data.return_values);
      }}
    >
      <Icon name="rotate-ccw" />
      {t('Przywróć')}
    </button>
  ) : (
    <ToolbarSelectionActions
      edit={
        data.libraries && editUrl && !busy
          ? {
              href: editUrl,
              'aria-label': linkedDrive ? t('Edytuj przestrzeń') : undefined,
              title: linkedDrive ? t('Ustawienia przestrzeni') : undefined,
            }
          : {
              disabled: busy || !editUrl,
              'aria-haspopup': editUrl && !editText ? 'dialog' : undefined,
              onClick: (event) => {
                if (!editUrl) return;
                if (editText) void navigate(editUrl);
                else open(editUrl, [], event.currentTarget);
              },
            }
      }
      remove={{
        disabled: busy || !deleteUrl,
        'aria-haspopup': 'dialog',
        'aria-describedby': linkedDrive ? 'documents-linked-drive-hint' : undefined,
        onClick: () => {
          if (!deleteUrl || !selectedRow) return;
          window.showConfirmModal({
            title: confirmDelete,
            messageText: data.libraries
              ? t('Usunąć dysk „{name}”? Można usunąć tylko pusty dysk.', {
                  name: selectedRow.name,
                })
              : selectedFolder
                ? t('Usunąć folder „{name}”? Usunięcie pustego folderu jest trwałe.', {
                    name: selectedRow.name,
                  })
                : t('Przenieść „{name}” do kosza? Możesz później przywrócić {item}.', {
                    name: selectedRow.name,
                    item: data.office ? t('ten dokument') : t('ten plik'),
                  }),
            confirmText: confirmDelete,
            cancelText: t('Anuluj'),
            onConfirm: () =>
              void actions.act(
                deleteUrl,
                data.libraries ? {} : data.return_values,
                data.space ? location.pathname + location.search : undefined,
              ),
          });
        },
      }}
    />
  );
  return (
    <div
      className={`documents-page ${data.office ? 'office-page' : data.libraries ? 'documents-library-index' : ''}`}
      data-react-screen="document-directory"
      data-office-sidebar-unavailable={data.office && !hasOfficeSidebar ? '' : undefined}
      aria-busy={reading || actions.busy}
      {...drag.handlers}
    >
      {data.space ? (
        <SpaceHeader
          space={data.space}
          navigation={data.space.navigation}
          currentView="documents"
          heading={
            <>
              {data.space.can_manage ? (
                <a
                  href={data.space.url + 'avatar/'}
                  className="space-avatar-trigger"
                  aria-label={t('Zmień awatar przestrzeni {name}', { name: data.space.name })}
                >
                  <Avatar space data={data.space.avatar} className="space-avatar--heading" />
                </a>
              ) : (
                <Avatar space data={data.space.avatar} className="space-avatar--heading" />
              )}
              <h1 className="tasks-topbar-title work-space-title">{data.space.name}</h1>
            </>
          }
          actions={headerActions}
          menuActions={driveMenuActions}
        />
      ) : (
        <PageHeader
          className="documents-topbar"
          heading={
            data.library && !trash ? (
              <nav className="documents-breadcrumbs" aria-label={t('Ścieżka dysku')}>
                <a href={data.base_url} aria-label={t('Wszystkie dyski')}>
                  {t('Dyski')}
                </a>
                {data.breadcrumbs.map((crumb, index) => (
                  <span key={crumb.target} className="react-icon">
                    <Icon name="chevron-right" />
                    {index === data.breadcrumbs.length - 1 ? (
                      <h1 className="tasks-topbar-title">{crumb.name}</h1>
                    ) : (
                      <a
                        href={crumb.url}
                        data-doc-target={canWrite ? crumb.target : undefined}
                        data-doc-label={crumb.name}
                      >
                        {crumb.name}
                      </a>
                    )}
                  </span>
                ))}
              </nav>
            ) : (
              <h1 className="tasks-topbar-title">{props.initial.title}</h1>
            )
          }
          actions={headerActions}
        />
      )}
      <Toolbar
        className="tasks-filterbar--project-directory documents-filterbar"
        listType={
          trash
            ? t('Kosz')
            : data.libraries
              ? t('Dyski')
              : data.office
                ? t('Dokumenty')
                : t('Pliki i foldery')
        }
        listCount={data.window.count}
        selectionCount={selected.size}
        onClearSelection={() => setSelected(new Set())}
        singleSelectionOnly={!trash}
        selectionReadOnly={
          !!selectedRow && !linkedDrive && (trash ? !restoreUrl : !editUrl && !deleteUrl)
        }
        filters={
          <>
            {data.space && data.folder && !trash ? (
              <nav className="documents-breadcrumbs" aria-label={t('Ścieżka folderu')}>
                {data.breadcrumbs.map((crumb, index) => (
                  <span key={crumb.target} className="react-icon">
                    {index ? <Icon name="chevron-right" /> : null}
                    {index === data.breadcrumbs.length - 1 ? (
                      <span aria-current="page">{crumb.name}</span>
                    ) : (
                      <a
                        href={crumb.url}
                        data-doc-target={canWrite ? crumb.target : undefined}
                        data-doc-label={crumb.name}
                      >
                        {index ? crumb.name : t('Dokumenty')}
                      </a>
                    )}
                  </span>
                ))}
              </nav>
            ) : null}
            <Filters data={data} change={change} pendingSort={pendingSort} />
            {data.query && data.active_filters > 0 ? (
              <a className="tasks-filter-button" href={data.clear_url}>
                {t('Wyczyść wyszukiwanie i filtry')}
              </a>
            ) : null}
            {!data.office && !data.libraries && !trash && (data.query || data.active_filters) ? (
              <span className="app-toolbar__summary" role="status">
                {t('Wyniki ze wszystkich folderów')}{' '}
                {data.library ? t('na tym dysku') : t('i dysków w bieżącym Workspace')}.
              </span>
            ) : null}
          </>
        }
        search={
          <form
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              void load(url());
            }}
          >
            <label className="tasks-search-field tasks-project-search">
              <Icon name="search" />
              <input
                type="search"
                aria-label={searchLabel}
                placeholder={searchLabel}
                value={search}
                maxLength={120}
                onChange={(event) => query(event.target.value)}
                autoComplete="off"
              />
            </label>
          </form>
        }
        actions={data.office ? officeActions : driveActions}
        selectionTools={
          linkedDrive ? (
            <span className="app-toolbar__summary" id="documents-linked-drive-hint">
              {t('Dysk należy do przestrzeni.')}
            </span>
          ) : trash && selected.size > 1 ? (
            <span className="app-toolbar__summary" role="status">
              {t('Aby przywrócić, zaznacz jedną pozycję.')}
            </span>
          ) : null
        }
        selectionActions={selectionActions}
      />
      {error || (actions.error && !sidebarError) ? (
        <div className="tasks-modal__errors" role="alert">
          {error || actions.error}
          {error ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void load(retry.current)}
            >
              {t('Spróbuj ponownie')}
            </button>
          ) : null}
        </div>
      ) : null}
      {data.libraries ? (
        <section className="documents-main" aria-label={t('Dyski')}>
          {rows}
        </section>
      ) : data.office ? (
        <section
          className="documents-main"
          aria-label={data.office ? t('Dokumenty') : t('Dyski')}
          data-doc-target={canWrite && !trash ? mainTarget : undefined}
          data-doc-label={t('Dokumenty')}
        >
          {rows}
        </section>
      ) : (
        <>
          <section
            className={`documents-main ${drag.drop === mainTarget ? 'is-document-drop-target' : ''}`}
            aria-label={t('Pliki i foldery')}
            data-doc-target={canWrite && !trash ? mainTarget : undefined}
            data-doc-label={data.folder?.name || data.library?.name}
          >
            {rows}
          </section>
        </>
      )}
      {hasOfficeSidebar ? (
        <OfficeSidebar
          data={data}
          api={props.initial.api_url}
          token={props.csrfToken}
          canCreate={canWrite}
          busy={actions.busy}
          actionError={sidebarError}
          openedPreview={actions.modal?.preview ? actions.modal.action : undefined}
          openModal={(url, trigger) => void actions.open(url, [], trigger)}
        />
      ) : null}
      {!data.office && !data.space ? (
        <Sidebar
          data={data}
          api={props.initial.api_url}
          token={props.csrfToken}
          onPage={(next, url) => {
            // Only the sidebar changed. Keep the table, selections and scroll position.
            setData((current) => ({ ...next, rows: current.rows }));
            setPageLocation(url, true);
          }}
          readOnly={!!props.initial.read_only}
          busy={reading || actions.busy}
          openModal={open}
          drop={drag.drop}
        />
      ) : null}
      {drag.overlay}
      {actions.modal ? (
        <DocumentDialog
          key={actions.modal.action}
          data={actions.modal}
          returnFocus={actions.returnFocus}
          api={props.initial.api_url}
          token={props.csrfToken}
          files={actions.files}
          onClose={actions.close}
          onOpen={open}
          onSaved={navigate}
        />
      ) : null}
    </div>
  );
}
