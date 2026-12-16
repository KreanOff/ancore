import type { MouseEventHandler } from 'react';
import { Icon } from '../shared/Icon';

export default function SidebarEdgeToggle({
  label,
  expanded,
  onClick,
}: {
  label: string;
  expanded: boolean;
  onClick: MouseEventHandler<HTMLButtonElement>;
}) {
  return (
    <button
      type="button"
      className="sidebar-edge-toggle right-sidebar-edge-toggle"
      aria-label={label}
      title={label}
      aria-controls="app-right-sidebar"
      aria-expanded={expanded}
      data-right-sidebar-toggle
      onClick={onClick}
    >
      <Icon name="chevron-right" className="sidebar-edge-toggle__arrow" />
    </button>
  );
}
