import { t } from './shared/i18n';
import { useEffect } from 'react';
import { setPageLocation, type Page, type PageProps } from './shared/page';
import { preloadable } from './shared/preload';
import { preloadSpaceView } from './spaces/views';
import type { DetailData } from './spaces/types';
const loaders: Record<string, () => Promise<{ default: React.ComponentType<PageProps> }>> = {
  calendar: () => import('./calendar/CalendarPage'),
  'for-you': () => import('./dashboard/ForYouPage'),
  settings: () => import('./dashboard/SettingsPage'),
  form: () => import('./forms/FormDialog'),
  'space-directory': () => import('./spaces/DirectoryPage'),
  'space-detail': () => import('./spaces/DetailPage'),
  'space-configuration': () => import('./spaces/ConfigurationPage'),
  'space-task': () => import('./tasks/TaskPage'),
  'space-task-edit': () => import('./tasks/EditPage'),
  'space-tags': () => import('./tags/TagsPage'),
  'filter-directory': () => import('./filters/DirectoryPage'),
  'filter-search': () => import('./filters/SearchPage'),
  'filter-settings': () => import('./filters/SettingsPage'),
  'pulpit-directory': () => import('./pulpits/DirectoryPage'),
  'pulpit-detail': () => import('./pulpits/DetailPage'),
  'pulpit-edit': () => import('./pulpits/EditPage'),
  'workspace-directory': () => import('./workspaces/DirectoryPage'),
  'workspace-form': () => import('./forms/FormDialog'),
  'resource-sharing': () => import('./workspaces/ResourceSharingPage'),
  'document-directory': () => import('./documents/DirectoryPage'),
  'drive-settings': () => import('./documents/SettingsPage'),
  'office-text': () => import('./documents/TextPage'),
  'office-suite': () => import('./documents/SuitePage'),
  'account-auth': () => import('./accounts/AuthPage'),
  'account-workspace-picker': () => import('./accounts/WorkspacePickerPage'),
  'account-join': () => import('./workspaces/JoinPage'),
  'account-profile': () => import('./accounts/ProfilePage'),
};
const components = new Map(Object.entries(loaders).map(([key, load]) => [key, preloadable(load)]));

function pageComponent(type: string) {
  const component = components.get(type);
  if (!component) throw new Error(t('Nieobsługiwany ekran aplikacji.'));
  return component;
}

export async function preloadPage(page: Page) {
  await Promise.all([
    pageComponent(page.type).preload(),
    page.type === 'space-detail' && preloadSpaceView((page.data as DetailData).view),
  ]);
}
export default function PageApp(props: PageProps) {
  useEffect(() => {
    document.title = `${props.initial.title} | ancore`;
  }, [props.initial.title]);
  useEffect(() => {
    if (!props.initial.corrected_page) return;
    const target = new URL(props.initial.url, location.origin);
    if (target.pathname !== location.pathname) return;
    target.hash = location.hash;
    if (target.href !== location.href) setPageLocation(target);
  }, [props.initial]);
  const Component = pageComponent(props.initial.type);
  return (
    <>
      <Component {...props} />
      {props.initial.read_only ? (
        <p className="workspace-read-only-hint" role="status">
          {t('Gość · dostęp tylko do odczytu')}
        </p>
      ) : null}
    </>
  );
}
