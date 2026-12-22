import type { ReactNode } from 'react';
import { Toolbar } from '../shared/DirectoryToolbar';

export function ViewToolbar({
  children,
  listType,
  listCount,
  selectionCount,
  onClearSelection,
  singleSelectionOnly,
  selectionReadOnly,
  context,
  actions,
  selectionTools,
  selectionActions,
  switchOnSelection,
  search,
  className = '',
}: {
  children: ReactNode;
  listType?: string;
  listCount?: number;
  selectionCount?: number;
  onClearSelection?: () => void;
  singleSelectionOnly?: boolean;
  selectionReadOnly?: boolean;
  context?: ReactNode;
  actions?: ReactNode;
  selectionTools?: ReactNode;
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
      onClearSelection={onClearSelection}
      singleSelectionOnly={singleSelectionOnly}
      selectionReadOnly={selectionReadOnly}
      filters={children}
      context={context}
      actions={actions}
      selectionTools={selectionTools}
      selectionActions={selectionActions}
      switchOnSelection={switchOnSelection}
      search={search}
    />
  );
}
