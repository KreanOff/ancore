import { t } from '../shared/i18n';
import { ToolbarSelectionActions } from '../shared/DirectoryToolbar';
import {
  type DragEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Avatar } from '../shared/Avatar';
import { Icon } from '../shared/Icon';
import { EmptyState } from '../shared/EmptyState';
import { LoadMore } from '../shared/LoadMore';
import { Pagination, type PaginationData } from '../shared/Pagination';
import { Select } from '../shared/Select';
import { StatusGroup } from '../shared/StatusGroup';
import { FormDialog, type FormDialogData } from '../forms/FormDialog';
import { errorMessage } from '../shared/api';
import { type Page, type PageProps, navigate, pageRequest, setPageLocation } from '../shared/page';
import { ItemCard, ItemRow } from './Item';
import {
  hasItemFilters,
  ItemFiltering,
  ItemSummaryFilter,
  ItemToolbar,
  type FilterUrlChange,
} from './ItemToolbar';
import { ReportsView, SettingsPage, Summary, Timeline } from './views';
import { SpaceHeader } from './SpaceHeader';
import { dateLabel, type DetailData, type Item, type Sprint, type Status } from './types';
import { useItemMotion } from './useItemMotion';
import { boardMoveError, wipReached } from './kanban';

type ItemQueryOperation = NonNullable<Parameters<FilterUrlChange>[1]>;

export default function DetailPage({ initial, csrfToken }: PageProps) {
  const [data, setData] = useState(initial.data as DetailData),
    [modal, setModal] = useState<FormDialogData | null>((initial.data as DetailData).modal),
    [operationBusy, setBusy] = useState(false),
    [queryLoading, setQueryLoading] = useState(false),
    [queryError, setQueryError] = useState<{
      target: string;
      operation: ItemQueryOperation;
      message: string;
    } | null>(null),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [loadingStatus, setLoadingStatus] = useState(''),
    [listError, setListError] = useState<{ key: string; message: string } | null>(null),
    [selected, setSelected] = useState<Set<number>>(new Set()),
    [destination, setDestination] = useState(''),
    [dragged, setDragged] = useState<Item | null>(null);
  const motion = useItemMotion(data, () => {
    setDragged(null);
    setNotice(t('Anulowano przeciąganie zadania.'));
  });
  const life = useRef(new AbortController()),
    queryRequest = useRef<{
      controller: AbortController;
      target: string;
      completion: Promise<void>;
      sortRequested: boolean;
    } | null>(null),
    backgroundRead = useRef<AbortController | null>(null),
    resultsLocked = useRef<Promise<void> | null>(null),
    modalReturnFocus = useRef<HTMLElement | null>(null),
    reorderFocus = useRef<HTMLAnchorElement | null>(null),
    pending = useRef(false),
    currentUrl = useRef(initial.url),
    listScroll = useRef<string | null>(null);
  const busy = operationBusy || queryLoading;
  const refreshState = useRef({ data, modal, dragged, busy });
  refreshState.current = { data, modal, dragged, busy };
  useEffect(() => {
    function beforeNavigate(event: Event) {
      const controller = queryRequest.current?.controller || backgroundRead.current;
      if (controller) {
        queueMicrotask(() => {
          if (!event.defaultPrevented) controller.abort();
        });
      }
    }
    document.addEventListener('ancore:before-navigate', beforeNavigate);
    return () => {
      document.removeEventListener('ancore:before-navigate', beforeNavigate);
      life.current.abort();
      queryRequest.current?.controller.abort();
      backgroundRead.current?.abort();
    };
  }, []);
  function lockResults() {
    if (pending.current || queryRequest.current || resultsLocked.current) return null;
    let unlock!: () => void;
    resultsLocked.current = new Promise((resolve) => {
      unlock = resolve;
    });
    return () => {
      resultsLocked.current = null;
      unlock();
    };
  }
  function beginResultRead() {
    backgroundRead.current?.abort();
    const request = new AbortController();
    backgroundRead.current = request;
    return request;
  }
  async function readResults(target: string, signal: AbortSignal, message: string) {
    const page = await pageRequest<Page>(
      initial.api_url,
      target,
      csrfToken,
      AbortSignal.any([signal, life.current.signal]),
    );
    const next = page.data as DetailData;
    if (
      page.type !== 'space-detail' ||
      next?.space?.id !== data.space.id ||
      next.view !== data.view
    )
      throw new Error(message);
    return { next, url: page.url || target };
  }
  function keepVisibleSelection(items: Item[]) {
    setSelected((current) => {
      if (!current.size) return current;
      const visible = new Set(items.map((item) => item.id));
      const next = new Set([...current].filter((id) => visible.has(id)));
      return next.size === current.size ? current : next;
    });
  }
  async function refreshCurrentResults(message: string) {
    if (queryRequest.current) return false;
    const request = beginResultRead();
    try {
      const { next, url } = await readResults(currentUrl.current, request.signal, message);
      if (request.signal.aborted || life.current.signal.aborted) return false;
      if (url !== currentUrl.current) {
        currentUrl.current = url;
        setPageLocation(url);
      }
      setData(next);
      keepVisibleSelection(next.items);
      return true;
    } catch (exception) {
      if (request.signal.aborted || life.current.signal.aborted) return false;
      throw exception;
    } finally {
      if (backgroundRead.current === request) backgroundRead.current = null;
    }
  }
  function mergeItemQuery(target: string, operation: ItemQueryOperation, pendingTarget: string) {
    const incoming = new URL(target, location.origin);
    const pending = new URL(pendingTarget, location.origin);
    if (incoming.pathname !== pending.pathname) return target;
    if (operation === 'search') {
      const phrase = incoming.searchParams.get('q');
      if (phrase) pending.searchParams.set('q', phrase);
      else pending.searchParams.delete('q');
      return pending.pathname + pending.search;
    }
    const [next, sort] = operation === 'sort' ? [pending, incoming] : [incoming, pending];
    const [first, ...others] = sort.searchParams.getAll('sort');
    if (first === undefined) next.searchParams.delete('sort');
    else {
      next.searchParams.set('sort', first);
      for (const value of others) next.searchParams.append('sort', value);
    }
    return next.pathname + next.search;
  }
  async function updateItemQuery(target: string, operation: ItemQueryOperation = 'filter') {
    if (life.current.signal.aborted) return;
    const previous = queryRequest.current;
    const pending = previous && !previous.controller.signal.aborted ? previous : null;
    const sorting = operation === 'sort';
    const sortRequested = sorting || !!pending?.sortRequested;
    if (pending) {
      if (operation === 'search' || sortRequested)
        target = mergeItemQuery(target, operation, pending.target);
      if (operation === 'filter') target = mergeItemQuery(pending.target, 'search', target);
    }
    previous?.controller.abort();
    backgroundRead.current?.abort();
    const controller = new AbortController();
    let finish!: () => void;
    const completion = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const request = { controller, target, completion, sortRequested };
    queryRequest.current = request;
    setQueryError(null);
    setQueryLoading(true);
    try {
      // Start after any in-flight save so the new results include its changes.
      if (resultsLocked.current) await resultsLocked.current;
      if (controller.signal.aborted) return;
      const { next, url } = await readResults(
        target,
        controller.signal,
        sorting
          ? t('Odpowiedź nie zawiera zadań tej Przestrzeni. Spróbuj ponownie.')
          : t('Nie udało się wczytać wyników filtrowania. Spróbuj ponownie.'),
      );
      if (controller.signal.aborted || life.current.signal.aborted) return;
      if (url !== currentUrl.current) {
        setPageLocation(url, true);
        currentUrl.current = url;
      }
      setData((current) => {
        // A query refresh does not replace the summary editor's current layout draft.
        const dashboard = current.summary?.dashboard;
        if (next.summary && dashboard?.revision === next.summary.dashboard.revision)
          return { ...next, summary: { ...next.summary, dashboard } };
        return next;
      });
      setSelected(new Set());
      setDestination('');
      setListError(null);
      setNotice(
        sorting ? t('Zaktualizowano kolejność zadań.') : t('Zaktualizowano wyniki filtrowania.'),
      );
    } catch (exception) {
      if (!controller.signal.aborted && !life.current.signal.aborted) {
        const reason =
          exception instanceof Error && exception.name === 'TimeoutError'
            ? t('Serwer nie odpowiedział na czas. Spróbuj ponownie.')
            : errorMessage(exception);
        setQueryError({
          target,
          operation,
          message: sorting ? t('Nie udało się posortować zadań. {reason}', { reason }) : reason,
        });
      }
    } finally {
      const current = queryRequest.current;
      if (current === request) {
        queryRequest.current = null;
        if (!life.current.signal.aborted) setQueryLoading(false);
      } else if (current) {
        // Keep the earlier controls' pending values until the merged request settles.
        await current.completion;
      }
      finish();
    }
  }
  useEffect(() => {
    async function refreshOnFocus() {
      const current = refreshState.current;
      if (
        document.visibilityState !== 'visible' ||
        current.data.view !== 'board' ||
        pending.current ||
        queryRequest.current ||
        current.busy ||
        current.modal ||
        current.dragged ||
        document.querySelector('.tasks-modal.is-open')
      )
        return;
      pending.current = true;
      setBusy(true);
      try {
        const refreshed = await refreshCurrentResults(
          t('Nie udało się odświeżyć tablicy. Spróbuj ponownie.'),
        );
        if (refreshed) setError('');
      } catch (exception) {
        if (!life.current.signal.aborted) setError(errorMessage(exception));
      } finally {
        pending.current = false;
        if (!life.current.signal.aborted) setBusy(false);
      }
    }
    window.addEventListener('focus', refreshOnFocus);
    document.addEventListener('visibilitychange', refreshOnFocus);
    return () => {
      window.removeEventListener('focus', refreshOnFocus);
      document.removeEventListener('visibilitychange', refreshOnFocus);
    };
  }, []);
  useLayoutEffect(() => {
    const root = motion.root.current,
      key = listScroll.current;
    listScroll.current = null;
    if (!root || !key) return;
    if (data.view === 'backlog') {
      const group = key === 'backlog' ? '' : key.replace('sprint_', '');
      root.querySelector(`[data-work-drop-group="${group}"]`)?.scrollIntoView({ block: 'start' });
    } else {
      const viewport = root.querySelector<HTMLElement>('.work-timeline-viewport') || root;
      viewport.scrollTop = 0;
    }
  }, [data]);
  useLayoutEffect(() => {
    // Moving a keyed node can blur its link. Leave focus alone if the user moved on.
    const link = reorderFocus.current;
    if (!link) return;
    if (
      link.isConnected &&
      (document.activeElement === link || document.activeElement === document.body)
    ) {
      if (document.activeElement !== link) link.focus({ preventScroll: true });
      link.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else reorderFocus.current = null;
    if (!operationBusy) reorderFocus.current = null;
  }, [data, operationBusy]);
  async function loadPage(target: string, key: string) {
    if (pending.current || queryRequest.current || resultsLocked.current || !target) return;
    const request = beginResultRead();
    pending.current = true;
    setBusy(true);
    setLoadingStatus(key);
    setListError(null);
    try {
      const { next, url } = await readResults(
        target,
        request.signal,
        t('Nie udało się wczytać zadań. Spróbuj ponownie.'),
      );
      if (request.signal.aborted || life.current.signal.aborted) return;
      const board = next.view === 'board';
      if (!board) listScroll.current = key;
      currentUrl.current = url;
      setPageLocation(url, !board);
      setData(next);
      keepVisibleSelection(next.items);
      const group = board && next.columns.find((item) => item.key === key);
      setNotice(
        group
          ? t('{label}: wczytano {value} z {value2} zadań.', {
              label: group.label,
              value: group.loaded_count ?? 0,
              value2: group.count,
            })
          : '',
      );
    } catch (exception) {
      if (!request.signal.aborted && !life.current.signal.aborted)
        setListError({
          key,
          message:
            exception instanceof Error && exception.name === 'TimeoutError'
              ? t('Serwer nie odpowiedział na czas. Spróbuj ponownie.')
              : errorMessage(exception),
        });
    } finally {
      if (backgroundRead.current === request) backgroundRead.current = null;
      pending.current = false;
      if (!life.current.signal.aborted) {
        setBusy(false);
        setLoadingStatus('');
      }
    }
  }
  async function openForm(url: string) {
    const unlock = lockResults();
    if (!unlock) return;
    modalReturnFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const page = await pageRequest<Page>(initial.api_url, url, csrfToken, life.current.signal);
      if (page.type !== 'form') throw new Error(t('Nie udało się otworzyć formularza.'));
      if (!queryRequest.current) setModal(page.data as FormDialogData);
    } catch (exception) {
      if (!life.current.signal.aborted) setError(errorMessage(exception));
    } finally {
      pending.current = false;
      setBusy(false);
      unlock();
    }
  }

  async function act(
    url: string,
    values: Record<string, string> | FormData,
    optimistic?: DetailData,
    keyboardMove?: { link: HTMLAnchorElement; notice: string },
  ) {
    const unlock = lockResults();
    if (!unlock) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setNotice(optimistic ? t('Zapisuję położenie zadania.') : '');
    const form = values instanceof FormData ? values : new FormData();
    if (!(values instanceof FormData))
      Object.entries(values).forEach(([key, value]) => form.set(key, value));
    const previous = data;
    let saved = false;
    if (optimistic) {
      if (keyboardMove) reorderFocus.current = keyboardMove.link;
      else motion.prepareDrop();
      setData(optimistic);
      setDragged(null);
    }
    try {
      await pageRequest(initial.api_url, url, csrfToken, life.current.signal, form);
      saved = true;
      const page = await pageRequest<Page>(
        initial.api_url,
        currentUrl.current,
        csrfToken,
        life.current.signal,
      );
      if (page.url && page.url !== currentUrl.current) {
        currentUrl.current = page.url;
        setPageLocation(page.url);
      }
      motion.capture();
      setData(page.data as DetailData);
      setListError(null);
      setSelected(new Set());
      setNotice(keyboardMove?.notice ?? t('Zmiany zostały zapisane.'));
    } catch (exception) {
      if (!life.current.signal.aborted) {
        if (optimistic && !saved) {
          if (!keyboardMove) motion.capture();
          setData(previous);
        }
        setNotice('');
        setError(errorMessage(exception));
      }
    } finally {
      pending.current = false;
      setBusy(false);
      setDragged(null);
      unlock();
    }
  }
  const toggle = useCallback((item: Item, checked: boolean) => {
    setSelected((current) => {
      if (current.has(item.id) === checked) return current;
      const next = new Set(current);
      if (checked) next.add(item.id);
      else next.delete(item.id);
      return next;
    });
  }, []);
  function bulk() {
    const form = new FormData(),
      rows = data.items.filter((item) => selected.has(item.id));
    rows.forEach((item) => form.append('item_ids', String(item.id)));
    form.set('destination', destination);
    form.set(
      'positions',
      JSON.stringify(
        Object.fromEntries(rows.map((item) => [String(item.id), [item.sprint_id, item.rank]])),
      ),
    );
    void act(data.bulk_plan_url, form);
  }
  function dragStart(event: DragEvent, item: Item) {
    if (busy || !item.editable || !data.sort.manual) {
      event.preventDefault();
      return;
    }
    if (!motion.start(event)) return;
    setDragged(item);
    setNotice(
      t('Przenoszenie {key}. Wybierz miejsce docelowe. Escape anuluje.', { key: item.key }),
    );
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', item.key);
  }
  const groups = useMemo(() => {
    const result = new Map<string | number | null, Item[]>();
    if (data.view !== 'list' && data.view !== 'board' && data.view !== 'backlog') return result;
    for (const item of data.items) {
      const key = data.view === 'backlog' ? item.sprint_id : item.status;
      const rows = result.get(key);
      if (rows) rows.push(item);
      else result.set(key, [item]);
    }
    return result;
  }, [data.view, data.items]);
  function groupItems(group: string | number | null): readonly Item[] {
    return groups.get(group) ?? [];
  }
  function groupPagination(group: string | number | null) {
    if (data.view !== 'backlog') return null;
    return group === null
      ? data.backlog_pagination
      : data.sprints.find((sprint) => sprint.id === group)?.pagination;
  }
  function reorder(item: Item, step: -1 | 1, link: HTMLAnchorElement) {
    if (
      busy ||
      refreshState.current.dragged ||
      pending.current ||
      !item.editable ||
      !data.sort.manual
    )
      return;
    const group = data.view === 'board' ? item.status : item.sprint_id;
    const rows = groupItems(group);
    const current = rows.findIndex((row) => row.id === item.id);
    if (current < 0) return;
    const index = current + step;
    if (index < 0 || index >= rows.length) {
      const page = groupPagination(group);
      if (index < 0 ? page?.previous : page?.next) {
        setNotice(t('Zadania można przestawiać tylko w obrębie bieżącej strony.'));
        return;
      }
      const more =
        data.view === 'board' && data.columns.find((column) => column.key === group)?.more_url;
      setNotice(
        index < 0
          ? t('To pierwsze zadanie w grupie.')
          : more
            ? t('Aby przesunąć zadanie niżej, wybierz „Pokaż więcej”.')
            : t('To ostatnie zadanie w grupie.'),
      );
      return;
    }
    const remaining = rows.filter((row) => row.id !== item.id);
    moveItem(item, group, remaining, index, link);
  }
  function drop(event: DragEvent, group: string | number | null, before?: Item) {
    event.preventDefault();
    event.stopPropagation();
    const source = refreshState.current.dragged;
    if (!source || busy) return;
    if (before?.id === source.id) {
      motion.clearDrag();
      setDragged(null);
      setNotice(t('Położenie zadania nie zmieniło się.'));
      return;
    }
    const target = motion.target(event);
    const rows = groupItems(group).filter((item) => item.id !== source.id);
    let index = rows.length;
    if (target && target.group === String(group ?? '')) {
      if (target.before !== null) index = rows.findIndex((item) => item.id === target.before);
    } else if (before) {
      const bounds = event.currentTarget.getBoundingClientRect();
      const afterHalf = event.clientY > bounds.top + bounds.height / 2;
      index = rows.findIndex((item) => item.id === before.id) + (afterHalf ? 1 : 0);
    }
    const sourceGroup = data.view === 'board' ? source.status : source.sprint_id;
    if (
      sourceGroup === group &&
      groupItems(group).findIndex((item) => item.id === source.id) === index
    ) {
      motion.clearDrag();
      setDragged(null);
      setNotice(t('Położenie zadania nie zmieniło się.'));
      return;
    }
    moveItem(source, group, rows, index);
  }
  function moveItem(
    source: Item,
    group: string | number | null,
    rows: Item[],
    index: number,
    link?: HTMLAnchorElement,
  ) {
    const board = data.view === 'board',
      previous = rows[index - 1],
      next = rows[index];
    const column = data.columns.find((column) => column.key === group);
    if (board && column) {
      const reason = boardMoveError(source, column);
      if (reason) {
        motion.clearDrag();
        setDragged(null);
        setNotice(reason);
        return;
      }
    }
    const moved = board
      ? {
          ...source,
          status: String(group),
          status_label: column?.label || source.status_label,
          status_color: column?.color,
          category: column?.category || source.category,
        }
      : { ...source, sprint_id: group as number | null, in_backlog: group === null };
    const items = data.items.filter((item) => item.id !== source.id);
    const insertion = next
      ? items.findIndex((item) => item.id === next.id)
      : previous
        ? items.findIndex((item) => item.id === previous.id) + 1
        : items.length;
    items.splice(insertion, 0, moved);
    const optimistic = {
      ...data,
      items,
      columns: data.columns.map((column) => ({
        ...column,
        count:
          column.count +
          (board && column.key === group ? 1 : 0) -
          (board && column.key === source.status ? 1 : 0),
      })),
    };
    const snapshot = {
      space: String(data.space.id),
      source_sprint: String(source.sprint_id ?? ''),
      source_rank: String(source.rank),
      return_view: data.view,
      before: String(next?.id ?? ''),
      after: String(previous?.id ?? ''),
    };
    void act(
      source.action_url,
      board
        ? {
            ...snapshot,
            action: 'position',
            source_status: source.status,
            status: String(group),
            before_rank: String(next?.rank ?? ''),
            after_rank: String(previous?.rank ?? ''),
          }
        : { ...snapshot, action: 'plan', sprint: String(group ?? '') },
      optimistic,
      link
        ? {
            link,
            notice: t('Zadanie {key} jest na pozycji {value} w grupie.', {
              key: source.key,
              value: index + (groupPagination(group)?.start ?? 1),
            }),
          }
        : undefined,
    );
  }
  // Only the drop groups need the drag state during render. Card handlers
  // read the active source from refreshState when the event arrives.
  const actionProps = useMemo(
    () => ({
      data,
      busy,
      onReorder:
        (data.view === 'board' || data.view === 'backlog') && data.sort.manual && !initial.read_only
          ? reorder
          : undefined,
      onDragStart: dragStart,
      onDragEnd: () => {
        motion.clearDrag();
        setDragged(null);
      },
      onDrop: drop,
    }),
    [data, busy, initial, csrfToken],
  );
  const boardColumns = useMemo(() => {
    if (data.view !== 'board') return [];
    return data.columns.map((column) => ({
      column,
      // Cards keep DOM order. Negative flex orders leave the footer at zero
      // and let the slot precede any card without moving nodes during a drag.
      cards: groups
        .get(column.key)
        ?.map((item, index, rows) => (
          <ItemCard key={item.id} item={item} order={index - rows.length} {...actionProps} />
        )),
    }));
  }, [data.view, data.columns, groups, actionProps]);
  const tableView = ['list', 'board', 'backlog', 'timeline'].includes(data.view),
    filtered = hasItemFilters(data);
  const selectableView = data.view === 'list' || data.view === 'backlog';
  const selectedItem =
    selectableView && selected.size === 1
      ? data.items.find((item) => item.editable && selected.has(item.id))
      : undefined;

  function confirmDelete(item: Item) {
    window.showConfirmModal({
      title: t('Usuń zadanie'),
      messageText: t('Usunąć zadanie „{title}” razem z jego podzadaniami?', { title: item.title }),
      confirmText: t('Usuń zadanie'),
      cancelText: t('Anuluj'),
      onConfirm: () => void act(item.url, { action: 'delete' }),
    });
  }
  function row(item: Item) {
    return (
      <ItemRow
        key={item.id}
        item={item}
        {...actionProps}
        selected={selected.has(item.id)}
        select={toggle}
      />
    );
  }
  function sprintDetails(sprint: Sprint) {
    return (
      <>
        <span className="work-planning-summary">
          <span>
            {sprint.planning.points} {t('pkt')}
          </span>
          {sprint.planning.unestimated ? (
            <span>
              {sprint.planning.unestimated} {t('bez estymacji')}
            </span>
          ) : null}
          {sprint.finished_count ? (
            <span>
              {sprint.finished_count}/{sprint.visible_count} {t('ukończonych')}
            </span>
          ) : null}
        </span>
        <span className="work-sprint-dates">
          {dateLabel(sprint.start_on)}–{dateLabel(sprint.end_on)}
        </span>
        {data.can_manage ? (
          <>
            <button
              type="button"
              className="tasks-icon-button"
              disabled={busy}
              aria-label={t('Edytuj sprint {name}', { name: sprint.name })}
              onClick={() => void openForm(sprint.edit_url)}
            >
              <Icon name="pencil" />
            </button>
            <button
              type="button"
              className="tasks-filter-button"
              disabled={busy || (sprint.state === 'planned' && !!data.active_sprint)}
              title={
                sprint.state === 'planned' && data.active_sprint
                  ? t('Najpierw zakończ aktywny sprint')
                  : undefined
              }
              onClick={() =>
                void openForm(sprint.state === 'planned' ? sprint.start_url : sprint.complete_url)
              }
            >
              {sprint.state === 'planned' ? t('Rozpocznij sprint') : t('Zakończ sprint')}
            </button>
          </>
        ) : null}
      </>
    );
  }
  function pageControl(
    pagination: PaginationData | null,
    key: string,
    label: string,
    locked = false,
  ) {
    return (
      <Pagination
        data={pagination}
        label={label}
        loading={loadingStatus === key}
        disabled={busy || locked}
        error={listError?.key === key ? listError.message : undefined}
        onChange={(url) => void loadPage(url, key)}
      />
    );
  }
  function moreControl(column: Status) {
    return (
      <LoadMore
        loaded={column.loaded_count ?? column.count}
        total={column.count}
        hasMore={!!column.more_url}
        loading={loadingStatus === column.key}
        disabled={busy}
        error={listError?.key === column.key ? listError.message : undefined}
        onLoad={() => void loadPage(column.more_url || '', column.key)}
        label={column.label}
        loadingLabel={t('Wczytywanie zadań')}
        completeLabel={t('Wszystkie zadania')}
        announceCount={false}
      />
    );
  }
  function backlogGroup(sprint: Sprint | null) {
    const rows = groupItems(sprint?.id ?? null),
      totals = sprint?.planning || data.backlog_totals,
      count = totals.total - totals.finished;
    return (
      <StatusGroup
        key={sprint?.id ?? 'backlog'}
        dropGroup={String(sprint?.id ?? '')}
        onDragOver={dragged ? (event) => event.preventDefault() : undefined}
        onDrop={(event) => drop(event, sprint?.id ?? null)}
        label={sprint?.name || 'Backlog'}
        labelSuffix={sprint?.state_label}
        category={sprint ? (sprint.state === 'active' ? 'in_progress' : 'new') : undefined}
        count={count}
        className={`work-backlog-group ${sprint ? 'work-sprint' : ''}`}
        details={
          sprint ? (
            sprintDetails(sprint)
          ) : (
            <>
              <span className="work-planning-summary">
                {data.space.template === 'scrum' ? (
                  <>
                    <span>
                      {totals.points} {t('pkt')}
                    </span>
                    {totals.unestimated ? (
                      <span>
                        {totals.unestimated} {t('bez estymacji')}
                      </span>
                    ) : null}
                  </>
                ) : null}
              </span>
              {data.space.template === 'scrum' && data.can_manage ? (
                <button
                  type="button"
                  className="tasks-filter-button work-backlog-sprint-create"
                  disabled={busy}
                  onClick={() => void openForm(data.sprint_create_url)}
                >
                  <Icon name="plus" />
                  {t('Utwórz sprint')}
                </button>
              ) : null}
            </>
          )
        }
      >
        <div className="tasks-issue-list work-backlog-items">
          {sprint?.goal ? <p className="work-sprint-goal">{sprint.goal}</p> : null}
          {rows.length ? (
            rows.map(row)
          ) : (
            <div className="tasks-empty-section" role="status">
              {filtered
                ? t('Brak zadań pasujących do filtrów.')
                : sprint
                  ? sprint.finished_count
                    ? t('Wszystkie zadania w tym sprincie są ukończone.')
                    : data.can_edit
                      ? t('Przeciągnij zadania lub zaznacz je i wybierz ten sprint.')
                      : t('Brak zadań do zaplanowania w tym sprincie.')
                  : data.can_edit
                    ? t('Backlog jest pusty. Dodaj zadanie, aby zaplanować kolejne prace.')
                    : t('Backlog jest pusty.')}
            </div>
          )}
          {data.can_edit ? (
            <button
              type="button"
              className="work-backlog-create tasks-project-menu-button"
              disabled={busy}
              onClick={() => void openForm(sprint?.create_item_url || data.backlog_create_url)}
            >
              <Icon name="plus" />
              {sprint ? t('Utwórz zadanie w sprincie') : t('Utwórz zadanie w backlogu')}
            </button>
          ) : null}
        </div>
        {pageControl(
          sprint ? sprint.pagination : data.backlog_pagination,
          sprint ? `sprint_${sprint.id}` : 'backlog',
          sprint?.name || 'Backlog',
        )}
      </StatusGroup>
    );
  }
  if (data.view === 'settings')
    return (
      <SettingsPage
        api={initial.api_url}
        csrfToken={csrfToken}
        spaceUrl={data.space.url}
        settingsUrl={data.space.settings_url}
        initialDetail={data}
      />
    );
  const noActiveSprint =
    data.view === 'board' && data.space.template === 'scrum' && !data.active_sprint;
  const sprintHint =
    noActiveSprint && data.can_manage && !initial.read_only
      ? t('Przygotuj i rozpocznij sprint w backlogu.')
      : undefined;
  const createAction = data.can_edit ? (
    <button
      type="button"
      className="tasks-filter-button app-action-pill app-action-primary"
      aria-haspopup="dialog"
      disabled={busy}
      onClick={() => void openForm(data.create_item_url)}
    >
      <Icon name="plus" />
      {t('Utwórz zadanie')}
    </button>
  ) : null;
  return (
    <div className="tasks-page tasks-list-page work-page" data-react-screen="space-detail">
      <section className="tasks-workspace" aria-busy={busy}>
        <SpaceHeader
          space={data.space}
          navigation={data.navigation}
          currentView={data.view}
          heading={
            <>
              {data.can_manage ? (
                <button
                  type="button"
                  className="space-avatar-trigger"
                  aria-label={t('Zmień awatar przestrzeni {name}', { name: data.space.name })}
                  disabled={busy}
                  onClick={() => void navigate(data.space.url + 'avatar/')}
                >
                  <Avatar space data={data.space.avatar} className="space-avatar--heading" />
                </button>
              ) : (
                <Avatar space data={data.space.avatar} className="space-avatar--heading" />
              )}
              <h1 className="tasks-topbar-title work-space-title">{data.space.name}</h1>
            </>
          }
        />
        {error ? (
          <div className="tasks-modal__errors" role="alert">
            {error}
            <button
              type="button"
              className="tasks-filter-button"
              onClick={() => navigate(currentUrl.current)}
            >
              {t('Odśwież widok')}
            </button>
          </div>
        ) : null}
        {queryError ? (
          <div className="tasks-modal__errors" role="alert">
            {queryError.message}
            <button
              type="button"
              className="tasks-filter-button"
              onClick={() => void updateItemQuery(queryError.target, queryError.operation)}
            >
              {queryError.operation === 'sort' ? t('Ponów sortowanie') : t('Ponów filtrowanie')}
            </button>
          </div>
        ) : null}
        <span className="u-sr-only" role="status" aria-live="polite">
          {notice}
        </span>
        {actionProps.onReorder ? (
          <span className="u-sr-only" id="work-reorder-help">
            {t('Alt ze strzałką w górę lub w dół przesuwa zadanie o jedno miejsce w grupie.')}
          </span>
        ) : null}
        <div
          ref={motion.root}
          onPointerDownCapture={motion.pointerDown}
          onDragOverCapture={motion.over}
          onDragEnterCapture={motion.over}
          className={`work-content ${tableView || data.view === 'overview' || data.view === 'reports' ? 'work-content--items' : ''} ${['list', 'board', 'backlog'].includes(data.view) ? 'work-content--tasks' : ''} ${data.view === 'timeline' ? 'work-content--timeline' : ''}`}
        >
          {tableView && data.view !== 'timeline' ? (
            <ItemToolbar
              data={data}
              url={currentUrl.current}
              onFilterUrlChange={updateItemQuery}
              selectionCount={selectableView ? selected.size : 0}
              onClearSelection={() => setSelected(new Set())}
              singleSelectionOnly
              selectionReadOnly={selected.size === 1 && !selectedItem}
              context={
                noActiveSprint ? (
                  <>
                    {t('Brak aktywnego sprintu.')}
                    {sprintHint ? <span id="sprint-hint"> {sprintHint}</span> : null}
                  </>
                ) : null
              }
              actions={
                noActiveSprint ? (
                  <>
                    <a
                      className="tasks-filter-button"
                      href={data.space.url + '?view=backlog'}
                      aria-describedby={sprintHint ? 'sprint-hint' : undefined}
                      title={sprintHint}
                    >
                      {t('Otwórz backlog')}
                    </a>
                    {createAction}
                  </>
                ) : (
                  createAction
                )
              }
              selectionTools={
                data.view === 'backlog' && data.can_edit ? (
                  <form
                    className="app-toolbar__selection"
                    onSubmit={(event) => {
                      event.preventDefault();
                      bulk();
                    }}
                  >
                    <Select
                      hideLabel
                      label={t('Miejsce docelowe zaznaczonych zadań')}
                      value={destination}
                      options={
                        data.space.template === 'scrum'
                          ? [
                              ['', 'Backlog'],
                              ...data.sprints
                                .filter((sprint) => sprint.state !== 'closed')
                                .map(
                                  (sprint) =>
                                    [
                                      String(sprint.id),
                                      `${sprint.name} · ${sprint.state_label}`,
                                    ] as [string, string],
                                ),
                            ]
                          : [
                              ['', 'Backlog'],
                              ['board', t('Tablica')],
                            ]
                      }
                      onChange={setDestination}
                    />
                    <button type="submit" className="tasks-filter-button" disabled={busy}>
                      <Icon name="arrow-right" />
                      {t('Przenieś zaznaczone')}
                    </button>
                  </form>
                ) : null
              }
              selectionActions={
                selectableView ? (
                  <ToolbarSelectionActions
                    edit={{
                      disabled: busy || !selectedItem?.edit_url,
                      'aria-haspopup': 'dialog',
                      onClick: () => selectedItem && void openForm(selectedItem.edit_url),
                    }}
                    remove={{
                      disabled: busy || !selectedItem?.url,
                      'aria-haspopup': 'dialog',
                      onClick: () => selectedItem && confirmDelete(selectedItem),
                    }}
                  />
                ) : undefined
              }
            />
          ) : null}
          {data.view === 'overview' && data.summary ? (
            <Summary
              data={data.summary}
              createAction={createAction}
              filters={
                <>
                  <ItemFiltering
                    data={data}
                    url={currentUrl.current}
                    onFilterUrlChange={updateItemQuery}
                  />
                  <ItemSummaryFilter
                    data={data}
                    url={currentUrl.current}
                    onFilterUrlChange={updateItemQuery}
                  />
                </>
              }
              software={data.space.kind === 'software'}
              api={initial.api_url}
              csrfToken={csrfToken}
              readOnly={!!initial.read_only}
              refresh={async () => {
                await refreshCurrentResults(
                  t('Nie udało się odświeżyć podsumowania. Spróbuj ponownie.'),
                );
              }}
            />
          ) : null}
          {data.view === 'list' ? (
            <div
              className={`tasks-table-wrap tasks-board work-item-list ${data.items.length ? '' : 'tasks-board--empty'}`}
            >
              {data.items.length ? (
                data.columns
                  .filter((column) => groups.has(column.key))
                  .map((column) => (
                    <StatusGroup
                      key={column.key}
                      category={column.category}
                      color={column.color}
                      label={column.label}
                      count={column.count}
                    >
                      <div className="tasks-issue-list">{groupItems(column.key).map(row)}</div>
                    </StatusGroup>
                  ))
              ) : (
                <EmptyState
                  showIllustration={!filtered}
                  illustration="tasks"
                  title={filtered ? t('Nie znaleziono zadań.') : t('Nie ma jeszcze zadań.')}
                  description={
                    filtered
                      ? t('Zmień lub wyczyść filtry, aby zobaczyć inne wyniki.')
                      : t('Nowe zadania pojawią się tutaj po ich utworzeniu.')
                  }
                />
              )}
            </div>
          ) : null}
          {data.view === 'list' ? pageControl(data.pagination, 'list', t('Zadania')) : null}
          {data.view === 'board' ? (
            <div className="tasks-table-wrap tasks-board tasks-kanban-board work-sprint-board">
              {boardColumns.map(({ column, cards }) => {
                const moveError = dragged ? boardMoveError(dragged, column) : '';
                const content = (
                  <>
                    <div className="tasks-issue-list tasks-kanban-column__list">
                      <div className="work-board-slot" aria-hidden="true" />
                      {cards}
                      {moreControl(column)}
                      {data.can_edit && column.create_item_url ? (
                        <button
                          type="button"
                          className="tasks-project-menu-button work-board-create"
                          aria-disabled={busy || wipReached(column)}
                          title={
                            wipReached(column)
                              ? t('Limit pracy w toku dla tego etapu został osiągnięty.')
                              : undefined
                          }
                          aria-label={t('Utwórz zadanie w statusie {label}', {
                            label: column.label,
                          })}
                          aria-haspopup="dialog"
                          onClick={() => {
                            if (!wipReached(column)) void openForm(column.create_item_url!);
                          }}
                        >
                          <Icon name="plus" />
                          {t('Utwórz zadanie')}
                        </button>
                      ) : null}
                    </div>
                    {/* Keep the list's sibling stable when drag restrictions change. */}
                    <div className="work-board-policy" hidden={!column.policy && !moveError}>
                      {column.policy ? (
                        <details className="work-board-policy-details">
                          <summary>{t('Zasady etapu')}</summary>
                          <p>{column.policy}</p>
                        </details>
                      ) : null}
                      {moveError ? <p className="work-board-move-error">{moveError}</p> : null}
                    </div>
                  </>
                );
                return (
                  <StatusGroup
                    key={column.key}
                    dropGroup={column.key}
                    className={`tasks-kanban-column${moveError ? ' is-drop-unavailable' : ''}`}
                    category={column.category}
                    color={column.color}
                    label={column.label}
                    count={column.count}
                    onDragOver={
                      dragged && !moveError ? (event) => event.preventDefault() : undefined
                    }
                    onDrop={(event) => drop(event, column.key)}
                  >
                    {content}
                  </StatusGroup>
                );
              })}
            </div>
          ) : null}
          {data.view === 'backlog' ? (
            <>
              <div className="tasks-table-wrap tasks-board work-backlog">
                {data.space.template === 'scrum'
                  ? data.sprints
                      .filter((sprint) => sprint.state !== 'closed')
                      .map((sprint) => backlogGroup(sprint))
                  : null}
                {backlogGroup(null)}
              </div>
            </>
          ) : null}
          {data.view === 'timeline' ? (
            <Timeline
              data={data}
              createAction={createAction}
              url={currentUrl.current}
              csrfToken={csrfToken}
              busy={busy}
              onFilterUrlChange={updateItemQuery}
              lockResults={lockResults}
              pageControl={(locked) =>
                pageControl(data.pagination, 'timeline', t('Oś czasu'), locked)
              }
              onUpdate={(item) =>
                setData((current) => ({
                  ...current,
                  items: current.items.map((row) => (row.id === item.id ? item : row)),
                }))
              }
            />
          ) : null}
          {data.view === 'reports' ? (
            <ReportsView
              data={data}
              api={initial.api_url}
              csrfToken={csrfToken}
              url={currentUrl.current}
              filterLoading={queryLoading}
              onFilterUrlChange={updateItemQuery}
              refresh={() =>
                refreshCurrentResults(t('Nie udało się odświeżyć raportu. Spróbuj ponownie.'))
              }
            />
          ) : null}
        </div>
      </section>
      {modal ? (
        <FormDialog
          key={modal.action}
          data={modal}
          returnFocus={modalReturnFocus.current}
          api={initial.api_url}
          csrfToken={csrfToken}
          onClose={() => {
            setModal(null);
            if ((initial.data as DetailData).modal) setPageLocation(modal.return_url);
          }}
          onSaved={navigate}
        />
      ) : null}
    </div>
  );
}
