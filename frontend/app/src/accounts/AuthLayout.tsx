import type { ReactNode } from 'react';

export function AuthLayout({
  screen,
  home,
  title,
  subtitle,
  navigation,
  showIntro = true,
  children,
}: {
  screen: 'account-auth' | 'account-workspace-picker' | 'account-join';
  home: string;
  title: string;
  subtitle?: string;
  navigation?: ReactNode;
  showIntro?: boolean;
  children: ReactNode;
}) {
  return (
    <main className="auth-shell" data-react-screen={screen}>
      <header className="auth-topbar">
        <a href={home} className="auth-brand" aria-label="Ancore — strona główna">
          <span className="auth-brand-mark" aria-hidden="true" />
          <span className="auth-brand-name">Ancore</span>
        </a>
        {navigation}
      </header>
      {showIntro ? (
        <div className="auth-intro">
          <p className="auth-intro-title">Zadania i pliki całego zespołu.</p>
          <p className="auth-intro-description">Planuj pracę i śledź postępy w swoim Workspace.</p>
        </div>
      ) : null}
      <div className="auth-content">
        <section className="auth-form-panel" aria-labelledby="auth-form-title">
          <div className="auth-form-inner">
            <header className="auth-form-header">
              <h1 id="auth-form-title" tabIndex={-1}>
                {title}
              </h1>
              {subtitle ? <p className="auth-form-subtitle">{subtitle}</p> : null}
            </header>
            {children}
          </div>
        </section>
      </div>
    </main>
  );
}
