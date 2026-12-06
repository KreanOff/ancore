import { useState } from 'react';
import { Dropdown } from '../shared/Dropdown';
import { Icon } from '../shared/Icon';
import {
  ToolbarFieldSort,
  ToolbarFilterPanel,
  ToolbarQueryClear,
  ToolbarQueryValues,
} from '../shared/ToolbarQueryPanel';
import type { DirectoryData, Filter } from './types';

type ChangeQuery = (values: Record<string, string>) => void;

function TextFilter({
  field,
  operators,
  change,
}: {
  field: Filter;
  operators: DirectoryData['operators'];
  change: ChangeQuery;
}) {
  const [value, setValue] = useState(field.value);
  const [operator, setOperator] = useState(field.operator || 'contains');
  return (
    <form
      className="tasks-project-filter-detail__body"
      onSubmit={(event) => {
        event.preventDefault();
        change({ [field.param]: value, [field.operator_param]: operator });
      }}
    >
      <div className="tasks-project-filter-control">
        <span>Warunek</span>
        <Dropdown
          label="Warunek"
          className="tasks-project-text-operator"
          layer={false}
          role="group"
          triggerClassName="tasks-project-text-operator__toggle"
          menuClass="tasks-project-text-operator__menu"
          trigger={
            <>
              <span>{operators.find((item) => item.value === operator)?.label}</span>
              <Icon name="chevron-down" />
            </>
          }
        >
          {(close) =>
            operators.map((item) => (
              <button
                type="button"
                key={item.value}
                role="option"
                aria-selected={operator === item.value}
                className={`tasks-project-text-operator__option${operator === item.value ? ' is-active' : ''}`}
                onClick={() => {
                  setOperator(item.value);
                  close();
                }}
              >
                <span>{item.label}</span>
                <Icon name="check" />
              </button>
            ))
          }
        </Dropdown>
      </div>
      <label
        className="tasks-project-filter-control"
        hidden={operator === 'is_empty' || operator === 'is_not_empty'}
      >
        <span>Wartość</span>
        <input
          className="form-input"
          aria-label={`Wartość: ${field.label}`}
          value={value}
          maxLength={255}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      <div className="tasks-project-filter-detail__actions">
        <button
          type="button"
          className="tasks-project-filter-detail__clear"
          onClick={() => {
            setValue('');
            setOperator('contains');
            change({ [field.param]: '', [field.operator_param]: '' });
          }}
        >
          Wyczyść
        </button>
        <button type="submit" className="btn-primary tasks-project-filter-detail__apply">
          Zastosuj
        </button>
      </div>
    </form>
  );
}

export default function Filters({
  data,
  pendingSort,
  change,
}: {
  data: DirectoryData;
  pendingSort?: string;
  change: ChangeQuery;
}) {
  const [selectedField, setSelectedField] = useState('');
  const active = data.filters.filter((filter) => filter.active);
  const field =
    data.filters.find((filter) => filter.param === selectedField) ?? active[0] ?? data.filters[0];
  const kind = data.office ? 'dokumentów' : data.libraries ? 'dysków' : 'plików';
  const defaultSort = data.libraries ? 'name_asc' : 'updated_desc';
  const sort = (pendingSort ?? data.sort) || defaultSort;
  const sortSeparator = sort.lastIndexOf('_');
  const sortField = sortSeparator >= 0 ? sort.slice(0, sortSeparator) : data.sort_field;
  const direction = sort.endsWith('_asc') ? 'asc' : 'desc';

  function clear(field: Filter) {
    change({ [field.param]: '', ...(field.operator_param ? { [field.operator_param]: '' } : {}) });
  }

  return (
    <>
      <ToolbarFilterPanel
        label={`Filtrowanie ${kind}`}
        activeCount={active.length}
        fields={data.filters.map(({ param, label, icon }) => ({ key: param, label, icon }))}
        field={field?.param || ''}
        onField={setSelectedField}
        onOpen={() => setSelectedField('')}
        searchFields
        footer={
          <ToolbarQueryClear
            disabled={!active.length}
            onClick={() =>
              change(Object.fromEntries(Object.keys(data.filter_params).map((key) => [key, ''])))
            }
          >
            Wyczyść wszystkie filtry
          </ToolbarQueryClear>
        }
      >
        {field?.kind === 'text' ? (
          <TextFilter
            key={JSON.stringify([field.param, field.value, field.operator])}
            field={field}
            operators={data.operators}
            change={change}
          />
        ) : field ? (
          <ToolbarQueryValues
            key={field.param}
            label={field.label}
            options={[{ value: '', label: 'Dowolna wartość' }, ...(field.options || [])].map(
              (option) => ({ ...option, selected: option.value === field.value }),
            )}
            onSelect={(value) => change({ [field.param]: value })}
            searchable={field.searchable || false}
          />
        ) : null}
      </ToolbarFilterPanel>
      <ToolbarFieldSort
        label="Sortowanie"
        fields={data.sort_fields.map(({ value, label, icon }) => ({ key: value, label, icon }))}
        field={sortField}
        direction={direction}
        active={sort !== defaultSort}
        onChange={(key, direction) => change({ sort: `${key}_${direction}` })}
        onReset={() => change({ sort: '' })}
      />
      {active.map((field) => (
        <button
          key={field.param}
          type="button"
          className="tasks-project-active-filter"
          title={`Usuń filtr ${field.label}`}
          aria-label={`Usuń filtr ${field.label}`}
          onClick={() => clear(field)}
        >
          <Icon name={field.icon} />
          <span>
            <strong>{field.label}:</strong> {field.value_label}
          </span>
          <Icon name="x" />
        </button>
      ))}
    </>
  );
}
