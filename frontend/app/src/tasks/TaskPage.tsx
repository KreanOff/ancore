import {
  DirectoryToolbar,
  Toolbar,
  ToolbarChoiceFilter,
  ToolbarQueryOptions,
} from '../shared/DirectoryToolbar';
import { ToolbarChoiceSort } from '../shared/ToolbarQueryPanel';
import { EmptyState } from '../shared/EmptyState';
import { LoadMore } from '../shared/LoadMore';
import { PageHeader } from '../shared/PageHeader';
import { PageTabs } from '../shared/PageTabs';
import { RightSidebarContent } from '../shared/RightSidebarContent';
import { statusColorStyle } from '../shared/status-color';
import { type ReactNode, useEffect, useRef, useState } from 'react';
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
import CommentComposer from './CommentComposer';
import SchemaDialog, { type DialogData } from './SchemaDialog';
import { TaskWorkflowActions, TaskWorkflowStatus } from './TaskWorkflow';
import type { Log, Member, TaskData, Team } from './types';

const subtaskSortOptions = [
  { value: 'default', label: 'Domyślnie', icon: 'arrow-up-down' },
  { value: 'asc', label: 'Tytuł A–Z', icon: 'arrow-up-narrow-wide' },
  { value: 'desc', label: 'Tytuł Z–A', icon: 'arrow-down-wide-narrow' },
] as const;

const memberSortOptions = [
  { value: 'default', label: 'Domyślnie', icon: 'list-ordered' },
  { value: 'asc', label: 'Nazwa A–Z', icon: 'arrow-up-narrow-wide' },
  { value: 'desc', label: 'Nazwa Z–A', icon: 'arrow-down-wide-narrow' },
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
    [busy, setBusy] = useState(false),
    [pendingStatus, setPendingStatus] = useState(''),
    [error, setError] = useState(initialData.error),
    [logLoading, setLogLoading] = useState(false),
    [logError, setLogError] = useState(''),
    [logQueryError, setLogQueryError] = useState(''),
    [refreshFailed, setRefreshFailed] = useState(false),
    [dialog, setDialog] = useState<DialogData | null>(null),
    [childEditor, setChildEditor] = useState<FormDialogData | null>(null),
    [selected, setSelected] = useState<Set<number>>(new Set()),
    [sort, setSort] = useState<(typeof subtaskSortOptions)[number]>(subtaskSortOptions[0]),
    [childStatus, setChildStatus] = useState(''),
    [childQuery, setChildQuery] = useState(''),
    [logSelected, setLogSelected] = useState<Set<number>>(new Set()),
    [memberSelected, setMemberSelected] = useState<Set<number | string>>(new Set()),
    [memberRole, setMemberRole] = useState(''),
    [memberQuery, setMemberQuery] = useState(''),
    [memberSort, setMemberSort] = useState('default'),
    [roleMember, setRoleMember] = useState<Member | null>(null),
    [uploads, setUploads] = useState<File[]>([]);
  const dialogReturnFocus = useRef<HTMLElement | null>(null),
    shareButton = useRef<HTMLButtonElement>(null),
    files = useRef<HTMLInputElement>(null),
    life = useRef(new AbortController()),
    workLogURL = useRef(initial.url),
    logRequest = useRef<AbortController>(),
    pendingLogQuery = useRef<string>(),
    latest = useRef(data),
    actionPending = useRef(false);
  latest.current = data;
  useEffect(() => abortReadOnNavigation(() => logRequest.current), []);
  useEffect(
    () => () => {
      life.current.abort();
      logRequest.current?.abort();
    },
    [],
  );
  useEffect(() => {
    document.title = `${data.item.key} · ${data.item.title} | ancore`;
  }, [data.item.key, data.item.title]);
  async function refresh() {
    const page = await pageRequest<Page>(
      initial.api_url,
      workLogURL.current,
      csrfToken,
      life.current.signal,
    );
    setData(page.data as TaskData);
    setRefreshFailed(false);
    setError('');
  }
  async function loadWorkLog(target?: string, baseline?: string) {
    const changeQuery = target !== undefined;
    if (actionPending.current || (!changeQuery && logRequest.current)) return;
    const previous = data.work_log;
    const nextTarget = changeQuery
      ? mergeQueryChoice(pendingLogQuery.current, target, baseline)
      : previous.next;
    if (!nextTarget) return;
    logRequest.current?.abort();
    const controller = new AbortController();
    logRequest.current = controller;
    if (changeQuery) pendingLogQuery.current = nextTarget;
    setLogLoading(true);
    setLogError('');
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
        throw new Error('Nie udało się odczytać dziennika pracy.');
      if (actionPending.current || latest.current.work_log !== previous) return;
      const next = source.work_log;
      workLogURL.current = nextTarget;
      setData((current) =>
        current.work_log === previous ? { ...current, work_log: next } : current,
      );
      setLogSelected((current) =>
        changeQuery
          ? new Set()
          : new Set([...current].filter((id) => next.results.some((log) => log.id === id))),
      );
      const url = new URL(location.href);
      url.searchParams.delete('work_log_page');
      if (changeQuery) {
        const applied = new URL(nextTarget, url.origin);
        url.searchParams.delete('work_log_limit');
        for (const key of ['work_log_q', 'work_log_author', 'work_log_sort']) {
          const value = applied.searchParams.get(key);
          if (value) url.searchParams.set(key, value);
          else url.searchParams.delete(key);
        }
        setPageLocation(url, true);
      } else {
        url.searchParams.set('work_log_limit', String(next.results.length));
        setPageLocation(url);
      }
    } catch (exception) {
      if (!controller.signal.aborted && !life.current.signal.aborted)
        (changeQuery ? setLogQueryError : setLogError)(errorMessage(exception));
    } finally {
      if (logRequest.current === controller) {
        logRequest.current = undefined;
        pendingLogQuery.current = undefined;
        setLogLoading(false);
      }
    }
  }
  function refreshError(exception: unknown) {
    if (life.current.signal.aborted) return;
    setRefreshFailed(true);
    setError(`Zapisano zmiany, ale nie udało się odświeżyć zadania. ${errorMessage(exception)}`);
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
  async function act(values: Record<string, string> | FormData, url = initial.url) {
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
  function confirm(title: string, message: string, action: () => void, confirmText = 'Usuń') {
    window.showConfirmModal({
      title,
      message: window.escapeHtmlForModal(message),
      confirmText,
      cancelText: 'Anuluj',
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
      if (page.type !== 'form') throw new Error('Nie udało się otworzyć edycji podzadania.');
      const editor = page.data as FormDialogData;
      setChildEditor({
        ...editor,
        title: `Edytuj podzadanie ${item.key}`,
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
        title: entry ? 'Edytuj wpis czasu' : 'Dodaj czas',
        schema: data.log_form,
        action: entry ? 'edit_work_log' : 'add_work_log',
        values: entry?.form_values,
        url: workLogURL.current,
      },
      trigger,
    );
  }
  function switchTab(key: string) {
    setTab(key);
    const url = new URL(location.href);
    url.searchParams.set('tab', key);
    setPageLocation(url.pathname + url.search);
  }
  function choose(item: Item, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(item.task_id);
      else next.delete(item.task_id);
      return next;
    });
  }
  const childSearch = childQuery.trim().toLocaleLowerCase('pl');
  const shownChildren = data.children.filter(
    (child) =>
      (!childStatus || child.status === childStatus) &&
      (!childSearch || `${child.key} ${child.title}`.toLocaleLowerCase('pl').includes(childSearch)),
  );
  const selectedChildren = data.can_edit
    ? shownChildren.filter((child) => child.editable && selected.has(child.task_id))
    : [];
  const childToEdit = selectedChildren.length === 1 ? selectedChildren[0] : null;
  const hasSubtaskSelection = selectedChildren.length > 0;
  function removeChildren() {
    if (!hasSubtaskSelection) return;
    confirm('Usuń podzadania', `Usunąć zaznaczone podzadania (${selectedChildren.length})?`, () => {
      const values = new FormData();
      values.set('action', 'delete_subtasks');
      selectedChildren.forEach((child) => values.append('subtask_ids', String(child.task_id)));
      void act(values).then((ok) => {
        if (ok) setSelected(new Set());
      });
    });
  }
  const selectedLogs = data.can_edit
    ? data.work_log.results.filter((entry) => logSelected.has(entry.id))
    : [];
  const hasLogSelection = selectedLogs.length > 0;
  const allLogsSelected = hasLogSelection && selectedLogs.length === data.work_log.results.length;
  const logToEdit = selectedLogs.length === 1 ? selectedLogs[0] : null;
  function removeLogs() {
    if (!hasLogSelection) return;
    confirm('Usuń wpisy czasu', `Usunąć zaznaczone wpisy (${selectedLogs.length})?`, () => {
      void act(
        { action: 'delete_work_log', work_log_ids: selectedLogs.map(({ id }) => id).join(',') },
        workLogURL.current,
      ).then((ok) => {
        if (ok) setLogSelected(new Set());
      });
    });
  }
  const canManageSharing = data.visibility === 'private' && data.team.can_manage;
  const memberSearch = memberQuery.trim().toLocaleLowerCase('pl');
  const memberRoles = [...new Set(data.team.members.map(({ role_label }) => role_label))];
  const shownMembers = data.team.members.filter(
    (member) =>
      (!memberRole || member.role_label === memberRole) &&
      (!memberSearch ||
        `${member.name} ${member.email}`.toLocaleLowerCase('pl').includes(memberSearch)),
  );
  if (memberSort !== 'default')
    shownMembers.sort(
      (a, b) => a.name.localeCompare(b.name, 'pl') * (memberSort === 'asc' ? 1 : -1),
    );
  const selectedMembers = canManageSharing
    ? shownMembers.filter((member) => member.can_change && memberSelected.has(member.id))
    : [];
  const memberToEdit = selectedMembers.length === 1 ? selectedMembers[0] : null;
  function revokeTaskAccess() {
    if (!selectedMembers.length) return;
    confirm(
      'Odbierz dostęp do zadania',
      selectedMembers.length === 1
        ? `Odebrać dostęp do zadania osobie „${selectedMembers[0].name}”?`
        : `Odebrać dostęp do zadania zaznaczonym osobom (${selectedMembers.length})?`,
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
      'Odbierz dostęp',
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
          Odśwież zadanie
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
              <div className="work-context work-task-context">
                <a
                  className="tasks-issue-close"
                  href={data.back_url}
                  aria-label="Wróć do przestrzeni"
                  title="Wróć do przestrzeni"
                >
                  <Icon name="arrow-left" />
                </a>
                Przestrzenie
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
                <span>Edytuj</span>
              </a>
            ) : null
          }
          navigation={
            <PageTabs className="work-tabs--views" role="tablist" label="Widok zadania">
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
              <div className="tasks-issue-primary-body">
                <section
                  className="tasks-issue-content tasks-issue-overview"
                  aria-label="Temat i opis zadania"
                  hidden={tab !== 'main'}
                >
                  <h2 className="work-task-heading">
                    <Icon name="align-left" />
                    Opis
                  </h2>
                  {data.description_html ? (
                    // This field contains the server's allowlisted, escaped description markup.
                    <div
                      className="tasks-issue-description"
                      dangerouslySetInnerHTML={{ __html: data.description_html }}
                    />
                  ) : (
                    <p className="tasks-issue-description tasks-issue-muted">Brak opisu</p>
                  )}
                </section>
                <section
                  id="task-main"
                  className="tasks-issue-content"
                  role="tabpanel"
                  aria-labelledby="task-tab-main"
                  hidden={tab !== 'main'}
                >
                  {data.can_edit || data.files.length > 0 ? (
                    <div className="tasks-issue-tool-row">
                      <h2 className="work-task-heading">
                        <Icon name="paperclip" /> Załączniki
                        <span className="tasks-rail-count">{data.files.length}</span>
                      </h2>
                      {data.can_edit && (
                        <button
                          type="button"
                          className="tasks-issue-tool tasks-issue-tool--labelled"
                          disabled={busy}
                          onClick={() => files.current?.click()}
                        >
                          <Icon name="plus" />
                          <span>Dodaj załącznik</span>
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
                    <div className="tasks-file-list" aria-live="polite">
                      {uploads.map((file, index) => (
                        <span
                          className="tasks-attachment-card tasks-attachment-card--pending"
                          key={index}
                        >
                          <PendingAttachment name={file.name} variants={data.attachment_variants} />
                          <button
                            type="button"
                            className="tasks-delete-attach-btn"
                            disabled={busy}
                            aria-label={`Usuń oczekujący plik ${file.name}`}
                            onClick={() => {
                              setUploads((current) =>
                                current.filter((_, position) => position !== index),
                              );
                            }}
                          >
                            <Icon name="x" />
                          </button>
                        </span>
                      ))}
                      {!busy ? (
                        <button
                          type="button"
                          className="tasks-filter-button app-action-pill"
                          onClick={() => void uploadAttachments(uploads)}
                        >
                          Ponów wysyłanie
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                  <Attachments
                    files={data.files}
                    editable={data.can_edit && !busy}
                    remove={(file) =>
                      confirm(
                        'Usuń załącznik',
                        `Usunąć załącznik „${file.name}”?`,
                        () => void act({ action: 'delete_file', file_id: String(file.id) }),
                      )
                    }
                  />
                  <section className="tasks-issue-activity" aria-label="Czat zadania">
                    <div className="tasks-issue-activity-head">
                      <h2 className="work-task-heading">
                        <Icon name="messages-square" />
                        Czat
                        <span className="tasks-rail-count">{data.comments.length}</span>
                      </h2>
                    </div>
                    {data.can_edit ? (
                      <CommentComposer data={data} pending={busy} send={(body) => act(body)} />
                    ) : null}
                    <div className="tasks-issue-feed" tabIndex={0} aria-label="Czat zadania">
                      {data.comments.length ? (
                        data.comments.map((item) => <ActivityItem key={item.id} item={item} />)
                      ) : (
                        <EmptyState
                          illustration="comments"
                          title="Brak komentarzy w zadaniu."
                          description="Tutaj pojawią się komentarze dotyczące tego zadania."
                        />
                      )}
                    </div>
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
                    aria-label="Narzędzia podzadań"
                    listType="Podzadania"
                    listCount={shownChildren.length}
                    selectionCount={selectedChildren.length}
                    filters={
                      <>
                        <ToolbarChoiceFilter
                          label="Filtruj podzadania według statusu"
                          field="Status"
                          value={childStatus}
                          options={[
                            { value: '', label: 'Wszystkie statusy' },
                            ...data.statuses.map(({ key, label }) => ({ value: key, label })),
                          ]}
                          onChange={(value) => {
                            setChildStatus(value);
                            setSelected(new Set());
                          }}
                        />
                        <ToolbarChoiceSort
                          label="Sortuj podzadania"
                          value={sort.value}
                          options={subtaskSortOptions}
                          onChange={(value) => {
                            const option = subtaskSortOptions.find(
                              (choice) => choice.value === value,
                            );
                            if (option) setSort(option);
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
                          aria-label="Szukaj podzadań"
                          placeholder="Szukaj podzadań"
                          value={childQuery}
                          onChange={(event) => {
                            setChildQuery(event.target.value);
                            setSelected(new Set());
                          }}
                        />
                      </label>
                    }
                    selectionActions={
                      data.can_edit ? (
                        <div className="app-toolbar__selection">
                          <button
                            type="button"
                            className="tasks-filter-button"
                            aria-haspopup="dialog"
                            disabled={busy || !childToEdit}
                            onClick={(event) =>
                              childToEdit && void editChild(childToEdit, event.currentTarget)
                            }
                          >
                            <Icon name="pencil" />
                            Edytuj
                          </button>
                          <button
                            type="button"
                            className="tasks-filter-button"
                            aria-label="Usuń zaznaczone podzadania"
                            aria-haspopup="dialog"
                            disabled={busy}
                            onClick={removeChildren}
                          >
                            <Icon name="trash-2" />
                            Usuń
                          </button>
                        </div>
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
                              title: 'Dodaj podzadanie',
                              schema: data.subtask_form,
                              action: 'create_subtask_modal',
                              url: initial.url,
                            })
                          }
                        >
                          <Icon name="plus" />
                          Dodaj podzadanie
                        </button>
                      ) : null
                    }
                  />
                  {shownChildren.length ? (
                    <div className="tasks-table-wrap tasks-board tasks-subtasks-board">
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
                              {(sort.value === 'default'
                                ? children
                                : [...children].sort(
                                    (a, b) =>
                                      (sort.value === 'asc' ? 1 : -1) *
                                      a.title.localeCompare(b.title, 'pl', { numeric: true }),
                                  )
                              ).map((item) => (
                                <article
                                  className={`tasks-issue-row work-issue-row ${item.category === 'closed' ? 'completed' : ''} ${data.can_edit && item.editable && selected.has(item.task_id) ? 'checked' : ''}`}
                                  key={item.id}
                                >
                                  <input
                                    type="checkbox"
                                    className="tasks-row-checkbox"
                                    aria-label={`Zaznacz ${item.key} · ${item.title}`}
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
                                      item.editable ? `Edytuj podzadanie ${item.key}` : undefined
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
                                      item.editable ? `Edytuj podzadanie ${item.key}` : undefined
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
                                  <span
                                    className="tasks-row-tags"
                                    title={`Tagi: ${item.tags_count}`}
                                  >
                                    <Icon name="tag" />
                                    {item.tags_count}
                                  </span>
                                  <span
                                    className="tasks-row-attachments"
                                    title={`Załączniki: ${item.attachments_count}`}
                                  >
                                    <Icon name="paperclip" />
                                    {item.attachments_count}
                                  </span>
                                  <span
                                    className={`tasks-row-date tasks-row-due tasks-row-due--${item.due_urgency}`}
                                    title={
                                      item.due_at ? dateLabel(item.due_at, true) : 'Brak terminu'
                                    }
                                  >
                                    {item.due_at ? <Icon name="flame" /> : null}
                                  </span>
                                </article>
                              ))}
                            </div>
                          </StatusGroup>
                        ) : null;
                      })}
                    </div>
                  ) : (
                    <EmptyState
                      illustration="tasks"
                      title={
                        childStatus || childSearch ? 'Brak pasujących podzadań.' : 'Brak podzadań.'
                      }
                      description={
                        childStatus || childSearch
                          ? 'Zmień lub wyczyść filtry i wyszukiwanie.'
                          : 'Podzadania pomagają podzielić pracę na mniejsze kroki.'
                      }
                    />
                  )}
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
                    aria-label="Narzędzia dziennika pracy"
                    method="get"
                    action={data.work_log.search_url}
                    onSubmit={(event) => {
                      event.preventDefault();
                      const form = event.currentTarget;
                      const url = new URL(form.action);
                      url.search = new URLSearchParams(
                        Array.from(new FormData(form), ([key, value]) => [key, String(value)]),
                      ).toString();
                      void navigate(url.pathname + url.search);
                    }}
                    listType="Wpisy"
                    listCount={data.work_log.count}
                    selectionCount={selectedLogs.length}
                    filters={
                      <>
                        {data.work_log.toolbar ? (
                          <ToolbarQueryOptions
                            {...data.work_log.toolbar}
                            onChange={loadWorkLog}
                            error={logQueryError}
                          />
                        ) : null}
                        <div className="app-toolbar__summary">
                          <span>
                            Łącznie: <strong>{data.work_log.total_minutes} min</strong> (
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
                          aria-label="Szukaj wpisów czasu"
                          placeholder="Szukaj wpisów czasu"
                        />
                        <button
                          type="submit"
                          className="tasks-filter-button"
                          aria-label="Szukaj wpisów"
                        >
                          <Icon name="arrow-right" />
                        </button>
                      </label>
                    }
                    selectionActions={
                      data.can_edit ? (
                        <div className="app-toolbar__selection">
                          <button
                            type="button"
                            className="tasks-filter-button"
                            aria-haspopup="dialog"
                            disabled={busy || !logToEdit}
                            onClick={(event) =>
                              logToEdit && openLog(event.currentTarget, logToEdit)
                            }
                          >
                            <Icon name="pencil" />
                            Edytuj
                          </button>
                          <button
                            type="button"
                            className="tasks-filter-button"
                            aria-label="Usuń zaznaczone wpisy"
                            aria-haspopup="dialog"
                            disabled={busy}
                            onClick={removeLogs}
                          >
                            <Icon name="trash-2" />
                            Usuń
                          </button>
                        </div>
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
                          Dodaj czas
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
                      className={`tasks-table-wrap tasks-board app-data-table tasks-directory-board tasks-directory-sheet tasks-project-sheet tasks-project-sheet--selectable tasks-work-log-sheet ${data.can_edit ? '' : 'tasks-work-log-sheet--readonly'}`}
                    >
                      <section
                        className="tasks-directory-group"
                        role="table"
                        aria-label="Wpisy dziennika pracy"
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
                              aria-label="Zaznacz wszystkie wpisy w widocznej liście"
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
                            ['author', 'Kto dodał czas', 'user-round'],
                            ['duration', 'Czas (min)', 'clock'],
                            ['started_at', 'Rozpoczęcie', 'calendar-days'],
                            ['ended_at', 'Zakończenie', 'calendar-clock'],
                            ['description', 'Opis', 'align-left'],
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
                                  aria-label={`Zaznacz wpis z ${dateLabel(log.started_at, true)} — ${log.author}`}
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
                      illustration="work"
                      title={
                        data.work_log.query || data.work_log.toolbar?.filter.active
                          ? 'Brak pasujących wpisów.'
                          : 'Brak wpisów w dzienniku pracy'
                      }
                      description={
                        data.work_log.query || data.work_log.toolbar?.filter.active
                          ? 'Zmień lub wyczyść filtry i wyszukiwanie.'
                          : 'Dodaj czas, aby zapisać pracę wykonaną nad tym zadaniem.'
                      }
                    />
                  )}
                  <LoadMore
                    loaded={data.work_log.results.length}
                    total={data.work_log.count}
                    hasMore={!!data.work_log.next}
                    loading={logLoading}
                    disabled={busy}
                    error={logError}
                    onLoad={() => void loadWorkLog()}
                    label="wpisy"
                  />
                </section>
                <section
                  id="task-members"
                  className="tasks-issue-content"
                  role="tabpanel"
                  aria-labelledby="task-tab-members"
                  hidden={tab !== 'members'}
                >
                  <Toolbar
                    className="workplace-edit-modal__team-toolbar app-toolbar--embedded"
                    role="group"
                    aria-label="Narzędzia udostępniania zadania"
                    listType="Członkowie"
                    listCount={shownMembers.length}
                    selectionCount={selectedMembers.length}
                    filters={
                      <>
                        <ToolbarChoiceFilter
                          label="Filtruj członków według roli"
                          field="Rola"
                          value={memberRole}
                          options={[
                            { value: '', label: 'Wszystkie role' },
                            ...memberRoles.map((label) => ({ value: label, label })),
                          ]}
                          onChange={(value) => {
                            setMemberRole(value);
                            setMemberSelected(new Set());
                          }}
                        />
                        <ToolbarChoiceSort
                          label="Sortowanie członków"
                          value={memberSort}
                          options={memberSortOptions}
                          onChange={setMemberSort}
                          defaultValue="default"
                        />
                      </>
                    }
                    search={
                      <label className="tasks-search-field">
                        <Icon name="search" />
                        <input
                          type="search"
                          aria-label="Szukaj członków"
                          placeholder="Szukaj członków"
                          value={memberQuery}
                          onChange={(event) => {
                            setMemberQuery(event.target.value);
                            setMemberSelected(new Set());
                          }}
                        />
                      </label>
                    }
                    selectionActions={
                      canManageSharing ? (
                        <div className="app-toolbar__selection">
                          <button
                            type="button"
                            className="tasks-filter-button"
                            aria-haspopup="dialog"
                            disabled={busy || !memberToEdit}
                            onClick={(event) => {
                              dialogReturnFocus.current = event.currentTarget;
                              setRoleMember(memberToEdit);
                            }}
                          >
                            <Icon name="pencil" />
                            Edytuj
                          </button>
                          <button
                            type="button"
                            className="tasks-filter-button"
                            aria-haspopup="dialog"
                            disabled={busy}
                            onClick={revokeTaskAccess}
                          >
                            <Icon name="trash-2" />
                            Usuń
                          </button>
                        </div>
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
                                title: 'Udostępnij zadanie',
                                schema: data.team.share_form,
                                action: 'share',
                                url: data.team_url,
                              },
                              event.currentTarget,
                            )
                          }
                        >
                          <Icon name="plus" />
                          <span>Udostępnij</span>
                        </button>
                      ) : null
                    }
                  />
                  {data.visibility === 'public' ? (
                    <p className="workplace-team__hint">
                      Zadanie publiczne dziedziczy dostęp z przestrzeni i zadania nadrzędnego. Aby
                      udostępniać wybranym osobom, ustaw widoczność „Prywatne” w edycji zadania.
                    </p>
                  ) : null}
                  {shownMembers.length ? (
                    <Members
                      members={shownMembers}
                      busy={busy || !canManageSharing}
                      changeableOnly
                      selection={{ selected: memberSelected, onChange: setMemberSelected }}
                    />
                  ) : (
                    <EmptyState
                      illustration="people"
                      title={
                        memberRole || memberSearch ? 'Brak pasujących członków.' : 'Brak członków.'
                      }
                      description={
                        memberRole || memberSearch
                          ? 'Zmień lub wyczyść filtry i wyszukiwanie.'
                          : 'Tutaj pojawią się osoby, którym przyznano dostęp bezpośrednio.'
                      }
                    />
                  )}
                </section>
                <section
                  id="task-history"
                  className="tasks-issue-content"
                  role="tabpanel"
                  aria-labelledby="task-tab-history"
                  tabIndex={0}
                  hidden={tab !== 'history'}
                >
                  <div className="tasks-issue-feed" tabIndex={0} aria-label="Historia zadania">
                    {data.history.length ? (
                      data.history.map((item) => <ActivityItem key={item.id} item={item} />)
                    ) : (
                      <p className="tasks-issue-empty-feed">Brak historii zmian w zadaniu.</p>
                    )}
                  </div>
                </section>
              </div>
            </main>
            <RightSidebarContent>
              <div className="work-task-sidebar">
                <aside className="tasks-issue-sidebar" aria-label="Szczegóły zadania">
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
                  <section className="tasks-issue-side-section" aria-label="Właściwości zadania">
                    <h2>Właściwości zadania</h2>
                    <Property label="Priorytet">
                      <Priority value={data.item.priority} label={data.item.priority_label} />
                      <span>{data.item.priority_label}</span>
                    </Property>
                    <Property label="Przypisane do">
                      {data.item.assignee ? (
                        <Avatar
                          data={data.item.assignee.avatar}
                          className="tasks-issue-mini-avatar"
                        />
                      ) : (
                        <Icon name="user-round" />
                      )}
                      <span>{data.item.assignee?.label ?? 'Brak osoby'}</span>
                    </Property>
                    <Property label="Typ zgłoszenia">
                      <ItemType item={data.item} />
                    </Property>
                    <Property label="Kategoria">{data.item.task_type_label || '—'}</Property>
                    <Property label="Grupa">{data.item.task_group_label || 'Brak grupy'}</Property>
                    <Property label="Tagi">
                      {data.tags.length ? (
                        <span className="work-task-tags">
                          {data.tags.map((tag) => (
                            <span key={tag}>{tag}</span>
                          ))}
                        </span>
                      ) : (
                        <>
                          <Icon name="tag" />
                          <span>Brak tagów</span>
                        </>
                      )}
                    </Property>
                  </section>
                  {data.planning_fields.length ? (
                    <section className="tasks-issue-side-section" aria-label="Pola dodatkowe">
                      <h2>Pola dodatkowe</h2>
                      {data.planning_fields.map((field) => (
                        <Property label={field.label} key={field.name}>
                          {field.value || '—'}
                        </Property>
                      ))}
                    </section>
                  ) : null}
                  <section className="tasks-issue-side-section" aria-label="Terminy zadania">
                    <h2>Terminy</h2>
                    <Property label="Data rozpoczęcia">
                      <DateValue value={data.item.start_at} empty="Brak daty" />
                    </Property>
                    <Property label="Termin zakończenia">
                      <DateValue value={data.item.due_at} empty="Brak terminu" />
                    </Property>
                    <Property label="Przypomnienie">
                      <DateValue value={data.reminder_at} empty="Brak przypomnienia" />
                    </Property>
                  </section>
                  <section className="tasks-issue-side-section" aria-label="Informacje o zadaniu">
                    <h2>Informacje</h2>
                    <Property label="Widoczność">
                      <Icon name={data.visibility === 'private' ? 'lock' : 'users'} />
                      <span>
                        {data.visibility === 'private'
                          ? 'Prywatne — wybrane osoby'
                          : 'Publiczne — dostęp odziedziczony'}
                      </span>
                    </Property>
                    <div className="tasks-issue-field">
                      <span className="tasks-issue-field-label">ID zadania</span>
                      <strong className="tasks-issue-code">
                        <span className="tasks-issue-code__value">{data.item.key}</span>
                        <span className="tasks-issue-code__actions">
                          <button
                            type="button"
                            className="tasks-issue-code__button"
                            aria-label="Kopiuj ID zadania"
                            onClick={() => {
                              void copyText(data.item.key)
                                .then(() =>
                                  window.showNotification?.('Skopiowano ID zadania.', 'success'),
                                )
                                .catch(() => setError('Nie udało się skopiować ID.'));
                            }}
                          >
                            <Icon name="copy" />
                          </button>
                        </span>
                      </strong>
                    </div>
                    <div className="tasks-issue-field">
                      <span className="tasks-issue-field-label">Utworzył</span>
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
                      <span className="tasks-issue-field-label">Utworzono</span>
                      <strong>{dateLabel(data.created_at, true)}</strong>
                    </div>
                    <div className="tasks-issue-field">
                      <span className="tasks-issue-field-label">Zamknięto</span>
                      <strong className="tasks-issue-muted">
                        {dateLabel(data.completion_date, true) || 'Nie zamknięto'}
                      </strong>
                    </div>
                  </section>
                </aside>
              </div>
            </RightSidebarContent>
          </div>
        </div>
      </div>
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
