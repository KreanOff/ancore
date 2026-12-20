import { t } from '../shared/i18n';
import { ToolbarSelectionActions } from '../shared/DirectoryToolbar';
import { Pagination } from '../shared/Pagination';
import { usePaginatedPage } from '../shared/usePaginatedPage';
import { PageHeader } from '../shared/PageHeader';
import { Dropdown } from '../shared/Dropdown';
import { FormDialog } from '../forms/FormDialog';
import { ForYouTaskRow } from '../dashboard/ForYouPage';
import { Icon } from '../shared/Icon';
import { EmptyState } from '../shared/EmptyState';
import { type PageProps, navigate } from '../shared/page';
import { StatusGroup } from '../shared/StatusGroup';
import { usePageActions } from '../shared/usePageActions';
import { useDirectorySelection } from '../shared/useDirectorySelection';
import type { SearchData } from './types';
import type { Item } from '../spaces/types';
import { SearchToolbar } from './SearchToolbar';

export default function SearchPage(props: PageProps) {
  const { initial, csrfToken } = props;
  const pager = usePaginatedPage<SearchData>(props);
  const { data } = pager;
  const initialForm = (initial.data as SearchData).form;
  const committedForm = pager.queryData?.form;
  const searchField = initialForm.fields.find((field) => field.name === 'q');
  // The text box keeps its draft while a query response updates the other criteria.
  const toolbarData = {
    ...data,
    form:
      committedForm && searchField
        ? {
            ...committedForm,
            fields: committedForm.fields.map((field) => (field.name === 'q' ? searchField : field)),
          }
        : (committedForm ?? initialForm),
  };
  const actions = usePageActions(
      { ...props, initial: { ...initial, url: pager.url || initial.url } },
      data.modal,
    ),
    saved = data.saved_filter;
  const filtered = !!(
    saved ||
    data.search_error ||
    data.result_status ||
    (!data.basic_available && data.jql) ||
    data.form.fields.some(
      ({ name, value }) => name !== 'sort' && (Array.isArray(value) ? value.length : value),
    )
  );
  const selection = useDirectorySelection(data.items, initial);
  const selected =
    selection.count === 1 && !initial.read_only
      ? data.items.find((item) => item.editable && selection.selected.has(item.id))
      : undefined;
  const saveAction =
    data.changed && saved?.query_editable && data.can_save ? (
      <button
        type="button"
        className="tasks-filter-button app-action-pill app-action-primary"
        disabled={actions.busy}
        onClick={() =>
          void actions.act(saved.url + 'save/', {
            jql: data.jql,
            revision: String(saved.revision),
          })
        }
      >
        {t('Zapisz')}
      </button>
    ) : null;
  const selectionActions = (
    <ToolbarSelectionActions
      edit={{
        'aria-haspopup': 'dialog',
        disabled: actions.busy || !selected?.edit_url,
        onClick: () => selected && void actions.open(selected.edit_url),
      }}
      remove={{
        'aria-haspopup': 'dialog',
        disabled: actions.busy || !selected?.url,
        onClick: () => {
          if (!selected) return;
          window.showConfirmModal({
            title: t('Usuń zadanie'),
            messageText: t('Usunąć zadanie „{name}” razem z jego podzadaniami?', {
              name: selected.title,
            }),
            confirmText: t('Usuń zadanie'),
            cancelText: t('Anuluj'),
            confirmClass: 'btn-danger',
            onConfirm: () => void actions.act(selected.url, { action: 'delete' }, data.list_url),
          });
        },
      }}
    />
  );
  const groups = new Map<string, Item[]>();
  for (const item of data.items) {
    const key = `${item.category}:${item.status_label}:${item.status_color || ''}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(item);
  }
  const ordered = [...groups.entries()].sort((a, b) => a[1][0].status_order - b[1][0].status_order);
  return (
    <div
      className="tasks-page tasks-list-page work-page task-filters-page"
      data-react-screen="filter-search"
    >
      <section className="tasks-workspace" aria-busy={actions.busy}>
        <PageHeader
          heading={
            <>
              <h1 className="tasks-topbar-title work-space-title">{initial.title}</h1>
              {data.changed ? <span className="work-caption">{t('Zmienione warunki')}</span> : null}
            </>
          }
          actions={
            saved?.editable ? (
              <Dropdown
                label={t('Opcje filtra: {name}', { name: saved.name })}
                className="documents-item-actions"
                triggerClassName="tasks-icon-button documents-icon-button"
                menuClass="tasks-section-menu documents-item-menu"
                role="group"
                searchable={false}
                trigger={<Icon name="ellipsis" />}
              >
                {(close) => (
                  <div className="documents-menu-actions">
                    <a className="tasks-project-menu-button" href={saved.edit_url} onClick={close}>
                      <Icon name="settings" />
                      <span>{t('Edytuj filtr')}</span>
                    </a>
                  </div>
                )}
              </Dropdown>
            ) : null
          }
        />
        <div
          ref={pager.resultsRef}
          className="work-content work-content--items work-content--tasks"
        >
          <SearchToolbar
            data={toolbarData}
            saveAction={saveAction}
            selectionCount={selection.count}
            onClearSelection={() => selection.toggleAll(false)}
            selectionReadOnly={selection.count === 1 && !selected}
            creating={actions.busy}
            selectionActions={selectionActions}
            onChange={async (url, trigger) => {
              const result = await pager.changeQuery(url);
              if (!result) return;
              selection.toggleAll(false);
              if (trigger && result.can_save && !result.search_error)
                await actions.open(result.save_as_url, trigger);
            }}
            error={pager.queryError}
          />
          {data.search_error ? (
            <div
              className="task-filter-query-error tasks-modal__errors"
              id="filter-query-error"
              role="alert"
            >
              {data.search_error}
            </div>
          ) : null}
          {actions.error ? (
            <div className="task-filter-query-error tasks-modal__errors" role="alert">
              {actions.error}
            </div>
          ) : null}
          <div
            className={`tasks-table-wrap tasks-board work-item-list ${data.items.length ? '' : 'tasks-board--empty'}`}
          >
            {ordered.length ? (
              ordered.map(([key, items]) => (
                <StatusGroup
                  key={key}
                  category={items[0].category}
                  color={items[0].status_color}
                  label={items[0].status_label}
                  count={items.length}
                >
                  <div className="tasks-issue-list">
                    {items.map((item) => (
                      <ForYouTaskRow
                        key={item.id}
                        selectable
                        selection={{
                          checked: selection.selected.has(item.id),
                          onChange: (checked) => selection.toggle(item.id, checked),
                        }}
                        row={{
                          title: item.title,
                          key: item.key,
                          url: item.url,
                          location: item.type_label,
                          icon: item.type_icon,
                          is_task: true,
                          status_label: item.status_label,
                          overdue: item.due_urgency === 'overdue',
                          due_at: item.due_at || undefined,
                          task: {
                            status: item.category,
                            priority: item.priority,
                            priority_label: item.priority_label,
                            type_label: item.type_label,
                            type_icon: item.type_icon,
                            type_color: item.type_color,
                            tags_count: item.tags_count,
                            attachments_count: item.attachments_count,
                            due_urgency: item.due_urgency,
                          },
                        }}
                      />
                    ))}
                  </div>
                </StatusGroup>
              ))
            ) : (
              <EmptyState
                illustration="tasks"
                showIllustration={!filtered}
                title={
                  data.search_error
                    ? t('Nie udało się zastosować warunków')
                    : filtered
                      ? t('Nie znaleziono zadań')
                      : t('Nie ma jeszcze zadań.')
                }
                description={
                  !filtered
                    ? t('Nowe zadania pojawią się tutaj po ich utworzeniu.')
                    : saved
                      ? t('Sprawdź warunki filtra i szukaną frazę.')
                      : data.basic_available
                        ? t('Zmień warunki lub wyczyść filtry, aby zobaczyć inne wyniki.')
                        : t('Wyczyść filtry, aby zobaczyć dostępne zadania.')
                }
              />
            )}
          </div>
          {data.pagination ? (
            <Pagination
              data={data.pagination}
              loading={pager.loading}
              error={pager.error}
              disabled={actions.busy}
              onChange={async (target) => {
                if (await pager.changePage(target)) selection.toggleAll(false);
              }}
            />
          ) : null}
        </div>
      </section>
      {actions.modal ? (
        <FormDialog
          data={actions.modal}
          returnFocus={actions.returnFocus}
          api={initial.api_url}
          csrfToken={csrfToken}
          onClose={actions.close}
          onSaved={navigate}
        />
      ) : null}
    </div>
  );
}
