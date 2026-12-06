import type { Field } from '../forms/FormDialog';
import { FieldLabel } from '../shared/FieldLabel';
import { DriveIcon, FolderIcon } from './Icons';

export function IconColorField({
  field,
  color,
  defaultColor,
  kind,
  onChange,
}: {
  field: Field;
  color: string;
  defaultColor: string;
  kind: 'library' | 'folder';
  onChange: (value: string) => void;
}) {
  const invalid = field.errors.length > 0;
  const previewColor = /^#[0-9a-f]{6}$/i.test(color) ? color : defaultColor;
  return (
    <div className="documents-field tasks-form-field app-form-field">
      <FieldLabel
        htmlFor={field.id}
        label={field.label}
        helpText="Kliknij próbkę, aby wybrać kolor."
        helpId={`${field.id}_help`}
        helpLabel={field.label}
      />
      <div className="documents-color-control">
        <span className="documents-color-preview" aria-hidden="true">
          {kind === 'library' ? (
            <DriveIcon color={previewColor} illustrated />
          ) : (
            <FolderIcon color={previewColor} />
          )}
        </span>
        <input
          id={field.id}
          name={field.name}
          type="color"
          className="documents-color-input"
          aria-invalid={invalid}
          aria-describedby={`${field.id}_help${invalid ? ` ${field.id}_error` : ''}`}
          value={previewColor}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => onChange(defaultColor)}
        >
          Domyślny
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
