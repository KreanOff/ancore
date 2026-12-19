import { useEffect, useId, useState } from 'react';
import {
  type BannerSettings,
  bannerDraft,
  sameBannerDraft,
  writeBannerDraft,
} from '../forms/SettingsBanner';
import { errorMessage } from '../shared/api';
import type { BannerCrop } from '../shared/banner-crop';
import type { BannerDraft } from '../shared/banner-upload';
import { BannerPicker } from '../shared/BannerPicker';
import { Dropdown } from '../shared/Dropdown';
import { Icon } from '../shared/Icon';
import { t } from '../shared/i18n';
import { pageRequest } from '../shared/page';

export interface WorkspaceBanner {
  banner_url: string;
  banner_preset: string;
  banner_crop: BannerCrop;
}

export function WorkspaceBannerAction({
  api,
  url,
  csrfToken,
  onSaved,
}: {
  api: string;
  url: string;
  csrfToken: string;
  onSaved: (banner: WorkspaceBanner) => void;
}) {
  const triggerId = useId();
  const [life] = useState(() => new AbortController());
  useEffect(() => () => life.abort(), [life]);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [editor, setEditor] = useState<{
    banner: BannerSettings;
    draft: BannerDraft;
    returnFocus: HTMLElement | null;
  }>();

  async function open() {
    const returnFocus = document.getElementById(triggerId);
    setPending(true);
    setErrors([]);
    try {
      const banner = await pageRequest<BannerSettings>(api, url, csrfToken, life.signal);
      if (!life.signal.aborted) setEditor({ banner, draft: bannerDraft(banner), returnFocus });
    } catch (error) {
      if (!life.signal.aborted) window.showNotification?.(errorMessage(error), 'error');
    } finally {
      setPending(false);
    }
  }

  async function save() {
    if (!editor || pending) return;
    const body = new FormData();
    writeBannerDraft(body, editor.draft, editor.banner.version);
    setPending(true);
    setErrors([]);
    try {
      const saved = await pageRequest<WorkspaceBanner>(api, url, csrfToken, life.signal, body);
      if (!life.signal.aborted) {
        onSaved(saved);
        setEditor(undefined);
      }
    } catch (error) {
      if (!life.signal.aborted) setErrors([errorMessage(error)]);
    } finally {
      setPending(false);
    }
  }

  const changed =
    !!editor && !sameBannerDraft(editor.draft, bannerDraft(editor.banner), editor.banner.default);
  return (
    <>
      <Dropdown
        label={t('Działania: {name}', { name: t('Dla ciebie') })}
        className="documents-item-actions"
        triggerClassName="tasks-icon-button documents-icon-button"
        trigger={<Icon name="ellipsis" />}
        triggerProps={{ id: triggerId }}
        menuClass="tasks-section-menu documents-item-menu"
        role="group"
        disabled={pending}
      >
        {(close) => (
          <div className="documents-menu-actions">
            <button
              type="button"
              className="tasks-project-menu-button"
              aria-haspopup="dialog"
              onClick={() => {
                close();
                void open();
              }}
            >
              <Icon name="image" />
              <span>{t('Zmień baner')}</span>
            </button>
          </div>
        )}
      </Dropdown>
      {editor && (
        <BannerPicker
          compact
          value={editor.draft}
          editorTitle={t('Edytuj baner Workspace')}
          description={t('Ten baner zobaczą wszyscy w tym Workspace.')}
          presets={editor.banner.presets}
          defaultBanner={editor.banner.presets.find((item) => item.key === editor.banner.default)}
          maxSize={editor.banner.max_size}
          returnFocus={editor.returnFocus}
          onClose={() => setEditor(undefined)}
          onChange={(draft) => {
            setErrors([]);
            setEditor({ ...editor, draft });
          }}
          dirty={changed}
          saveDisabled={!changed}
          pending={pending}
          errors={errors}
          onSave={save}
        />
      )}
    </>
  );
}
