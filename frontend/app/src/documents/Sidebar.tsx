import { t } from '../shared/i18n';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../shared/Icon';
import { Pagination } from '../shared/Pagination';
import { RightSidebarContent, RightSidebarNavigation } from '../shared/RightSidebarContent';
import { errorMessage } from '../shared/api';
import { type Page, PageError, pageRequest } from '../shared/page';
import { DriveIcon } from './Icons';
import type { DirectoryData } from './types';

export default function Sidebar({
  data,
  api,
  token,
  readOnly,
  busy,
  openModal,
  onPage,
  drop,
}: {
  data: DirectoryData;
  api: string;
  token: string;
  readOnly: boolean;
  busy: boolean;
  openModal: (url: string) => void;
  onPage: (data: DirectoryData, url: string) => void;
  drop: string | null;
}) {
  const [items, setItems] = useState(data.sidebar),
    [pagination, setPagination] = useState(data.sidebar_window),
    [loading, setLoading] = useState(false),
    [error, setError] = useState('');
  const pending = useRef<AbortController>();
  useEffect(() => {
    setItems(data.sidebar);
    setPagination(data.sidebar_window);
    setLoading(false);
    setError('');
    return () => {
      pending.current?.abort();
      pending.current = undefined;
    };
  }, [data.sidebar, data.sidebar_window, api, token]);

  async function changePage(target: string) {
    if (pending.current || busy || !pagination || !target) return;
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    setError('');
    try {
      const result = await pageRequest<Page>(api, target, token, controller.signal);
      if (controller.signal.aborted || pending.current !== controller) return;
      if (result.type !== 'document-directory' || (result.data as DirectoryData).office)
        throw new Error(t('Nie udało się odczytać listy dysków.'));
      const next = result.data as DirectoryData;
      setItems(next.sidebar);
      setPagination(next.sidebar_window);
      onPage(next, result.url);
    } catch (exception) {
      if (controller.signal.aborted || pending.current !== controller) return;
      if (exception instanceof PageError && [401, 403, 404].includes(exception.status)) {
        setItems([]);
        setPagination({ ...pagination, count: 0, pages: [], previous: '', next: '' });
      }
      setError(errorMessage(exception));
    } finally {
      if (pending.current === controller) {
        pending.current = undefined;
        setLoading(false);
      }
    }
  }

  return (
    <RightSidebarContent>
      <RightSidebarNavigation
        title={t('Dyski')}
        listCount={pagination?.count ?? items.length}
        className="documents-sidebar--global"
        key={pagination?.page}
        id="documents-sidebar"
        aria-label={t('Panel dysków')}
        data-documents-sidebar
        busy={loading}
        action={
          !readOnly ? (
            <button
              type="button"
              className="tasks-icon-button app-action-pill app-action-primary"
              aria-label={t('Dodaj dysk')}
              title={t('Dodaj dysk')}
              aria-haspopup="dialog"
              disabled={busy}
              onClick={() => openModal(data.base_url + 'libraries/create/')}
            >
              <Icon name="plus" />
            </button>
          ) : null
        }
        footer={
          <>
            {error ? (
              <div className="tasks-modal__errors" role="alert">
                {error}
              </div>
            ) : null}
            <Pagination
              label={t('Dyski w panelu')}
              data={pagination ?? null}
              loading={loading}
              disabled={busy}
              onChange={(target) => void changePage(target)}
            />
          </>
        }
      >
        <li className="app-sidebar-navigation__row">
          <a
            className={`tasks-rail-link app-sidebar-navigation__link${data.libraries ? ' is-active' : ''}`}
            href={data.base_url}
            title={t('Wszystkie dyski')}
            aria-current={data.libraries ? 'page' : undefined}
          >
            <span className="app-sidebar-navigation__icon">
              <Icon name="hard-drive" />
            </span>
            <span className="app-sidebar-navigation__label">{t('Wszystkie dyski')}</span>
          </a>
        </li>
        {items.map((item) => (
          <li className="app-sidebar-navigation__row" key={item.id}>
            <a
              className={`tasks-rail-link app-sidebar-navigation__link documents-sidebar-library-link${data.library?.id === item.id ? ' is-active' : ''}${drop === item.target ? ' is-document-drop-target' : ''}`}
              href={item.url}
              title={item.name}
              aria-current={data.library?.id === item.id ? 'page' : undefined}
              data-doc-target={readOnly || item.can_write === false ? undefined : item.target}
              data-doc-label={item.name}
            >
              <span className="app-sidebar-navigation__icon">
                <DriveIcon color={item.color} />
              </span>
              <span className="app-sidebar-navigation__label">{item.name}</span>
            </a>
          </li>
        ))}
        {!items.length && !error ? (
          <li className="app-sidebar-navigation__empty">{t('Brak dysków w tym Workspace.')}</li>
        ) : null}
      </RightSidebarNavigation>
    </RightSidebarContent>
  );
}
