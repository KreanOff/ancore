import { Fragment, useEffect, useRef, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { errorMessage } from '../shared/api';
import { Toolbar } from '../shared/DirectoryToolbar';
import { Icon } from '../shared/Icon';
import { t } from '../shared/i18n';
import { Pagination, paginationData } from '../shared/Pagination';
import { Modal } from '../shared/Modal';
import { navigate, pageRequest } from '../shared/page';
import { PageTabs } from '../shared/PageTabs';
import NotificationRow from './NotificationRow';
import { replacePage, updateItem, type ItemAction } from './notificationState';
import { LoadingRows, PanelState } from './States';
import WorkspaceSelect from './WorkspaceSelect';
import type { Inbox, NotificationItem, PanelsConfig, Summary } from './types';

const filters = [
  ['all', t('Wszystkie'), 'layers'],
  ['unread', t('Nieprzeczytane'), 'mail'],
  ['reminders', t('Przypomnienia'), 'calendar-clock'],
  ['mentions', t('Wzmianki'), 'messages-square'],
  ['archived', t('Archiwum'), 'archive'],
];
const empty: Record<string, [string, string]> = {
  all: [
    t('Brak nowych powiadomień.'),
    t('Komentarze, wzmianki i przypomnienia pojawią się w tym miejscu.'),
  ],
  unread: [
    t('Wszystko przeczytane'),
    t('Jesteś na bieżąco. Nowe powiadomienia pojawią się tutaj.'),
  ],
  reminders: [
    t('Brak przypomnień'),
    t(
      'Ustaw datę przypomnienia w zadaniu. Pojawi się tutaj o wybranej porze — dla wykonawcy, a bez wykonawcy dla właściciela Workspace.',
    ),
  ],
  mentions: [
    t('Brak wzmianek'),
    t('Tutaj zobaczysz komentarze, w których ktoś wspomniał o Tobie przez @.'),
  ],
  archived: [t('Archiwum jest puste'), t('Zarchiwizowane powiadomienia pojawią się tutaj.')],
};
export default function NotificationPanel({
  config,
  token,
  summary,
  updateSummary,
  preferences,
  setPreferences,
  onClose,
}: {
  config: PanelsConfig;
  token: string;
  summary: Summary;
  updateSummary: (data: Summary) => void;
  onClose: () => void;
  preferences: { view: string; workspace: string };
  setPreferences: (value: { view: string; workspace: string }) => void;
}) {
  const view = preferences.view,
    workspace = preferences.workspace;
  const [workplaces, setWorkplaces] = useState<Inbox['workplaces']>([]);
  const [response, setPayload] = useState<Inbox | null>(null),
    [loading, setLoading] = useState(true);
  const payload =
    response?.filters.view === view && response.filters.workspace === workspace ? response : null;
  const [mutating, setMutating] = useState(false),
    [error, setError] = useState(''),
    [status, setStatus] = useState(t('Pobieranie powiadomień…'));
  const [loadFailed, setLoadFailed] = useState(false);
  const read = useRef<AbortController>(),
    mutation = useRef<AbortController>(),
    busy = useRef(false),
    alive = useRef(true);
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      read.current?.abort();
      mutation.current?.abort();
    };
  }, []);
  async function load({ page = 0, quiet = false } = {}): Promise<boolean> {
    read.current?.abort();
    const controller = new AbortController();
    read.current = controller;
    setLoading(true);
    setError('');
    setLoadFailed(false);
    setStatus(t('Pobieranie powiadomień…'));
    const scroll = content.current?.scrollTop || 0;
    if (!page && !quiet) setPayload(null);
    const params = new URLSearchParams({ view, workspace });
    if (page && payload) {
      params.set('cursor', payload.snapshot);
      params.set('page', String(page));
    }
    try {
      const data = await pageRequest<Inbox>(
        config.api_url,
        config.notifications_url + '?' + params,
        token,
        controller.signal,
      );
      if (controller.signal.aborted || !alive.current) return false;
      updateSummary(data);
      setWorkplaces(data.workplaces);
      setPayload((previous) => (page && previous ? replacePage(previous, data) : data));
      setStatus(t('Nieprzeczytane: {count}.', { count: data.filtered_unread_count }));
      requestAnimationFrame(() => {
        if (!alive.current || controller.signal.aborted) return;
        if (content.current) content.current.scrollTop = quiet ? scroll : 0;
        const key = page && !quiet && data.items[0]?.key;
        if (key) {
          const row = [
            ...(content.current?.querySelectorAll<HTMLElement>('[data-notification-key]') || []),
          ].find((item) => item.dataset.notificationKey === key);
          row
            ?.querySelector<HTMLElement>('.notification-card__link')
            ?.focus({ preventScroll: true });
        }
      });
      return true;
    } catch (e) {
      if (controller.signal.aborted || !alive.current) return false;
      setError(errorMessage(e));
      setLoadFailed(!quiet && !page);
      setStatus(t('Nie udało się pobrać powiadomień.'));
      return false;
    } finally {
      if (read.current === controller && alive.current) setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, [view, workspace]);
  async function action(
    kind: ItemAction | 'read_all' | 'delete_all',
    key = '',
    url = '',
    snapshot = payload?.snapshot || '',
  ) {
    if (busy.current || !alive.current || !payload || loading) return;
    busy.current = true;
    setMutating(true);
    setError('');
    read.current?.abort();
    const controller = new AbortController();
    mutation.current = controller;
    try {
      const result = await pageRequest<Summary>(
        config.api_url,
        config.action_url,
        token,
        controller.signal,
        { action: kind, key, snapshot },
      );
      if (controller.signal.aborted || !alive.current) return;
      updateSummary(result);
      if (url) {
        flushSync(onClose);
        void navigate(url);
        return;
      }
      if (kind === 'read_all' || kind === 'delete_all') {
        if (!(await load({ quiet: true }))) return;
      } else {
        const index = payload.items.findIndex((item) => item.key === key);
        const next = updateItem(payload, key, kind, result);
        setPayload(next);
        if (next.total !== payload.total && !(await load({ page: payload.page, quiet: true })))
          return;
        requestAnimationFrame(() => {
          if (!alive.current || controller.signal.aborted) return;
          const rows = content.current?.querySelectorAll<HTMLElement>('[data-notification-key]');
          const row = rows?.[Math.min(index, rows.length - 1)];
          const selector =
            row?.dataset.notificationKey === key
              ? '.notification-card__actions button'
              : '.notification-card__link';
          const target =
            row?.querySelector<HTMLElement>(selector) ||
            content.current?.querySelector<HTMLElement>('.app-pagination button:not(:disabled)') ||
            content.current;
          target?.focus({ preventScroll: true });
        });
      }
      const message =
        (
          {
            archive: t('Powiadomienie przeniesione do archiwum.'),
            restore: t('Powiadomienie przywrócone.'),
            delete: t('Powiadomienie usunięte.'),
            delete_all: t('Powiadomienia z wybranego widoku zostały usunięte.'),
            read_all: t('Powiadomienia z wybranego widoku oznaczono jako przeczytane.'),
          } as Record<string, string>
        )[kind] || t('Stan powiadomień zapisany.');
      setStatus(message);
      if (['read_all', 'delete', 'delete_all'].includes(kind))
        window.showNotification?.(message, 'success');
    } catch (e) {
      if (!controller.signal.aborted && alive.current) {
        setError(errorMessage(e));
        setLoading(false);
      }
    } finally {
      busy.current = false;
      if (alive.current) setMutating(false);
    }
  }
  function confirm(kind: 'delete' | 'delete_all', key = '') {
    if (busy.current || document.querySelector('.confirm-modal-overlay')) return;
    const snapshot = payload?.snapshot || '';
    window.showConfirmModal({
      title:
        kind === 'delete_all' ? t('Usunąć wszystkie powiadomienia?') : t('Usunąć powiadomienie?'),
      message:
        (kind === 'delete_all'
          ? t('Usuniesz powiadomienia z wybranego widoku ({count}), również ze starszych stron.', {
              count: payload?.deletable_count || 0,
            })
          : t('Usuniesz to powiadomienie ze swojej listy.')) +
        ' ' +
        t('Usuniętych powiadomień nie można przywrócić. Historia zadań pozostanie bez zmian.'),
      confirmText: kind === 'delete_all' ? t('Usuń wszystkie') : t('Usuń'),
      cancelText: t('Anuluj'),
      onConfirm: () => void action(kind, key, '', snapshot),
    });
  }
  function openItem(event: MouseEvent<HTMLAnchorElement>, item: NotificationItem) {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void action('read', item.key, item.url);
  }
  function handleItemAction(kind: ItemAction, key: string) {
    if (kind === 'delete') confirm(kind, key);
    else void action(kind, key);
  }
  const fresh =
    payload &&
    JSON.stringify([payload.revision, payload.unread_count]) !==
      JSON.stringify([summary.revision, summary.unread_count]);
  const refreshLabel = fresh ? t('Są nowe powiadomienia — pokaż') : t('Odśwież powiadomienia');
  const unread = workspace ? payload?.workspace_unread_count : summary.unread_count;
  return (
    <Modal
      id="notifications-panel"
      title={t('Powiadomienia')}
      className="notifications-panel"
      hostId="app-global-modals"
      pending={mutating}
      onClose={onClose}
      footer={
        <footer className="tasks-modal__footer">
          <button type="button" className="btn btn-secondary" disabled={mutating} data-close-modal>
            {t('Zamknij')}
          </button>
        </footer>
      }
    >
      <div
        className="tasks-modal__body notifications-panel__body"
        data-react-screen="notifications"
      >
        <div className="notifications-controls">
          <PageTabs label={t('Filtr powiadomień')}>
            {filters.map(([key, label, icon]) => (
              <button
                type="button"
                key={key}
                aria-pressed={view === key}
                disabled={mutating}
                onClick={() => setPreferences({ view: key, workspace })}
              >
                <Icon name={icon} />
                {label}
                {key === 'unread' && unread !== undefined ? (
                  <span className="app-page-tab-count">{unread}</span>
                ) : null}
              </button>
            ))}
          </PageTabs>
          <Toolbar
            className="notifications-toolbar app-toolbar--embedded"
            listType={t('Powiadomienia')}
            listCount={payload?.total}
            filters={
              <WorkspaceSelect
                choices={workplaces}
                value={workspace}
                disabled={mutating}
                onChange={(value) => setPreferences({ view, workspace: value })}
              />
            }
            actions={
              <>
                <button
                  type="button"
                  className="tasks-filter-button notifications-toolbar__read"
                  aria-label={t('Oznacz wszystkie jako przeczytane')}
                  disabled={loading || mutating || !payload?.filtered_unread_count}
                  title={t(
                    'Oznacz wszystkie powiadomienia z wybranego filtra jako przeczytane, również starsze',
                  )}
                  onClick={() => void action('read_all')}
                >
                  <Icon name="check" />
                  <span>{t('Oznacz wszystkie jako przeczytane')}</span>
                </button>
                <button
                  type="button"
                  className="tasks-icon-button"
                  disabled={loading || mutating || !payload?.deletable_count}
                  title={t('Usuń wszystkie powiadomienia z wybranego filtra')}
                  aria-label={t('Usuń wszystkie powiadomienia z wybranego filtra')}
                  onClick={() => confirm('delete_all')}
                >
                  <Icon name="trash-2" />
                </button>
                <button
                  type="button"
                  className={
                    fresh
                      ? 'tasks-filter-button notifications-new-items is-active'
                      : 'tasks-icon-button'
                  }
                  disabled={mutating}
                  title={refreshLabel}
                  aria-label={refreshLabel}
                  onClick={() => void load()}
                >
                  <Icon name="refresh-cw" />
                  {fresh ? <span>{refreshLabel}</span> : null}
                </button>
              </>
            }
          />
        </div>
        {error && !loadFailed ? (
          <p className="notifications-error" role="alert">
            {error}
          </p>
        ) : null}
        <div
          className="notifications-panel__content"
          ref={content}
          tabIndex={-1}
          aria-busy={loading || mutating}
        >
          {loadFailed ? (
            <PanelState
              icon="wifi-off"
              title={t('Nie udało się pobrać powiadomień')}
              retry={() => void load()}
            >
              {t('Sprawdź połączenie i spróbuj ponownie.')}
            </PanelState>
          ) : !payload ? (
            <LoadingRows />
          ) : !payload.items.length ? (
            <div className="notifications-panel__empty">
              <PanelState
                icon={view === 'archived' ? 'archive' : 'bell-off'}
                title={empty[view][0]}
              >
                {empty[view][1]}
              </PanelState>
            </div>
          ) : (
            <div className="dashboard-notifications-list" role="list">
              {payload.items.map((item, index) => (
                <Fragment key={item.key}>
                  {item.group_label !== payload.items[index - 1]?.group_label ? (
                    <div className="notifications-group-label" role="presentation">
                      {item.group_label}
                    </div>
                  ) : null}
                  <NotificationRow
                    item={item}
                    disabled={loading || mutating}
                    onOpen={openItem}
                    onAction={handleItemAction}
                  />
                </Fragment>
              ))}
            </div>
          )}
          {payload ? (
            <Pagination
              data={paginationData(payload.total, payload.page, String)}
              loading={loading}
              disabled={mutating}
              onChange={(target) => void load({ page: Number(target) })}
              label={t('Powiadomienia')}
            />
          ) : null}
        </div>
      </div>
      <span className="u-sr-only" role="status" aria-live="polite" aria-atomic="true">
        {status}
      </span>
    </Modal>
  );
}
