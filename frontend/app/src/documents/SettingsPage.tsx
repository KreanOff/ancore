import { t } from '../shared/i18n';
import { SettingsTitle } from '../shared/SettingsForm';
import { useCallback, useEffect, useState } from 'react';
import { EmbeddedForm, type FormDialogData } from '../forms/FormDialog';
import { PageHeader } from '../shared/PageHeader';
import { navigate, type PageProps } from '../shared/page';
import { useDirtyGuard } from '../shared/useDirtyGuard';
import { IconColorField } from './IconColorField';

type SettingsData = FormDialogData & { default_color: string };

export default function SettingsPage({ initial, csrfToken }: PageProps) {
  const data = initial.data as SettingsData;
  const [name, setName] = useState(() =>
    String(data.form.fields.find((field) => field.name === 'name')?.value || ''),
  );
  const [status, setStatus] = useState({ dirty: data.form.bound, pending: false });
  const [saved, setSaved] = useState(false);

  useDirtyGuard(status.dirty, status.pending);
  useEffect(() => {
    document.title = t('Ustawienia dysku · {name} | ancore', { name });
  }, [name]);
  const onStateChange = useCallback((dirty: boolean, pending: boolean) => {
    setStatus({ dirty, pending });
    if (dirty || pending) setSaved(false);
  }, []);

  return (
    <div
      className="tasks-page work-page space-settings-page drive-settings-page"
      data-react-screen="drive-settings"
    >
      <PageHeader heading={<SettingsTitle context={t('Ustawienia dysku')} name={name} />} />
      {saved ? (
        <p className="space-settings-message" role="status">
          {t('Zapisano dysk.')}
        </p>
      ) : null}
      <section className="space-settings-panel" aria-label={t('Ustawienia')}>
        <EmbeddedForm
          data={data}
          api={initial.api_url}
          csrfToken={csrfToken}
          variant="settings"
          onStateChange={onStateChange}
          onCancel={() => navigate(data.return_url)}
          onSaved={(_url, result) => {
            const name = result.form?.fields.find((field) => field.name === 'name')?.value;
            if (typeof name === 'string') {
              setName(name);
              window.dispatchEvent(
                new CustomEvent('ancore:drive-settings-saved', {
                  detail: { name, links: result.settings_links },
                }),
              );
            }
            setSaved(true);
          }}
          renderColorField={(field, markDirty) => (
            <IconColorField
              field={field}
              defaultColor={data.default_color}
              kind="library"
              onChange={markDirty}
            />
          )}
        />
      </section>
    </div>
  );
}
