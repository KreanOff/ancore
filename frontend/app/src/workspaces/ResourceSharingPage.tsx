import { usePaginatedPage } from '../shared/usePaginatedPage';
import type { PageProps } from '../shared/page';
import TeamSettings from './TeamSettings';
import type { SharingData } from './types';

export default function ResourceSharingPage({ initial, csrfToken }: PageProps) {
  const navigation = usePaginatedPage<SharingData>({ initial, csrfToken });
  const { data } = navigation;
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
      navigation={navigation}
    />
  );
}
