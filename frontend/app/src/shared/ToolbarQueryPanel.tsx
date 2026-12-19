import { t, locale } from './i18n';
import { useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Dropdown } from './Dropdown';
import { Icon } from './Icon';

type ToolbarMenuProps = Omit<ComponentProps<typeof Dropdown>, 'trigger'>;

export function ToolbarFilter({
  active = false,
  activeCount = 0,
  triggerClassName = 'tasks-filter-button',
  ...props
}: ToolbarMenuProps & { active?: boolean; activeCount?: number }) {
  const count = activeCount || Number(active);
  return (
    <Dropdown
      role="dialog"
      layer={false}
      searchable={false}
      menuClass="tasks-project-query-panel"
      {...props}
      triggerProps={{ title: props.label, ...props.triggerProps }}
      triggerClassName={`${triggerClassName} space-task-query-trigger--compact${count > 0 ? ' is-active' : ''}`}
      trigger={
        <>
          <Icon name="list-filter" />
          <span>{t('Filtruj')}</span>
          {count > 0 ? (
            <span
              className="tasks-project-query-count"
              aria-label={t('Aktywne filtry: {count}', { count })}
            >
              {count}
            </span>
          ) : null}
          <Icon name="chevron-down" className="tasks-project-query-trigger__chevron" />
        </>
      }
    />
  );
}

export function ToolbarSort({
  current,
  active = false,
  triggerClassName = 'tasks-filter-button',
  ...props
}: ToolbarMenuProps & { current: string; active?: boolean }) {
  return (
    <Dropdown
      {...props}
      triggerProps={{ title: props.label, ...props.triggerProps }}
      triggerClassName={`${triggerClassName} space-task-query-trigger--compact${active ? ' is-active' : ''}`}
      trigger={
        <>
          <Icon name="arrow-up-down" />
          <span>{t('Sortuj')}</span>
          <span className="tasks-project-sort-current">{current}</span>
          {active ? (
            <span className="tasks-project-query-count" aria-label={t('Aktywne sortowanie')}>
              1
            </span>
          ) : null}
          <Icon name="chevron-down" className="tasks-project-query-trigger__chevron" />
        </>
      }
    />
  );
}

export interface ToolbarQueryField {
  key: string;
  label: string;
  icon?: string;
}

interface PanelProps {
  fields: readonly ToolbarQueryField[];
  field: string;
  onField: (key: string) => void;
  searchFields?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}

function ToolbarQuerySearch({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="tasks-project-query-search space-task-query__search">
      <Icon name="search" />
      <input
        type="search"
        placeholder={label}
        aria-label={label}
        value={value}
        autoComplete="off"
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.preventDefault();
        }}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function ToolbarQueryPanel({ fields, field, onField, searchFields, children, footer }: PanelProps) {
  const optionsId = useId();
  const fieldList = useRef<HTMLDivElement>(null);
  const options = useRef<HTMLDivElement>(null);
  const [detail, setDetail] = useState(false);
  const [search, setSearch] = useState('');
  const single = fields.length === 1;
  const selected = fields.find((item) => item.key === field) ?? (single ? fields[0] : undefined);
  const shown = fields.filter((item) => matches(item.label, search));

  return (
    <>
      <div className={`space-task-query__fields${single ? ' toolbar-query-fields--single' : ''}`}>
        {searchFields && !single ? (
          <ToolbarQuerySearch label={t('Szukaj pola')} value={search} onChange={setSearch} />
        ) : null}
        {single && selected ? (
          <div className="toolbar-query-field-label">
            <Icon name={selected.icon || 'list-filter'} />
            <strong>{selected.label}</strong>
          </div>
        ) : (
          <div className="tasks-project-filter-field-list" ref={fieldList}>
            {shown.map(({ key, label, icon }) => (
              <button
                key={key}
                type="button"
                aria-controls={optionsId}
                aria-pressed={selected?.key === key}
                aria-label={searchFields ? label : t('Filtr: {label}', { label })}
                onClick={() => {
                  onField(key);
                  setDetail(true);
                  requestAnimationFrame(() =>
                    options.current
                      ?.querySelector<HTMLElement>('input, [role="radio"], [role="checkbox"]')
                      ?.focus({ preventScroll: true }),
                  );
                }}
              >
                <span className="tasks-project-query-field-icon">
                  <Icon name={icon || (searchFields ? 'arrow-up-down' : 'list-filter')} />
                </span>
                <span>
                  <strong>{label}</strong>
                </span>
                <Icon name="chevron-right" />
              </button>
            ))}
            {!shown.length ? (
              <p className="tasks-project-filter-menu-empty">{t('Brak pasujących pól')}</p>
            ) : null}
          </div>
        )}
      </div>
      <div
        ref={options}
        id={optionsId}
        className="space-task-query__options"
        data-space-query-show-options={detail || single ? '' : undefined}
      >
        <header className="tasks-project-query-panel__header space-task-query__options-header">
          {!single ? (
            <button
              type="button"
              className="tasks-project-query-panel__back space-task-query__back"
              aria-label={t('Wróć do pól')}
              onClick={() => {
                setDetail(false);
                requestAnimationFrame(() =>
                  fieldList.current
                    ?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
                    ?.focus({ preventScroll: true }),
                );
              }}
            >
              <Icon name="arrow-left" />
            </button>
          ) : null}
          <strong>{selected?.label}</strong>
        </header>
        {children}
      </div>
      {footer ? <footer className="space-task-query__footer">{footer}</footer> : null}
    </>
  );
}

const matches = (label: string, search: string) =>
  label.toLocaleLowerCase(locale).includes(search.trim().toLocaleLowerCase(locale));

interface ValueOption {
  value: string;
  label: string;
  icon?: string;
  visual?: ReactNode;
  selected: boolean;
}

export function ToolbarQueryValues({
  label,
  options,
  onSelect,
  multiple = false,
  searchable = true,
}: {
  label: string;
  options: readonly ValueOption[];
  onSelect: (value: string) => void;
  multiple?: boolean;
  searchable?: boolean;
}) {
  const [search, setSearch] = useState('');
  const shown = options.filter((option) => matches(option.label, search));
  return (
    <>
      {searchable ? (
        <ToolbarQuerySearch label={t('Szukaj opcji')} value={search} onChange={setSearch} />
      ) : null}
      <div
        className="tasks-project-filter-choice-list"
        role={multiple ? 'group' : 'radiogroup'}
        aria-label={label}
      >
        {shown.map(({ value, label: option, icon, visual, selected }) => (
          <button
            type="button"
            key={value}
            role={multiple ? 'checkbox' : 'radio'}
            aria-checked={selected}
            className={`tasks-project-filter-choice${selected ? ' is-active' : ''}`}
            onClick={() => onSelect(value)}
          >
            <span className="space-task-query__indicator" aria-hidden="true" />
            <span>
              {visual || (icon ? <Icon name={icon} /> : null)}
              {option}
            </span>
          </button>
        ))}
        {!shown.length ? (
          <p className="tasks-project-filter-menu-empty" role="status">
            {t('Brak pasujących opcji')}
          </p>
        ) : null}
      </div>
    </>
  );
}

export function ToolbarQueryClear({
  onClick,
  disabled = false,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="tasks-project-query-panel__clear"
      aria-disabled={disabled}
      onClick={() => {
        if (!disabled) onClick();
      }}
    >
      {children}
    </button>
  );
}

export function ToolbarFilterPanel({
  label,
  activeCount,
  onOpen,
  layer = true,
  ...panel
}: PanelProps & { label: string; activeCount: number; onOpen?: () => void; layer?: boolean }) {
  const [opening, setOpening] = useState(0);
  return (
    <ToolbarFilter
      label={label}
      activeCount={activeCount}
      layer={layer}
      className="tasks-project-filter-builder"
      menuClass="tasks-project-query-panel tasks-project-filter-panel space-task-query space-task-filter"
      onOpen={() => {
        setOpening((value) => value + 1);
        onOpen?.();
      }}
    >
      <ToolbarQueryPanel key={opening} {...panel} />
    </ToolbarFilter>
  );
}

function ToolbarSortPanel({
  label,
  current,
  active,
  ...panel
}: PanelProps & { label: string; current: string; active: boolean }) {
  const [opening, setOpening] = useState(0);
  return (
    <ToolbarSort
      label={label}
      current={current}
      active={active}
      role="dialog"
      searchable={false}
      className="tasks-project-sort-builder"
      menuClass="tasks-project-query-panel space-task-query space-task-sort"
      onOpen={() => setOpening((value) => value + 1)}
    >
      <ToolbarQueryPanel key={opening} {...panel} searchFields />
    </ToolbarSort>
  );
}

const directions = [
  { value: 'asc', label: t('Rosnąco'), icon: 'arrow-up-narrow-wide' },
  { value: 'desc', label: t('Malejąco'), icon: 'arrow-down-wide-narrow' },
] as const;

export function ToolbarFieldSort({
  label,
  fields,
  field,
  direction,
  active,
  onChange,
  onReset,
}: {
  label: string;
  fields: readonly ToolbarQueryField[];
  field: string;
  direction: 'asc' | 'desc';
  active: boolean;
  onChange: (field: string, direction: 'asc' | 'desc') => void;
  onReset?: () => void;
}) {
  const current = fields.find((item) => item.key === field)?.label || t('Domyślnie');
  return (
    <ToolbarSortPanel
      label={
        field
          ? `${label}: ${current}, ${direction === 'asc' ? t('rosnąco') : t('malejąco')}`
          : `${label}: ${current}`
      }
      current={current}
      active={active}
      fields={fields}
      field={field}
      onField={(key) => {
        if (key !== field) onChange(key, direction);
      }}
      footer={
        onReset ? (
          <ToolbarQueryClear onClick={onReset} disabled={!active}>
            {t('Domyślnie')}
          </ToolbarQueryClear>
        ) : null
      }
    >
      {field ? (
        <ToolbarQueryValues
          label={t('Kierunek sortowania')}
          options={directions.map((option) => ({
            ...option,
            selected: direction === option.value,
          }))}
          onSelect={(value) => {
            const order = directions.find((option) => option.value === value)?.value;
            if (order && order !== direction) onChange(field, order);
          }}
          searchable={false}
        />
      ) : (
        <p className="tasks-project-filter-menu-empty">{t('Wybierz pole sortowania')}</p>
      )}
    </ToolbarSortPanel>
  );
}

const sortField = [{ key: 'order', label: t('Kolejność'), icon: 'arrow-up-down' }];

export function ToolbarChoiceSort({
  label,
  value,
  options,
  onChange,
  defaultValue,
}: {
  label: string;
  value: string;
  options: readonly Omit<ValueOption, 'selected'>[];
  onChange: (value: string) => void;
  defaultValue?: string;
}) {
  const current = options.find((option) => option.value === value)?.label || label;
  const active = value !== (defaultValue ?? options[0]?.value);
  return (
    <ToolbarSortPanel
      label={label + ': ' + current}
      current={current}
      active={active}
      fields={sortField}
      field="order"
      onField={() => {}}
      footer={
        defaultValue !== undefined ? (
          <ToolbarQueryClear onClick={() => onChange(defaultValue)} disabled={!active}>
            {t('Domyślnie')}
          </ToolbarQueryClear>
        ) : null
      }
    >
      <ToolbarQueryValues
        label={t('Kolejność')}
        options={options.map((option) => ({ ...option, selected: value === option.value }))}
        onSelect={(next) => {
          if (next !== value) onChange(next);
        }}
      />
    </ToolbarSortPanel>
  );
}
