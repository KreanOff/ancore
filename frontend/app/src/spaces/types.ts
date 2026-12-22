import { locale } from '../shared/i18n';
import type { AvatarData } from '../shared/Avatar';
import type { PaginationData } from '../shared/Pagination';
import type { FormDialogData } from '../forms/FormDialog';
import type { ShellData } from '../shell/navigation-types';
import type { Space } from './DirectoryPage';
export interface Status {
  key: string;
  label: string;
  category: string;
  color?: string;
  count: number;
  loaded_count?: number;
  more_url?: string;
  create_item_url?: string;
  wip_limit?: number | null;
  wip_count?: number;
  flow_stage?: 'queue' | 'active' | 'done';
  policy?: string;
}
export interface TaskRowData {
  key: string;
  title: string;
  url: string;
  status_label: string;
  status_color?: string;
  category: string;
  priority: string;
  priority_label: string;
  type_label: string;
  type_icon: string;
  type_color?: string;
  points: number | null;
  assignee: { label: string; avatar: AvatarData } | null;
  tags_count: number;
  attachments_count: number;
  due_at: string | null;
  due_urgency: string;
  scrum: boolean;
  blocked?: { reason: string } | null;
}
export interface Item extends TaskRowData {
  id: number;
  task_id: number;
  edit_url: string;
  action_url: string;
  block_url?: string;
  editable: boolean;
  rank: number;
  sprint_id: number | null;
  status: string;
  status_icon: string;
  status_order: number;
  transitions: (Status & { icon: string })[];
  work_type: string;
  task_type?: string;
  task_type_label?: string;
  task_group?: string;
  task_group_label?: string;
  in_backlog: boolean;
  start_at: string | null;
  start_on: string | null;
  end_on?: string | null;
  blocked?: {
    reason: string;
    at: string;
    by: string | null;
    responsible: { id: number; label: string } | null;
  } | null;
  blocked_revision?: number;
  flow?: {
    started_at: string | null;
    stage_entered_at: string | null;
    finished_at: string | null;
  };
  update_dates_url?: string;
  timeline: { start: string; end: string; left: string; width: string };
}
export interface Totals {
  total: number;
  points: number;
  finished: number;
  finished_points: number;
  unestimated: number;
}
export interface Sprint {
  id: number;
  name: string;
  goal: string;
  state: string;
  state_label: string;
  start_on: string;
  end_on: string;
  action_url: string;
  edit_url: string;
  start_url: string;
  complete_url: string;
  create_item_url: string;
  planning: Totals;
  visible_count: number;
  finished_count: number;
  pagination: PaginationData | null;
}
interface Distribution {
  key?: string;
  label: string;
  count: number;
  percent: number;
  url: string;
  icon?: string;
  color?: string;
  avatar?: AvatarData;
}
export interface Summary {
  dashboard: import('./SummaryDashboard').SummaryDashboardData;
  metrics: { key: string; label: string; icon: string; count: number; url: string }[];
  list_url: string;
  total: number;
  status_total: number;
  open_total: number;
  statuses: (Status & { url: string; path: string; arc: string; gap: string; offset: string })[];
  activities: {
    id: number;
    url: string;
    avatar: AvatarData;
    actor: string;
    action: string;
    key: string;
    title: string;
    created_at: string;
  }[];
  priority_axis: { max: number; middle: number };
  priorities: { key: string; label: string; count: number; url: string; height: string }[];
  types: Distribution[];
  workload: Distribution[];
  epics: {
    url: string;
    key: string;
    title: string;
    closed: number;
    total: number;
    percent: number;
  }[];
}
export interface DetailData {
  settings_parent_url?: string;
  settings_links?: NonNullable<ShellData['space_settings']>['links'];
  reports: import('./ReportsView').ReportsData | null;
  team: import('../shared/AccessEditor').AccessTeam;
  team_url: string;
  space: Space;
  view: string;
  navigation: { key: string; label: string; icon: string; url: string }[];
  can_manage: boolean;
  can_configure: boolean;
  can_edit: boolean;
  create_item_url: string;
  sprint_create_url: string;
  edit_url: string;
  configuration_url: string;
  member_url: string;
  bulk_plan_url: string;
  backlog_create_url: string;
  configuration: { name: string; shared: boolean };
  summary: Summary | null;
  items: Item[];
  item_count: number;
  stats: { all: number; closed: number; overdue: number; points: number };
  status_counts: Status[];
  columns: Status[];
  sprints: Sprint[];
  active_sprint: Sprint | null;
  backlog_totals: Totals;
  backlog_pagination: PaginationData | null;
  timeline: {
    start: string;
    end: string;
    count: number;
  } | null;
  pagination: PaginationData | null;
  filters: Record<string, string>;
  sort: {
    value: string;
    field: string;
    direction: string;
    label: string;
    manual: boolean;
    default: string;
    fields: { value: string; label: string; icon: string }[];
  };
  summary_filter_label: string;
  filter_options: Record<string, [string, string][]>;
  filter_values?: Partial<Record<string, string[]>>;
  status_appearance?: Record<string, { color: string; icon: string }>;
  type_icons?: Record<string, string>;
  type_colors?: Record<string, string>;
  members: {
    id: number;
    name: string;
    avatar: AvatarData;
    role: string;
    can_remove: boolean;
    remove_url: string;
  }[];
  private_owner: string;
  modal: FormDialogData | null;
}
const dateOptions: Intl.DateTimeFormatOptions = {
  timeZone: 'Europe/Warsaw',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
};
let dateFormat: Intl.DateTimeFormat | undefined;
let dateTimeFormat: Intl.DateTimeFormat | undefined;

export function dateLabel(value: string | Date | null, time = false) {
  if (!value) return '';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return date.toString();
  if (time) {
    dateTimeFormat ??= new Intl.DateTimeFormat(locale, {
      ...dateOptions,
      hour: '2-digit',
      minute: '2-digit',
    });
    return dateTimeFormat.format(date);
  }
  dateFormat ??= new Intl.DateTimeFormat(locale, dateOptions);
  return dateFormat.format(date);
}
