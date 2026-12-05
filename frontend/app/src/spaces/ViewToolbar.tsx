import type { ReactNode } from 'react';
import { Toolbar } from '../shared/DirectoryToolbar';

export function ViewToolbar({
  children,
  listType,
  listCount,
  selectionCount,
  actions,
  selectionActions,
  switchOnSelection,
  search,
  className = '',
}: {
  children: ReactNode;
  listType?: string;
  listCount?: number;
  selectionCount?: number;
  actions?: ReactNode;
  selectionActions?: ReactNode;
  switchOnSelection?: boolean;
  search?: ReactNode;
  className?: string;
}) {
  return (
    <Toolbar
      className={`work-view-toolbar ${className}`}
      listType={listType}
      listCount={listCount}
      selectionCount={selectionCount}
      filters={children}
      actions={actions}
      selectionActions={selectionActions}
      switchOnSelection={switchOnSelection}
      search={search}
    />
  );
}
