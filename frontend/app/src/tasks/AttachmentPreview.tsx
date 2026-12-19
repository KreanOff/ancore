import { FilePreviewDialog } from '../documents/FilePreviewDialog';
import type { FilePreview } from '../documents/types';
import { t } from '../shared/i18n';
import { useDialogRequest } from '../shared/useDialogRequest';
import type { FileData } from './types';

export type PreviewTarget = { file: FileData; trigger: HTMLElement };

export function AttachmentPreview({
  api,
  csrfToken,
  file,
  trigger,
  onClose,
}: PreviewTarget & { api: string; csrfToken: string; onClose: () => void }) {
  const { data, error, loading, load } = useDialogRequest<{
    preview: FilePreview;
    content_url: string;
  }>(
    api,
    csrfToken,
    file.preview_url,
    (result) => !!result?.preview?.kind,
    t('Nie udało się wczytać podglądu pliku.'),
  );
  return (
    <FilePreviewDialog
      title={file.name}
      variant={file.variant}
      preview={data?.preview}
      contentUrl={data?.content_url}
      downloadUrl={file.url}
      returnFocus={trigger}
      onClose={onClose}
    >
      {loading ? (
        <p className="documents-preview-notice" role="status">
          {t('Ładowanie podglądu…')}
        </p>
      ) : error ? (
        <>
          <p className="documents-preview-notice" role="alert">
            {error}
          </p>
          <button type="button" className="btn btn-secondary" onClick={() => void load()}>
            {t('Spróbuj ponownie')}
          </button>
        </>
      ) : null}
    </FilePreviewDialog>
  );
}
