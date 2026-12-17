import type { ReactNode } from 'react';

export function PageHeaderBanner({ url, preset }: { url?: string; preset?: string }) {
  return (
    <div className="app-page-banner" aria-hidden="true" data-banner={preset}>
      {url && (
        <img
          key={url}
          src={url}
          alt=""
          draggable={false}
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
        />
      )}
    </div>
  );
}

export function PageHeader({
  heading,
  actions,
  navigation,
  label,
  className = '',
  groupClassName = '',
  as: Element = 'header',
}: {
  heading: ReactNode;
  actions?: ReactNode;
  navigation?: ReactNode;
  label?: string;
  className?: string;
  groupClassName?: string;
  as?: 'header' | 'div';
}) {
  const Titlebar = navigation ? 'div' : Element;
  const titlebar = (
    <Titlebar
      className={`tasks-topbar tasks-topbar--directory tasks-topbar--project-directory app-page-header ${className}`}
      aria-label={label}
    >
      <div className="tasks-titlebar-left">{heading}</div>
      {actions ? <div className="tasks-titlebar-actions">{actions}</div> : null}
    </Titlebar>
  );
  return navigation ? (
    <Element className={`app-page-header-group ${groupClassName}`}>
      {titlebar}
      {navigation}
    </Element>
  ) : (
    titlebar
  );
}
