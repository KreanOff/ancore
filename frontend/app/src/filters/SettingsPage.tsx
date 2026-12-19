import { t } from '../shared/i18n';
import { SettingsTitle } from '../shared/SettingsForm';
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '../shared/Icon';
import { MemberDirectory } from '../shared/MemberDirectory';
import { PageHeader } from '../shared/PageHeader';
import SharingDialog from '../shared/SharingDialog';
import { navigate, setPageLocation, type PageProps } from '../shared/page';
import { useDirtyGuard } from '../shared/useDirtyGuard';
import { FilterForm } from './FilterForm';
import type { FilterTeam, SettingsData } from './types';

type Tab = SettingsData['tab'];
const noSelection = new Set<number | string>();
const ignoreSelection = () => {};

function tabFromHash(fallback: Tab): Tab {
  const hash = location.hash.slice(1);
  return hash === 'main' || hash === 'members' ? hash : fallback;
}

export default function SettingsPage({ initial, csrfToken }: PageProps) {
  const data = initial.data as SettingsData;
  const { filter_team: teamSource, settings_url: settingsUrl } = data;
  const api = initial.api_url;
  const [tab, setTab] = useState(() => tabFromHash(data.tab));
  const [team, setTeam] = useState(teamSource.data);
  const [{ dirty, pending }, setForm] = useState({ dirty: data.form.bound, pending: false });
  const [notice, setNotice] = useState('');
  const [sharingTrigger, setSharingTrigger] = useState<HTMLButtonElement | null>(null);
  const [revisionChange, setRevisionChange] = useState<{ previous: number; current: number }>();
  const title = t('Ustawienia filtra · {name}', { name: team.name });

  useDirtyGuard(dirty, pending);
  useEffect(() => {
    document.title = `${title} | ancore`;
  }, [title]);
  useEffect(() => {
    setPageLocation(`${settingsUrl}#${tabFromHash(data.tab)}`);
    window.dispatchEvent(new CustomEvent('ancore:filter-settings-tab'));
  }, [settingsUrl, data.tab]);
  useEffect(() => {
    const base = new URL(settingsUrl, location.origin);
    const blocked = pending || Boolean(sharingTrigger);
    function select(next: Tab, push = false) {
      setTab(next);
      setPageLocation(`${settingsUrl}#${next}`, push);
      window.dispatchEvent(new CustomEvent('ancore:filter-settings-tab'));
    }
    function click(event: MouseEvent) {
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>('[data-filter-settings-tab]')
          : null;
      if (!link || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      const next = link.dataset.filterSettingsTab;
      if (blocked || (next !== 'main' && next !== 'members') || next === tab) return;
      select(next, true);
    }
    function sync() {
      if (location.pathname === base.pathname && location.search === base.search)
        select(blocked ? tab : tabFromHash('main'));
    }
    document.addEventListener('click', click, true);
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      document.removeEventListener('click', click, true);
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, [pending, settingsUrl, sharingTrigger, tab]);

  const report = useCallback((dirty: boolean, pending: boolean) => {
    setForm({ dirty, pending });
    if (dirty || pending) setNotice('');
  }, []);
  function shared(result: FilterTeam) {
    setTeam(result);
    if (result.previous_revision !== undefined)
      setRevisionChange({ previous: result.previous_revision, current: result.revision });
    setSharingTrigger(null);
    setNotice(t('Dostęp został zapisany.'));
  }
  return (
    <div
      className="tasks-page work-page space-settings-page filter-settings-page"
      data-react-screen="filter-settings"
    >
      <PageHeader heading={<SettingsTitle context={t('Ustawienia filtra')} name={team.name} />} />
      {notice ? (
        <p className="space-settings-message" role="status">
          {notice}
        </p>
      ) : null}
      <section
        className="space-settings-panel"
        aria-label={t('Ustawienia')}
        hidden={tab !== 'main'}
      >
        <FilterForm
          data={data}
          api={api}
          csrfToken={csrfToken}
          variant="settings"
          onCancel={() => navigate(data.return_url)}
          onStateChange={report}
          onSaved={(_url, result) => {
            if (result.filter_team) {
              setTeam(result.filter_team.data);
              window.dispatchEvent(
                new CustomEvent('ancore:filter-settings-saved', {
                  detail: { name: result.filter_team.data.name },
                }),
              );
            }
            setNotice(t('Zmiany zostały zapisane.'));
          }}
          revisionChange={revisionChange}
        />
      </section>
      <section
        className="space-settings-panel"
        aria-label={t('Udostępnienia')}
        hidden={tab !== 'members'}
      >
        <div className="tasks-modal__body space-settings-table-body">
          <MemberDirectory
            members={team.members}
            label={t('Osoby z dostępem do filtra')}
            listType={t('Osoby')}
            segment="filter-settings-members"
            selectable={false}
            selected={noSelection}
            onSelect={ignoreSelection}
            busy={pending}
            actions={
              team.can_manage ? (
                <button
                  type="button"
                  className="tasks-filter-button app-action-pill app-action-primary"
                  disabled={pending}
                  onClick={(event) => setSharingTrigger(event.currentTarget)}
                  aria-haspopup="dialog"
                >
                  <Icon name="plus" />
                  {t('Udostępnij')}
                </button>
              ) : null
            }
          />
          {team.visibility === 'workspace' ? (
            <p className="workplace-team__hint">
              {t(
                'Dostęp mają aktywni członkowie Workspace. Aby udostępniać wybranym osobom, zapisz widoczność „Prywatny — wybrane osoby” w sekcji „Ustawienia”.',
              )}
            </p>
          ) : null}
        </div>
      </section>
      {sharingTrigger ? (
        <SharingDialog<FilterTeam>
          name={team.name}
          schema={team.share_form}
          api={api}
          url={teamSource.url}
          csrfToken={csrfToken}
          returnFocus={sharingTrigger}
          onClose={() => setSharingTrigger(null)}
          onSaved={shared}
        />
      ) : null}
    </div>
  );
}
