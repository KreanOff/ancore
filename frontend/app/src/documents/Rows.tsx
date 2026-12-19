import { t } from '../shared/i18n';
import { EmptyState } from '../shared/EmptyState';
import type { MouseEvent, ReactNode } from 'react';
import { FileName } from '../shared/FileName';
import { Icon } from '../shared/Icon';
import { DriveIcon, RowIcon } from './Icons';
import type { DirectoryData, Row } from './types';

function clickCheckboxCell(event: MouseEvent<HTMLTableCellElement>) {
  if (event.target !== event.currentTarget) return;
  const checkbox = event.currentTarget.querySelector('input');
  checkbox?.focus({ preventScroll: true });
  checkbox?.click();
}

export default function Rows({
  data,
  selected,
  toggle,
  selectAll,
  allRef,
  open,
  dragged,
  drop,
  canWrite,
  footer,
}: {
  data: DirectoryData;
  selected: Set<string>;
  toggle: (id: string) => void;
  selectAll: (value: boolean) => void;
  allRef: React.RefObject<HTMLInputElement>;
  open: (url: string) => void;
  dragged: string | null;
  drop: string | null;
  canWrite: boolean;
  footer?: ReactNode;
}) {
  const filtered = Boolean(data.query || data.active_filters);
  if (data.libraries) {
    const hasLibraries = (data.sidebar_window?.count ?? data.sidebar.length) > 0;
    return (
      <div className="documents-table-scroll">
        {data.rows.length ? (
          <>
            <table
              className="documents-table documents-libraries-table app-data-table app-data-table--native"
              aria-label={t('Lista dysków')}
            >
              <thead>
                <tr>
                  <th
                    scope="col"
                    className="app-table-control"
                    data-column="select"
                    onClick={clickCheckboxCell}
                  >
                    <input
                      ref={allRef}
                      type="checkbox"
                      className="tasks-row-checkbox"
                      aria-label={t('Zaznacz wszystkie wczytane dyski')}
                      checked={selected.size === data.rows.length}
                      onChange={(event) => selectAll(event.target.checked)}
                    />
                  </th>
                  <th scope="col">
                    <span className="documents-column-heading app-table-heading">
                      <Icon name="hard-drive" />
                      {t('Dysk')}
                    </span>
                  </th>
                  <th scope="col" data-document-column="date">
                    <span className="documents-column-heading app-table-heading">
                      <Icon name="calendar-clock" />
                      {t('Zmodyfikowano')}
                    </span>
                  </th>
                  <th scope="col" data-document-column="description">
                    <span className="documents-column-heading app-table-heading">
                      <Icon name="align-left" />
                      {t('Opis')}
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.id} className={selected.has(row.id) ? 'checked' : undefined}>
                    <td
                      className="app-table-control"
                      data-column="select"
                      onClick={clickCheckboxCell}
                    >
                      <input
                        type="checkbox"
                        className="tasks-row-checkbox"
                        aria-label={t('Zaznacz dysk {name}', { name: row.name })}
                        checked={selected.has(row.id)}
                        onChange={() => toggle(row.id)}
                      />
                    </td>
                    <td>
                      <a
                        className="documents-library-entry"
                        href={row.url}
                        title={t('Otwórz dysk: {name}', { name: row.name })}
                      >
                        <span className="documents-library-icon">
                          <DriveIcon color={row.color} />
                        </span>
                        <span className="documents-library-copy">
                          <span className="documents-library-title">{row.name}</span>
                        </span>
                      </a>
                    </td>
                    <td
                      className="documents-date"
                      data-document-column="date"
                      title={t('Zmodyfikowano: {datetime}', { datetime: row.datetime })}
                    >
                      {row.date}
                    </td>
                    <td data-document-column="description" title={row.description || undefined}>
                      {row.description || t('Brak opisu')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {footer}
          </>
        ) : (
          <EmptyState
            showIllustration={!filtered}
            illustration="drives"
            title={
              hasLibraries
                ? t('Brak pasujących dysków')
                : canWrite
                  ? t('Utwórz pierwszy dysk')
                  : t('Brak dostępnych dysków')
            }
            description={
              hasLibraries
                ? t('Zmień wyszukiwanie lub wybrane filtry.')
                : canWrite
                  ? t('Dysk to osobne miejsce na foldery i pliki, np. dla projektu lub działu.')
                  : t('Pojawią się tutaj dyski udostępnione Tobie.')
            }
          />
        )}
      </div>
    );
  }
  const grid = data.display === 'grid';
  const trash = data.view === 'trash';
  const dateLabel = trash ? t('Usunięto') : t('Zmodyfikowano');
  function click(event: MouseEvent, row: Row) {
    if (
      row.row_kind === 'document' &&
      !row.full_editor &&
      (!data.office || row.kind === 'file') &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey
    ) {
      event.preventDefault();
      open(row.url!);
    }
  }
  function label(row: Row) {
    return row.row_kind === 'folder' ? row.name : <FileName name={row.name} />;
  }
  function name(row: Row, children: ReactNode = label(row)) {
    return trash ? (
      grid ? (
        <label className="documents-card-entry">
          <input
            type="checkbox"
            className="tasks-row-checkbox"
            aria-label={t('Zaznacz {kind} {name}', {
              kind: data.office ? t('dokument') : t('plik'),
              name: row.name,
            })}
            checked={selected.has(row.id)}
            onChange={() => toggle(row.id)}
          />
          {children}
        </label>
      ) : (
        <span>{children}</span>
      )
    ) : (
      <a
        href={row.url}
        className={grid ? 'documents-card-entry' : undefined}
        target={row.full_editor ? '_blank' : undefined}
        rel={row.full_editor ? 'noopener' : undefined}
        title={row.name}
        aria-label={row.name}
        onClick={(event) => click(event, row)}
        draggable={false}
      >
        {children}
      </a>
    );
  }
  function location(row: Row) {
    return !data.office && (row.folder_name || !data.library) ? (
      <small>
        {row.folder_name}
        {!data.library ? (
          <>
            {row.folder_name ? ' · ' : ''}
            <a href={row.library_url}>{row.library_name}</a>
          </>
        ) : null}
      </small>
    ) : null;
  }
  function attrs(row: Row) {
    return {
      'data-doc-row': row.id,
      'data-doc-target': canWrite && row.can_write !== false ? row.target : undefined,
      'data-doc-label': row.name,
      draggable:
        canWrite &&
        row.can_write !== false &&
        !!row.move_url &&
        !data.office &&
        data.view !== 'trash',
      className: `${selected.has(row.id) ? 'checked' : ''} ${dragged === row.id ? 'is-document-dragging' : ''} ${drop === row.target ? 'is-document-drop-target' : ''}`,
    };
  }
  const empty = (
    <EmptyState
      showIllustration={!filtered}
      illustration="documents"
      title={
        filtered
          ? data.office
            ? t('Brak pasujących dokumentów')
            : t('Brak wyników')
          : data.view === 'trash'
            ? t('Kosz jest pusty')
            : data.view === 'starred'
              ? data.office
                ? t('Brak oznaczonych dokumentów')
                : t('Brak oznaczonych plików i folderów')
              : data.view === 'templates'
                ? t('Brak szablonów')
                : data.office
                  ? t('Twoje dokumenty w jednym miejscu')
                  : data.folder
                    ? t('Ten folder jest pusty')
                    : data.library
                      ? t('Ten dysk jest pusty')
                      : t('Brak plików')
      }
      description={
        filtered
          ? t('Zmień wyszukiwanie lub wybrane filtry.')
          : trash
            ? data.office
              ? t('Tutaj znajdziesz usunięte dokumenty.')
              : t('Tutaj znajdziesz usunięte pliki.')
            : data.view === 'starred'
              ? t('Oznacz plik lub folder gwiazdką, aby mieć go pod ręką.')
              : data.view === 'templates'
                ? t('W tym widoku znajdziesz zapisane szablony dokumentów.')
                : data.office
                  ? canWrite
                    ? t(
                        'Twórz dokumenty, arkusze, prezentacje i tablice lub prześlij swoje pliki z komputera.',
                      )
                    : t('Dokumenty pojawią się tutaj po ich dodaniu.')
                  : canWrite
                    ? t('Prześlij pliki lub utwórz folder, aby uporządkować pracę.')
                    : t('Pliki i foldery pojawią się tutaj po ich dodaniu.')
      }
    />
  );
  if (!data.rows.length) return <div className="documents-table-scroll">{empty}</div>;
  if (grid)
    return (
      <div className="documents-grid-scroll">
        <ul
          className="documents-grid"
          aria-label={data.office ? t('Dokumenty — kafelki') : t('Pliki i foldery — kafelki')}
        >
          {data.rows.map((row) => (
            <li
              key={row.id}
              {...attrs(row)}
              className={`documents-card ${row.row_kind === 'folder' ? 'documents-card--folder' : ''} ${attrs(row).className}`}
            >
              {name(
                row,
                <>
                  <span className="documents-card-preview" aria-hidden="true">
                    <RowIcon row={row} />
                    {row.row_kind !== 'folder' ? <small>{row.extension}</small> : null}
                  </span>
                  <span className="documents-card-title">{label(row)}</span>
                  <span className="documents-card-meta">
                    {row.row_kind === 'folder' ? 'Folder' : `${row.extension} · ${row.size}`}
                  </span>
                </>,
              )}
              {!data.office && (row.folder_name || !data.library) ? (
                <p className="documents-card-location">
                  {!data.library ? <a href={row.library_url}>{row.library_name}</a> : null}
                  {!data.library && row.folder_name ? ' / ' : ''}
                  {row.folder_name ? <a href={row.folder_url}>{row.folder_name}</a> : null}
                </p>
              ) : null}
              <div className="documents-card-footer">
                <span className="documents-card-date">
                  {trash ? t('Usunięto {date}', { date: row.deleted }) : row.date}
                </span>
              </div>
            </li>
          ))}
        </ul>
        {footer}
      </div>
    );
  if (data.office)
    return (
      <div className="documents-table-scroll tasks-table-wrap tasks-board tasks-directory-board tasks-directory-sheet tasks-project-sheet tasks-project-sheet--selectable office-document-sheet app-data-table">
        <div className="tasks-directory-group" role="table" aria-label={t('Lista dokumentów')}>
          <div
            className="tasks-directory-header tasks-directory-sheet__header tasks-project-sheet__header app-table-header"
            role="row"
          >
            <span
              className="tasks-directory-header-select tasks-directory-sheet__cell tasks-project-sheet__cell"
              data-column="select"
              role="columnheader"
              onClick={(e) => {
                if (e.target === e.currentTarget) selectAll(selected.size !== data.rows.length);
              }}
            >
              <input
                ref={allRef}
                type="checkbox"
                className="tasks-row-checkbox"
                aria-label={t('Zaznacz wszystkie dokumenty w widocznej liście')}
                checked={selected.size === data.rows.length}
                onChange={(e) => selectAll(e.target.checked)}
              />
            </span>
            {[
              ['name', t('Nazwa'), 'file-text'],
              ['modified', dateLabel, 'calendar-clock'],
              ['size', t('Rozmiar'), 'hard-drive'],
            ].map(([key, label, icon]) => (
              <span
                key={key}
                className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                data-column={key}
                role="columnheader"
              >
                {label}
                <Icon name={icon} />
              </span>
            ))}
          </div>
          <div className="tasks-issue-list tasks-directory-list" role="presentation">
            {data.rows.map((row) => (
              <div
                key={row.id}
                {...attrs(row)}
                className={`tasks-issue-row tasks-directory-row tasks-directory-sheet__row tasks-project-sheet__row app-table-row ${attrs(row).className}`}
                role="row"
              >
                <span
                  className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                  data-column="select"
                  role="cell"
                  onClick={(e) => {
                    if (e.target === e.currentTarget) toggle(row.id);
                  }}
                >
                  <input
                    type="checkbox"
                    className="tasks-row-checkbox"
                    aria-label={t('Zaznacz dokument {name}', { name: row.name })}
                    checked={selected.has(row.id)}
                    onChange={() => toggle(row.id)}
                  />
                </span>

                <div
                  className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                  data-column="name"
                  role="cell"
                >
                  <div className="documents-name">
                    <span className="documents-file-icon">
                      <RowIcon row={row} />
                    </span>
                    <div>{name(row)}</div>
                  </div>
                </div>
                <div
                  className="tasks-project-sheet__date tasks-directory-sheet__cell tasks-project-sheet__cell"
                  data-column="modified"
                  role="cell"
                  title={`${dateLabel}: ${trash ? row.deleted : row.datetime}`}
                >
                  {trash ? row.deleted : row.date}
                </div>
                <div
                  className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                  data-column="size"
                  role="cell"
                >
                  {row.size}
                </div>
              </div>
            ))}
          </div>
        </div>
        {footer}
      </div>
    );
  return (
    <div className="documents-table-scroll">
      <table
        className="documents-table documents-table--inline-actions app-data-table app-data-table--native"
        aria-label={t('Lista plików i folderów')}
      >
        <thead>
          <tr>
            <th
              scope="col"
              className="app-table-control"
              data-column="select"
              onClick={clickCheckboxCell}
            >
              <input
                ref={allRef}
                type="checkbox"
                className="tasks-row-checkbox"
                aria-label={t('Zaznacz wszystkie pliki i foldery w widocznej liście')}
                checked={selected.size === data.rows.length}
                onChange={(event) => selectAll(event.target.checked)}
              />
            </th>
            <th scope="col">
              <span className="documents-column-heading app-table-heading">
                <Icon name="file-text" />
                {t('Nazwa')}
              </span>
            </th>
            <th scope="col" data-document-column="date">
              <span className="documents-column-heading app-table-heading">
                <Icon name="calendar-clock" />
                {dateLabel}
              </span>
            </th>
            <th scope="col" data-document-column="size">
              <span className="documents-column-heading app-table-heading">
                <Icon name="hard-drive" />
                {t('Rozmiar')}
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row) => (
            <tr key={row.id} {...attrs(row)}>
              <td className="app-table-control" data-column="select" onClick={clickCheckboxCell}>
                <input
                  type="checkbox"
                  className="tasks-row-checkbox"
                  aria-label={t('Zaznacz {kind} {name}', {
                    kind: row.row_kind === 'folder' ? 'folder' : t('plik'),
                    name: row.name,
                  })}
                  checked={selected.has(row.id)}
                  onChange={() => toggle(row.id)}
                />
              </td>
              <td>
                <div className="documents-name">
                  <span
                    className={`documents-file-icon ${row.row_kind === 'folder' ? 'documents-file-icon--folder' : ''}`}
                  >
                    <RowIcon row={row} />
                  </span>
                  <div>
                    {name(row)}
                    {location(row)}
                  </div>
                </div>
              </td>
              <td
                className="documents-date"
                data-document-column="date"
                title={trash ? t('Usunięto: {date}', { date: row.deleted }) : undefined}
              >
                {trash ? row.deleted : row.date}
              </td>
              <td className="documents-size" data-document-column="size">
                {row.size}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {footer}
    </div>
  );
}
