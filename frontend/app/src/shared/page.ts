import { t } from './i18n';
export interface Page {
  type: string;
  title: string;
  url: string;
  api_url: string;
  data: unknown;
  styles?: string[];
  read_only?: boolean;
  corrected_page?: boolean;
}
export interface PageProps {
  initial: Page;
  csrfToken: string;
}
export function setPageLocation(url: string | URL, push = false) {
  if (window.AncoreApp?.setLocation) window.AncoreApp.setLocation(String(url), push);
  else history[push ? 'pushState' : 'replaceState'](history.state, '', url);
}
export class PageError extends Error {
  constructor(
    public status: number,
    public data: Record<string, unknown>,
  ) {
    const details =
      data.data && typeof data.data === 'object'
        ? (data.data as Record<string, unknown>)
        : undefined;
    super(
      String(
        data.message ||
          data.error ||
          details?.error ||
          t('Nie udało się wykonać operacji. Spróbuj ponownie.'),
      ),
    );
  }
}
export async function pageRequest<T>(
  api: string,
  target: string,
  token: string,
  signal: AbortSignal,
  body?: FormData | Record<string, unknown>,
  timeoutMs = 20_000,
): Promise<T> {
  const url = new URL(target, location.origin);
  if (url.origin !== location.origin) throw new Error(t('Nieprawidłowy adres żądania.'));
  const response = await fetch(`${api}?url=${encodeURIComponent(url.pathname + url.search)}`, {
    method: body ? 'POST' : 'GET',
    body: body && !(body instanceof FormData) ? JSON.stringify(body) : body,
    credentials: 'same-origin',
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
    headers: {
      Accept: 'application/json',
      'X-CSRFToken': token,
      ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (!response.headers.get('content-type')?.includes('application/json'))
    throw new Error(t('Nieprawidłowa odpowiedź serwera. Odśwież stronę.'));
  const result = await response.json();
  if (!response.ok) throw new PageError(response.status, result);
  return result as T;
}
export function navigate(url: string) {
  const app = window.AncoreApp;
  if (app && (!app.canNavigatePartially || app.canNavigatePartially(url))) return app.navigate(url);
  location.href = url;
}

/** Apply one toolbar choice without dropping a different, pending choice. */
export function mergeQueryChoice(pending: string | undefined, target: string, previous?: string) {
  if (!pending || !previous) return target;
  const next = new URL(target, location.origin);
  const base = new URL(previous, location.origin);
  const merged = new URL(pending, location.origin);
  if (next.pathname !== merged.pathname || next.pathname !== base.pathname) return target;
  for (const key of new Set([...base.searchParams.keys(), ...next.searchParams.keys()])) {
    const values = next.searchParams.getAll(key);
    const old = base.searchParams.getAll(key);
    if (values.length === old.length && values.every((value, index) => value === old[index]))
      continue;
    merged.searchParams.delete(key);
    for (const value of values) merged.searchParams.append(key, value);
  }
  return merged.pathname + merged.search;
}

export function abortReadOnNavigation(current: () => AbortController | null | undefined) {
  function beforeNavigate(event: Event) {
    const request = current();
    if (request) {
      queueMicrotask(() => {
        if (!event.defaultPrevented) request.abort();
      });
    }
  }
  document.addEventListener('ancore:before-navigate', beforeNavigate);
  return () => document.removeEventListener('ancore:before-navigate', beforeNavigate);
}
