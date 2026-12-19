import { t } from './i18n';
import { useEffect, useId, useRef, useState } from 'react';
import { BannerCropDialog } from './BannerCropDialog';
import {
  type BannerDraft,
  copyBannerDraft,
  useBannerPreview,
  useBannerUpload,
} from './banner-upload';
import { bannerCropStyle, DEFAULT_BANNER_CROP, sameBannerCrop } from './banner-crop';
import { Icon } from './Icon';
import { Modal } from './Modal';

export type BannerPreset = { key: string; label: string; url: string };

export function BannerPicker({
  value,
  editorTitle,
  description,
  presets,
  defaultBanner,
  maxSize,
  returnFocus,
  onChange,
  onClose,
  onSave,
  saveDisabled,
  pending = false,
  dirty = false,
  errors,
  editable = true,
  compact = false,
}: {
  value: BannerDraft;
  editorTitle: string;
  description?: string;
  presets: BannerPreset[];
  defaultBanner?: Pick<BannerPreset, 'key' | 'url'>;
  maxSize: number;
  returnFocus?: HTMLElement | null;
  onChange: (draft: BannerDraft) => void;
  onClose: () => void;
  onSave: () => void;
  saveDisabled: boolean;
  pending?: boolean;
  dirty?: boolean;
  errors?: string[];
  editable?: boolean;
  compact?: boolean;
}) {
  const id = useId();
  const uploadButton = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState<{ draft: BannerDraft; trigger: HTMLElement }>();
  const file = useBannerUpload(
    maxSize,
    (draft) => setEditing({ draft, trigger: uploadButton.current! }),
    errors,
  );
  useBannerPreview(value);
  const [dragging, setDragging] = useState(false);
  const disabled = pending || file.checking;
  const selected = value.choice || defaultBanner?.key;
  const atDefault =
    selected === defaultBanner?.key && sameBannerCrop(value.crop, DEFAULT_BANNER_CROP);

  useEffect(() => {
    // Removing a profile banner also removes the button that opened the editor.
    const button = uploadButton.current;
    if (!editing && !button?.closest('.tasks-modal')?.contains(document.activeElement))
      button?.focus({ preventScroll: true });
  }, [editing]);

  function accept(next: BannerDraft) {
    file.clear();
    setEditing(undefined);
    onChange(next);
  }

  function reset() {
    if (defaultBanner) accept({ choice: '', url: defaultBanner.url, crop: DEFAULT_BANNER_CROP });
  }

  return (
    <>
      <Modal
        title={t('Wybierz baner')}
        className={compact ? 'settings-banner-picker banner--compact' : 'settings-banner-picker'}
        returnFocus={returnFocus}
        onClose={onClose}
        pending={disabled}
        dirty={dirty}
        footer={
          <footer className="tasks-modal__footer">
            {defaultBanner && (
              <button
                type="button"
                className="btn btn-secondary app-action-pill banner-picker-reset"
                aria-label={t('Przywróć domyślny')}
                title={t('Przywróć domyślny')}
                disabled={disabled || (atDefault && !file.errorId)}
                onClick={reset}
              >
                <Icon name="rotate-ccw" />
                <span>{t('Przywróć domyślny')}</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary app-action-pill"
              disabled={disabled}
              onClick={(event) =>
                window.AncoreTaskModals?.close(event.currentTarget.closest('.tasks-modal')!)
              }
            >
              {t('Anuluj')}
            </button>
            <button
              type="button"
              className="tasks-modal__submit"
              disabled={disabled || !!file.fileError || saveDisabled}
              onClick={onSave}
            >
              {pending ? t('Zapisywanie…') : t('Zapisz')}
            </button>
          </footer>
        }
      >
        <div className="tasks-modal__body">
          {description && <p>{description}</p>}
          <div
            className={`image-picker-upload${dragging ? ' is-drag-over' : ''}`}
            onDragOver={(event) => {
              event.preventDefault();
              if (!disabled) setDragging(true);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null))
                setDragging(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              if (!disabled) void file.upload(event.dataTransfer.files);
            }}
          >
            <span>{t('Własny obraz')}</span>
            <div className="image-picker-upload__content">
              <div className="image-picker-upload__actions">
                <button
                  ref={uploadButton}
                  type="button"
                  className="btn btn-secondary"
                  disabled={disabled}
                  aria-invalid={!!file.errorId}
                  aria-describedby={id + '-help' + (file.errorId ? ' ' + file.errorId : '')}
                  onClick={file.choose}
                >
                  <Icon name="upload" />
                  {file.checking ? t('Sprawdzanie…') : t('Wybierz obraz')}
                </button>
                {file.input}
                <small id={id + '-help'}>
                  {t('lub przeciągnij i upuść tutaj · PNG, JPG, WebP · do')} {maxSize / 1024 / 1024}{' '}
                  MB
                  {' · '}
                  {t('zalecany rozmiar')} 1600 × {compact ? 220 : 400} px
                </small>
              </div>
            </div>
            {file.alert}
            <div className="profile-banner-preview banner-picker-preview">
              <img
                key={value.url}
                className="profile-banner-image"
                src={value.url}
                alt={t('Podgląd banera')}
                style={bannerCropStyle(value.crop)}
                draggable={false}
                onError={file.unreadable}
              />
              {editable && (
                <button
                  type="button"
                  className="banner-picker-crop"
                  aria-label={t('Kadruj baner')}
                  aria-haspopup="dialog"
                  disabled={disabled}
                  onClick={(event) => {
                    file.clear();
                    setEditing({ draft: copyBannerDraft(value), trigger: event.currentTarget });
                  }}
                >
                  <span className="btn btn-secondary profile-banner-action">
                    <Icon name="pencil" />
                    {t('Kadruj')}
                  </span>
                </button>
              )}
            </div>
          </div>
          <fieldset className="profile-banner-presets" disabled={disabled}>
            <legend>
              {t('Gotowe banery (')}
              {presets.length})
            </legend>
            <div
              className="profile-banner-grid"
              onKeyDown={(event) => {
                if (event.key !== 'Home' && event.key !== 'End') return;
                event.preventDefault();
                const options = event.currentTarget.querySelectorAll('button');
                options[event.key === 'Home' ? 0 : options.length - 1]?.focus();
              }}
            >
              {presets.map((preset) => (
                <button
                  type="button"
                  className="profile-banner-option"
                  key={preset.key}
                  title={preset.label}
                  aria-pressed={preset.key === selected}
                  onClick={() =>
                    accept({
                      choice: preset.key === defaultBanner?.key ? '' : preset.key,
                      url: preset.url,
                      crop: preset.url === value.url ? value.crop : DEFAULT_BANNER_CROP,
                    })
                  }
                >
                  <img src={preset.url} alt="" loading="lazy" />
                  <span>{preset.label}</span>
                  {preset.key === selected && <Icon name="check" />}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
      </Modal>
      {editing && (
        <BannerCropDialog
          compact={compact}
          title={editorTitle}
          initial={editing.draft}
          trigger={editing.trigger}
          maxSize={maxSize}
          defaultUrl={defaultBanner?.url}
          onRemove={reset}
          onSave={accept}
          onClose={() => setEditing(undefined)}
        />
      )}
    </>
  );
}
