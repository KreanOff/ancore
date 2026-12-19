import { t } from './i18n';
import { useRef, useState, useLayoutEffect } from 'react';
import { Avatar, type AvatarData } from './Avatar';
import { Icon } from './Icon';
import { dateLabel } from '../spaces/types';
export interface MemberRow {
  id: number | string;
  user_id: number;
  name: string;
  email: string;
  avatar: AvatarData;
  role: string;
  role_label: string;
  created_at: string | null;
  can_change: boolean;
}
export function Members({
  members,
  busy,
  selection,
  changeableOnly = false,
}: {
  members: MemberRow[];
  busy: boolean;
  changeableOnly?: boolean;
  selection?: {
    selected: Set<number | string>;
    onChange: (next: Set<number | string>) => void;
  };
}) {
  const [localSelected, setLocalSelected] = useState<Set<number | string>>(() => new Set()),
    all = useRef<HTMLInputElement>(null);
  const currentSelection = selection?.selected ?? localSelected;
  const selectableIds = members
    .filter((member) => !changeableOnly || member.can_change)
    .map((member) => member.id);
  const selected = new Set(selectableIds.filter((id) => currentSelection.has(id)));
  const selectedCount = selected.size;
  function setSelected(next: Set<number | string>) {
    if (busy) return;
    const allowed = new Set(selectableIds.filter((id) => next.has(id)));
    if (selection) selection.onChange(allowed);
    else setLocalSelected(allowed);
  }
  useLayoutEffect(() => {
    if (all.current)
      all.current.indeterminate = selectedCount > 0 && selectedCount < selectableIds.length;
  }, [selectedCount, selectableIds.length]);
  return (
    <div
      className="tasks-table-wrap tasks-board tasks-directory-board tasks-directory-sheet tasks-project-sheet tasks-project-sheet--selectable workplace-team-sheet workplace-members-sheet app-data-table workplace-members-sheet--toolbar"
      tabIndex={0}
      role="region"
      aria-label={t('Członkowie — tabela')}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if ((event.ctrlKey || event.metaKey) && event.key === 'a') {
          event.preventDefault();
          setSelected(new Set(selectableIds));
        } else if (event.key === 'Escape') setSelected(new Set());
      }}
    >
      <section className="tasks-directory-group" role="table" aria-label={t('Członkowie zespołu')}>
        <div
          className="tasks-directory-header tasks-directory-sheet__header tasks-project-sheet__header app-table-header"
          role="row"
        >
          <span
            className="tasks-directory-header-select tasks-directory-sheet__cell tasks-project-sheet__cell"
            data-column="select"
            role="columnheader"
          >
            <input
              ref={all}
              type="checkbox"
              className="tasks-row-checkbox"
              aria-label={t('Zaznacz wszystkich członków')}
              checked={selectableIds.length > 0 && selectedCount === selectableIds.length}
              disabled={busy || selectableIds.length === 0}
              onChange={(event) =>
                setSelected(event.target.checked ? new Set(selectableIds) : new Set())
              }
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
          {members.map((member) => (
            <div
              className={`tasks-issue-row tasks-directory-row tasks-directory-sheet__row tasks-project-sheet__row app-table-row ${selected.has(member.id) ? 'checked' : ''}`}
              role="row"
              key={member.id}
            >
              <input
                type="checkbox"
                className="tasks-row-checkbox tasks-directory-sheet__cell tasks-project-sheet__cell"
                data-column="select"
                aria-label={t('Zaznacz członka {name}', { name: member.name })}
                checked={selected.has(member.id)}
                disabled={busy || (changeableOnly && !member.can_change)}
                onChange={(event) => {
                  const next = new Set(selected);
                  if (event.target.checked) next.add(member.id);
                  else next.delete(member.id);
                  setSelected(next);
                }}
              />

              <div
                className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                data-column="person"
                role="cell"
              >
                <Avatar data={member.avatar} className="tasks-directory-avatar" />
                <span className="workplace-team__name" title={member.name}>
                  {member.name}
                </span>
              </div>
              <span
                className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                data-column="email"
                role="cell"
                title={member.email}
              >
                <span className="workplace-team__name">{member.email}</span>
              </span>
              <span
                className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                data-column="role"
                role="cell"
              >
                {member.role_label}
              </span>
              <span
                className="tasks-directory-sheet__cell tasks-project-sheet__cell"
                data-column="joined"
                role="cell"
              >
                {dateLabel(member.created_at) || '—'}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
