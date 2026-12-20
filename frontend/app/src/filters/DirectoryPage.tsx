import { t, locale } from '../shared/i18n';
import { liveSearch } from '../shared/liveSearch';
import { Pagination } from '../shared/Pagination';
import { EmptyState } from '../shared/EmptyState';
import { usePaginatedPage } from '../shared/usePaginatedPage';
import { PageHeader } from '../shared/PageHeader';
import { DirectoryToolbar, ToolbarQueryOptions } from '../shared/DirectoryToolbar';
import { SettingsDirectoryActions } from '../dashboard/SettingsDirectoryActions';
import { FormDialog } from '../forms/FormDialog';
import { CatalogIcon } from '../shared/CatalogIcon';
import { Icon } from '../shared/Icon';
import { type PageProps, navigate } from '../shared/page';
import { Resize, useTableWidths } from '../shared/table';
import { useDirectorySelection } from '../shared/useDirectorySelection';
import { usePageActions } from '../shared/usePageActions';
import type { DirectoryData, SavedFilter } from './types';

const catalogColumns = [
  { key: 'select', label: t('Zaznaczenie'), width: 40, icon: '' },
  { key: 'name', label: t('Filtr'), width: 320, icon: 'filter' },
  { key: 'leader', label: t('Twórca'), width: 220, icon: 'user-round' },
  { key: 'visibility', label: t('Widoczność'), width: 190, icon: 'lock' },
  { key: 'description', label: t('Opis'), width: 320, icon: 'align-left', grow: true },
];
const settingsColumns = [
  catalogColumns[0],
  { ...catalogColumns[1], width: 230 },
  { key: 'key', label: t('Klucz'), width: 110, icon: 'hash' },
  ...catalogColumns.slice(2),
];
const widthKeys = catalogColumns.map((column) => column.key);
export default function DirectoryPage(props: PageProps) {
  const { initial, csrfToken } = props;
  const pager = usePaginatedPage<DirectoryData>(props);
  const { data } = pager;
  const settings = data.settings_directory;
  const columns = settings ? settingsColumns : catalogColumns;
  const actions = usePageActions(
    { ...props, initial: { ...initial, url: pager.url || initial.url } },
    data.modal,
  );
  const selection = useDirectorySelection(data.results, initial);
  const selectedFilter =
    selection.count === 1 && !initial.read_only
      ? data.results.find(({ id }) => selection.selected.has(id))
      : undefined;
  const sizing = useTableWidths(columns, 'task-filters-directory', widthKeys, settingsColumns);
  function confirmDelete(item: SavedFilter) {
    window.showConfirmModal({
      title: t('Usuń filtr'),
      messageText: t('Usunąć „{name}”?', { name: item.name }),
      confirmText: t('Usuń filtr'),
      cancelText: t('Anuluj'),
      confirmClass: 'btn-danger',
      onConfirm: () => void actions.act(item.delete_url, { return_to: data.list_url }),
    });
  }
  const filtered = !!(data.query || data.visibility);
  return (
    <div
      className="tasks-page tasks-list-page work-page task-filters-page"
      data-react-screen="filter-directory"
    >
      <section className="tasks-workspace" aria-busy={actions.busy}>
        <PageHeader heading={<h1 className="tasks-topbar-title">{initial.title}</h1>} />
        <DirectoryToolbar
          action={data.filters_url}
          listType={t('Filtry')}
          listCount={data.pagination.count}
          selectionCount={selection.count}
          onClearSelection={() => selection.toggleAll(false)}
          singleSelectionOnly
          selectionReadOnly={
            selection.count === 1 && !selectedFilter?.editable && !selectedFilter?.deletable
          }
          {...liveSearch}
          onSubmit={async (event) => {
            if (await pager.search(event)) selection.toggleAll(false);
          }}
          actions={
            settings ? null : (
              <a
                className="tasks-filter-button app-action-pill app-action-primary"
                href={data.search_url}
              >
                <Icon name="plus" />
                {t('Nowe wyszukiwanie')}
              </a>
            )
          }
          selectionActions={
            <SettingsDirectoryActions
              editUrl={selectedFilter?.editable ? selectedFilter.edit_url : undefined}
              onDelete={
                selectedFilter?.deletable && selectedFilter.delete_url
                  ? () => confirmDelete(selectedFilter)
                  : undefined
              }
              busy={actions.busy || pager.loading}
            />
          }
          filters={
            <ToolbarQueryOptions
              {...data.toolbar}
              onChange={async (url, previous) => {
                if (await pager.changeQuery(url, previous)) selection.toggleAll(false);
              }}
              error={pager.queryError}
            />
          }
          search={
            <label className="tasks-search-field tasks-project-search">
              <Icon name="search" />
              <input
                type="search"
                name="q"
                maxLength={120}
                autoComplete="off"
                key={initial.url}
                defaultValue={data.query}
                placeholder={t('Szukaj filtrów')}
                aria-label={t('Szukaj filtrów')}
              />
            </label>
          }
        >
          <input type="hidden" name="filter_visibility" value={data.visibility} />
          <input type="hidden" name="sort" value={data.sort} />
          {settings ? (
            <input type="hidden" name="section" value="filters" />
          ) : (
            <input type="hidden" name="tab" value={data.tab} />
          )}
        </DirectoryToolbar>
        {actions.error ? (
          <div className="tasks-modal__errors task-filter-query-error" role="alert">
            {actions.error}
          </div>
        ) : null}
        <div className="work-content work-content--directory">
          <div
            ref={pager.resultsRef}
            className={`tasks-table-wrap tasks-board app-data-table tasks-directory-board tasks-directory-sheet tasks-project-sheet tasks-directory-menu-sheet tasks-spreadsheet-sheet work-space-sheet task-filter-directory tasks-project-sheet--selectable${settings ? ' task-filter-directory--settings' : ''}`}
            style={sizing.style}
          >
            {data.results.length ? (
              <section
                className="tasks-directory-group"
                role="table"
                aria-label={t('Lista filtrów')}
              >
                <div className="app-table-header tasks-directory-header" role="row">
                  {columns.map((column) => (
                    <span
                      key={column.key}
                      className={`tasks-directory-sheet__cell tasks-project-sheet__cell${column.key === 'select' ? ' tasks-directory-header-select' : ''}`}
                      role="columnheader"
                      data-column={column.key}
                    >
                      {column.key === 'select' ? (
                        <input
                          ref={selection.allRef}
                          type="checkbox"
                          className="tasks-row-checkbox"
                          aria-label={t('Zaznacz wszystkie wczytane filtry')}
                          checked={selection.allChecked}
                          onChange={(event) => selection.toggleAll(event.currentTarget.checked)}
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
                      key={item.id}
                      className={`tasks-issue-row app-table-row tasks-directory-row${selection.selected.has(item.id) ? ' checked' : ''}`}
                      role="row"
                    >
                      <span
                        className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                        role="cell"
                        data-column="select"
                      >
                        <input
                          type="checkbox"
                          className="tasks-row-checkbox"
                          aria-label={t('Zaznacz filtr {name}', { name: item.name })}
                          checked={selection.selected.has(item.id)}
                          onChange={(event) =>
                            selection.toggle(item.id, event.currentTarget.checked)
                          }
                        />
                      </span>
                      <span
                        className="tasks-directory-sheet__cell tasks-directory-name"
                        role="cell"
                        data-column="name"
                      >
                        <CatalogIcon name={item.icon} color={item.color} />
                        <a href={settings ? item.edit_url : item.url} title={item.name}>
                          {item.name}
                        </a>
                      </span>
                      {settings ? (
                        <span
                          className="tasks-directory-sheet__cell"
                          role="cell"
                          data-column="key"
                          title={item.key}
                        >
                          {item.key}
                        </span>
                      ) : null}
                      <span
                        className="tasks-directory-sheet__cell"
                        role="cell"
                        data-column="leader"
                      >
                        {item.author}
                      </span>
                      <span
                        className="tasks-directory-sheet__cell"
                        role="cell"
                        data-column="visibility"
                      >
                        {item.visibility_label}
                      </span>
                      <span
                        className="tasks-directory-sheet__cell tasks-project-sheet__description"
                        role="cell"
                        data-column="description"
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
                className="tasks-empty-state--centered"
                src={data.illustration}
                showIllustration={!filtered}
                title={
                  filtered
                    ? t('Brak pasujących filtrów')
                    : settings
                      ? t('Brak filtrów, którymi możesz zarządzać.')
                      : t('Brak filtrów')
                }
                description={
                  filtered
                    ? t('Zmień wyszukiwanie lub wyczyść jego warunki.')
                    : data.tab === 'favorites'
                      ? t('Oznacz filtr gwiazdką, aby mieć go pod ręką.')
                      : data.tab === 'shared'
                        ? t('Filtry udostępnione przez inne osoby pojawią się tutaj.')
                        : initial.read_only
                          ? t('W tym Workspace masz dostęp tylko do odczytu.')
                          : settings
                            ? t(
                                'W katalogu Filtry zapisz wyszukiwanie, aby wracać do jego aktualnych wyników.',
                              )
                            : t('Zapisz wyszukiwanie, aby wracać do aktualnych wyników.')
                }
              />
            )}
            {data.pagination ? (
              <Pagination
                data={data.pagination}
                loading={pager.loading}
                error={pager.error}
                disabled={actions.busy}
                onChange={async (target) => {
                  if (await pager.changePage(target)) selection.toggleAll(false);
                }}
              />
            ) : null}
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
