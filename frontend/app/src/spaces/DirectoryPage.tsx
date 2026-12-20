import { t } from '../shared/i18n';
import { liveSearch } from '../shared/liveSearch';
import { Pagination } from '../shared/Pagination';
import { EmptyState } from '../shared/EmptyState';
import { usePaginatedPage } from '../shared/usePaginatedPage';
import { useDirectorySelection } from '../shared/useDirectorySelection';
import { PageHeader } from '../shared/PageHeader';
import type { BannerCrop } from '../shared/banner-crop';
import {
  ToolbarSelectionActions,
  DirectoryToolbar,
  ToolbarQueryOptions,
} from '../shared/DirectoryToolbar';
import { setPageLocation } from '../shared/page';
import { useLayoutEffect, useRef, useState } from 'react';
import { Avatar, type AvatarData } from '../shared/Avatar';
import { Icon } from '../shared/Icon';
import type { PaginationData } from '../shared/Pagination';
import { Resize, useTableWidths } from '../shared/table';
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
  banner_url?: string;
  banner_preset?: string;
  banner_crop?: BannerCrop;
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
  const pager = usePaginatedPage<Data>(props);
  const { data } = pager;
  const selection = useDirectorySelection(data.results, initial);
  const [modal, setModal] = useState<FormDialogData | null>(data.modal),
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
      if (result.type !== 'form') throw new Error(t('Nie udało się otworzyć formularza.'));
      if (!life.current.signal.aborted) setModal(result.data as FormDialogData);
    } catch (exception) {
      if (!life.current.signal.aborted) setError(errorMessage(exception));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function choices(name: 'kind' | 'sort', options: readonly { value: string; label: string }[]) {
    return options.map(({ value, label }) => {
      const params = new URLSearchParams({ tab: data.tab, sort: data.sort });
      if (data.kind) params.set('kind', data.kind);
      if (data.query) params.set('q', data.query);
      if (value) params.set(name, value);
      else params.delete(name);
      return { label, url: `${data.base_url}?${params}`, active: value === data[name] };
    });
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
    ['select', t('Zaznaczenie'), ''],
    ['key', t('KLUCZ'), 'hash'],
    ['name', t('PRZESTRZEŃ'), 'layers'],
    ['visibility', t('WIDOCZNOŚĆ'), 'lock'],
    ['kind', t('RODZAJ'), 'shapes'],
    ['template', t('SZABLON'), 'layout-dashboard'],
    ['description', t('OPIS'), 'align-left'],
    ['tasks_count', t('ZADANIA'), 'list-checks'],
  ];
  const widths = [40, 96, 224, 136, 144, 184, 180, 112];
  const columns = headings.map(([key, label], index) => ({
    key,
    label,
    width: widths[index],
    grow: key === 'description',
  }));
  const sizing = useTableWidths(
    columns,
    location.pathname.split('/').filter(Boolean)[0] || 'spaces',
    // Keep widths saved before the visibility column was added.
    columns.filter(({ key }) => key !== 'visibility').map(({ key }) => key),
  );
  return (
    <div className="tasks-page tasks-list-page work-page" data-react-screen="space-directory">
      <section className="tasks-workspace" aria-busy={busy}>
        <PageHeader heading={<h1 className="tasks-topbar-title">{initial.title}</h1>} />
        <DirectoryToolbar
          method="get"
          action={data.base_url}
          listType={t('Przestrzenie')}
          listCount={data.pagination.count}
          selectionCount={selection.count}
          onClearSelection={() => selection.toggleAll(false)}
          singleSelectionOnly
          selectionReadOnly={selection.count === 1 && !editUrl && !deleteUrl}
          {...liveSearch}
          onSubmit={async (event) => {
            if (await pager.search(event)) selection.toggleAll(false);
          }}
          actions={
            <button
              type="button"
              className="tasks-filter-button app-action-pill app-action-primary"
              disabled={busy || !data.create_url}
              aria-haspopup="dialog"
              onClick={() => void openForm(data.create_url)}
            >
              <Icon name="plus" />
              {t('Utwórz przestrzeń')}
            </button>
          }
          filters={
            <ToolbarQueryOptions
              filter={{
                label: t('Filtrowanie przestrzeni'),
                field: t('Rodzaj przestrzeni'),
                active: Boolean(data.kind),
                choices: choices(
                  'kind',
                  KINDS.map(([value, label]) => ({ value, label })),
                ),
              }}
              sort={{
                label: t('Sortowanie przestrzeni'),
                current: data.sort_label,
                choices: choices('sort', data.sort_options),
              }}
              onChange={async (url, previous) => {
                if (await pager.changeQuery(url, previous)) selection.toggleAll(false);
              }}
            />
          }
          selectionActions={
            <ToolbarSelectionActions
              edit={{
                disabled: busy || !editUrl,
                'aria-haspopup': 'dialog',
                onClick: () => editUrl && void openForm(editUrl),
              }}
              remove={{
                disabled: busy || !deleteUrl,
                'aria-haspopup': 'dialog',
                onClick: () => deleteUrl && void openForm(deleteUrl),
              }}
            />
          }
          search={
            <label className="tasks-search-field tasks-project-search">
              <Icon name="search" />
              <input
                type="search"
                name="q"
                key={initial.url}
                autoComplete="off"
                defaultValue={data.query}
                placeholder={t('Szukaj przestrzeni')}
                aria-label={t('Szukaj przestrzeni')}
                maxLength={120}
              />
            </label>
          }
        >
          <input type="hidden" name="tab" value={data.tab} />
          <input type="hidden" name="kind" value={data.kind} />
          <input type="hidden" name="sort" value={data.sort} />
        </DirectoryToolbar>
        {error || pager.queryError ? (
          <p className="tasks-modal__errors" role="alert">
            {error || pager.queryError}
          </p>
        ) : null}
        <div className="work-content work-content--directory">
          <div
            ref={pager.resultsRef}
            className="tasks-table-wrap tasks-board app-data-table tasks-directory-board tasks-directory-sheet tasks-project-sheet tasks-project-sheet--selectable tasks-directory-menu-sheet tasks-spreadsheet-sheet work-space-sheet work-space-sheet--directory"
            data-directory-resize="false"
            style={sizing.style}
          >
            {data.results.length ? (
              <section
                className="tasks-directory-group"
                role="table"
                aria-label={t('Lista przestrzeni')}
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
                          aria-label={t('Zaznacz wszystkie wczytane przestrzenie')}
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
                          aria-label={t('Zaznacz przestrzeń {name}', { name: space.name })}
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
                      <span
                        className="tasks-directory-sheet__cell"
                        data-column="kind"
                        role="cell"
                        title={space.kind_label}
                      >
                        {space.kind_label}
                      </span>
                      <span
                        className="tasks-directory-sheet__cell"
                        data-column="template"
                        role="cell"
                        title={space.template_label}
                      >
                        {space.template_label}
                      </span>
                      <span
                        className="tasks-directory-sheet__cell tasks-project-sheet__description"
                        data-column="description"
                        role="cell"
                        title={space.description}
                      >
                        {space.description || t('Brak opisu')}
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
                showIllustration={!filtered}
                className="work-space-empty-state"
                src={data.illustration}
                title={
                  filtered
                    ? t('Brak pasujących przestrzeni')
                    : data.tab === 'favorites'
                      ? t('Brak ulubionych przestrzeni')
                      : data.tab === 'private'
                        ? t('Brak prywatnych przestrzeni')
                        : t('Brak przestrzeni')
                }
                description={
                  filtered
                    ? t('Zmień wyszukiwanie lub filtry.')
                    : data.tab === 'favorites'
                      ? t('Oznacz przestrzeń gwiazdką, aby pojawiła się na tej liście.')
                      : data.create_url
                        ? t('Utwórz przestrzeń i wybierz sposób pracy swojego zespołu.')
                        : t('Tutaj pojawią się przestrzenie, do których uzyskasz dostęp.')
                }
              />
            )}
            {data.pagination ? (
              <Pagination
                data={data.pagination}
                loading={pager.loading}
                error={pager.error}
                disabled={busy}
                onChange={async (target) => {
                  if (await pager.changePage(target)) selection.toggleAll(false);
                }}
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
  ['', t('Wszystkie rodzaje')],
  ['software', t('Programistyczne')],
  ['business', t('Biznesowe')],
  ['service', t('Obsługowe')],
];
