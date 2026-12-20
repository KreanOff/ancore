import type { DirectoryNavigation } from './useDirectoryQuery';
import { t } from '../shared/i18n';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { PageHeader } from '../shared/PageHeader';
import { useDirtyGuard } from '../shared/useDirtyGuard';
import { SettingsActions, SettingsBody, SettingsTitle } from '../shared/SettingsForm';
import { SettingsBanner, SettingsBannerPreview, writeBannerDraft } from '../forms/SettingsBanner';
import { type BannerDraft, useBannerPreview } from '../shared/banner-upload';
import { pageRequest, PageError, type Page } from '../shared/page';
import { errorMessage } from '../shared/api';
import { SettingsFields, ErrorList, fieldValue } from './WorkspaceForm';
import TeamSettings from './TeamSettings';
import type { DirectoryData, Team, Tab } from './types';

export default function SettingsPage({
  team,
  initialTab,
  addOpen,
  api,
  token,
  onClose,
  onSaved,
  navigation,
}: {
  team: Team;
  initialTab: Tab;
  addOpen: boolean;
  api: string;
  token: string;
  onClose: () => void;
  onSaved: (url: string) => unknown;
  navigation: DirectoryNavigation;
}) {
  if (initialTab !== 'main') {
    return (
      <TeamSettings
        team={team}
        tab={initialTab}
        addOpen={addOpen}
        api={api}
        token={token}
        heading={<SettingsTitle context={t('Ustawienia Workspace')} name={team.name} />}
        workspace
        navigation={navigation}
      />
    );
  }
  return (
    <WorkspacePreferences team={team} api={api} token={token} onClose={onClose} onSaved={onSaved} />
  );
}

function WorkspacePreferences({
  team,
  api,
  token,
  onClose,
  onSaved,
}: {
  team: Team;
  api: string;
  token: string;
  onClose: () => void;
  onSaved: (url: string) => unknown;
}) {
  const [schema, setSchema] = useState(team.form),
    [name, setName] = useState(team.form ? fieldValue(team.form, 'name') : team.name),
    [description, setDescription] = useState(
      team.form ? fieldValue(team.form, 'description') : team.description,
    ),
    [dirty, setDirty] = useState(!!team.form?.bound),
    [pending, setPending] = useState(false),
    [error, setError] = useState('');
  const [bannerDraft, setBannerDraft] = useState<BannerDraft>();
  useBannerPreview(bannerDraft);
  const bannerFields = schema?.fields.filter((field) => field.name.startsWith('banner_')) ?? [];
  const life = useRef(new AbortController()),
    sending = useRef(false),
    mainForm = useRef<HTMLFormElement>(null),
    errorBox = useRef<HTMLDivElement>(null);
  useEffect(() => () => life.current.abort(), []);
  useEffect(() => {
    const form = mainForm.current!;
    // Native events include avatar commits but exclude drafts in the banner dialog portal.
    const changed = () => setDirty(true);
    form.addEventListener('input', changed);
    form.addEventListener('change', changed);
    return () => {
      form.removeEventListener('input', changed);
      form.removeEventListener('change', changed);
    };
  }, []);
  useDirtyGuard(dirty, pending);
  useEffect(() => {
    if (!error) return;
    const field = mainForm.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (field) field.focus();
    else errorBox.current?.focus();
  }, [error, schema]);
  return (
    <div
      className="tasks-page work-page space-settings-page workspace-settings-page"
      data-react-screen="workspace-settings"
      aria-busy={pending}
    >
      <PageHeader
        heading={<SettingsTitle context={t('Ustawienia Workspace')} name={team.name} />}
      />
      <section
        id="workspace-panel-main"
        aria-label={t('Ustawienia Workspace')}
        className="space-settings-panel"
        data-workplace-tab-panel="main"
      >
        <form
          id="workspace-edit-form"
          className="tasks-modal__form"
          ref={mainForm}
          onSubmit={async (e) => {
            e.preventDefault();
            if (sending.current || !team.can_manage) return;
            const body = new FormData(e.currentTarget);
            writeBannerDraft(body, bannerDraft, schema?.banner?.version);
            body.set('view', 'workspaces');
            body.set('tab', 'main');
            sending.current = true;
            setPending(true);
            setError('');
            try {
              const result = await pageRequest<{ redirect: string }>(
                api,
                team.update_url,
                token,
                life.current.signal,
                body,
              );
              if (life.current.signal.aborted) return;
              flushSync(() => {
                setPending(false);
                setDirty(false);
              });
              await onSaved(result.redirect);
            } catch (e) {
              if (!life.current.signal.aborted) {
                if (e instanceof PageError) {
                  const corrected = ((e.data as unknown as Page).data as DirectoryData)?.team?.form;
                  if (corrected) setSchema(corrected);
                }
                setError(errorMessage(e));
              }
            } finally {
              sending.current = false;
              setPending(false);
            }
          }}
        >
          <SettingsBody>
            {error ||
            schema?.errors.length ||
            schema?.fields.some((field) => field.errors.length) ? (
              <div className="space-settings-message" ref={errorBox} tabIndex={-1}>
                <ErrorList schema={schema} message={error} />
              </div>
            ) : null}
            <fieldset className="resources-react-fieldset" disabled={pending}>
              {team.can_manage && schema?.banner ? (
                <SettingsBanner
                  banner={schema.banner}
                  editorTitle={t('Edytuj baner Workspace')}
                  draft={bannerDraft}
                  errors={bannerFields.flatMap((field) => field.errors)}
                  onChange={(draft) => {
                    setBannerDraft(draft);
                    setDirty(true);
                    if (bannerFields.some((field) => field.errors.length))
                      setSchema({
                        ...schema,
                        fields: schema.fields.map((field) =>
                          bannerFields.includes(field) ? { ...field, errors: [] } : field,
                        ),
                      });
                  }}
                />
              ) : (
                <SettingsBannerPreview
                  url={team.banner_url}
                  crop={team.banner_crop}
                  label={t('Baner Workspace')}
                />
              )}
              <SettingsFields
                schema={schema}
                id="workspace-edit-form"
                name={name}
                description={description}
                setName={setName}
                setDescription={setDescription}
                code={team.code}
                readonly={!team.can_manage}
              />
            </fieldset>
          </SettingsBody>
          <SettingsActions
            dirty={dirty}
            pending={pending}
            readOnly={!team.can_manage}
            onCancel={onClose}
          />
        </form>
      </section>
    </div>
  );
}
