import { t, locale } from '../shared/i18n';
import { liveSearch } from '../shared/liveSearch';
import { DirectoryToolbar, ToolbarQueryOptions } from '../shared/DirectoryToolbar';
import { Pagination } from '../shared/Pagination';
import { EmptyState } from '../shared/EmptyState';
import { useDirectorySelection } from '../shared/useDirectorySelection';
import { usePaginatedPage } from '../shared/usePaginatedPage';
import { PageHeader } from '../shared/PageHeader';
import { SettingsDirectoryActions } from '../dashboard/SettingsDirectoryActions';
import { FormDialog } from '../forms/FormDialog';
import { CatalogIcon } from '../shared/CatalogIcon';
import { Icon } from '../shared/Icon';
import { Resize, useTableWidths } from '../shared/table';
import { type PageProps, navigate } from '../shared/page';
import { usePageActions } from '../shared/usePageActions';
import { confirmDelete } from './Actions';
import type { DirectoryData } from './types';
const columns = [
  { key: 'select', label: t('Zaznaczenie'), width: 40, icon: '' },
  { key: 'name', label: t('Pulpit'), width: 320, icon: 'layout-dashboard' },
  { key: 'leader', label: t('Twórca'), width: 220, icon: 'user-round' },
  { key: 'visibility', label: t('Widoczność'), width: 190, icon: 'lock' },
  { key: 'gadgets', label: t('Gadżety'), width: 130, icon: 'layout-dashboard' },
  { key: 'description', label: t('Opis'), width: 320, icon: 'align-left', grow: true },
];
const settingsColumns = [
  columns[0],
  { ...columns[1], width: 230 },
  { key: 'key', label: t('Klucz'), width: 110, icon: 'hash' },
  ...columns.slice(2),
];
const settingsWidthKeys = columns.slice(1).map((column) => column.key);
export default function DirectoryPage(props: PageProps) {
  const { initial, csrfToken } = props;
  const { data, resultsRef, loading, error, queryError, changePage, search, changeQuery, url } =
    usePaginatedPage<DirectoryData>(props);
  const actions = usePageActions({ ...props, initial: { ...initial, url } }, data.modal);
  const { selected, count, allRef, allChecked, toggle, toggleAll } = useDirectorySelection(
    data.results,
    initial,
  );
  const settings = data.settings_directory;
  const visibleColumns = settings ? settingsColumns : columns;
  const selectedDashboard =
    count === 1 && !initial.read_only ? data.results.find(({ id }) => selected.has(id)) : undefined;
  const sizing = useTableWidths(
    visibleColumns,
    'pulpits-directory',
    settings ? settingsWidthKeys : undefined,
  );
  const filtered = !!(data.query || data.visibility),
    page = data.pagination;
  return (
    <div
      className="tasks-page tasks-list-page work-page pulpits-directory-page"
      data-react-screen="pulpit-directory"
    >
      <section className="tasks-workspace" aria-busy={actions.busy || loading}>
        <PageHeader heading={<h1 className="tasks-topbar-title">{initial.title}</h1>} />
        <DirectoryToolbar
          action={data.base_url}
          listType={t('Pulpity')}
          listCount={page.count}
          selectionCount={count}
          onClearSelection={() => toggleAll(false)}
          singleSelectionOnly
          selectionReadOnly={
            count === 1 && !selectedDashboard?.manageable && !selectedDashboard?.deletable
          }
          {...liveSearch}
          onSubmit={async (event) => {
            if (await search(event)) toggleAll(false);
          }}
          actions={
            settings ? null : (
              <button
                type="button"
                className="tasks-filter-button app-action-pill app-action-primary"
                aria-haspopup="dialog"
                disabled={actions.busy || !data.create_url}
                onClick={() => void actions.open(data.create_url)}
              >
                <Icon name="plus" />
                <span>{t('Utwórz pulpit')}</span>
              </button>
            )
          }
          selectionActions={
            <SettingsDirectoryActions
              busy={actions.busy || loading}
              editUrl={selectedDashboard?.manageable ? selectedDashboard.edit_url : undefined}
              onDelete={
                selectedDashboard?.deletable
                  ? () =>
                      confirmDelete(
                        t('Usuń pulpit'),
                        selectedDashboard.name,
                        () => void actions.act(selectedDashboard.delete_url, {}),
                      )
                  : undefined
              }
            />
          }
          filters={
            <ToolbarQueryOptions
              {...data.toolbar}
              onChange={async (url, previous) => {
                if (await changeQuery(url, previous)) toggleAll(false);
              }}
              error={queryError}
            />
          }
          search={
            <label className="tasks-search-field tasks-project-search">
              <Icon name="search" />
              <input
                name="q"
                type="search"
                maxLength={120}
                autoComplete="off"
                key={initial.url}
                defaultValue={data.query}
                placeholder={t('Szukaj pulpitu')}
                aria-label={t('Szukaj pulpitu')}
              />
            </label>
          }
        >
          {settings ? <input type="hidden" name="section" value="pulpits" /> : null}
          <input type="hidden" name="visibility" value={data.visibility} />
          <input type="hidden" name="sort" value={data.sort} />
        </DirectoryToolbar>
        {actions.error ? (
          <div className="tasks-modal__errors pulpit-page-error" role="alert">
            {actions.error}
          </div>
        ) : null}
        <div className="work-content work-content--directory">
          <div
            ref={resultsRef}
            className="tasks-table-wrap tasks-board app-data-table tasks-directory-board tasks-directory-sheet tasks-project-sheet tasks-directory-menu-sheet tasks-spreadsheet-sheet work-space-sheet pulpit-directory-sheet tasks-project-sheet--selectable"
            data-pulpit-settings-directory={settings ? '' : undefined}
            style={sizing.style}
          >
            {data.results.length ? (
              <section
                className="tasks-directory-group"
                role="table"
                aria-label={t('Lista pulpitów')}
              >
                <div className="app-table-header tasks-directory-header" role="row">
                  {visibleColumns.map((column) => (
                    <span
                      key={column.key}
                      className={`tasks-directory-sheet__cell tasks-project-sheet__cell ${column.key === 'select' ? 'tasks-directory-header-select' : ''}`}
                      data-column={column.key}
                      role="columnheader"
                    >
                      {column.key === 'select' ? (
                        <input
                          ref={allRef}
                          className="tasks-row-checkbox"
                          type="checkbox"
                          aria-label={t('Zaznacz wszystkie pulpity w widocznej liście')}
                          checked={allChecked}
                          onChange={(event) => toggleAll(event.currentTarget.checked)}
                        />
                      ) : (
                        <>
                          {column.label.toLocaleUpperCase(locale)}
                          <Icon name={column.icon} />
                          <Resize
                            column={column}
                            width={sizing.widths[column.key] || column.width}
                            resize={sizing.resize}
                          />
                        </>
                      )}
                    </span>
                  ))}
                </div>
                <div className="tasks-issue-list tasks-directory-list" role="rowgroup">
                  {data.results.map((item) => (
                    <article
                      className={`tasks-issue-row app-table-row tasks-directory-row pulpit-directory-row ${selected.has(item.id) ? 'checked' : ''}`}
                      role="row"
                      key={item.id}
                    >
                      <span
                        className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                        data-column="select"
                        role="cell"
                      >
                        <input
                          className="tasks-row-checkbox"
                          type="checkbox"
                          aria-label={t('Zaznacz pulpit {name}', { name: item.name })}
                          checked={selected.has(item.id)}
                          onChange={(event) => toggle(item.id, event.currentTarget.checked)}
                        />
                      </span>
                      <span
                        className="tasks-directory-sheet__cell tasks-directory-name"
                        data-column="name"
                        role="cell"
                      >
                        <CatalogIcon name={item.icon} color={item.color} />
                        <a href={item.url} title={item.name}>
                          {item.name}
                        </a>
                      </span>
                      {settings ? (
                        <span
                          className="tasks-directory-sheet__cell"
                          data-column="key"
                          role="cell"
                          title={item.key}
                        >
                          {item.key}
                        </span>
                      ) : null}
                      <span
                        className="tasks-directory-sheet__cell"
                        data-column="leader"
                        role="cell"
                        title={item.author}
                      >
                        {item.author}
                      </span>
                      <span
                        className="tasks-directory-sheet__cell"
                        data-column="visibility"
                        role="cell"
                        title={item.visibility_label}
                      >
                        {item.visibility_label}
                      </span>
                      <span
                        className="tasks-directory-sheet__cell tasks-project-sheet__count"
                        data-column="gadgets"
                        role="cell"
                      >
                        {item.gadget_count}
                      </span>
                      <span
                        className="tasks-directory-sheet__cell tasks-project-sheet__description"
                        data-column="description"
                        role="cell"
                        title={item.description}
                      >
                        {item.description || t('Brak opisu')}
                      </span>
                    </article>
                  ))}
                </div>
              </section>
            ) : (
              <EmptyState
                className="pulpit-directory-empty-state"
                showIllustration={!filtered}
                src={data.illustration}
                title={filtered ? t('Brak pasujących pulpitów') : t('Brak pulpitów')}
                description={
                  filtered
                    ? t('Zmień wyszukiwanie lub filtry.')
                    : settings
                      ? t('Brak pulpitów, którymi możesz zarządzać.')
                      : data.create_url
                        ? t('Utwórz pulpit z własnymi gadżetami.')
                        : t('Tutaj pojawią się udostępnione Ci pulpity.')
                }
              />
            )}
            <Pagination
              data={page}
              loading={loading}
              error={error}
              disabled={actions.busy}
              onChange={async (target) => {
                if (await changePage(target)) toggleAll(false);
              }}
            />
          </div>
        </div>
      </section>
      {actions.modal ? (
        <FormDialog
          data={actions.modal}
          returnFocus={actions.returnFocus}
          api={initial.api_url}
          csrfToken={csrfToken}
          onClose={actions.close}
          onSaved={navigate}
        />
      ) : null}
    </div>
  );
}
