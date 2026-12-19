import { t } from '../shared/i18n';
import { useId } from 'react';
import { Avatar } from '../shared/Avatar';
import { Dropdown } from '../shared/Dropdown';
import { Icon } from '../shared/Icon';
import { CatalogIcon } from '../shared/CatalogIcon';
import type { Collection, CollectionRow, ShellData } from './navigation-types';
interface Actions {
  openForm: (url: string, anchor: HTMLElement) => void;
  star: (row: CollectionRow) => void;
  busy: boolean;
  picker: (group: Collection, anchor: HTMLElement) => void;
}
const linkClass = 'nav-link sidebar-subnav-link';
export function CollectionContents({
  group,
  data,
  actions,
}: {
  group: Collection;
  data: ShellData;
  actions: Actions;
}) {
  const prefix = useId();
  const defaultPulpitUrl = group.key === 'pulpits' ? data.default_pulpit_url : '';
  return (
    <>
      {group.key === 'filters' ? (
        <a
          href={group.task_search_url}
          className={`${linkClass}${data.filter_search_active ? ' active' : ''}`}
          aria-current={data.filter_search_active ? 'page' : undefined}
        >
          <Icon name="search" className="sidebar-subnav-icon" />
          <span>{t('Wszystkie zadania')}</span>
        </a>
      ) : null}
      {(
        [
          ['starred', t('Oznaczone gwiazdką'), group.starred],
          ['recent', t('Ostatnie'), group.recent],
        ] as const
      ).map(([key, title, rows]) =>
        rows.length || (key === 'recent' && defaultPulpitUrl) ? (
          <section key={key} className="sidebar-space-list" aria-labelledby={`${prefix}-${key}`}>
            <h3 id={`${prefix}-${key}`} className="sidebar-space-list-title">
              {title}
            </h3>
            {rows.map((row) => (
              <Row key={row.id} row={row} group={group} actions={actions} />
            ))}
            {key === 'recent' && defaultPulpitUrl ? (
              <a
                href={defaultPulpitUrl}
                className={`${linkClass}${data.default_pulpit_active ? ' active' : ''}`}
                aria-current={data.default_pulpit_active ? 'page' : undefined}
                title={t('Pulpit domyślny')}
                data-sidebar-source-item="dashboard"
              >
                <CatalogIcon
                  name={data.default_pulpit_icon}
                  color={data.default_pulpit_color}
                  className="sidebar-subnav-icon"
                />
                <span>{t('Pulpit domyślny')}</span>
              </a>
            ) : null}
          </section>
        ) : null,
      )}
      <button
        type="button"
        className={`${linkClass} sidebar-spaces-more`}
        aria-haspopup="dialog"
        aria-controls={`sidebar-${group.key}-picker`}
        onClick={(event) => actions.picker(group, event.currentTarget)}
      >
        <Icon name="align-left" className="sidebar-subnav-icon" />
        <span>
          {group.key === 'spaces'
            ? t('Więcej przestrzeni')
            : group.key === 'pulpits'
              ? t('Więcej pulpitów')
              : t('Więcej filtrów')}
        </span>
        <Icon name="chevron-right" className="sidebar-spaces-more__chevron" />
      </button>
      {group.create_url ? (
        <a
          href={group.create_url}
          className={`${linkClass} app-topnav__create`}
          aria-haspopup="dialog"
          onClick={(event) => {
            if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
              event.preventDefault();
              actions.openForm(group.create_url, event.currentTarget);
            }
          }}
        >
          <Icon name="plus" className="sidebar-subnav-icon" />
          <span>
            {group.key === 'spaces'
              ? t('Utwórz przestrzeń')
              : group.key === 'pulpits'
                ? t('Utwórz pulpit')
                : t('Utwórz filtr')}
          </span>
        </a>
      ) : null}
    </>
  );
}
function Row({ row, group, actions }: { row: CollectionRow; group: Collection; actions: Actions }) {
  return (
    <div className="sidebar-space-row" data-sidebar-collection-row={row.id}>
      <a
        href={row.url}
        className={`${linkClass}${row.active ? ' active' : ''}`}
        aria-current={row.active ? 'page' : undefined}
        title={row.name}
      >
        {row.avatar ? (
          <Avatar data={row.avatar} space className="sidebar-subnav-icon" />
        ) : row.icon && row.color ? (
          <CatalogIcon name={row.icon} color={row.color} className="sidebar-subnav-icon" />
        ) : (
          <Icon name={row.icon || group.icon} className="sidebar-subnav-icon" />
        )}
        <span>{row.name}</span>
      </a>
      <Dropdown
        className="react-sidebar-row-menu"
        label={t('Opcje: {name}', { name: row.name })}
        triggerClassName="sidebar-header-action sidebar-space-row__toggle"
        trigger={<Icon name="ellipsis" />}
        menuClass="tasks-section-menu sidebar-group-menu sidebar-space-menu"
        searchable={false}
        role="group"
        disabled={actions.busy}
      >
        {(close) => (
          <>
            <button
              type="button"
              className="tasks-project-menu-button tasks-favorite-toggle"
              aria-pressed={row.favorite}
              onClick={() => {
                close();
                actions.star(row);
              }}
            >
              <Icon name={row.favorite ? 'star-filled' : 'star'} />
              <span>
                {row.favorite
                  ? t('Usuń z oznaczonych gwiazdką')
                  : t('Dodaj do oznaczonych gwiazdką')}
              </span>
            </button>
            {row.settings_url ? (
              <a href={row.settings_url} className="tasks-project-menu-button" onClick={close}>
                <Icon name="settings" />
                <span>{t('Ustawienia przestrzeni')}</span>
              </a>
            ) : null}
            {row.actions?.map((item) => (
              <a
                key={item.url}
                href={item.url}
                className="tasks-project-menu-button"
                onClick={close}
              >
                <Icon name={item.icon} />
                <span>{item.label}</span>
              </a>
            ))}
            {row.description ? (
              <div className="sidebar-space-menu__summary">
                {row.avatar ? <Avatar data={row.avatar} space /> : null}
                <div>
                  <strong>{row.description}</strong>
                  <span>{row.detail}</span>
                </div>
              </div>
            ) : null}
          </>
        )}
      </Dropdown>
    </div>
  );
}
