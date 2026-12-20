import { Icon } from './Icon';
import { t } from './i18n';
import { navigate } from './page';

export const PAGE_SIZE = 50;

export interface PaginationData {
  page: number;
  count: number;
  start: number;
  end: number;
  total_pages: number;
  previous: string;
  next: string;
  pages: { label: string; url: string; current: boolean }[];
}

/** For lists already held locally. Server-paged directories use the API links verbatim. */
export function paginationData(
  count: number,
  requested: number,
  urlFor: (page: number) => string,
): PaginationData {
  const total = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const page = Math.min(total, Math.max(1, Math.floor(requested) || 1));
  const pages: PaginationData['pages'] = [];
  const first = page <= 4 ? 1 : page - 1;
  const last = page >= total - 3 ? total : page + 1;
  const add = (number: number) =>
    pages.push({ label: String(number), url: urlFor(number), current: number === page });
  const gap = { label: '…', url: '', current: false };
  if (first > 1) {
    add(1);
    pages.push(gap);
  }
  for (let n = first; n <= last; n++) add(n);
  if (last < total) {
    pages.push(gap);
    add(total);
  }
  return {
    page,
    count,
    pages,
    total_pages: total,
    start: count ? (page - 1) * PAGE_SIZE + 1 : 0,
    end: Math.min(page * PAGE_SIZE, count),
    previous: page > 1 ? urlFor(page - 1) : '',
    next: page < total ? urlFor(page + 1) : '',
  };
}

interface PaginationProps {
  data?: PaginationData | null;
  onChange?: (url: string) => void;
  label?: string;
  loading?: boolean;
  disabled?: boolean;
  error?: string;
}

export function Pagination({
  data,
  onChange = navigate,
  label,
  loading = false,
  disabled = false,
  error,
}: PaginationProps) {
  if (!data || !(data.total_pages > 1)) return null;
  const locked = loading || disabled;
  const arrow = (url: string, title: string, icon: string) => (
    <button
      type="button"
      className="tasks-project-pagination__button"
      aria-label={title}
      title={title}
      aria-disabled={!url || locked}
      onClick={() => {
        if (url && !locked) onChange(url);
      }}
    >
      <Icon name={icon} />
    </button>
  );
  return (
    <nav
      className="app-pagination"
      aria-label={[t('Strony wyników'), label].filter(Boolean).join(' · ')}
      aria-busy={loading}
    >
      {error && (
        <div role="alert" className="tasks-modal__errors work-list-more-error">
          {error}
        </div>
      )}
      <div className="app-pagination__bar">
        <span className="app-pagination__range" aria-live="polite">
          {loading
            ? t('Wczytywanie…')
            : t('{start}–{end} z {count}', { start: data.start, end: data.end, count: data.count })}
        </span>
        <div className="app-pagination__links">
          {arrow(data.previous, t('Poprzednia strona'), 'chevron-left')}
          <span className="app-pagination__numbers">
            {data.pages.map(({ url, current, label }, index) =>
              url || current ? (
                <button
                  type="button"
                  key={label}
                  className={'tasks-project-pagination__button' + (current ? ' is-active' : '')}
                  aria-label={t('Strona {number}', { number: label })}
                  aria-current={current ? 'page' : undefined}
                  aria-disabled={current || locked}
                  onClick={() => {
                    if (!current && !locked) onChange(url);
                  }}
                >
                  {label}
                </button>
              ) : (
                <span className="tasks-project-pagination__ellipsis" key={'gap' + index}>
                  {label}
                </span>
              ),
            )}
          </span>
          <span className="app-pagination__compact" aria-live="polite">
            {loading
              ? t('Wczytywanie…')
              : t('{page} z {pages}', { page: data.page, pages: data.total_pages })}
          </span>
          {arrow(data.next, t('Następna strona'), 'chevron-right')}
        </div>
      </div>
    </nav>
  );
}
