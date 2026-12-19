import { t } from '../shared/i18n';
import {
  SettingsTitle,
  SettingsActions,
  SettingsBody,
  SettingsSection,
} from '../shared/SettingsForm';
import { PageTabs } from '../shared/PageTabs';
import { useCallback, useEffect, useState } from 'react';
import { EmbeddedForm, type FormDialogData } from '../forms/FormDialog';
import AccessEditor, { type AccessTeam } from '../shared/AccessEditor';
import { Icon } from '../shared/Icon';
import { SpaceHeader } from './SpaceHeader';
import { useDirtyGuard } from '../shared/useDirtyGuard';
import { errorMessage } from '../shared/api';
import { type Page, pageRequest, navigate, setPageLocation } from '../shared/page';
import {
  ConfigurationForm,
  type ConfigurationData,
  type ConfigurationSection,
  type EditableConfigurationSection,
} from './ConfigurationPage';
import type { DetailData } from './types';

type Tab = 'main' | 'members' | EditableConfigurationSection;
type FormSection = 'main' | 'configuration' | 'members';
function isConfigurationSection(value: unknown): value is EditableConfigurationSection {
  return value === 'types' || value === 'statuses' || value === 'categories' || value === 'groups';
}
function tabFromHash(fallback: Tab): Tab {
  const params = new URL(location.href).searchParams;
  const key = location.hash.slice(1) || params.get('tab') || params.get('section');
  if (key === 'configuration' || key === 'fields') return 'types';
  return key === 'main' || key === 'members' || isConfigurationSection(key) ? key : fallback;
}
const tabs: { key: Tab; label: string; icon: string }[] = [
  { key: 'main', label: t('Ustawienia'), icon: 'settings' },
  { key: 'members', label: t('Udostępnienia'), icon: 'users' },
  { key: 'types', label: t('Typy zgłoszeń'), icon: 'layers' },
  { key: 'categories', label: t('Kategorie'), icon: 'list' },
  { key: 'groups', label: t('Grupy'), icon: 'folder' },
  { key: 'statuses', label: t('Proces pracy'), icon: 'workflow' },
];
const workflowViews = [
  { key: 'states', label: t('Stany'), icon: 'list-checks' },
  { key: 'map', label: t('Mapa'), icon: 'workflow' },
] as const;

export default function SettingsPage({
  api,
  csrfToken,
  spaceUrl,
  settingsUrl,
  initialTab = 'main',
  initialForm,
  initialConfiguration,
  initialDetail,
  hostId,
}: {
  api: string;
  csrfToken: string;
  spaceUrl: string;
  settingsUrl: string;
  initialTab?: Tab | 'avatar' | 'configuration' | ConfigurationSection;
  initialForm?: FormDialogData;
  initialConfiguration?: Page;
  initialDetail?: DetailData;
  hostId?: string;
}) {
  const fallbackTab =
    initialTab === 'avatar'
      ? 'main'
      : initialTab === 'configuration' || initialTab === 'fields'
        ? 'types'
        : initialTab;
  const [data, setData] = useState(initialDetail);
  const [tab, setTab] = useState<Tab>(() => tabFromHash(fallbackTab));
  const [forms, setForms] = useState<{ main?: FormDialogData }>(() =>
    initialForm && initialTab === 'main' ? { main: initialForm } : {},
  );
  const [configuration, setConfiguration] = useState(initialConfiguration);
  const [workflowView, setWorkflowView] = useState<'states' | 'map'>(() =>
    (initialConfiguration?.data as ConfigurationData | undefined)?.workflow_view === 'map'
      ? 'map'
      : 'states',
  );
  const [openAvatar] = useState(initialTab === 'avatar' && tab === 'main');
  const [states, setStates] = useState<
    Partial<Record<FormSection, { dirty: boolean; pending: boolean }>>
  >({});
  const [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const [life] = useState(() => new AbortController());
  useEffect(() => () => life.abort(), [life]);
  useEffect(() => {
    setPageLocation(settingsUrl + '#' + tab);
    window.dispatchEvent(new CustomEvent('ancore:space-settings-tab'));
  }, [settingsUrl]);
  const reportMain = useCallback((dirty: boolean, pending: boolean) => {
    setStates((s) => ({ ...s, main: { dirty, pending } }));
    if (dirty || pending) setNotice('');
  }, []);
  const reportMembers = useCallback((pending: boolean) => {
    setStates((s) => ({ ...s, members: { dirty: false, pending } }));
    if (pending) setNotice('');
  }, []);
  const reportConfiguration = useCallback((dirty: boolean, pending: boolean) => {
    setStates((s) => ({ ...s, configuration: { dirty, pending } }));
    if (dirty || pending) setNotice('');
  }, []);
  const request = useCallback(
    (url: string, body?: FormData) => pageRequest<Page>(api, url, csrfToken, life.signal, body),
    [api, csrfToken, life],
  );
  useEffect(() => {
    if (data) return;
    let current = true;
    request(settingsUrl)
      .then((page) => {
        if (current) setData(page.data as DetailData);
      })
      .catch((exception) => {
        if (current && !life.signal.aborted) setError(errorMessage(exception));
      });
    return () => {
      current = false;
    };
  }, [data, request, settingsUrl, life]);
  useEffect(() => {
    if (
      !data ||
      tab === 'members' ||
      (tab === 'main' && !data.can_manage) ||
      (isConfigurationSection(tab) && !data.can_configure)
    )
      return;
    if (isConfigurationSection(tab) ? configuration : forms.main) return;
    let current = true;
    setError('');
    const url = tab === 'main' ? data.edit_url : data.configuration_url;
    request(url)
      .then((page) => {
        if (!current) return;
        if (isConfigurationSection(tab)) setConfiguration(page);
        else setForms({ main: page.data as FormDialogData });
      })
      .catch((exception) => {
        if (current && !life.signal.aborted) setError(errorMessage(exception));
      });
    return () => {
      current = false;
    };
  }, [tab, data, forms, configuration, request, life]);
  const loading =
    !!data &&
    (isConfigurationSection(tab)
      ? data.can_configure && !configuration
      : tab === 'main'
        ? data.can_manage && !forms.main
        : false);
  const dirty = Object.values(states).some((s) => s?.dirty);
  const pending = Object.values(states).some((s) => s?.pending);
  const available = tabs.filter(
    (entry) => !isConfigurationSection(entry.key) || data?.can_configure,
  );
  useDirtyGuard(dirty, pending);
  useEffect(() => {
    if (data && isConfigurationSection(tab) && !data.can_configure) {
      setTab('main');
      setPageLocation(settingsUrl + '#main');
      window.dispatchEvent(new CustomEvent('ancore:space-settings-tab'));
    }
  }, [data, settingsUrl, tab]);
  useEffect(() => {
    const sync = () => {
      const settingsLocation = new URL(settingsUrl, location.href);
      if (
        location.pathname !== settingsLocation.pathname ||
        location.search !== settingsLocation.search
      )
        return;
      const next = pending ? tab : tabFromHash(fallbackTab);
      setTab(next);
      setPageLocation(settingsUrl + '#' + next);
      window.dispatchEvent(new CustomEvent('ancore:space-settings-tab'));
    };
    const click = (event: MouseEvent) => {
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>('[data-space-settings-tab]')
          : null;
      if (
        !link?.hash ||
        event.button ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      event.preventDefault();
      if (pending) return;
      const next = link.dataset.spaceSettingsTab as Tab;
      if (!available.some((item) => item.key === next)) return;
      setTab(next);
      setNotice('');
      setPageLocation(settingsUrl + '#' + next, next !== tab);
      window.dispatchEvent(new CustomEvent('ancore:space-settings-tab'));
    };
    document.addEventListener('click', click, true);
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      document.removeEventListener('click', click, true);
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, [pending, data?.can_configure, fallbackTab, settingsUrl, tab]);
  function clearUnavailableSections(canManage: boolean, canConfigure?: boolean) {
    if (!canManage) setForms({});
    if (canConfigure === false) setConfiguration(undefined);
    if (!canManage || canConfigure === false) {
      setStates((current) => {
        const next = { ...current };
        if (!canManage) delete next.main;
        if (canConfigure === false) delete next.configuration;
        return next;
      });
    }
  }
  async function refresh() {
    const page = await request(settingsUrl);
    if (!life.signal.aborted) {
      const detail = page.data as DetailData;
      setData(detail);
      clearUnavailableSections(detail.can_manage, detail.can_configure);
      document.title = `${page.title} | ancore`;
      window.dispatchEvent(
        new CustomEvent('ancore:space-settings-saved', {
          detail: {
            name: detail.space.name,
            canConfigure: detail.can_configure,
            links: detail.settings_links,
          },
        }),
      );
      return detail;
    }
  }
  async function stored(section: FormSection) {
    // EmbeddedForm finishes its POST before this read. Keep navigation blocked
    // until the refreshed permissions and any configuration snapshot arrive.
    setStates((current) => ({
      ...current,
      [section]: { dirty: current[section]?.dirty ?? false, pending: true },
    }));
    try {
      const detail = await refresh();
      if (section === 'configuration' && detail?.can_configure) {
        const page = await request(detail.configuration_url);
        if (!life.signal.aborted) setConfiguration(page);
      }
      if (!life.signal.aborted) setNotice(t('Zmiany zostały zapisane.'));
    } finally {
      if (!life.signal.aborted) {
        setStates((current) =>
          current[section]
            ? { ...current, [section]: { ...current[section], pending: false } }
            : current,
        );
      }
    }
  }
  function close() {
    const returnUrl = initialForm?.return_url;
    void navigate(
      returnUrl && !returnUrl.startsWith(settingsUrl)
        ? returnUrl
        : data?.settings_parent_url || spaceUrl,
    );
  }
  function membersSaved(team: AccessTeam) {
    const visibilityChanged = data?.team.visibility !== team.visibility;
    if (visibilityChanged && !states.main?.dirty) {
      setForms({});
    }
    clearUnavailableSections(team.can_manage, team.can_configure);
    setData((current) =>
      current
        ? {
            ...current,
            space: { ...current.space, visibility: team.visibility },
            team,
            can_manage: team.can_manage,
            can_configure: team.can_configure ?? current.can_configure,
          }
        : current,
    );
    window.dispatchEvent(
      new CustomEvent('ancore:space-settings-saved', {
        detail: { name: team.name, canConfigure: team.can_configure },
      }),
    );
    if (visibilityChanged) void refresh().catch((exception) => setError(errorMessage(exception)));
  }
  return (
    <>
      <div className="tasks-page work-page space-settings-page" data-react-screen="space-settings">
        <SpaceHeader
          heading={<SettingsTitle context={t('Ustawienia przestrzeni')} name={data?.space.name} />}
          actions={null}
          navigationContent={
            tab === 'statuses' && data?.can_configure && configuration ? (
              <PageTabs
                className="work-tabs--views"
                role="tablist"
                label={t('Widoki procesu pracy')}
              >
                {workflowViews.map((view, index) => (
                  <button
                    key={view.key}
                    type="button"
                    role="tab"
                    id={`workflow-tab-${view.key}`}
                    aria-selected={workflowView === view.key}
                    aria-controls="workflow-view-panel"
                    tabIndex={workflowView === view.key ? 0 : -1}
                    disabled={pending}
                    onClick={() => setWorkflowView(view.key)}
                    onKeyDown={(event) => {
                      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                      event.preventDefault();
                      const next = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : 1 - index;
                      setWorkflowView(workflowViews[next].key);
                      document.getElementById(`workflow-tab-${workflowViews[next].key}`)?.focus();
                    }}
                  >
                    <Icon name={view.icon} />
                    {view.label}
                  </button>
                ))}
              </PageTabs>
            ) : null
          }
        />
        {error ? (
          <div className="tasks-modal__errors space-settings-message" role="alert">
            {error}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setError('');
                if (data) setData({ ...data });
                else void refresh().catch((e) => setError(errorMessage(e)));
              }}
            >
              {t('Spróbuj ponownie')}
            </button>
          </div>
        ) : null}
        {notice ? (
          <p className="space-settings-message" role="status">
            {notice}
          </p>
        ) : null}
        {(!data || loading) && !error ? (
          <p className="space-settings-message" role="status">
            {t('Wczytywanie ustawień…')}
          </p>
        ) : null}
        {available
          .filter((entry) => !isConfigurationSection(entry.key))
          .map((entry) => (
            <section
              key={entry.key}
              id={`space-settings-panel-${entry.key}`}
              aria-label={entry.label}
              hidden={tab !== entry.key}
              className="space-settings-panel"
              onSubmitCapture={(event) => {
                if (
                  entry.key !== 'main' ||
                  !states.configuration?.dirty ||
                  !data ||
                  !(event.target instanceof HTMLFormElement)
                )
                  return;
                const visibility = new FormData(event.target).get('visibility');
                if (visibility === null || visibility === data.space.visibility) return;
                event.preventDefault();
                event.stopPropagation();
                setNotice(
                  t(
                    'Najpierw zapisz lub anuluj zmiany konfiguracji zadań, aby zmienić widoczność przestrzeni.',
                  ),
                );
              }}
            >
              {entry.key === 'main' && data?.can_manage && forms.main ? (
                <EmbeddedForm
                  data={forms.main}
                  api={api}
                  csrfToken={csrfToken}
                  onSaved={() => stored('main')}
                  onStateChange={reportMain}
                  onCancel={close}
                  variant="settings"
                  openAvatar={openAvatar}
                />
              ) : null}
              {entry.key === 'main' && data && !data.can_manage ? (
                <>
                  <SettingsBody>
                    <SettingsSection title={t('Dane podstawowe')}>
                      <dl className="app-settings-summary">
                        <div>
                          <dt>{t('Nazwa przestrzeni')}</dt>
                          <dd>{data.space.name}</dd>
                        </div>
                        <div>
                          <dt>{t('Widoczność')}</dt>
                          <dd>
                            {data.space.visibility === 'private'
                              ? t('Prywatna — wybrane osoby')
                              : t('Cały Workspace')}
                          </dd>
                        </div>
                        <div className="app-form-wide">
                          <dt>{t('Opis')}</dt>
                          <dd>{data.space.description || '—'}</dd>
                        </div>
                        <div>
                          <dt>{t('Rodzaj przestrzeni')}</dt>
                          <dd>{data.space.kind_label}</dd>
                        </div>
                        <div>
                          <dt>{t('Szablon')}</dt>
                          <dd>{data.space.template_label}</dd>
                        </div>
                        <div>
                          <dt>{t('Sposób zarządzania')}</dt>
                          <dd>{data.space.management_label}</dd>
                        </div>
                      </dl>
                    </SettingsSection>
                  </SettingsBody>
                  <SettingsActions readOnly onCancel={close} />
                </>
              ) : null}
              {entry.key === 'members' && data ? (
                <AccessEditor
                  directory
                  team={data.team}
                  publicVisibility="public"
                  api={api}
                  url={data.team_url}
                  csrfToken={csrfToken}
                  hostId={hostId}
                  initialSharing={initialTab === 'members' && tab === 'members' && !!initialForm}
                  settingsDirty={!!states.main?.dirty || !!states.configuration?.dirty}
                  blocked={!!states.main?.pending || !!states.configuration?.pending}
                  onSaved={membersSaved}
                  onPendingChange={reportMembers}
                />
              ) : null}
            </section>
          ))}
        {data?.can_configure && configuration ? (
          <section className="space-settings-panel" hidden={!isConfigurationSection(tab)}>
            <ConfigurationForm
              key={(configuration.data as { revision: string }).revision}
              initial={configuration}
              section={isConfigurationSection(tab) ? tab : 'types'}
              workflowView={workflowView}
              commitOnSubmit={isConfigurationSection(tab) && tab !== 'statuses'}
              csrfToken={csrfToken}
              onSaved={() => stored('configuration')}
              onStateChange={reportConfiguration}
              onCancel={close}
              hostId={hostId}
            />
          </section>
        ) : null}
      </div>
    </>
  );
}
