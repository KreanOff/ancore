import {
  forwardRef,
  type ComponentProps,
  type FormHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { Dropdown } from './Dropdown';
import { Icon } from './Icon';
import { navigate } from './page';

type ToolbarMenuProps = Omit<ComponentProps<typeof Dropdown>, 'trigger'>;

export function ToolbarFilter({
  active = false,
  activeCount = 0,
  ...props
}: ToolbarMenuProps & { active?: boolean; activeCount?: number }) {
  return (
    <Dropdown
      role="dialog"
      layer={false}
      searchable={false}
      menuClass="tasks-project-query-panel"
      {...props}
      triggerClassName={`tasks-filter-button${active || activeCount > 0 ? ' is-active' : ''}`}
      trigger={
        <>
          <Icon name="list-filter" />
          <span>Filtruj</span>
          {activeCount > 0 ? (
            <span
              className="tasks-project-query-count"
              aria-label={`Aktywne filtry: ${activeCount}`}
            >
              {activeCount}
            </span>
          ) : null}
          <Icon name="chevron-down" className="tasks-project-query-trigger__chevron" />
        </>
      }
    />
  );
}

export function ToolbarSort({ current, ...props }: ToolbarMenuProps & { current: string }) {
  return (
    <Dropdown
      {...props}
      trigger={
        <>
          <Icon name="arrow-up-down" />
          <span>Sortuj</span>
          <span className="tasks-project-sort-current">{current}</span>
          <Icon name="chevron-down" className="tasks-project-query-trigger__chevron" />
        </>
      }
    />
  );
}

interface QueryChoice {
  label: string;
  url: string;
  active: boolean;
}

export interface ToolbarQueryOptionsData {
  filter: { label: string; active: boolean; choices: QueryChoice[] };
  sort: { label: string; current: string; choices: QueryChoice[] };
}

function queryChoiceButtons(choices: QueryChoice[], close: () => void) {
  return choices.map(({ label, url, active }) => (
    <button
      key={url}
      type="button"
      role="menuitemradio"
      aria-checked={active}
      className={active ? 'is-active' : undefined}
      onClick={() => {
        close();
        if (!active) void navigate(url);
      }}
    >
      <span>{label}</span>
    </button>
  ));
}

export function ToolbarQueryOptions({ filter, sort }: ToolbarQueryOptionsData) {
  return (
    <>
      <ToolbarFilter
        label={filter.label}
        active={filter.active}
        role="menu"
        menuClass="tasks-filter-menu--wide"
      >
        {(close) => queryChoiceButtons(filter.choices, close)}
      </ToolbarFilter>
      <ToolbarSort
        label={sort.label}
        current={sort.current}
        searchable={false}
        menuClass="tasks-sort-menu"
      >
        {(close) => queryChoiceButtons(sort.choices, close)}
      </ToolbarSort>
    </>
  );
}

export function ToolbarChoiceFilter({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <ToolbarFilter label={label} active={!!value} role="menu" menuClass="">
      {(close) =>
        options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="menuitemradio"
            aria-checked={option.value === value}
            className={option.value === value ? 'is-active' : undefined}
            onClick={() => {
              onChange(option.value);
              close();
            }}
          >
            <span>{option.label}</span>
          </button>
        ))
      }
    </ToolbarFilter>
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
