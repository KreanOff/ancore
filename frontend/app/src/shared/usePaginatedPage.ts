import { t } from './i18n';
import { type FormEvent, useLayoutEffect, useRef, useState } from 'react';
import { errorMessage } from './api';
import {
  abortReadOnNavigation,
  mergeQueryChoice,
  pageRequest,
  setPageLocation,
  type Page,
  type PageProps,
} from './page';

/** Switch result pages without remounting the toolbar or losing unsubmitted drafts. */
export function usePaginatedPage<T>({ initial, csrfToken }: PageProps) {
  const [data, setData] = useState(initial.data as T);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [queryError, setQueryError] = useState('');
  const resultsRef = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const pendingQuery = useRef<string>();
  const queryData = useRef<T>();
  const url = useRef(initial.url);
  useLayoutEffect(() => {
    const stopListening = abortReadOnNavigation(() => request.current);
    url.current = initial.url;
    setData(initial.data as T);
    setLoading(false);
    setError('');
    setQueryError('');
    return () => {
      stopListening();
      request.current?.abort();
      request.current = null;
      pendingQuery.current = undefined;
      queryData.current = undefined;
    };
  }, [initial]);

  async function load(target: string, query = false) {
    if (!target || (!query && request.current)) return false;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError('');
    if (query) setQueryError('');
    try {
      const result = await pageRequest<Page>(initial.api_url, target, csrfToken, controller.signal);
      if (controller.signal.aborted || request.current !== controller) return false;
      if (result.type !== initial.type || !result.data || typeof result.data !== 'object')
        throw new Error(
          query
            ? t('Nie udało się odświeżyć wyników.')
            : t('Nie udało się wczytać kolejnych wyników.'),
        );
      if (query) queryData.current = result.data as T;
      const push = result.url !== url.current;
      url.current = result.url;
      if (resultsRef.current) resultsRef.current.scrollTop = 0;
      setData(result.data as T);
      setPageLocation(result.url, push);
      return result.data as T;
    } catch (exception) {
      if (!controller.signal.aborted && request.current === controller)
        (query ? setQueryError : setError)(errorMessage(exception));
      return false;
    } finally {
      if (request.current === controller) {
        request.current = null;
        pendingQuery.current = undefined;
        setLoading(false);
      }
    }
  }
  function changeQuery(target: string, previous?: string) {
    const next = mergeQueryChoice(pendingQuery.current, target, previous);
    pendingQuery.current = next;
    return load(next, true);
  }
  // Only replace the search phrase when a sort or filter request is still in flight.
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const params = new URLSearchParams();
    new FormData(form).forEach((value, key) => params.append(key, String(value)));
    const target = new URL(pendingQuery.current || form.action, location.origin);
    if (!pendingQuery.current) target.search = params.toString();
    else target.searchParams.set('q', params.get('q') || '');
    return changeQuery(target.pathname + target.search);
  }
  return {
    search,
    resultsRef,
    data,
    url: url.current,
    queryData: queryData.current,
    loading,
    error,
    queryError,
    changePage: (target: string) => load(target),
    changeQuery,
  };
}
