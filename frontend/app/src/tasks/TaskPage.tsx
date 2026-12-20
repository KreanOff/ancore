import { t } from '../shared/i18n';
import { TaskMetadata } from '../shared/TaskMetadata';
import {
  ToolbarSelectionActions,
  DirectoryToolbar,
  Toolbar,
  ToolbarChoiceFilter,
  ToolbarQueryOptions,
} from '../shared/DirectoryToolbar';
import { ToolbarChoiceSort } from '../shared/ToolbarQueryPanel';
import { EmptyState } from '../shared/EmptyState';
import { Pagination, type PaginationData } from '../shared/Pagination';
import { PageHeader } from '../shared/PageHeader';
import { PageTabs } from '../shared/PageTabs';
import { RightSidebarContent } from '../shared/RightSidebarContent';
import { statusColorStyle } from '../shared/status-color';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FormDialog, type FormDialogData } from '../forms/FormDialog';
import { Avatar } from '../shared/Avatar';
import { Icon } from '../shared/Icon';
import { Members } from '../shared/Members';
import SharingDialog from '../shared/SharingDialog';
import { StatusGroup } from '../shared/StatusGroup';
import {
  type Page,
  type PageProps,
  PageError,
  abortReadOnNavigation,
  mergeQueryChoice,
  navigate,
  pageRequest,
  setPageLocation,
} from '../shared/page';
import { errorMessage } from '../shared/api';
import { copyText } from '../shared/clipboard';
import { Priority, ItemType } from '../spaces/Item';
import { dateLabel, type Item } from '../spaces/types';
import { ActivityItem, Attachments, PendingAttachment } from './Activity';
import { AttachmentPreview, type PreviewTarget } from './AttachmentPreview';
import CommentComposer from './CommentComposer';
import SchemaDialog, { type DialogData } from './SchemaDialog';
import { TaskWorkflowActions, TaskWorkflowStatus } from './TaskWorkflow';
import type { Log, Member, TaskData, Team } from './types';

type TaskList = 'work_log' | 'members' | 'subtasks' | 'comments' | 'files' | 'history';

const subtaskSortOptions = [
  { value: 'default', label: t('Domyślnie'), icon: 'arrow-up-down' },
  { value: 'asc', label: t('Tytuł A–Z'), icon: 'arrow-up-narrow-wide' },
  { value: 'desc', label: t('Tytuł Z–A'), icon: 'arrow-down-wide-narrow' },
] as const;

const memberSortOptions = [
  { value: 'default', label: t('Domyślnie'), icon: 'list-ordered' },
  { value: 'asc', label: t('Nazwa A–Z'), icon: 'arrow-up-narrow-wide' },
  { value: 'desc', label: t('Nazwa Z–A'), icon: 'arrow-down-wide-narrow' },
] as const;

function Property({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="tasks-issue-field">
      <span className="tasks-issue-field-label">{label}</span>
      <div className="tasks-issue-value">{children}</div>
    </div>
  );
}

function DateValue({ value, empty }: { value: string | null; empty: string }) {
  return value ? <time dateTime={value}>{dateLabel(value, true)}</time> : empty;
}

export default function TaskPage({ initial, csrfToken }: PageProps) {
  const initialData = initial.data as TaskData;
  const [data, setData] = useState(initialData),
    [tab, setTab] = useState(initialData.tab),
    [saving, setBusy] = useState(false),
    [pendingStatus, setPendingStatus] = useState(''),
    [error, setError] = useState(initialData.error),
    [loadingList, setLoadingList] = useState<TaskList>(),
    [listError, setListError] = useState<{ list: TaskList; message: string }>(),
    [logQueryError, setLogQueryError] = useState(''),
    [refreshFailed, setRefreshFailed] = useState(false),
    [dialog, setDialog] = useState<DialogData | null>(null),
    [childEditor, setChildEditor] = useState<FormDialogData | null>(null),
    [selected, setSelected] = useState<Set<number>>(new Set()),
    [childQuery, setChildQuery] = useState(initialData.subtasks_filters?.query || ''),
    [logSelected, setLogSelected] = useState<Set<number>>(new Set()),
    [memberSelected, setMemberSelected] = useState<Set<number | string>>(new Set()),
    [memberQuery, setMemberQuery] = useState(initialData.team.filters?.query || ''),
    [roleMember, setRoleMember] = useState<Member | null>(null),
    [uploads, setUploads] = useState<File[]>([]),
    [preview, setPreview] = useState<PreviewTarget | null>(null);
  const dialogReturnFocus = useRef<HTMLElement | null>(null),
    shareButton = useRef<HTMLButtonElement>(null),
    files = useRef<HTMLInputElement>(null),
    life = useRef(new AbortController()),
    taskUrl = useRef(initial.url),
    taskBody = useRef<HTMLDivElement>(null),
    scrollList = useRef<TaskList>(),
    listRequest = useRef<AbortController>(),
    pendingQuery = useRef<string>(),
    searchTimer = useRef<ReturnType<typeof setTimeout>>(),
    latest = useRef(data),
    actionPending = useRef(false);
  const busy = saving || !!loadingList;
  latest.current = data;
  useEffect(() => abortReadOnNavigation(() => listRequest.current), []);
  useEffect(
    () => () => {
      clearTimeout(searchTimer.current);
      life.current.abort();
      listRequest.current?.abort();
    },
    [],
  );
  useEffect(() => {
    document.title = `${data.item.key} · ${data.item.title} | ancore`;
  }, [data.item.key, data.item.title]);
  useLayoutEffect(() => {
    const list = scrollList.current;
    scrollList.current = undefined;
    if (!list) return;
    // The scroll container changes on mobile. Chat and attachments share the main tab.
    const selector =
      list === 'comments'
        ? '#task-main .tasks-issue-activity'
        : list === 'files'
          ? '#task-main'
          : '#task-' + list.replace('_', '-');
    const body = taskBody.current;
    const section = body?.querySelector<HTMLElement>(selector);
    if (!body || !section || section.closest('[hidden]')) return;
    const viewport =
      body.scrollHeight > body.clientHeight ? body : body.closest<HTMLElement>('.tasks-issue-main');
    if (viewport) {
      // Only scroll the task panel. Keep its header and tabs in place even under CSS zoom.
      const bounds = viewport.getBoundingClientRect();
      const offset = section.getBoundingClientRect().top - bounds.top;
      if (bounds.height) viewport.scrollTop += (offset * viewport.offsetHeight) / bounds.height;
    }
    if (section.querySelector('.app-pagination button:focus-visible')) {
      section.focus({ preventScroll: true });
    }
  }, [data]);
  async function refresh() {
    const target = taskUrl.current;
    const page = await pageRequest<Page>(initial.api_url, target, csrfToken, life.current.signal);
    if (page.url && page.url !== target && taskUrl.current === target) {
      taskUrl.current = page.url;
      setPageLocation(page.url);
    }
    setData(page.data as TaskData);
    setRefreshFailed(false);
    setError('');
  }
  async function loadTaskList(list: TaskList, target: string, query = false, baseline?: string) {
    clearTimeout(searchTimer.current);
    if (actionPending.current) {
      pendingQuery.current = undefined;
      setLoadingList(undefined);
      return;
    }
    if (!query && listRequest.current) return;
    const nextTarget = query ? mergeQueryChoice(pendingQuery.current, target, baseline) : target;
    if (!nextTarget) return;
    listRequest.current?.abort();
    const controller = new AbortController();
    listRequest.current = controller;
    if (query) pendingQuery.current = nextTarget;
    setLoadingList(list);
    setListError(undefined);
    if (query && list !== 'work_log') setError('');
    setLogQueryError('');
    try {
      const page = await pageRequest<Page>(
        initial.api_url,
        nextTarget,
        csrfToken,
        controller.signal,
      );
      if (controller.signal.aborted || life.current.signal.aborted) return;
      const source = page.data as TaskData;
      if (page.type !== initial.type || source?.item?.id !== data.item.id || !source.work_log)
        throw new Error(t('Nie udało się odświeżyć wyników.'));
      if (actionPending.current || latest.current !== data) return;

      // The task and the comment draft stay mounted. Refresh related links so switching
      // between panels preserves every other page number and the space return URL.
      if (!query) scrollList.current = list;
      setData((current) => ({
        ...current,
        work_log: source.work_log,
        team: source.team,
        children: source.children,
        subtasks_filters: source.subtasks_filters,
        comments: source.comments,
        files: source.files,
        history: source.history,
        pagination: source.pagination,
        edit_page_url: source.edit_page_url,
        tabs: source.tabs,
      }));
      if (list === 'work_log') setLogSelected(new Set());
      if (list === 'subtasks') setSelected(new Set());
      if (list === 'members') setMemberSelected(new Set());
      const url = new URL(page.url || nextTarget, location.origin);
      const active = new URL(location.href).searchParams.get('tab');
      if (active) url.searchParams.set('tab', active);
      taskUrl.current = url.pathname + url.search;
      setPageLocation(url, true);
    } catch (exception) {
      if (!controller.signal.aborted && !life.current.signal.aborted) {
        const message = errorMessage(exception);
        if (!query) setListError({ list, message });
        else if (list === 'work_log') setLogQueryError(message);
        else setError(message);
      }
    } finally {
      if (listRequest.current === controller) {
        listRequest.current = undefined;
        pendingQuery.current = undefined;
        setLoadingList(undefined);
      }
    }
  }
  function changeListFilter(list: 'subtasks' | 'members', field: string, value: string) {
    clearTimeout(searchTimer.current);
    const url = new URL(pendingQuery.current || taskUrl.current, location.origin);
    url.searchParams.set('tab', list);
    url.searchParams.delete(list + '_page');
    const key = list + '_' + field;
    if (value && !(field === 'sort' && value === 'default')) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    const target = url.pathname + url.search;
    if (field !== 'q') {
      void loadTaskList(list, target, true);
      return;
    }
    listRequest.current?.abort();
    listRequest.current = undefined;
    pendingQuery.current = target;
    setLoadingList(list);
    searchTimer.current = setTimeout(() => void loadTaskList(list, target, true), 300);
  }
  function pager(list: TaskList, pagination: PaginationData | undefined, label: string) {
    return (
      <Pagination
        data={pagination}
        loading={loadingList === list}
        disabled={busy}
        error={listError?.list === list ? listError.message : undefined}
        onChange={(target) => void loadTaskList(list, target)}
        label={label}
      />
    );
  }
  function refreshError(exception: unknown) {
    if (life.current.signal.aborted) return;
    setRefreshFailed(true);
    setError(
      t('Zapisano zmiany, ale nie udało się odświeżyć zadania. {value}', {
        value: errorMessage(exception),
      }),
    );
  }
  async function retryRefresh() {
    if (actionPending.current) return;
    actionPending.current = true;
    setBusy(true);
    setError('');
    try {
      await refresh();
    } catch (exception) {
      refreshError(exception);
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  }
  async function act(values: Record<string, string> | FormData, url = taskUrl.current) {
    if (actionPending.current) return false;
    const body = values instanceof FormData ? values : new FormData();
    if (!(values instanceof FormData))
      Object.entries(values).forEach(([key, value]) => body.set(key, value));
    actionPending.current = true;
    setBusy(true);
    setError('');
    setRefreshFailed(false);
    try {
      const result = await pageRequest<{ redirect?: string }>(
        initial.api_url,
        url,
        csrfToken,
        life.current.signal,
        body,
      );
      if (body.get('action') === 'delete') {
        navigate(result.redirect || data.back_url);
        return true;
      }
      // A new top-level comment or attachment belongs to the first page.
      const added =
        body.get('action') === 'comment'
          ? 'comments'
          : body.get('action') === 'attachment'
            ? 'files'
            : null;
      if (added && (data.pagination?.[added].page || 1) > 1) {
        const target = new URL(taskUrl.current, location.origin);
        target.searchParams.delete(added + '_page');
        taskUrl.current = target.pathname + target.search;
        setPageLocation(taskUrl.current);
      }
      // The mutation is committed even when its follow-up read fails.
      try {
        await refresh();
      } catch (exception) {
        refreshError(exception);
      }
      return true;
    } catch (exception) {
      if (!life.current.signal.aborted) {
        if (
          body.get('action') === 'status' &&
          exception instanceof PageError &&
          exception.data.type === initial.type
        ) {
          setData(exception.data.data as TaskData);
        }
        setError(errorMessage(exception));
      }
      return false;
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  }
  async function changeStatus(status: string) {
    const { item } = data;
    if (
      !data.can_edit ||
      actionPending.current ||
      refreshFailed ||
      !item.transitions.some((transition) => transition.key === status)
    )
      return;
    setPendingStatus(status);
    try {
      await act(
        {
          action: 'status',
          status,
          source_status: item.status,
          source_in_backlog: String(item.in_backlog),
        },
        location.pathname + location.search,
      );
    } finally {
      setPendingStatus('');
    }
  }
  async function uploadAttachments(selection: File[]) {
    if (!selection.length || actionPending.current) return;
    setUploads(selection);
    const body = new FormData();
    body.set('action', 'attachment');
    selection.forEach((file) => body.append('files', file));
    if (await act(body)) setUploads([]);
  }
  function confirm(title: string, message: string, action: () => void, confirmText = title) {
    window.showConfirmModal({
      title,
      message: window.escapeHtmlForModal(message),
      confirmText,
      cancelText: t('Anuluj'),
      onConfirm: action,
    });
  }
  function openDialog(value: DialogData, trigger = document.activeElement) {
    if (actionPending.current) return;
    dialogReturnFocus.current = trigger instanceof HTMLElement ? trigger : null;
    setDialog(value);
  }
  async function editChild(item: Item, trigger: HTMLElement) {
    if (!item.editable || actionPending.current) return;
    dialogReturnFocus.current = trigger;
    actionPending.current = true;
    setBusy(true);
    setError('');
    try {
      const page = await pageRequest<Page>(
        initial.api_url,
        item.edit_url,
        csrfToken,
        life.current.signal,
      );
      if (page.type !== 'form') throw new Error(t('Nie udało się otworzyć edycji podzadania.'));
      const editor = page.data as FormDialogData;
      setChildEditor({
        ...editor,
        title: t('Edytuj podzadanie {key}', { key: item.key }),
      });
    } catch (exception) {
      if (!life.current.signal.aborted) setError(errorMessage(exception));
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  }
  async function childSaved() {
    setChildEditor(null);
    await retryRefresh();
  }
  function openLog(trigger: HTMLElement, entry?: Log) {
    openDialog(
      {
        kind: 'log',
        title: entry ? t('Edytuj wpis czasu') : t('Dodaj czas'),
        schema: data.log_form,
        action: entry ? 'edit_work_log' : 'add_work_log',
        values: entry?.form_values,
        url: taskUrl.current,
      },
      trigger,
    );
  }
  function switchTab(key: string) {
    setTab(key);
    const url = new URL(location.href);
    url.searchParams.set('tab', key);
    taskUrl.current = url.pathname + url.search;
    setPageLocation(taskUrl.current);
  }
  function choose(item: Item, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(item.task_id);
      else next.delete(item.task_id);
      return next;
    });
  }
  const childSearch = childQuery.trim();
  const childStatus = data.subtasks_filters?.status || '';
  const shownChildren = data.children;
  const selectedChildren = data.can_edit
    ? shownChildren.filter((child) => child.editable && selected.has(child.task_id))
    : [];
  const childToEdit = selectedChildren.length === 1 ? selectedChildren[0] : null;
  const hasSubtaskSelection = selectedChildren.length > 0;
  function removeChildren() {
    if (!hasSubtaskSelection) return;
    confirm(
      t('Usuń podzadania'),
      t('Usunąć zaznaczone podzadania ({length})?', { length: selectedChildren.length }),
      () => {
        const values = new FormData();
        values.set('action', 'delete_subtasks');
        selectedChildren.forEach((child) => values.append('subtask_ids', String(child.task_id)));
        void act(values).then((ok) => {
          if (ok) setSelected(new Set());
        });
      },
    );
  }
  const logFiltered = !!(data.work_log.query || data.work_log.toolbar?.filter.active);
  const selectedLogs = data.can_edit
    ? data.work_log.results.filter((entry) => logSelected.has(entry.id))
    : [];
  const hasLogSelection = selectedLogs.length > 0;
  const allLogsSelected = hasLogSelection && selectedLogs.length === data.work_log.results.length;
  const logToEdit = selectedLogs.length === 1 ? selectedLogs[0] : null;
  function removeLogs() {
    if (!hasLogSelection) return;
    confirm(
      t('Usuń wpisy czasu'),
      t('Usunąć zaznaczone wpisy ({length})?', { length: selectedLogs.length }),
      () => {
        void act(
          { action: 'delete_work_log', work_log_ids: selectedLogs.map(({ id }) => id).join(',') },
          taskUrl.current,
        ).then((ok) => {
          if (ok) setLogSelected(new Set());
        });
      },
    );
  }
  const canManageSharing = data.visibility === 'private' && data.team.can_manage;
  const memberSearch = memberQuery.trim();
  const memberRole = data.team.filters?.role || '';
  const memberRoles = data.team.roles || [
    ...new Set(data.team.members.map(({ role_label }) => role_label)),
  ];
  const shownMembers = data.team.members;
  const selectedMembers = canManageSharing
    ? shownMembers.filter((member) => member.can_change && memberSelected.has(member.id))
    : [];
  const memberToEdit = selectedMembers.length === 1 ? selectedMembers[0] : null;
  function revokeTaskAccess() {
    if (!selectedMembers.length) return;
    confirm(
      t('Odbierz dostęp do zadania'),
      selectedMembers.length === 1
        ? t('Odebrać dostęp do zadania osobie „{name}”?', { name: selectedMembers[0].name })
        : t('Odebrać dostęp do zadania zaznaczonym osobom ({length})?', {
            length: selectedMembers.length,
          }),
      () => {
        void act(
          { action: 'remove', member_ids: selectedMembers.map(({ id }) => id).join(',') },
          data.team_url,
        ).then((ok) => {
          if (!ok) return;
          setMemberSelected(new Set());
          requestAnimationFrame(() => {
            const button = shareButton.current;
            if (button && !button.closest('[hidden]')) button.focus({ preventScroll: true });
          });
        });
      },
      t('Odbierz dostęp'),
    );
  }
  async function roleSaved(team: Team) {
    setData((current) => ({ ...current, team }));
    await retryRefresh();
    setRoleMember(null);
  }
  const errorBanner = error ? (
    <div className="tasks-error-banner" role="alert">
      <span>{error}</span>
      {refreshFailed ? (
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => void retryRefresh()}
        >
          {t('Odśwież zadanie')}
        </button>
      ) : null}
    </div>
  ) : null;
  return (
    <div className="tasks-page tasks-issue-page work-task-page" data-react-screen="space-task">
      <div className="tasks-issue-shell">
        <PageHeader
          groupClassName="work-space-header"
          heading={
            <>
              <div
                className="work-context work-task-context"
                data-long-title={data.item.title.length > 32 || undefined}
              >
                <a
                  className="tasks-issue-close"
                  href={data.back_url}
                  aria-label={t('Wróć do przestrzeni')}
                  title={t('Wróć do przestrzeni')}
                >
                  <Icon name="arrow-left" />
                </a>
                {t('Przestrzenie')}
                {data.space?.name && <span>{data.space.name}</span>}
                <span>{data.item.key}</span>
              </div>
              <h1 className="tasks-topbar-title work-space-title">{data.item.title}</h1>
            </>
          }
          actions={
            data.can_edit && data.edit_page_url ? (
              <a
                className="tasks-filter-button tasks-tag-topbar-button tasks-tag-topbar-button--row-highlight app-action-pill"
                href={busy ? undefined : data.edit_page_url.split('?')[0] + location.search}
                role={busy ? 'link' : undefined}
                aria-disabled={busy || undefined}
              >
                <Icon name="pencil" />
                <span>{t('Edytuj')}</span>
              </a>
            ) : null
          }
          navigation={
            <PageTabs className="work-tabs--views" role="tablist" label={t('Widok zadania')}>
              {data.tabs.map((nav, index) => (
                <button
                  key={nav.key}
                  type="button"
                  role="tab"
                  id={`task-tab-${nav.key}`}
                  aria-controls={`task-${nav.key}`}
                  aria-selected={tab === nav.key}
                  tabIndex={tab === nav.key ? 0 : -1}
                  onClick={() => switchTab(nav.key)}
                  onKeyDown={(event) => {
                    if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) {
                      event.preventDefault();
                      const target =
                        event.key === 'Home'
                          ? 0
                          : event.key === 'End'
                            ? data.tabs.length - 1
                            : (index + (event.key === 'ArrowRight' ? 1 : -1) + data.tabs.length) %
                              data.tabs.length;
                      switchTab(data.tabs[target].key);
                      document.getElementById(`task-tab-${data.tabs[target].key}`)?.focus();
                    }
                  }}
                >
                  <Icon name={nav.icon} />
                  {nav.label}
                </button>
              ))}
            </PageTabs>
          }
        />
        {errorBanner}
        <div className="react-task-preview">
          <div className="tasks-issue-main">
            <main className="tasks-issue-primary">
              <div className="tasks-issue-primary-body" ref={taskBody}>
                <section
                  className="tasks-issue-content tasks-issue-overview"
                  aria-label={t('Temat i opis zadania')}
                  hidden={tab !== 'main'}
                >
                  <h2 className="work-task-heading">
                    <Icon name="align-left" />
                    {t('Opis')}
                  </h2>
                  {data.description_html ? (
                    // This field contains the server's allowlisted, escaped description markup.
                    <div
                      className="tasks-issue-description"
                      dangerouslySetInnerHTML={{ __html: data.description_html }}
                    />
                  ) : (
                    <p className="tasks-issue-description tasks-issue-muted">{t('Brak opisu')}</p>
                  )}
                </section>
                <section
                  id="task-main"
                  className="tasks-issue-content"
                  role="tabpanel"
                  tabIndex={-1}
                  aria-labelledby="task-tab-main"
                  hidden={tab !== 'main'}
                >
                  {data.can_edit || data.files.length > 0 ? (
                    <div className="tasks-issue-tool-row">
                      <h2 className="work-task-heading">
                        <Icon name="paperclip" /> {t('Załączniki')}
                        <span className="tasks-rail-count">
                          {data.pagination?.files.count ?? data.files.length}
                        </span>
                      </h2>
                      {data.can_edit && (
                        <button
                          type="button"
                          className="tasks-issue-tool tasks-issue-tool--labelled"
                          disabled={busy}
                          onClick={() => files.current?.click()}
                        >
                          <Icon name="plus" />
                          <span>{t('Dodaj załącznik')}</span>
                        </button>
                      )}
                    </div>
                  ) : null}
                  {data.can_edit ? (
                    <>
                      <input
                        ref={files}
                        type="file"
                        name="files"
                        accept={data.attachment_accept}
                        multiple
                        hidden
                        disabled={busy}
                        onChange={(event) => {
                          const selection = Array.from(event.currentTarget.files ?? []);
                          event.currentTarget.value = '';
                          void uploadAttachments(selection);
                        }}
                      />
                    </>
                  ) : null}
                  {uploads.length ? (
                    <div className="tasks-issue-attachments" aria-live="polite">
                      <div className="tasks-attachments-grid">
                        {uploads.map((file, index) => (
                          <PendingAttachment
                            key={index}
                            file={file}
                            variants={data.attachment_variants}
                            disabled={busy}
                            removeLabel={t('Usuń oczekujący plik {name}', { name: file.name })}
                            onRemove={() => {
                              setUploads((current) =>
                                current.filter((_, position) => position !== index),
                              );
                            }}
                          />
                        ))}
                      </div>
                      {!busy ? (
                        <button
                          type="button"
                          className="tasks-filter-button app-action-pill"
                          onClick={() => void uploadAttachments(uploads)}
                        >
                          {t('Ponów wysyłanie')}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                  <Attachments
                    files={data.files}
                    onPreview={setPreview}
                    remove={
                      data.can_edit && !busy
                        ? (file) =>
                            confirm(
                              t('Usuń załącznik'),
                              t('Usunąć załącznik „{name}”?', { name: file.name }),
                              () => void act({ action: 'delete_file', file_id: String(file.id) }),
                            )
                        : undefined
                    }
                  />
                  {pager('files', data.pagination?.files, t('Załączniki'))}
                  <section
                    className="tasks-issue-activity"
                    aria-label={t('Czat zadania')}
                    tabIndex={-1}
                  >
                    <div className="tasks-issue-activity-head">
                      <h2 className="work-task-heading">
                        <Icon name="messages-square" />
                        {t('Czat')}
                        <span className="tasks-rail-count">
                          {data.pagination?.comments.count ?? data.comments.length}
                        </span>
                      </h2>
                    </div>
                    {data.can_edit ? (
                      <CommentComposer data={data} pending={busy} send={(body) => act(body)} />
                    ) : null}
                    <div
                      key={data.pagination?.comments.page}
                      className="tasks-issue-feed"
                      tabIndex={0}
                      aria-label={t('Czat zadania')}
                    >
                      {data.comments.length ? (
                        data.comments.map((item) => (
                          <ActivityItem key={item.id} item={item} onPreview={setPreview} />
                        ))
                      ) : (
                        <EmptyState
                          illustration="comments"
                          title={t('Brak komentarzy w zadaniu.')}
                          description={t('Tutaj pojawią się komentarze dotyczące tego zadania.')}
                        />
                      )}
                    </div>
                    {pager('comments', data.pagination?.comments, t('Czat'))}
                  </section>
                </section>
                <section
                  id="task-subtasks"
                  className="tasks-issue-content tasks-issue-subtasks"
                  role="tabpanel"
                  aria-labelledby="task-tab-subtasks"
                  tabIndex={0}
                  hidden={tab !== 'subtasks'}
                >
                  <Toolbar
                    className="tasks-subtasks-toolbar app-toolbar--embedded"
                    role="group"
                    aria-label={t('Narzędzia podzadań')}
                    listType={t('Podzadania')}
                    listCount={data.pagination?.subtasks.count ?? shownChildren.length}
                    selectionCount={selectedChildren.length}
                    onClearSelection={() => setSelected(new Set())}
                    filters={
                      <>
                        <ToolbarChoiceFilter
                          label={t('Filtruj podzadania według statusu')}
                          field="Status"
                          value={childStatus}
                          options={[
                            { value: '', label: t('Wszystkie statusy') },
                            ...data.statuses.map(({ key, label }) => ({ value: key, label })),
                          ]}
                          onChange={(value) => {
                            changeListFilter('subtasks', 'status', value);
                            setSelected(new Set());
                          }}
                        />
                        <ToolbarChoiceSort
                          label={t('Sortuj podzadania')}
                          value={data.subtasks_filters?.sort || 'default'}
                          options={subtaskSortOptions}
                          onChange={(value) => {
                            changeListFilter('subtasks', 'sort', value);
                            setSelected(new Set());
                          }}
                          defaultValue="default"
                        />
                      </>
                    }
                    search={
                      <label className="tasks-search-field">
                        <Icon name="search" />
                        <input
                          type="search"
                          aria-label={t('Szukaj podzadań')}
                          placeholder={t('Szukaj podzadań')}
                          maxLength={120}
                          disabled={saving}
                          value={childQuery}
                          onChange={(event) => {
                            setChildQuery(event.target.value);
                            changeListFilter('subtasks', 'q', event.target.value);
                            setSelected(new Set());
                          }}
                        />
                      </label>
                    }
                    selectionActions={
                      data.can_edit ? (
                        <ToolbarSelectionActions
                          edit={{
                            'aria-haspopup': 'dialog',
                            disabled: busy || !childToEdit,
                            onClick: (event) =>
                              childToEdit && void editChild(childToEdit, event.currentTarget),
                          }}
                          remove={{
                            'aria-label': t('Usuń zaznaczone podzadania'),
                            'aria-haspopup': 'dialog',
                            disabled: busy,
                            onClick: removeChildren,
                          }}
                        />
                      ) : null
                    }
                    actions={
                      data.can_edit ? (
                        <button
                          type="button"
                          className="tasks-filter-button app-action-pill app-action-primary"
                          aria-haspopup="dialog"
                          disabled={busy}
                          onClick={() =>
                            openDialog({
                              kind: 'subtask',
                              title: t('Dodaj podzadanie'),
                              schema: data.subtask_form,
                              action: 'create_subtask_modal',
                              url: taskUrl.current,
                            })
                          }
                        >
                          <Icon name="plus" />
                          {t('Dodaj podzadanie')}
                        </button>
                      ) : null
                    }
                  />
                  {shownChildren.length ? (
                    <div
                      key={data.pagination?.subtasks.page}
                      className="tasks-table-wrap tasks-board tasks-subtasks-board"
                    >
                      {data.statuses.map((status) => {
                        const children = shownChildren.filter((item) => item.status === status.key);
                        return children.length ? (
                          <StatusGroup
                            key={status.key}
                            label={status.label}
                            category={status.category}
                            color={status.color}
                            count={children.length}
                          >
                            <div className="tasks-issue-list">
                              {children.map((item) => (
                                <article
                                  className={`tasks-issue-row work-issue-row ${item.category === 'closed' ? 'completed' : ''} ${data.can_edit && item.editable && selected.has(item.task_id) ? 'checked' : ''}`}
                                  key={item.id}
                                >
                                  <input
                                    type="checkbox"
                                    className="tasks-row-checkbox"
                                    aria-label={t('Zaznacz {key} · {title}', {
                                      key: item.key,
                                      title: item.title,
                                    })}
                                    checked={
                                      data.can_edit && item.editable && selected.has(item.task_id)
                                    }
                                    disabled={busy || !data.can_edit || !item.editable}
                                    onChange={(event) => choose(item, event.target.checked)}
                                  />
                                  <Priority value={item.priority} label={item.priority_label} />
                                  <a
                                    href={item.editable ? item.edit_url : undefined}
                                    className="work-item-key"
                                    aria-haspopup={item.editable ? 'dialog' : undefined}
                                    aria-disabled={item.editable && busy ? true : undefined}
                                    title={
                                      item.editable
                                        ? t('Edytuj podzadanie {key}', { key: item.key })
                                        : undefined
                                    }
                                    onClick={(event) => {
                                      event.preventDefault();
                                      void editChild(item, event.currentTarget);
                                    }}
                                  >
                                    {item.key}
                                  </a>
                                  <span
                                    className={`status-indicator status-${item.category}`}
                                    style={statusColorStyle(item.status_color)}
                                    title={item.status_label}
                                  />
                                  <a
                                    href={item.editable ? item.edit_url : undefined}
                                    className="tasks-row-title"
                                    aria-haspopup={item.editable ? 'dialog' : undefined}
                                    aria-disabled={item.editable && busy ? true : undefined}
                                    title={
                                      item.editable
                                        ? t('Edytuj podzadanie {key}', { key: item.key })
                                        : undefined
                                    }
                                    onClick={(event) => {
                                      event.preventDefault();
                                      void editChild(item, event.currentTarget);
                                    }}
                                  >
                                    <span className="tasks-row-title-content">
                                      <span className="tasks-row-title-main">
                                        <span className="tasks-row-title-text">{item.title}</span>
                                      </span>
                                    </span>
                                  </a>
                                  <ItemType item={item} />
                                  <TaskMetadata item={item} />
                                </article>
                              ))}
                            </div>
                          </StatusGroup>
                        ) : null;
                      })}
                    </div>
                  ) : (
                    <EmptyState
                      showIllustration={!childStatus && !childSearch}
                      illustration="tasks"
                      title={
                        childStatus || childSearch
                          ? t('Brak pasujących podzadań.')
                          : t('Brak podzadań.')
                      }
                      description={
                        childStatus || childSearch
                          ? t('Zmień lub wyczyść filtry i wyszukiwanie.')
                          : t('Podzadania pomagają podzielić pracę na mniejsze kroki.')
                      }
                    />
                  )}
                  {pager('subtasks', data.pagination?.subtasks, t('Podzadania'))}
                </section>
                <section
                  id="task-work-log"
                  className="tasks-work-log tasks-issue-content"
                  role="tabpanel"
                  aria-labelledby="task-tab-work-log"
                  tabIndex={0}
                  hidden={tab !== 'work-log'}
                >
                  <DirectoryToolbar
                    className="tasks-work-log-summary app-toolbar--embedded"
                    role="group"
                    aria-label={t('Narzędzia dziennika pracy')}
                    method="get"
                    action={data.work_log.search_url}
                    onSubmit={(event) => {
                      event.preventDefault();
                      const form = event.currentTarget;
                      const url = new URL(form.action);
                      url.search = new URLSearchParams(
                        Array.from(new FormData(form), ([key, value]) => [key, String(value)]),
                      ).toString();
                      void loadTaskList('work_log', url.pathname + url.search, true);
                    }}
                    listType={t('Wpisy')}
                    listCount={data.work_log.count}
                    selectionCount={selectedLogs.length}
                    onClearSelection={() => setLogSelected(new Set())}
                    filters={
                      <>
                        {data.work_log.toolbar ? (
                          <ToolbarQueryOptions
                            {...data.work_log.toolbar}
                            onChange={(url, baseline) =>
                              loadTaskList('work_log', url, true, baseline)
                            }
                            error={logQueryError}
                          />
                        ) : null}
                        <div className="app-toolbar__summary">
                          <span>
                            {t('Łącznie:')} <strong>{data.work_log.total_minutes} min</strong> (
                            {data.work_log.total_label})
                          </span>
                        </div>
                      </>
                    }
                    search={
                      <label className="tasks-search-field">
                        <Icon name="search" />
                        <input
                          key={data.work_log.query}
                          type="search"
                          name="work_log_q"
                          maxLength={120}
                          defaultValue={data.work_log.query || ''}
                          aria-label={t('Szukaj wpisów czasu')}
                          placeholder={t('Szukaj wpisów czasu')}
                        />
                        <button
                          type="submit"
                          className="tasks-filter-button"
                          aria-label={t('Szukaj wpisów')}
                        >
                          <Icon name="arrow-right" />
                        </button>
                      </label>
                    }
                    selectionActions={
                      data.can_edit ? (
                        <ToolbarSelectionActions
                          edit={{
                            'aria-haspopup': 'dialog',
                            disabled: busy || !logToEdit,
                            onClick: (event) =>
                              logToEdit && openLog(event.currentTarget, logToEdit),
                          }}
                          remove={{
                            'aria-label': t('Usuń zaznaczone wpisy'),
                            'aria-haspopup': 'dialog',
                            disabled: busy,
                            onClick: removeLogs,
                          }}
                        />
                      ) : null
                    }
                    actions={
                      data.can_edit ? (
                        <button
                          type="button"
                          className="tasks-filter-button app-action-pill app-action-primary"
                          aria-haspopup="dialog"
                          disabled={busy}
                          onClick={(event) => openLog(event.currentTarget)}
                        >
                          <Icon name="plus" />
                          {t('Dodaj czas')}
                        </button>
                      ) : null
                    }
                  >
                    {data.work_log.search_params?.map(([name, value], index) => (
                      <input key={`${name}-${index}`} type="hidden" name={name} value={value} />
                    ))}
                  </DirectoryToolbar>
                  {data.work_log.results.length ? (
                    <div
                      key={data.work_log.page}
                      className={`tasks-table-wrap tasks-board app-data-table tasks-directory-board tasks-directory-sheet tasks-project-sheet tasks-project-sheet--selectable tasks-work-log-sheet ${data.can_edit ? '' : 'tasks-work-log-sheet--readonly'}`}
                    >
                      <section
                        className="tasks-directory-group"
                        role="table"
                        aria-label={t('Wpisy dziennika pracy')}
                      >
                        <div className="app-table-header tasks-directory-header" role="row">
                          <span
                            className="tasks-directory-header-select tasks-directory-sheet__cell tasks-project-sheet__cell"
                            data-column="select"
                            role="columnheader"
                          >
                            <input
                              type="checkbox"
                              className="tasks-row-checkbox"
                              aria-label={t('Zaznacz wszystkie wpisy w widocznej liście')}
                              checked={allLogsSelected}
                              disabled={busy || !data.can_edit}
                              ref={(input) => {
                                if (input)
                                  input.indeterminate = hasLogSelection && !allLogsSelected;
                              }}
                              onChange={(event) =>
                                setLogSelected(
                                  event.target.checked
                                    ? new Set(data.work_log.results.map((log) => log.id))
                                    : new Set(),
                                )
                              }
                            />
                          </span>

                          {[
                            ['author', t('Kto dodał czas'), 'user-round'],
                            ['duration', t('Czas (min)'), 'clock'],
                            ['started_at', t('Rozpoczęcie'), 'calendar-days'],
                            ['ended_at', t('Zakończenie'), 'calendar-clock'],
                            ['description', t('Opis'), 'align-left'],
                          ].map(([key, label, icon]) => (
                            <span
                              key={key}
                              className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                              data-column={key}
                              role="columnheader"
                            >
                              <Icon name={icon} />
                              {label}
                            </span>
                          ))}
                        </div>
                        <div className="tasks-issue-list tasks-directory-list" role="rowgroup">
                          {data.work_log.results.map((log) => (
                            <article
                              className={`tasks-issue-row app-table-row tasks-directory-row ${data.can_edit && logSelected.has(log.id) ? 'checked' : ''}`}
                              role="row"
                              key={log.id}
                            >
                              <span
                                data-column="select"
                                className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                                role="cell"
                              >
                                <input
                                  type="checkbox"
                                  className="tasks-row-checkbox"
                                  aria-label={t('Zaznacz wpis z {value} — {author}', {
                                    value: dateLabel(log.started_at, true),
                                    author: log.author,
                                  })}
                                  checked={data.can_edit && logSelected.has(log.id)}
                                  disabled={busy || !data.can_edit}
                                  onChange={(event) =>
                                    setLogSelected((current) => {
                                      const next = new Set(current);
                                      if (event.target.checked) next.add(log.id);
                                      else next.delete(log.id);
                                      return next;
                                    })
                                  }
                                />
                              </span>

                              <div
                                data-column="author"
                                role="cell"
                                className="tasks-directory-sheet__cell tasks-project-sheet__cell tasks-directory-assignee"
                              >
                                <Avatar data={log.avatar} className="tasks-directory-avatar" />
                                <span className="tasks-row-title-text">{log.author}</span>
                              </div>
                              <span
                                data-column="duration"
                                role="cell"
                                className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                              >
                                {log.duration_minutes} min
                              </span>
                              <time
                                data-column="started_at"
                                role="cell"
                                className="tasks-directory-sheet__cell tasks-project-sheet__cell tasks-project-sheet__date"
                                dateTime={log.started_at}
                              >
                                {dateLabel(log.started_at, true)}
                              </time>
                              <time
                                data-column="ended_at"
                                role="cell"
                                className="tasks-directory-sheet__cell tasks-project-sheet__cell tasks-project-sheet__date"
                                dateTime={log.ended_at}
                              >
                                {dateLabel(log.ended_at, true)}
                              </time>
                              <span
                                data-column="description"
                                role="cell"
                                className="tasks-directory-sheet__cell tasks-project-sheet__cell tasks-project-sheet__description"
                              >
                                <span className="tasks-row-title-text" title={log.description}>
                                  {log.description}
                                </span>
                              </span>
                            </article>
                          ))}
                        </div>
                      </section>
                    </div>
                  ) : (
                    <EmptyState
                      showIllustration={!logFiltered}
                      illustration="work"
                      title={
                        logFiltered
                          ? t('Brak pasujących wpisów.')
                          : t('Brak wpisów w dzienniku pracy')
                      }
                      description={
                        logFiltered
                          ? t('Zmień lub wyczyść filtry i wyszukiwanie.')
                          : data.can_edit
                            ? t('Dodaj czas, aby zapisać pracę wykonaną nad tym zadaniem.')
                            : t('Tutaj pojawią się wpisy czasu pracy nad tym zadaniem.')
                      }
                    />
                  )}
                  {pager('work_log', data.work_log, t('Wpisy'))}
                </section>
                <section
                  id="task-members"
                  className="tasks-issue-content"
                  role="tabpanel"
                  tabIndex={-1}
                  aria-labelledby="task-tab-members"
                  hidden={tab !== 'members'}
                >
                  <Toolbar
                    className="workplace-edit-modal__team-toolbar app-toolbar--embedded"
                    role="group"
                    aria-label={t('Narzędzia udostępniania zadania')}
                    listType={t('Członkowie')}
                    listCount={data.team.pagination?.count ?? shownMembers.length}
                    selectionCount={selectedMembers.length}
                    onClearSelection={() => setMemberSelected(new Set())}
                    filters={
                      <>
                        <ToolbarChoiceFilter
                          label={t('Filtruj członków według roli')}
                          field={t('Rola')}
                          value={memberRole}
                          options={[
                            { value: '', label: t('Wszystkie role') },
                            ...memberRoles.map((label) => ({ value: label, label })),
                          ]}
                          onChange={(value) => {
                            changeListFilter('members', 'role', value);
                            setMemberSelected(new Set());
                          }}
                        />
                        <ToolbarChoiceSort
                          label={t('Sortowanie członków')}
                          value={data.team.filters?.sort || 'default'}
                          options={memberSortOptions}
                          onChange={(value) => {
                            changeListFilter('members', 'sort', value);
                            setMemberSelected(new Set());
                          }}
                          defaultValue="default"
                        />
                      </>
                    }
                    search={
                      <label className="tasks-search-field">
                        <Icon name="search" />
                        <input
                          type="search"
                          aria-label={t('Szukaj członków')}
                          placeholder={t('Szukaj członków')}
                          maxLength={120}
                          disabled={saving}
                          value={memberQuery}
                          onChange={(event) => {
                            setMemberQuery(event.target.value);
                            changeListFilter('members', 'q', event.target.value);
                            setMemberSelected(new Set());
                          }}
                        />
                      </label>
                    }
                    selectionActions={
                      canManageSharing ? (
                        <ToolbarSelectionActions
                          edit={{
                            'aria-haspopup': 'dialog',
                            disabled: busy || !memberToEdit,
                            onClick: (event) => {
                              dialogReturnFocus.current = event.currentTarget;
                              setRoleMember(memberToEdit);
                            },
                          }}
                          remove={{
                            'aria-haspopup': 'dialog',
                            disabled: busy,
                            onClick: revokeTaskAccess,
                          }}
                        />
                      ) : null
                    }
                    actions={
                      canManageSharing ? (
                        <button
                          type="button"
                          className="tasks-filter-button app-action-pill app-action-primary"
                          ref={shareButton}
                          aria-haspopup="dialog"
                          disabled={busy}
                          onClick={(event) =>
                            openDialog(
                              {
                                kind: 'share',
                                title: t('Udostępnij zadanie'),
                                schema: data.team.share_form,
                                action: 'share',
                                url: data.team_url,
                              },
                              event.currentTarget,
                            )
                          }
                        >
                          <Icon name="plus" />
                          <span>{t('Udostępnij')}</span>
                        </button>
                      ) : null
                    }
                  />
                  {data.visibility === 'public' ? (
                    <p className="workplace-team__hint">
                      {t(
                        'Zadanie publiczne dziedziczy dostęp z przestrzeni i zadania nadrzędnego. Aby udostępniać wybranym osobom, ustaw widoczność „Prywatne” w edycji zadania.',
                      )}
                    </p>
                  ) : null}
                  {shownMembers.length ? (
                    <Members
                      key={data.team.pagination?.page}
                      members={shownMembers}
                      busy={busy || !canManageSharing}
                      changeableOnly
                      selection={{ selected: memberSelected, onChange: setMemberSelected }}
                    />
                  ) : (
                    <EmptyState
                      showIllustration={!memberRole && !memberSearch}
                      illustration="people"
                      title={
                        memberRole || memberSearch
                          ? t('Brak pasujących członków.')
                          : t('Brak członków.')
                      }
                      description={
                        memberRole || memberSearch
                          ? t('Zmień lub wyczyść filtry i wyszukiwanie.')
                          : t('Tutaj pojawią się osoby, którym przyznano dostęp bezpośrednio.')
                      }
                    />
                  )}
                  {pager('members', data.team.pagination, t('Członkowie'))}
                </section>
                <section
                  id="task-history"
                  className="tasks-issue-content"
                  role="tabpanel"
                  aria-labelledby="task-tab-history"
                  tabIndex={0}
                  hidden={tab !== 'history'}
                >
                  <div
                    key={data.pagination?.history.page}
                    className="tasks-issue-feed"
                    tabIndex={0}
                    aria-label={t('Historia zadania')}
                  >
                    {data.history.length ? (
                      data.history.map((item) => (
                        <ActivityItem key={item.id} item={item} onPreview={setPreview} />
                      ))
                    ) : (
                      <p className="tasks-issue-empty-feed">
                        {t('Brak historii zmian w zadaniu.')}
                      </p>
                    )}
                  </div>
                  {pager('history', data.pagination?.history, t('Historia'))}
                </section>
              </div>
            </main>
            <RightSidebarContent>
              <div className="work-task-sidebar">
                <aside className="tasks-issue-sidebar" aria-label={t('Szczegóły zadania')}>
                  <div className="work-task-sidebar__feedback">{errorBanner}</div>
                  <TaskWorkflowStatus item={data.item} />
                  {data.can_edit ? (
                    <TaskWorkflowActions
                      item={data.item}
                      disabled={busy || refreshFailed}
                      pendingStatus={pendingStatus}
                      onTransition={(status) => void changeStatus(status)}
                    />
                  ) : null}
                  <section
                    className="tasks-issue-side-section"
                    aria-label={t('Właściwości zadania')}
                  >
                    <h2>{t('Właściwości zadania')}</h2>
                    <Property label={t('Priorytet')}>
                      <Priority value={data.item.priority} label={data.item.priority_label} />
                      <span>{data.item.priority_label}</span>
                    </Property>
                    <Property label={t('Przypisane do')}>
                      {data.item.assignee ? (
                        <Avatar
                          data={data.item.assignee.avatar}
                          className="tasks-issue-mini-avatar"
                        />
                      ) : (
                        <Icon name="user-round" />
                      )}
                      <span>{data.item.assignee?.label ?? t('Brak osoby')}</span>
                    </Property>
                    <Property label={t('Typ zgłoszenia')}>
                      <ItemType item={data.item} />
                    </Property>
                    <Property label={t('Kategoria')}>{data.item.task_type_label || '—'}</Property>
                    <Property label={t('Grupa')}>
                      {data.item.task_group_label || t('Brak grupy')}
                    </Property>
                    <Property label={t('Tagi')}>
                      {data.tags.length ? (
                        <span className="work-task-tags">
                          {data.tags.map((tag) => (
                            <span key={tag}>{tag}</span>
                          ))}
                        </span>
                      ) : (
                        <>
                          <Icon name="tag" />
                          <span>{t('Brak tagów')}</span>
                        </>
                      )}
                    </Property>
                  </section>
                  {data.planning_fields.length ? (
                    <section className="tasks-issue-side-section" aria-label={t('Pola dodatkowe')}>
                      <h2>{t('Pola dodatkowe')}</h2>
                      {data.planning_fields.map((field) => (
                        <Property label={field.label} key={field.name}>
                          {field.value || '—'}
                        </Property>
                      ))}
                    </section>
                  ) : null}
                  <section className="tasks-issue-side-section" aria-label={t('Terminy zadania')}>
                    <h2>{t('Terminy')}</h2>
                    <Property label={t('Data rozpoczęcia')}>
                      <DateValue value={data.item.start_at} empty={t('Brak daty')} />
                    </Property>
                    <Property label={t('Termin zakończenia')}>
                      <DateValue value={data.item.due_at} empty={t('Brak terminu')} />
                    </Property>
                    <Property label={t('Przypomnienie')}>
                      <DateValue value={data.reminder_at} empty={t('Brak przypomnienia')} />
                    </Property>
                  </section>
                  <section
                    className="tasks-issue-side-section"
                    aria-label={t('Informacje o zadaniu')}
                  >
                    <h2>{t('Informacje')}</h2>
                    <Property label={t('Widoczność')}>
                      <Icon name={data.visibility === 'private' ? 'lock' : 'users'} />
                      <span>
                        {data.visibility === 'private'
                          ? t('Prywatne — wybrane osoby')
                          : t('Publiczne — dostęp odziedziczony')}
                      </span>
                    </Property>
                    <div className="tasks-issue-field">
                      <span className="tasks-issue-field-label">{t('ID zadania')}</span>
                      <strong className="tasks-issue-code">
                        <span className="tasks-issue-code__value">{data.item.key}</span>
                        <span className="tasks-issue-code__actions">
                          <button
                            type="button"
                            className="tasks-issue-code__button"
                            aria-label={t('Kopiuj ID zadania')}
                            onClick={() => {
                              void copyText(data.item.key)
                                .then(() =>
                                  window.showNotification?.(t('Skopiowano ID zadania.'), 'success'),
                                )
                                .catch(() => setError(t('Nie udało się skopiować ID.')));
                            }}
                          >
                            <Icon name="copy" />
                          </button>
                        </span>
                      </strong>
                    </div>
                    <div className="tasks-issue-field">
                      <span className="tasks-issue-field-label">{t('Utworzył')}</span>
                      <strong className="tasks-issue-person">
                        {data.created_by ? (
                          <>
                            <Avatar
                              data={data.created_by.avatar}
                              className="tasks-issue-mini-avatar"
                            />
                            {data.created_by.name}
                          </>
                        ) : (
                          'System'
                        )}
                      </strong>
                    </div>
                    <div className="tasks-issue-field">
                      <span className="tasks-issue-field-label">{t('Utworzono')}</span>
                      <strong>{dateLabel(data.created_at, true)}</strong>
                    </div>
                    <div className="tasks-issue-field">
                      <span className="tasks-issue-field-label">{t('Zamknięto')}</span>
                      <strong className="tasks-issue-muted">
                        {dateLabel(data.completion_date, true) || t('Nie zamknięto')}
                      </strong>
                    </div>
                  </section>
                </aside>
              </div>
            </RightSidebarContent>
          </div>
        </div>
      </div>
      {preview ? (
        <AttachmentPreview
          key={preview.file.id}
          {...preview}
          api={initial.api_url}
          csrfToken={csrfToken}
          onClose={() => setPreview(null)}
        />
      ) : null}
      {dialog ? (
        <SchemaDialog
          key={dialog.kind + String(dialog.values?.id || '')}
          dialog={dialog}
          returnFocus={dialogReturnFocus.current}
          api={initial.api_url}
          csrfToken={csrfToken}
          onClose={() => setDialog(null)}
          onSaved={refresh}
        />
      ) : null}
      {childEditor ? (
        <FormDialog
          key={childEditor.action}
          data={childEditor}
          returnFocus={dialogReturnFocus.current}
          api={initial.api_url}
          csrfToken={csrfToken}
          onClose={() => setChildEditor(null)}
          onSaved={childSaved}
        />
      ) : null}
      {roleMember ? (
        <SharingDialog<Team>
          name={data.item.title}
          person={roleMember}
          schema={data.team.share_form}
          api={initial.api_url}
          url={data.team_url}
          csrfToken={csrfToken}
          returnFocus={dialogReturnFocus.current}
          onClose={() => setRoleMember(null)}
          onSaved={roleSaved}
        />
      ) : null}
    </div>
  );
}
