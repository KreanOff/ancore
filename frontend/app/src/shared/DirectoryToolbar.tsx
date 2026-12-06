import {
  forwardRef,
  useRef,
  useState,
  type FormHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import {
  ToolbarChoiceSort,
  ToolbarFilterPanel,
  ToolbarQueryClear,
  ToolbarQueryValues,
} from './ToolbarQueryPanel';
export { ToolbarFilter, ToolbarSort } from './ToolbarQueryPanel';
import { Icon } from './Icon';
import { navigate } from './page';

interface QueryChoice {
  label: string;
  url: string;
  active: boolean;
}

export interface ToolbarQueryOptionsData {
  filter: { label: string; field?: string; active: boolean; choices: QueryChoice[] };
  sort: { label: string; current: string; choices: QueryChoice[] };
}

export function ToolbarQueryOptions({
  filter,
  sort,
  onChange = navigate,
  error,
}: ToolbarQueryOptionsData & {
  onChange?: (url: string, previous?: string) => unknown;
  error?: string;
}) {
  const activeFilter = filter.choices.find((choice) => choice.active)?.url || '';
  const activeSort = sort.choices.find((choice) => choice.active)?.url || '';
  const field = filter.field || 'Filtr';
  const [pending, setPending] = useState<Partial<Record<'filter' | 'sort', string>>>({});
  const request = useRef(pending);

  function apply(key: 'filter' | 'sort', url: string, active: string) {
    const previous = request.current[key] ?? active;
    if (previous === url) return;
    const updated = { ...request.current, [key]: url };
    request.current = updated;
    setPending(updated);
    const finish = () => {
      if (request.current !== updated) return;
      request.current = {};
      setPending({});
    };
    void Promise.resolve(onChange(url, previous)).then(finish, finish);
  }
  return (
    <>
      <ToolbarChoiceFilter
        label={filter.label}
        field={field}
        value={pending.filter ?? activeFilter}
        options={filter.choices.map(({ label, url }) => ({ label, value: url }))}
        clearValue={filter.choices[0]?.url}
        onChange={(url) => apply('filter', url, activeFilter)}
      />
      <ToolbarChoiceSort
        label="Sortowanie"
        value={pending.sort ?? activeSort}
        options={sort.choices.map(({ label, url }) => ({ label, value: url }))}
        defaultValue={sort.choices[0]?.url}
        onChange={(url) => apply('sort', url, activeSort)}
      />
      {error ? (
        <p className="space-task-query__message" role="status">
          {error}
        </p>
      ) : null}
    </>
  );
}

export function ToolbarChoiceFilter({
  label,
  field = 'Filtr',
  value,
  options,
  clearValue = '',
  onChange,
}: {
  label: string;
  field?: string;
  value: string;
  options: readonly { value: string; label: string }[];
  clearValue?: string;
  onChange: (value: string) => void;
}) {
  const active = value !== clearValue;
  const clear = options.some((item) => item.value === clearValue);
  return (
    <ToolbarFilterPanel
      label={label}
      activeCount={Number(active)}
      fields={[{ key: 'filter', label: field }]}
      field="filter"
      onField={() => {}}
      footer={
        clear ? (
          <ToolbarQueryClear onClick={() => onChange(clearValue)} disabled={!active}>
            Wyczyść filtry
          </ToolbarQueryClear>
        ) : null
      }
    >
      <ToolbarQueryValues
        label={field}
        options={options.map((option) => ({ ...option, selected: option.value === value }))}
        onSelect={(next) => {
          if (next !== value) onChange(next);
        }}
      />
    </ToolbarFilterPanel>
  );
}

interface ToolbarSlots {
  listType?: string;
  listCount?: number;
  selectionCount?: number;
  filters?: ReactNode;
  actions?: ReactNode;
  selectionActions?: ReactNode;
  search?: ReactNode;
  switchOnSelection?: boolean;
}

export function ToolbarListCount({
  listType,
  listCount,
  selection = false,
}: {
  listType: string;
  listCount: number;
  selection?: boolean;
}) {
  return (
    <span
      className="app-toolbar__list-count"
      role="status"
      data-toolbar-selection-count={selection ? '' : undefined}
    >
      {listType} (<span data-toolbar-list-count-value>{listCount}</span>)
    </span>
  );
}

function ToolbarContents({
  listType,
  listCount,
  selectionCount = 0,
  filters,
  actions,
  selectionActions,
  search,
  switchOnSelection,
}: ToolbarSlots) {
  return (
    <>
      {selectionCount > 0 ? (
        <ToolbarListCount
          listType="Zaznaczono"
          listCount={selectionCount}
          selection={switchOnSelection}
        />
      ) : listType && listCount !== undefined ? (
        <ToolbarListCount listType={listType} listCount={listCount} />
      ) : null}
      {filters ? <div className="tasks-filterbar-left app-toolbar__controls">{filters}</div> : null}
      {search ? (
        <div className="tasks-filterbar-right app-toolbar__search">
          <details className="app-toolbar__search-disclosure">
            <summary className="tasks-icon-button app-toolbar__search-toggle">
              <Icon name="search" className="app-toolbar__search-show" />
              <Icon name="x" className="app-toolbar__search-hide" />
              <span className="u-sr-only app-toolbar__search-show">Pokaż wyszukiwarkę</span>
              <span className="u-sr-only app-toolbar__search-hide">Zwiń wyszukiwarkę</span>
              <span className="u-sr-only app-toolbar__search-active">
                Wpisano tekst wyszukiwania
              </span>
            </summary>
            <div className="app-toolbar__search-body">{search}</div>
          </details>
        </div>
      ) : null}
      {actions ? (
        <div
          className="app-toolbar__actions"
          data-toolbar-normal-actions={selectionActions != null ? '' : undefined}
        >
          {actions}
        </div>
      ) : null}
      {selectionActions ? (
        <div className="app-toolbar__actions" data-toolbar-selection-actions>
          {selectionActions}
        </div>
      ) : null}
    </>
  );
}

/** Non-form toolbar, including screens with a separate search form. */
export function Toolbar({
  listType,
  listCount,
  selectionCount,
  filters,
  actions,
  selectionActions,
  search,
  switchOnSelection = selectionActions != null,
  children,
  className = '',
  ...props
}: HTMLAttributes<HTMLDivElement> & ToolbarSlots) {
  return (
    <div
      {...props}
      className={`tasks-filterbar tasks-filterbar--directory app-toolbar${switchOnSelection ? ' app-toolbar--switch-on-selection' : ''} ${className}`}
    >
      {children}
      <ToolbarContents
        listType={listType}
        listCount={listCount}
        selectionCount={selectionCount}
        filters={filters}
        actions={actions}
        selectionActions={selectionActions}
        search={search}
        switchOnSelection={switchOnSelection}
      />
    </div>
  );
}

export const DirectoryToolbar = forwardRef<
  HTMLFormElement,
  FormHTMLAttributes<HTMLFormElement> & ToolbarSlots
>(function DirectoryToolbar(
  {
    listType,
    listCount,
    selectionCount,
    filters,
    actions,
    selectionActions,
    search,
    switchOnSelection = selectionActions != null,
    children,
    className = '',
    ...props
  },
  ref,
) {
  return (
    <form
      {...props}
      ref={ref}
      className={`tasks-filterbar tasks-filterbar--directory work-item-toolbar app-toolbar${switchOnSelection ? ' app-toolbar--switch-on-selection' : ''} ${className}`}
    >
      {children}
      <ToolbarContents
        listType={listType}
        listCount={listCount}
        selectionCount={selectionCount}
        switchOnSelection={switchOnSelection}
        filters={filters}
        actions={actions}
        selectionActions={selectionActions}
        search={search}
      />
    </form>
  );
});
