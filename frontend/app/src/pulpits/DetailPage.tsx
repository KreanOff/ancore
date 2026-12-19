import { t } from '../shared/i18n';
import { PageHeader, PageHeaderBanner } from '../shared/PageHeader';
import { useEffect, useId, useRef, useState } from 'react';
import { FormDialog } from '../forms/FormDialog';
import { DashboardCanvas } from '../shared/DashboardCanvas';
import { EmptyState } from '../shared/EmptyState';
import { Icon } from '../shared/Icon';
import { openRightSidebar } from '../shared/RightSidebarContent';
import { errorMessage } from '../shared/api';
import { type Page, type PageProps, pageRequest, setPageLocation } from '../shared/page';
import { useDirtyGuard } from '../shared/useDirtyGuard';
import { usePageActions } from '../shared/usePageActions';
import { addWidget, layoutsEqual } from '../spaces/summaryLayout';
import { DashboardActions, confirmDelete } from './Actions';
import Catalog from './Catalog';
import GadgetCard from './Gadget';
import type { DetailData, Gadget } from './types';
import { startAutoRefresh } from './autoRefresh';

export default function DetailPage(props: PageProps) {
  return <DashboardView {...props} />;
}

export function DashboardView(props: PageProps) {
  const { initial, csrfToken } = props;
  const [data, setData] = useState(initial.data as DetailData);
  const [draft, setDraft] = useState(data.grid.widgets);
  const [draftGadgets, setDraftGadgets] = useState<Partial<Record<string, Gadget>>>({});
  const [editing, setEditing] = useState(data.editing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const actions = usePageActions(props, data.modal);
  const life = useRef(new AbortController());
  const pending = useRef(false);
  const nextDraftId = useRef(0);
  const actionsId = useId();
  const addButton = useRef<HTMLButtonElement>(null);
  const dashboard = data.dashboard;
  const dirty = !layoutsEqual(data.grid.widgets, draft);
  const locked = busy || actions.busy || !!actions.modal;
  const allowActionNavigation = useDirtyGuard(editing && dirty, busy || actions.busy);
  const automaticRefresh = useRef<() => Promise<void>>();
  automaticRefresh.current = async () => {
    if (
      pending.current ||
      editing ||
      locked ||
      document.querySelector('.tasks-modal.is-open') ||
      !navigator.onLine
    )
      return;
    await refresh(true);
  };
  useEffect(() => {
    if (editing) return;
    return startAutoRefresh(dashboard.refresh_interval, () => automaticRefresh.current!());
  }, [editing, dashboard.refresh_interval]);
  useEffect(() => () => life.current.abort(), []);
  useEffect(() => {
    document.title = `${dashboard.name} | ancore`;
  }, [dashboard.name]);

  function accept(next: DetailData) {
    setData(next);
    setDraft(next.grid.widgets);
    setDraftGadgets({});
  }
  function finishEditing() {
    setEditing(false);
    setPageLocation(dashboard.url);
    requestAnimationFrame(() => document.getElementById(actionsId)?.focus());
  }
  function beginEditing() {
    setEditing(true);
    setError('');
    setPageLocation(data.editor_url);
    setNotice(t('Włączono edycję pulpitu.'));
    requestAnimationFrame(() => addButton.current?.focus());
  }
  function showCatalog() {
    openRightSidebar();
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLInputElement>('.widget-catalog-sidebar input[type="search"]')
        ?.focus({ preventScroll: true }),
    );
  }
  function cancel() {
    setDraft(data.grid.widgets);
    setDraftGadgets({});
    setError('');
    setNotice(t('Anulowano zmiany układu.'));
    finishEditing();
  }
  async function read(target: string) {
    const page = await pageRequest<Page>(initial.api_url, target, csrfToken, life.current.signal);
    if (page.type !== 'pulpit-detail') throw new Error(t('Nie udało się odświeżyć pulpitu.'));
    return page.data as DetailData;
  }
  async function refresh(automatic = false) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const next = await read(editing ? data.editor_url : dashboard.url);
      if (!life.current.signal.aborted) {
        accept(next);
        if (!automatic) setNotice(t('Pulpit odświeżony.'));
      }
    } catch (exception) {
      if (!life.current.signal.aborted) setError(errorMessage(exception));
    } finally {
      pending.current = false;
      if (!life.current.signal.aborted) setBusy(false);
    }
  }
  async function save() {
    if (pending.current || locked) return;
    if (!dirty) {
      finishEditing();
      return;
    }
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await pageRequest<{ page: Page }>(
        initial.api_url,
        data.grid.save_url,
        csrfToken,
        life.current.signal,
        {
          revision: data.grid.revision,
          widgets: draft.map((widget) => {
            const gadget = draftGadgets[widget.id];
            return gadget ? { ...widget, kind: gadget.kind } : widget;
          }),
        },
      );
      if (!life.current.signal.aborted) {
        accept(result.page.data as DetailData);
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
  function add(kind: string) {
    if (locked || !editing || draft.length >= data.max_gadgets) return '';
    const entry = data.gadget_catalog.find((item) => item.kind === kind);
    if (!entry) return '';
    const id = `new-${++nextDraftId.current}`;
    const next = addWidget(draft, { id, w: 6, h: 8 });
    if (next === draft) return t('Brak miejsca na kolejny gadżet.');
    setDraftGadgets((current) => ({
      ...current,
      [id]: {
        id: 0,
        kind: entry.kind,
        label: entry.name,
        icon: entry.icon,
        edit_url: '',
        delete_url: '',
        unavailable: false,
      },
    }));
    setDraft(next);
    return t('Dodano gadżet: {name}. Zapisz układ, aby zachować zmiany.', { name: entry.name });
  }
  async function configured() {
    // Configuration is available only with a saved layout. Read its new revision
    // without navigating away from the editor or losing its focus context.
    const next = await read(data.editor_url);
    if (!life.current.signal.aborted) {
      accept(next);
      actions.close();
      setNotice(t('Konfiguracja gadżetu zapisana.'));
    }
  }
  const gadgets = new Map(data.columns.flat().map((gadget) => [String(gadget.id), gadget]));
  const widgetCatalog = draft.map((widget) => {
    const gadget = gadgets.get(widget.id) ?? draftGadgets[widget.id];
    return { id: widget.id, label: gadget?.label ?? '', icon: gadget?.icon, min_w: 4, min_h: 5 };
  });
  function remove(id: string) {
    if (!editing || locked || pending.current) return;
    const item = widgetCatalog.find((widget) => widget.id === id);
    if (!item) return;
    setDraft((current) => current.filter((widget) => widget.id !== id));
    setDraftGadgets((current) => {
      if (!current[id]) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
    setNotice(
      t('Usunięto gadżet: {name}. Zapisz układ, aby zachować zmiany.', { name: item.label }),
    );
    addButton.current?.focus({ preventScroll: true });
  }
  const reload = () => {
    if (dirty)
      window.showConfirmModal({
        title: t('Odśwież pulpit'),
        message: t('Odrzucić niezapisany układ i wczytać aktualną wersję?'),
        confirmText: t('Odrzuć i odśwież'),
        cancelText: t('Wróć do edycji'),
        onConfirm: () => void refresh(),
      });
    else void refresh();
  };
  return (
    <div
      className={`dashboard-page dashboard-overview pulpits-page pulpit-grid-page ${editing ? 'pulpit-editor-page' : ''}`}
      data-react-screen="pulpit-detail"
    >
      <PageHeader
        className="pulpit-topbar"
        heading={
          <>
            {!editing && (
              <>
                <PageHeaderBanner
                  url={dashboard.banner_url}
                  crop={dashboard.banner_crop}
                  preset={dashboard.banner_preset || 'station'}
                />
                <span
                  className="pulpit-kicker"
                  data-long-title={dashboard.name.length > 22 || undefined}
                >
                  {t('Pulpity')}
                </span>
              </>
            )}
            <h1 className="tasks-topbar-title" title={dashboard.name}>
              {dashboard.name}
            </h1>
          </>
        }
        actions={
          editing ? (
            <>
              <button
                ref={addButton}
                type="button"
                className="tasks-tag-topbar-button tasks-tag-topbar-button--secondary app-action-pill app-action-primary"
                aria-controls="app-right-sidebar"
                disabled={locked}
                onClick={showCatalog}
              >
                <Icon name="plus" />
                <span>{t('Dodaj gadżet')}</span>
              </button>
              <button
                type="button"
                className="tasks-tag-topbar-button tasks-tag-topbar-button--secondary pulpit-layout-action"
                disabled={locked}
                onClick={cancel}
              >
                {t('Anuluj')}
              </button>
              <button
                type="button"
                className="tasks-tag-topbar-button tasks-tag-topbar-button--row-highlight pulpit-layout-action"
                disabled={locked}
                onClick={() => void save()}
              >
                <Icon name="check" />
                <span>{busy ? t('Zapisywanie…') : t('Zapisz układ')}</span>
              </button>
            </>
          ) : (
            <DashboardActions
              item={dashboard}
              busy={locked}
              triggerId={actionsId}
              edit={beginEditing}
              refresh={() => void refresh()}
              remove={() =>
                confirmDelete(
                  t('Usuń pulpit'),
                  dashboard.name,
                  () =>
                    void actions.act(dashboard.delete_url, {}, undefined, allowActionNavigation),
                )
              }
            />
          )
        }
      />
      <div className="dashboard-main work-content">
        <div className={`work-summary-dashboard ${editing ? 'is-editing' : ''}`} aria-busy={busy}>
          {error || actions.error ? (
            <div className="tasks-modal__errors work-summary-error" role="alert">
              <span>{error || actions.error}</span>
              <button
                type="button"
                className="tasks-filter-button"
                disabled={locked}
                onClick={reload}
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
              catalog={widgetCatalog}
              editing={editing}
              busy={locked}
              onChange={setDraft}
              onRemove={dashboard.editable ? remove : undefined}
              onNotice={setNotice}
              ariaLabel={t('Gadżety pulpitu')}
              renderWidget={(id) => {
                const gadget = gadgets.get(id) ?? draftGadgets[id];
                return gadget ? <GadgetCard data={gadget} preview={!gadget.id} /> : null;
              }}
            />
          ) : (
            <EmptyState
              title={t('Ten pulpit jest pusty.')}
              description={
                dashboard.editable
                  ? editing
                    ? t('Wybierz gadżet z prawego panelu, aby uzupełnić pulpit.')
                    : t('Otwórz edycję pulpitu i wybierz gadżety, które chcesz tutaj wyświetlać.')
                  : t('Twórca pulpitu nie dodał jeszcze gadżetów.')
              }
              src={data.illustration}
            />
          )}
        </div>
      </div>
      {editing ? <Catalog data={data} count={draft.length} busy={locked} add={add} /> : null}
      {actions.modal ? (
        <FormDialog
          data={actions.modal}
          returnFocus={actions.returnFocus}
          api={initial.api_url}
          csrfToken={csrfToken}
          onClose={actions.close}
          onSaved={configured}
        />
      ) : null}
    </div>
  );
}
