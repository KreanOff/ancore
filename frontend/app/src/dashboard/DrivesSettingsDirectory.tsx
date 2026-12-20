import { t } from '../shared/i18n';
import { liveSearch } from '../shared/liveSearch';
import { DriveIcon } from '../documents/Icons';
import {
  DirectoryToolbar,
  ToolbarQueryOptions,
  type ToolbarQueryOptionsData,
} from '../shared/DirectoryToolbar';
import { EmptyState } from '../shared/EmptyState';
import { Icon } from '../shared/Icon';
import { Pagination } from '../shared/Pagination';
import { PageHeader } from '../shared/PageHeader';
import type { PaginationData } from '../shared/Pagination';
import type { PageProps } from '../shared/page';
import { useDirectorySelection } from '../shared/useDirectorySelection';
import { usePaginatedPage } from '../shared/usePaginatedPage';
import { usePageActions } from '../shared/usePageActions';
import { SettingsDirectoryActions } from './SettingsDirectoryActions';

interface Drive {
  id: number;
  name: string;
  key: string;
  color: string;
  description: string;
  visibility_label: string;
  space_linked: boolean;
  date: string;
  datetime: string;
  url: string;
  edit_url: string;
  delete_url: string;
}

interface Data {
  query: string;
  settings_url: string;
  toolbar: ToolbarQueryOptionsData;
  toolbar_params: Record<string, string>;
  drives: Drive[];
  pagination: PaginationData;
}

const headings = [
  [t('Dysk'), 'hard-drive', undefined],
  [t('Typ'), 'shapes', 'type'],
  [t('Klucz'), 'hash', 'key'],
  [t('Widoczność'), 'lock', 'visibility'],
  [t('Zmodyfikowano'), 'calendar-clock', 'date'],
  [t('Opis'), 'align-left', 'description'],
] as const;

export function DrivesSettingsDirectory({ initial, csrfToken }: PageProps) {
  const { data, resultsRef, loading, error, queryError, changePage, search, changeQuery, url } =
    usePaginatedPage<Data>({ initial, csrfToken });
  const { drives, pagination, query } = data;
  const selection = useDirectorySelection(drives, initial);
  const actions = usePageActions({ initial: { ...initial, url }, csrfToken });
  const selectedDrive =
    selection.count === 1 ? drives.find(({ id }) => selection.selected.has(id)) : undefined;
  const editUrl = initial.read_only ? undefined : selectedDrive?.edit_url;
  const deleteUrl = initial.read_only ? undefined : selectedDrive?.delete_url;
  const filtered = query || data.toolbar?.filter.active;

  function confirmDelete(name: string, url: string) {
    window.showConfirmModal({
      title: t('Usuń dysk'),
      messageText: t('Usunąć dysk „{name}”? Można usunąć tylko pusty dysk.', { name }),
      confirmText: t('Usuń dysk'),
      cancelText: t('Anuluj'),
      onConfirm: () => void actions.act(url, {}),
    });
  }

  return (
    <div
      className="documents-page documents-library-index"
      data-react-screen="settings"
      data-settings-drives-directory=""
      aria-busy={loading || actions.busy}
    >
      <PageHeader heading={<h1 className="tasks-topbar-title">{initial.title}</h1>} />
      <DirectoryToolbar
        method="get"
        action={data.settings_url}
        className="tasks-filterbar--project-directory"
        listType={t('Dyski')}
        listCount={pagination.count}
        selectionCount={selection.count}
        onClearSelection={() => selection.toggleAll(false)}
        singleSelectionOnly
        selectionReadOnly={selection.count === 1 && !editUrl && !deleteUrl}
        {...liveSearch}
        onSubmit={async (event) => {
          if (await search(event)) selection.toggleAll(false);
        }}
        filters={
          data.toolbar && (
            <ToolbarQueryOptions
              {...data.toolbar}
              onChange={async (url, previous) => {
                if (await changeQuery(url, previous)) selection.toggleAll(false);
              }}
              error={queryError}
            />
          )
        }
        selectionActions={
          <SettingsDirectoryActions
            busy={loading || actions.busy}
            editUrl={editUrl}
            onDelete={
              selectedDrive && deleteUrl
                ? () => confirmDelete(selectedDrive.name, deleteUrl)
                : undefined
            }
          />
        }
        search={
          <label className="tasks-search-field tasks-project-search">
            <Icon name="search" />
            <input
              key={initial.url}
              type="search"
              name="q"
              defaultValue={query}
              placeholder={t('Szukaj dysków')}
              aria-label={t('Szukaj dysków')}
              maxLength={120}
              autoComplete="off"
            />
          </label>
        }
      >
        <input type="hidden" name="section" value="drives" />
        {Object.entries(data.toolbar_params || {}).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
      </DirectoryToolbar>
      {actions.error ? (
        <p className="work-alert" role="alert">
          {actions.error}
        </p>
      ) : null}
      <div className="documents-main settings-spaces-directory__body">
        <div ref={resultsRef} className="documents-table-scroll">
          {drives.length ? (
            <>
              <table
                className="documents-table documents-libraries-table app-data-table app-data-table--native"
                aria-label={t('Lista dysków')}
              >
                <thead>
                  <tr>
                    <th scope="col" className="app-table-control" data-column="select">
                      <input
                        ref={selection.allRef}
                        type="checkbox"
                        className="tasks-row-checkbox"
                        aria-label={t('Zaznacz wszystkie wczytane dyski')}
                        checked={selection.allChecked}
                        onChange={(event) => selection.toggleAll(event.target.checked)}
                      />
                    </th>
                    {headings.map(([label, icon, column]) => (
                      <th key={label} scope="col" data-document-column={column}>
                        <span className="documents-column-heading app-table-heading">
                          <Icon name={icon} />
                          {label}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {drives.map((drive) => (
                    <tr
                      key={drive.id}
                      className={selection.selected.has(drive.id) ? 'checked' : undefined}
                    >
                      <td className="app-table-control" data-column="select">
                        <input
                          type="checkbox"
                          className="tasks-row-checkbox"
                          aria-label={t('Zaznacz dysk {name}', { name: drive.name })}
                          checked={selection.selected.has(drive.id)}
                          onChange={(event) => selection.toggle(drive.id, event.target.checked)}
                        />
                      </td>
                      <td>
                        <a
                          className="documents-library-entry"
                          href={drive.url}
                          title={
                            drive.edit_url
                              ? `${drive.space_linked ? t('Ustawienia przestrzeni') : t('Ustawienia dysku')}: ${drive.name}`
                              : t('Otwórz dysk: {name}', { name: drive.name })
                          }
                        >
                          <span className="documents-library-icon">
                            <DriveIcon color={drive.color} />
                          </span>
                          <span className="documents-library-copy">
                            <span className="documents-library-title">{drive.name}</span>
                          </span>
                        </a>
                      </td>
                      <td data-document-column="type">
                        {drive.space_linked ? t('Dysk Przestrzeni') : t('Samodzielny')}
                      </td>
                      <td data-document-column="key" title={drive.key}>
                        {drive.key}
                      </td>
                      <td data-document-column="visibility" title={drive.visibility_label}>
                        {drive.visibility_label}
                      </td>
                      <td
                        className="documents-date"
                        data-document-column="date"
                        title={t('Zmodyfikowano: {date}', { date: drive.datetime })}
                      >
                        {drive.date}
                      </td>
                      <td data-document-column="description" title={drive.description || undefined}>
                        {drive.description || t('Brak opisu')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination
                data={pagination}
                loading={loading}
                error={error}
                disabled={actions.busy}
                onChange={async (target) => {
                  if (await changePage(target)) selection.toggleAll(false);
                }}
                label={t('Dyski')}
              />
            </>
          ) : (
            <EmptyState
              showIllustration={!filtered}
              illustration="drives"
              title={filtered ? t('Nie znaleziono dysków.') : t('Brak dostępnych dysków.')}
              description={
                filtered
                  ? t('Zmień filtry lub wyszukiwanie.')
                  : t('Tutaj pojawią się dostępne dyski samodzielne i dyski Przestrzeni.')
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}
