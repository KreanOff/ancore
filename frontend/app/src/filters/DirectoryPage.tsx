import { LoadMore } from '../shared/LoadMore';
import { EmptyState } from '../shared/EmptyState';
import { useLoadMorePage } from '../shared/useLoadMorePage';
import { PageTabs } from '../shared/PageTabs';
import { PageHeader } from '../shared/PageHeader';
import { DirectoryToolbar } from '../shared/DirectoryToolbar';
import type { FormEvent } from 'react';
import { FormDialog } from '../forms/FormDialog';
import { Icon } from '../shared/Icon';
import { type PageProps, navigate } from '../shared/page';
import { Resize, useTableWidths } from '../shared/table';
import { usePageActions } from '../shared/usePageActions';
import type { DirectoryData } from './types';

const columns = [
  { key: 'name', label: 'Filtr', width: 320, icon: 'filter' },
  { key: 'leader', label: 'Twórca', width: 220, icon: 'user-round' },
  { key: 'visibility', label: 'Widoczność', width: 190, icon: 'lock' },
  { key: 'description', label: 'Opis', width: 320, icon: 'align-left' },
];
// Keep the saved widths under the same key after removing the favorite column.
const storageColumns = ['select', ...columns.map((column) => column.key)];
export default function DirectoryPage(props: PageProps) {
  const { initial, csrfToken } = props;
  const more = useLoadMorePage<DirectoryData>(props, (value) => value.pagination.next);
  const { data } = more;
  const settings = data.settings_directory;
  const actions = usePageActions(props, data.modal);
  const sizing = useTableWidths(columns, 'task-filters-directory', storageColumns);
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate(
      event.currentTarget.action +
        '?' +
        new URLSearchParams(
          Array.from(new FormData(event.currentTarget), ([key, value]): [string, string] => [
            key,
            String(value),
          ]),
        ),
    );
  }
  const filtered = !!data.query;
  return (
    <div
      className="tasks-page tasks-list-page work-page task-filters-page"
      data-react-screen="filter-directory"
    >
      <section className="tasks-workspace" aria-busy={actions.busy}>
        <PageHeader
          heading={<h1 className="tasks-topbar-title">{initial.title}</h1>}
          actions={
            settings ? null : (
              <a
                className="tasks-filter-button app-action-pill app-action-primary"
                href={data.search_url}
              >
                <Icon name="plus" />
                Nowe wyszukiwanie
              </a>
            )
          }
          navigation={
            settings ? null : (
              <PageTabs label="Katalog filtrów">
                {[
                  ['favorites', 'Ulubione', 'star'],
                  ['mine', 'Moje filtry', 'filter'],
                  ['shared', 'Udostępnione mi', 'users'],
                  ['all', 'Wszystkie filtry', 'list-filter'],
                ].map(([key, label, icon]) => (
                  <a
                    key={key}
                    href={`${data.filters_url}?tab=${key}`}
                    className={data.tab === key ? 'is-active' : ''}
                    aria-current={data.tab === key ? 'page' : undefined}
                  >
                    <Icon name={icon} />
                    {label}
                  </a>
                ))}
              </PageTabs>
            )
          }
        />
        <DirectoryToolbar
          action={data.filters_url}
          onSubmit={search}
          listType="Filtry"
          listCount={data.pagination.count}
          search={
            <>
              <label className="tasks-search-field tasks-project-search">
                <Icon name="search" />
                <input
                  type="search"
                  name="q"
                  defaultValue={data.query}
                  placeholder="Szukaj filtrów"
                  aria-label="Szukaj filtrów"
                />
              </label>
              <button className="tasks-filter-button" type="submit">
                Szukaj
              </button>
            </>
          }
        >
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
            className="tasks-table-wrap tasks-board app-data-table tasks-directory-board tasks-directory-sheet tasks-project-sheet tasks-directory-menu-sheet tasks-spreadsheet-sheet work-space-sheet task-filter-directory"
            style={sizing.style}
          >
            {data.results.length ? (
              <section className="tasks-directory-group" role="table" aria-label="Lista filtrów">
                <div className="app-table-header tasks-directory-header" role="row">
                  {columns.map((column) => (
                    <span
                      key={column.key}
                      className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                      role="columnheader"
                      data-column={column.key}
                    >
                      {column.label.toLocaleUpperCase('pl')}
                      <Icon name={column.icon} />
                      <Resize
                        column={column}
                        width={sizing.widths[column.key] || column.width}
                        resize={sizing.resize}
                      />
                    </span>
                  ))}
                </div>
                <div className="tasks-issue-list tasks-directory-list" role="rowgroup">
                  {data.results.map((item) => (
                    <article
                      key={item.id}
                      className="tasks-issue-row app-table-row tasks-directory-row"
                      role="row"
                    >
                      <span
                        className="tasks-directory-sheet__cell tasks-directory-name"
                        role="cell"
                        data-column="name"
                      >
                        <a href={settings ? item.edit_url : item.url} title={item.name}>
                          {item.name}
                        </a>
                      </span>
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
                        {item.description || 'Brak opisu'}
                      </span>
                    </article>
                  ))}
                </div>
              </section>
            ) : (
              <EmptyState
                className="tasks-empty-state--centered"
                src={data.illustration}
                title={
                  filtered
                    ? 'Brak pasujących filtrów'
                    : settings
                      ? 'Brak filtrów, którymi możesz zarządzać.'
                      : 'Brak filtrów'
                }
                description={
                  filtered
                    ? 'Zmień wyszukiwanie lub wyczyść jego warunki.'
                    : settings
                      ? null
                      : data.tab === 'favorites'
                        ? 'Oznacz filtr gwiazdką w menu bocznym, aby mieć go pod ręką.'
                        : data.tab === 'shared'
                          ? 'Filtry udostępnione przez inne osoby pojawią się tutaj.'
                          : 'Zapisz wyszukiwanie, aby wracać do aktualnych wyników.'
                }
              />
            )}
            {data.pagination ? (
              <LoadMore
                loaded={data.pagination.end}
                total={data.pagination.count}
                hasMore={!!data.pagination.next}
                loading={more.loading}
                error={more.error}
                disabled={actions.busy}
                onLoad={() => void more.loadMore()}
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
