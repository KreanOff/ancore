import { LanguageSwitch } from './LanguageSwitch';
import { t } from '../shared/i18n';
import type { ReactNode } from 'react';

export function AuthLayout({
  csrfToken,
  screen,
  home,
  title,
  kicker,
  subtitle,
  navigation,
  showIntro = true,
  children,
}: {
  csrfToken: string;
  screen: 'account-auth' | 'account-workspace-picker' | 'account-join';
  home: string;
  title: string;
  kicker?: string;
  subtitle?: string;
  navigation?: ReactNode;
  showIntro?: boolean;
  children: ReactNode;
}) {
  const year = String(new Date().getFullYear());
  return (
    <main className="auth-shell" data-react-screen={screen}>
      <header className="auth-topbar">
        <a href={home} className="auth-brand" aria-label={t('Ancore — strona główna')}>
          <span className="auth-brand-mark" aria-hidden="true" />
          <span className="u-sr-only">Ancore</span>
        </a>
        {navigation}
        <LanguageSwitch csrfToken={csrfToken} variant="auth" />
      </header>
      {showIntro ? (
        <div className="auth-intro">
          <p className="auth-intro-title">{t('Zadania i pliki całego zespołu.')}</p>
          <span className="auth-serial" aria-hidden="true">
            ANC / 01 — {year.slice(-2)}
          </span>
        </div>
      ) : null}
      <div className="auth-content">
        <section className="auth-form-panel" aria-labelledby="auth-form-title">
          <div className="auth-form-inner">
            <header className="auth-form-header">
              {kicker ? <p className="auth-kicker">{kicker}</p> : null}
              <h1 id="auth-form-title" tabIndex={-1}>
                {title}
              </h1>
              {subtitle ? <p className="auth-form-subtitle">{subtitle}</p> : null}
            </header>
            {children}
          </div>
        </section>
      </div>
      <footer className="auth-signature" aria-hidden="true">
        Ancore &nbsp; / &nbsp; {year}
      </footer>
    </main>
  );
}
