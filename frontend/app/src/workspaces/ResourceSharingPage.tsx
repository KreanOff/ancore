import { t } from '../shared/i18n';
import { useEffect, useState } from 'react';
import { pageRequest, type Page, type PageProps } from '../shared/page';
import TeamSettings from './TeamSettings';
import type { SharingData } from './types';

export default function ResourceSharingPage({ initial, csrfToken }: PageProps) {
  const [data, setData] = useState(initial.data as SharingData);
  const [life] = useState(() => new AbortController());
  useEffect(() => () => life.abort(), [life]);

  async function reload(url: string) {
    const response = await pageRequest<Page>(initial.api_url, url, csrfToken, life.signal);
    if (response.type !== 'resource-sharing')
      throw new Error(t('Nie udało się odczytać udostępnień.'));
    if (!life.signal.aborted) setData(response.data as SharingData);
  }

  return (
    <TeamSettings
      team={data.team}
      tab={data.tab}
      addOpen={data.add_open ?? false}
      api={initial.api_url}
      token={csrfToken}
      heading={<h1 className="tasks-topbar-title">{data.title}</h1>}
      notice={
        data.notice ? (
          <>
            {data.notice}
            {data.notice_url && data.notice_link_label ? (
              <>
                {' '}
                <a href={data.notice_url}>{data.notice_link_label}</a>
              </>
            ) : null}
          </>
        ) : null
      }
      reload={reload}
    />
  );
}
