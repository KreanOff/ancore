import { t } from '../shared/i18n';
import { useState } from 'react';
import type { Field } from '../forms/FormDialog';
import { CatalogIcon, type CatalogIconName } from '../shared/CatalogIcon';
import { FieldLabel } from '../shared/FieldLabel';
import { DriveIcon, FolderIcon } from './Icons';

export function IconColorField({
  field,
  initialColor,
  defaultColor,
  kind,
  onChange,
}: {
  field: Field;
  initialColor?: string;
  defaultColor: string;
  kind: 'library' | 'folder' | CatalogIconName;
  onChange: () => void;
}) {
  const [color, setColor] = useState(() => initialColor || String(field.value || defaultColor));
  function changeColor(value: string) {
    setColor(value);
    onChange();
  }
  const invalid = field.errors.length > 0;
  const previewColor = /^#[0-9a-f]{6}$/i.test(color) ? color : defaultColor;
  return (
    <div className="documents-field tasks-form-field app-form-field">
      <FieldLabel
        htmlFor={field.id}
        label={field.label}
        helpText={t('Kliknij próbkę, aby wybrać kolor.')}
        helpId={`${field.id}_help`}
        helpLabel={field.label}
      />
      <div className="documents-color-control">
        <span className="documents-color-preview" aria-hidden="true">
          {kind === 'library' ? (
            <DriveIcon color={previewColor} />
          ) : kind === 'folder' ? (
            <FolderIcon color={previewColor} />
          ) : (
            <CatalogIcon name={kind} color={previewColor} />
          )}
        </span>
        <input
          id={field.id}
          name={field.name}
          type="color"
          disabled={field.disabled}
          className="documents-color-input"
          aria-invalid={invalid}
          aria-describedby={`${field.id}_help${invalid ? ` ${field.id}_error` : ''}`}
          value={previewColor}
          onChange={(event) => changeColor(event.target.value)}
        />
        <button
          type="button"
          disabled={field.disabled}
          className="btn btn-secondary btn-sm"
          onClick={() => changeColor(defaultColor)}
        >
          {t('Domyślny')}
        </button>
      </div>
      {invalid ? (
        <div className="tasks-modal__errors" role="alert" id={`${field.id}_error`}>
          {field.errors.join(' ')}
        </div>
      ) : null}
    </div>
  );
}
