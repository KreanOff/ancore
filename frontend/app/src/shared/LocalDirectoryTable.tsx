import { Pagination, paginationData, PAGE_SIZE } from './Pagination';
import { t, locale } from './i18n';
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { EmptyState } from './EmptyState';
import { Icon } from './Icon';
import { Resize, useTableWidths, type TableColumn } from './table';
import { Toolbar } from './DirectoryToolbar';
import {
  ToolbarFieldSort,
  ToolbarFilterPanel,
  ToolbarQueryClear,
  ToolbarQueryValues,
} from './ToolbarQueryPanel';

interface LocalDirectoryColumn extends TableColumn {
  icon: string;
  filterable?: boolean;
}
export interface LocalDirectoryRow<K extends string | number> {
  id: K;
  label: string;
  values: Record<string, string>;
  sortValues?: Record<string, string>;
  cells?: Record<string, ReactNode>;
}

const selectionColumn = { key: 'select', label: t('Zaznaczenie'), icon: '', width: 40 };
const normalize = (value: string) =>
  value
    .toLocaleLowerCase(locale)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l');

/** The tag directory's sheet and controls for small, already loaded settings lists. */
export function LocalDirectoryTable<K extends string | number>({
  columns,
  rows,
  segment,
  label,
  listType = label,
  searchLabel,
  emptyLabel,
  emptyDescription,
  selected,
  onSelect,
  busy,
  selectable = true,
  controls,
  context,
  actions,
  selectionActions,
  children,
}: {
  columns: LocalDirectoryColumn[];
  rows: LocalDirectoryRow<K>[];
  segment: string;
  label: string;
  listType?: string;
  searchLabel: string;
  emptyLabel: string;
  emptyDescription: string;
  selected: Set<K>;
  onSelect: (next: Set<K>) => void;
  busy: boolean;
  selectable?: boolean;
  controls?: ReactNode;
  context?: ReactNode;
  actions?: ReactNode;
  selectionActions?: ReactNode;
  children?: ReactNode;
}) {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('');
  const [filters, setFilters] = useState<Record<string, string[]>>({});
  const [filterKey, setFilterKey] = useState('');
  const resultsRef = useRef<HTMLDivElement>(null);
  const all = useRef<HTMLInputElement>(null);
  const tableColumns = [selectionColumn, ...columns];
  const sizing = useTableWidths(tableColumns, segment);
  const filterFields = columns.filter(({ filterable }) => filterable);
  const activeFields = filterFields.filter(({ key }) => filters[key]?.length);
  const defaultField = activeFields[0] ?? filterFields[0];
  const filterField = filterFields.find(({ key }) => key === filterKey) ?? defaultField;
  const selectedValues = filterField ? (filters[filterField.key] ?? []) : [];
  const filtered = !!query || activeFields.length > 0;
  const matches = rows.filter(
    (row) =>
      (!query ||
        normalize(Object.values(row.values).join(' ')).includes(normalize(query.trim()))) &&
      activeFields.every(({ key }) => filters[key].includes(row.values[key])),
  );
  const [sortKey, direction] = sort.split(':');
  if (sortKey)
    matches.sort(
      (left, right) =>
        (left.sortValues?.[sortKey] ?? left.values[sortKey] ?? '').localeCompare(
          right.sortValues?.[sortKey] ?? right.values[sortKey] ?? '',
          locale,
          {
            numeric: true,
          },
        ) * (direction === 'desc' ? -1 : 1),
    );
  const pagination = paginationData(matches.length, page, String);
  const visible = matches.slice((pagination.page - 1) * PAGE_SIZE, pagination.end);
  useLayoutEffect(() => {
    if (resultsRef.current) resultsRef.current.scrollTop = 0;
    if (page !== pagination.page) setPage(pagination.page);
  }, [page, pagination.page]);
  const selectedCount = visible.filter((row) => selected.has(row.id)).length;
  useLayoutEffect(() => {
    if (all.current)
      all.current.indeterminate = selectedCount > 0 && selectedCount < visible.length;
    if (!busy && selectedCount !== selected.size)
      onSelect(new Set(visible.filter((row) => selected.has(row.id)).map((row) => row.id)));
  }, [selectedCount, visible.length, selected, busy, onSelect]);
  function toggleFilter(key: string, value: string) {
    setPage(1);
    setFilters((current) => {
      const selectedForField = current[key] || [];
      const next = new Set(selectedForField);
      if (!value) next.clear();
      else if (!next.delete(value)) next.add(value);
      return { ...current, [key]: [...next] };
    });
    onSelect(new Set());
  }
  return (
    <>
      <Toolbar
        className="work-view-toolbar settings-directory-toolbar app-toolbar--embedded"
        listType={listType}
        listCount={matches.length}
        selectionCount={selectedCount}
        context={context}
        actions={actions ?? children}
        selectionActions={selectionActions}
        search={
          <form
            className="tasks-search-field work-view-toolbar-search"
            role="search"
            onSubmit={(event) => event.preventDefault()}
          >
            <Icon name="search" />
            <input
              type="search"
              value={query}
              placeholder={searchLabel}
              aria-label={searchLabel}
              autoComplete="off"
              onChange={(event) => {
                setPage(1);
                setQuery(event.target.value);
                onSelect(new Set());
              }}
            />
            <button type="submit" className="tasks-filter-button" aria-label={searchLabel}>
              <Icon name="arrow-right" />
            </button>
          </form>
        }
        filters={
          <>
            {controls}
            <ToolbarFilterPanel
              label={t('Filtrowanie: {label}', { label })}
              activeCount={activeFields.length}
              fields={filterFields}
              field={filterField?.key ?? ''}
              onField={setFilterKey}
              onOpen={() => setFilterKey(defaultField?.key ?? '')}
              footer={
                <ToolbarQueryClear
                  disabled={!activeFields.length}
                  onClick={() => {
                    setPage(1);
                    setFilters({});
                    onSelect(new Set());
                  }}
                >
                  {t('Wyczyść wszystkie filtry')}
                </ToolbarQueryClear>
              }
            >
              {filterField ? (
                <ToolbarQueryValues
                  key={filterField.key}
                  label={filterField.label}
                  options={[
                    { value: '', label: t('Wszystko'), selected: !selectedValues.length },
                    ...Array.from(
                      new Set(rows.map((row) => row.values[filterField.key]).filter(Boolean)),
                      (value) => ({
                        value,
                        label: value,
                        selected: selectedValues.includes(value),
                      }),
                    ),
                  ]}
                  onSelect={(value) => toggleFilter(filterField.key, value)}
                  multiple
                />
              ) : null}
            </ToolbarFilterPanel>
            <ToolbarFieldSort
              label={t('Sortowanie: {label}', { label })}
              fields={columns}
              field={sortKey}
              direction={direction === 'desc' ? 'desc' : 'asc'}
              active={!!sortKey}
              onChange={(field, order) => {
                setPage(1);
                if (field) setSort(`${field}:${order}`);
              }}
              onReset={() => {
                setPage(1);
                setSort('');
              }}
            />
          </>
        }
      />
      <div
        className={`tasks-table-wrap tasks-board tasks-directory-board tasks-directory-sheet tasks-tag-sheet tasks-spreadsheet-sheet tasks-directory-menu-sheet settings-directory-sheet app-data-table${visible.length ? '' : ' tasks-tag-board--empty'}`}
        ref={resultsRef}
        style={sizing.style}
        role="region"
        aria-label={`${label} — tabela`}
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget || busy || !selectable) return;
          if ((event.ctrlKey || event.metaKey) && event.key === 'a') {
            event.preventDefault();
            onSelect(new Set(visible.map((row) => row.id)));
          } else if (event.key === 'Escape') onSelect(new Set());
        }}
      >
        <section
          className="tasks-issue-group tasks-directory-group"
          role="table"
          aria-label={label}
        >
          <div
            className="tasks-directory-header tasks-directory-sheet__header tasks-tag-sheet__header app-table-header"
            role="row"
          >
            {tableColumns.map((column) => (
              <span
                key={column.key}
                className={`tasks-directory-sheet__cell tasks-tag-sheet__cell${column.key === 'select' ? ' tasks-directory-header-select' : ''}`}
                data-column={column.key}
                role="columnheader"
                aria-sort={
                  sortKey === column.key
                    ? direction === 'desc'
                      ? 'descending'
                      : 'ascending'
                    : undefined
                }
              >
                {column.key === 'select' ? (
                  <input
                    ref={all}
                    type="checkbox"
                    className="tasks-row-checkbox"
                    aria-label={t('Zaznacz wszystkie widoczne pozycje')}
                    disabled={busy || !selectable || !visible.length}
                    checked={visible.length > 0 && selectedCount === visible.length}
                    onChange={(event) =>
                      onSelect(
                        event.target.checked ? new Set(visible.map((row) => row.id)) : new Set(),
                      )
                    }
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
          <div
            className="tasks-issue-list tasks-section-list tasks-directory-list tasks-tag-list"
            role="rowgroup"
          >
            {visible.map((row) => (
              <div
                key={row.id}
                className={`tasks-issue-row tasks-section-row tasks-all-groups-row tasks-directory-row tasks-directory-sheet__row tasks-tag-sheet__row app-table-row${selected.has(row.id) ? ' checked' : ''}`}
                role="row"
              >
                {tableColumns.map((column) =>
                  column.key === 'select' ? (
                    <input
                      key={column.key}
                      type="checkbox"
                      className="tasks-row-checkbox tasks-directory-sheet__cell tasks-tag-sheet__cell"
                      data-column="select"
                      aria-label={t('Zaznacz: {label}', { label: row.label })}
                      disabled={busy || !selectable}
                      checked={selected.has(row.id)}
                      onChange={(event) => {
                        const next = new Set(selected);
                        if (event.target.checked) next.add(row.id);
                        else next.delete(row.id);
                        onSelect(next);
                      }}
                    />
                  ) : (
                    <span
                      key={column.key}
                      className="tasks-directory-sheet__cell tasks-tag-sheet__cell"
                      data-column={column.key}
                      role="cell"
                      title={row.values[column.key]}
                    >
                      {row.cells?.[column.key] ?? (
                        <span className="workplace-team__name">
                          {row.values[column.key] || '—'}
                        </span>
                      )}
                    </span>
                  ),
                )}
              </div>
            ))}
            {!visible.length ? (
              <EmptyState
                showIllustration={!filtered}
                className="tasks-tag-empty-state"
                illustration="tasks"
                title={filtered ? t('Nie znaleziono wyników.') : emptyLabel}
                description={
                  filtered
                    ? t('Zmień lub wyczyść filtry, aby zobaczyć inne wyniki.')
                    : emptyDescription
                }
              />
            ) : null}
          </div>
        </section>
        <Pagination
          data={pagination}
          disabled={busy}
          label={label}
          onChange={(target) => {
            setPage(Number(target));
            onSelect(new Set());
          }}
        />
      </div>
    </>
  );
}
