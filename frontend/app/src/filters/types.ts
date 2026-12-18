import type { ToolbarQueryOptionsData } from '../shared/DirectoryToolbar';
import type { Field, FormDialogData, FormSchema } from '../forms/FormDialog';
import type { PaginationData } from '../shared/Pagination';
import type { MemberRow } from '../shared/Members';
import type { Item } from '../spaces/types';
export interface SavedFilter {
  id: number;
  name: string;
  key: string;
  icon: 'filter';
  color: string;
  description: string;
  query: string;
  author: string;
  visibility: string;
  visibility_label: string;
  revision: number;
  favorite: boolean;
  editable: boolean;
  query_editable: boolean;
  deletable: boolean;
  url: string;
  edit_url: string;
  favorite_url: string;
  delete_url: string;
}
export interface DirectoryData {
  settings_directory?: boolean;
  tab: string;
  query: string;
  visibility: string;
  sort: string;
  toolbar: ToolbarQueryOptionsData;
  filters_url: string;
  search_url: string;
  list_url: string;
  results: SavedFilter[];
  pagination: PaginationData;
  illustration: string;
  modal: FormDialogData | null;
}
export interface SearchData {
  jql: string;
  search_error: string;
  basic_available: boolean;
  changed: boolean;
  can_save: boolean;
  result_status: string;
  result_status_choices: [string, string][];
  search_url: string;
  filters_url: string;
  list_url: string;
  clear_url: string;
  save_as_url: string;
  saved_filter: SavedFilter | null;
  form: FormSchema;
  items: Item[];
  pagination: PaginationData;
  modal: FormDialogData | null;
}

export interface SettingsData extends FormDialogData {
  tab: 'main' | 'members';
  settings_url: string;
  filter_team: { url: string; data: FilterTeam };
}

export interface FilterRule {
  join: 'AND' | 'OR';
  field: string;
  operator: string;
  values: string[];
  functions: boolean[];
}

export interface RuleField {
  name: string;
  label: string;
  operators: string[];
  kind: 'choice' | 'text' | 'date';
  choices: (NonNullable<Field['choices']>[number] & { function?: boolean })[];
}

export interface FilterRuleEditor {
  fields: RuleField[];
  rules: FilterRule[];
  order: string;
  expression: string;
}

export interface FilterTeam {
  name: string;
  can_manage: boolean;
  is_owner: boolean;
  members: MemberRow[];
  share_form: FormSchema;
  visibility: string;
  revision: number;
  previous_revision?: number;
}
