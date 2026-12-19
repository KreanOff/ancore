import { locale, t } from '../shared/i18n';
import { type FormEvent, useMemo, useState } from 'react';
import { LoadMore } from '../shared/LoadMore';
import { Modal } from '../shared/Modal';
import { Select } from '../shared/Select';
import type { ReportRow, ReportWindow } from './ReportCatalog';
import { ReportDownloads, type ReportFiles } from './ReportDownloads';
import ReportHistoryChart, { type HistoryPoint } from './ReportHistoryChart';
import { dateLabel } from './types';
import { useDialogRequest } from '../shared/useDialogRequest';

type HistoryData = ReportFiles & {
  today: string;
  start: string;
  end: string;
  statistic: string;
  series: [string, string][];
  periodic: boolean;
  recent: boolean;
  points: HistoryPoint[];
  window: ReportWindow;
};

const periods: [string, string][] = [
  ['2', t('Ostatnie 2 dni')],
  ['7', t('Ostatnie 7 dni')],
  ['14', t('Ostatnie 14 dni')],
  ['30', t('Ostatnie 30 dni')],
  ['90', t('Ostatnie 90 dni')],
  ['custom', t('Własny zakres')],
];
const signed = new Intl.NumberFormat(locale, {
  signDisplay: 'exceptZero',
  maximumFractionDigits: 1,
});
const number = new Intl.NumberFormat(locale);

function HistoryResults({ data }: { data: HistoryData }) {
  const percent = data.statistic === 'completion_percent';
  const format = (value: number) => number.format(value) + (percent ? '%' : '');
  const change = (value: number) => signed.format(value) + (percent ? t(' p.p.') : '');
  const readings = data.points.flatMap((point, index) => {
    if (point.value === null) return [];
    const previous = data.points[index - 1];
    return [
      {
        ...point,
        value: point.value,
        delta:
          previous?.value == null || previous.collection_period !== point.collection_period
            ? '—'
            : change(point.value - previous.value),
      },
    ];
  });
  if (!readings.length)
    return (
      <p className="work-caption" role="status">
        {t('Brak pomiarów tej statystyki w wybranym okresie. Wybierz inny zakres lub statystykę.')}
      </p>
    );
  const label = data.series.find(([key]) => key === data.statistic)![1];
  const first = readings[0];
  const last = readings[readings.length - 1];
  return (
    <>
      {readings.length === 1 ? (
        <p role="status">
          {dateLabel(first.date)} · <strong>{format(first.value)}</strong>
          {t('. W tym okresie jest jeden pomiar. Zmianę zobaczysz po drugim pomiarze.')}
        </p>
      ) : (
        <div className="work-reports-activity work-report-history-summary" role="status">
          <div>
            <span>
              {t('Pierwszy pomiar')}
              <time dateTime={first.date}>{dateLabel(first.date)}</time>
            </span>
            <strong>{format(first.value)}</strong>
          </div>
          <div>
            <span>
              {t('Ostatni pomiar')}
              <time dateTime={last.date}>{dateLabel(last.date)}</time>
            </span>
            <strong>{format(last.value)}</strong>
          </div>
          <div>
            <span>{t('Zmiana w okresie')}</span>
            <strong>
              {first.collection_period === last.collection_period
                ? change(last.value - first.value)
                : '—'}
            </strong>
          </div>
        </div>
      )}
      <ReportHistoryChart points={data.points} label={label} />
      <div
        className="work-report-preview-scroll"
        role="region"
        aria-label={data.periodic ? t('Wyniki raportów') : t('Pomiary dzienne')}
        tabIndex={0}
      >
        <table className="app-data-table app-data-table--native" aria-label={label}>
          <thead>
            <tr>
              <th scope="col">{data.periodic ? t('Okres raportu') : t('Data pomiaru')}</th>
              <th scope="col">{t('Wartość')}</th>
              <th
                scope="col"
                title={
                  data.periodic
                    ? t('Zmiana względem poprzedniego raportu')
                    : t('Zmiana względem poprzedniego dnia')
                }
              >
                {data.periodic ? t('Zmiana') : t('Zmiana dzienna')}
              </th>
            </tr>
          </thead>
          <tbody>
            {readings
              .reverse()
              .slice(0, data.window.end)
              .map((point) => (
                <tr key={point.date}>
                  <th scope="row">
                    <time
                      dateTime={point.captured_at || undefined}
                      title={dateLabel(point.captured_at, true)}
                    >
                      {data.periodic
                        ? point.period_start === point.date
                          ? dateLabel(point.date)
                          : `${dateLabel(point.period_start)} – ${dateLabel(point.date)}`
                        : dateLabel(point.captured_at, true)}
                    </time>
                  </th>
                  <td>{format(point.value)}</td>
                  <td>{point.delta}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function ReportHistory({
  api,
  csrfToken,
  row,
  returnFocus,
  onClose,
}: {
  api: string;
  csrfToken: string;
  row: ReportRow;
  returnFocus: HTMLElement;
  onClose: () => void;
}) {
  const [period, setPeriod] = useState(
    () => new URL(row.history_url, location.origin).searchParams.get('report_period') || '30',
  );
  const ranges = useMemo<[string, string][]>(
    () => [
      ['recent', row.retention_count ? t('Zachowane raporty') : t('Ostatnie 20 raportów')],
      ...periods,
    ],
    [row.retention_count],
  );
  const { data, error, loading, load } = useDialogRequest<HistoryData>(
    api,
    csrfToken,
    row.history_url,
    (result) =>
      !!result?.window &&
      Array.isArray(result.points) &&
      result.series.some(([key]) => key === result.statistic),
    t('Nie udało się odczytać danych raportu.'),
  );
  function choose(params: Record<string, string>) {
    const url = new URL(row.history_url, location.origin);
    url.searchParams.delete('report_period');
    if (data) url.searchParams.set('statistic', data.statistic);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    void load(url.pathname + url.search);
  }
  function applyDates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    choose({ date_from: String(form.get('date_from')), date_to: String(form.get('date_to')) });
  }
  return (
    <Modal
      title={t('Historia · {name}', { name: row.name })}
      className="work-modal work-report-preview"
      returnFocus={returnFocus}
      onClose={onClose}
    >
      <div className="tasks-modal__body" aria-busy={loading}>
        <div className="work-report-history">
          {data ? (
            <>
              <div className="app-form-layout">
                <Select
                  label={t('Statystyka')}
                  options={data.series}
                  value={data.statistic}
                  onChange={(statistic) =>
                    choose(
                      data.recent
                        ? { statistic, report_period: 'recent' }
                        : { statistic, date_from: data.start, date_to: data.end },
                    )
                  }
                />
                <Select
                  label={t('Okres')}
                  options={ranges}
                  value={period}
                  onChange={(value) => {
                    setPeriod(value);
                    if (value !== 'custom') choose({ report_period: value });
                  }}
                />
              </div>
              {period === 'custom' ? (
                <form className="work-report-history-range" onSubmit={applyDates}>
                  <label className="documents-field">
                    {t('Od')}
                    <input
                      type="date"
                      name="date_from"
                      required
                      max={data.today}
                      defaultValue={data.start}
                      className="form-input"
                    />
                  </label>
                  <label className="documents-field">
                    {t('Do')}
                    <input
                      type="date"
                      name="date_to"
                      required
                      max={data.today}
                      defaultValue={data.end}
                      className="form-input"
                    />
                  </label>
                  <button
                    type="submit"
                    className="tasks-filter-button app-action-pill"
                    disabled={loading}
                  >
                    {t('Zastosuj')}
                  </button>
                </form>
              ) : null}
              <p className="work-caption">
                {row.scope} · {dateLabel(data.start)} – {dateLabel(data.end)}{' '}
                {t('· Wszystkie dostępne zadania w przestrzeni, bez filtrów.')}
                {data.end === data.today ? t(' Bieżący wynik aktualizuje się co godzinę.') : ''}
              </p>
            </>
          ) : null}
          {error ? (
            <div className="work-reports-error tasks-modal__errors" role="alert">
              {error}
              <button type="button" className="tasks-filter-button" onClick={() => void load()}>
                {t('Spróbuj ponownie')}
              </button>
            </div>
          ) : null}
          {!data && loading ? <p role="status">{t('Wczytywanie historii…')}</p> : null}
          {data ? (
            <>
              <HistoryResults data={data} />
              <LoadMore
                label={t('Pomiary')}
                completeLabel={t('Wszystkie pomiary')}
                loaded={data.window.end}
                total={data.window.count}
                hasMore={!!data.window.next_url}
                loading={loading && !!data.window.next_url}
                onLoad={() => void load(data.window.next_url)}
              />
            </>
          ) : null}
        </div>
      </div>
      <footer className="tasks-modal__footer">
        <button type="button" className="btn btn-secondary app-action-pill" data-close-modal>
          {t('Zamknij')}
        </button>
        {data?.window.count && !loading && !error ? (
          <ReportDownloads
            files={data}
            name={t('Historia raportu „{name}”', { name: row.name })}
            dialog
          />
        ) : null}
      </footer>
    </Modal>
  );
}
