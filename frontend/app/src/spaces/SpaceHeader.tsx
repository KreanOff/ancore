import { t } from '../shared/i18n';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Dropdown } from '../shared/Dropdown';
import { Icon } from '../shared/Icon';
import { PageHeader, PageHeaderBanner } from '../shared/PageHeader';
import { PageTabs } from '../shared/PageTabs';
import { watchSpaceBanner } from './bannerScroll';
import type { Space } from './DirectoryPage';

type ActionSpace = Pick<
  Space,
  | 'id'
  | 'name'
  | 'template'
  | 'banner_url'
  | 'banner_preset'
  | 'banner_crop'
  | 'favorite'
  | 'favorite_url'
  | 'settings_url'
> & {
  key?: string;
};

type MenuActions = (close: () => void) => ReactNode;

function SpaceActions({ space, menuActions }: { space: ActionSpace; menuActions?: MenuActions }) {
  const id = String(space.id);
  const [favorite, setFavorite] = useState(space.favorite);
  useEffect(() => setFavorite(space.favorite), [space.favorite]);
  useEffect(() => {
    const update = (event: WindowEventMap['ancore:space-favorite-changed']) => {
      if (event.detail.id === id) setFavorite(event.detail.favorite);
    };
    window.addEventListener('ancore:space-favorite-changed', update);
    return () => window.removeEventListener('ancore:space-favorite-changed', update);
  }, [id]);
  return (
    <Dropdown
      label={t('Opcje przestrzeni: {name}', { name: space.name })}
      className="documents-item-actions"
      triggerClassName="tasks-icon-button documents-icon-button"
      menuClass="tasks-section-menu documents-item-menu"
      role="group"
      searchable={false}
      trigger={<Icon name="ellipsis" />}
    >
      {(close) => (
        <div className="documents-menu-actions">
          <button
            type="button"
            className="tasks-project-menu-button tasks-favorite-toggle"
            aria-pressed={favorite}
            onClick={() => {
              close();
              window.dispatchEvent(
                new CustomEvent('ancore:space-favorite-toggle', {
                  detail: { id, favorite_url: space.favorite_url },
                }),
              );
            }}
          >
            <Icon name={favorite ? 'star-filled' : 'star'} />
            <span>
              {favorite ? t('Usuń z oznaczonych gwiazdką') : t('Dodaj do oznaczonych gwiazdką')}
            </span>
          </button>
          <a className="tasks-project-menu-button" href={space.settings_url} onClick={close}>
            <Icon name="settings" />
            <span>{t('Ustawienia przestrzeni')}</span>
          </a>
          {menuActions?.(close)}
        </div>
      )}
    </Dropdown>
  );
}

export function SpaceHeader({
  heading,
  actions,
  menuActions,
  space,
  navigation,
  navigationContent,
  currentView,
}: {
  heading: ReactNode;
  actions?: ReactNode;
  menuActions?: MenuActions;
  space?: ActionSpace;
  navigation?: { key: string; label: string; icon: string; url: string }[];
  navigationContent?: ReactNode;
  currentView?: string;
}) {
  const context = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const titlebar = context.current?.closest<HTMLElement>('.app-page-header');
    if (titlebar) return watchSpaceBanner(titlebar, setCompact);
  }, [space?.id, currentView]);

  return (
    <PageHeader
      groupClassName={`work-space-header${compact ? ' work-space-header--compact' : ''}`}
      heading={
        <>
          {space && (
            <div
              ref={context}
              className="work-context work-space-context"
              data-space-banner={space.template}
              data-long-title={space.name.length > 22 || undefined}
            >
              <PageHeaderBanner
                url={space.banner_url}
                preset={space.banner_preset}
                crop={space.banner_crop}
              />
              {t('Przestrzenie')}
              {space.key && <span>{space.key}</span>}
            </div>
          )}
          {heading}
        </>
      }
      actions={
        space ? (
          <>
            {actions}
            <SpaceActions key={space.id} space={space} menuActions={menuActions} />
          </>
        ) : (
          actions
        )
      }
      navigation={
        navigationContent ??
        (navigation ? (
          <PageTabs className="work-tabs--views" label={t('Widoki przestrzeni')}>
            {navigation.map((nav) => (
              <a
                key={nav.key}
                href={nav.url}
                aria-current={currentView === nav.key ? 'page' : undefined}
              >
                <Icon name={nav.icon} />
                {nav.label}
              </a>
            ))}
          </PageTabs>
        ) : null)
      }
    />
  );
}
