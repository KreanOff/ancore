import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import { Icon } from '../shared/Icon';
import { Modal } from '../shared/Modal';
import { SettingsSection } from '../shared/SettingsForm';

type Preset = { key: string; label: string; url: string };
export type BannerSettings = {
  selected: string;
  default: string;
  url: string;
  max_size: number;
  presets: Preset[];
};
export type BannerDraft = { choice: string; url: string; file?: File };

export function bannerFileError(file: File, maxSize: number) {
  if (
    !/\.(png|jpe?g|webp)$/i.test(file.name) ||
    (file.type && !['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type))
  )
    return 'Wybierz obraz w formacie PNG, JPG lub WebP.';
  if (!file.size) return 'Wybrany plik jest pusty.';
  if (file.size > maxSize) return `Obraz może mieć maksymalnie ${maxSize / 1024 / 1024} MB.`;
  return '';
}

export function SettingsBanner({
  banner,
  draft,
  errors,
  onChange,
}: {
  banner: BannerSettings;
  draft?: BannerDraft;
  errors: string[];
  onChange: (draft: BannerDraft) => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = (draft?.choice ?? banner.selected) || banner.default;
  const current = banner.presets.find((preset) => preset.key === selected);
  const label = current?.label || 'Własny obraz';

  return (
    <SettingsSection title="Baner">
      <div className="app-form-wide">
        <div className="profile-banner settings-banner">
          <img className="profile-banner-image" src={draft?.url ?? banner.url} alt={label} />
          <button
            ref={trigger}
            className="btn btn-secondary profile-banner-action"
            type="button"
            aria-haspopup="dialog"
            aria-invalid={!!errors.length}
            aria-describedby={errors.length ? 'settings-banner-errors' : undefined}
            onClick={() => setOpen(true)}
          >
            <Icon name="image" />
            Zmień baner
          </button>
        </div>
        {errors.length > 0 && (
          <div className="tasks-modal__errors" id="settings-banner-errors" role="alert">
            {errors.map((error, index) => (
              <p key={index}>{error}</p>
            ))}
          </div>
        )}
      </div>
      {open && (
        <BannerPicker
          banner={banner}
          selected={selected}
          returnFocus={trigger.current}
          onClose={() => setOpen(false)}
          onSelect={(next) => {
            if (next.file || (next.choice || banner.default) !== selected) onChange(next);
            setOpen(false);
          }}
        />
      )}
    </SettingsSection>
  );
}

function BannerPicker({
  banner,
  selected,
  returnFocus,
  onClose,
  onSelect,
}: {
  banner: BannerSettings;
  selected: string;
  returnFocus: HTMLElement | null;
  onClose: () => void;
  onSelect: (value: BannerDraft) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const activePreset = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const errorTarget = useRef<HTMLDivElement>(null);
  useEffect(() => {
    activePreset.current?.focus();
  }, []);

  function showError(message: string) {
    setError(message);
    requestAnimationFrame(() => errorTarget.current?.scrollIntoView({ block: 'nearest' }));
  }
  const size = banner.max_size / 1024 / 1024;
  const defaultPreset = banner.presets.find((item) => item.key === banner.default);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    event.currentTarget.value = '';
    const problem = bannerFileError(file, banner.max_size);
    if (problem) return showError(problem);
    setChecking(true);
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      URL.revokeObjectURL(url);
      setChecking(false);
      showError('Nie udało się odczytać obrazu. Wybierz inny plik.');
      return;
    }
    if (!input.current) return URL.revokeObjectURL(url);
    onSelect({ choice: 'custom', url, file });
  }

  return (
    <Modal
      title="Zmień baner"
      returnFocus={returnFocus}
      onClose={onClose}
      pending={checking}
      className="settings-banner-picker"
      footer={
        <footer className="tasks-modal__footer">
          {defaultPreset && (
            <button
              type="button"
              className="btn btn-secondary app-action-pill"
              disabled={checking || selected === banner.default}
              onClick={() => onSelect({ choice: '', url: defaultPreset.url })}
            >
              <Icon name="rotate-ccw" />
              Przywróć domyślny
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary app-action-pill"
            disabled={checking}
            onClick={onClose}
          >
            Anuluj
          </button>
          <button
            type="button"
            className="tasks-modal__submit"
            disabled={checking}
            aria-describedby="settings-banner-help"
            onClick={() => input.current?.click()}
          >
            <Icon name="upload" />
            {checking ? 'Sprawdzanie…' : 'Wgraj obraz'}
          </button>
        </footer>
      }
    >
      <div className="tasks-modal__body">
        <input ref={input} hidden type="file" accept=".jpg,.jpeg,.png,.webp" onChange={upload} />
        <div
          className="profile-banner-grid"
          role="group"
          aria-label="Gotowe banery"
          onKeyDown={(event) => {
            if (event.key !== 'Home' && event.key !== 'End') return;
            event.preventDefault();
            const options = event.currentTarget.querySelectorAll('button');
            options[event.key === 'Home' ? 0 : options.length - 1]?.focus();
          }}
        >
          {banner.presets.map((preset) => (
            <button
              type="button"
              className="profile-banner-option"
              key={preset.key}
              ref={preset.key === selected ? activePreset : null}
              disabled={checking}
              aria-pressed={preset.key === selected}
              onClick={() =>
                onSelect({
                  choice: preset.key === banner.default ? '' : preset.key,
                  url: preset.url,
                })
              }
            >
              <img src={preset.url} alt="" loading="lazy" />
              <span>{preset.label}</span>
              {preset.key === selected && <Icon name="check" />}
            </button>
          ))}
        </div>
        <p id="settings-banner-help" className="profile-banner-help">
          Własny obraz w formacie PNG, JPG lub WebP do {size} MB. Najlepiej sprawdzi się szerokie
          zdjęcie.
        </p>
        {error && (
          <div ref={errorTarget} role="alert" className="tasks-modal__errors">
            {error}
          </div>
        )}
      </div>
    </Modal>
  );
}
