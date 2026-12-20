import { useEffect, useRef, useState } from 'react';
import type { usePaginatedPage } from '../shared/usePaginatedPage';

export type DirectoryQuery = { q: string; filter: string; sort: string };
export type DirectoryNavigation = Pick<
  ReturnType<typeof usePaginatedPage>,
  'url' | 'changeQuery' | 'changePage' | 'loading' | 'error' | 'queryError'
>;

// Workspace, members and links each own their page and search parameters.
// In particular an inherited return-to-settings query must survive team filtering.
export function useDirectoryQuery(
  initial: DirectoryQuery,
  navigation: DirectoryNavigation,
  prefix: '' | 'members_' | 'links_',
  resetSelection: () => void,
) {
  const [values, setValues] = useState(initial ?? { q: '', filter: '', sort: '' });
  const queued = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(queued.current), []);

  function change(patch: Partial<DirectoryQuery>, debounce = false) {
    clearTimeout(queued.current);
    const next = { ...values, ...patch };
    setValues(next);
    resetSelection();
    const target = new URL(navigation.url, location.origin);
    const params = target.searchParams;
    params.delete(prefix + 'page');
    const choices = {
      q: next.q.trim(),
      [prefix ? 'role' : 'status']: next.filter,
      sort: next.sort,
    };
    for (const [key, value] of Object.entries(choices)) {
      if (value) params.set(prefix + key, value);
      else params.delete(prefix + key);
    }
    const load = () => void navigation.changeQuery(target.pathname + target.search);
    if (debounce) queued.current = setTimeout(load, 300);
    else load();
  }

  return {
    ...values,
    change,
    paging: {
      loading: navigation?.loading,
      error: navigation?.error,
      disabled: values.q.trim() !== initial?.q,
      onChange: async (target: string) => {
        if (await navigation.changePage(target)) resetSelection();
      },
    },
  };
}
