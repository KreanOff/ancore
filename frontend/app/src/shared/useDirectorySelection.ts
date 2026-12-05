import { useLayoutEffect, useRef, useState } from 'react';
import type { Page } from './page';

const emptySelection: ReadonlySet<number> = new Set();

export function useDirectorySelection(rows: readonly { id: number }[], initial: Page) {
  const [selection, setSelection] = useState({ page: initial, ids: emptySelection });
  const selected = selection.page === initial ? selection.ids : emptySelection;
  const count = rows.filter(({ id }) => selected.has(id)).length;
  const allRef = useRef<HTMLInputElement>(null);
  const allChecked = count > 0 && count === rows.length;

  useLayoutEffect(() => {
    if (allRef.current) allRef.current.indeterminate = count > 0 && count < rows.length;
  }, [count, rows.length]);

  function toggle(id: number, checked: boolean) {
    setSelection((current) => {
      const ids = new Set(current.page === initial ? current.ids : emptySelection);
      if (checked) ids.add(id);
      else ids.delete(id);
      return { page: initial, ids };
    });
  }

  function toggleAll(checked: boolean) {
    setSelection({
      page: initial,
      ids: checked ? new Set(rows.map(({ id }) => id)) : emptySelection,
    });
  }

  return { selected, count, allRef, allChecked, toggle, toggleAll };
}
