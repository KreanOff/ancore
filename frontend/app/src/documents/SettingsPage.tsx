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
  const [color, setColor] = useState(() =>
    String(data.form.fields.find((field) => field.name === 'color')?.value || data.default_color),
  );
  const [status, setStatus] = useState({ dirty: data.form.bound, pending: false });
  const [saved, setSaved] = useState(false);

  useDirtyGuard(status.dirty, status.pending);
  useEffect(() => {
    document.title = `Ustawienia dysku · ${name} | ancore`;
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
      <PageHeader heading={<SettingsTitle context="Ustawienia dysku" name={name} />} />
      {saved ? (
        <p className="space-settings-message" role="status">
          Zapisano dysk.
        </p>
      ) : null}
      <section className="space-settings-panel" aria-label="Ustawienia">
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
            <div className="drive-settings-icon">
              <IconColorField
                field={field}
                color={color}
                defaultColor={data.default_color}
                kind="library"
                onChange={(value) => {
                  setColor(value);
                  markDirty();
                }}
              />
            </div>
          )}
        />
      </section>
    </div>
  );
}
