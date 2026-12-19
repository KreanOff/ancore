import { t } from '../shared/i18n';
import { liveSearch, cancelSearch } from '../shared/liveSearch';
import { type FormEvent, type ReactNode, useRef, useState } from 'react';
import { FieldControl, type Field } from '../forms/FormDialog';
import { Avatar } from '../shared/Avatar';
import { DirectoryToolbar, ToolbarChoiceFilter } from '../shared/DirectoryToolbar';
import { Icon } from '../shared/Icon';
import { issueTypeIconStyle } from '../shared/issue-type-color';
import { navigate } from '../shared/page';
import { statusColorStyle } from '../shared/status-color';
import { TaskPriority } from '../shared/TaskPriority';
import {
  ToolbarChoiceSort,
  ToolbarFilterPanel,
  ToolbarQueryClear,
  ToolbarQueryValues,
} from '../shared/ToolbarQueryPanel';
import type { SearchData } from './types';

const icons: Record<string, string> = {
  space: 'layers',
  type: 'shapes',
  status: 'list',
  priority: 'flag',
  assignee: 'user-round',
  tag: 'tag',
};
type SearchChanges = Record<string, string | readonly string[]>;

function optionVisual(option: NonNullable<Field['choices']>[number]) {
  if (option.space_avatar)
    return <Avatar data={option.space_avatar} className="tasks-issue-mini-avatar" space />;
  if (option.avatar) return <Avatar data={option.avatar} className="tasks-issue-mini-avatar" />;
  if (option.priority)
    return (
      <span aria-hidden="true">
        <TaskPriority value={option.priority} />
      </span>
    );
  if (option.status_category)
    return (
      <span
        className={`status-indicator status-${option.status_category}`}
        style={statusColorStyle(option.status_color)}
        aria-hidden="true"
      />
    );
  if (option.type_color && option.icon)
    return (
      <span
        className="tasks-type-option"
        style={issueTypeIconStyle(option.type_color)}
        aria-hidden="true"
      >
        <Icon name={option.icon} />
      </span>
    );
  return null;
}

export function SearchToolbar({
  data,
  saveAction,
  selectionCount,
  onClearSelection,
  selectionReadOnly,
  creating,
  selectionActions,
  onChange = async (url) => {
    await navigate(url);
  },
  error,
}: {
  data: SearchData;
  saveAction: ReactNode;
  selectionCount: number;
  onClearSelection: () => void;
  selectionReadOnly: boolean;
  creating: boolean;
  selectionActions: ReactNode;
  onChange?: (url: string, trigger?: HTMLButtonElement) => Promise<void>;
  error?: string;
}) {
  const form = useRef<HTMLFormElement>(null);
  const desired = useRef<SearchChanges>();
  const [optimistic, setOptimistic] = useState<SearchChanges>({});
  const [fieldName, setFieldName] = useState('');
  const saved = data.saved_filter;
  const basic = !saved && data.basic_available;
  const fields = data.form.fields.filter((field) => !['q', 'sort'].includes(field.name));
  const field = fields.find((item) => item.name === fieldName) || fields[0];
  const query = data.form.fields.find((item) => item.name === 'q');
  const sort = data.form.fields.find((item) => item.name === 'sort');
  const defaultOrder = basic ? 'created_desc' : '';
  const order =
    String(optimistic.sort ?? (Array.isArray(sort?.value) ? sort.value[0] : sort?.value) ?? '') ||
    defaultOrder;
  const status = String(optimistic.result_status ?? data.result_status);
  const selected = (name: string) => {
    const value = optimistic[name] ?? fields.find((item) => item.name === name)?.value;
    return typeof value === 'string' ? (value ? [value] : []) : value || [];
  };
  const active = fields.filter((item) => selected(item.name).length > 0).length;

  function apply(changes: SearchChanges = {}, trigger?: HTMLButtonElement) {
    if (!form.current) return;
    cancelSearch(form.current);
    const updated = { ...desired.current, ...changes };
    const params = new URLSearchParams(
      Array.from(new FormData(form.current), ([key, value]): [string, string] => [
        key,
        String(value),
      ]),
    );
    for (const [key, values] of Object.entries(updated)) {
      params.delete(key);
      for (const value of typeof values === 'string' ? [values] : values)
        if (value) params.append(key, value);
    }
    desired.current = updated;
    setOptimistic(updated);
    async function refresh() {
      try {
        await onChange(data.search_url + '?' + params, trigger);
      } finally {
        if (desired.current === updated) {
          desired.current = undefined;
          setOptimistic({});
        }
      }
    }
    void refresh();
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    apply();
  }

  const action =
    !saved && data.can_save ? (
      <button
        type="button"
        className="tasks-filter-button app-action-pill app-action-primary"
        aria-haspopup="dialog"
        disabled={creating}
        onClick={(event) => apply({}, event.currentTarget)}
      >
        <Icon name="filter" />
        {t('Utwórz filtr')}
      </button>
    ) : (
      saveAction
    );
  return (
    <DirectoryToolbar
      {...liveSearch}
      onClearSelection={onClearSelection}
      selectionReadOnly={selectionReadOnly}
      singleSelectionOnly
      ref={form}
      className="task-filter-search app-toolbar--embedded"
      listType={t('Zadania')}
      listCount={data.pagination.count}
      selectionCount={selectionCount}
      selectionActions={selectionActions}
      switchOnSelection
      actions={
        !saved && !basic ? (
          <>
            <a className="tasks-filter-button" href={data.clear_url}>
              {t('Wyczyść filtry')}
            </a>
            {action}
          </>
        ) : (
          action
        )
      }
      action={data.search_url}
      onSubmit={search}
      filters={
        <>
          {saved && <span className="work-caption">{saved.visibility_label}</span>}
          {basic ? (
            <ToolbarFilterPanel
              label={t('Filtrowanie zadań')}
              activeCount={active}
              fields={fields.map(({ name, label }) => ({ key: name, label, icon: icons[name] }))}
              field={field?.name || ''}
              onField={setFieldName}
              footer={
                <ToolbarQueryClear
                  disabled={!active}
                  onClick={() => apply(Object.fromEntries(fields.map(({ name }) => [name, []])))}
                >
                  {t('Wyczyść wszystkie filtry')}
                </ToolbarQueryClear>
              }
            >
              {field?.choices ? (
                <ToolbarQueryValues
                  key={field.name}
                  label={field.label}
                  multiple
                  options={field.choices.map((option) => ({
                    ...option,
                    visual: optionVisual(option),
                    selected: selected(field.name).includes(option.value),
                  }))}
                  onSelect={(value) => {
                    const values = selected(field.name);
                    apply({
                      [field.name]: values.includes(value)
                        ? values.filter((item) => item !== value)
                        : [...values, value],
                    });
                  }}
                />
              ) : field ? (
                <div className="tasks-project-filter-control">
                  <label htmlFor={field.id}>{field.label}</label>
                  <FieldControl field={field} bare />
                  <button type="submit" className="btn-primary">
                    {t('Zastosuj')}
                  </button>
                </div>
              ) : null}
            </ToolbarFilterPanel>
          ) : (
            <ToolbarChoiceFilter
              label={t('Filtrowanie zadań')}
              field={t('Status zadania')}
              value={status}
              options={[['', t('Każdy status')], ...data.result_status_choices].map(
                ([value, label]) => ({ value, label }),
              )}
              onChange={(value) => apply({ result_status: value })}
            />
          )}
          <ToolbarChoiceSort
            label={t('Sortowanie zadań')}
            value={order}
            options={sort?.choices || []}
            defaultValue={defaultOrder}
            onChange={(value) => apply({ sort: value })}
          />
          {error ? (
            <p className="space-task-query__message" role="status">
              {error}
            </p>
          ) : null}
        </>
      }
      search={
        query ? (
          <label className="tasks-search-field tasks-project-search" htmlFor={query.id}>
            <Icon name="search" />
            <div className="app-toolbar__search-control">
              <FieldControl field={query} bare />
            </div>
          </label>
        ) : null
      }
    >
      {basic && <input type="hidden" name="basic" value="1" />}
      {!basic && !saved && <input type="hidden" name="refine" value="1" />}
      {((!basic && !saved) || (saved && data.changed)) && (
        <input type="hidden" name="jql" value={data.jql} />
      )}
      <input type="hidden" name="sort" value={order} />
      {!basic && status ? <input type="hidden" name="result_status" value={status} /> : null}
      {basic &&
        fields
          .filter((item) => item.choices)
          .flatMap(({ name }) =>
            selected(name).map((value) => (
              <input key={name + ':' + value} type="hidden" name={name} value={value} />
            )),
          )}
    </DirectoryToolbar>
  );
}
