import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '../shared/Icon';
import { RightSidebarContent } from '../shared/RightSidebarContent';
import { errorMessage } from '../shared/api';
import { PageError, pageRequest } from '../shared/page';
import { FileIcon } from './Icons';
import type { DirectoryData, RecentDocument } from './types';

const creationOptions = [
  ['word', 'Dokument'],
  ['cell', 'Arkusz kalkulacyjny'],
  ['slide', 'Prezentacja'],
  ['pdf', 'PDF'],
  ['form', 'Formularz PDF'],
  ['board', 'Tablica'],
  ['upload', 'Prześlij dokumenty'],
] as const;

export default function OfficeSidebar({
  data,
  api,
  token,
  canCreate,
  busy,
  actionError,
  openedPreview,
  openModal,
}: {
  data: DirectoryData;
  api: string;
  token: string;
  canCreate: boolean;
  busy: boolean;
  actionError: string;
  openedPreview?: string;
  openModal: (url: string, trigger: HTMLElement) => void;
}) {
  const [recent, setRecent] = useState(data.recent_documents || []);
  const [error, setError] = useState('');
  const pending = useRef<AbortController>();
  const url = data.recent_url;
  const refresh = useCallback(async () => {
    if (!url) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setError('');
    try {
      const result = await pageRequest<{ recent_documents: RecentDocument[] }>(
        api,
        url,
        token,
        controller.signal,
      );
      if (!controller.signal.aborted) setRecent(result.recent_documents);
    } catch (exception) {
      if (controller.signal.aborted) return;
      if (exception instanceof PageError && [401, 403, 404].includes(exception.status))
        setRecent([]);
      setError(errorMessage(exception));
    } finally {
      if (pending.current === controller) pending.current = undefined;
    }
  }, [api, token, url]);

  useEffect(() => {
    const onFocus = () => {
      if (!document.hidden && !pending.current) void refresh();
    };
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) onFocus();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('pageshow', onShow);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('pageshow', onShow);
      document.removeEventListener('visibilitychange', onFocus);
      pending.current?.abort();
      pending.current = undefined;
    };
  }, [refresh]);
  useEffect(() => {
    if (openedPreview) void refresh();
  }, [openedPreview, refresh]);

  return (
    <RightSidebarContent>
      <div className="app-sidebar-navigation office-sidebar" aria-busy={busy}>
        {actionError ? (
          <div className="tasks-modal__errors" role="alert">
            {actionError}
          </div>
        ) : null}
        <div className="app-sidebar-navigation__nav">
          {canCreate ? (
            <section className="office-quick-create" aria-labelledby="office-quick-create-title">
              <header className="app-sidebar-navigation__header">
                <h2 id="office-quick-create-title">Tworzenie dokumentów</h2>
              </header>
              <ul className="app-sidebar-navigation__list">
                {creationOptions.map(([kind, label]) => (
                  <li key={kind}>
                    <button
                      type="button"
                      className="documents-card office-create-card"
                      aria-label={kind === 'upload' ? label : `Utwórz plik: ${label}`}
                      aria-haspopup="dialog"
                      disabled={busy}
                      onClick={(event) =>
                        openModal(
                          kind === 'upload' ? data.upload_url : data.create_url + '?type=' + kind,
                          event.currentTarget,
                        )
                      }
                    >
                      {kind === 'upload' ? (
                        <Icon name="cloud-upload" />
                      ) : (
                        <span
                          className="office-create-card-file-icon"
                          data-office-file-type={kind}
                          aria-hidden="true"
                        />
                      )}
                      <span className="office-create-card-label">{label}</span>
                      <span className="office-create-card-plus" aria-hidden="true">
                        <Icon name={kind === 'upload' ? 'upload' : 'plus'} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section
            className="office-recent-documents"
            aria-labelledby="office-recent-documents-title"
          >
            <header className="app-sidebar-navigation__header">
              <h2 id="office-recent-documents-title">Ostatnio używane ({recent.length})</h2>
            </header>
            {recent.length ? (
              <ul className="app-sidebar-navigation__list">
                {recent.map((item) => (
                  <li key={item.id} className="app-sidebar-navigation__row">
                    <a
                      className="tasks-rail-link app-sidebar-navigation__link"
                      href={item.url}
                      title={item.name}
                      target={item.full_editor ? '_blank' : undefined}
                      rel={item.full_editor ? 'noopener' : undefined}
                      aria-haspopup={item.preview ? 'dialog' : undefined}
                      onClick={(event) => {
                        if (
                          item.preview &&
                          !event.metaKey &&
                          !event.ctrlKey &&
                          !event.shiftKey &&
                          !event.altKey
                        ) {
                          event.preventDefault();
                          openModal(item.url, event.currentTarget);
                        }
                      }}
                    >
                      <span className="app-sidebar-navigation__icon app-sidebar-navigation__icon--large">
                        <FileIcon variant={item.variant} />
                      </span>
                      <span className="app-sidebar-navigation__label">{item.name}</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : error ? null : (
              <p className="app-sidebar-navigation__empty">Brak ostatnio używanych plików.</p>
            )}
            {error ? (
              <div className="tasks-modal__errors" role="alert">
                {error}
                <button
                  type="button"
                  className="tasks-filter-button"
                  onClick={() => void refresh()}
                >
                  Spróbuj ponownie
                </button>
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </RightSidebarContent>
  );
}
