import type { ReactNode } from 'react';
import { Toolbar } from '../shared/DirectoryToolbar';

export function ViewToolbar({
  children,
  listType,
  listCount,
  actions,
  search,
  className = '',
}: {
  children: ReactNode;
  listType?: string;
  listCount?: number;
  actions?: ReactNode;
  search?: ReactNode;
  className?: string;
}) {
  return (
    <Toolbar
      className={`work-view-toolbar ${className}`}
      listType={listType}
      listCount={listCount}
      filters={children}
      actions={actions}
      search={search}
    />
  );
}
