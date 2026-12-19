import { t } from '../shared/i18n';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Modal } from '../shared/Modal';
import { Icon } from '../shared/Icon';
import { FieldLabel } from '../shared/FieldLabel';
import { SettingsIdentity, SettingsSection } from '../shared/SettingsForm';
import { WorkspaceNameButton } from '../shared/WorkspaceNameButton';
import { errorMessage } from '../shared/api';
import { PageError, pageRequest, type Page } from '../shared/page';
import AvatarControl from './AvatarControl';
import type { Field } from '../forms/FormDialog';
import type { DirectoryData, WorkspaceForm as Schema } from './types';

const WORKSPACE_NAME_MAX_LENGTH = 140;

function FieldErrors({ id, errors }: { id: string; errors?: string[] }) {
  return errors?.length ? (
    <div id={id} className="tasks-modal__errors" role="alert">
      {errors.map((message, index) => (
        <p key={index}>{message}</p>
      ))}
    </div>
  ) : null;
}

function ModuleFields({ field, id, create }: { field: Field; id: string; create: boolean }) {
  const selected = new Set(Array.isArray(field.value) ? field.value : []);
  const errorId = id + '-modules-error';
  const title = (
    <FieldLabel
      as={create ? 'div' : 'span'}
      label={<span id={id + '-modules-label'}>{field.label}</span>}
      helpText={field.help_text}
      helpId={id + '-modules-hint'}
      helpLabel={field.label}
    />
  );
  const controls = (
    <div className="tasks-form-field workplace-module-fields app-form-field app-form-wide">
      {create && title}
      <input type="hidden" name="modules_submitted" value="1" />
      <div
        className="workplace-module-grid"
        role="group"
        aria-labelledby={id + '-modules-label'}
        aria-describedby={field.help_text ? id + '-modules-hint' : undefined}
      >
        {(field.choices || []).map((choice) => {
          const controlId = id + '-module-' + choice.value;
          return (
            <label key={choice.value} className="workplace-module-card" htmlFor={controlId}>
              <Icon name={choice.icon || 'layers'} />
              <span className="workplace-module-card__body">
                <span className="workplace-module-card__name" id={controlId + '-label'}>
                  {choice.label}
                </span>
                <span
                  className="workplace-module-card__description"
                  id={controlId + '-description'}
                >
                  {choice.description}
                </span>
              </span>
              <span className="tasks-toggle workplace-module-card__toggle">
                <input
                  type="checkbox"
                  role="switch"
                  name={field.name}
                  id={controlId}
                  value={choice.value}
                  defaultChecked={selected.has(choice.value)}
                  disabled={field.disabled}
                  aria-labelledby={controlId + '-label'}
                  aria-describedby={
                    controlId + '-description' + (field.errors.length ? ` ${errorId}` : '')
                  }
                  aria-invalid={field.errors.length > 0}
                />
                <span aria-hidden="true" />
              </span>
            </label>
          );
        })}
      </div>
      <FieldErrors id={errorId} errors={field.errors} />
    </div>
  );
  return create ? controls : <SettingsSection title={title}>{controls}</SettingsSection>;
}
export function ErrorList({ schema, message = '' }: { schema?: Schema | null; message?: string }) {
  const labels: Record<string, string> = { name: t('Nazwa miejsca pracy'), description: t('Opis') };
  const errors = [
    ...(message ? [message] : []),
    ...(schema?.errors || []),
    ...(schema?.fields.flatMap((field) =>
      field.errors.map((error) => (labels[field.name] || field.label) + ': ' + error),
    ) || []),
  ];
  return errors.length ? (
    <div className="tasks-modal__errors" role="alert">
      {errors.map((text, index) => (
        <p key={index}>{text}</p>
      ))}
    </div>
  ) : null;
}
export function CrumbHeader({
  title,
  close,
  create = false,
}: {
  title: string;
  close: () => void;
  create?: boolean;
}) {
  return (
    <header
      className={
        'tasks-modal__header tasks-issue-modal__header ' +
        (create
          ? 'tasks-project-create-modal__header workplace-create-modal__header'
          : 'tasks-project-edit-modal__header workplace-edit-modal__header')
      }
    >
      <div className="tasks-issue-modal__crumbs">
        <button
          type="button"
          className="tasks-issue-close"
          aria-label={t('Zamknij')}
          title={t('Zamknij')}
          onClick={close}
        >
          <Icon name="arrow-left" />
        </button>
        <span className="tasks-issue-divider" />
        <strong>{title}</strong>
      </div>
    </header>
  );
}
export function SettingsFields({
  schema,
  id,
  name,
  description,
  setName,
  setDescription,
  code = '',
  readonly = false,
  create = false,
}: {
  schema: Schema | null;
  id: string;
  name: string;
  description: string;
  setName: (v: string) => void;
  setDescription: (v: string) => void;
  code?: string;
  readonly?: boolean;
  create?: boolean;
}) {
  const modules = schema?.fields.find((field) => field.name === 'enabled_modules');
  const nameErrors = schema?.fields.find((field) => field.name === 'name')?.errors;
  const descriptionErrors = schema?.fields.find((field) => field.name === 'description')?.errors;
  const nameInput = useRef<HTMLInputElement>(null);
  const nameId = id + '-name';
  const nameControl = (
    <input
      ref={nameInput}
      id={nameId}
      aria-invalid={!!nameErrors?.length}
      aria-describedby={nameErrors?.length ? nameId + '-error' : undefined}
      name="name"
      className="tasks-inline-input workplace-create-modal__name-input workplace-create-modal__text-input"
      placeholder={t('Nazwa miejsca pracy')}
      autoComplete="off"
      maxLength={WORKSPACE_NAME_MAX_LENGTH}
      value={name}
      onChange={(e) => setName(e.target.value)}
      readOnly={readonly}
      required
    />
  );
  const avatar =
    schema && !readonly ? <AvatarControl schema={schema} formId={id} create={create} /> : null;
  const nameField = (
    <div className="tasks-form-field app-form-field">
      <FieldLabel
        htmlFor={nameId}
        label={t('Nazwa miejsca pracy')}
        required={!create && !readonly}
      />
      {create && !readonly ? (
        <div className="workplace-name-control">
          {nameControl}
          <WorkspaceNameButton
            className="tasks-icon-button"
            inputId={nameId}
            onClick={() => {
              const suggestion = window.AncoreWorkspaceNames?.suggest(name);
              if (!suggestion) return;
              setName(suggestion);
              nameInput.current?.focus({ preventScroll: true });
            }}
          />
        </div>
      ) : (
        nameControl
      )}
      <FieldErrors id={nameId + '-error'} errors={nameErrors} />
    </div>
  );
  const descriptionField = (
    <div className="tasks-form-field app-form-field app-form-description">
      <label htmlFor={id + '-description'}>{t('Opis')}</label>
      <textarea
        id={id + '-description'}
        name="description"
        aria-invalid={!!descriptionErrors?.length}
        aria-describedby={descriptionErrors?.length ? id + '-description-error' : undefined}
        className="tasks-inline-input tasks-modal-textarea workplace-create-modal__text-input workplace-create-modal__textarea"
        rows={3}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder={t('Dodaj krótki opis miejsca pracy…')}
        readOnly={readonly}
      />
      <FieldErrors id={id + '-description-error'} errors={descriptionErrors} />
    </div>
  );
  const codeField = (
    <div className="tasks-form-field workplace-edit-modal__code-field app-form-field">
      <FieldLabel
        htmlFor={id + '-code'}
        label={t('Kod miejsca pracy')}
        helpText={t(
          'Stały, unikatowy identyfikator Workspace. Zmiana nazwy nie zmienia kodu ani adresu.',
        )}
        helpId={id + '-code-hint'}
        helpLabel={t('Kod miejsca pracy')}
      />
      <input
        id={id + '-code'}
        aria-label={t('Kod miejsca pracy')}
        className="tasks-inline-input"
        value={code || t('Generowany automatycznie')}
        readOnly
        aria-describedby={id + '-code-hint'}
      />
    </div>
  );
  const moduleFields =
    modules && !readonly ? <ModuleFields field={modules} id={id} create={create} /> : null;
  if (!create) {
    return (
      <>
        <SettingsIdentity
          visual={avatar}
          fields={
            <>
              {nameField}
              {codeField}
            </>
          }
        >
          {descriptionField}
        </SettingsIdentity>
        {moduleFields}
      </>
    );
  }
  return (
    <div className="workplace-modal__content app-form-avatar-layout" data-profile-photo-layout>
      {avatar}
      <div className="workplace-modal__details app-form-layout">
        <div className="app-form-heading">{nameField}</div>
        <span className="u-sr-only" aria-live="polite">
          {name.length}/{WORKSPACE_NAME_MAX_LENGTH}
        </span>
        {descriptionField}
        {codeField}
        {moduleFields}
      </div>
    </div>
  );
}
export function fieldValue(schema: Schema, name: string) {
  const v = schema.fields.find((field) => field.name === name)?.value;
  return Array.isArray(v) ? v[0] || '' : v || '';
}
export default function CreateDialog({
  schema: initial,
  api,
  token,
  action,
  onClose,
  onSaved,
}: {
  schema: Schema;
  api: string;
  token: string;
  action: string;
  onClose: () => void;
  onSaved: (url: string) => unknown;
}) {
  const [schema, setSchema] = useState(initial),
    [name, setName] = useState(fieldValue(initial, 'name')),
    [description, setDescription] = useState(fieldValue(initial, 'description')),
    [dirty, setDirty] = useState(initial.bound),
    [pending, setPending] = useState(false),
    [error, setError] = useState('');
  const [life] = useState(() => new AbortController());
  const sending = useRef(false);
  useEffect(() => () => life.abort(), [life]);
  function changeName(value: string) {
    setName(value);
    setDirty(true);
    if (!value.trim() || value.length > WORKSPACE_NAME_MAX_LENGTH) return;
    const field = schema.fields.find((item) => item.name === 'name');
    if (!field?.errors.length) return;
    setSchema({
      ...schema,
      fields: schema.fields.map((item) => (item === field ? { ...item, errors: [] } : item)),
    });
  }
  return (
    <Modal
      title={t('Nowe miejsce pracy')}
      className="tasks-project-modal tasks-project-create-modal tasks-issue-modal workplace-create-modal"
      dialogClassName="tasks-project-modal__dialog tasks-project-create-modal__dialog tasks-issue-modal__dialog workplace-create-modal__dialog"
      header={(close) => <CrumbHeader title={t('Nowe miejsce pracy')} create close={close} />}
      dirty={dirty}
      pending={pending}
      onClose={() => {
        life.abort();
        onClose();
      }}
    >
      <form
        id="workspace-create-form"
        className="tasks-modal__form tasks-project-modal__form tasks-project-create-modal__form tasks-issue-modal__form workplace-create-modal__form"
        onInput={() => setDirty(true)}
        onChange={() => setDirty(true)}
        onSubmit={async (e) => {
          e.preventDefault();
          if (sending.current) return;
          sending.current = true;
          const body = new FormData(e.currentTarget);
          setPending(true);
          setError('');
          try {
            const result = await pageRequest<{ redirect: string }>(
              api,
              action,
              token,
              life.signal,
              body,
            );
            if (life.signal.aborted) return;
            flushSync(() => {
              setPending(false);
              setDirty(false);
            });
            await onSaved(result.redirect);
          } catch (error) {
            if (life.signal.aborted) return;
            if (error instanceof PageError) {
              const corrected = ((error.data as unknown as Page).data as DirectoryData)
                ?.create_form;
              if (corrected) {
                setSchema(corrected);
                return;
              }
            }
            setError(errorMessage(error));
          } finally {
            sending.current = false;
            setPending(false);
          }
        }}
      >
        <div className="tasks-modal__body tasks-project-modal__body tasks-project-create-modal__body tasks-issue-modal__body workplace-create-modal__body">
          <ErrorList schema={schema} message={error} />
          <fieldset className="resources-react-fieldset" disabled={pending}>
            <SettingsFields
              schema={schema}
              id="workspace-create-form"
              name={name}
              description={description}
              setName={changeName}
              setDescription={setDescription}
              create
            />
          </fieldset>
        </div>
        <footer className="tasks-modal__footer tasks-project-create-modal__footer tasks-issue-modal__footer workplace-create-modal__footer">
          <button
            type="button"
            className="btn btn-secondary app-action-pill"
            disabled={pending}
            onClick={(e) =>
              window.AncoreTaskModals?.close(e.currentTarget.closest('.tasks-modal') as HTMLElement)
            }
          >
            {t('Anuluj')}
          </button>
          <button type="submit" className="tasks-modal__submit" disabled={pending || !name.trim()}>
            {pending ? t('Tworzenie…') : t('Utwórz miejsce pracy')}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
