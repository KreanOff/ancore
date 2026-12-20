import { PAGE_SIZE } from './Pagination';
import { t } from './i18n';
export interface LoadMoreProps {
  loaded: number;
  total: number;
  hasMore: boolean;
  loading?: boolean;
  disabled?: boolean;
  error?: string;
  onLoad: () => void;
  label?: string;
  loadingLabel?: string;
  completeLabel?: string;
  announceCount?: boolean;
}

export function LoadMore({
  loaded,
  total,
  hasMore,
  loading = false,
  disabled = false,
  error = '',
  onLoad,
  label = t('Wyniki'),
  loadingLabel = t('Wczytywanie…'),
  completeLabel = t('Wszystkie wyniki'),
  announceCount = true,
}: LoadMoreProps) {
  if (!hasMore && total <= PAGE_SIZE && !loading && !error) return null;
  const locked = loading || disabled || !hasMore;
  const text = loading ? t('Wczytywanie…') : hasMore ? t('Pokaż więcej') : completeLabel;
  return (
    <div className="app-load-more">
      <button
        type="button"
        className="tasks-filter-button work-list-more"
        aria-label={`${loading ? loadingLabel : text}: ${label} (${loaded} / ${total})`}
        aria-disabled={locked}
        aria-busy={loading}
        onClick={() => {
          if (!locked) onLoad();
        }}
      >
        {text}
        <span className="work-list-more__count" aria-live={announceCount ? 'polite' : undefined}>
          ({loaded} / {total})
        </span>
      </button>
      {error ? (
        <div className="tasks-modal__errors work-list-more-error" role="alert">
          {error} {t('Kliknij „Pokaż więcej”, aby ponowić.')}
        </div>
      ) : null}
    </div>
  );
}
