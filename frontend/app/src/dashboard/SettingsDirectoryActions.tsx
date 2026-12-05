import { Icon } from '../shared/Icon';
import { navigate } from '../shared/page';

export function SettingsDirectoryActions({
  editUrl,
  onDelete,
  busy = false,
}: {
  editUrl?: string;
  onDelete?: () => void;
  busy?: boolean;
}) {
  return (
    <>
      <button
        type="button"
        className="tasks-filter-button"
        disabled={busy || !editUrl}
        onClick={() => editUrl && void navigate(editUrl)}
      >
        <Icon name="pencil" />
        Edytuj
      </button>
      <button
        type="button"
        className="tasks-filter-button"
        disabled={busy || !onDelete}
        aria-haspopup="dialog"
        onClick={onDelete}
      >
        <Icon name="trash-2" />
        Usuń
      </button>
    </>
  );
}
