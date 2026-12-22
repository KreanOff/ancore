import { t } from './i18n';
import {
  forwardRef,
  useRef,
  useState,
  type ButtonHTMLAttributes,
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
  const field = filter.field || t('Filtr');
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
        label={t('Sortowanie')}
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
  field = t('Filtr'),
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
            {t('Wyczyść filtry')}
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
  onClearSelection?: () => void;
  singleSelectionOnly?: boolean;
  selectionReadOnly?: boolean;
  filters?: ReactNode;
  context?: ReactNode;
  actions?: ReactNode;
  selectionTools?: ReactNode;
  selectionActions?: ReactNode;
  search?: ReactNode;
  switchOnSelection?: boolean;
}

interface SelectionButton extends ButtonHTMLAttributes<HTMLButtonElement> {
  [attribute: `data-${string}`]: string;
}

/** The module supplies its own permissions, handlers and accessible descriptions. */
export function ToolbarSelectionActions({
  edit,
  remove,
}: {
  edit: SelectionButton | { href: string; title?: string; 'aria-label'?: string };
  remove: SelectionButton;
}) {
  const editLabel = (
    <>
      <Icon name="pencil" />
      {t('Edytuj')}
    </>
  );
  return (
    <>
      {'href' in edit ? (
        <a {...edit} className="tasks-filter-button">
          {editLabel}
        </a>
      ) : (
        <button {...edit} type="button" className="tasks-filter-button">
          {editLabel}
        </button>
      )}
      <button {...remove} type="button" className="tasks-filter-button">
        <Icon name="trash-2" />
        {t('Usuń')}
      </button>
    </>
  );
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
  onClearSelection,
  singleSelectionOnly,
  selectionReadOnly,
  filters,
  context,
  actions,
  selectionTools,
  selectionActions,
  search,
  switchOnSelection,
}: ToolbarSlots) {
  const hint = selectionReadOnly
    ? t('Nie masz uprawnień do zmiany zaznaczonej pozycji.')
    : singleSelectionOnly && selectionCount > 1
      ? t('Aby edytować lub usunąć, zaznacz jedną pozycję.')
      : '';
  return (
    <>
      {selectionCount > 0 ? (
        <ToolbarListCount
          listType={t('Zaznaczono')}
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
              <Icon name="chevron-left" className="app-toolbar__search-hide" />
              <span className="u-sr-only app-toolbar__search-show">{t('Pokaż wyszukiwarkę')}</span>
              <span className="u-sr-only app-toolbar__search-hide">{t('Zwiń wyszukiwarkę')}</span>
              <span className="u-sr-only app-toolbar__search-active">
                {t('Wpisano tekst wyszukiwania')}
              </span>
            </summary>
            <div className="app-toolbar__search-body">{search}</div>
          </details>
        </div>
      ) : null}
      {context ? (
        <div className="app-toolbar__context" role="status">
          {context}
        </div>
      ) : null}
      {actions ? (
        <div
          className="app-toolbar__actions"
          data-toolbar-normal-actions={switchOnSelection ? '' : undefined}
        >
          {actions}
        </div>
      ) : null}
      {selectionCount > 0 && (selectionTools || onClearSelection || hint) ? (
        <div className="app-toolbar__selection" data-toolbar-selection-tools>
          {hint && (
            <span className="app-toolbar__summary" role="status">
              {hint}
            </span>
          )}
          {selectionTools}
          {onClearSelection && (
            <button type="button" className="tasks-filter-button" onClick={onClearSelection}>
              {t('Odznacz wszystko')}
            </button>
          )}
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
  onClearSelection,
  singleSelectionOnly,
  selectionReadOnly,
  filters,
  context,
  actions,
  selectionTools,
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
        onClearSelection={onClearSelection}
        singleSelectionOnly={singleSelectionOnly}
        selectionReadOnly={selectionReadOnly}
        filters={filters}
        context={context}
        actions={actions}
        selectionTools={selectionTools}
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
    onClearSelection,
    singleSelectionOnly,
    selectionReadOnly,
    filters,
    context,
    actions,
    selectionTools,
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
        onClearSelection={onClearSelection}
        singleSelectionOnly={singleSelectionOnly}
        selectionReadOnly={selectionReadOnly}
        switchOnSelection={switchOnSelection}
        filters={filters}
        context={context}
        actions={actions}
        selectionTools={selectionTools}
        selectionActions={selectionActions}
        search={search}
      />
      {/* Filter popovers have their own inputs, so Enter needs a default submitter. */}
      {search ? (
        <button type="submit" hidden>
          {t('Szukaj')}
        </button>
      ) : null}
    </form>
  );
});
