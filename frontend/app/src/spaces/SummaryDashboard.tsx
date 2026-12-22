import { t } from '../shared/i18n';
import { ViewToolbar } from './ViewToolbar';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { DashboardCanvas } from '../shared/DashboardCanvas';
import { EmptyState } from '../shared/EmptyState';
import { Icon } from '../shared/Icon';
import WidgetCatalog from '../shared/WidgetCatalog';
import { errorMessage } from '../shared/api';
import { pageRequest } from '../shared/page';
import { useDirtyGuard } from '../shared/useDirtyGuard';
import { addWidget, layoutsEqual, type SummaryWidget } from './summaryLayout';

const widgetDescriptions: Record<string, string> = {
  completed: t('Liczba zadań zakończonych w ostatnich 7 dniach.'),
  updated: t('Liczba zadań zaktualizowanych w ostatnich 7 dniach.'),
  created: t('Liczba zadań utworzonych w ostatnich 7 dniach.'),
  due: t('Zadania z terminem przypadającym w najbliższych 7 dniach.'),
  statuses: t('Podział otwartych i niedawno zakończonych zadań według statusu.'),
  activity: t('Najnowsze zmiany w zadaniach tej Przestrzeni.'),
  priorities: t('Liczba otwartych zadań według priorytetu.'),
  types: t('Udział poszczególnych typów zgłoszeń w zadaniach Przestrzeni.'),
  workload: t('Rozkład otwartych zadań według wykonawcy.'),
  epics: t('Postęp zadań należących do epików.'),
};
const metricIds = new Set(['completed', 'updated', 'created', 'due']);

export interface SummaryDashboardData {
  revision: number;
  widgets: SummaryWidget[];
  columns: number;
  save_url: string;
  catalog: {
    id: string;
    label: string;
    icon: string;
    min_w: number;
    min_h: number;
    default_w: number;
    default_h: number;
  }[];
}

export default function SummaryDashboard({
  initial,
  api,
  csrfToken,
  readOnly,
  renderWidget,
  refresh,
  filters,
  createAction,
  taskCount,
}: {
  initial: SummaryDashboardData;
  api: string;
  csrfToken: string;
  readOnly: boolean;
  renderWidget: (id: string) => ReactNode;
  refresh: () => Promise<void>;
  filters?: ReactNode;
  createAction: ReactNode;
  taskCount: number;
}) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial.widgets);
  const [editing, setEditing] = useState(false);
  const [catalog, setCatalog] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const editButton = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const life = useRef(new AbortController());
  const pending = useRef(false);
  const dirty = !layoutsEqual(saved.widgets, draft);
  useDirtyGuard(editing && dirty, busy);
  useEffect(() => () => life.current.abort(), []);
  useEffect(() => {
    setSaved(initial);
    setDraft(initial.widgets);
  }, [initial]);
  function beginEditing() {
    setEditing(true);
    setError('');
    setNotice(t('Włączono edycję pulpitu.'));
    requestAnimationFrame(() => addButton.current?.focus());
  }
  function finishEditing() {
    setEditing(false);
    setCatalog(false);
    requestAnimationFrame(() => editButton.current?.focus());
  }
  function cancel() {
    setDraft(saved.widgets);
    setError('');
    setNotice(t('Anulowano zmiany układu.'));
    finishEditing();
  }
  async function save() {
    if (pending.current) return;
    if (!dirty) {
      finishEditing();
      return;
    }
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await pageRequest<{ dashboard: SummaryDashboardData }>(
        api,
        saved.save_url,
        csrfToken,
        life.current.signal,
        { revision: saved.revision, widgets: draft },
      );
      if (!life.current.signal.aborted) {
        setSaved(result.dashboard);
        setDraft(result.dashboard.widgets);
        setNotice(t('Układ pulpitu zapisany.'));
        finishEditing();
      }
    } catch (exception) {
      if (!life.current.signal.aborted) setError(errorMessage(exception));
    } finally {
      pending.current = false;
      if (!life.current.signal.aborted) setBusy(false);
    }
  }
  async function reload() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await refresh();
      if (!life.current.signal.aborted) {
        setNotice(t('Pulpit odświeżony.'));
        finishEditing();
      }
    } catch (exception) {
      if (!life.current.signal.aborted) setError(errorMessage(exception));
    } finally {
      pending.current = false;
      if (!life.current.signal.aborted) setBusy(false);
    }
  }
  return (
    <div className={`work-summary-dashboard ${editing ? 'is-editing' : ''}`} aria-busy={busy}>
      <ViewToolbar
        className="work-summary-toolbar app-toolbar--embedded"
        listType={t('Zadania')}
        listCount={taskCount}
        context={
          editing ? (
            <span>
              <span className="work-summary-edit-hint-desktop">
                {t(
                  'Przeciągnij kafelek za uchwyt, a jego rozmiar zmień w prawym dolnym rogu. Możesz też użyć strzałek na uchwytach.',
                )}
              </span>
              <span className="work-summary-edit-hint-mobile">
                {t('Dodawaj gadżety i zapisuj zmiany układu.')}
              </span>
              {dirty ? t(' Niezapisane zmiany.') : null}
            </span>
          ) : null
        }
        actions={
          editing ? (
            <>
              <button
                type="button"
                className="tasks-filter-button app-action-pill"
                disabled={busy}
                onClick={cancel}
              >
                {t('Anuluj')}
              </button>
              <button
                type="button"
                className="tasks-filter-button app-action-pill app-action-primary"
                disabled={busy}
                onClick={() => void save()}
              >
                <Icon name="check" />
                {busy ? t('Zapisywanie…') : t('Zapisz')}
              </button>
            </>
          ) : (
            <>
              {!readOnly && saved.save_url ? (
                <button
                  ref={editButton}
                  type="button"
                  className="tasks-filter-button"
                  disabled={busy}
                  onClick={beginEditing}
                >
                  <Icon name="pencil" />
                  {t('Edytuj pulpit')}
                </button>
              ) : null}
              {createAction}
            </>
          )
        }
      >
        {editing ? (
          <button
            ref={addButton}
            type="button"
            className="tasks-filter-button app-action-pill app-action-primary"
            aria-haspopup="dialog"
            disabled={busy}
            onClick={() => setCatalog(true)}
          >
            <Icon name="plus" />
            {t('Dodaj widżet')}
          </button>
        ) : (
          filters
        )}
      </ViewToolbar>
      {error ? (
        <div className="tasks-modal__errors work-summary-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="tasks-filter-button"
            disabled={busy}
            onClick={() => {
              if (dirty)
                window.showConfirmModal({
                  title: t('Odśwież pulpit'),
                  message: t('Odrzucić niezapisany układ i wczytać aktualną wersję?'),
                  confirmText: t('Odrzuć i odśwież'),
                  cancelText: t('Wróć do edycji'),
                  onConfirm: () => void reload(),
                });
              else void reload();
            }}
          >
            {t('Wczytaj aktualny układ')}
          </button>
        </div>
      ) : null}
      <span className="u-sr-only" role="status" aria-live="polite">
        {notice}
      </span>
      {draft.length ? (
        <DashboardCanvas
          widgets={draft}
          catalog={saved.catalog.map((item) => ({
            ...item,
            is_metric: metricIds.has(item.id),
          }))}
          editing={editing}
          busy={busy}
          onChange={setDraft}
          renderWidget={renderWidget}
          onNotice={setNotice}
          ariaLabel={t('Gadżety pulpitu przestrzeni')}
        />
      ) : (
        <EmptyState
          title={t('Ten pulpit jest pusty.')}
          description={
            readOnly
              ? t('W tym widoku nie dodano jeszcze gadżetów.')
              : t('Otwórz edycję pulpitu i wybierz gadżety, które chcesz tutaj wyświetlać.')
          }
          illustration="work"
        />
      )}
      {catalog ? (
        <WidgetCatalog
          items={saved.catalog.map((item) => ({
            id: item.id,
            label: item.label,
            description: widgetDescriptions[item.id] || '',
            preview: renderWidget(item.id),
            previewWidth: metricIds.has(item.id) ? 320 : 560,
            previewHeight: metricIds.has(item.id) ? 140 : 420,
            previewCaption: t('Podgląd bieżących danych'),
            added: draft.some((widget) => widget.id === item.id),
          }))}
          disabled={busy}
          onAdd={(id) => {
            const item = saved.catalog.find((entry) => entry.id === id);
            if (!item || busy || draft.some((widget) => widget.id === id)) return;
            setDraft((current) => addWidget(current, { id, w: item.default_w, h: item.default_h }));
            setNotice(t('Dodano gadżet: {label}.', { label: item.label }));
          }}
          onClose={() => setCatalog(false)}
        />
      ) : null}
    </div>
  );
}
