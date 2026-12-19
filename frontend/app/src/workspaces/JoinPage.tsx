import { t } from '../shared/i18n';
import { useState } from 'react';
import { AuthLayout } from '../accounts/AuthLayout';
import { pageRequest, type PageProps } from '../shared/page';
import { errorMessage } from '../shared/api';

export default function JoinPage({ initial, csrfToken }: PageProps) {
  const data = initial.data as {
    name: string;
    role: string;
    title?: string;
    workspace?: string;
    error: string;
    authenticated: boolean;
    urls: { home: string; login: string; profile: string; register?: string };
  };
  const [pending, setPending] = useState(false),
    [error, setError] = useState(data.error);
  const title = data.title || t('Dołącz do Workspace');
  const subtitle = [data.name, data.role, data.workspace].filter(Boolean).join(' · ');
  return (
    <AuthLayout
      screen="account-join"
      csrfToken={csrfToken}
      home={data.urls.home}
      title={title}
      subtitle={subtitle}
      showIntro={false}
    >
      {error ? (
        <div className="auth-alert" role="alert">
          {error}
        </div>
      ) : data.authenticated ? (
        <form
          className="auth-form"
          method="post"
          aria-busy={pending}
          onSubmit={async (event) => {
            event.preventDefault();
            if (pending) return;
            setPending(true);
            try {
              const response = await pageRequest<{
                redirect?: string;
                data?: { error?: string };
              }>(
                initial.api_url,
                initial.url,
                csrfToken,
                new AbortController().signal,
                new FormData(event.currentTarget),
              );
              if (response.redirect) location.assign(response.redirect);
              else {
                setError(response.data?.error || t('Link do dołączenia jest niedostępny.'));
                setPending(false);
              }
            } catch (reason) {
              setError(errorMessage(reason));
              setPending(false);
            }
          }}
        >
          <input type="hidden" name="csrfmiddlewaretoken" value={csrfToken} />
          <button className="auth-submit" type="submit" disabled={pending}>
            <span className="auth-submit-label">{pending ? t('Dołączanie…') : title}</span>
          </button>
        </form>
      ) : (
        <>
          <p>
            {t('Zaloguj się')}
            {data.urls.register ? ' ' + t('lub utwórz konto') : ''}
            {data.workspace
              ? t(', aby sprawdzić dostęp do Workspace {workspace} i potwierdzić dołączenie.', {
                  workspace: data.workspace,
                })
              : t(', aby dołączyć do Workspace.')}
          </p>
          <p>
            <a href={data.urls.login}>{t('Zaloguj się')}</a>
            {data.urls.register ? (
              <>
                {' · '}
                <a href={data.urls.register}>{t('Utwórz konto')}</a>
              </>
            ) : null}
          </p>
        </>
      )}
      {error && data.authenticated ? (
        <p>
          <a href={data.urls.profile}>{t('Przejdź do profilu')}</a>
        </p>
      ) : null}
    </AuthLayout>
  );
}
