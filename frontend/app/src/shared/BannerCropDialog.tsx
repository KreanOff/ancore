import { t } from './i18n';
import { useEffect, useRef, useState } from 'react';
import BannerCropper from './BannerCropper';
import {
  type BannerDraft,
  copyBannerDraft,
  useBannerPreview,
  useBannerUpload,
} from './banner-upload';
import { DEFAULT_BANNER_CROP, sameBannerCrop } from './banner-crop';
import { Icon } from './Icon';
import { acquireInert } from './inert';
import { Modal } from './Modal';

export function BannerCropDialog({
  compact,
  title,
  initial,
  trigger,
  maxSize,
  defaultUrl,
  onRemove,
  onSave,
  onClose,
}: {
  compact: boolean;
  title: string;
  initial: BannerDraft;
  trigger: HTMLElement;
  maxSize: number;
  defaultUrl?: string;
  onRemove: () => void;
  onSave: (draft: BannerDraft) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [ready, setReady] = useState(false);
  const save = useRef<HTMLButtonElement>(null);
  const file = useBannerUpload(maxSize, (next) => {
    setReady(false);
    setDraft(next);
  });
  useBannerPreview(draft);
  const disabled = !ready || file.checking || !!file.fileError;
  const isDefault = draft.url === defaultUrl && sameBannerCrop(draft.crop, DEFAULT_BANNER_CROP);

  useEffect(() => {
    // Both dialogs are rendered into the same portal host.
    const parent = trigger.closest<HTMLElement>('.tasks-modal');
    if (parent) return acquireInert([parent]);
  }, [trigger]);

  useEffect(() => {
    if (ready) save.current?.focus({ preventScroll: true });
  }, [ready]);

  return (
    <Modal
      title={title}
      className={`profile-banner-editor contacts-photo-editor-overlay${compact ? ' banner--compact' : ''}`}
      dialogClassName="contacts-photo-editor-dialog"
      pending={file.checking}
      returnFocus={trigger}
      onClose={onClose}
      header={(close) => (
        <header className="contacts-photo-editor-header">
          <strong>{title}</strong>
          <button
            type="button"
            className="contacts-photo-editor-close"
            aria-label={t('Zamknij edycję obrazu')}
            title={t('Zamknij')}
            disabled={file.checking}
            onClick={close}
          >
            <Icon name="x" />
          </button>
        </header>
      )}
      footer={
        <footer className="contacts-photo-editor-footer">
          <button
            type="button"
            className="contacts-photo-editor-secondary"
            disabled={!defaultUrl || isDefault || file.checking}
            onClick={onRemove}
          >
            {t('Usuń')}
          </button>
          <button
            type="button"
            className="contacts-photo-editor-secondary"
            disabled={file.checking}
            aria-invalid={!!file.errorId}
            aria-describedby={file.errorId}
            onClick={file.choose}
          >
            {file.checking ? t('Sprawdzanie…') : t('Zmień')}
          </button>
          <button
            ref={save}
            type="button"
            className="contacts-photo-editor-primary"
            disabled={disabled}
            onClick={() => onSave(copyBannerDraft(draft))}
          >
            {t('Zapisz')}
          </button>
        </footer>
      }
    >
      {file.input}
      {file.alert}
      <BannerCropper
        key={draft.url}
        src={draft.url}
        crop={draft.crop}
        disabled={disabled}
        onChange={(crop) => setDraft({ ...draft, crop })}
        onReadyChange={setReady}
        onImageError={file.unreadable}
      />
    </Modal>
  );
}
