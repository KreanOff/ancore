import { t } from './i18n';
import type { ReactNode } from 'react';
import { Avatar } from './Avatar';
import { LocalDirectoryTable } from './LocalDirectoryTable';
import type { MemberRow } from './Members';
import { dateLabel } from '../spaces/types';

const columns = [
  { key: 'person', label: t('Nazwa'), icon: 'users', width: 250 },
  { key: 'email', label: 'E-mail', icon: 'mail', width: 320, grow: true },
  { key: 'role', label: t('Rola'), icon: 'user-round', width: 160, filterable: true },
  { key: 'joined', label: t('Dołączono'), icon: 'calendar-days', width: 150 },
];

export function MemberDirectory({
  members,
  busy,
  selectable = true,
  selected,
  onSelect,
  controls,
  context,
  actions,
  selectionActions,
  segment = 'space-settings-members',
  label = t('Członkowie przestrzeni'),
  listType = t('Członkowie'),
  children,
}: {
  controls?: ReactNode;
  context?: ReactNode;
  actions?: ReactNode;
  selectionActions?: ReactNode;
  segment?: string;
  label?: string;
  listType?: string;
  children?: ReactNode;
  members: MemberRow[];
  busy: boolean;
  selectable?: boolean;
  selected: Set<number | string>;
  onSelect: (next: Set<number | string>) => void;
}) {
  return (
    <LocalDirectoryTable
      columns={columns}
      segment={segment}
      label={label}
      listType={listType}
      searchLabel={t('Szukaj osób')}
      emptyLabel={t('Brak członków.')}
      emptyDescription={t('Tutaj pojawią się osoby, którym przyznano bezpośredni dostęp.')}
      busy={busy}
      selectable={selectable}
      selected={selected}
      onSelect={onSelect}
      controls={controls}
      context={context}
      actions={actions}
      selectionActions={selectionActions}
      rows={members.map((member) => ({
        id: member.id,
        label: member.name,
        sortValues: { joined: member.created_at || '' },
        values: {
          person: member.name,
          email: member.email,
          role: member.role_label,
          joined: dateLabel(member.created_at) || '—',
        },
        cells: {
          person: (
            <>
              <Avatar data={member.avatar} className="tasks-directory-avatar" />
              <span className="workplace-team__name">{member.name}</span>
            </>
          ),
        },
      }))}
    >
      {children}
    </LocalDirectoryTable>
  );
}
