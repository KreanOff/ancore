import { t } from '../shared/i18n';
import { ToolbarSelectionActions } from '../shared/DirectoryToolbar';
import { useState, type CSSProperties } from 'react';
import { LocalDirectoryTable } from '../shared/LocalDirectoryTable';
import type { Field } from '../forms/FormDialog';
import { Icon } from '../shared/Icon';
import { issueTypeBadgeStyle } from '../shared/issue-type-color';
import { statusColorStyle } from '../shared/status-color';
import type { ConfigurationGroup } from './ConfigurationPage';
import { configurationFieldName as fieldName } from './configuration-form';
import { configurationBadgeClass, configurationColor } from './configuration-appearance';

const columnIcons: Record<string, string> = {
  key: 'hash',
  label: 'align-left',
  description: 'file-text',
  category: 'list-checks',
  transitions: 'workflow',
  flow_stage: 'workflow',
  wip_limit: 'gauge',
  policy: 'file-text',
  type: 'list-ordered',
  required: 'check',
};
const labels = {
  types: {
    add: t('Dodaj typ'),
    empty: t('Brak typów zgłoszeń.'),
    description: t('Typy pozwalają odróżniać zgłoszenia o różnym przeznaczeniu.'),
  },
  statuses: {
    add: t('Dodaj stan'),
    empty: t('Brak stanów.'),
    description: t('Stany pokazują, na jakim etapie znajduje się zadanie.'),
  },
  fields: {
    add: t('Dodaj pole'),
    empty: t('Brak pól dodatkowych.'),
    description: t('Pola dodatkowe pozwalają zapisywać informacje potrzebne w tej przestrzeni.'),
  },
  categories: {
    add: t('Dodaj kategorię'),
    empty: t('Brak kategorii.'),
    description: t('Kategorie porządkują zadania według ich tematu.'),
  },
  groups: {
    add: t('Dodaj grupę'),
    empty: t('Brak grup.'),
    description: t('Grupy pomagają powiązać zadania ze wspólnym obszarem pracy.'),
  },
};

function displayValue(field: Field) {
  if (field.type === 'checkbox') return field.checked ? t('Tak') : t('Nie');
  const values = Array.isArray(field.value) ? field.value : [field.value];
  return (
    values
      .filter((value) => value !== null && value !== '')
      .map((value) => field.choices?.find((choice) => choice.value === value)?.label || value)
      .join(', ') || '—'
  );
}

export default function ConfigurationTable({
  group,
  pending,
  onAdd,
  onEdit,
  onRemove,
  onMove,
  actions,
}: {
  group: ConfigurationGroup;
  pending: boolean;
  onAdd: () => void;
  onEdit: (index: number) => void;
  onRemove: (indices: number[]) => void;
  onMove?: (index: number, direction: -1 | 1) => void;
  actions?: {
    dirty: boolean;
    saveDisabled?: boolean;
    cancelDisabled?: boolean;
    onSave: () => void;
    onCancel: () => void;
  };
}) {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const rows = group.forms.flatMap((schema, index) => {
    const fields = Object.fromEntries(schema.fields.map((field) => [fieldName(field), field]));
    const key = String(fields.key?.value || '');
    return key && !fields.DELETE?.checked ? [{ index, fields, key }] : [];
  });
  const columns =
    group.forms[0]?.fields.filter(
      (field) => !field.hidden && !['DELETE', 'icon', 'color'].includes(fieldName(field)),
    ) || [];
  if (['types', 'categories', 'groups'].includes(group.key)) {
    const order = ['key', 'label', 'description'];
    columns.sort((left, right) => order.indexOf(fieldName(left)) - order.indexOf(fieldName(right)));
  }
  const copy = labels[group.key];
  const isIssueType = group.key === 'types';
  const isStatus = group.key === 'statuses';
  const badgeClass = isIssueType
    ? 'tasks-issue-type'
    : isStatus
      ? 'tasks-status-badge'
      : configurationBadgeClass;
  const maxForms = group.management.fields.find((field) => field.name.endsWith('-MAX_NUM_FORMS'));
  const canAdd = rows.length < Number(maxForms?.value || 30);
  const selectedRows = rows.filter((row) => selected.has(row.index));
  const selectedCount = selectedRows.length;
  const saveActions =
    actions && group.key !== 'statuses' ? (
      <div className="member-access-save-actions">
        <button
          type="button"
          className="tasks-tag-topbar-button tasks-tag-topbar-button--row-highlight app-action-pill app-action-primary"
          disabled={pending || !actions.dirty || actions.saveDisabled}
          onClick={actions.onSave}
        >
          <Icon name="check" />
          {pending ? t('Zapisywanie…') : t('Zapisz')}
        </button>
        <button
          type="button"
          className="tasks-filter-button app-action-pill"
          disabled={pending || (actions.cancelDisabled ?? (!actions.dirty && !selectedCount))}
          onClick={() => {
            if (pending) return;
            setSelected(new Set());
            actions.onCancel();
          }}
        >
          {t('Anuluj')}
        </button>
      </div>
    ) : null;

  return (
    <>
      <LocalDirectoryTable
        segment={`space-settings-${group.key}`}
        label={group.title}
        listType={group.key === 'statuses' ? t('Stany') : group.title}
        context={
          isStatus && actions?.dirty && !actions.saveDisabled
            ? t('Niezapisane zmiany. Zapisz lub odrzuć je w zakładce „Mapa”.')
            : null
        }
        searchLabel={
          group.key === 'types'
            ? t('Szukaj typów zgłoszeń')
            : group.key === 'statuses'
              ? t('Szukaj stanów')
              : group.key === 'categories'
                ? t('Szukaj kategorii')
                : group.key === 'groups'
                  ? t('Szukaj grup')
                  : t('Szukaj pól')
        }
        emptyLabel={copy.empty}
        emptyDescription={copy.description}
        busy={pending}
        selected={selected}
        onSelect={setSelected}
        columns={columns.map((field) => {
          const key = fieldName(field);
          const widths: Record<string, number> = {
            key: 250,
            label: 250,
            description: 320,
            category: 180,
            flow_stage: 180,
            wip_limit: 230,
            policy: 300,
            transitions: 320,
          };
          return {
            key,
            label:
              group.key === 'fields' && key === 'key'
                ? t('Klucz pola')
                : group.key === 'fields' && key === 'label'
                  ? t('Nazwa pola')
                  : field.label,
            icon: columnIcons[key] || 'list-ordered',
            width: widths[key] || 180,
            grow: key === (isStatus ? 'transitions' : 'description'),
            filterable: ['key', 'category', 'flow_stage', 'type', 'required'].includes(key),
          };
        })}
        rows={rows.map(({ index, fields }) => {
          const name = displayValue(fields.label);
          const iconValue = fields.icon?.value;
          const selectedIcon = Array.isArray(iconValue) ? iconValue[0] : iconValue;
          const iconChoice = fields.icon?.choices?.find(
            (option) => option.value === (selectedIcon || ''),
          );
          const color = configurationColor(fields.color);
          const badgeStyle = isIssueType
            ? issueTypeBadgeStyle(color)
            : isStatus
              ? statusColorStyle(color)
              : ({ '--tag-color': color } as CSSProperties);
          return {
            id: index,
            label: name,
            values: Object.fromEntries(
              columns.map((column) => [fieldName(column), displayValue(fields[fieldName(column)])]),
            ),
            cells: {
              label: (
                <>
                  <button
                    type="button"
                    className="work-configuration-name"
                    disabled={pending}
                    aria-label={t('Edytuj: {name}', { name })}
                    aria-haspopup="dialog"
                    onClick={() => onEdit(index)}
                  >
                    {group.key === 'categories' || group.key === 'groups' ? (
                      <span className="work-configuration-badge-label">{name}</span>
                    ) : (
                      <span className={badgeClass} style={badgeStyle}>
                        {fields.icon ? <Icon name={iconChoice?.icon || 'shapes'} /> : null}
                        <span className="work-configuration-badge-label">{name}</span>
                      </span>
                    )}
                  </button>
                </>
              ),
            },
          };
        })}
        actions={
          <>
            <button
              type="button"
              className="tasks-tag-topbar-button tasks-tag-topbar-button--row-highlight app-action-pill app-action-primary"
              disabled={pending || !canAdd}
              onClick={onAdd}
              aria-haspopup="dialog"
            >
              <Icon name="plus" />
              {copy.add}
            </button>
            {saveActions}
          </>
        }
        selectionActions={
          <>
            {onMove
              ? ([-1, 1] as const).map((direction) => (
                  <button
                    type="button"
                    className="tasks-filter-button"
                    key={direction}
                    disabled={
                      pending ||
                      selectedCount !== 1 ||
                      rows.findIndex((row) => row.index === selectedRows[0]?.index) ===
                        (direction === -1 ? 0 : rows.length - 1)
                    }
                    onClick={() => {
                      if (pending || selectedRows.length !== 1) return;
                      const position = rows.findIndex((row) => row.index === selectedRows[0].index);
                      onMove(selectedRows[0].index, direction);
                      setSelected(new Set([rows[position + direction].index]));
                    }}
                  >
                    <Icon name={direction === -1 ? 'arrow-left' : 'arrow-right'} />
                    {direction === -1 ? t('W lewo') : t('W prawo')}
                  </button>
                ))
              : null}
            {saveActions}
            <ToolbarSelectionActions
              edit={{
                disabled: pending || selectedCount !== 1,
                onClick: () => {
                  if (!pending && selectedRows.length === 1) onEdit(selectedRows[0].index);
                },
                'aria-haspopup': 'dialog',
              }}
              remove={{
                disabled: pending || !selectedCount,
                onClick: () => {
                  if (pending || !selectedRows.length) return;
                  onRemove(selectedRows.map((row) => row.index));
                  setSelected(new Set());
                },
              }}
            />
          </>
        }
      />
    </>
  );
}
