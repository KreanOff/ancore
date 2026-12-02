import { forwardRef, useId, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { FieldControl, type Field } from '../forms/FormDialog';
import { Icon } from '../shared/Icon';
import { Select } from '../shared/Select';
import type { FilterRule, RuleField } from './types';

const joins: [FilterRule['join'], string][] = [
  ['AND', 'I'],
  ['OR', 'LUB'],
];

const operatorLabels: Record<string, string> = {
  '=': 'Jest',
  '!=': 'Nie jest',
  '~': 'Zawiera',
  '!~': 'Nie zawiera',
  IN: 'Jest jednym z',
  'NOT IN': 'Nie jest żadnym z',
  'IS EMPTY': 'Jest puste',
  'IS NOT EMPTY': 'Nie jest puste',
  '<': 'Przed',
  '<=': 'Najpóźniej',
  '>': 'Po',
  '>=': 'Najwcześniej',
};

const noValue = (operator: string) => operator.startsWith('IS ');
const multipleValues = (operator: string) => operator.endsWith('IN');
const blankRule: FilterRule = { join: 'AND', field: '', operator: '', values: [], functions: [] };

export function ruleQuery(expression: string, order: string) {
  if (order === 'created_desc') return expression;
  const [field, direction] = order.split('_');
  return [expression, `ORDER BY ${field} ${direction.toUpperCase()}`].filter(Boolean).join(' ');
}

function serializeRule(rule: FilterRule) {
  const condition = `${rule.field} ${rule.operator}`;
  if (noValue(rule.operator)) return condition;
  const values = rule.values.map((value, index) =>
    rule.functions[index] ? value : JSON.stringify(value),
  );
  return `${condition} ${multipleValues(rule.operator) ? `(${values.join(', ')})` : values[0]}`;
}

function encodeChoice(value: string, isFunction = false) {
  return JSON.stringify([value, isFunction]);
}

type DraftRule = FilterRule & { id: number };

function readOperands(form: FormData, rule: DraftRule, field: RuleField) {
  if (noValue(rule.operator)) return [];
  return form
    .getAll(`rule-value-${rule.id}`)
    .map(String)
    .filter((value) => value !== '' || (field.kind !== 'choice' && rule.values[0] === ''))
    .map((value): [string, boolean] =>
      field.kind === 'choice'
        ? (JSON.parse(value) as [string, boolean])
        : [value, field.kind === 'date' && value === 'startOfDay()'],
    );
}

export interface RuleBuilderHandle {
  readExpression: (values: FormData) => string | null;
}

export const RuleBuilder = forwardRef<
  RuleBuilderHandle,
  {
    rules: FilterRule[];
    fields: RuleField[];
    onDraftChange?: () => void;
  }
>(function RuleBuilder({ rules, fields, onDraftChange }, ref) {
  const [draft, setDraft] = useState<DraftRule[]>(() =>
    (rules.length ? rules : [blankRule]).map((rule, id) => ({ ...rule, id })),
  );
  const [error, setError] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const nextId = useRef(draft.length);
  const fieldOptions = useMemo<[string, string][]>(
    () => [
      ['', 'Wybierz pole'],
      ...fields.map(({ name, label }): [string, string] => [name, label]),
    ],
    [fields],
  );
  const connectors = new Set(draft.slice(1).map(({ join }) => join));

  function focusRow(id: number, slot: 'field' | 'value') {
    requestAnimationFrame(() => {
      const target = root.current?.querySelector(
        `[data-rule-id="${id}"] .task-filter-rule__${slot}`,
      );
      target
        ?.querySelector<HTMLElement>('button, input, select:not(.ancore-custom-select__source)')
        ?.focus();
    });
  }

  function addRow() {
    const id = nextId.current++;
    setDraft((previous) => [...previous, { ...blankRule, id }]);
    setError('');
    onDraftChange?.();
    focusRow(id, 'field');
  }

  function removeRow(index: number) {
    const remaining = draft.filter((_, position) => position !== index);
    const next = remaining.length ? remaining : [{ ...blankRule, id: nextId.current++ }];
    setDraft(next);
    setError('');
    onDraftChange?.();
    focusRow(next[Math.min(index, next.length - 1)].id, 'field');
  }

  function update(rule: DraftRule, changes: Partial<FilterRule>) {
    setDraft((previous) =>
      previous.map((row) => (row.id === rule.id ? { ...row, ...changes } : row)),
    );
    setError('');
    onDraftChange?.();
  }

  function changeOperator(rule: DraftRule, field: RuleField, operator: string) {
    const form = root.current?.closest('form');
    if (!form || noValue(rule.operator)) {
      update(rule, { operator });
      return;
    }
    const operands = readOperands(new FormData(form), rule, field);
    update(rule, {
      operator,
      values: operands.map(([value]) => value),
      functions: operands.map(([, isFunction]) => isFunction),
    });
  }

  function readExpression(values: FormData) {
    const conditions = [];
    for (const [index, row] of draft.entries()) {
      if (!row.field) {
        if (draft.length === 1) break;
        setError(`Wybierz pole w warunku ${index + 1}.`);
        focusRow(row.id, 'field');
        return null;
      }
      const field = fields.find(({ name }) => name === row.field)!;
      const operands = readOperands(values, row, field);
      if (!noValue(row.operator) && !operands.length) {
        setError(`Podaj wartość w warunku ${index + 1}.`);
        focusRow(row.id, 'value');
        return null;
      }
      const clause = serializeRule({
        ...row,
        values: operands.map(([value]) => value),
        functions: operands.map(([, isFunction]) => isFunction),
      });
      conditions.push(index ? `${row.join} ${clause}` : clause);
    }
    return conditions.join(' ');
  }

  useImperativeHandle(ref, () => ({ readExpression }));

  return (
    <div
      ref={root}
      className="task-filter-rules"
      onKeyDown={(event) => {
        if (
          event.key === 'Enter' &&
          (event.target as HTMLElement).matches('[data-ancore-custom-select-search-input]')
        ) {
          event.preventDefault();
        }
      }}
    >
      <div className="task-filter-rule-list">
        {draft.map((rule, index) => {
          const field = fields.find(({ name }) => name === rule.field);
          return (
            <div
              key={rule.id}
              data-rule-id={rule.id}
              className="task-filter-rule"
              role="group"
              aria-label={`Warunek ${index + 1}`}
            >
              <div className="task-filter-rule__join">
                {index > 0 ? (
                  <Select
                    hideLabel
                    label="Połączenie warunków"
                    value={rule.join}
                    options={joins}
                    onChange={(value) => update(rule, { join: value === 'OR' ? 'OR' : 'AND' })}
                  />
                ) : null}
              </div>
              <div className="task-filter-rule__field">
                <Select
                  hideLabel
                  label="Pole"
                  value={rule.field}
                  options={fieldOptions}
                  onChange={(value) =>
                    update(rule, {
                      field: value,
                      operator: fields.find(({ name }) => name === value)?.operators[0] || '',
                      values: [],
                      functions: [],
                    })
                  }
                />
              </div>
              <div className="task-filter-rule__operator">
                <RuleOperator
                  field={field}
                  value={rule.operator}
                  onChange={(operator) => field && changeOperator(rule, field, operator)}
                />
              </div>
              <div className="task-filter-rule__value">
                {field && !noValue(rule.operator) ? (
                  <RuleValue key={field.name} rule={rule} field={field} />
                ) : (
                  !field && (
                    <input
                      className="form-input"
                      placeholder="Wartość"
                      aria-label="Wartość"
                      disabled
                    />
                  )
                )}
              </div>
              <button
                type="button"
                className="task-filter-rule__remove btn btn-ghost app-action-pill"
                onClick={() => removeRow(index)}
                aria-label={`Usuń warunek ${index + 1}`}
                title="Usuń warunek"
                disabled={draft.length === 1 && !rule.field}
              >
                <Icon name="x" />
              </button>
            </div>
          );
        })}
        {connectors.size > 1 ? (
          <p className="work-caption task-filter-rules__hint">„I” ma pierwszeństwo przed „LUB”.</p>
        ) : null}
        {error ? (
          <div className="tasks-modal__errors" role="alert">
            {error}
          </div>
        ) : null}
      </div>
      <footer className="task-filter-rules__footer">
        <button className="btn btn-secondary app-action-pill" type="button" onClick={addRow}>
          <Icon name="plus" />
          Dodaj warunek
        </button>
        <button
          className="btn btn-ghost app-action-pill"
          type="button"
          disabled={draft.length === 1 && !draft[0].field}
          onClick={() => {
            const id = nextId.current++;
            setDraft([{ ...blankRule, id }]);
            setError('');
            onDraftChange?.();
            focusRow(id, 'field');
          }}
        >
          Wyczyść
        </button>
      </footer>
    </div>
  );
});

function RuleOperator({
  field,
  value,
  onChange,
}: {
  field?: RuleField;
  value: string;
  onChange: (value: string) => void;
}) {
  const options = useMemo<[string, string][]>(
    () =>
      field
        ? field.operators.map((operator) => [operator, operatorLabels[operator]])
        : [['', 'Wybierz operator']],
    [field],
  );
  return (
    <Select
      hideLabel
      label="Operator"
      value={value}
      options={options}
      onChange={onChange}
      disabled={!field}
    />
  );
}

function RuleValue({ rule, field }: { rule: DraftRule; field: RuleField }) {
  if (field.kind === 'choice') {
    return (
      <ChoiceValue
        name={`rule-value-${rule.id}`}
        multiple={multipleValues(rule.operator)}
        values={rule.values}
        functions={rule.functions}
        field={field}
      />
    );
  }
  return (
    <input
      className="form-input"
      name={`rule-value-${rule.id}`}
      aria-label="Wartość"
      defaultValue={rule.values[0] || ''}
      placeholder={field.kind === 'date' ? 'RRRR-MM-DD lub -7d' : 'Wpisz wartość'}
    />
  );
}

function ChoiceValue({
  field,
  name,
  multiple,
  values,
  functions,
}: {
  field: RuleField;
  name: string;
  multiple: boolean;
  values: string[];
  functions: boolean[];
}) {
  const id = useId();
  const control = useMemo<Field>(() => {
    const selected = values.map((value, index) => encodeChoice(value, functions[index]));
    const choices = field.choices.map((choice) => ({
      ...choice,
      value: encodeChoice(choice.value, choice.function),
    }));
    const known = new Set(choices.map(({ value }) => value));
    selected.forEach((value, index) => {
      if (!known.has(value)) choices.push({ value, label: values[index] });
    });
    if (!multiple) choices.unshift({ value: '', label: 'Wybierz wartość' });
    return {
      id,
      name,
      label: 'Wartość',
      type: 'select',
      multiple,
      value: multiple ? selected : selected[0] || '',
      disabled: false,
      hidden: false,
      required: false,
      checked: false,
      help_text: '',
      errors: [],
      attrs: { 'data-ancore-custom-select-empty-label': 'Wybierz wartości' },
      choices,
    };
  }, [field, id, name, multiple, values, functions]);
  return <FieldControl field={control} bare inline />;
}
