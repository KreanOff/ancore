import { t } from '../shared/i18n';
import { FieldControl, type Field, type FormSchema } from '../forms/FormDialog';
import { configurationFieldName } from './configuration-form';
import ConfigurationIcon from './ConfigurationIcon';
import ConfigurationColor from './ConfigurationColor';

const scalar = (value: Field['value'] | undefined) =>
  Array.isArray(value) ? value[0] || '' : value || '';

export default function WorkflowStageFields({ schema }: { schema: FormSchema }) {
  const fields = new Map(schema.fields.map((field) => [configurationFieldName(field), field]));
  const label = fields.get('label');
  const key = fields.get('key');
  const icon = fields.get('icon');
  return (
    <>
      {icon ? (
        <ConfigurationIcon
          field={icon}
          defaultIcon={icon.choices?.find((choice) => choice.value === '')?.icon || 'clock'}
          subject="etapu"
        />
      ) : null}
      <div className="space-settings-fields work-flow-stage-form">
        <div className="app-form-layout">
          {label ? (
            <div className="app-form-heading">
              <FieldControl field={label} />
            </div>
          ) : null}
          {fields.get('policy') ? (
            <div className="app-form-description">
              <FieldControl field={fields.get('policy')!} />
            </div>
          ) : null}
          {key ? <FieldControl field={key} /> : null}
          {fields.get('wip_limit') ? <FieldControl field={fields.get('wip_limit')!} /> : null}
          {fields.get('color') ? <ConfigurationColor field={fields.get('color')!} /> : null}
          {schema.fields
            .filter(
              (field) =>
                !['key', 'label', 'icon', 'color', 'wip_limit', 'policy'].includes(
                  configurationFieldName(field),
                ),
            )
            .map((field) =>
              configurationFieldName(field) === 'transitions' ? (
                <div key={field.name} className="app-form-wide work-flow-stage-hint">
                  {(Array.isArray(field.value) ? field.value : []).map((value) => (
                    <input type="hidden" name={field.name} value={value} key={value} />
                  ))}
                  <p>{t('Przejścia między etapami ustawisz w zakładce „Mapa”.')}</p>
                  {field.errors.map((message) => (
                    <p className="tasks-modal__errors" role="alert" key={message}>
                      {message}
                    </p>
                  ))}
                </div>
              ) : ['category', 'flow_stage'].includes(configurationFieldName(field)) ? (
                <div key={field.name} hidden={!field.errors.length}>
                  <input type="hidden" name={field.name} value={scalar(field.value)} />
                  {field.errors.map((message) => (
                    <p className="tasks-modal__errors" role="alert" key={message}>
                      {message}
                    </p>
                  ))}
                </div>
              ) : (
                <FieldControl field={field} key={field.name} />
              ),
            )}
        </div>
      </div>
    </>
  );
}
