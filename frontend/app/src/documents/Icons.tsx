import type { CSSProperties } from 'react';
import { Icon } from '../shared/Icon';
import fileIcons from './fileIcons.json';
import type { Row } from './types';

type CatalogSymbol = keyof typeof fileIcons | 'hard-drive' | 'folder' | 'folder-open';
export type RowIconData = Pick<Row, 'row_kind' | 'color' | 'has_files' | 'variant'>;

export function RowIcon({ row }: { row: RowIconData }) {
  return row.row_kind === 'library' ? (
    <DriveIcon color={row.color} />
  ) : row.row_kind === 'folder' ? (
    <FolderIcon color={row.color} filled={row.has_files} />
  ) : (
    <FileIcon variant={row.variant} />
  );
}

function CatalogIcon({
  symbol,
  className,
  color,
}: {
  symbol: CatalogSymbol;
  className: string;
  color?: string;
}) {
  const sprite = document.body.dataset.documentIcons;
  const style = color ? ({ '--documents-icon-color': color } as CSSProperties) : undefined;
  if (!sprite) {
    const name = symbol in fileIcons ? fileIcons[symbol as keyof typeof fileIcons] : symbol;
    return <Icon name={name} className={className} style={style} />;
  }
  return (
    <svg
      className={`ancore-icon ${className}`}
      style={style}
      viewBox="0 0 24 24"
      width="24"
      height="24"
      aria-hidden="true"
      focusable="false"
    >
      <use href={`${sprite}#${symbol}`} />
    </svg>
  );
}

export function FileIcon({ variant = 'generic' }: { variant?: string }) {
  const type = Object.hasOwn(fileIcons, variant) ? (variant as keyof typeof fileIcons) : 'generic';
  return (
    <CatalogIcon symbol={type} className={`documents-type-icon documents-type-icon--${type}`} />
  );
}

export function DriveIcon({ color = '#4285d4' }: { color?: string }) {
  return <CatalogIcon symbol="hard-drive" className="documents-drive-icon" color={color} />;
}

export function FolderIcon({
  color = '#ffd855',
  filled = false,
}: {
  color?: string;
  filled?: boolean;
}) {
  return (
    <CatalogIcon
      symbol={filled ? 'folder-open' : 'folder'}
      className={`documents-folder-icon documents-folder-icon--${filled ? 'filled' : 'empty'}`}
      color={color}
    />
  );
}
