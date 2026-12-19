import { t } from '../shared/i18n';
import { useRef, type ComponentProps } from 'react';
import { EmbeddedForm, FieldControl } from '../forms/FormDialog';
import { RuleBuilder, ruleQuery, type RuleBuilderHandle } from './RuleBuilder';

type Props = Omit<ComponentProps<typeof EmbeddedForm>, 'renderFilterField' | 'prepareSubmit'>;

export function FilterForm(props: Props) {
  const ruleBuilder = useRef<RuleBuilderHandle>(null);
  return (
    <EmbeddedForm
      {...props}
      renderFilterField={(field, schema, markDirty) => {
        const editor = schema.filter_rule_editor;
        if (field.name !== 'query') {
          return <FieldControl field={field} />;
        }
        const label = `${field.id}-label`;
        return (
          <div
            className="app-form-field app-form-wide filter-settings-rules"
            role="group"
            aria-labelledby={props.variant === 'settings' ? undefined : label}
            aria-label={props.variant === 'settings' ? field.label : undefined}
            aria-invalid={field.errors.length > 0 || undefined}
            aria-describedby={field.errors.length ? `${field.id}_error` : undefined}
            tabIndex={-1}
          >
            {props.variant !== 'settings' && (
              <div id={label} className="app-field-label">
                {field.label}
              </div>
            )}
            {editor ? (
              <RuleBuilder
                key={String(field.value || '')}
                ref={ruleBuilder}
                rules={editor.rules}
                fields={editor.fields}
                onDraftChange={markDirty}
              />
            ) : (
              <div>
                <input type="hidden" name={field.name} value={String(field.value || '')} />
                <p className="work-caption">{t('Zapisane warunki zostaną zachowane.')}</p>
              </div>
            )}
            {field.errors.length ? (
              <div className="tasks-modal__errors" role="alert" id={`${field.id}_error`}>
                {field.errors.map((message) => (
                  <p key={message}>{message}</p>
                ))}
              </div>
            ) : null}
          </div>
        );
      }}
      prepareSubmit={(values, schema) => {
        const editor = schema.filter_rule_editor;
        if (!ruleBuilder.current || !editor) return true;
        const expression = ruleBuilder.current.readExpression(values);
        if (expression == null) return false;
        const query = schema.fields.find(({ name }) => name === 'query');
        values.set(
          'query',
          expression === editor.expression
            ? String(query?.value || '')
            : ruleQuery(expression, editor.order),
        );
        for (const name of [...values.keys()]) {
          if (name.startsWith('rule-value-')) values.delete(name);
        }
        return true;
      }}
    />
  );
}
