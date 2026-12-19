import { locale, t } from '../shared/i18n';
import { type FormEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import { focusFormError } from '../forms/FormDialog';
import { errorMessage } from '../shared/api';
import { FieldLabel } from '../shared/FieldLabel';
import { Icon } from '../shared/Icon';
import { Modal } from '../shared/Modal';
import { pageRequest } from '../shared/page';
import { Select } from '../shared/Select';
import type { ReportCatalogData, ReportRow, ReportStatistic } from './ReportCatalog';

type DraftStatistic = ReportStatistic & { id: number };
type Choice = [string, string];
const maxStatistics = 20;
const emptyValues: Choice[] = [['', t('Wybierz wartość')]];
const retentionChoices: Choice[] = [
  ['0', t('Wszystkie raporty')],
  ...[5, 10, 20, 50, 100].map(
    (count): Choice => [String(count), t('{count} ostatnich raportów', { count })],
  ),
  ['custom', t('Własny limit')],
];
const periodHints: Record<string, string> = {
  day: t('Dzień zaczyna się o północy.'),
  week: t('Tydzień trwa od poniedziałku do niedzieli.'),
  month: t('Okres obejmuje miesiąc kalendarzowy.'),
  quarter: t('Okres obejmuje kwartał kalendarzowy.'),
};

export default function ReportDialog({
  catalog,
  report,
  api,
  csrfToken,
  returnFocus,
  onClose,
  onSaved,
}: {
  catalog: ReportCatalogData;
  report: ReportRow | null;
  api: string;
  csrfToken: string;
  returnFocus: HTMLElement;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [statistics, setStatistics] = useState<DraftStatistic[]>(() =>
    (report?.statistics || []).map((row, id) => ({ ...row, id })),
  );
  const [period, setPeriod] = useState(report?.collection_period || 'day');
  const initialLimit = String(report?.retention_count ?? 0);
  const preset = retentionChoices.some(([value]) => value === initialLimit);
  const [retention, setRetention] = useState(preset ? initialLimit : 'custom');
  const [customLimit, setCustomLimit] = useState(preset ? '' : initialLimit);
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ field: string; message: string } | null>(null);
  const [life] = useState(() => new AbortController());
  const sending = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const nextId = useRef(statistics.length);
  const id = useId();
  useEffect(() => () => life.abort(), [life]);

  const groups = new Map<string, ReportCatalogData['metric_choices']>();
  for (const metric of catalog.metric_choices) {
    if (!groups.has(metric.group)) groups.set(metric.group, []);
    groups.get(metric.group)!.push(metric);
  }
  const { fields, values } = useMemo(() => {
    const fields: Choice[] = [['', t('Wybierz pole')]];
    const values = new Map<string, Choice[]>();
    for (const field of catalog.statistic_choices) {
      if (!field.options.length) continue;
      fields.push([field.value, field.label]);
      values.set(field.value, [
        ...emptyValues,
        ...field.options.map(({ value, label }): Choice => [value, label]),
      ]);
    }
    return { fields, values };
  }, [catalog.statistic_choices]);

  function markDirty() {
    setDirty(true);
    setError(null);
  }
  function changeRow(row: DraftStatistic, changes: Partial<ReportStatistic>) {
    setStatistics((rows) =>
      rows.map((item) => (item.id === row.id ? { ...item, ...changes } : item)),
    );
    markDirty();
  }
  function focusRow(row?: DraftStatistic) {
    requestAnimationFrame(() => {
      if (!row) addButton.current?.focus();
      else form.current?.querySelector<HTMLInputElement>(`[data-statistic="${row.id}"]`)?.focus();
    });
  }
  function addRow() {
    const row = { id: nextId.current++, label: '', field: '', value: '' };
    setStatistics([...statistics, row]);
    markDirty();
    focusRow(row);
  }
  function removeRow(index: number) {
    const remaining = statistics.filter((_, position) => position !== index);
    setStatistics(remaining);
    markDirty();
    focusRow(remaining[index] || remaining[index - 1]);
  }
  function fail(field: string, message: string) {
    setError({ field, message });
    requestAnimationFrame(() => focusFormError(form.current, summary.current));
  }
  function feedback(field: string) {
    return error?.field === field ? (
      <div
        ref={summary}
        id={`${id}-error`}
        className="tasks-modal__errors app-form-wide"
        role="alert"
        tabIndex={-1}
      >
        {error.message}
      </div>
    ) : null;
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    const body = new FormData(event.currentTarget);
    const name = String(body.get('name') || '').trim();
    if (!name) return fail('name', t('Podaj nazwę raportu.'));
    const limit = Number(retention === 'custom' ? customLimit : retention);
    if (retention === 'custom' && (!/^\d+$/.test(customLimit) || limit < 1 || limit > 1000))
      return fail('retention_count', t('Podaj liczbę całkowitą od 1 do 1000.'));
    if (!body.has('metrics') && !statistics.length)
      return fail('metrics', t('Zaznacz co najmniej jedną statystykę lub dodaj własną.'));
    const selected = new Set(body.getAll('metrics'));
    const labels = new Set(
      catalog.metric_choices
        .filter((metric) => selected.has(metric.value))
        .map((metric) => metric.label.toLocaleLowerCase(locale)),
    );
    for (const row of statistics) {
      const label = row.label.trim().toLocaleLowerCase(locale);
      if (!label) return fail(`label-${row.id}`, t('Podaj nazwę statystyki.'));
      if (labels.has(label))
        return fail(`label-${row.id}`, t('Ta nazwa statystyki jest już używana.'));
      labels.add(label);
      if (!values.has(row.field)) return fail(`field-${row.id}`, t('Wybierz pole zadania.'));
      if (!row.value || !values.get(row.field)?.some(([key]) => key === row.value))
        return fail(`value-${row.id}`, t('Wybierz dostępną wartość pola.'));
    }
    body.set('name', name);
    body.set('collection_period', period);
    body.set('retention_count', String(limit));
    body.set(
      'statistics',
      JSON.stringify(
        statistics.map(({ label, field, value }) => ({ label: label.trim(), field, value })),
      ),
    );
    if (
      limit > 0 &&
      report &&
      (!report.retention_count || limit < report.retention_count) &&
      (report.snapshot_count ?? 0) > limit
    ) {
      return window.showConfirmModal({
        title: t('Skrócić historię raportu?'),
        messageText: t(
          'Zachowasz {limit} z {snapshot_count} raportów w historii. Najstarsze raporty ponad limit zostaną trwale usunięte.',
          { limit, snapshot_count: report.snapshot_count },
        ),
        confirmText: t('Zapisz i usuń starsze'),
        cancelText: t('Wróć do edycji'),
        onConfirm: () => void submit(body),
      });
    }
    return submit(body);
  }
  async function submit(body: FormData) {
    if (sending.current || life.signal.aborted) return;
    sending.current = true;
    setPending(true);
    setError(null);
    try {
      const result = await pageRequest<{ saved: boolean }>(
        api,
        report?.edit_url || catalog.create_url,
        csrfToken,
        life.signal,
        body,
      );
      if (!result.saved) throw new Error(t('Nie udało się potwierdzić zapisu raportu.'));
      if (!life.signal.aborted) onSaved();
    } catch (exception) {
      if (!life.signal.aborted) fail('form', errorMessage(exception));
    } finally {
      sending.current = false;
      if (!life.signal.aborted) setPending(false);
    }
  }

  return (
    <Modal
      title={report ? t('Edytuj raport') : t('Utwórz raport')}
      className="work-modal work-report-dialog"
      dirty={dirty}
      pending={pending}
      returnFocus={returnFocus}
      onClose={onClose}
    >
      <form
        ref={form}
        className="tasks-modal__form"
        noValidate
        onSubmit={save}
        onKeyDown={(event) => {
          if (
            event.key === 'Enter' &&
            (event.target as HTMLElement).matches('[data-ancore-custom-select-search-input]')
          )
            event.preventDefault();
        }}
      >
        <div className="tasks-modal__body documents-form resources-form">
          {feedback('form')}
          <fieldset className="resources-react-fieldset" disabled={pending}>
            <div className="app-form-layout">
              <div className="app-form-heading">
                <div className="documents-field tasks-form-field">
                  <FieldLabel htmlFor={id} label={t('Nazwa raportu')} required />
                  <input
                    className="form-input"
                    id={id}
                    name="name"
                    defaultValue={report?.name || ''}
                    onChange={markDirty}
                    required
                    maxLength={120}
                    placeholder={t('Np. Postęp zespołu')}
                    aria-invalid={error?.field === 'name'}
                    aria-describedby={error?.field === 'name' ? `${id}-error` : undefined}
                  />
                  {feedback('name')}
                  <span className="work-caption">
                    {t(
                      'Tylko Ty widzisz raport. Historia obejmuje wszystkie dostępne zadania w przestrzeni. Filtry dotyczą bieżącego podglądu i eksportu.',
                    )}
                  </span>
                </div>
              </div>
              <div className="app-form-field">
                <Select
                  label={t('Okres raportu')}
                  name="collection_period"
                  options={catalog.period_choices}
                  value={period}
                  describedBy={`${id}-period`}
                  onChange={(value) => {
                    setPeriod(value);
                    markDirty();
                  }}
                />
                <span className="work-caption" id={`${id}-period`}>
                  {periodHints[period] || t('Kolejne okresy liczymy od dnia zapisu.')}{' '}
                  {t(
                    'W każdym okresie aktualizujemy jeden raport. Aktywność sumujemy od początku okresu, a stan zadań pokazujemy według ostatniego odczytu.',
                  )}
                </span>
              </div>
              <div className="app-form-field">
                <Select
                  label={t('Zachowaj')}
                  name="retention_count"
                  options={retentionChoices}
                  value={retention}
                  describedBy={`${id}-retention`}
                  onChange={(value) => {
                    setRetention(value);
                    markDirty();
                  }}
                />
                {retention === 'custom' ? (
                  <>
                    <FieldLabel htmlFor={`${id}-limit`} label={t('Liczba raportów')} required />
                    <input
                      id={`${id}-limit`}
                      className="form-input"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={1000}
                      step={1}
                      placeholder="1–1000"
                      required
                      value={customLimit}
                      onChange={(event) => {
                        setCustomLimit(event.target.value);
                        markDirty();
                      }}
                      aria-invalid={error?.field === 'retention_count'}
                      aria-describedby={
                        error?.field === 'retention_count' ? `${id}-error` : `${id}-retention`
                      }
                    />
                    {feedback('retention_count')}
                  </>
                ) : null}
                <span id={`${id}-retention`} role="status" className="work-caption">
                  {retention === '0'
                    ? t('Historia bez limitu liczby raportów.')
                    : t(
                        'Limit obejmuje bieżący raport. Po zapisie najstarsze raporty ponad limit zostaną trwale usunięte, również z dotychczasowej historii.',
                      )}
                </span>
              </div>
              <div className="app-form-section">
                {[...groups].map(([group, metrics]) => (
                  <div key={group} className="app-form-field" role="group" aria-label={group}>
                    <strong>{group}</strong>
                    {metrics.map((metric) => (
                      <label key={metric.value} className="app-field-label">
                        <input
                          className="tasks-row-checkbox"
                          name="metrics"
                          type="checkbox"
                          value={metric.value}
                          defaultChecked={report?.metrics.includes(metric.value) || false}
                          onChange={markDirty}
                          aria-invalid={error?.field === 'metrics'}
                          aria-describedby={error?.field === 'metrics' ? `${id}-error` : undefined}
                        />
                        {metric.label}
                      </label>
                    ))}
                  </div>
                ))}
                {feedback('metrics')}
              </div>
              <div className="app-form-section">
                <div className="app-form-field app-form-wide filter-settings-rules">
                  <strong>{t('Własne statystyki')}</strong>
                  <p className="work-caption task-filter-rules__hint">
                    {t('Każda statystyka zlicza zadania spełniające wybrany warunek.')}
                  </p>
                  <div className="task-filter-rules">
                    <div className="task-filter-rule-list">
                      {statistics.map((row, index) => {
                        const options = values.get(row.field);
                        const labelError = error?.field === `label-${row.id}`;
                        const fieldError = error?.field === `field-${row.id}`;
                        const valueError = error?.field === `value-${row.id}`;
                        return (
                          <div
                            key={row.id}
                            className="task-filter-rule"
                            role="group"
                            aria-label={t('Statystyka {value}', { value: index + 1 })}
                          >
                            <div className="task-filter-rule__join" />
                            <div className="task-filter-rule__field">
                              <input
                                className="form-input"
                                data-statistic={row.id}
                                aria-label={t('Nazwa statystyki')}
                                placeholder={t('Nazwa statystyki')}
                                required
                                maxLength={80}
                                value={row.label}
                                aria-invalid={labelError}
                                aria-describedby={labelError ? `${id}-error` : undefined}
                                onChange={(event) => changeRow(row, { label: event.target.value })}
                              />
                              {feedback(`label-${row.id}`)}
                            </div>
                            <div className="task-filter-rule__operator">
                              <Select
                                hideLabel
                                required
                                label={t('Pole zadania')}
                                options={fields}
                                value={options ? row.field : ''}
                                invalid={fieldError}
                                describedBy={fieldError ? `${id}-error` : undefined}
                                onChange={(field) => changeRow(row, { field, value: '' })}
                              />
                              {feedback(`field-${row.id}`)}
                            </div>
                            <div className="task-filter-rule__value">
                              <Select
                                hideLabel
                                required
                                disabled={!options}
                                label={t('Wartość pola')}
                                options={options || emptyValues}
                                value={options?.some(([key]) => key === row.value) ? row.value : ''}
                                invalid={valueError}
                                describedBy={valueError ? `${id}-error` : undefined}
                                onChange={(value) => changeRow(row, { value })}
                              />
                              {feedback(`value-${row.id}`)}
                            </div>
                            <button
                              className="task-filter-rule__remove btn btn-ghost app-action-pill"
                              type="button"
                              aria-label={t('Usuń statystykę {value}', { value: index + 1 })}
                              title={t('Usuń statystykę')}
                              onClick={() => removeRow(index)}
                            >
                              <Icon name="x" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                    <footer className="task-filter-rules__footer">
                      <button
                        ref={addButton}
                        type="button"
                        className="btn btn-secondary app-action-pill"
                        disabled={statistics.length >= maxStatistics}
                        onClick={addRow}
                      >
                        <Icon name="plus" />
                        {t('Dodaj statystykę')}
                      </button>
                      {statistics.length >= maxStatistics && (
                        <span className="work-caption">
                          {t('Maksymalnie')} {maxStatistics} {t('własnych statystyk.')}
                        </span>
                      )}
                    </footer>
                  </div>
                </div>
              </div>
            </div>
          </fieldset>
        </div>
        <footer className="tasks-modal__footer">
          <button
            type="button"
            className="btn btn-secondary app-action-pill"
            disabled={pending}
            onClick={(event) => {
              const modal = event.currentTarget.closest<HTMLElement>('.tasks-modal');
              if (modal) window.AncoreTaskModals?.close(modal);
            }}
          >
            {t('Anuluj')}
          </button>
          <button type="submit" className="tasks-modal__submit" disabled={pending}>
            {pending ? t('Zapisywanie…') : report ? t('Zapisz') : t('Utwórz raport')}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
