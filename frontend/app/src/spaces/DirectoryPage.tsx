import { LoadMore } from '../shared/LoadMore';
import { EmptyState } from '../shared/EmptyState';
import { useLoadMorePage } from '../shared/useLoadMorePage';
import { useDirectorySelection } from '../shared/useDirectorySelection';
import { PageHeader } from '../shared/PageHeader';
import { DirectoryToolbar, ToolbarFilter, ToolbarSort } from '../shared/DirectoryToolbar';
import { setPageLocation } from '../shared/page';
import { useLayoutEffect, useRef, useState } from 'react';
import { Avatar, type AvatarData } from '../shared/Avatar';
import { Icon } from '../shared/Icon';
import type { PaginationData } from '../shared/Pagination';
import { Resize, useTableWidths } from '../shared/table';
import { Select } from '../shared/Select';
import { type Page, type PageProps, navigate, pageRequest } from '../shared/page';
import { errorMessage } from '../shared/api';
import { FormDialog, type FormDialogData } from '../forms/FormDialog';
export interface Space {
  id: number;
  name: string;
  key: string;
  slug: string;
  description: string;
  kind: string;
  kind_label: string;
  template: string;
  template_label: string;
  management: string;
  management_label: string;
  visibility: string;
  visibility_label: string;
  avatar: AvatarData;
  url: string;
  settings_url: string;
  edit_url: string;
  directory_edit_url?: string;
  directory_delete_url?: string;
  favorite_url: string;
  configuration_url: string;
  favorite: boolean;
  can_manage: boolean;
  item_count: number;
}
interface Data {
  results: Space[];
  base_url: string;
  create_url: string;
  query: string;
  tab: string;
  kind: string;
  sort: string;
  sort_label: string;
  sort_options: { value: string; label: string }[];
  pagination: PaginationData;
  illustration: string;
  modal: FormDialogData | null;
}
export default function DirectoryPage(props: PageProps) {
  const { initial, csrfToken } = props;
  const more = useLoadMorePage<Data>(props, (value) => value.pagination.next);
  const { data } = more;
  const selection = useDirectorySelection(data.results, initial);
  const [kind, setKind] = useState(data.kind),
    [modal, setModal] = useState<FormDialogData | null>(data.modal),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const modalReturnFocus = useRef<HTMLElement | null>(null),
    life = useRef(new AbortController()),
    pending = useRef(false);
  useLayoutEffect(() => () => life.current.abort(), []);
  async function openForm(url: string) {
    if (pending.current) return;
    modalReturnFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await pageRequest<Page>(initial.api_url, url, csrfToken, life.current.signal);
      if (result.type !== 'form') throw new Error('Nie udało się otworzyć formularza.');
      if (!life.current.signal.aborted) setModal(result.data as FormDialogData);
    } catch (exception) {
      if (!life.current.signal.aborted) setError(errorMessage(exception));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function close() {
    setModal(null);
    if (data.modal) setPageLocation(data.modal.return_url);
  }
  const filtered = !!(data.query || data.kind);
  const selectedSpace =
    selection.count === 1
      ? data.results.find((space) => selection.selected.has(space.id))
      : undefined;
  const editUrl = selectedSpace?.directory_edit_url;
  const deleteUrl = selectedSpace?.directory_delete_url;
  const headings = [
    ['select', 'Zaznaczenie', ''],
    ['key', 'KLUCZ', 'hash'],
    ['name', 'PRZESTRZEŃ', 'layers'],
    ['visibility', 'WIDOCZNOŚĆ', 'lock'],
    ['kind', 'RODZAJ', 'shapes'],
    ['template', 'SZABLON', 'layout-dashboard'],
    ['description', 'OPIS', 'align-left'],
    ['tasks_count', 'ZADANIA', 'list-checks'],
  ];
  const widths = [40, 150, 320, 150, 190, 220, 320, 130];
  const columns = headings.map(([key, label], index) => ({ key, label, width: widths[index] }));
  const sizing = useTableWidths(
    columns,
    location.pathname.split('/').filter(Boolean)[0] || 'spaces',
    // Keep widths saved before the visibility column was added.
    columns.filter(({ key }) => key !== 'visibility').map(({ key }) => key),
  );
  return (
    <div className="tasks-page tasks-list-page work-page" data-react-screen="space-directory">
      <section className="tasks-workspace" aria-busy={busy}>
        <PageHeader
          heading={<h1 className="tasks-topbar-title">{initial.title}</h1>}
          actions={
            <button
              type="button"
              className="tasks-tag-topbar-button tasks-tag-topbar-button--row-highlight app-action-pill"
              disabled={busy || !data.create_url}
              aria-haspopup="dialog"
              onClick={() => void openForm(data.create_url)}
            >
              <Icon name="plus" />
              Utwórz przestrzeń
            </button>
          }
        />
        <DirectoryToolbar
          method="get"
          action={data.base_url}
          listType="Przestrzenie"
          listCount={data.pagination.count}
          selectionCount={selection.count}
          switchOnSelection
          filters={
            <>
              <ToolbarFilter label="Filtrowanie przestrzeni" active={!!data.kind}>
                {(close) => (
                  <>
                    <header className="tasks-project-query-panel__header">
                      <strong>Filtry przestrzeni</strong>
                    </header>
                    <div className="tasks-project-filter-detail__body">
                      <Select
                        label="Rodzaj przestrzeni"
                        value={kind}
                        options={KINDS}
                        onChange={setKind}
                      />
                      <button type="submit" className="tasks-filter-button" onClick={close}>
                        <Icon name="list-filter" />
                        <span>Zastosuj filtry</span>
                      </button>
                    </div>
                  </>
                )}
              </ToolbarFilter>
              <ToolbarSort
                label="Sortowanie przestrzeni"
                current={data.sort_label}
                searchable={false}
              >
                {data.sort_options?.map(({ value, label }) => {
                  const params = new URLSearchParams({ tab: data.tab, sort: value });
                  if (data.kind) params.set('kind', data.kind);
                  if (data.query) params.set('q', data.query);
                  return (
                    <a
                      key={value}
                      href={`${data.base_url}?${params}`}
                      role="menuitemradio"
                      aria-checked={value === data.sort}
                      className={value === data.sort ? 'is-active' : undefined}
                    >
                      {label}
                    </a>
                  );
                })}
              </ToolbarSort>
            </>
          }
          actions={
            <>
              {editUrl ? (
                <button
                  type="button"
                  className="tasks-filter-button"
                  disabled={busy}
                  aria-haspopup="dialog"
                  onClick={() => void openForm(editUrl)}
                >
                  <Icon name="pencil" /> Edytuj
                </button>
              ) : null}
              {deleteUrl ? (
                <button
                  type="button"
                  className="tasks-filter-button"
                  disabled={busy}
                  aria-haspopup="dialog"
                  onClick={() => void openForm(deleteUrl)}
                >
                  <Icon name="trash-2" /> Usuń
                </button>
              ) : null}
            </>
          }
          search={
            <label className="tasks-search-field tasks-project-search">
              <Icon name="search" />
              <input
                type="search"
                name="q"
                defaultValue={data.query}
                placeholder="Szukaj przestrzeni"
                aria-label="Szukaj przestrzeni"
                maxLength={120}
              />
            </label>
          }
        >
          <input type="hidden" name="tab" value={data.tab} />
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="sort" value={data.sort} />
        </DirectoryToolbar>
        {error ? (
          <p className="tasks-modal__errors" role="alert">
            {error}
          </p>
        ) : null}
        <div className="work-content work-content--directory">
          <div
            className="tasks-table-wrap tasks-board app-data-table tasks-directory-board tasks-directory-sheet tasks-project-sheet tasks-project-sheet--selectable tasks-directory-menu-sheet tasks-spreadsheet-sheet work-space-sheet work-space-sheet--directory"
            data-directory-resize="false"
            style={sizing.style}
          >
            {data.results.length ? (
              <section
                className="tasks-directory-group"
                role="table"
                aria-label="Lista przestrzeni"
              >
                <div className="app-table-header tasks-directory-header" role="row">
                  {headings.map(([key, label, icon], index) => (
                    <span
                      key={key}
                      className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                      data-column={key}
                      role="columnheader"
                    >
                      {key === 'select' ? (
                        <input
                          ref={selection.allRef}
                          type="checkbox"
                          className="tasks-row-checkbox"
                          aria-label="Zaznacz wszystkie wczytane przestrzenie"
                          checked={selection.allChecked}
                          onChange={(event) => selection.toggleAll(event.target.checked)}
                        />
                      ) : (
                        <>
                          {label}
                          <Icon name={icon} />
                          <Resize
                            column={columns[index]}
                            width={sizing.widths[key] || widths[index]}
                            resize={sizing.resize}
                          />
                        </>
                      )}
                    </span>
                  ))}
                </div>
                <div className="tasks-issue-list tasks-directory-list" role="rowgroup">
                  {data.results.map((space) => (
                    <article
                      key={space.id}
                      role="row"
                      className={`tasks-issue-row app-table-row tasks-directory-row work-space-row ${selection.selected.has(space.id) ? 'checked' : ''}`}
                    >
                      <span
                        className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                        data-column="select"
                        role="cell"
                      >
                        <input
                          type="checkbox"
                          className="tasks-row-checkbox"
                          aria-label={`Zaznacz przestrzeń ${space.name}`}
                          checked={selection.selected.has(space.id)}
                          onChange={(event) => selection.toggle(space.id, event.target.checked)}
                        />
                      </span>

                      <span
                        className="tasks-directory-sheet__cell"
                        data-column="key"
                        role="cell"
                        title={space.key}
                      >
                        {space.key}
                      </span>
                      <span
                        className="tasks-directory-sheet__cell tasks-directory-name"
                        data-column="name"
                        role="cell"
                      >
                        <Avatar space data={space.avatar} />
                        <a href={space.url} title={space.name}>
                          {space.name}
                        </a>
                      </span>
                      <span
                        className="tasks-directory-sheet__cell"
                        data-column="visibility"
                        role="cell"
                        title={space.visibility_label}
                      >
                        {space.visibility_label}
                      </span>
                      <span className="tasks-directory-sheet__cell" data-column="kind" role="cell">
                        {space.kind_label}
                      </span>
                      <span
                        className="tasks-directory-sheet__cell"
                        data-column="template"
                        role="cell"
                      >
                        {space.template_label}
                      </span>
                      <span
                        className="tasks-directory-sheet__cell tasks-project-sheet__description"
                        data-column="description"
                        role="cell"
                        title={space.description}
                      >
                        {space.description || 'Brak opisu'}
                      </span>
                      <span
                        className="tasks-directory-sheet__cell tasks-project-sheet__count"
                        data-column="tasks_count"
                        role="cell"
                      >
                        {space.item_count}
                      </span>
                    </article>
                  ))}
                </div>
              </section>
            ) : (
              <EmptyState
                className="work-space-empty-state"
                src={data.illustration}
                title={
                  filtered
                    ? 'Brak pasujących przestrzeni'
                    : data.tab === 'favorites'
                      ? 'Brak ulubionych przestrzeni'
                      : data.tab === 'private'
                        ? 'Brak prywatnych przestrzeni'
                        : 'Brak przestrzeni'
                }
                description={
                  filtered
                    ? 'Zmień wyszukiwanie lub filtry.'
                    : data.tab === 'favorites'
                      ? 'Oznacz przestrzeń gwiazdką, aby pojawiła się na tej liście.'
                      : 'Utwórz przestrzeń i wybierz sposób pracy swojego zespołu.'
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
                disabled={busy}
                onLoad={() => void more.loadMore()}
              />
            ) : null}
          </div>
        </div>
      </section>
      {modal ? (
        <FormDialog
          data={modal}
          returnFocus={modalReturnFocus.current}
          api={initial.api_url}
          csrfToken={csrfToken}
          onClose={close}
          onSaved={(url) => {
            setModal(null);
            navigate(url);
          }}
        />
      ) : null}
    </div>
  );
}
const KINDS: [string, string][] = [
  ['', 'Wszystkie rodzaje'],
  ['software', 'Programistyczne'],
  ['business', 'Biznesowe'],
  ['service', 'Obsługowe'],
];
