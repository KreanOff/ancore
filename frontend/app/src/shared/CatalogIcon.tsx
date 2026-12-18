import type { CSSProperties } from 'react';
import { Icon } from './Icon';

export type CatalogIconName = 'layout-dashboard' | 'filter';

export function CatalogIcon({
  name,
  color,
  className = '',
}: {
  name: CatalogIconName;
  color: string;
  className?: string;
}) {
  return (
    <Icon
      name={name}
      className={`catalog-icon ${className}`.trim()}
      style={{ '--documents-icon-color': color } as CSSProperties}
    />
  );
}
