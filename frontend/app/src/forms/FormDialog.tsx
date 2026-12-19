import { t } from '../shared/i18n';
import {
  lazy,
  Suspense,
  useCallback,
  type FormEvent,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';
import { IconColorField } from '../documents/IconColorField';
import { Avatar, type AvatarData } from '../shared/Avatar';
import { Icon } from '../shared/Icon';
import { SettingsActions, SettingsBody } from '../shared/SettingsForm';
import { SettingsBanner, type BannerSettings, writeBannerDraft } from './SettingsBanner';
import { type BannerDraft, useBannerPreview } from '../shared/banner-upload';
import { SettingsLayout } from './SettingsLayout';
import { FieldLabel } from '../shared/FieldLabel';
import EmojiPicker, { type EmojiPickerConfig } from '../shared/EmojiPicker';
import { Modal } from '../shared/Modal';
import { LoadingOverlay } from '../shared/LoadingOverlay';
import { type PageProps, navigate, PageError, pageRequest } from '../shared/page';
import { errorMessage } from '../shared/api';
import AvatarControl, { type AvatarForm } from '../shared/AvatarControl';
import type { FilterRuleEditor, FilterTeam } from '../filters/types';
import type { ShellData } from '../shell/navigation-types';

export interface Field {
  name: string;
  field_name?: string;
  id: string;
  label: string;
  type: string;
  value: string | string[] | null;
  required: boolean;
  label_required?: boolean;
  disabled: boolean;
  hidden: boolean;
  checked: boolean;
  multiple?: boolean;
  help_text: string;
  errors: string[];
  attrs: Record<string, string>;
  choices?: {
    value: string;
    label: string;
    avatar?: AvatarData;
    group?: string;
    icon?: string;
    preserve_only?: boolean;
    description?: string;
    space_avatar?: AvatarData;
    status_category?: string;
    status_color?: string;
    type_color?: string;
    priority?: string;
    layout_preview?: string;
  }[];
  emoji_picker?: EmojiPickerConfig;
}
interface Template {
  key: string;
  kind: string;
  kind_label: string;
  label: string;
  description: string;
  image: string;
}
export interface FormSchema {
  layout?: 'filter' | 'tag' | 'pulpit';
  default_color?: string;
  filter_rule_editor?: FilterRuleEditor;
  inline_avatar?: boolean;
  banner?: BannerSettings;
  automatic_avatar?: AvatarData;
  gadget_catalog?: {
    kind: string;
    name: string;
    icon: string;
    description: string;
    category: string;
    category_label: string;
  }[];
  illustration?: string;
  fields: Field[];
  field_sections?: string[][];
  errors: string[];
  bound: boolean;
  compact: boolean;
  submit_label: string;
  confirmation_message?: string;
  templates?: Template[];
  avatars?: { key: string; label: string; preset_class: string }[];
  current_avatar?: AvatarData;
  planning_summary?: { total: number; finished: number; points: number; unestimated: number };
  sprint_name?: string;
}
const SpaceSettingsPage = lazy(() => import('../spaces/SettingsPage'));
const FilterSettingsDialog = lazy(() => import('../filters/SettingsDialog'));
const tagFieldOrder = [
  'name',
  'code',
  'description',
  'category',
  'status',
  'color',
  'icon',
  'priority',
  'scope',
  'owner_label',
  'related_tags',
  'usage_notes',
  'automation_rules',
];

export interface FormDialogData {
  filter_settings?: 'create' | 'edit';
  filter_team?: { url: string; data: FilterTeam } | null;
  space_settings?: { space_url: string; settings_url: string; tab: 'main' | 'members' | 'avatar' };
  title: string;
  action: string;
  return_url: string;
  form: FormSchema;
  values?: Record<string, string>;
}

interface FormSaveResult {
  redirect?: string;
  url?: string;
  form?: FormSchema;
  filter_team?: FormDialogData['filter_team'];
  settings_links?: NonNullable<ShellData['drive_settings']>['links'];
}

// Django prefixes belong to submitted names; layout uses the original field name.
const layoutFieldName = (field: Field) => field.field_name ?? field.name;

export function focusFormError(form: HTMLFormElement | null, summary: HTMLElement | null) {
  const inputs = form?.querySelectorAll<HTMLElement>('[aria-invalid="true"]') || [];
  for (const input of inputs) {
    if (input.closest('[hidden], [inert]') || input.matches(':disabled')) continue;
    const target =
      input.closest('.ancore-custom-select')?.querySelector<HTMLElement>('button') || input;
    if (!target.getClientRects().length) continue;
    target.focus();
    if (document.activeElement === target) return;
  }
  summary?.focus();
}

export function FieldControl({
  field,
  bare = false,
  inline = false,
}: {
  field: Field;
  bare?: boolean;
  inline?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const describedBy = [
    field.help_text ? `${field.id}_help` : '',
    field.errors.length ? `${field.id}_error` : '',
  ]
    .filter(Boolean)
    .join(' ');
  useLayoutEffect(() => {
    const root = host.current!;
    if (field.type === 'emoji') return;
    if (!field.hidden && field.type === 'checkboxes') {
      const group = document.createElement('div');
      group.id = field.id;
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', field.label);
      if (describedBy) group.setAttribute('aria-describedby', describedBy);
      const selected = new Set(Array.isArray(field.value) ? field.value : []);
      (field.choices || []).forEach((choice, index) => {
        const row = document.createElement('div'),
          label = document.createElement('label'),
          input = document.createElement('input');
        input.type = 'checkbox';
        input.name = field.name;
        input.value = choice.value;
        input.id = `${field.id}_${index}`;
        if (field.attrs.form) input.setAttribute('form', field.attrs.form);
        input.checked = selected.has(choice.value);
        input.disabled = field.disabled;
        input.className = 'tasks-row-checkbox';
        input.setAttribute('aria-invalid', String(!!field.errors.length));
        if (describedBy) input.setAttribute('aria-describedby', describedBy);
        label.htmlFor = input.id;
        label.append(input, document.createTextNode(' ' + choice.label));
        row.append(label);
        group.append(row);
      });
      root.append(group);
      return () => root.replaceChildren();
    }
    const element = document.createElement(
      field.hidden
        ? 'input'
        : field.type === 'select'
          ? 'select'
          : field.type === 'textarea'
            ? 'textarea'
            : 'input',
    );
    element.id = field.id;
    element.name = field.name;
    element.disabled = field.disabled;
    element.required = field.required;
    if (element instanceof HTMLSelectElement) {
      element.className = 'form-select';
      element.multiple = !!field.multiple;
      const chosen = new Set(Array.isArray(field.value) ? field.value : [field.value || '']);
      for (const choice of field.choices || []) {
        const option = new Option(choice.label, choice.value, false, chosen.has(choice.value));
        if (choice.icon) option.dataset.ancoreOptionIcon = choice.icon;
        if (choice.type_color && /^#[0-9a-f]{6}$/i.test(choice.type_color) && choice.icon) {
          const template = document.createElement('template');
          template.id = `${field.id}_type_${choice.value}`;
          const preview = document.createElement('span');
          preview.className = 'tasks-type-option';
          preview.style.setProperty('--tasks-type-icon-color', choice.type_color);
          preview.setAttribute('aria-hidden', 'true');
          const icon = window.AncoreIcons?.create(choice.icon);
          if (icon) preview.append(icon);
          template.content.append(preview);
          root.append(template);
          option.dataset.ancoreOptionPreview = template.id;
        }
        if (choice.layout_preview) {
          const template = document.createElement('template');
          template.id = `${field.id}_layout_${choice.value}`;
          const preview = document.createElement('span');
          preview.className = `pulpit-layout-preview pulpit-layout-preview--${choice.layout_preview}`;
          preview.setAttribute('aria-hidden', 'true');
          for (let index = 0; index < 3; index++) preview.append(document.createElement('span'));
          template.content.append(preview);
          root.append(template);
          option.dataset.ancoreOptionPreview = template.id;
        }
        if (choice.priority) {
          const template = document.createElement('template');
          template.id = `${field.id}_priority_${choice.value}`;
          const indicator = document.createElement('span');
          indicator.className = `tasks-row-priority priority-${choice.priority}`;
          const icon = window.AncoreIcons?.create(
            (
              {
                urgent: 'circle-alert',
                high: 'arrow-up',
                medium: 'equal',
                low: 'arrow-down',
              } as Record<string, string>
            )[choice.priority] || 'circle',
          );
          if (icon) indicator.append(icon);
          template.content.append(indicator);
          root.append(template);
          option.dataset.ancoreOptionPreview = template.id;
        }
        if (choice.status_category) {
          const template = document.createElement('template');
          template.id = `${field.id}_status_${choice.value}`;
          const indicator = document.createElement('span');
          indicator.className = `status-indicator status-${choice.status_category} tasks-filter-status-icon`;
          if (choice.status_color && /^#[0-9a-f]{6}$/i.test(choice.status_color)) {
            indicator.style.setProperty('--tasks-status-color', choice.status_color);
          }
          indicator.setAttribute('aria-hidden', 'true');
          template.content.append(indicator);
          root.append(template);
          option.dataset.ancoreOptionPreview = template.id;
        }
        if (choice.space_avatar) {
          const template = document.createElement('template');
          template.id = `${field.id}_visual_${choice.value}`;
          const avatar = document.createElement('span');
          const data = choice.space_avatar;
          const url = data.photo_url;
          avatar.className = `profile-avatar space-avatar ${url ? 'has-photo' : `space-avatar-art ${data.preset_class || ''}`}`;
          avatar.setAttribute('aria-hidden', 'true');
          if (url) {
            const image = document.createElement('img');
            image.src = url;
            image.alt = '';
            avatar.append(image);
          }
          template.content.append(avatar);
          root.append(template);
          option.dataset.ancoreOptionPreview = template.id;
        }
        if (choice.avatar) {
          const template = document.createElement('template');
          template.id = `${field.id}_avatar_${choice.value}`;
          const avatar = document.createElement('span');
          avatar.className = `profile-avatar profile-avatar--user ${choice.avatar.color_class || ''} ${choice.avatar.photo_url ? 'has-photo' : `user-avatar-art ${choice.avatar.preset_class || ''}`}`;
          avatar.style.setProperty('--profile-avatar-bg', choice.avatar.background_color || '');
          avatar.style.setProperty('--profile-avatar-fg', choice.avatar.foreground_color || '');
          avatar.setAttribute('aria-hidden', 'true');
          if (choice.avatar.photo_url) {
            const image = document.createElement('img');
            image.src = choice.avatar.photo_url;
            image.alt = '';
            avatar.append(image);
          } else if (!choice.avatar.preset_class) {
            const icon = window.AncoreIcons?.create('user-round');
            if (icon) avatar.append(icon);
          }
          template.content.append(avatar);
          root.append(template);
          option.dataset.ancoreOptionPreview = template.id;
        }
        element.add(option);
      }
    } else {
      element.className = field.type === 'checkbox' ? 'tasks-row-checkbox' : 'form-input';
      if (element instanceof HTMLInputElement) {
        element.type = field.hidden ? 'hidden' : field.type;
        element.checked = field.checked;
        if (field.type === 'file') element.multiple = !!field.multiple;
      }
      if (field.type !== 'file')
        element.value = Array.isArray(field.value)
          ? field.value[0] || ''
          : field.value || (field.type === 'checkbox' ? 'on' : '');
    }
    Object.entries(field.attrs).forEach(([key, value]) => element.setAttribute(key, value));
    element.setAttribute('aria-invalid', String(!!field.errors.length));
    element.setAttribute('aria-label', field.label);
    element.setAttribute('aria-describedby', describedBy);
    root.append(element);
    window.AncoreCustomSelect?.refresh(root);
    window.AncoreIcons?.render(root);
    return () => root.replaceChildren();
  }, [field, describedBy]);
  return (
    <div
      className={
        bare
          ? field.type === 'select' && !inline
            ? 'tasks-issue-select-wrap'
            : undefined
          : `documents-field tasks-form-field ${['name', 'title', 'description', 'notes', 'spaces'].includes(layoutFieldName(field)) ? 'resources-form-wide' : ''}`
      }
      hidden={field.hidden}
    >
      {!field.hidden && !bare ? (
        <FieldLabel
          htmlFor={field.type === 'checkboxes' ? undefined : field.id}
          label={field.label}
          required={field.label_required ?? field.required}
          helpText={field.help_text}
          helpId={`${field.id}_help`}
        />
      ) : null}
      {bare && field.help_text ? (
        <span id={`${field.id}_help`} className="u-sr-only">
          {field.help_text}
        </span>
      ) : null}
      {field.type === 'emoji' && field.emoji_picker ? (
        <div className="react-field-control">
          <EmojiPicker
            key={String(field.value)}
            id={field.id}
            name={field.name}
            label={field.label}
            value={String(field.value || '')}
            config={field.emoji_picker}
            disabled={field.disabled}
            invalid={!!field.errors.length}
            describedBy={describedBy}
          />
        </div>
      ) : (
        <div ref={host} className="react-field-control" />
      )}
      {field.errors.length ? (
        <div className="tasks-modal__errors" role="alert" id={`${field.id}_error`}>
          {field.errors.map((message, index) => (
            <p key={index}>{message}</p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
/** Keep reading and keyboard order aligned with the shared form layout. */
export function FormLayout({
  fields,
  sections = [],
  renderField = (field) => <FieldControl key={field.name} field={field} />,
}: {
  fields: Field[];
  sections?: string[][];
  renderField?: (field: Field) => ReactNode;
}) {
  const primary = fields.find(
    (field) => !field.hidden && ['name', 'title'].includes(layoutFieldName(field)),
  );
  const visibility =
    primary && fields.find((field) => !field.hidden && layoutFieldName(field) === 'visibility');
  const description = fields.find(
    (field) => !field.hidden && ['description', 'goal', 'notes'].includes(layoutFieldName(field)),
  );
  if (fields.every((field) => field.hidden)) return <>{fields.map(renderField)}</>;
  const remaining = new Map(
    fields
      .filter((field) => field !== primary && field !== visibility && field !== description)
      .map((field) => [field.name, field]),
  );
  const groups = sections.map((names) =>
    names.flatMap((name) => {
      const field = remaining.get(name);
      if (!field || field.hidden) return [];
      remaining.delete(name);
      return [field];
    }),
  );
  return (
    <div className="app-form-layout">
      {primary ? (
        <div className="app-form-heading">
          {renderField(primary)}
          {visibility ? renderField(visibility) : null}
        </div>
      ) : null}
      {description ? <div className="app-form-description">{renderField(description)}</div> : null}
      {groups.map((group) =>
        group.length ? (
          <div className="app-form-section" key={group[0].name}>
            {group.map(renderField)}
          </div>
        ) : null,
      )}
      {Array.from(remaining.values(), renderField)}
    </div>
  );
}

export function FormFields({
  schema,
  exclude = [],
  layout = false,
}: {
  schema: FormSchema;
  exclude?: string[];
  layout?: boolean;
}) {
  const fields = schema.fields.filter((field) => !exclude.includes(field.name));
  if (layout) return <FormLayout fields={fields} sections={schema.field_sections} />;
  return (
    <>
      {fields.map((field) => (
        <FieldControl key={field.name} field={field} />
      ))}
    </>
  );
}

export function PulpitFields({
  schema,
  colorControl,
  visibility,
  kind,
  dataScope,
}: {
  schema: FormSchema;
  colorControl?: ReactNode;
  visibility: string;
  kind?: string;
  dataScope?: string;
}) {
  return (
    <FormLayout
      fields={schema.fields}
      renderField={(field) => (
        <div
          key={field.name}
          data-pulpit-field={field.name}
          hidden={
            field.hidden ||
            (field.name === 'shared_with' && visibility !== 'selected') ||
            (field.name === 'scope_spaces' && dataScope !== 'spaces') ||
            (field.name === 'scope_filter' && dataScope !== 'filter')
          }
        >
          {field.name === 'color' ? colorControl : <FieldControl field={field} />}
          {field.name === 'kind' && schema.gadget_catalog ? (
            <div className="pulpit-gadget-preview">
              {kind ? (
                schema.gadget_catalog
                  .filter((entry) => entry.kind === kind)
                  .map((entry) => (
                    <div key={entry.kind}>
                      <span className="pulpit-catalog-preview" aria-hidden="true">
                        <Icon name={entry.icon} />
                        <span className="pulpit-catalog-preview-lines">
                          <span />
                          <span />
                          <span />
                        </span>
                      </span>
                      <div>
                        <span>{entry.name}</span>
                        <p>{entry.description}</p>
                      </div>
                    </div>
                  ))
              ) : (
                <div>
                  <img src={schema.illustration} alt="" width={1448} height={1086} />
                  <div>
                    <span>{t('Wybierz gadżet')}</span>
                    <p>{t('Śledź postęp pracy swojego zespołu.')}</p>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    />
  );
}

export function EmbeddedForm({
  data,
  api,
  csrfToken,
  onSaved,
  onStateChange,
  openAvatar = false,
  revisionChange,
  onCancel,
  variant = 'dialog',
  renderFilterField = (field) => <FieldControl field={field} />,
  renderColorField,
  prepareSubmit,
}: {
  onCancel?: () => void;
  variant?: 'dialog' | 'settings' | 'toolbar';
  openAvatar?: boolean;
  data: FormDialogData;
  api: string;
  csrfToken: string;
  onSaved: (url: string, result: FormSaveResult) => void;
  onStateChange: (dirty: boolean, pending: boolean) => void;
  revisionChange?: { previous: number; current: number };
  renderFilterField?: (field: Field, schema: FormSchema, markDirty: () => void) => ReactNode;
  renderColorField?: (field: Field, markDirty: () => void) => ReactNode;
  prepareSubmit?: (values: FormData, schema: FormSchema) => boolean;
}) {
  const [schema, setSchema] = useState(data.form),
    [pending, setPending] = useState(false),
    [dirty, setDirty] = useState(data.form.bound),
    [error, setError] = useState('');
  const [bannerDraft, setBannerDraft] = useState<BannerDraft>();
  useBannerPreview(bannerDraft);
  const form = useRef<HTMLFormElement>(null),
    errorTarget = useRef<HTMLDivElement>(null),
    controller = useRef(new AbortController()),
    sending = useRef(false);
  const [template, setTemplate] = useState(() =>
    schema.templates?.find(
      (option) => option.key === schema.fields.find((field) => field.name === 'template')?.value,
    ),
  );
  const [choosingTemplate, setChoosingTemplate] = useState(!template);
  const templateId = useId();
  const [avatar, setAvatar] = useState(() =>
    String(schema.fields.find((field) => field.name === 'avatar')?.value || 'auto'),
  );
  const [preview, setPreview] = useState(data.form.current_avatar?.photo_url || '');
  const [visibility, setVisibility] = useState(() =>
    String(schema.fields.find((field) => field.name === 'visibility')?.value || ''),
  );
  const [kind, setKind] = useState(() =>
    String(schema.fields.find((field) => field.name === 'kind')?.value || ''),
  );
  const [dataScope, setDataScope] = useState(() =>
    String(schema.fields.find((field) => field.name === 'data_scope')?.value || 'workspace'),
  );
  useLayoutEffect(() => {
    if (form.current) window.AncoreCustomSelect?.refresh(form.current);
  }, [visibility, dataScope, schema]);
  useLayoutEffect(() => {
    const input = form.current?.querySelector<HTMLInputElement>('input[name="revision"]');
    // Only advance the form we actually shared from; an older external edit must still conflict.
    if (input && revisionChange && input.value === String(revisionChange.previous))
      input.value = String(revisionChange.current);
  }, [revisionChange]);
  useEffect(() => {
    const element = form.current!,
      changed = (event: Event) => {
        setDirty(true);
        const target = event.target;
        if (target instanceof HTMLSelectElement && target.name === 'visibility')
          setVisibility(target.value);
        if (target instanceof HTMLSelectElement && target.name === 'kind') setKind(target.value);
        if (target instanceof HTMLSelectElement && target.name === 'data_scope')
          setDataScope(target.value);
      };
    element.addEventListener('input', changed);
    element.addEventListener('change', changed);
    return () => {
      controller.current.abort();
      element.removeEventListener('input', changed);
      element.removeEventListener('change', changed);
    };
  }, []);
  useEffect(
    () => () => {
      if (preview.startsWith('blob:')) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(() => onStateChange(dirty, pending), [dirty, pending, onStateChange]);
  useEffect(() => {
    if (openAvatar)
      form.current?.querySelector<HTMLButtonElement>('[data-workplace-avatar-open]')?.click();
  }, [openAvatar]);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (sending.current || (schema.templates && choosingTemplate)) return;
    const values = new FormData(form.current!);
    // Keep an uploaded draft available in the picker without overriding a later preset.
    if (schema.avatars && values.get('avatar') !== 'upload') {
      values.delete('avatar_photo');
      values.delete('avatar_photo_crop');
    }
    writeBannerDraft(values, bannerDraft, schema.banner?.version);
    if (prepareSubmit?.(values, schema) === false) return;
    sending.current = true;
    setPending(true);
    setError('');
    try {
      const result = await pageRequest<FormSaveResult>(
        api,
        data.action,
        csrfToken,
        controller.current.signal,
        values,
      );
      flushSync(() => {
        if (result.form) {
          setSchema(result.form);
          setBannerDraft(undefined);
        }
        setDirty(false);
        setPending(false);
        onStateChange(false, false);
      });
      await onSaved(result.redirect || result.url || data.return_url, result);
    } catch (exception) {
      if (controller.current.signal.aborted) return;
      let message = errorMessage(exception);
      if (exception instanceof PageError) {
        const details = exception.data.data as
          | (FormDialogData & { modal?: FormDialogData })
          | undefined;
        const corrected = details?.modal || details;
        if (corrected?.form) {
          if (
            variant === 'settings' &&
            corrected.form.fields.some((field) => field.errors.length)
          ) {
            message = t('Sprawdź zaznaczone pola.');
          }
          setSchema(corrected.form);
          setVisibility(
            String(corrected.form.fields.find((field) => field.name === 'visibility')?.value || ''),
          );
          setKind(
            String(corrected.form.fields.find((field) => field.name === 'kind')?.value || ''),
          );
          setDataScope(
            String(
              corrected.form.fields.find((field) => field.name === 'data_scope')?.value ||
                'workspace',
            ),
          );
        }
      }
      setError(message);
      requestAnimationFrame(() => focusFormError(form.current, errorTarget.current));
    } finally {
      sending.current = false;
      setPending(false);
    }
  }
  function close() {
    if (onCancel) return onCancel();
    const modal = form.current?.closest<HTMLElement>('.tasks-modal');
    if (modal) window.AncoreTaskModals?.close(modal);
  }
  const errors = (
    <>
      {error ? (
        <div
          ref={errorTarget}
          className="tasks-modal__errors resources-form-wide"
          role="alert"
          tabIndex={-1}
        >
          {error}
        </div>
      ) : null}
      {schema.errors.length ? (
        <div className="tasks-modal__errors resources-form-wide" role="alert">
          {schema.errors.map((message, index) => (
            <p key={index}>{message}</p>
          ))}
        </div>
      ) : null}
    </>
  );
  const formProps = {
    ref: form,
    id: schema.inline_avatar
      ? 'space-settings-form'
      : schema.layout === 'tag'
        ? 'tag-create-form'
        : undefined,
    className: 'tasks-modal__form',
    onSubmit: save,
    encType: 'multipart/form-data',
    'aria-busy': pending,
  };
  const hiddenValues = Object.entries(data.values || {}).map(([name, value]) => (
    <input type="hidden" key={name} name={name} value={value} />
  ));
  const dialogFooter =
    variant === 'dialog' ? (
      <footer className="tasks-modal__footer">
        <button
          type="button"
          className="btn btn-secondary app-action-pill"
          disabled={pending}
          onClick={close}
        >
          {t('Anuluj')}
        </button>
        {!schema.templates || !choosingTemplate ? (
          <button type="submit" className="tasks-modal__submit" disabled={pending}>
            {pending
              ? t('Zapisywanie…')
              : schema.templates
                ? t('Utwórz przestrzeń')
                : schema.submit_label}
          </button>
        ) : null}
      </footer>
    ) : null;
  const markDirty = () => setDirty(true);
  const colorIcon =
    schema.layout === 'pulpit' ? 'layout-dashboard' : schema.layout === 'filter' ? 'filter' : null;
  const color =
    (colorIcon || renderColorField) && schema.fields.find((field) => field.name === 'color');
  const colorControl =
    color && colorIcon ? (
      <IconColorField
        key={String(color.value)}
        field={color}
        kind={colorIcon}
        defaultColor={schema.default_color || '#4285d4'}
        onChange={markDirty}
      />
    ) : color && renderColorField ? (
      renderColorField(color, markDirty)
    ) : null;
  if (variant === 'settings' || schema.banner) {
    const bannerFields = schema.banner
      ? schema.fields.filter((field) => field.name.startsWith('banner_'))
      : [];

    const avatarFields = schema.inline_avatar
      ? schema.fields.filter((field) =>
          ['avatar', 'avatar_photo', 'avatar_photo_crop', 'avatar_photo_remove'].includes(
            field.name,
          ),
        )
      : [];
    const visual = schema.inline_avatar ? (
      <>
        <AvatarControl schema={schema as AvatarForm} formId="space-settings-form" space />
        {avatarFields
          .flatMap((field) => field.errors)
          .map((message, index) => (
            <p key={index} className="tasks-modal__errors" role="alert">
              {message}
            </p>
          ))}
      </>
    ) : colorControl ? (
      <div className="drive-settings-icon">{colorControl}</div>
    ) : null;
    const privateVisibility =
      schema.layout === 'filter' || schema.layout === 'pulpit' ? 'selected' : 'private';
    const sectionTitle = schema.inline_avatar
      ? t('Konfiguracja przestrzeni')
      : schema.layout === 'pulpit'
        ? t('Dane i odświeżanie')
        : schema.fields.find((field) => field.name === 'query')?.label;
    return (
      <form {...formProps}>
        {hiddenValues}
        <SettingsBody>
          {errors}
          <fieldset className="resources-react-fieldset" disabled={pending}>
            <SettingsLayout
              fields={schema.fields.filter(
                (field) =>
                  field !== color && !avatarFields.includes(field) && !bannerFields.includes(field),
              )}
              visual={visual}
              banner={
                schema.banner && (
                  <SettingsBanner
                    banner={schema.banner}
                    editorTitle={
                      schema.layout === 'pulpit'
                        ? t('Edytuj baner pulpitu')
                        : t('Edytuj baner przestrzeni')
                    }
                    draft={bannerDraft}
                    errors={bannerFields.flatMap((field) => field.errors)}
                    onChange={(draft) => {
                      setBannerDraft(draft);
                      markDirty();
                      if (bannerFields.some((field) => field.errors.length))
                        setSchema({
                          ...schema,
                          fields: schema.fields.map((field) =>
                            bannerFields.includes(field) ? { ...field, errors: [] } : field,
                          ),
                        });
                    }}
                  />
                )
              }
              sectionTitle={sectionTitle}
              renderField={(field) => {
                if (field.name === 'shared_with')
                  return (
                    <div className="app-form-wide" hidden={visibility !== privateVisibility}>
                      <FieldControl field={field} />
                    </div>
                  );
                if (schema.layout === 'filter') return renderFilterField(field, schema, markDirty);
                if (
                  schema.layout === 'pulpit' &&
                  ['scope_spaces', 'scope_filter'].includes(field.name)
                )
                  return (
                    <div
                      className="app-form-wide"
                      data-pulpit-field={field.name}
                      hidden={field.name !== 'scope_' + dataScope}
                    >
                      <FieldControl field={field} />
                    </div>
                  );
                return <FieldControl field={field} />;
              }}
            />
          </fieldset>
        </SettingsBody>
        {dialogFooter ?? <SettingsActions dirty={dirty} pending={pending} onCancel={close} />}
      </form>
    );
  }
  return (
    <form {...formProps}>
      {schema.templates ? (
        <LoadingOverlay active={pending} label={t('Tworzenie przestrzeni…')} />
      ) : null}
      {hiddenValues}
      {variant === 'toolbar' ? (
        <div className="tasks-filterbar tasks-filterbar--directory app-toolbar workplace-edit-modal__team-toolbar member-access-toolbar work-flow-toolbar">
          <div className="member-access-save-actions app-toolbar__actions">
            <button
              type="submit"
              className="tasks-filter-button app-action-pill app-action-primary"
              disabled={pending || !dirty}
            >
              <Icon name="check" />
              {pending ? t('Zapisywanie…') : schema.submit_label}
            </button>
            <button
              type="button"
              className="tasks-filter-button app-action-pill"
              disabled={pending}
              onClick={close}
            >
              {t('Anuluj')}
            </button>
          </div>
        </div>
      ) : null}
      <div
        className={`tasks-modal__body ${schema.layout === 'tag' ? 'tasks-project-modal__body tasks-project-edit-modal__body tasks-issue-modal__body' : schema.layout === 'filter' ? 'documents-form task-filter-form' : schema.layout === 'pulpit' ? 'documents-form pulpit-form' : 'documents-form resources-form'}`}
      >
        {errors}
        {schema.confirmation_message ? (
          <p className="resources-form-wide app-form-wide">{schema.confirmation_message}</p>
        ) : null}
        {schema.planning_summary ? (
          <div className="work-sprint-preview resources-form-wide">
            <p>{schema.sprint_name}</p>
            <span>
              {schema.planning_summary.total} {t('zadań ·')} {schema.planning_summary.finished}{' '}
              {t('ukończonych ·')} {schema.planning_summary.points} pkt
            </span>
            {schema.planning_summary.unestimated ? (
              <p>
                {schema.planning_summary.unestimated} {t('zadań bez estymacji')}
              </p>
            ) : null}
          </div>
        ) : null}
        {schema.layout === 'tag' ? (
          <fieldset className="resources-react-fieldset" disabled={pending}>
            <FormLayout
              fields={[
                ...tagFieldOrder.flatMap((name) =>
                  schema.fields.filter((field) => field.name === name),
                ),
                ...schema.fields.filter((field) => !tagFieldOrder.includes(field.name)),
              ]}
            />
          </fieldset>
        ) : schema.layout === 'pulpit' ? (
          <fieldset className="resources-react-fieldset" disabled={pending}>
            <PulpitFields
              schema={schema}
              colorControl={colorControl}
              visibility={visibility}
              kind={kind}
              dataScope={dataScope}
            />
          </fieldset>
        ) : schema.layout === 'filter' ? (
          <fieldset className="resources-react-fieldset" disabled={pending}>
            <FormLayout
              fields={schema.fields}
              renderField={(field) => (
                <div
                  key={field.name}
                  className="react-field-slot"
                  data-filter-field={field.name}
                  hidden={field.name === 'shared_with' && visibility !== 'selected'}
                >
                  {field.name === 'color'
                    ? colorControl
                    : renderFilterField(field, schema, markDirty)}
                </div>
              )}
            />
          </fieldset>
        ) : schema.templates ? (
          <>
            <input type="hidden" name="kind" value={template?.kind || ''} />
            <input type="hidden" name="template" value={template?.key || ''} />
            <section
              className="work-template-picker resources-form-wide"
              hidden={!choosingTemplate}
              aria-labelledby={`${templateId}-heading`}
            >
              <p className="work-template-step">
                <span aria-hidden="true" />
                {t('Krok 1 z 2 · Szablon przestrzeni')}
              </p>
              <h3 id={`${templateId}-heading`}>{t('Wybierz szablon przestrzeni')}</h3>
              <p className="work-template-intro">
                {t('W następnym kroku uzupełnisz nazwę i pozostałe dane.')}
              </p>
              <div className="work-template-grid">
                {schema.templates.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    className="work-space-card work-template-card"
                    aria-label={t('Wybierz szablon: {label}', { label: option.label })}
                    aria-describedby={`${templateId}-${option.key}-description`}
                    aria-pressed={option.key === template?.key}
                    data-space-template={option.key}
                    disabled={pending}
                    onClick={() => {
                      setTemplate(option);
                      setChoosingTemplate(false);
                      setDirty(true);
                      requestAnimationFrame(() => {
                        const body = form.current?.querySelector('.tasks-modal__body');
                        if (body) body.scrollTop = 0;
                        body?.querySelector<HTMLInputElement>('[name="name"]')?.focus();
                      });
                    }}
                  >
                    <img
                      className="work-template-art"
                      src={option.image}
                      width={360}
                      height={200}
                      alt=""
                    />
                    <span className="work-template-copy">
                      <span className="work-caption">{option.kind_label}</span>
                      <span className="work-card-title">{option.label}</span>
                      <span
                        className="work-template-description"
                        id={`${templateId}-${option.key}-description`}
                      >
                        {option.description}
                      </span>
                      <span className="work-template-arrow" aria-hidden="true">
                        <Icon name="arrow-right" />
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
            <section
              className="work-space-details resources-form-wide"
              hidden={choosingTemplate}
              aria-labelledby={`${templateId}-details`}
            >
              <p className="work-template-step">
                <span aria-hidden="true" />
                {t('Krok 2 z 2 · Dane przestrzeni')}
              </p>
              <h3 id={`${templateId}-details`}>{t('Skonfiguruj swoją przestrzeń')}</h3>
              <div className="work-template-summary">
                {template ? <img src={template.image} width={108} height={60} alt="" /> : null}
                <div>
                  <span className="work-caption">{t('Wybrany szablon')}</span>
                  <span className="work-card-title">{template?.label}</span>
                  <span className="work-caption">{template?.kind_label}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary app-action-pill"
                  disabled={pending}
                  onClick={() => {
                    setChoosingTemplate(true);
                    requestAnimationFrame(() => {
                      form.current
                        ?.querySelector<HTMLButtonElement>(
                          '[data-space-template][aria-pressed="true"]',
                        )
                        ?.focus();
                    });
                  }}
                >
                  {t('Zmień szablon')}
                </button>
              </div>
              <fieldset
                className="documents-form resources-form tasks-project-heading-fields work-space-fields"
                disabled={choosingTemplate || pending}
              >
                <legend className="u-sr-only">{t('Dane nowej przestrzeni')}</legend>
                <FormFields schema={schema} exclude={['template', 'kind']} layout />
              </fieldset>
            </section>
          </>
        ) : schema.avatars ? (
          <div className="space-avatar-picker resources-form-wide">
            <div
              className="space-avatar-upload image-picker-upload"
              onDragOver={(event) => {
                event.preventDefault();
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (pending) return;
                const file = event.dataTransfer.files[0];
                const input = form.current?.querySelector<HTMLInputElement>(
                  'input[name="avatar_photo"]',
                );
                if (!file || !input) return;
                const transfer = new DataTransfer();
                transfer.items.add(file);
                input.files = transfer.files;
                setAvatar('upload');
                setPreview(URL.createObjectURL(file));
                setDirty(true);
              }}
            >
              <label className="space-avatar-auto">
                <input
                  type="radio"
                  name="avatar"
                  value="upload"
                  checked={avatar === 'upload'}
                  onChange={() => {
                    setAvatar('upload');
                    setDirty(true);
                  }}
                />
                {t('Własny obraz')}
              </label>
              <div className="image-picker-upload__content">
                {preview ? (
                  <Avatar space data={{ photo_url: preview }} className="space-avatar--picker" />
                ) : null}
                <div className="image-picker-upload__actions">
                  <label className="btn btn-secondary">
                    <Icon name="upload" />
                    {t('Wybierz obraz')}
                    <input
                      type="file"
                      className="u-sr-only"
                      name="avatar_photo"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={pending}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) {
                          setAvatar('upload');
                          setPreview(URL.createObjectURL(file));
                          setDirty(true);
                        }
                      }}
                    />
                  </label>
                  <small>{t('lub przeciągnij i upuść tutaj · PNG, JPG, WebP · do 5 MB')}</small>
                </div>
              </div>
              {schema.fields
                .flatMap((field) => field.errors)
                .map((message, index) => (
                  <p className="tasks-modal__errors" role="alert" key={index}>
                    {message}
                  </p>
                ))}
            </div>
            <fieldset className="space-avatar-presets" disabled={pending}>
              <legend>
                {t('Gotowe awatary (')}
                {schema.avatars.length})
              </legend>
              <div className="space-avatar-grid">
                {schema.avatars.map((option) => (
                  <label key={option.key} className="space-avatar-option" title={option.label}>
                    <input
                      type="radio"
                      name="avatar"
                      value={option.key}
                      checked={avatar === option.key}
                      onChange={() => {
                        setAvatar(option.key);
                        setDirty(true);
                      }}
                      className="u-sr-only"
                    />
                    <span
                      className={`profile-avatar space-avatar space-avatar--picker space-avatar-art ${option.preset_class}`}
                      aria-hidden="true"
                    />
                    <span className="u-sr-only">{option.label}</span>
                  </label>
                ))}
              </div>
              <label className="space-avatar-auto">
                <input
                  type="radio"
                  name="avatar"
                  value="auto"
                  checked={avatar === 'auto'}
                  onChange={() => {
                    setAvatar('auto');
                    setDirty(true);
                  }}
                />
                {t('Automatyczny awatar')}
              </label>
            </fieldset>
          </div>
        ) : (
          <fieldset className="resources-react-fieldset" disabled={pending}>
            <FormFields schema={schema} layout />
          </fieldset>
        )}
      </div>
      {dialogFooter}
    </form>
  );
}

export function FormDialog(props: {
  data: FormDialogData;
  api: string;
  csrfToken: string;
  onClose: () => void;
  onSaved: (url: string) => void;
  hostId?: string;
  returnFocus?: HTMLElement | null;
}) {
  const [state, setState] = useState({ dirty: false, pending: false });
  const report = useCallback(
    (dirty: boolean, pending: boolean) => setState({ dirty, pending }),
    [],
  );
  if (props.data.space_settings)
    return (
      <Suspense fallback={<div role="status">{t('Wczytywanie ustawień…')}</div>}>
        <SpaceSettingsPage
          {...props}
          spaceUrl={props.data.space_settings.space_url}
          settingsUrl={props.data.space_settings.settings_url}
          initialTab={props.data.space_settings.tab}
          initialForm={props.data}
        />
      </Suspense>
    );
  if (props.data.filter_settings === 'create')
    return (
      <Suspense fallback={<div role="status">{t('Wczytywanie ustawień…')}</div>}>
        <FilterSettingsDialog {...props} />
      </Suspense>
    );
  const schema = props.data.form;
  return (
    <Modal
      title={props.data.title}
      hostId={props.hostId}
      returnFocus={props.returnFocus}
      size={schema.compact ? 'compact' : 'panel'}
      className={`work-modal${schema.templates ? ' work-space-wizard' : ''}${schema.layout === 'tag' ? ' tasks-project-modal tasks-project-edit-modal' : ''}`}
      dirty={state.dirty}
      pending={state.pending}
      onClose={props.onClose}
    >
      <EmbeddedForm {...props} onStateChange={report} />
    </Modal>
  );
}

export default function FormPage({ initial, csrfToken }: PageProps) {
  const data = initial.data as FormDialogData;
  if (data.space_settings)
    return (
      <Suspense fallback={<div role="status">{t('Wczytywanie ustawień…')}</div>}>
        <SpaceSettingsPage
          api={initial.api_url}
          csrfToken={csrfToken}
          spaceUrl={data.space_settings.space_url}
          settingsUrl={data.space_settings.settings_url}
          initialTab={data.space_settings.tab}
          initialForm={data}
        />
      </Suspense>
    );
  return (
    <div className="tasks-page work-page">
      <FormDialog
        data={data}
        api={initial.api_url}
        csrfToken={csrfToken}
        onClose={() => navigate(data.return_url)}
        onSaved={
          initial.type === 'workspace-form' ? (url) => window.location.assign(url) : navigate
        }
      />
    </div>
  );
}
