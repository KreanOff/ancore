import { t } from '../shared/i18n';
import { Dropdown } from '../shared/Dropdown';
import { Icon } from '../shared/Icon';
import type { Dashboard } from './types';
export function DashboardActions({
  item,
  busy,
  triggerId,
  edit,
  refresh,
  remove,
}: {
  item: Dashboard;
  busy: boolean;
  triggerId: string;
  edit: () => void;
  refresh: () => void;
  remove: () => void;
}) {
  return (
    <Dropdown
      label={t('Działania: {name}', { name: item.name })}
      className="documents-item-actions"
      triggerClassName="tasks-icon-button documents-icon-button"
      menuClass="tasks-section-menu documents-item-menu"
      role="group"
      trigger={<Icon name="ellipsis" />}
      triggerProps={{ id: triggerId }}
    >
      {(close) => (
        <div className="documents-menu-actions">
          <button
            type="button"
            className="tasks-project-menu-button"
            disabled={busy}
            onClick={() => {
              close();
              refresh();
            }}
          >
            <Icon name="refresh-cw" />
            <span>{t('Odśwież')}</span>
          </button>
          {item.editable ? (
            <button
              type="button"
              className="tasks-project-menu-button"
              disabled={busy}
              onClick={() => {
                close();
                edit();
              }}
            >
              <Icon name="pencil" />
              <span>{t('Edytuj pulpit')}</span>
            </button>
          ) : null}
          {item.manageable ? (
            <a className="tasks-project-menu-button" href={item.edit_url}>
              <Icon name="settings" />
              <span>{t('Ustawienia')}</span>
            </a>
          ) : null}
          {item.deletable ? (
            <>
              <hr className="pulpit-menu-divider" />
              <button
                type="button"
                className="tasks-project-menu-button"
                disabled={busy}
                onClick={() => {
                  close();
                  remove();
                }}
              >
                <Icon name="trash-2" />
                <span>{t('Usuń pulpit')}</span>
              </button>
            </>
          ) : null}
        </div>
      )}
    </Dropdown>
  );
}
export function confirmDelete(title: string, name: string, action: () => void) {
  window.showConfirmModal({
    title,
    message: window.escapeHtmlForModal(t('Usunąć „{name}”?', { name })),
    confirmText: t('Usuń'),
    cancelText: t('Anuluj'),
    confirmClass: 'btn-danger',
    onConfirm: action,
  });
}
