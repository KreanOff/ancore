import { t } from '../shared/i18n';
import { Avatar } from '../shared/Avatar';
import { Icon } from '../shared/Icon';
import { LoadingOverlay } from '../shared/LoadingOverlay';
import { Pagination } from '../shared/Pagination';
import { useNativeSubmitLoading } from '../shared/useNativeSubmitLoading';
import type { PageProps } from '../shared/page';
import { AuthLayout } from './AuthLayout';
import type { WorkspacePickerData } from './types';

export default function WorkspacePickerPage({ initial, csrfToken }: PageProps) {
  const data = initial.data as WorkspacePickerData;
  const switching = useNativeSubmitLoading();
  return (
    <>
      <AuthLayout
        csrfToken={csrfToken}
        screen="account-workspace-picker"
        home={data.urls.home}
        title={t('Wybierz Workspace')}
      >
        {data.workspaces.length ? (
          <ul className="auth-workspace-list">
            {data.workspaces.map((item) => (
              <li key={item.id}>
                <form
                  method="post"
                  action={item.switch_url}
                  onSubmit={switching.onSubmit}
                  aria-busy={switching.pending}
                >
                  <input type="hidden" name="csrfmiddlewaretoken" value={csrfToken} />
                  <button
                    type="submit"
                    className="auth-workspace-option"
                    disabled={switching.pending}
                  >
                    <Avatar
                      space
                      data={item.avatar}
                      className="profile-avatar--workplace workplace-row__avatar"
                    />
                    <span className="auth-workspace-name">{item.name}</span>
                    <Icon name="arrow-right" />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="auth-form-subtitle">{t('Brak dostępnych Workspace.')}</p>
        )}
        <Pagination data={data.pagination} disabled={switching.pending} label="Workspace" />
        <div className="auth-footer auth-footer--workspace">
          <p>
            {t('Chcesz utworzyć kolejny Workspace?')}{' '}
            <a href={data.urls.create}>{t('Utwórz Workspace')}</a>
          </p>
          <form method="post" action={data.urls.logout} className="auth-logout-form">
            <input type="hidden" name="csrfmiddlewaretoken" value={csrfToken} />
            {t('Nie widzisz swojego Workspace?')}{' '}
            <button type="submit" className="auth-link-button">
              {t('Wyloguj się i zmień konto')}
            </button>
          </form>
        </div>
      </AuthLayout>
      <LoadingOverlay active={switching.pending} label={t('Przełączanie Workspace…')} />
    </>
  );
}
