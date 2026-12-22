import { t } from '../shared/i18n';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Avatar } from '../shared/Avatar';
import { ToolbarSelectionActions, Toolbar } from '../shared/DirectoryToolbar';
import { Icon } from '../shared/Icon';
import { EmptyState } from '../shared/EmptyState';
import { DirectoryControls, nameSortChoices } from './DirectoryControls';
import type { Person } from './types';
import { Pagination, type PaginationData } from '../shared/Pagination';
import {
  useDirectoryQuery,
  type DirectoryQuery,
  type DirectoryNavigation,
} from './useDirectoryQuery';

const workspaceRoles = [
  ['', t('Każda rola')],
  ['owner', t('Właściciel')],
  ['admin', 'Administrator'],
  ['member', t('Członek')],
  ['guest', t('Gość — tylko odczyt')],
] as const;

export default function TeamTable({
  rows: visible,
  pagination,
  navigation,
  query,
  busy,
  canManage,
  roleChoices = workspaceRoles,
  notice,
  actions,
  onEdit,
  onRemove,
}: {
  rows: Person[];
  pagination: PaginationData;
  navigation: DirectoryNavigation;
  query: DirectoryQuery;
  busy: boolean;
  canManage: boolean;
  roleChoices?: readonly (readonly [string, string])[];
  notice?: ReactNode;
  actions?: ReactNode;
  onEdit: (person: Person, trigger: HTMLButtonElement) => void;
  onRemove: (person: Person) => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set()),
    all = useRef<HTMLInputElement>(null);
  const criteria = useDirectoryQuery(query, navigation, 'members_', () => setSelected(new Set()));
  const ids = visible.map((p) => p.id),
    chosen = visible.filter((person) => selected.has(person.id)),
    count = chosen.length,
    selectedPerson = canManage && count === 1 ? chosen[0] : undefined;
  useLayoutEffect(() => {
    if (all.current) all.current.indeterminate = count > 0 && count < ids.length;
  }, [count, ids.length]);
  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  return (
    <>
      <Toolbar
        className="workplace-edit-modal__team-toolbar"
        listType={t('Udostępnienia')}
        listCount={pagination?.count ?? visible.length}
        selectionCount={count}
        context={notice}
        actions={actions}
        selectionActions={
          <ToolbarSelectionActions
            edit={{
              'aria-haspopup': 'dialog',
              disabled: busy || !selectedPerson?.can_role || !selectedPerson.change_url,
              onClick: (event) => selectedPerson && onEdit(selectedPerson, event.currentTarget),
            }}
            remove={{
              'aria-haspopup': 'dialog',
              disabled: busy || !selectedPerson?.change_url,
              onClick: () => selectedPerson && onRemove(selectedPerson),
            }}
          />
        }
        filters={
          <DirectoryControls
            filter={{
              label: t('Rola członka'),
              choices: roleChoices,
              value: criteria.filter,
              onChange: (filter) => criteria.change({ filter }),
            }}
            sort={{
              label: t('Sortowanie członków'),
              choices: nameSortChoices,
              value: criteria.sort,
              onChange: (sort) => criteria.change({ sort }),
            }}
          />
        }
        search={
          <label className="tasks-search-field tasks-project-search">
            <Icon name="search" />
            <input
              type="search"
              value={criteria.q}
              maxLength={254}
              onChange={(event) => criteria.change({ q: event.target.value }, true)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') criteria.change({});
              }}
              placeholder={t('Szukaj członków')}
              aria-label={t('Szukaj członków')}
            />
          </label>
        }
      />
      {visible.length ? (
        <div
          key={pagination?.page}
          className={
            'tasks-table-wrap tasks-board tasks-directory-board tasks-directory-sheet tasks-project-sheet tasks-project-sheet--selectable workplace-team-sheet ' +
            'workplace-members-sheet app-data-table'
          }
          tabIndex={0}
          role="region"
          aria-label={t('Udostępnienia — tabela')}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget || busy) return;
            if ((event.ctrlKey || event.metaKey) && event.key === 'a') {
              event.preventDefault();
              setSelected(new Set(ids));
            } else if (event.key === 'Escape') setSelected(new Set());
          }}
        >
          <section
            className="tasks-directory-group"
            role="table"
            aria-label={t('Członkowie zespołu')}
          >
            <div
              className="tasks-directory-header tasks-directory-sheet__header tasks-project-sheet__header app-table-header"
              role="row"
            >
              <span
                className="tasks-directory-header-select tasks-directory-sheet__cell tasks-project-sheet__cell"
                data-column="select"
                role="columnheader"
                onClick={(e) => {
                  if (e.target === e.currentTarget) all.current?.click();
                }}
              >
                <input
                  ref={all}
                  type="checkbox"
                  className="tasks-row-checkbox"
                  aria-label={t('Zaznacz wszystkich członków')}
                  checked={count === visible.length}
                  disabled={busy}
                  onChange={(e) => setSelected(e.target.checked ? new Set(ids) : new Set())}
                />
              </span>

              {[
                ['person', t('Nazwa'), 'users'],
                ['email', 'E-mail', 'mail'],
                ['role', t('Rola'), 'user-round'],
                ['joined', t('Dołączono'), 'calendar-days'],
              ].map(([key, label, icon]) => (
                <span
                  key={key}
                  className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                  data-column={key}
                  role="columnheader"
                >
                  <Icon name={icon} />
                  {label}
                </span>
              ))}
            </div>
            <div className="tasks-issue-list tasks-directory-list" role="rowgroup">
              {visible.map((person) => (
                <div
                  key={person.id}
                  className={
                    'tasks-issue-row tasks-directory-row tasks-directory-sheet__row tasks-project-sheet__row app-table-row ' +
                    (selected.has(person.id) ? 'checked' : '')
                  }
                  role="row"
                >
                  <span
                    className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                    data-column="select"
                    role="cell"
                    onClick={(e) => {
                      if (e.target === e.currentTarget && !busy) toggle(person.id);
                    }}
                  >
                    <input
                      type="checkbox"
                      className="tasks-row-checkbox"
                      aria-label={t('Zaznacz członka') + ' ' + person.name}
                      checked={selected.has(person.id)}
                      disabled={busy}
                      onChange={() => toggle(person.id)}
                    />
                  </span>

                  <div
                    className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                    data-column="person"
                    role="cell"
                  >
                    <Avatar data={person.avatar} className="tasks-directory-avatar" />
                    <span className="workplace-team__name" title={person.name}>
                      {person.name}
                      {person.self ? ' (Ty)' : ''}
                    </span>
                  </div>
                  <span
                    className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                    data-column="email"
                    role="cell"
                    title={person.email}
                  >
                    <span className="workplace-team__name">{person.email}</span>
                  </span>
                  <span
                    className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                    data-column="role"
                    role="cell"
                  >
                    {person.role_label}
                  </span>
                  <span
                    className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                    data-column="joined"
                    role="cell"
                  >
                    {person.date}
                  </span>
                </div>
              ))}
            </div>
          </section>
          <Pagination
            data={pagination}
            {...criteria.paging}
            disabled={busy || criteria.paging.disabled}
          />
        </div>
      ) : (
        <EmptyState
          illustration="people"
          title={
            criteria.q || criteria.filter ? t('Nie znaleziono członków.') : t('Brak członków.')
          }
          description={
            criteria.q || criteria.filter
              ? t('Zmień lub wyczyść filtry, aby zobaczyć inne wyniki.')
              : t('Tutaj pojawią się osoby, którym przyznano bezpośredni dostęp.')
          }
        />
      )}
    </>
  );
}
