import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '../shared/api';
import { t } from '../shared/i18n';
import { Icon } from '../shared/Icon';
import { Modal } from '../shared/Modal';
import { PageError, pageRequest } from '../shared/page';
import { useDialogRequest } from '../shared/useDialogRequest';
import type { Item } from '../spaces/types';
import { TaskDescription, TaskSidebar } from './TaskDetails';
import { statusChange } from './TaskWorkflow';
import type { TaskDetailsData } from './types';

export function SubtaskPreview({
  item,
  returnFocus,
  api,
  csrfToken,
  onClose,
  onEdit,
  onSaved,
}: {
  item: Item;
  returnFocus: () => HTMLElement;
  api: string;
  csrfToken: string;
  onClose: () => void;
  onEdit: () => void;
  onSaved: () => Promise<void>;
}) {
  const url = new URL(item.url, location.origin);
  url.search = '?preview=1';
  const { data, loading, error, load } = useDialogRequest<TaskDetailsData>(
    api,
    csrfToken,
    url.href,
    (result) =>
      result?.item?.id === item.id &&
      typeof result.description_html === 'string' &&
      Array.isArray(result.tags) &&
      Array.isArray(result.planning_fields) &&
      Array.isArray(result.item.transitions),
    t('Nie udało się wczytać podglądu podzadania.'),
  );
  const [pendingStatus, setPendingStatus] = useState('');
  const [actionError, setActionError] = useState('');
  const saving = useRef<AbortController | null>(null);
  useEffect(() => () => saving.current?.abort(), []);

  async function changeStatus(status: string) {
    if (
      !data?.can_edit ||
      !data.item.editable ||
      !data.item.action_url ||
      loading ||
      error ||
      saving.current
    )
      return;
    const change = statusChange(data.item, status);
    if (!change) return;
    const controller = new AbortController();
    saving.current = controller;
    setPendingStatus(status);
    setActionError('');
    try {
      const result = await pageRequest<{ saved: boolean }>(
        api,
        data.item.action_url,
        csrfToken,
        controller.signal,
        change,
      );
      if (!result.saved) throw new Error(t('Nie udało się wykonać operacji. Spróbuj ponownie.'));
      if (!controller.signal.aborted) await Promise.all([load(), onSaved()]);
    } catch (reason) {
      if (!controller.signal.aborted) {
        setActionError(errorMessage(reason));
        if (reason instanceof PageError && [400, 403, 404].includes(reason.status)) await load();
      }
    } finally {
      saving.current = null;
      if (!controller.signal.aborted) setPendingStatus('');
    }
  }

  return (
    <Modal
      title={t('Podgląd podzadania {key}', { key: item.key })}
      className="work-subtask-preview"
      returnFocus={returnFocus}
      onClose={onClose}
      pending={!!pendingStatus}
    >
      {error ? (
        <div className="tasks-modal__body">
          <p className="tasks-modal__errors" role="alert">
            {data && !actionError
              ? t('Zapisano zmiany, ale nie udało się odświeżyć zadania. {value}', { value: error })
              : error}
          </p>
          <button type="button" className="btn btn-secondary" onClick={() => void load()}>
            {t('Spróbuj ponownie')}
          </button>
        </div>
      ) : data ? (
        <div className="work-subtask-preview__content" aria-busy={loading}>
          <section className="tasks-modal__body">
            <h3>{data.item.title}</h3>
            <h4 className="work-task-heading">
              <Icon name="align-left" />
              {t('Opis')}
            </h4>
            <TaskDescription html={data.description_html} />
          </section>
          <TaskSidebar
            data={data}
            disabled={loading || !!pendingStatus}
            pendingStatus={pendingStatus}
            onTransition={changeStatus}
            onError={setActionError}
            showEstimate
            feedback={
              actionError ? (
                <div className="tasks-error-banner" role="alert">
                  {actionError}
                </div>
              ) : null
            }
          />
        </div>
      ) : (
        <div className="tasks-modal__body" role="status">
          {t('Ładowanie podglądu…')}
        </div>
      )}
      <footer className="tasks-modal__footer">
        <button
          type="button"
          className="btn btn-secondary app-action-pill"
          disabled={!!pendingStatus}
          data-close-modal
        >
          {t('Zamknij')}
        </button>
        {item.editable && data?.can_edit && data.item.editable && !error ? (
          <button
            type="button"
            className="tasks-modal__submit"
            disabled={loading || !!pendingStatus}
            onClick={onEdit}
          >
            <Icon name="pencil" />
            {t('Edytuj')}
          </button>
        ) : null}
      </footer>
    </Modal>
  );
}
