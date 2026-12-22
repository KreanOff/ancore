import { Dropdown } from '../shared/Dropdown';
import { Icon } from '../shared/Icon';
import { t } from '../shared/i18n';
import { statusColorStyle } from '../shared/status-color';
import type { WorkflowNode } from './workflow-board';

export function StageBadge({ node }: { node: WorkflowNode }) {
  return (
    <span className="work-flow-node-label tasks-status-badge" style={statusColorStyle(node.color)}>
      {node.icon ? (
        <Icon name={node.icon} />
      ) : (
        <span className={`status-indicator status-${node.category}`} aria-hidden="true" />
      )}
      <span>{node.label}</span>
    </span>
  );
}

export function WorkflowWarnings({
  issues,
  onFocus,
}: {
  issues: { key: string; message: string }[];
  onFocus: (key: string) => void;
}) {
  if (!issues.length) return null;
  const label = t('Uwagi do procesu ({count})', { count: issues.length });
  const missing = issues.filter((issue) => !issue.key);
  return (
    <Dropdown
      label={label}
      triggerProps={{ title: label }}
      trigger={
        <>
          <Icon name="alert-triangle" />
          {t('Uwagi ({count})', { count: issues.length })}
          <Icon name="chevron-down" />
        </>
      }
      menuClass="tasks-filter-menu--wide work-flow-issues"
      searchable={false}
      role="group"
    >
      {(close) => (
        <>
          {missing.length > 0 && (
            <p>
              {missing.map((issue) => issue.message).join(' ')}{' '}
              {t('Cofnij usunięcie etapu lub odrzuć szkic.')}
            </p>
          )}
          {issues.map(
            ({ key, message }) =>
              key && (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    close();
                    onFocus(key);
                  }}
                >
                  <span>{message}</span>
                  <Icon name="arrow-right" />
                </button>
              ),
          )}
        </>
      )}
    </Dropdown>
  );
}

export function TransitionControls({
  source,
  target,
  targets,
  pending,
  notice,
  onConnect,
  onRemove,
  onClose,
}: {
  source: WorkflowNode;
  target?: WorkflowNode;
  targets: WorkflowNode[];
  pending: boolean;
  notice: string;
  onConnect: (key: string) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const closeLabel = target ? t('Zamknij') : t('Anuluj łączenie');
  return (
    <div className="work-flow-transition" role="group" aria-label={t('Przejście między etapami')}>
      <span
        className="work-flow-transition-stages"
        title={target ? `${source.label} → ${target.label}` : source.label}
      >
        <StageBadge node={source} />
        <Icon name="arrow-right" />
        {target && <StageBadge node={target} />}
      </span>
      {target ? (
        <button
          type="button"
          className="tasks-filter-button work-flow-remove"
          disabled={pending}
          aria-label={t('Usuń przejście')}
          title={t('Usuń przejście (Delete)')}
          onClick={onRemove}
        >
          <Icon name="trash-2" />
          <span>{t('Usuń przejście')}</span>
        </button>
      ) : targets.length ? (
        <Dropdown
          label={t('Wybierz etap docelowy')}
          disabled={pending}
          trigger={
            <>
              {t('Wybierz cel')}
              <Icon name="chevron-down" />
            </>
          }
          menuClass="tasks-filter-menu--wide work-flow-targets"
          searchable={false}
        >
          {(close) =>
            targets.map((node) => (
              <button
                type="button"
                key={node.key}
                role="menuitem"
                title={node.label}
                onClick={() => {
                  close();
                  onConnect(node.key);
                }}
              >
                <StageBadge node={node} />
              </button>
            ))
          }
        </Dropdown>
      ) : (
        <span role="status">{t('Wszystkie etapy są już połączone.')}</span>
      )}
      <button
        type="button"
        className="tasks-filter-button work-flow-icon-button"
        aria-label={closeLabel}
        title={closeLabel}
        onClick={onClose}
      >
        <Icon name="x" />
      </button>
      {!target && notice && <span className="work-flow-transition-notice">{notice}</span>}
    </div>
  );
}
