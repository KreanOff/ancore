import { useCallback, useEffect, useState } from 'react';
import { EmbeddedForm, FieldControl, FormLayout, type FormDialogData } from '../forms/FormDialog';
import { PageHeader } from '../shared/PageHeader';
import { navigate, type PageProps } from '../shared/page';
import { useDirtyGuard } from '../shared/useDirtyGuard';
import { IconColorField } from './IconColorField';

type SettingsData = FormDialogData & { default_color: string };

export default function SettingsPage({ initial, csrfToken }: PageProps) {
  const data = initial.data as SettingsData;
  const [title, setTitle] = useState(initial.title);
  const [color, setColor] = useState(() =>
    String(data.form.fields.find((field) => field.name === 'color')?.value || data.default_color),
  );
  const [status, setStatus] = useState({ dirty: data.form.bound, pending: false });
  const [saved, setSaved] = useState(false);

  useDirtyGuard(status.dirty, status.pending);
  useEffect(() => {
    document.title = `${title} | ancore`;
  }, [title]);
  const onStateChange = useCallback((dirty: boolean, pending: boolean) => {
    setStatus({ dirty, pending });
    if (dirty || pending) setSaved(false);
  }, []);

  return (
    <div
      className="tasks-page work-page space-settings-page drive-settings-page"
      data-react-screen="drive-settings"
    >
      <PageHeader heading={<h1 className="tasks-topbar-title work-space-title">{title}</h1>} />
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
          actionsPosition="toolbar"
          embeddedToolbar={false}
          bodyClassName="documents-form space-settings-main app-form-avatar-layout"
          onStateChange={onStateChange}
          onCancel={() => navigate(data.return_url)}
          onSaved={(_url, result) => {
            const name = result.form?.fields.find((field) => field.name === 'name')?.value;
            if (typeof name === 'string') {
              setTitle(`Ustawienia dysku · ${name}`);
              window.dispatchEvent(
                new CustomEvent('ancore:drive-settings-saved', {
                  detail: { name, links: result.settings_links },
                }),
              );
            }
            setSaved(true);
          }}
          renderFields={(schema, visibility, markDirty) => {
            const colorField = schema.fields.find((field) => field.name === 'color');
            return (
              <>
                {colorField ? (
                  <div className="drive-settings-icon">
                    <IconColorField
                      field={colorField}
                      color={color}
                      defaultColor={data.default_color}
                      kind="library"
                      onChange={(value) => {
                        setColor(value);
                        markDirty();
                      }}
                    />
                  </div>
                ) : null}
                <div className="space-settings-fields">
                  <FormLayout
                    fields={schema.fields.filter((field) => field !== colorField)}
                    renderField={(field) =>
                      field.name === 'shared_with' ? (
                        <div
                          key={field.name}
                          className="app-form-wide"
                          hidden={visibility !== 'private'}
                        >
                          <FieldControl field={field} />
                        </div>
                      ) : (
                        <FieldControl key={field.name} field={field} />
                      )
                    }
                  />
                </div>
              </>
            );
          }}
        />
      </section>
    </div>
  );
}
