import { locale, t } from '../shared/i18n';
import { statusColorStyle } from '../shared/status-color';
import { ViewToolbar } from './ViewToolbar';
import { type CSSProperties, type MouseEvent, useEffect, useId, useRef, useState } from 'react';
import { Avatar, type AvatarData } from '../shared/Avatar';
import { ReportCatalog, type ReportCatalogData, type ReportRow } from './ReportCatalog';
import ReportDialog from './ReportDialog';
import { Icon } from '../shared/Icon';
import { Select } from '../shared/Select';
import { errorMessage } from '../shared/api';
import { navigate, pageRequest } from '../shared/page';
import { ItemFiltering, itemFilterValues } from './ItemToolbar';
import { dateLabel, type DetailData } from './types';

export interface ReportsData {
  catalog: ReportCatalogData;
  period: { days: number; start_on: string; end_on: string; label: string };
  filters: { report_period: string; report_sprint: string };
  filter_error: string;
  sprint_options: { value: string; label: string }[];
  snapshot: {
    total: number;
    open: number;
    completed: number;
    completion_percent: number;
    overdue: number;
    due_soon: number;
    unassigned: number;
    points: number;
    completed_points: number;
    unestimated: number;
  };
  activity: { created: number; completed: number; logged_minutes: number; logged_label: string };
  trend: {
    date: string;
    label: string;
    created: number;
    completed: number;
    logged_minutes: number;
  }[];
  statuses: {
    key: string;
    label: string;
    color: string;
    category: string;
    count: number;
    percent: number;
    url: string;
  }[];
  priorities: { key: string; label: string; count: number; percent: number; url: string }[];
  workload: {
    id: number | null;
    label: string;
    avatar: AvatarData | null;
    total: number;
    open: number;
    completed: number;
    overdue: number;
    points: number;
    logged_minutes: number;
    logged_label: string;
    url: string;
  }[];
  sprints: {
    id: number;
    name: string;
    state: string;
    state_label: string;
    start_on: string;
    end_on: string;
    total: number;
    completed: number;
    open: number;
    points: number;
    completed_points: number;
    completion_percent: number;
    url: string;
  }[];
  overdue: {
    total: number;
    items: {
      id: number;
      key: string;
      title: string;
      url: string;
      due_at: string;
      days_overdue: number;
      priority: string;
      priority_label: string;
      assignee: string;
      status_label: string;
    }[];
  };
  export_url: string;
  reset_url: string;
  generated_at: string;
}

const PERIODS: [string, string][] = [
  ['2', t('Ostatnie 2 dni')],
  ['7', t('Ostatnie 7 dni')],
  ['14', t('Ostatnie 14 dni')],
  ['30', t('Ostatnie 30 dni')],
  ['90', t('Ostatnie 90 dni')],
];
const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
const dayLabel = new Intl.DateTimeFormat(locale, {
  day: 'numeric',
  month: 'short',
  timeZone: 'Europe/Warsaw',
});
const shortDate = (value: string) =>
  value ? dayLabel.format(new Date(`${value.slice(0, 10)}T12:00:00Z`)) : '—';
const format = (value: number) => number.format(value);
const percent = (value: number) => `${format(value)}%`;

function reportUrl(url: string, key: string, value: string) {
  const next = new URL(url, location.origin);
  for (const name of [...next.searchParams.keys()]) {
    if (
      name === 'page' ||
      name === 'timeline_limit' ||
      name.startsWith('list_limit_') ||
      name.startsWith('backlog_limit_')
    )
      next.searchParams.delete(name);
  }
  if (value) next.searchParams.set(key, value);
  else next.searchParams.delete(key);
  next.searchParams.set('view', 'reports');
  return next.pathname + next.search;
}

function Meter({
  value,
  max,
  label,
  color,
}: {
  value: number;
  max: number;
  label: string;
  color?: string;
}) {
  return (
    <progress
      className="work-reports-meter"
      value={value}
      max={max || 1}
      aria-label={label}
      style={color ? ({ '--report-bar-color': color } as CSSProperties) : undefined}
    >
      {format(value)} / {format(max)}
    </progress>
  );
}

function TrendChart({ report }: { report: ReportsData }) {
  const [table, setTable] = useState(false);
  const id = useId();
  const points = report.trend;
  const peak = Math.max(1, ...points.flatMap((point) => [point.created, point.completed]));
  const step = Math.max(1, Math.ceil(peak / 4));
  const maximum = step * 4;
  const x = (index: number) => 36 + (index * 616) / Math.max(1, points.length - 1);
  const y = (count: number) => 176 - (count * 148) / maximum;
  const path = (key: 'created' | 'completed') =>
    points
      .map(
        (point, index) => `${index ? 'L' : 'M'} ${x(index).toFixed(1)} ${y(point[key]).toFixed(1)}`,
      )
      .join(' ');
  const ticks = [
    ...new Set([
      0,
      Math.floor((points.length - 1) / 3),
      Math.floor(((points.length - 1) * 2) / 3),
      points.length - 1,
    ]),
  ].filter((index) => index >= 0);
  const active = report.activity.created > 0 || report.activity.completed > 0;
  return (
    <section className="work-panel work-reports-trend" aria-labelledby={`${id}-title`}>
      <div className="work-reports-panel-heading">
        <div>
          <h3 id={`${id}-title`}>{t('Tworzenie i kończenie zadań')}</h3>
          <p className="work-caption">
            {shortDate(report.period.start_on)} – {shortDate(report.period.end_on)}{' '}
            {t('· dziennie')}
          </p>
        </div>
        <button
          type="button"
          className="tasks-filter-button"
          aria-pressed={table}
          onClick={() => setTable(!table)}
        >
          <Icon name={table ? 'chart-no-axes-combined' : 'rows-3'} />
          {table ? t('Wykres') : t('Tabela')}
        </button>
      </div>
      <div className="work-reports-activity">
        <div>
          <span>{t('Utworzone')}</span>
          <strong>{format(report.activity.created)}</strong>
        </div>
        <div>
          <span>{t('Zakończone')}</span>
          <strong>{format(report.activity.completed)}</strong>
        </div>
        <div>
          <span>{t('Zarejestrowany czas')}</span>
          <strong>{report.activity.logged_label}</strong>
        </div>
      </div>
      {table ? (
        <div
          className="work-reports-table-wrap work-reports-trend-table"
          tabIndex={0}
          role="region"
          aria-label={t('Dzienna aktywność — tabela')}
        >
          <table className="work-reports-table app-data-table app-data-table--native">
            <caption className="u-sr-only">
              {t('Dzienna aktywność:')} {report.period.label}
            </caption>
            <thead>
              <tr>
                <th scope="col">
                  <span className="app-table-heading">
                    <Icon name="calendar-days" />
                    {t('Data')}
                  </span>
                </th>
                <th scope="col">
                  <span className="app-table-heading">
                    <Icon name="plus" />
                    {t('Utworzone')}
                  </span>
                </th>
                <th scope="col">
                  <span className="app-table-heading">
                    <Icon name="check" />
                    {t('Zakończone')}
                  </span>
                </th>
                <th scope="col">
                  <span className="app-table-heading">
                    <Icon name="clock" />
                    {t('Czas (min)')}
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.date}>
                  <th scope="row">{dateLabel(point.date)}</th>
                  <td>{point.created}</td>
                  <td>{point.completed}</td>
                  <td>{format(point.logged_minutes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="work-reports-chart">
          <svg
            viewBox="0 0 680 212"
            role="img"
            aria-labelledby={`${id}-chart-title ${id}-chart-description`}
          >
            <title id={`${id}-chart-title`}>
              {t('Utworzone i zakończone zadania w wybranym okresie')}
            </title>
            <desc id={`${id}-chart-description`}>
              {report.activity.created} {t('utworzonych i')} {report.activity.completed}{' '}
              {t(
                'zakończonych. Dokładne wartości dzienne są dostępne po wybraniu przycisku Tabela.',
              )}
            </desc>
            {[0, 1, 2, 3, 4].map((tick) => (
              <g key={tick}>
                <line
                  x1="36"
                  x2="652"
                  y1={y(tick * step)}
                  y2={y(tick * step)}
                  className="work-reports-gridline"
                />
                <text x="26" y={y(tick * step) + 4} textAnchor="end">
                  {tick * step}
                </text>
              </g>
            ))}
            {ticks.map((index) => (
              <text
                key={index}
                x={x(index)}
                y="202"
                textAnchor={index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'}
              >
                {shortDate(points[index].date)}
              </text>
            ))}
            <path d={path('created')} className="work-reports-line work-reports-line--created" />
            <path
              d={path('completed')}
              className="work-reports-line work-reports-line--completed"
            />
            {points.flatMap((point, index) =>
              (['created', 'completed'] as const).map((key) =>
                point[key] > 0 ? (
                  <circle
                    key={`${point.date}-${key}`}
                    cx={x(index)}
                    cy={y(point[key])}
                    r="3"
                    className={`work-reports-point work-reports-point--${key}`}
                  >
                    <title>
                      {dateLabel(point.date)}:{' '}
                      {key === 'created' ? t('utworzone') : t('zakończone')} — {point[key]}
                    </title>
                  </circle>
                ) : null,
              ),
            )}
          </svg>
          {!active ? (
            <p className="work-reports-chart-empty">
              {t('Brak utworzonych i zakończonych zadań w tym okresie.')}
            </p>
          ) : null}
        </div>
      )}
      <div className="work-reports-chart-legend">
        <span>
          <i className="work-reports-swatch work-reports-swatch--created" aria-hidden="true" />
          {t('Utworzone')}
        </span>
        <span>
          <i className="work-reports-swatch work-reports-swatch--completed" aria-hidden="true" />
          {t('Zakończone')}
        </span>
      </div>
      <p className="work-caption work-reports-method">
        {t(
          'Zakończenia według ostatniej daty ukończenia zadań, które nadal są zakończone. Ponowne otwarcie zadania zmienia ten wynik.',
        )}
      </p>
    </section>
  );
}

export default function ReportsView({
  data,
  url,
  filterLoading,
  api,
  csrfToken,
  onFilterUrlChange,
  refresh,
}: {
  data: DetailData;
  url: string;
  filterLoading: boolean;
  api: string;
  csrfToken: string;
  onFilterUrlChange: (target: string) => Promise<void>;
  refresh: () => Promise<boolean | void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState<{ report: ReportRow | null; trigger: HTMLElement } | null>(
    null,
  );
  const [removing, setRemoving] = useState(false);
  const removal = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const pending = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      removal.current?.abort();
    };
  }, []);
  const report = data.reports;
  const catalog = report?.catalog;
  function confirmRemoval(row: ReportRow) {
    window.showConfirmModal({
      title: t('Usuń raport'),
      messageText: t(
        'Usunąć raport „{name}” wraz z historią pomiarów? Zadania pozostaną bez zmian.',
        { name: row.name },
      ),
      confirmText: t('Usuń raport'),
      cancelText: t('Anuluj'),
      onConfirm: () => void remove(row),
    });
  }
  async function remove(row: ReportRow) {
    if (!mounted.current || removal.current || !row.delete_url) return;
    const controller = new AbortController();
    removal.current = controller;
    setRemoving(true);
    try {
      const result = await pageRequest<{ deleted: boolean }>(
        api,
        row.delete_url,
        csrfToken,
        controller.signal,
        new FormData(),
      );
      if (!result.deleted) throw new Error(t('Nie udało się usunąć raportu.'));
      if (mounted.current) {
        window.showNotification?.(t('Raport został usunięty.'), 'success');
        await reload();
      }
    } catch (exception) {
      if (mounted.current) window.showNotification?.(errorMessage(exception), 'error');
    } finally {
      removal.current = null;
      if (mounted.current) setRemoving(false);
    }
  }
  function followFilter(event: MouseEvent<HTMLAnchorElement>, target: string) {
    if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    void onFilterUrlChange(target);
  }
  async function reload() {
    if (pending.current || filterLoading) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const refreshed = await refresh();
      if (refreshed !== false && mounted.current) setNotice(t('Raport został odświeżony.'));
    } catch (exception) {
      if (mounted.current) setError(errorMessage(exception));
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const activeFilters = Object.keys(data.filters)
    .map((key) => [key, itemFilterValues(data, key)] as const)
    .filter(([, values]) => values.length > 0);
  const hasFilters =
    activeFilters.length > 0 ||
    (!!report?.filters.report_sprint && report.filters.report_sprint !== 'all');
  const snapshot = report?.snapshot;
  const locked = busy || filterLoading || removing;
  return (
    <div className="work-reports" aria-busy={locked}>
      <ViewToolbar
        className="app-toolbar--embedded"
        listType={t('Raporty')}
        listCount={catalog?.window.count}
        actions={
          <>
            <button
              type="button"
              className="tasks-filter-button"
              disabled={locked}
              onClick={() => void reload()}
            >
              <Icon name="refresh-cw" />
              {busy ? t('Odświeżanie…') : t('Odśwież')}
            </button>
            {catalog?.create_url ? (
              <button
                type="button"
                className="tasks-filter-button app-action-pill app-action-primary"
                aria-haspopup="dialog"
                disabled={locked}
                onClick={(event) => setDialog({ report: null, trigger: event.currentTarget })}
              >
                <Icon name="plus" />
                {t('Utwórz raport')}
              </button>
            ) : null}
          </>
        }
      >
        {report ? (
          <>
            <ItemFiltering data={data} url={url} onFilterUrlChange={onFilterUrlChange} />
            <fieldset disabled={busy} className="work-view-toolbar-fields">
              <Select
                hideLabel
                label={t('Okres aktywności')}
                name="report_period"
                value={report.filters.report_period}
                options={PERIODS}
                onChange={(value) => navigate(reportUrl(url, 'report_period', value))}
              />
              {data.space.template === 'scrum' ? (
                <Select
                  hideLabel
                  label="Sprint"
                  name="report_sprint"
                  value={report.filters.report_sprint}
                  options={report.sprint_options.map((option) => [option.value, option.label])}
                  onChange={(value) => navigate(reportUrl(url, 'report_sprint', value))}
                />
              ) : null}
            </fieldset>
            {activeFilters.length ? (
              <div className="app-toolbar__summary" aria-label={t('Aktywne filtry')}>
                {activeFilters.map(([key, values]) => (
                  <span key={key}>
                    {key === 'summary'
                      ? data.summary_filter_label
                      : key === 'q'
                        ? t('Szukaj: {value}', { value: values[0] })
                        : values
                            .map(
                              (value) =>
                                data.filter_options[key]?.find(
                                  ([option]) => option === value,
                                )?.[1] || value,
                            )
                            .join(', ')}
                  </span>
                ))}
              </div>
            ) : null}
            {hasFilters ? (
              <a
                className="tasks-filter-button"
                href={report.reset_url}
                onClick={(event) => followFilter(event, report.reset_url)}
              >
                <Icon name="x" />
                {t('Wyczyść filtry')}
              </a>
            ) : null}
          </>
        ) : null}
      </ViewToolbar>
      {error || report?.filter_error ? (
        <div className="tasks-modal__errors work-reports-error" role="alert">
          <span>{error || report?.filter_error}</span>
          {error ? (
            <button
              type="button"
              className="tasks-filter-button"
              onClick={() => void reload()}
              disabled={busy}
            >
              {t('Spróbuj ponownie')}
            </button>
          ) : null}
        </div>
      ) : null}
      <span className="u-sr-only" role="status">
        {notice}
      </span>
      {catalog ? (
        <ReportCatalog
          api={api}
          csrfToken={csrfToken}
          catalog={catalog}
          busy={locked}
          onLoad={onFilterUrlChange}
          onRemove={confirmRemoval}
          onEdit={(row, trigger) => setDialog({ report: row, trigger })}
        />
      ) : (
        <p role="alert">
          {t('Nie udało się wczytać raportów. Odśwież dane, aby spróbować ponownie.')}
        </p>
      )}
      {dialog && catalog ? (
        <ReportDialog
          catalog={catalog}
          report={dialog.report}
          returnFocus={dialog.trigger}
          api={api}
          csrfToken={csrfToken}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            window.showNotification?.(t('Raport został zapisany.'), 'success');
            void reload();
          }}
        />
      ) : null}
      {report && !snapshot?.total ? (
        <p className="work-caption work-report-info">
          {hasFilters || report.filter_error
            ? t(
                'Brak zadań dla wybranych filtrów. Zmień lub wyczyść filtry, aby zobaczyć inne wyniki.',
              )
            : catalog?.create_url
              ? t('W tej przestrzeni nie ma jeszcze zadań. Możesz już przygotować własny raport.')
              : t('W tej przestrzeni nie ma jeszcze zadań.')}
        </p>
      ) : null}
      {report && snapshot?.total ? (
        <details className="work-report-details">
          <summary>
            <Icon name="chart-no-axes-combined" />
            {t('Wykresy i szczegóły · Zadania (')}
            {format(snapshot.total)})
          </summary>
          <div className="work-reports-section-heading">
            <h3>{t('Stan bieżący')}</h3>
            <span className="work-caption">{t('Niezależnie od okresu aktywności')}</span>
          </div>
          <div className="work-reports-kpis">
            <div className="work-panel work-reports-kpi">
              <span>
                <Icon name="list-checks" />
                {t('Wszystkie zadania')}
              </span>
              <strong>{format(snapshot.total)}</strong>
              <small>
                {format(snapshot.points)} {t('pkt ·')} {format(snapshot.unestimated)}{' '}
                {t('otwartych bez estymacji')}
              </small>
            </div>
            <div className="work-panel work-reports-kpi">
              <span>
                <Icon name="circle-check" />
                {t('Zakończone')}
              </span>
              <strong>
                {format(snapshot.completed)}
                <em>{percent(snapshot.completion_percent)}</em>
              </strong>
              <Meter
                value={snapshot.completed}
                max={snapshot.total}
                label={t('Udział zakończonych zadań')}
              />
            </div>
            <div className="work-panel work-reports-kpi">
              <span>
                <Icon name="clock" />
                {t('Otwarte zadania')}
              </span>
              <strong>{format(snapshot.open)}</strong>
              <small>
                {format(snapshot.unassigned)} {t('bez wykonawcy')}
              </small>
            </div>
            <div
              className={`work-panel work-reports-kpi ${snapshot.overdue ? 'work-reports-kpi--attention' : ''}`}
            >
              <span>
                <Icon name="calendar-clock" />
                {t('Po terminie')}
              </span>
              <strong>{format(snapshot.overdue)}</strong>
              <small>
                {format(snapshot.due_soon)} {t('z terminem w ciągu 7 dni')}
              </small>
            </div>
          </div>
          <div className="work-reports-main-grid">
            <TrendChart report={report} />
            <section
              className="work-panel work-reports-statuses"
              aria-labelledby="report-status-title"
            >
              <div className="work-reports-panel-heading">
                <div>
                  <h3 id="report-status-title">{t('Rozkład statusów')}</h3>
                  <p className="work-caption">
                    {t('Stan bieżący ·')} {format(snapshot.total)} {t('zadań')}
                  </p>
                </div>
                <Icon name="chart-no-axes-combined" />
              </div>
              <div className="work-reports-bars">
                {report.statuses.map((status) => (
                  <a
                    className={`work-reports-bar-row status-${status.category}`}
                    style={statusColorStyle(status.color)}
                    key={status.key}
                    href={status.url}
                    onClick={(event) => followFilter(event, status.url)}
                    aria-label={t('Filtruj raport: {label}, {count} zadań', {
                      label: status.label,
                      count: status.count,
                    })}
                  >
                    <span className="work-reports-bar-label">
                      <i aria-hidden="true" />
                      {status.label}
                    </span>
                    <span className="work-reports-bar-count">
                      {format(status.count)}
                      <small>{percent(status.percent)}</small>
                    </span>
                    <Meter value={status.count} max={snapshot.total} label={status.label} />
                  </a>
                ))}
              </div>
              <p className="work-caption work-reports-method">
                {t('Wybierz status, aby zawęzić raport.')}
              </p>
            </section>
          </div>
          <section
            className="work-panel work-reports-workload"
            aria-labelledby="report-workload-title"
          >
            <div className="work-reports-panel-heading">
              <div>
                <h3 id="report-workload-title">{t('Obciążenie zespołu')}</h3>
                <p className="work-caption">{t('Zadania według aktualnego wykonawcy')}</p>
              </div>
              <span className="work-reports-badge">
                {format(snapshot.open)} {t('otwartych')}
              </span>
            </div>
            <div
              className="work-reports-table-wrap"
              tabIndex={0}
              role="region"
              aria-label={t('Obciążenie zespołu — tabela')}
            >
              <table className="work-reports-table app-data-table app-data-table--native">
                <thead>
                  <tr>
                    <th scope="col">
                      <span className="app-table-heading">
                        <Icon name="user-round" />
                        {t('Wykonawca')}
                      </span>
                    </th>
                    <th scope="col">
                      <span className="app-table-heading">
                        <Icon name="circle-dot" />
                        {t('Otwarte')}
                      </span>
                    </th>
                    <th scope="col">
                      <span className="app-table-heading">
                        <Icon name="check" />
                        {t('Zakończone')}
                      </span>
                    </th>
                    <th scope="col">
                      <span className="app-table-heading">
                        <Icon name="triangle-alert" />
                        {t('Po terminie')}
                      </span>
                    </th>
                    <th scope="col">
                      <span className="app-table-heading">
                        <Icon name="hash" />
                        {t('Punkty')}
                      </span>
                    </th>
                    <th scope="col">
                      <span className="app-table-heading">
                        <Icon name="clock" />
                        {t('Czas w okresie')}
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {report.workload.map((person) => (
                    <tr key={person.id ?? 'unassigned'}>
                      <th scope="row">
                        <a
                          href={person.url}
                          onClick={(event) => followFilter(event, person.url)}
                          className="work-reports-person"
                          aria-label={t('Filtruj raport: {label}', { label: person.label })}
                        >
                          <Avatar data={person.avatar || {}} className="tasks-issue-mini-avatar" />
                          <span>{person.label}</span>
                        </a>
                      </th>
                      <td>
                        <div className="work-reports-load">
                          <Meter
                            value={person.open}
                            max={snapshot.open}
                            label={t('Otwarte zadania: {label}', { label: person.label })}
                          />
                          <span>{format(person.open)}</span>
                        </div>
                      </td>
                      <td>{format(person.completed)}</td>
                      <td>
                        {person.overdue ? (
                          <span className="work-reports-badge">{format(person.overdue)}</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>{format(person.points)}</td>
                      <td>{person.logged_label}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="work-caption work-reports-method">
              {t(
                'Punkty obejmują otwarte zadania. Czas obejmuje wybrany okres w zadaniach przypisanych danej osobie, niezależnie od autora wpisu.',
              )}
            </p>
          </section>
          <div className="work-reports-secondary-grid">
            <section className="work-panel" aria-labelledby="report-overdue-title">
              <div className="work-reports-panel-heading">
                <div>
                  <h3 id="report-overdue-title">{t('Zadania po terminie')}</h3>
                  <p className="work-caption">{t('Otwarte · od najstarszego terminu')}</p>
                </div>
                <span className="work-reports-badge">{format(report.overdue.total)}</span>
              </div>
              {report.overdue.items.length ? (
                <div className="work-reports-overdue-list">
                  {report.overdue.items.map((task) => (
                    <a key={task.id} href={task.url} className="work-reports-task">
                      <div className="work-reports-task-title">
                        <span className="work-caption">{task.key}</span>
                        <span>{task.title}</span>
                      </div>
                      <div className="work-reports-task-meta">
                        <span>{task.assignee || t('Nie przypisano')}</span>
                        <span>{task.priority_label}</span>
                        <time dateTime={task.due_at}>{dateLabel(task.due_at)}</time>
                        <span className="work-reports-badge">
                          {task.days_overdue
                            ? t('{days_overdue} dni opóźnienia', {
                                days_overdue: task.days_overdue,
                              })
                            : t('Termin minął dzisiaj')}
                        </span>
                      </div>
                    </a>
                  ))}
                </div>
              ) : (
                <div className="work-reports-inline-empty">
                  <Icon name="circle-check" />
                  <p>{t('Brak zaległych zadań w tym zakresie.')}</p>
                  <span className="work-caption">
                    {t(
                      'Wszystkie otwarte zadania mieszczą się w terminie lub nie mają ustalonej daty.',
                    )}
                  </span>
                </div>
              )}
              {report.overdue.total > report.overdue.items.length ? (
                <p className="work-caption">
                  {t(
                    'Pokazano {shown} z {total} zadań. Pełną listę pobierzesz w formacie Excel lub CSV.',
                    { shown: report.overdue.items.length, total: report.overdue.total },
                  )}
                </p>
              ) : null}
            </section>
            <section className="work-panel" aria-labelledby="report-priority-title">
              <div className="work-reports-panel-heading">
                <div>
                  <h3 id="report-priority-title">{t('Priorytety otwartej pracy')}</h3>
                  <p className="work-caption">
                    {t('Stan bieżący ·')} {format(snapshot.open)} {t('zadań')}
                  </p>
                </div>
                <Icon name="flag" />
              </div>
              {snapshot.open ? (
                <div className="work-reports-bars">
                  {report.priorities.map((priority) => (
                    <a
                      className="work-reports-bar-row"
                      key={priority.key}
                      href={priority.url}
                      onClick={(event) => followFilter(event, priority.url)}
                      aria-label={t('Filtruj raport: priorytet {label}, {count} otwartych zadań', {
                        label: priority.label,
                        count: priority.count,
                      })}
                    >
                      <span className="work-reports-bar-label">{priority.label}</span>
                      <span className="work-reports-bar-count">
                        {format(priority.count)}
                        <small>{percent(priority.percent)}</small>
                      </span>
                      <Meter
                        value={priority.count}
                        max={snapshot.open}
                        label={t('Priorytet {label}', { label: priority.label })}
                      />
                    </a>
                  ))}
                </div>
              ) : (
                <div className="work-reports-inline-empty">
                  <Icon name="circle-check" />
                  <p>{t('Wszystkie zadania są zakończone.')}</p>
                </div>
              )}
            </section>
          </div>
          {data.space.template === 'scrum' ? (
            <section className="work-panel" aria-labelledby="report-sprints-title">
              <div className="work-reports-panel-heading">
                <div>
                  <h3 id="report-sprints-title">{t('Bieżące zadania sprintów')}</h3>
                  <p className="work-caption">{t('Bieżący skład i status zadań w sprintach')}</p>
                </div>
                <span className="work-reports-badge">{report.sprints.length}</span>
              </div>
              {report.sprints.length ? (
                <div className="work-reports-sprints">
                  {report.sprints.map((sprint) => (
                    <a
                      className="work-reports-sprint"
                      key={sprint.id}
                      href={sprint.url}
                      onClick={(event) => followFilter(event, sprint.url)}
                      aria-label={t('Filtruj raport: {name}', { name: sprint.name })}
                    >
                      <div className="work-reports-sprint-heading">
                        <h4>{sprint.name}</h4>
                        <span
                          className={`work-reports-badge ${sprint.state === 'active' ? 'is-active' : ''}`}
                        >
                          {sprint.state_label}
                        </span>
                      </div>
                      <p className="work-caption">
                        {sprint.start_on || sprint.end_on
                          ? `${shortDate(sprint.start_on)} – ${shortDate(sprint.end_on)}`
                          : t('Termin nie został ustalony')}
                      </p>
                      <div className="work-reports-sprint-values">
                        <span>
                          {format(sprint.completed)} / {format(sprint.total)} {t('zadań')}
                        </span>
                        <strong>{percent(sprint.completion_percent)}</strong>
                      </div>
                      <Meter
                        value={sprint.completed}
                        max={sprint.total}
                        label={t('Ukończenie sprintu {name}', { name: sprint.name })}
                      />
                      <div className="work-reports-sprint-values work-caption">
                        <span>
                          {format(sprint.completed_points)} / {format(sprint.points)}{' '}
                          {t('pkt zakończonych')}
                        </span>
                        <span>
                          {format(sprint.open)} {t('otwartych')}
                        </span>
                      </div>
                    </a>
                  ))}
                </div>
              ) : (
                <div className="work-reports-inline-empty">
                  <Icon name="layers" />
                  <p>{t('Brak sprintów w tym zakresie.')}</p>
                  <a href={data.space.url + '?view=backlog'} className="tasks-filter-button">
                    {t('Otwórz backlog')}
                  </a>
                </div>
              )}
            </section>
          ) : null}
          <footer className="work-reports-footer">
            <span className="work-caption">
              {t('Aktualizacja:')} {dateLabel(report.generated_at, true)}
              {t(' · strefa Europe/Warsaw')}
            </span>
            <details>
              <summary>{t('Jak czytać raport?')}</summary>
              <p>
                {t(
                  'Stan bieżący, obciążenie, priorytety i sprinty obejmują wszystkie zadania pasujące do filtrów, niezależnie od okresu. Okres ogranicza daty utworzenia, ostatniego zakończenia i czas pracy. Wpisy czasu przecinające granice okresu są przycięte do tego okresu i bieżącej chwili. Dane obejmują zadania i podzadania, do których masz dostęp.',
                )}
              </p>
              <p>
                {t(
                  'Realizacja sprintu pokazuje jego aktualną zawartość. Zadania przeniesione do innego sprintu lub backlogu nie są uwzględniane. Nie jest historycznym pomiarem prędkości ani wykresem spalania. Zmiany przypisania, sprintu, statusu i uprawnień mogą zmieniać wcześniejsze wyniki.',
                )}
              </p>
            </details>
          </footer>
        </details>
      ) : null}
    </div>
  );
}
