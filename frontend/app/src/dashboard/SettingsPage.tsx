import { t } from '../shared/i18n';
import { LanguageSwitch } from '../accounts/LanguageSwitch';
import { PageHeader } from '../shared/PageHeader';
import { DrivesSettingsDirectory } from './DrivesSettingsDirectory';
import { SpacesSettingsDirectory } from './SpacesSettingsDirectory';
import { useEffect, useState } from 'react';
import { Avatar, type AvatarData } from '../shared/Avatar';
import { Icon } from '../shared/Icon';
import { setPageLocation } from '../shared/page';
import type { PageProps } from '../shared/page';
interface Data {
  category: 'all';
  user: { name: string; email: string; avatar: AvatarData };
  profile_url: string;
  logout_url: string;
  workspaces_url: string;
  rows: { category: string; url: string; icon: string; title: string; description: string }[];
}
const categoryFromHash = (fallback: string = 'all') =>
  ['account', 'security'].includes(location.hash.slice(1))
    ? 'account'
    : location.hash === '#workspace'
      ? 'workspace'
      : fallback;
export default function SettingsPage(props: PageProps) {
  const { category } = props.initial.data as { category: 'all' | 'spaces' | 'drives' };
  if (category === 'spaces') return <SpacesSettingsDirectory {...props} />;
  if (category === 'drives') return <DrivesSettingsDirectory {...props} />;
  return <GeneralSettingsPage {...props} />;
}
function GeneralSettingsPage({ initial, csrfToken }: PageProps) {
  const data = initial.data as Data;
  const [category, setCategory] = useState(() => categoryFromHash(data.category));
  useEffect(() => {
    const controller = new AbortController();
    const sync = () => {
      if (location.hash === '#workspace') {
        location.replace(data.workspaces_url);
        return;
      }
      setCategory(categoryFromHash(data.category));
    };
    sync();
    window.addEventListener('hashchange', sync, { signal: controller.signal });
    window.addEventListener('popstate', sync, { signal: controller.signal });
    const click = (event: MouseEvent) => {
      const target = (event.target as Element).closest<HTMLAnchorElement>(
        '[data-sidebar-navigation="settings"] [data-settings-category]',
      );
      if (!target || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (target.pathname !== location.pathname || target.search !== location.search) return;
      const next = target.dataset.settingsCategory || 'all';
      if (['spaces', 'drives', 'pulpits', 'filters'].includes(next)) return;
      event.preventDefault();
      setPageLocation(
        location.pathname + location.search + (next === 'all' ? '' : `#${next}`),
        true,
      );
      setCategory(next);
      window.dispatchEvent(new CustomEvent('ancore:settings-category'));
      document.querySelector('.settings-scroll-area')?.scrollTo({ top: 0 });
    };
    document.addEventListener('click', click, { signal: controller.signal, capture: true });
    return () => controller.abort();
  }, [data.workspaces_url, data.category]);
  return (
    <div className="dashboard-page settings-center" data-react-screen="settings">
      <PageHeader
        heading={
          <h1 className="tasks-topbar-title" id="settings-title">
            {initial.title}
          </h1>
        }
      />
      <div className="settings-scroll-area">
        <div className="settings-layout">
          <div className="settings-content" aria-labelledby="settings-title">
            {category === 'all' || category === 'account' ? (
              <div className="settings-account-summary">
                <Avatar data={data.user.avatar} className="settings-account-avatar" />
                <div className="settings-account-copy">
                  <strong>{data.user.name}</strong>
                  <span>{data.user.email}</span>
                </div>
                <a className="settings-button" href={data.profile_url}>
                  {t('Edytuj profil')}
                </a>
              </div>
            ) : null}
            {(
              [
                ['account', t('Konto i dostęp'), t('Dane osobowe i ustawienia konta.')],
                ['workspace', 'Workspace', t('Organizacja pracy, przestrzenie, pulpity i filtry.')],
                ['spaces', t('Przestrzenie'), t('Ustawienia przestrzeni w bieżącym Workspace.')],
                ['drives', t('Dyski'), t('Ustawienia dysków w bieżącym Workspace.')],
                ['pulpits', t('Pulpity'), t('Ustawienia pulpitów w bieżącym Workspace.')],
                ['filters', t('Filtry'), t('Ustawienia zapisanych filtrów w bieżącym Workspace.')],
              ] as const
            )
              .filter(
                ([key]) =>
                  (category === 'all' || category === key) &&
                  data.rows.some((row) => row.category === key),
              )
              .map(([key, label, description]) => (
                <section key={key} className="settings-group" id={key}>
                  <header className="settings-group-heading">
                    <h2>{label}</h2>
                    <p>{description}</p>
                  </header>
                  <div className="settings-rows">
                    {data.rows
                      .filter((row) => row.category === key)
                      .map((row) => (
                        <a key={row.url} className="settings-row settings-row--link" href={row.url}>
                          <span className="settings-row-icon">
                            <Icon name={row.icon} />
                          </span>
                          <span className="settings-row-copy">
                            <strong>{row.title}</strong>
                            <span>{row.description}</span>
                          </span>
                          <span className="settings-row-arrow">
                            <Icon name="chevron-right" />
                          </span>
                        </a>
                      ))}
                    {key === 'account' && (
                      <div className="settings-row">
                        <span className="settings-row-icon">
                          <Icon name="globe" />
                        </span>
                        <div className="settings-row-copy">
                          <strong>{t('Język aplikacji')}</strong>
                        </div>
                        <LanguageSwitch csrfToken={csrfToken} variant="settings" />
                      </div>
                    )}
                  </div>
                </section>
              ))}
            {category === 'all' || category === 'account' ? (
              <section
                className="settings-session"
                id="security"
                aria-label={t('Sesja i bezpieczeństwo')}
              >
                <div className="settings-row">
                  <span className="settings-row-icon">
                    <Icon name="shield-check" />
                  </span>
                  <div className="settings-row-copy">
                    <strong>{t('Sesja')}</strong>
                    <span>
                      {t('Zalogowano jako')} {data.user.email}
                    </span>
                  </div>
                  <form method="post" action={data.logout_url}>
                    <input type="hidden" name="csrfmiddlewaretoken" value={csrfToken} />
                    <button type="submit" className="settings-button">
                      {t('Wyloguj się')}
                    </button>
                  </form>
                </div>
              </section>
            ) : null}
            <span className="u-sr-only" role="status" aria-live="polite">
              {t('Liczba widocznych ustawień:')}{' '}
              {data.rows.filter((row) => category === 'all' || row.category === category).length +
                (category === 'all' || category === 'account' ? 1 : 0)}
              .
            </span>
          </div>
        </div>
        <p className="icon-credit">{t('Ikony Ancore Marathon')}</p>
      </div>
    </div>
  );
}
