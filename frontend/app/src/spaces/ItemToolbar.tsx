import { locale, t } from '../shared/i18n';
import { liveSearch } from '../shared/liveSearch';
import { issueTypeBadgeStyle } from '../shared/issue-type-color';
import { statusColorStyle } from '../shared/status-color';
import { type ReactNode, useId, useRef, useState } from 'react';
import { ViewToolbar } from './ViewToolbar';
import { ToolbarFilter, ToolbarSort } from '../shared/DirectoryToolbar';
import { Icon } from '../shared/Icon';
import type { DetailData } from './types';

const FILTERS = [
  {
    key: 'work_type',
    label: t('Typ zgłoszenia'),
    icon: 'shapes',
    search: t('Szukaj typu zgłoszenia'),
  },
  { key: 'assignee', label: t('Wykonawca'), icon: 'user-round', search: t('Szukaj wykonawcy') },
  { key: 'status', label: 'Status', icon: 'list', search: t('Szukaj statusu') },
  { key: 'priority', label: t('Priorytet'), icon: 'flag', search: t('Szukaj priorytetu') },
  { key: 'blocked', label: t('Blokada'), icon: 'circle-alert', search: t('Szukaj opcji blokady') },
] as const;
type FilterKey = (typeof FILTERS)[number]['key'];
const FILTER_KEYS = [...FILTERS.map(({ key }) => key), 'summary'] as const;
type FilterKeyWithSummary = (typeof FILTER_KEYS)[number];
type FilterSelection = Partial<Record<FilterKeyWithSummary, string[]>>;
export type FilterUrlChange = (
  target: string,
  operation?: 'filter' | 'sort' | 'search',
) => Promise<void>;
const matches = (text: string, query: string) =>
  text.toLocaleLowerCase(locale).includes(query.trim().toLocaleLowerCase(locale));

export function itemFilterValues(data: Pick<DetailData, 'filters' | 'filter_values'>, key: string) {
  const legacy = data.filters[key];
  return data.filter_values?.[key] ?? (legacy ? [legacy] : []);
}

export function hasItemFilters(data: Pick<DetailData, 'filters' | 'filter_values'>) {
  return Object.keys(data.filters).some((key) => itemFilterValues(data, key).length > 0);
}

function itemQueryUrl(url: string, values: Record<string, string | readonly string[]>) {
  const next = new URL(url, location.origin);
  next.searchParams.delete('page');
  next.searchParams.delete('timeline_limit');
  [...next.searchParams.keys()]
    .filter((key) => /^(?:list_limit_|backlog_limit_|board_limit_|backlog_page_)/.test(key))
    .forEach((key) => next.searchParams.delete(key));
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === 'string' && value) {
      next.searchParams.set(key, value);
    } else {
      next.searchParams.delete(key);
      if (typeof value !== 'string') {
        value.forEach((item) => next.searchParams.append(key, item));
      }
    }
  }
  return next.pathname + next.search;
}

export function ItemToolbar({
  data,
  url,
  children,
  context,
  actions,
  searchLabel = t('Szukaj zadań'),
  selectionCount,
  onClearSelection,
  singleSelectionOnly,
  selectionReadOnly,
  selectionTools,
  selectionActions,
  switchOnSelection,
  onFilterUrlChange,
}: {
  data: DetailData;
  url: string;
  onFilterUrlChange: FilterUrlChange;
  children?: ReactNode;
  context?: ReactNode;
  actions?: ReactNode;
  searchLabel?: string;
  selectionCount?: number;
  onClearSelection?: () => void;
  singleSelectionOnly?: boolean;
  selectionReadOnly?: boolean;
  selectionTools?: ReactNode;
  selectionActions?: ReactNode;
  switchOnSelection?: boolean;
}) {
  return (
    <ViewToolbar
      className="work-item-toolbar app-toolbar--embedded"
      listType={t('Zadania')}
      listCount={data.item_count}
      selectionCount={selectionCount}
      onClearSelection={onClearSelection}
      singleSelectionOnly={singleSelectionOnly}
      selectionReadOnly={selectionReadOnly}
      context={context}
      actions={actions}
      selectionTools={selectionTools}
      selectionActions={selectionActions}
      switchOnSelection={switchOnSelection}
      search={
        <form
          className="tasks-search-field work-view-toolbar-search"
          role="search"
          {...liveSearch}
          onSubmit={(event) => {
            event.preventDefault();
            const query = new FormData(event.currentTarget).get('q');
            void onFilterUrlChange(
              itemQueryUrl(url, { q: typeof query === 'string' ? query.trim() : '' }),
              'search',
            );
          }}
        >
          <Icon name="search" />
          <input
            type="search"
            name="q"
            defaultValue={data.filters.q}
            placeholder={searchLabel}
            aria-label={searchLabel}
            autoComplete="off"
            maxLength={120}
          />
        </form>
      }
    >
      <ItemFiltering data={data} url={url} onFilterUrlChange={onFilterUrlChange} />
      <ItemSorting sort={data.sort} url={url} onFilterUrlChange={onFilterUrlChange} />
      {children}
      <ItemSummaryFilter data={data} url={url} onFilterUrlChange={onFilterUrlChange} />
    </ViewToolbar>
  );
}

const SORT_DIRECTIONS = [
  { value: 'asc', label: t('Rosnąco'), icon: 'arrow-up-narrow-wide' },
  { value: 'desc', label: t('Malejąco'), icon: 'arrow-down-wide-narrow' },
] as const;

export function ItemSorting({
  sort,
  url,
  onFilterUrlChange,
}: {
  sort: DetailData['sort'];
  url: string;
  onFilterUrlChange: FilterUrlChange;
}) {
  const [query, setQuery] = useState('');
  const [showDirections, setShowDirections] = useState(false);
  const [pending, setPending] = useState<{ value: string } | null>(null);
  const request = useRef<typeof pending>(null);
  const visibleValue = (pending?.value ?? sort.value) || sort.default;
  const active = visibleValue !== sort.default;
  const separator = visibleValue.lastIndexOf('_');
  const field = visibleValue.slice(0, separator);
  const direction = visibleValue.slice(separator + 1);
  const label = sort.fields.find((option) => option.value === field)?.label ?? sort.label;
  const sortLabel = t('Sortowanie: {label}, {value}', {
    label,
    value: direction === 'asc' ? t('rosnąco') : t('malejąco'),
  });
  const fields = sort.fields.filter((option) => matches(option.label, query));
  const search = useRef<HTMLInputElement>(null);
  const fieldList = useRef<HTMLDivElement>(null);
  const directionList = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const directionsId = useId();

  function applySort(value: string) {
    if (value && value === visibleValue) return;
    const change = { value };
    request.current = change;
    setPending(change);
    const finish = () => {
      if (request.current !== change) return;
      request.current = null;
      setPending(null);
    };
    void onFilterUrlChange(itemQueryUrl(url, { sort: value }), 'sort').then(finish, finish);
  }

  return (
    <ToolbarSort
      label={sortLabel}
      current={label}
      active={active}
      triggerProps={{ title: sortLabel }}
      role="dialog"
      className="tasks-project-sort-builder"
      menuClass="tasks-project-query-panel space-task-query space-task-sort"
      onOpen={() => {
        setQuery('');
        setShowDirections(false);
      }}
    >
      <div className="space-task-query__fields">
        <label className="tasks-project-query-search space-task-query__search">
          <Icon name="search" />
          <input
            ref={search}
            type="search"
            placeholder={t('Szukaj pola')}
            aria-label={t('Szukaj pola sortowania')}
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <div
          className="tasks-project-filter-field-list"
          role="radiogroup"
          aria-label={t('Pole sortowania')}
          ref={fieldList}
        >
          {fields.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={field === option.value}
              aria-controls={directionsId}
              onClick={() => {
                applySort(`${option.value}_${direction}`);
                setShowDirections(true);
                requestAnimationFrame(() => {
                  if (back.current?.getClientRects().length)
                    directionList.current
                      ?.querySelector<HTMLButtonElement>('[aria-checked="true"]')
                      ?.focus({ preventScroll: true });
                });
              }}
            >
              <span className="tasks-project-query-field-icon">
                <Icon name={option.icon} />
              </span>
              <span>
                <strong>{option.label}</strong>
              </span>
              <Icon name="chevron-right" />
            </button>
          ))}
          {!fields.length ? (
            <p className="tasks-project-filter-menu-empty" role="status">
              {t('Brak pasujących pól')}
            </p>
          ) : null}
        </div>
      </div>
      <div
        id={directionsId}
        className="space-task-query__options"
        data-space-query-show-options={showDirections ? '' : undefined}
      >
        <header className="tasks-project-query-panel__header tasks-project-query-panel__header--main space-task-query__options-header">
          <button
            ref={back}
            type="button"
            className="tasks-project-query-panel__back space-task-query__back"
            aria-label={t('Wróć do pól sortowania')}
            onClick={() => {
              setShowDirections(false);
              requestAnimationFrame(() => {
                const checked =
                  fieldList.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]');
                (checked ?? search.current)?.focus({ preventScroll: true });
              });
            }}
          >
            <Icon name="arrow-left" />
          </button>
          <strong>{t('Kierunek sortowania')}</strong>
        </header>
        <div
          className="tasks-project-filter-choice-list"
          role="radiogroup"
          aria-label={t('Kierunek sortowania')}
          ref={directionList}
        >
          {SORT_DIRECTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={direction === option.value}
              className={`tasks-project-filter-choice${direction === option.value ? ' is-active' : ''}`}
              onClick={() => applySort(`${field}_${option.value}`)}
            >
              <span className="space-task-query__indicator" aria-hidden="true" />
              <span>
                <Icon name={option.icon} />
                <span>{option.label}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
      <footer className="space-task-query__footer">
        <button
          type="button"
          className="tasks-project-query-panel__clear"
          aria-disabled={!active}
          onClick={() => {
            if (active) applySort('');
          }}
        >
          {t('Domyślnie')}
        </button>
      </footer>
    </ToolbarSort>
  );
}

export function ItemSummaryFilter({
  data,
  url,
  onFilterUrlChange,
}: {
  data: Pick<DetailData, 'filters' | 'summary_filter_label'>;
  url: string;
  onFilterUrlChange: FilterUrlChange;
}) {
  if (!data.filters.summary) return null;
  return (
    <div className="app-toolbar__summary" role="status">
      <span>{data.summary_filter_label}</span>
      <button
        type="button"
        className="tasks-filter-button"
        aria-label={t('Usuń filtr: {summary_filter_label}', {
          summary_filter_label: data.summary_filter_label,
        })}
        onClick={() => void onFilterUrlChange(itemQueryUrl(url, { summary: '' }))}
      >
        <Icon name="x" />
        {t('Usuń filtr')}
      </button>
    </div>
  );
}

export function ItemFiltering({
  data,
  url,
  onFilterUrlChange,
}: {
  data: Pick<
    DetailData,
    | 'filters'
    | 'filter_options'
    | 'filter_values'
    | 'type_icons'
    | 'type_colors'
    | 'status_appearance'
    | 'summary_filter_label'
  >;
  url: string;
  onFilterUrlChange: FilterUrlChange;
}) {
  const [panelField, setPanelField] = useState<{ key: FilterKey | null; showOptions: boolean }>({
    key: null,
    showOptions: false,
  });
  const [optionQuery, setOptionQuery] = useState('');
  const [pendingValues, setPendingValues] = useState<FilterSelection>({});
  const pendingRef = useRef<FilterSelection>({});
  const applied = (key: string) => itemFilterValues(data, key);
  const selected = (key: FilterKeyWithSummary) => pendingValues[key] ?? applied(key);
  const availableFilters = FILTERS.filter(({ key }) => data.filter_options[key]?.length);
  const defaultField =
    availableFilters.find(({ key }) => selected(key).length) ?? availableFilters[0];
  const field = availableFilters.find(({ key }) => key === panelField.key) ?? defaultField;
  const active =
    availableFilters.filter(({ key }) => selected(key).length).length +
    (selected('summary').length ? 1 : 0);
  const selectedOptions = field ? selected(field.key) : [];
  const options = field
    ? data.filter_options[field.key].filter(([, label]) => matches(label, optionQuery))
    : [];
  const fieldsRef = useRef<HTMLDivElement>(null);
  const optionSearchRef = useRef<HTMLInputElement>(null);
  const clearRef = useRef<HTMLButtonElement>(null);
  const optionsId = useId();

  function applyFilters(changes: FilterSelection) {
    const updated = { ...pendingRef.current, ...changes };
    pendingRef.current = updated;
    setPendingValues(updated);
    const finish = () => {
      if (pendingRef.current !== updated) return;
      pendingRef.current = {};
      setPendingValues({});
    };
    void onFilterUrlChange(itemQueryUrl(url, updated)).then(finish, finish);
  }

  function toggleOption(key: FilterKey, value: string) {
    const values = pendingRef.current[key] ?? applied(key);
    if (!value && !values.length) return;
    const next = !value
      ? []
      : values.includes(value)
        ? values.filter((item) => item !== value)
        : [...values, value];
    applyFilters({ [key]: next });
  }

  return (
    <ToolbarFilter
      label={t('Filtrowanie zadań')}
      activeCount={active}
      triggerProps={{ title: t('Filtruj zadania') }}
      layer
      className="tasks-project-filter-builder"
      menuClass="tasks-project-query-panel tasks-project-filter-panel space-task-query space-task-filter"
      onOpen={() => {
        setPanelField({ key: defaultField?.key ?? null, showOptions: false });
        setOptionQuery('');
      }}
    >
      <>
        <div className="space-task-query__fields" role="group" aria-label={t('Pola filtrów')}>
          <div className="tasks-project-filter-field-list" ref={fieldsRef}>
            {availableFilters.map((option) => (
              <button
                key={option.key}
                type="button"
                data-filter-field={option.key}
                aria-label={t('Filtr: {label}', { label: option.label })}
                aria-pressed={field?.key === option.key}
                aria-controls={optionsId}
                onClick={() => {
                  setPanelField({ key: option.key, showOptions: true });
                  if (field?.key !== option.key) setOptionQuery('');
                  requestAnimationFrame(() =>
                    optionSearchRef.current?.focus({ preventScroll: true }),
                  );
                }}
              >
                <span className="tasks-project-query-field-icon">
                  <Icon name={option.icon} />
                </span>
                <span>
                  <strong>{option.label}</strong>
                </span>
                <Icon name="chevron-right" />
              </button>
            ))}
            {selected('summary').length ? (
              <button
                type="button"
                aria-label={t('Usuń filtr: {summary_filter_label}', {
                  summary_filter_label: data.summary_filter_label,
                })}
                onClick={() => {
                  applyFilters({ summary: [] });
                  requestAnimationFrame(() => clearRef.current?.focus({ preventScroll: true }));
                }}
              >
                <span className="tasks-project-query-field-icon">
                  <Icon name="chart-no-axes-combined" />
                </span>
                <span>
                  <strong>{t('Podsumowanie')}</strong>
                </span>
                <Icon name="x" />
              </button>
            ) : null}
            {!availableFilters.length && !selected('summary').length ? (
              <p className="tasks-project-filter-menu-empty" role="status">
                {t('Brak dostępnych pól')}
              </p>
            ) : null}
          </div>
        </div>
        <div
          id={optionsId}
          className="space-task-query__options"
          data-space-query-show-options={panelField.showOptions ? '' : undefined}
        >
          {field ? (
            <>
              <header className="tasks-project-query-panel__header tasks-project-query-panel__header--main space-task-query__options-header">
                <button
                  type="button"
                  className="tasks-project-query-panel__back space-task-query__back"
                  aria-label={t('Wróć do pól filtrów')}
                  onClick={() => {
                    setPanelField({ key: field.key, showOptions: false });
                    setOptionQuery('');
                    requestAnimationFrame(() => {
                      fieldsRef.current
                        ?.querySelector<HTMLButtonElement>(`[data-filter-field="${field.key}"]`)
                        ?.focus({ preventScroll: true });
                    });
                  }}
                >
                  <Icon name="arrow-left" />
                </button>
                <strong>{field.label}</strong>
              </header>
              <label className="tasks-project-query-search space-task-query__search">
                <Icon name="search" />
                <input
                  ref={optionSearchRef}
                  type="search"
                  placeholder={field.search}
                  aria-label={field.search}
                  autoComplete="off"
                  value={optionQuery}
                  onChange={(event) => setOptionQuery(event.target.value)}
                />
              </label>
              <div
                className="tasks-project-filter-choice-list"
                role="group"
                aria-label={field.label}
              >
                {options.map(([value, label]) => {
                  const checked = value ? selectedOptions.includes(value) : !selectedOptions.length;
                  const status = field.key === 'status' ? data.status_appearance?.[value] : null;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      className={`tasks-project-filter-choice${checked ? ' is-active' : ''}`}
                      onClick={() => toggleOption(field.key, value)}
                    >
                      <span className="space-task-query__indicator" aria-hidden="true" />
                      {field.key === 'work_type' && value ? (
                        <span
                          className="tasks-issue-type"
                          style={issueTypeBadgeStyle(data.type_colors?.[value])}
                        >
                          <Icon name={data.type_icons?.[value] || 'shapes'} />
                          <span>{label}</span>
                        </span>
                      ) : status ? (
                        <span className="tasks-status-badge" style={statusColorStyle(status.color)}>
                          <Icon name={status.icon} />
                          <span>{label}</span>
                        </span>
                      ) : (
                        <span>{label}</span>
                      )}
                    </button>
                  );
                })}
                {!options.length ? (
                  <p className="tasks-project-filter-menu-empty" role="status">
                    {t('Brak pasujących opcji')}
                  </p>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
        <footer className="space-task-query__footer">
          <button
            ref={clearRef}
            type="button"
            className="tasks-project-query-panel__clear"
            aria-disabled={!active}
            onClick={() => {
              if (active) applyFilters(Object.fromEntries(FILTER_KEYS.map((key) => [key, []])));
            }}
          >
            {t('Wyczyść wszystkie filtry')}
          </button>
        </footer>
      </>
    </ToolbarFilter>
  );
}
