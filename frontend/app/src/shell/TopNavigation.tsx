import { t } from '../shared/i18n';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '../shared/Icon';
import type { Collection, CollectionRow, ReturnContext, ShellData } from './navigation-types';
import { CollectionContents } from './Collections';

const settingsCategory = (section: string) =>
  ['account', 'security'].includes(section)
    ? 'account'
    : section === 'workspace'
      ? 'workspace'
      : 'all';

export default function TopNavigation({
  data,
  context,
  openForm,
  star,
  starBusy,
  picker,
}: {
  data: ShellData;
  context: ReturnContext | null;
  openForm: (url: string, trigger: HTMLElement) => void;
  star: (row: CollectionRow) => void;
  starBusy: boolean;
  picker: (group: Collection, anchor: HTMLElement) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const compact = useRef<HTMLElement>(null);

  function close() {
    root.current?.querySelectorAll<HTMLDetailsElement>('details[open]').forEach((item) => {
      item.open = false;
    });
  }

  // The link inside the panel disappears when it hands off to a picker or modal.
  function triggerFor(link: HTMLElement) {
    const trigger = compact.current?.getClientRects().length
      ? compact.current
      : link.closest('details')!.querySelector<HTMLElement>('summary')!;
    close();
    trigger.focus({ preventScroll: true });
    return trigger;
  }
  const actions = {
    openForm: (url: string, link: HTMLElement) => openForm(url, triggerFor(link)),
    star,
    busy: starBusy,
    picker: (group: Collection, link: HTMLElement) => picker(group, triggerFor(link)),
  };
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    for (const name of [
      'ancore:global-search-open',
      'ancore:notifications-open',
      'ancore:sidebar-toggle',
      'ancore:workspace-menu-open',
      'resize',
    ])
      window.addEventListener(name, close, { signal });
    document.addEventListener('ancore:content-unloading', close, { signal });
    const outside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) close();
      else if (event.type === 'focusin' && !compact.current?.getClientRects().length) {
        const group = root.current?.querySelector<HTMLDetailsElement>('.app-topnav__group[open]');
        if (group && !group.contains(event.target as Node)) group.open = false;
      }
    };
    document.addEventListener('pointerdown', outside, { signal });
    document.addEventListener('focusin', outside, { signal });
    return () => controller.abort();
  }, []);
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.altKey) return;
    const target = event.target as HTMLElement;
    if (event.key === 'Escape') {
      const current =
        target.closest<HTMLDetailsElement>('details[open]') ||
        root.current?.querySelector<HTMLDetailsElement>(
          '.app-topnav__group[open], .app-topnav__compact[open]',
        );
      if (current) {
        event.preventDefault();
        current.open = false;
        current.querySelector('summary')?.focus({ preventScroll: true });
      }
      return;
    }
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const group = target.closest<HTMLDetailsElement>('.app-topnav__group');
    const scope = group || (compact.current?.getClientRects().length && root.current);
    if (!scope) return;
    event.preventDefault();
    if (target.matches('summary')) (target.parentElement as HTMLDetailsElement).open = true;
    const items = [
      ...scope.querySelectorAll<HTMLElement>('a[href], button:enabled, summary'),
    ].filter(
      (item) =>
        item.getClientRects().length &&
        item !== compact.current &&
        item !== group?.firstElementChild,
    );
    const index = items.indexOf(target);
    const next = event.key === 'ArrowDown' ? index + 1 : index <= 0 ? items.length - 1 : index - 1;
    items[next % items.length]?.focus();
  }
  function announceOpen(event: React.SyntheticEvent<HTMLDetailsElement>) {
    if (event.currentTarget.open) window.dispatchEvent(new CustomEvent('ancore:topnav-open'));
    else if (event.currentTarget === compact.current?.parentElement) close();
  }
  const mainLink = (key: string) => {
    const item = data.links[key];
    if (!item) return null;
    return (
      <a
        key={key}
        href={item.url}
        className={`nav-link sidebar-primary-link sidebar-primary-link--standalone${item.is_active ? ' active' : ''}`}
        aria-label={item.label}
        aria-current={item.is_active ? 'page' : undefined}
        title={item.label}
        data-sidebar-source-item={key}
      >
        <Icon name={item.icon} className="nav-icon" />
        <span className="nav-label">{item.label}</span>
      </a>
    );
  };
  return (
    <div
      ref={root}
      className="app-topnav"
      data-sidebar-mode={data.mode}
      onKeyDown={onKeyDown}
      onClick={(event) => {
        if ((event.target as Element).closest('a[href]')) close();
      }}
    >
      <details className="app-topnav__compact" onToggle={announceOpen}>
        <summary ref={compact} className="app-topnav__link" aria-controls="app-topnav-links">
          Menu <Icon name="chevron-down" className="app-topnav__chevron" />
        </summary>
      </details>
      <div className="app-topnav__links" id="app-topnav-links">
        <nav
          className="sidebar-navigation"
          data-sidebar-navigation={data.mode}
          aria-label={data.mode === 'workspace' ? t('Główne menu') : t('Menu zarządzania')}
        >
          {data.mode === 'workspace' ? (
            <>
              {mainLink('for-you')}
              {data.collections.map((group) => {
                const active =
                  data.links[group.key]?.is_active ||
                  (group.key === 'pulpits' && data.default_pulpit_active);
                return (
                  <details
                    key={group.key}
                    className="app-topnav__group"
                    name="topnav"
                    data-sidebar-group={group.key}
                    onToggle={announceOpen}
                  >
                    <summary
                      className={`app-topnav__link${active ? ' active' : ''}`}
                      data-sidebar-source-item={group.key}
                      data-sidebar-group-toggle
                      aria-current={active ? 'true' : undefined}
                      title={group.label}
                    >
                      <Icon name={group.icon} className="nav-icon" />
                      <span className="nav-label">{group.label}</span>
                      <Icon name="chevron-down" className="app-topnav__chevron" />
                    </summary>
                    <div className="app-topnav__panel">
                      <CollectionContents group={group} data={data} actions={actions} />
                    </div>
                  </details>
                );
              })}
              {['calendar', 'documents', 'office'].map(mainLink)}
            </>
          ) : (
            <ManagementLinks data={data} context={context} />
          )}
        </nav>
      </div>
    </div>
  );
}

function ManagementLinks({ data, context }: { data: ShellData; context: ReturnContext | null }) {
  const [settingsSection, setSettingsSection] = useState(() => location.hash.slice(1));
  const activeSettingsCategory =
    data.settings_category && data.settings_category !== 'all'
      ? data.settings_category
      : settingsCategory(settingsSection);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const sync = () => setSettingsSection(location.hash.slice(1));
    sync();
    for (const name of [
      'hashchange',
      'popstate',
      'ancore:settings-category',
      'ancore:space-settings-tab',
      'ancore:pulpit-settings-tab',
      'ancore:filter-settings-tab',
    ])
      window.addEventListener(name, sync, { signal });
    document.addEventListener('ancore:content-loaded', sync, { signal });
    return () => controller.abort();
  }, [data.url]);
  const returnLink = (fallback: string, label: string) => (
    <a
      href={context?.url || fallback}
      className="nav-link sidebar-primary-link sidebar-primary-link--standalone"
      data-management-return={data.mode}
      data-default-return-url={fallback}
      title={context?.label || label}
    >
      <Icon name="arrow-left" className="nav-icon" />
      <span className="nav-label">{context?.label || label}</span>
    </a>
  );
  const settingsBack = data.settings_back ? (
    <a
      href={data.settings_back.url}
      className="nav-link sidebar-primary-link sidebar-primary-link--standalone"
      data-settings-back
      aria-label={data.settings_back.label}
      title={data.settings_back.label}
    >
      <Icon name="arrow-left" className="nav-icon" />
      <span className="nav-label">{data.settings_back.label}</span>
    </a>
  ) : null;
  const entitySettings =
    data.mode === 'space-settings'
      ? data.space_settings
      : data.mode === 'pulpit-settings'
        ? data.pulpit_settings
        : data.mode === 'filter-settings'
          ? data.filter_settings
          : data.mode === 'drive-settings'
            ? data.drive_settings
            : data.mode === 'resource-sharing'
              ? data.resource_sharing
              : null;
  if (entitySettings) {
    const activeTab =
      data.mode !== 'resource-sharing' &&
      entitySettings.links.some((link) => link.key === settingsSection)
        ? settingsSection
        : entitySettings.tab;
    return (
      <>
        {settingsBack}
        {entitySettings.links.map((item) => (
          <a
            key={item.key}
            href={item.url}
            data-space-settings-tab={
              !item.external && data.mode === 'space-settings' ? item.key : undefined
            }
            data-pulpit-settings-tab={
              !item.external && data.mode === 'pulpit-settings' ? item.key : undefined
            }
            data-filter-settings-tab={
              !item.external && data.mode === 'filter-settings' ? item.key : undefined
            }
            className={`nav-link sidebar-primary-link sidebar-primary-link--standalone${activeTab === item.key ? ' active' : ''}`}
            aria-current={activeTab === item.key ? 'page' : undefined}
            title={item.label}
          >
            <Icon name={item.icon} className="nav-icon" />
            <span className="nav-label">{item.label}</span>
          </a>
        ))}
      </>
    );
  }
  if (data.mode === 'workspace-settings' && data.workspace_settings) {
    const workspaceSettings = data.workspace_settings;
    return (
      <>
        {settingsBack}
        {(
          [
            ['main', t('Ustawienia'), 'settings'],
            ['members', t('Udostępnienia'), 'users'],
            ['links', t('Linki do dołączenia'), 'link'],
          ] as const
        ).map(([key, label, icon]) => {
          const url = workspaceSettings.links[key];
          if (!url) return null;
          const current = workspaceSettings.tab === key;
          return (
            <a
              key={key}
              href={url}
              className={`nav-link sidebar-primary-link sidebar-primary-link--standalone${current ? ' active' : ''}`}
              aria-current={current ? 'page' : undefined}
              title={label}
            >
              <Icon name={icon} className="nav-icon" />
              <span className="nav-label">{label}</span>
            </a>
          );
        })}
      </>
    );
  }
  if (data.mode === 'settings')
    return (
      <>
        <h2 className="sidebar-menu-section-title">{t('Ustawienia Ancore')}</h2>
        {settingsBack}
        {[
          { key: 'all', label: t('Ogólne'), icon: 'settings', url: data.settings_url },
          {
            key: 'account',
            label: t('Konto i dostęp'),
            icon: 'user-round',
            url: `${data.settings_url}#account`,
          },
          { key: 'workspace', label: 'Workspace', icon: 'folder', url: data.workplaces_url },
          {
            key: 'spaces',
            label: t('Przestrzenie'),
            icon: 'layers',
            url: `${data.settings_url}?section=spaces`,
            module: 'spaces',
          },
          {
            key: 'drives',
            label: t('Dyski'),
            icon: 'hard-drive',
            url: `${data.settings_url}?section=drives`,
            module: 'documents',
          },
          {
            key: 'pulpits',
            label: t('Pulpity'),
            icon: 'layout-dashboard',
            url: `${data.settings_url}?section=pulpits`,
            module: 'dashboards',
          },
          {
            key: 'filters',
            label: t('Filtry'),
            icon: 'filter',
            url: `${data.settings_url}?section=filters`,
            module: 'filters',
          },
        ].map(({ key, label, icon, url, module }) => {
          if (module && data.disabled_modules?.includes(module)) return null;
          const current = activeSettingsCategory === key;
          return (
            <a
              key={key}
              href={url}
              className={`nav-link sidebar-primary-link sidebar-primary-link--standalone${current ? ' active' : ''}`}
              data-settings-category={key}
              aria-current={current ? 'page' : undefined}
              title={label}
            >
              <Icon name={icon} className="nav-icon" />
              <span className="nav-label">{label}</span>
            </a>
          );
        })}
      </>
    );
  if (data.mode === 'workplaces')
    return (
      <>
        <h2 className="sidebar-menu-section-title">{t('Zarządzanie Workspace')}</h2>
        {returnLink(
          data.default_pulpit_url || data.links['for-you']?.url || data.workplaces_url,
          t('Wróć do Workspace'),
        )}
        <a
          href={data.workplaces_url}
          className="nav-link sidebar-primary-link sidebar-primary-link--standalone active"
          aria-current="page"
        >
          <Icon name="briefcase-business" className="nav-icon" />
          <span className="nav-label">Workspace</span>
        </a>
      </>
    );
  if (data.mode === 'pulpit-editor')
    return (
      <>
        <h2 className="sidebar-menu-section-title" title={data.editor.title}>
          {data.editor.title}
        </h2>
        {returnLink(data.editor.return_url, t('Wróć do pulpitów'))}
        {data.editor.links.map((item) => (
          <a
            key={item.key}
            href={item.url}
            className={`nav-link sidebar-primary-link sidebar-primary-link--standalone${item.active ? ' active' : ''}`}
            data-pulpit-editor-section={item.key}
            aria-current={item.active ? 'page' : undefined}
            title={item.label}
          >
            <Icon name={item.icon} className="nav-icon" />
            <span className="nav-label">{item.label}</span>
          </a>
        ))}
      </>
    );

  return null;
}
