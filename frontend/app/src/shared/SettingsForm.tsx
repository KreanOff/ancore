import { t } from './i18n';
import type { ReactNode } from 'react';
import { Toolbar } from './DirectoryToolbar';
import { Icon } from './Icon';

export function SettingsTitle({ context, name }: { context: string; name?: string }) {
  return (
    <h1 className="tasks-topbar-title work-space-title app-settings-title">
      <span className="app-settings-title__context">{context}</span>{' '}
      {name && (
        <span className="app-settings-title__name" title={name}>
          {name}
        </span>
      )}
    </h1>
  );
}

export function SettingsBody({ children }: { children: ReactNode }) {
  return (
    <div className="tasks-modal__body app-settings-body">
      <div className="app-settings-content">{children}</div>
    </div>
  );
}

export function SettingsSection({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="app-settings-section">
      <h2 className="app-settings-heading">{title}</h2>
      <div className="app-form-layout">{children}</div>
    </section>
  );
}

export function SettingsIdentity({
  visual,
  fields,
  children,
}: {
  visual?: ReactNode;
  fields: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="app-settings-section">
      <h2 className="app-settings-heading">{t('Dane podstawowe')}</h2>
      <div className="app-settings-identity" data-profile-photo-layout>
        {visual && <div className="app-settings-visual">{visual}</div>}
        <div className="app-form-layout">
          <div className="app-form-heading app-settings-fields">{fields}</div>
          {children}
        </div>
      </div>
    </section>
  );
}

export function SettingsActions({
  dirty = false,
  pending = false,
  readOnly = false,
  onCancel,
}: {
  dirty?: boolean;
  pending?: boolean;
  readOnly?: boolean;
  onCancel: () => void;
}) {
  return (
    <Toolbar
      className="app-toolbar--footer app-settings-actions"
      actions={
        <>
          <button
            type="button"
            className="tasks-filter-button app-action-pill"
            disabled={pending}
            onClick={onCancel}
          >
            {readOnly ? t('Wróć') : t('Anuluj')}
          </button>
          {!readOnly && (
            <button
              type="submit"
              className="tasks-filter-button app-action-pill app-action-primary"
              disabled={pending || !dirty}
            >
              <Icon name="check" />
              {pending ? t('Zapisywanie…') : t('Zapisz')}
            </button>
          )}
        </>
      }
    />
  );
}
