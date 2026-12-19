import { locale, t } from '../shared/i18n';
import { useState } from 'react';
import { Icon } from '../shared/Icon';
import { LoadMore } from '../shared/LoadMore';
import { Modal } from '../shared/Modal';
import { ReportDownloads, type ReportFiles } from './ReportDownloads';
import ReportHistory from './ReportHistory';
import { useDialogRequest } from '../shared/useDialogRequest';
import { dateLabel } from './types';

export type ReportWindow = { count: number; end: number; next_url: string };
type Choice = { value: string; label: string };
type Connection = { api: string; csrfToken: string };

export type ReportStatistic = { label: string; field: string; value: string };
export interface ReportRow extends ReportFiles {
  id: string;
  name: string;
  description: string;
  icon: string;
  scope: string;
  metrics: string[];
  statistics: ReportStatistic[];
  preview_url: string;
  history_url: string;
  collection_period: string;
  retention_count: number;
  snapshot_count: number;
  edit_url: string;
  delete_url: string;
}
export interface ReportCatalogData {
  rows: ReportRow[];
  period_choices: [string, string][];
  window: ReportWindow;
  metric_choices: (Choice & { group: string })[];
  statistic_choices: (Choice & { options: Choice[] })[];
  create_url: string;
}
interface Preview {
  name: string;
  columns: string[];
  rows: (string | number | null)[][];
  window: ReportWindow;
}

const headings = [
  ['file-text', t('Raport')],
  ['list-checks', t('Zawartość')],
  ['calendar-days', t('Zakres')],
  ['download', t('Pobieranie')],
];

function displayCell(report: string, index: number, value: string | number | null) {
  if (value == null || value === '') return '—';
  if (typeof value === 'number') return value.toLocaleString(locale);
  if ((report === 'tasks' || report === 'overdue') && index >= 7) return dateLabel(value, true);
  if ((report === 'activity' && index === 0) || (report === 'sprints' && [2, 3].includes(index)))
    return dateLabel(value);
  return value;
}

function ReportPreview({
  api,
  csrfToken,
  row,
  returnFocus,
  onClose,
}: Connection & { row: ReportRow; returnFocus: HTMLElement; onClose: () => void }) {
  const {
    data: preview,
    loading,
    error,
    load,
  } = useDialogRequest<Preview>(
    api,
    csrfToken,
    row.preview_url,
    (result) => !!result?.window && Array.isArray(result.rows) && Array.isArray(result.columns),
    t('Nie udało się odczytać danych raportu.'),
  );

  return (
    <Modal
      title={preview?.name || row.name}
      returnFocus={returnFocus}
      onClose={onClose}
      className="work-modal work-report-preview"
    >
      <div className="tasks-modal__body" aria-busy={loading}>
        {preview ? (
          <>
            <div
              className="work-report-preview-scroll"
              role="region"
              aria-label={t('Podgląd raportu')}
              tabIndex={0}
            >
              <table className="app-data-table app-data-table--native" aria-label={preview.name}>
                <thead>
                  <tr>
                    {preview.columns.map((column) => (
                      <th scope="col" key={column}>
                        <span className="app-table-heading">{column}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((values, index) => (
                    <tr key={index}>
                      {values.map((value, cell) => (
                        <td key={cell}>{displayCell(row.id, cell, value)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!preview.rows.length ? (
              <p className="work-caption">{t('Brak danych dla wybranego zakresu.')}</p>
            ) : null}
            <LoadMore
              loaded={preview.window.end}
              total={preview.window.count}
              hasMore={!!preview.window.next_url}
              loading={loading}
              error={error}
              label={t('Wiersze raportu')}
              onLoad={() => void load(preview.window.next_url)}
            />
          </>
        ) : error ? (
          <div className="work-reports-error tasks-modal__errors" role="alert">
            {error}
            <button
              type="button"
              className="tasks-filter-button"
              onClick={() => void load(row.preview_url)}
            >
              {t('Spróbuj ponownie')}
            </button>
          </div>
        ) : (
          <p role="status">{t('Wczytywanie raportu…')}</p>
        )}
      </div>
      <footer className="tasks-modal__footer">
        <button type="button" className="btn btn-secondary app-action-pill" data-close-modal>
          {t('Zamknij')}
        </button>
        {preview ? <ReportDownloads files={row} name={row.name} dialog /> : null}
      </footer>
    </Modal>
  );
}

export function ReportCatalog({
  catalog,
  api,
  csrfToken,
  busy,
  onEdit,
  onRemove,
  onLoad,
}: Connection & {
  catalog: ReportCatalogData;
  busy: boolean;
  onEdit: (report: ReportRow, trigger: HTMLElement) => void;
  onRemove: (report: ReportRow) => void;
  onLoad: (url: string) => Promise<void>;
}) {
  const [preview, setPreview] = useState<{
    row: ReportRow;
    trigger: HTMLElement;
    history?: boolean;
  } | null>(null);
  const Dialog = preview?.history ? ReportHistory : ReportPreview;
  const [loading, setLoading] = useState(false);
  async function more() {
    if (loading || busy || !catalog.window.next_url) return;
    setLoading(true);
    try {
      await onLoad(catalog.window.next_url);
    } finally {
      setLoading(false);
    }
  }
  return (
    <>
      <div className="work-report-catalog">
        <div
          className="work-report-scroll"
          role="region"
          aria-label={t('Raporty przestrzeni')}
          tabIndex={0}
        >
          <table
            className="app-data-table app-data-table--native"
            aria-label={t('Raporty przestrzeni')}
          >
            <thead>
              <tr>
                {headings.map(([icon, text]) => (
                  <th scope="col" key={text}>
                    <span className="app-table-heading">
                      <Icon name={icon} />
                      {text}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {catalog.rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row">
                    <div className="work-report-title">
                      <button
                        type="button"
                        className="work-report-open"
                        aria-haspopup="dialog"
                        title={t('Podgląd raportu „{name}”', { name: row.name })}
                        disabled={busy}
                        onClick={(event) => setPreview({ row, trigger: event.currentTarget })}
                      >
                        <Icon name={row.icon} />
                        <span>
                          {row.name}
                          <small className="work-report-mobile-scope" aria-hidden="true">
                            {row.scope}
                          </small>
                        </span>
                      </button>
                      {row.history_url ? (
                        <button
                          type="button"
                          className="tasks-filter-button"
                          disabled={busy}
                          aria-label={t('Historia raportu „{name}”', { name: row.name })}
                          aria-haspopup="dialog"
                          onClick={(event) =>
                            setPreview({ row, trigger: event.currentTarget, history: true })
                          }
                        >
                          <Icon name="history" />
                          {t('Historia')}
                        </button>
                      ) : null}
                      {row.edit_url ? (
                        <button
                          type="button"
                          className="tasks-icon-button"
                          disabled={busy}
                          title={t('Edytuj raport')}
                          aria-label={t('Edytuj raport „{name}”', { name: row.name })}
                          aria-haspopup="dialog"
                          onClick={(event) => onEdit(row, event.currentTarget)}
                        >
                          <Icon name="pencil" />
                        </button>
                      ) : null}
                      {row.delete_url ? (
                        <button
                          type="button"
                          className="tasks-icon-button"
                          disabled={busy}
                          title={t('Usuń raport')}
                          aria-label={t('Usuń raport „{name}”', { name: row.name })}
                          aria-haspopup="dialog"
                          onClick={() => onRemove(row)}
                        >
                          <Icon name="trash-2" />
                        </button>
                      ) : null}
                    </div>
                  </th>
                  <td>
                    <span className="work-report-description" title={row.description}>
                      {row.description}
                    </span>
                  </td>
                  <td>{row.scope}</td>
                  <td>
                    <ReportDownloads files={row} name={row.name} busy={busy} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <LoadMore
          loaded={catalog.window.end}
          total={catalog.window.count}
          hasMore={!!catalog.window.next_url}
          loading={loading}
          disabled={busy}
          onLoad={() => void more()}
          label={t('Raporty')}
          completeLabel={t('Wszystkie raporty')}
        />
      </div>
      {preview ? (
        <Dialog
          api={api}
          csrfToken={csrfToken}
          row={preview.row}
          returnFocus={preview.trigger}
          onClose={() => setPreview(null)}
        />
      ) : null}
    </>
  );
}
