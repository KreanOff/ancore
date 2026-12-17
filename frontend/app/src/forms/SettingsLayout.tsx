import { Fragment, type ReactNode } from 'react';
import { SettingsIdentity, SettingsSection } from '../shared/SettingsForm';
import type { Field } from './FormDialog';

export function SettingsLayout({
  fields,
  visual,
  banner,
  sectionTitle,
  renderField,
}: {
  fields: Field[];
  visual?: ReactNode;
  banner?: ReactNode;
  sectionTitle?: string;
  renderField: (field: Field) => ReactNode;
}) {
  const remaining = new Map(fields.map((field) => [field.field_name ?? field.name, field]));
  function take(name: string) {
    const field = remaining.get(name);
    if (!field) return null;
    remaining.delete(name);
    return <Fragment key={field.name}>{renderField(field)}</Fragment>;
  }
  // The filter editor renders a visible control for Django's hidden query field.
  const hidden = fields
    .filter((field) => field.hidden && field.name !== 'query')
    .map((field) => take(field.field_name ?? field.name));
  const primary = ['name', 'visibility', 'key', 'drive_key'].map(take);
  const description = take('description');
  const sharing = take('shared_with');
  const preferences = ['data_scope', 'refresh_interval'].map(take);
  const options = [...preferences, ...Array.from(remaining.keys(), take)].filter(Boolean);
  return (
    <>
      {hidden}
      {banner}
      <SettingsIdentity visual={visual} fields={primary}>
        {description && <div className="app-form-description">{description}</div>}
        {sharing}
        {!sectionTitle && options}
      </SettingsIdentity>
      {sectionTitle && options.length > 0 && (
        <SettingsSection title={sectionTitle}>{options}</SettingsSection>
      )}
    </>
  );
}
