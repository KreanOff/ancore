import { t, locale } from './i18n';
import { type CSSProperties, useRef, useState } from 'react';

export interface TableColumn {
  key: string;
  label: string;
  width: number;
  grow?: boolean;
}

// A flexible track can already exceed 1200 px on a wide screen before a drag.
const maxWidth = (column: TableColumn) => (column.grow ? 4096 : 1200);
const resizeHint = t(
  'Przeciągnij lub użyj strzałek w lewo i w prawo. Dwuklik lub Home przywraca szerokość kolumny. Shift + dwuklik lub Shift + Home przywraca szerokości wszystkich kolumn.',
);
type ColumnSize = number | 'reset-all';

function track(column: TableColumn, saved?: number) {
  if (column.key === 'select') return 'var(--data-table-control-width)';
  if (column.grow && !saved) return `minmax(${column.width}px, 1fr)`;
  return `${saved ?? column.width}px`;
}

export function useTableWidths(
  columns: TableColumn[],
  segment: string,
  storageColumns = columns.map((column) => column.key),
  persistedColumns = columns,
) {
  const key = `${segment}:directoryColumnWidths:v4:${storageColumns.join('-')}`;
  const [widths, setWidths] = useState<Record<string, number>>(() => {
    try {
      const previousColumns = [...storageColumns];
      previousColumns.splice(previousColumns.indexOf('select') + 1, 0, 'menu');
      const previousKey = `${segment}:directoryColumnWidths:v4:${previousColumns.join('-')}`;
      const saved = localStorage.getItem(key) ?? localStorage.getItem(previousKey);
      const value = JSON.parse(saved || '{}');
      if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
      return Object.fromEntries(
        Object.entries(value).filter(
          ([column, width]) =>
            typeof width === 'number' &&
            Number.isFinite(width) &&
            width >= 50 &&
            persistedColumns.some((item) => item.key === column && width <= maxWidth(item)),
        ),
      ) as Record<string, number>;
    } catch {
      return {};
    }
  });
  function resize(keyName: string, size?: ColumnSize) {
    const column = columns.find((item) => item.key === keyName);
    if (!column) return;
    setWidths((current) => {
      // Persist an empty object so that legacy widths cannot reappear on reload.
      const next: Record<string, number> = size === 'reset-all' ? {} : { ...current };
      if (size === undefined) delete next[keyName];
      else if (typeof size === 'number')
        next[keyName] = Math.max(50, Math.min(maxWidth(column), Math.round(size)));
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* Storage may be disabled. */
      }
      return next;
    });
  }
  return {
    widths,
    resize,
    style: {
      '--tasks-directory-grid': columns
        .map((column) => track(column, widths[column.key]))
        .join(' '),
    } as CSSProperties,
  };
}

export function Resize({
  column,
  width,
  resize,
}: {
  column: TableColumn;
  width: number;
  resize: (key: string, width?: ColumnSize) => void;
}) {
  const start = useRef({ x: 0, width, scale: 1 });
  const [active, setActive] = useState(false);
  return (
    <button
      type="button"
      className={`tasks-directory-column-resizer ${active ? 'is-active' : ''}`}
      aria-label={t('Zmień szerokość kolumny {label}', {
        label: column.label.toLocaleLowerCase(locale),
      })}
      aria-description={resizeHint}
      aria-keyshortcuts="ArrowLeft ArrowRight Home Shift+Home"
      title={resizeHint}
      onPointerDown={(event) => {
        if (event.button) return;
        event.preventDefault();
        const cell = event.currentTarget.parentElement!;
        const measured = cell.offsetWidth || width;
        start.current = {
          x: event.clientX,
          width: measured,
          scale: cell.getBoundingClientRect().width / measured || 1,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
        setActive(true);
      }}
      onPointerMove={(event) => {
        if (active)
          resize(
            column.key,
            start.current.width + (event.clientX - start.current.x) / start.current.scale,
          );
      }}
      onPointerUp={() => setActive(false)}
      onPointerCancel={() => setActive(false)}
      onKeyDown={(event) => {
        if (event.key === 'Home') {
          event.preventDefault();
          resize(column.key, event.shiftKey ? 'reset-all' : undefined);
        } else if (['ArrowLeft', 'ArrowRight'].includes(event.key)) {
          event.preventDefault();
          const measured = event.currentTarget.parentElement!.offsetWidth || width;
          resize(column.key, measured + (event.key === 'ArrowRight' ? 10 : -10));
        }
      }}
      onDoubleClick={(event) => resize(column.key, event.shiftKey ? 'reset-all' : undefined)}
    />
  );
}
