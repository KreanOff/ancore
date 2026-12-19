import { t } from '../shared/i18n';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { BannerPicker } from '../shared/BannerPicker';
import type { BannerDraft } from '../shared/banner-upload';
import { errorMessage } from '../shared/api';
import { PageError, pageRequest, type Page } from '../shared/page';
import type { ProfileData } from './types';
import {
  bannerCropFromFields,
  DEFAULT_BANNER_CROP,
  normalizeBannerCrop,
  sameBannerCrop,
} from '../shared/banner-crop';

function formErrors(schema: ProfileData['banner_form']) {
  return [...schema.errors, ...schema.fields.flatMap((field) => field.errors)];
}

export default function BannerEditor({
  data,
  api,
  token,
  onClose,
}: {
  data: ProfileData;
  api: string;
  token: string;
  onClose: () => void;
}) {
  const { banner, banner_form: form } = data;
  const [selection, setSelection] = useState<BannerDraft>(() => {
    const key = form.fields.find((field) => field.name === 'banner_preset')?.value;
    const preset = data.banner_presets.find((option) => option.key === key);
    const crop = form.bound
      ? bannerCropFromFields(form.fields, banner.crop)
      : normalizeBannerCrop(banner.crop);
    if (preset) return { choice: preset.key, url: preset.url, crop };
    if (!banner.custom || form.fields.find((field) => field.name === 'remove_banner')?.checked)
      return { choice: '', url: banner.default_url, crop: DEFAULT_BANNER_CROP };
    return { choice: 'custom', url: banner.url, crop };
  });
  const [errors, setErrors] = useState(() => formErrors(form));
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const sending = useRef(false);
  const [life] = useState(() => new AbortController());
  useEffect(() => () => life.abort(), [life]);

  const { choice, file, crop } = selection;
  const remove = !choice && banner.custom;
  const changed = Boolean(
    file ||
      remove ||
      (choice && choice !== 'custom') ||
      (choice === 'custom' && !sameBannerCrop(crop, banner.crop)),
  );

  async function submit() {
    if (sending.current || !changed) return;
    const body = new FormData();
    body.set('csrfmiddlewaretoken', token);
    if (file) body.set('profile_banner', file);
    else if (remove) body.set('remove_banner', '1');
    else if (choice !== 'custom') body.set('banner_preset', choice);
    body.set('profile_banner_x', String(crop.x));
    body.set('profile_banner_y', String(crop.y));
    body.set('profile_banner_zoom', String(crop.zoom));
    sending.current = true;
    setPending(true);
    setErrors([]);
    try {
      const result = await pageRequest<{ redirect: string }>(
        api,
        data.urls.update_profile_banner,
        token,
        life.signal,
        body,
      );
      flushSync(() => {
        setSaved(true);
        setPending(false);
      });
      location.assign(result.redirect);
    } catch (error) {
      if (life.signal.aborted) return;
      if (error instanceof PageError && error.data.type === 'account-profile')
        setErrors(formErrors(((error.data as unknown as Page).data as ProfileData).banner_form));
      else setErrors([errorMessage(error)]);
      sending.current = false;
      setPending(false);
    }
  }

  return (
    <BannerPicker
      editorTitle={t('Edytuj baner użytkownika')}
      value={selection}
      presets={data.banner_presets}
      defaultBanner={{ key: '', url: banner.default_url }}
      maxSize={banner.max_size}
      onClose={onClose}
      onChange={(next) => {
        setErrors([]);
        setSelection(next);
      }}
      onSave={submit}
      saveDisabled={!changed}
      editable={!!choice}
      pending={pending}
      dirty={!saved && (changed || (form.bound && errors.length > 0))}
      errors={errors}
    />
  );
}
