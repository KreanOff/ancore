import type { PaginationData } from '../shared/Pagination';
import type { DirectoryQuery } from './useDirectoryQuery';
import type { AvatarData } from '../shared/Avatar';
import type { BannerCrop } from '../shared/banner-crop';
import type { FormSchema } from '../forms/FormDialog';
export interface WorkspaceForm extends FormSchema {
  automatic_avatar: AvatarData;
}
export interface Workspace {
  id: string;
  name: string;
  code: string;
  description: string;
  avatar: AvatarData;
  members: number;
  role: string;
  can_manage: boolean;
  settings_url: string;
  members_url: string;
  edit_url: string;
  can_delete: boolean;
  delete_url: string;
  delete_disabled_reason?: string;
  active: boolean;
  is_default: boolean;
  default_url: string;
  switch_url: string;
}
export interface Person {
  id: string;
  name: string;
  email: string;
  avatar: AvatarData;
  role: string;
  role_label: string;
  date: string;
  self?: boolean;
  change_url?: string;
  can_role?: boolean;
}
export interface SharingTeam {
  members_pagination: PaginationData;
  members_query: DirectoryQuery;
  member_roles: [string, string][];
  links_pagination: PaginationData;
  links_query: DirectoryQuery;
  name: string;
  can_manage: boolean;
  add_url: string;
  candidates_url: string;
  add_form: FormSchema | null;
  add_selected?: string[];
  members: Person[];
  link_form?: FormSchema | null;
  link_create_url?: string;
  invite_empty_illustration?: string;
  invite_links?: {
    id: string;
    url: string;
    role: string;
    role_key: string;
    date: string;
    uses: number;
    limit: number;
    revoke_url: string;
  }[];
}
export interface Team extends SharingTeam {
  id: string;
  code: string;
  description: string;
  is_owner: boolean;
  avatar: AvatarData;
  banner_url: string;
  banner_crop: BannerCrop;
  form: WorkspaceForm | null;
  update_url: string;
}
export type SharingTab = 'members' | 'links';
export type Tab = 'main' | SharingTab;
export interface SharingData {
  team: SharingTeam;
  tab: SharingTab;
  title: string;
  notice?: string;
  notice_url?: string;
  notice_link_label?: string;
  add_open?: boolean;
}
export interface DirectoryData {
  pagination: PaginationData;
  criteria: DirectoryQuery;
  base_url: string;
  settings_parent_url: string;
  empty_illustration: string;
  rows: Workspace[];
  create_form: WorkspaceForm;
  create_open: boolean;
  edit_open: boolean;
  tab: Tab;
  team: Team | null;
  add_open: boolean;
}
