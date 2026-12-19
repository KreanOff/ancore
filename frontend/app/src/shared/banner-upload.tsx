import { t } from './i18n';
import { useEffect, useId, useRef, useState } from 'react';
import { type BannerCrop, DEFAULT_BANNER_CROP } from './banner-crop';

export type BannerDraft = { choice: string; url: string; file?: File; crop: BannerCrop };

// Each dialog owns its preview and may close without changing the parent draft.
export function copyBannerDraft(draft: BannerDraft): BannerDraft {
  return draft.file ? { ...draft, url: URL.createObjectURL(draft.file) } : draft;
}

export function useBannerPreview(draft?: BannerDraft) {
  const localUrl = draft?.file && draft.url;
  useEffect(
    () => () => {
      if (localUrl) URL.revokeObjectURL(localUrl);
    },
    [localUrl],
  );
}

export function bannerFileError(file: File, maxSize: number) {
  if (
    !/\.(png|jpe?g|webp)$/i.test(file.name) ||
    (file.type && !['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type))
  )
    return t('Wybierz obraz w formacie PNG, JPG lub WebP.');
  if (!file.size) return t('Wybrany plik jest pusty.');
  if (file.size > maxSize)
    return t('Obraz może mieć maksymalnie {size} MB.', { size: maxSize / 1024 / 1024 });
  return '';
}

export function useBannerUpload(
  maxSize: number,
  onFile: (draft: BannerDraft) => void,
  errors?: string[],
) {
  const input = useRef<HTMLInputElement>(null);
  const alert = useRef<HTMLDivElement>(null);
  const id = useId();
  const [fileError, setFileError] = useState('');
  const [checking, setChecking] = useState(false);
  const problems = fileError ? [fileError] : (errors ?? []);
  const unreadable = () => setFileError(t('Nie udało się odczytać obrazu. Wybierz inny plik.'));

  useEffect(() => {
    if (fileError || errors?.length) alert.current?.focus();
  }, [fileError, errors]);

  async function upload(files: FileList | null) {
    if (checking || !files?.length) return;
    if (files.length !== 1) return setFileError(t('Wybierz jeden obraz.'));
    const file = files[0];
    const problem = bannerFileError(file, maxSize);
    if (problem) return setFileError(problem);
    setChecking(true);
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      URL.revokeObjectURL(url);
      if (input.current) {
        setChecking(false);
        unreadable();
      }
      return;
    }
    if (!input.current) return URL.revokeObjectURL(url);
    setChecking(false);
    setFileError('');
    onFile({ choice: 'custom', url, file, crop: DEFAULT_BANNER_CROP });
  }

  return {
    upload,
    checking,
    fileError,
    unreadable,
    clear: () => setFileError(''),
    choose: () => input.current?.click(),
    errorId: problems.length ? id : undefined,
    input: (
      <input
        ref={input}
        hidden
        type="file"
        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        disabled={checking}
        onChange={(event) => {
          void upload(event.currentTarget.files);
          event.currentTarget.value = '';
        }}
      />
    ),
    alert: problems.length ? (
      <div ref={alert} role="alert" tabIndex={-1} id={id} className="tasks-modal__errors">
        {problems.map((error, index) => (
          <p key={index}>{error}</p>
        ))}
      </div>
    ) : null,
  };
}
