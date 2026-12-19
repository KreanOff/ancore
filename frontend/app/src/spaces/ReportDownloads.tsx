import { t } from '../shared/i18n';
import { Icon } from '../shared/Icon';

export type ReportFiles = { xlsx_url: string; export_url: string };

export function ReportDownloads({
  files,
  name,
  busy = false,
  dialog = false,
}: {
  files: ReportFiles;
  name: string;
  busy?: boolean;
  dialog?: boolean;
}) {
  const excel = (
    <a
      className={
        dialog ? 'tasks-filter-button app-action-pill app-action-primary' : 'tasks-filter-button'
      }
      href={busy ? undefined : files.xlsx_url}
      aria-disabled={busy}
      aria-label={t('Pobierz Excel – {name}', { name })}
      title={t('Pobierz arkusz Excel (.xlsx)')}
      download
    >
      <Icon name="download" />
      Excel
    </a>
  );
  const csv = (
    <a
      className={dialog ? 'tasks-filter-button app-action-pill' : 'tasks-filter-button'}
      href={busy ? undefined : files.export_url}
      aria-disabled={busy}
      aria-label={t('Pobierz CSV – {name}', { name })}
      title={t('Pobierz plik CSV')}
      download
    >
      CSV
    </a>
  );
  return (
    <div className="work-report-downloads">
      {dialog ? csv : excel}
      {dialog ? excel : csv}
    </div>
  );
}
