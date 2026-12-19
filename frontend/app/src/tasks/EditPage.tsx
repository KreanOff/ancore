import { t } from '../shared/i18n';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { EmbeddedForm, type FormDialogData, type FormSchema } from '../forms/FormDialog';
import { Icon } from '../shared/Icon';
import { PageHeader } from '../shared/PageHeader';
import { navigate, type PageProps } from '../shared/page';
import { useDirtyGuard } from '../shared/useDirtyGuard';

export default function EditPage({ initial, csrfToken }: PageProps) {
  const data = initial.data as FormDialogData;
  const panel = useRef<HTMLElement>(null);
  const initialValues = useRef<FormData>();
  const editedFields = useRef(new Set<string>());
  const [state, setState] = useState({ dirty: data.form.bound, pending: false });
  useDirtyGuard(state.dirty, state.pending);
  const report = useCallback(
    (dirty: boolean, pending: boolean) => setState({ dirty, pending }),
    [],
  );

  useLayoutEffect(() => {
    const form = panel.current?.querySelector('form');
    if (!form) return;
    initialValues.current = new FormData(form);
    function markEdited(event: Event) {
      const name = event.target instanceof HTMLElement && event.target.getAttribute('name');
      if (name) editedFields.current.add(name);
    }
    form.addEventListener('input', markEdited);
    form.addEventListener('change', markEdited);
    return () => {
      form.removeEventListener('input', markEdited);
      form.removeEventListener('change', markEdited);
    };
  }, []);

  function prepareSubmit(values: FormData, schema: FormSchema) {
    // A native submission can mount this page with an already edited draft.
    if (data.form.bound) return true;
    const baseline = initialValues.current;
    if (!baseline) return false;
    // Keep unedited properties at their current server values, including the exact date instants.
    const changed = schema.fields.filter((field) => {
      if (field.hidden || field.disabled || !editedFields.current.has(field.name)) return false;
      const before = baseline.getAll(field.name);
      const after = values.getAll(field.name);
      return (
        before.length !== after.length || before.some((value, index) => value !== after[index])
      );
    });
    values.set('autosave_fields', JSON.stringify(changed.map((field) => field.name)));
    return true;
  }

  function returnAfterSave(url: string) {
    const form = panel.current?.querySelector('form');
    if (form) initialValues.current = new FormData(form);
    editedFields.current.clear();
    return navigate(url);
  }

  return (
    <div
      className="tasks-page work-page space-settings-page work-task-edit-page"
      data-react-screen="space-task-edit"
    >
      <PageHeader
        heading={
          <>
            <a
              className="tasks-issue-close"
              href={data.return_url}
              aria-label={t('Wróć do zadania')}
            >
              <Icon name="arrow-left" />
            </a>
            <h1 className="tasks-topbar-title work-space-title">{data.title}</h1>
          </>
        }
      />
      <section ref={panel} className="space-settings-panel" aria-label={t('Dane zadania')}>
        <EmbeddedForm
          data={data}
          api={initial.api_url}
          csrfToken={csrfToken}
          variant="toolbar"
          onStateChange={report}
          onSaved={returnAfterSave}
          onCancel={() => void navigate(data.return_url)}
          prepareSubmit={prepareSubmit}
        />
      </section>
    </div>
  );
}
