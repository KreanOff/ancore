import type { CSSProperties } from 'react';
import { Icon } from '../shared/Icon';

export function FileIcon({ variant = 'generic' }: { variant?: string }) {
  return (
    <span className={`documents-type-icon documents-type-icon--${variant}`} aria-hidden="true" />
  );
}

export function DriveIcon({
  color = '#4285d4',
  illustrated,
}: {
  color?: string;
  illustrated?: boolean;
}) {
  const style = { '--documents-icon-color': color } as CSSProperties;
  if (illustrated) {
    return (
      <span
        className="documents-drive-icon documents-drive-icon--sidebar"
        style={style}
        aria-hidden="true"
      />
    );
  }
  return <Icon name="hard-drive" className="documents-drive-icon" style={style} />;
}

export function FolderIcon({
  color = '#ffd855',
  filled = false,
}: {
  color?: string;
  filled?: boolean;
}) {
  const style = { '--documents-icon-color': color } as CSSProperties;
  return (
    <span
      className={`documents-folder-icon documents-folder-icon--${filled ? 'filled' : 'empty'}`}
      style={style}
      aria-hidden="true"
    >
      {filled && <span className="documents-folder-icon__papers" />}
    </span>
  );
}
