import type { ComponentType } from 'react';
import { t } from './i18n';

// Resolve code before replacing the current DOM. Each loader owns its component,
// so concurrent navigations cannot overwrite each other's screen.
export function preloadable<Props extends object>(
  load: () => Promise<{ default: ComponentType<Props> }>,
) {
  let Component: ComponentType<Props> | undefined;
  function View(props: Props) {
    if (!Component) throw new Error(t('Nieobsługiwany ekran aplikacji.'));
    return <Component {...props} />;
  }
  View.preload = async () => {
    if (!Component) Component = (await load()).default;
  };
  return View;
}
