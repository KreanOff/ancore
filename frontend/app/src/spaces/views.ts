import { preloadable } from '../shared/preload';

export const SettingsPage = preloadable(() => import('./SettingsPage'));
export const ReportsView = preloadable(() => import('./ReportsView'));
export const Summary = preloadable(() => import('./Summary'));
export const Timeline = preloadable(() => import('./TimelineView'));

export function preloadSpaceView(view: string) {
  switch (view) {
    case 'settings':
      return SettingsPage.preload();
    case 'reports':
      return ReportsView.preload();
    case 'overview':
      return Summary.preload();
    case 'timeline':
      return Timeline.preload();
  }
}
