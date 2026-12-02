import {
  forwardRef,
  type ComponentProps,
  type FormHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { Dropdown } from './Dropdown';
import { Icon } from './Icon';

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

interface ToolbarSlots {
  listType?: string;
  listCount?: number;
  filters?: ReactNode;
  actions?: ReactNode;
  search?: ReactNode;
}

export function ToolbarListCount({ listType, listCount }: { listType: string; listCount: number }) {
  return (
    <span className="app-toolbar__list-count" role="status">
      {listType} (<span data-toolbar-list-count-value>{listCount}</span>)
    </span>
  );
}

function ToolbarContents({ listType, listCount, filters, actions, search }: ToolbarSlots) {
  return (
    <>
      {listType && listCount !== undefined ? (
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
      {actions ? <div className="app-toolbar__actions">{actions}</div> : null}
    </>
  );
}

/** Non-form toolbar, including screens with a separate search form. */
export function Toolbar({
  listType,
  listCount,
  filters,
  actions,
  search,
  children,
  className = '',
  ...props
}: HTMLAttributes<HTMLDivElement> & ToolbarSlots) {
  return (
    <div
      {...props}
      className={`tasks-filterbar tasks-filterbar--directory app-toolbar ${className}`}
    >
      {children}
      <ToolbarContents
        listType={listType}
        listCount={listCount}
        filters={filters}
        actions={actions}
        search={search}
      />
    </div>
  );
}

export const DirectoryToolbar = forwardRef<
  HTMLFormElement,
  FormHTMLAttributes<HTMLFormElement> & ToolbarSlots
>(function DirectoryToolbar(
  { listType, listCount, filters, actions, search, children, className = '', ...props },
  ref,
) {
  return (
    <form
      {...props}
      ref={ref}
      className={`tasks-filterbar tasks-filterbar--directory work-item-toolbar app-toolbar ${className}`}
    >
      {children}
      <ToolbarContents
        listType={listType}
        listCount={listCount}
        filters={filters}
        actions={actions}
        search={search}
      />
    </form>
  );
});
