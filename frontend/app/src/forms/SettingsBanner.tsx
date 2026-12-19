import { t } from '../shared/i18n';
import { type ReactNode, useRef, useState } from 'react';
import { BannerPicker, type BannerPreset } from '../shared/BannerPicker';
import { type BannerDraft, copyBannerDraft } from '../shared/banner-upload';
import {
  type BannerCrop,
  bannerCropStyle,
  normalizeBannerCrop,
  sameBannerCrop,
} from '../shared/banner-crop';
import { Icon } from '../shared/Icon';
import { SettingsSection } from '../shared/SettingsForm';

export type BannerSettings = {
  version: string;
  selected: string;
  default: string;
  url: string;
  crop: BannerCrop;
  max_size: number;
  presets: BannerPreset[];
};

export function bannerDraft(banner: BannerSettings): BannerDraft {
  return { choice: banner.selected, url: banner.url, crop: normalizeBannerCrop(banner.crop) };
}

export function sameBannerDraft(a: BannerDraft, b: BannerDraft, defaultChoice: string) {
  return (
    a.file === b.file &&
    (a.choice || defaultChoice) === (b.choice || defaultChoice) &&
    sameBannerCrop(a.crop, b.crop)
  );
}

export function writeBannerDraft(values: FormData, draft?: BannerDraft, version?: string) {
  if (!draft) return;
  if (version !== undefined) values.set('banner_version', version);
  values.set('banner_choice', draft.choice);
  values.set('banner_x', String(draft.crop.x));
  values.set('banner_y', String(draft.crop.y));
  values.set('banner_zoom', String(draft.crop.zoom));
  if (draft.file) values.set('banner_file', draft.file);
}

export function SettingsBannerPreview({
  url,
  crop,
  label,
  errors = [],
  children,
}: {
  url: string;
  crop: BannerCrop;
  label: string;
  errors?: string[];
  children?: ReactNode;
}) {
  return (
    <SettingsSection title={t('Baner')}>
      <div className="app-form-wide">
        <div className="profile-banner settings-banner">
          <img
            className="profile-banner-image"
            src={url}
            alt={label}
            style={bannerCropStyle(crop)}
          />
          {children}
        </div>
        {errors.length > 0 && (
          <div className="tasks-modal__errors" id="settings-banner-errors" role="alert">
            {errors.map((error, index) => (
              <p key={index}>{error}</p>
            ))}
          </div>
        )}
      </div>
    </SettingsSection>
  );
}

export function SettingsBanner({
  banner,
  editorTitle,
  draft,
  errors,
  onChange,
}: {
  banner: BannerSettings;
  editorTitle: string;
  draft?: BannerDraft;
  errors: string[];
  onChange: (draft: BannerDraft) => void;
}) {
  const [selection, setSelection] = useState<BannerDraft>();
  const trigger = useRef<HTMLButtonElement>(null);
  const preview = draft ?? bannerDraft(banner);
  const selected = preview.choice || banner.default;
  const current = banner.presets.find((preset) => preset.key === selected);
  const label = current?.label || t('Własny obraz');

  return (
    <>
      <SettingsBannerPreview url={preview.url} crop={preview.crop} label={label} errors={errors}>
        <button
          ref={trigger}
          className="btn btn-secondary profile-banner-action"
          type="button"
          aria-haspopup="dialog"
          aria-invalid={!!errors.length}
          aria-describedby={errors.length ? 'settings-banner-errors' : undefined}
          onClick={() => setSelection(copyBannerDraft(preview))}
        >
          <Icon name="image" />
          {t('Zmień baner')}
        </button>
      </SettingsBannerPreview>

      {selection && (
        <BannerPicker
          compact
          value={selection}
          editorTitle={editorTitle}
          presets={banner.presets}
          defaultBanner={banner.presets.find((item) => item.key === banner.default)}
          maxSize={banner.max_size}
          returnFocus={trigger.current}
          onClose={() => setSelection(undefined)}
          onChange={setSelection}
          saveDisabled={sameBannerDraft(selection, preview, banner.default)}
          onSave={() => {
            onChange(copyBannerDraft(selection));
            setSelection(undefined);
          }}
        />
      )}
    </>
  );
}
