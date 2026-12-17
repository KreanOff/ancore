import { ToolbarSelectionActions } from '../shared/DirectoryToolbar';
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
    <ToolbarSelectionActions
      edit={{ disabled: busy || !editUrl, onClick: () => editUrl && void navigate(editUrl) }}
      remove={{ disabled: busy || !onDelete, 'aria-haspopup': 'dialog', onClick: onDelete }}
    />
  );
}
