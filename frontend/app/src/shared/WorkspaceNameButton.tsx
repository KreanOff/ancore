import { t } from './i18n';
import { Icon } from './Icon';

export function WorkspaceNameButton({
  inputId,
  className,
  disabled,
  onClick,
}: {
  inputId: string;
  className: string;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      className={className}
      data-workspace-name-generator={onClick ? undefined : ''}
      aria-controls={inputId}
      aria-label={t('Wylosuj nazwę Workspace')}
      title={t('Wylosuj nazwę Workspace')}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name="sparkles" />
    </button>
  );
}
