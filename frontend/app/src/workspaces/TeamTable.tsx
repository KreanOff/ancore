import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Avatar } from '../shared/Avatar';
import { Toolbar } from '../shared/DirectoryToolbar';
import { Icon } from '../shared/Icon';
import { EmptyState } from '../shared/EmptyState';
import { DirectoryControls, nameSortChoices } from './DirectoryControls';
import type { Person } from './types';

const workspaceRoles = [
  ['', 'Każda rola'],
  ['owner', 'Właściciel'],
  ['admin', 'Administrator'],
  ['member', 'Członek'],
  ['guest', 'Gość — tylko odczyt'],
] as const;

export default function TeamTable({
  rows,
  busy,
  canManage,
  roleChoices = workspaceRoles,
  actions,
  onEdit,
  onRemove,
}: {
  rows: Person[];
  busy: boolean;
  canManage: boolean;
  roleChoices?: readonly (readonly [string, string])[];
  actions?: ReactNode;
  onEdit: (person: Person, trigger: HTMLButtonElement) => void;
  onRemove: (person: Person) => void;
}) {
  const [query, setQuery] = useState(''),
    [role, setRole] = useState(''),
    [sort, setSort] = useState(''),
    [selected, setSelected] = useState<Set<string>>(new Set()),
    all = useRef<HTMLInputElement>(null);
  const search = query.trim().toLocaleLowerCase('pl');
  const visible = rows.filter(
    (person) =>
      (!role || person.role === role) &&
      [person.name, person.email, person.role_label, person.date]
        .join(' ')
        .toLocaleLowerCase('pl')
        .includes(search),
  );
  if (sort) {
    visible.sort((a, b) => a.name.localeCompare(b.name, 'pl') * (sort === 'name' ? 1 : -1));
  }
  const ids = visible.map((p) => p.id),
    chosen = visible.filter((person) => selected.has(person.id)),
    count = chosen.length,
    selectedPerson = count === 1 ? chosen[0] : undefined;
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
        listType="Udostępnienia"
        listCount={visible.length}
        selectionCount={count}
        switchOnSelection
        actions={actions}
        selectionActions={
          canManage ? (
            <>
              <button
                type="button"
                className="tasks-filter-button"
                aria-haspopup="dialog"
                disabled={busy || !selectedPerson?.can_role}
                onClick={(event) => selectedPerson && onEdit(selectedPerson, event.currentTarget)}
              >
                <Icon name="pencil" />
                Edytuj
              </button>
              <button
                type="button"
                className="tasks-filter-button"
                aria-haspopup="dialog"
                disabled={busy || !selectedPerson?.change_url}
                onClick={() => selectedPerson && onRemove(selectedPerson)}
              >
                <Icon name="trash-2" />
                Usuń
              </button>
            </>
          ) : undefined
        }
        filters={
          <DirectoryControls
            filter={{
              label: 'Rola członka',
              choices: roleChoices,
              value: role,
              onChange: (value) => {
                setRole(value);
                setSelected(new Set());
              },
            }}
            sort={{
              label: 'Sortowanie członków',
              choices: nameSortChoices,
              value: sort,
              onChange: (value) => {
                setSort(value);
                setSelected(new Set());
              },
            }}
          />
        }
        search={
          <label className="tasks-search-field tasks-project-search">
            <Icon name="search" />
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSelected(new Set());
              }}
              placeholder="Szukaj członków"
              aria-label="Szukaj członków"
            />
          </label>
        }
      />
      {visible.length ? (
        <div
          className={
            'tasks-table-wrap tasks-board tasks-directory-board tasks-directory-sheet tasks-project-sheet tasks-project-sheet--selectable workplace-team-sheet ' +
            'workplace-members-sheet app-data-table'
          }
          tabIndex={0}
          role="region"
          aria-label="Udostępnienia — tabela"
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget || busy) return;
            if ((event.ctrlKey || event.metaKey) && event.key === 'a') {
              event.preventDefault();
              setSelected(new Set(ids));
            } else if (event.key === 'Escape') setSelected(new Set());
          }}
        >
          <section className="tasks-directory-group" role="table" aria-label="Członkowie zespołu">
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
                  aria-label="Zaznacz wszystkich członków"
                  checked={count === visible.length}
                  disabled={busy}
                  onChange={(e) => setSelected(e.target.checked ? new Set(ids) : new Set())}
                />
              </span>

              {[
                ['person', 'Nazwa', 'users'],
                ['email', 'E-mail', 'mail'],
                ['role', 'Rola', 'user-round'],
                ['joined', 'Dołączono', 'calendar-days'],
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
                      aria-label={'Zaznacz członka ' + person.name}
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
        </div>
      ) : (
        <EmptyState
          illustration="people"
          title={search || role ? 'Nie znaleziono członków.' : 'Brak członków.'}
          description={
            search || role
              ? 'Zmień lub wyczyść filtry, aby zobaczyć inne wyniki.'
              : 'Tutaj pojawią się osoby, którym przyznano bezpośredni dostęp.'
          }
        />
      )}
    </>
  );
}
