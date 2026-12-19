import { locale, t } from '../shared/i18n';
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Avatar } from '../shared/Avatar';
import { Icon } from '../shared/Icon';
import { EmptyState } from '../shared/EmptyState';
import { LoadMore } from '../shared/LoadMore';
import {
  abortReadOnNavigation,
  type Page,
  type PageProps,
  navigate,
  pageRequest,
  setPageLocation,
} from '../shared/page';
import { errorMessage } from '../shared/api';
import { Resize, useTableWidths } from '../shared/table';
import { FormDialog, type FormDialogData } from '../forms/FormDialog';
import { dateLabel } from '../spaces/types';
import { SpaceHeader } from '../spaces/SpaceHeader';
import { ToolbarSelectionActions, Toolbar } from '../shared/DirectoryToolbar';
import {
  ToolbarChoiceSort,
  ToolbarFilterPanel,
  ToolbarQueryClear,
  ToolbarQueryValues,
} from '../shared/ToolbarQueryPanel';
import { usePageActions } from '../shared/usePageActions';
import type { Tag, TagsData } from './types';

const columns = [
  { key: 'select', label: t('Zaznaczenie'), icon: '', width: 40 },
  { key: 'tag_name', label: t('Nazwa tagu'), icon: 'tag', width: 192 },
  { key: 'tag_code', label: t('Klucz tagu'), icon: 'hash', width: 132 },
  { key: 'tag_type', label: t('Typ'), icon: 'shapes', width: 112 },
  { key: 'tag_visual', label: t('Kolor / ikona'), icon: 'palette', width: 156 },
  { key: 'priority', label: t('Priorytet'), icon: 'flag', width: 140 },
  { key: 'scope', label: t('Zakres'), icon: 'target', width: 124 },
  { key: 'owner', label: t('Właściciel'), icon: 'user-round', width: 160 },
  { key: 'status', label: 'Status', icon: 'circle-dot', width: 124 },
  { key: 'description', label: t('Opis'), icon: 'align-left', width: 180, grow: true },
  { key: 'usage_notes', label: t('Użycie'), icon: 'notebook-pen', width: 160 },
  { key: 'automation', label: t('Automatyka'), icon: 'workflow', width: 160 },
  { key: 'related_tags', label: t('Powiązane'), icon: 'tags', width: 152 },
  { key: 'task_count', label: t('Zadania'), icon: 'list-checks', width: 112 },
  { key: 'created_at', label: t('Data utworzenia'), icon: 'calendar-days', width: 176 },
];
// Retain the key used before the row actions and trailing spacer were removed.
const widthStorageColumns = [
  'select',
  'action',
  'info',
  'notes',
  ...columns.slice(1).map(({ key }) => key),
  'spacer',
];
const filters = [
  ['status', 'statuses', 'Status', 'circle-dot'],
  ['category', 'categories', t('Typ'), 'layers-3'],
  ['scope', 'scopes', t('Zakres'), 'target'],
  ['owner', 'owners', t('Właściciel'), 'circle-user-round'],
  ['priority', 'priorities', t('Priorytet'), 'chart-no-axes-column-increasing'],
] as const;
export default function TagsPage(props: PageProps) {
  const { initial, csrfToken } = props;
  const [data, setData] = useState(initial.data as TagsData),
    [selected, setSelected] = useState<Set<number>>(new Set()),
    [modal, setModal] = useState<FormDialogData | null>((initial.data as TagsData).modal),
    [query, setQuery] = useState(data.query),
    [pendingSort, setPendingSort] = useState<string>(),
    [loading, setLoading] = useState(false),
    [listError, setListError] = useState(''),
    [queryError, setQueryError] = useState(''),
    [notice, setNotice] = useState(''),
    [filterField, setFilterField] = useState<(typeof filters)[number][0]>('status');
  const currentUrl = useRef(initial.url),
    life = useRef(new AbortController()),
    listRequest = useRef<AbortController>(),
    pendingQuery = useRef<string>(),
    table = useRef<HTMLDivElement>(null),
    scroll = useRef<{ top: number; left: number } | null>(null);
  const currentProps = { ...props, initial: { ...initial, url: currentUrl.current } };
  const actions = usePageActions(currentProps);
  const returnFocus = useRef<HTMLElement | null>(null);
  const busy = loading || actions.busy,
    all = useRef<HTMLInputElement>(null),
    timer = useRef<ReturnType<typeof setTimeout>>();
  const sizing = useTableWidths(
    columns,
    location.pathname.startsWith('/workplaces/') ? 'workplaces' : 'tasks',
    widthStorageColumns,
  );
  useLayoutEffect(() => {
    if (all.current)
      all.current.indeterminate = selected.size > 0 && selected.size < data.tags.length;
  }, [selected, data.tags.length]);
  useLayoutEffect(() => {
    if (scroll.current && table.current) {
      table.current.scrollTop = scroll.current.top;
      table.current.scrollLeft = scroll.current.left;
      scroll.current = null;
    }
  }, [data]);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      life.current.abort();
      listRequest.current?.abort();
    },
    [],
  );
  useEffect(() => abortReadOnNavigation(() => listRequest.current), []);
  function change(values: Record<string, string>) {
    clearTimeout(timer.current);
    const url = new URL(pendingQuery.current || currentUrl.current, location.origin);
    url.searchParams.set('q', query);
    url.searchParams.delete('page');
    url.searchParams.delete('page_size');
    url.searchParams.delete('tags_limit');
    Object.entries(values).forEach(([key, value]) =>
      value ? url.searchParams.set(key, value) : url.searchParams.delete(key),
    );
    pendingQuery.current = url.pathname + url.search;
    setPendingSort(url.searchParams.get('sort') || 'name_asc');
    void loadTags(pendingQuery.current);
  }
  async function loadTags(target: string, more = false) {
    if (!target || (more && listRequest.current)) return;
    listRequest.current?.abort();
    const controller = new AbortController();
    listRequest.current = controller;
    setLoading(true);
    setListError('');
    if (!more) setQueryError('');
    try {
      const page = await pageRequest<Page>(initial.api_url, target, csrfToken, controller.signal);
      if (controller.signal.aborted || life.current.signal.aborted) return;
      const next = page.data as TagsData;
      if (page.type !== 'space-tags' || next.space.id !== data.space.id)
        throw new Error(t('Nie udało się wczytać tagów. Spróbuj ponownie.'));
      if (table.current)
        scroll.current = { top: table.current.scrollTop, left: table.current.scrollLeft };
      currentUrl.current = target;
      setPageLocation(currentUrl.current, !more);
      setData(next);
      const visible = new Set(next.tags.map((tag) => tag.id));
      setSelected((current) =>
        more ? new Set([...current].filter((id) => visible.has(id))) : new Set(),
      );
      setNotice(
        t('Wczytano {loaded_count} z {total_tags} tagów.', {
          loaded_count: next.window.loaded_count,
          total_tags: next.window.total_tags,
        }),
      );
    } catch (exception) {
      if (!controller.signal.aborted && !life.current.signal.aborted)
        (more ? setListError : setQueryError)(
          exception instanceof Error && exception.name === 'TimeoutError'
            ? t('Serwer nie odpowiedział na czas. Spróbuj ponownie.')
            : errorMessage(exception),
        );
    } finally {
      if (listRequest.current === controller) {
        listRequest.current = undefined;
        pendingQuery.current = undefined;
        if (!life.current.signal.aborted) {
          setPendingSort(undefined);
          setLoading(false);
        }
      }
    }
  }
  function edit(tag?: Tag) {
    if (!data.form || busy || listRequest.current) return;
    returnFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const form = {
      ...data.form,
      submit_label: tag ? t('Zapisz zmiany') : t('Utwórz tag'),
      fields: data.form.fields.map((field) => ({
        ...field,
        errors: [],
        value: tag
          ? ((tag[field.name as keyof Tag] as string | string[] | null) ?? field.value)
          : field.value,
        choices:
          field.name === 'related_tags' && tag
            ? field.choices?.filter((choice) => choice.value !== String(tag.id))
            : field.choices,
      })),
    };
    setModal({
      title: tag ? t('Edytuj tag') : t('Utwórz tag'),
      action: currentUrl.current,
      return_url: currentUrl.current,
      values: { action: tag ? 'edit_tag' : 'create_tag', tag_id: tag ? String(tag.id) : '' },
      form,
    });
  }
  function cell(tag: Tag, key: string): ReactNode {
    if (key === 'select')
      return (
        <input
          key="select"
          type="checkbox"
          className="tasks-row-checkbox tasks-directory-sheet__cell tasks-tag-sheet__cell"
          data-column="select"
          aria-label={t('Zaznacz tag {name}', { name: tag.name })}
          checked={selected.has(tag.id)}
          onChange={(event) =>
            setSelected((current) => {
              const next = new Set(current);
              if (event.target.checked) next.add(tag.id);
              else next.delete(tag.id);
              return next;
            })
          }
        />
      );
    if (key === 'tag_name') return tag.name;
    if (key === 'tag_code') return tag.code;
    if (key === 'tag_visual')
      return (
        <span
          className="tasks-project-value-badge tasks-project-value-badge--with-icon tasks-project-value-badge--tag-visual"
          style={{ '--tag-color': tag.color } as CSSProperties}
        >
          <Icon name={tag.icon} />
          <span>{tag.labels.icon}</span>
        </span>
      );
    if (key === 'priority')
      return (
        <span
          className={`tasks-project-value-badge tasks-project-value-badge--with-icon tasks-project-value-badge--priority-${tag.priority}`}
        >
          <span className={`tasks-row-priority priority-${tag.priority}`} aria-hidden="true">
            <Icon
              name={
                (
                  {
                    urgent: 'circle-alert',
                    high: 'arrow-up',
                    medium: 'equal',
                    low: 'arrow-down',
                  } as Record<string, string>
                )[tag.priority] || 'circle'
              }
            />
          </span>
          <span>{tag.labels.priority}</span>
        </span>
      );
    const field = key === 'tag_type' ? 'category' : key;
    if (['category', 'status', 'scope'].includes(field))
      return (
        <span
          className={`tasks-project-value-badge tasks-project-value-badge--tag-${field}-${tag[field as keyof Tag]}`}
        >
          {tag.labels[field]}
        </span>
      );
    if (key === 'owner')
      return (
        tag.owner_label || (
          <span className="tasks-project-sheet__muted">{t('Brak właściciela')}</span>
        )
      );
    if (key === 'description') return tag.description || t('Brak opisu');
    if (key === 'usage_notes') return tag.usage_notes || t('Brak opisu użycia');
    if (key === 'automation') return tag.automation_rules || t('Brak reguł');
    if (key === 'related_tags') return tag.related_label;
    if (key === 'task_count') return t('{task_count} zadań', { task_count: tag.task_count });
    if (key === 'created_at') return dateLabel(tag.created_at, true);
    return null;
  }
  const activeFilters = Object.values(data.filters).filter(Boolean).length;
  const [field, optionKey, fieldLabel] = filters.find(([key]) => key === filterField) ?? filters[0];
  const filterOptions = [{ value: '', label: t('Wszystko') }, ...data.filter_options[optionKey]];
  const selectedTag =
    selected.size === 1 ? data.tags.find((tag) => selected.has(tag.id)) : undefined;
  function removeTags() {
    if (!data.can_edit || busy || selected.size === 0) return;
    window.showConfirmModal({
      title: selectedTag ? t('Usuń tag') : t('Usuń tagi'),
      messageText: selectedTag
        ? t('Usunąć tag „{name}”? Zostanie odpięty od zadań.', { name: selectedTag.name })
        : t('Usunąć zaznaczone tagi ({size})? Zostaną odpięte od zadań.', { size: selected.size }),
      confirmText: selectedTag ? t('Usuń tag') : t('Usuń tagi'),
      cancelText: t('Anuluj'),
      onConfirm: () =>
        void actions.act(currentUrl.current, {
          action: 'delete_tag',
          tag_ids: [...selected].map(String),
        }),
    });
  }
  return (
    <div className="tasks-page tasks-list-page work-page" data-react-screen="space-tags">
      <section className="tasks-workspace" aria-busy={busy}>
        <SpaceHeader
          space={data.space}
          navigation={data.navigation}
          currentView="tags"
          heading={
            <>
              <Avatar space data={data.space.avatar} className="space-avatar--heading" />
              <h1 className="tasks-topbar-title work-space-title">{data.space.name}</h1>
            </>
          }
        />
        <Toolbar
          className="work-view-toolbar"
          listType={t('Tagi')}
          listCount={data.window.total_tags}
          selectionCount={selected.size}
          onClearSelection={() => setSelected(new Set())}
          selectionReadOnly={!data.can_edit}
          actions={
            data.can_edit ? (
              <button
                type="button"
                className="tasks-filter-button app-action-pill app-action-primary"
                aria-haspopup="dialog"
                disabled={busy}
                onClick={() => edit()}
              >
                <Icon name="plus" />
                {t('Utwórz tag')}
              </button>
            ) : null
          }
          selectionActions={
            <ToolbarSelectionActions
              edit={{
                disabled: !data.can_edit || !selectedTag || busy,
                onClick: () => edit(selectedTag),
              }}
              remove={{ disabled: !data.can_edit || !selected.size || busy, onClick: removeTags }}
            />
          }
          search={
            <form
              className="tasks-search-field work-view-toolbar-search"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                change({});
              }}
            >
              <Icon name="search" />
              <input
                type="search"
                value={query}
                maxLength={120}
                placeholder={t('Szukaj tagów')}
                aria-label={t('Szukaj tagów')}
                autoComplete="off"
                onChange={(event) => {
                  const value = event.target.value;
                  setQuery(value);
                  clearTimeout(timer.current);
                  timer.current = setTimeout(() => change({ q: value }), 300);
                }}
              />
            </form>
          }
          filters={
            <>
              <ToolbarFilterPanel
                label={t('Filtrowanie tagów')}
                activeCount={activeFilters}
                fields={filters.map(([key, , label, icon]) => ({ key, label, icon }))}
                field={field}
                onField={(key) => {
                  const next = filters.find(([name]) => name === key);
                  if (next) setFilterField(next[0]);
                }}
                footer={
                  <ToolbarQueryClear
                    disabled={!activeFilters}
                    onClick={() => change(Object.fromEntries(filters.map(([key]) => [key, ''])))}
                  >
                    {t('Wyczyść wszystkie filtry')}
                  </ToolbarQueryClear>
                }
              >
                <ToolbarQueryValues
                  key={field}
                  label={fieldLabel}
                  options={filterOptions.map((option) => ({
                    ...option,
                    selected: option.value === (data.filters[field] || ''),
                  }))}
                  onSelect={(value) => change({ [field]: value })}
                />
              </ToolbarFilterPanel>
              <ToolbarChoiceSort
                label={t('Sortowanie tagów')}
                value={pendingSort ?? data.sort}
                options={data.sort_options}
                defaultValue="name_asc"
                onChange={(sort) => change({ sort })}
              />
            </>
          }
        />
        {actions.error || queryError ? (
          <p className="work-alert" role="alert">
            {actions.error || queryError}
          </p>
        ) : null}
        <div className="u-sr-only" role="status" aria-live="polite">
          {notice}
        </div>
        <div className="work-content work-content--tasks">
          <div
            ref={table}
            data-wide-tag-name={sizing.widths.tag_name > 320 || undefined}
            className={`tasks-table-wrap tasks-board tasks-directory-board tasks-directory-sheet tasks-tag-sheet tasks-spreadsheet-sheet tasks-directory-menu-sheet app-data-table ${data.tags.length ? '' : 'tasks-tag-board--empty'}`}
            style={sizing.style}
          >
            <section
              className="tasks-issue-group tasks-directory-group"
              role="table"
              aria-label={t('Lista tagów')}
            >
              {data.tags.length ? (
                <div
                  className="tasks-directory-header tasks-directory-sheet__header tasks-tag-sheet__header app-table-header"
                  role="row"
                >
                  {columns.map((column) => (
                    <span
                      key={column.key}
                      className={`tasks-directory-sheet__cell tasks-tag-sheet__cell ${column.key === 'select' ? 'tasks-directory-header-select' : ''}`}
                      data-column={column.key}
                      role="columnheader"
                    >
                      {column.key === 'select' ? (
                        <input
                          ref={all}
                          type="checkbox"
                          className="tasks-row-checkbox"
                          aria-label={t('Zaznacz wszystkie tagi')}
                          checked={selected.size === data.tags.length}
                          onChange={(event) =>
                            setSelected(
                              event.target.checked
                                ? new Set(data.tags.map((tag) => tag.id))
                                : new Set(),
                            )
                          }
                        />
                      ) : (
                        <>
                          {column.label.toLocaleUpperCase(locale)}
                          <Icon name={column.icon} />
                          <Resize
                            column={column}
                            width={sizing.widths[column.key] || column.width}
                            resize={sizing.resize}
                          />
                        </>
                      )}
                    </span>
                  ))}
                </div>
              ) : null}
              <div
                className="tasks-issue-list tasks-section-list tasks-directory-list tasks-tag-list"
                role="rowgroup"
              >
                {data.tags.map((tag) => (
                  <article
                    key={tag.id}
                    className={`tasks-issue-row tasks-section-row tasks-all-groups-row tasks-directory-row tasks-directory-sheet__row tasks-tag-sheet__row app-table-row ${selected.has(tag.id) ? 'checked' : ''}`}
                    role="row"
                  >
                    {columns.map((column) => {
                      const value = cell(tag, column.key);
                      if (column.key === 'select') return value;
                      return (
                        <span
                          key={column.key}
                          className={`tasks-directory-sheet__cell tasks-tag-sheet__cell ${column.key === 'tag_name' ? 'tasks-directory-name tasks-row-title' : column.key === 'tag_visual' ? 'tasks-tag-sheet__visual' : ['description', 'usage_notes', 'automation', 'related_tags'].includes(column.key) ? 'tasks-tag-sheet__description' : ''}`}
                          data-column={column.key}
                          role="cell"
                          title={typeof value === 'string' ? value : undefined}
                        >
                          {value}
                        </span>
                      );
                    })}
                  </article>
                ))}
                {!data.tags.length ? (
                  <EmptyState
                    showIllustration={!data.query && !activeFilters}
                    className="tasks-tag-empty-state"
                    illustration="tasks"
                    title={
                      data.query || activeFilters
                        ? t('Nie znaleziono tagów.')
                        : t('Nie ma jeszcze tagów.')
                    }
                    description={
                      data.query || activeFilters
                        ? t('Zmień lub wyczyść filtry, aby zobaczyć inne wyniki.')
                        : data.can_edit
                          ? t('Utwórz pierwszy tag, aby łatwiej porządkować zadania.')
                          : t('Tutaj pojawią się tagi dostępne w tej przestrzeni.')
                    }
                  />
                ) : null}
              </div>
            </section>
            <LoadMore
              loaded={data.window.loaded_count}
              total={data.window.total_tags}
              hasMore={!!data.window.more_url}
              loading={loading}
              error={listError}
              onLoad={() => void loadTags(data.window.more_url, true)}
              label={t('Tagi')}
              loadingLabel={t('Wczytywanie tagów')}
              completeLabel={t('Wszystkie tagi')}
              announceCount={false}
            />
          </div>
        </div>
      </section>
      {modal ? (
        <FormDialog
          data={modal}
          api={initial.api_url}
          csrfToken={csrfToken}
          returnFocus={returnFocus.current}
          onClose={() => setModal(null)}
          onSaved={navigate}
        />
      ) : null}
    </div>
  );
}
