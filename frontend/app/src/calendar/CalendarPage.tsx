import { t, locale } from '../shared/i18n';
import { Toolbar } from '../shared/DirectoryToolbar';
import { PageHeader } from '../shared/PageHeader';
import {
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Icon } from '../shared/Icon';
import { type PageProps, navigate, pageRequest } from '../shared/page';
import { errorMessage } from '../shared/api';
import { EventEditor } from './EventEditor';
import { calendarColorClass, calendarColorStyle } from './colors';
import {
  addDays,
  bounds,
  dateKey,
  day,
  eventDate,
  formatDate,
  lanes,
  monthBounds,
  occurs,
  periodStep,
  time,
  views,
  weekdays,
  weekStart,
  type CalendarEvent,
  type View,
} from './dates';
interface CalendarData {
  config: {
    initialYear: number;
    initialMonth: number;
    initialDay: number;
    initialEventId: number | null;
    urls: { events: string; create: string; update: string; delete: string };
  };
}

const startHour = 8;
type CalendarTarget = 'date' | 'month' | 'heading' | 'all-day' | 'hour';

export default function CalendarPage({ initial, csrfToken }: PageProps) {
  const [clock, setClock] = useState(() => new Date());
  const today = dateKey(clock);
  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const { config } = initial.data as CalendarData;
  const [anchor, setAnchor] = useState(
    () => new Date(config.initialYear, config.initialMonth - 1, config.initialDay),
  );
  const [selected, setSelected] = useState(anchor),
    [view, setView] = useState<View>('month');
  const [selectedHour, setSelectedHour] = useState(startHour);
  const pendingFocus = useRef<CalendarTarget | null>(null);
  const [events, setEvents] = useState<CalendarEvent[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState<{
    event: CalendarEvent | null;
    date: Date;
    allDay?: boolean;
  }>();
  const pendingEvent = useRef(config.initialEventId);
  const range = useMemo(() => bounds(anchor, view), [anchor, view]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const target = `${config.urls.events}?${new URLSearchParams({ start: range.start.toISOString(), end: new Date(range.end.getTime() - 1).toISOString() })}`;
    pageRequest<{ events: CalendarEvent[] }>(initial.api_url, target, csrfToken, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setEvents(data.events);
        if (pendingEvent.current) {
          const event = data.events.find((item) => item.id === pendingEvent.current);
          if (event) setEditor({ event, date: eventDate(event) });
          pendingEvent.current = null;
        }
      })
      .catch((exception) => {
        if (!controller.signal.aborted) setError(errorMessage(exception));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [range, revision, config.urls.events, initial.api_url, csrfToken]);
  const visible = useMemo(
    () =>
      events.filter(
        (event) =>
          !query ||
          `${event.title} ${event.description}`
            .toLocaleLowerCase(locale)
            .includes(query.toLocaleLowerCase(locale)),
      ),
    [events, query],
  );
  const onDay = (date: Date) => visible.filter((event) => occurs(event, date));
  function open(event: CalendarEvent) {
    if (event.url) navigate(event.url);
    else setEditor({ event, date: eventDate(event) });
  }
  function newEvent(date = selected, allDay = false, keepTime = false) {
    if (initial.read_only) return;
    const next = new Date(date);
    if (allDay) next.setHours(0, 0, 0, 0);
    else if (!keepTime) next.setHours(9, 0, 0, 0);
    setEditor({ event: null, date: next, allDay });
  }
  function chooseDate(date: Date, nextView?: View) {
    setSelected(date);
    if (nextView) {
      setAnchor(date);
      setView(nextView);
    }
  }
  function step(delta: number) {
    const next = periodStep(anchor, view, delta);
    setAnchor(next);
    setSelected(next);
  }

  // Focus the active control after React has switched the visible week, month or year.
  function rovingTarget(target: CalendarTarget, active: boolean) {
    if (!active) return { tabIndex: -1 };
    return {
      tabIndex: 0,
      ref: (element: HTMLElement | null) => {
        if (element && pendingFocus.current === target) {
          pendingFocus.current = null;
          element.focus();
        }
      },
    };
  }
  function moveFocus(
    event: KeyboardEvent,
    date: Date,
    target: CalendarTarget,
    hour = selectedHour,
  ) {
    if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey)
      return;
    const horizontal = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    const vertical = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    let next = date;
    if (target === 'month') {
      if (!horizontal && !vertical) return;
      next = periodStep(date, 'month', horizontal || vertical);
    } else if (target === 'date') {
      if (event.key === 'PageUp' || event.key === 'PageDown') {
        next = periodStep(date, 'month', event.key === 'PageUp' ? -1 : 1);
      } else if (horizontal || vertical) next = addDays(date, horizontal || vertical * 7);
      else return;
    } else if (horizontal) {
      next = addDays(date, horizontal);
    } else if (vertical && !initial.read_only) {
      if (target === 'hour') {
        if (hour + vertical < 0) target = 'all-day';
        else hour = Math.min(23, hour + vertical);
      } else if (target === 'all-day') target = vertical < 0 ? 'heading' : 'hour';
      else if (vertical > 0) target = 'all-day';
    } else return;
    event.preventDefault();
    pendingFocus.current = target;
    setSelected(new Date(next));
    setSelectedHour(hour);
    if (next < range.start || next >= range.end) setAnchor(next);
  }
  const isSelected = (date: Date) => dateKey(date) === dateKey(selected);
  const period =
    view === 'year'
      ? String(anchor.getFullYear())
      : view === 'month'
        ? anchor.toLocaleDateString(locale, { month: 'long', year: 'numeric' })
        : view === 'day'
          ? `${formatDate(anchor, true)} ${anchor.getFullYear()}`
          : `${formatDate(range.start)} – ${formatDate(addDays(range.end, -1))} ${anchor.getFullYear()}`;
  function eventButton(event: CalendarEvent, className = '', style?: CSSProperties) {
    const at = event.all_day ? t('Cały dzień') : time(eventDate(event));
    const label = `${event.title} · ${formatDate(eventDate(event))} · ${at}`;
    const separator = event.source === 'tasks' ? event.title.indexOf(' · ') : -1;
    return (
      <button
        type="button"
        key={event.id}
        className={`calendar-event calendar-event--${calendarColorClass(event.color)} ${className}`}
        style={{ ...calendarColorStyle(event.color), ...style }}
        title={label}
        aria-label={label}
        onClick={(e) => {
          e.stopPropagation();
          open(event);
        }}
      >
        <span className="calendar-event-time">{at}</span>
        <span className="calendar-event-title">
          {separator < 0 ? (
            event.title
          ) : (
            <>
              <span className="calendar-event-key">{event.title.slice(0, separator + 3)}</span>
              {event.title.slice(separator + 3)}
            </>
          )}
        </span>
      </button>
    );
  }
  function month(date: Date) {
    const { start, end } = monthBounds(date);
    const weeks: Date[][] = [];
    const selectedEvents = onDay(selected);
    for (let next = start; next < end; next = addDays(next, 7))
      weeks.push(Array.from({ length: 7 }, (_, i) => addDays(next, i)));
    return (
      <>
        <div className="calendar-weekdays" aria-hidden="true">
          {weekdays.map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
        <div className="calendar-view calendar-view--month is-active">
          <div
            className="calendar-days"
            role="grid"
            aria-label={t('Widok miesięczny')}
            style={{ '--calendar-weeks': weeks.length } as CSSProperties}
          >
            {weeks.map((week) => (
              <div className="calendar-week-row" role="row" key={dateKey(week[0])}>
                {week.map((date) => {
                  const items = onDay(date);
                  return (
                    <div
                      key={dateKey(date)}
                      role="gridcell"
                      {...rovingTarget('date', isSelected(date))}
                      data-calendar-date={dateKey(date)}
                      aria-label={t('{date}, liczba pozycji {count}', {
                        date: formatDate(date, true),
                        count: items.length,
                      })}
                      aria-selected={isSelected(date)}
                      className={`calendar-day ${date.getMonth() !== anchor.getMonth() ? 'calendar-day--other' : ''} ${dateKey(date) === today ? 'calendar-day--today' : ''} ${isSelected(date) ? 'calendar-day--selected' : ''}`}
                      onClick={() => chooseDate(date)}
                      onKeyDown={(event) => {
                        if (event.target !== event.currentTarget) return;
                        if (['Enter', ' '].includes(event.key)) {
                          event.preventDefault();
                          chooseDate(date);
                        } else moveFocus(event, date, 'date');
                      }}
                    >
                      <div className="calendar-day-head">
                        <button
                          type="button"
                          className="calendar-day-add"
                          tabIndex={isSelected(date) ? 0 : -1}
                          aria-label={t('Dodaj wydarzenie: {date}', { date: formatDate(date) })}
                          disabled={initial.read_only}
                          onClick={(event) => {
                            event.stopPropagation();
                            newEvent(date);
                          }}
                        >
                          +
                        </button>
                        <span
                          className="calendar-day-number"
                          aria-current={dateKey(date) === today ? 'date' : undefined}
                        >
                          {date.getDate()}
                        </span>
                      </div>
                      <div className="calendar-day-events">
                        {items.slice(0, 3).map((event) => eventButton(event))}
                        {items.length > 3 ? (
                          <button
                            type="button"
                            className="calendar-event-more"
                            onClick={(event) => {
                              event.stopPropagation();
                              chooseDate(date, 'day');
                            }}
                          >
                            +{items.length - 3} {t('więcej')}
                          </button>
                        ) : null}
                      </div>
                      <div className="calendar-day-markers" aria-hidden="true">
                        {items.slice(0, 3).map((event) => (
                          <span key={event.id} style={calendarColorStyle(event.color)} />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <section className="calendar-selected-day" aria-labelledby="selected-day-label">
            <div className="calendar-day-head">
              <h2 id="selected-day-label">{formatDate(selected, true)}</h2>
              <button
                type="button"
                className="tasks-icon-button"
                aria-label={t('Dodaj wydarzenie: {date}', { date: formatDate(selected) })}
                disabled={initial.read_only}
                onClick={() => newEvent(selected)}
              >
                <Icon name="plus" />
              </button>
            </div>
            {selectedEvents.length ? (
              selectedEvents.map((event) => eventButton(event))
            ) : !error && !loading ? (
              <p>
                {query
                  ? t('Brak pasujących pozycji w tym dniu.')
                  : t('Brak wydarzeń i terminów w tym dniu.')}
              </p>
            ) : null}
          </section>
        </div>
      </>
    );
  }
  function timeView() {
    const dates = Array.from({ length: view === 'week' ? 7 : 1 }, (_, i) =>
      addDays(view === 'week' ? weekStart(anchor) : anchor, i),
    );
    return (
      <div
        className={`calendar-view calendar-view--${view} is-active`}
        aria-label={view === 'week' ? t('Widok tygodniowy') : t('Widok dzienny')}
      >
        <div
          className="calendar-time-frame"
          style={{ '--calendar-columns': dates.length } as CSSProperties}
        >
          <div className="calendar-time-header">
            <span className="calendar-time-zone">{t('Godz.')}</span>
            {dates.map((date) => (
              <button
                type="button"
                key={dateKey(date)}
                className="calendar-week-day-head"
                {...rovingTarget('heading', isSelected(date))}
                onKeyDown={(event) => moveFocus(event, date, 'heading')}
                aria-current={dateKey(date) === today ? 'date' : undefined}
                onClick={() => chooseDate(date, 'day')}
              >
                {date.toLocaleDateString(locale, { weekday: 'long', day: 'numeric' })}
              </button>
            ))}
          </div>
          <div className="calendar-time-allday">
            <span className="calendar-time-zone">{t('Cały dzień')}</span>
            {dates.map((date) => (
              <div key={dateKey(date)} className="calendar-time-allday-cell">
                {onDay(date)
                  .filter((event) => event.all_day)
                  .map((event) => eventButton(event))}
                <button
                  type="button"
                  className="calendar-allday-add"
                  {...rovingTarget('all-day', isSelected(date))}
                  onKeyDown={(event) => moveFocus(event, date, 'all-day')}
                  aria-label={t('Dodaj całodzienne wydarzenie: {date}', { date: formatDate(date) })}
                  disabled={initial.read_only}
                  onClick={() => newEvent(date, true)}
                >
                  +
                </button>
              </div>
            ))}
          </div>
          <div
            className="calendar-time-scroll"
            ref={(element) => {
              if (element && !element.dataset.positioned) {
                const slot = element.querySelector<HTMLElement>('.calendar-time-slot');
                if (!slot) return;
                element.scrollTop = startHour * slot.offsetHeight;
                element.dataset.positioned = 'true';
              }
            }}
          >
            <div className="calendar-time-grid">
              <div className="calendar-time-hours">
                {Array.from({ length: 24 }, (_, hour) => (
                  <span key={hour}>{String(hour).padStart(2, '0')}:00</span>
                ))}
              </div>
              {dates.map((date) => (
                <div className="calendar-time-column" key={dateKey(date)}>
                  {Array.from({ length: 24 }, (_, hour) => (
                    <button
                      type="button"
                      key={hour}
                      className="calendar-time-slot"
                      {...rovingTarget('hour', isSelected(date) && selectedHour === hour)}
                      onKeyDown={(event) => moveFocus(event, date, 'hour', hour)}
                      aria-label={t('Dodaj wydarzenie: {date}, {hour}:00', {
                        date: formatDate(date),
                        hour,
                      })}
                      disabled={initial.read_only}
                      onClick={() => {
                        const preset = new Date(date);
                        preset.setHours(hour);
                        newEvent(preset, false, true);
                      }}
                    />
                  ))}
                  {lanes(visible, date).map((item) =>
                    eventButton(
                      item.event,
                      item.end - item.start < 44
                        ? 'calendar-time-event calendar-time-event--compact'
                        : 'calendar-time-event',
                      {
                        top: `${(item.start / 1440) * 100}%`,
                        height: `${((item.end - item.start) / 1440) * 100}%`,
                        left: `calc(${(item.lane / item.count) * 100}% + 3px)`,
                        width: `calc(${100 / item.count}% - 6px)`,
                      },
                    ),
                  )}
                  {dateKey(date) === today ? (
                    <div
                      className="calendar-now-line"
                      style={{
                        top: `${((clock.getHours() * 60 + clock.getMinutes()) / 1440) * 100}%`,
                      }}
                      aria-label={t('Teraz {time}', { time: time(clock) })}
                    />
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="calendar-page tasks-page tasks-list-page" data-react-screen="calendar">
      <section
        className="tasks-workspace calendar-workspace"
        aria-label={t('Kalendarz')}
        aria-busy={loading}
      >
        <PageHeader
          className="calendar-topbar"
          heading={<h1 className="tasks-topbar-title">{t('Kalendarz')}</h1>}
          actions={
            <button
              type="button"
              className="tasks-tag-topbar-button tasks-tag-topbar-button--row-highlight app-action-pill"
              aria-haspopup="dialog"
              disabled={initial.read_only}
              onClick={() => newEvent()}
            >
              <Icon name="plus" />
              <span>{t('Nowe wydarzenie')}</span>
            </button>
          }
        />
        <Toolbar
          className="calendar-filterbar"
          listType={t('Pozycje')}
          listCount={loading || error ? undefined : visible.length}
          filters={
            <>
              <button
                type="button"
                className="tasks-icon-button"
                aria-label={t('Poprzedni okres')}
                onClick={() => step(-1)}
              >
                <Icon name="chevron-left" />
              </button>
              <button
                type="button"
                className="tasks-filter-button calendar-today-button"
                onClick={() => {
                  const now = day(new Date());
                  setAnchor(now);
                  setSelected(now);
                }}
              >
                {t('Dzisiaj')}
              </button>
              <button
                type="button"
                className="tasks-icon-button"
                aria-label={t('Następny okres')}
                onClick={() => step(1)}
              >
                <Icon name="chevron-right" />
              </button>
              <span className="calendar-period-label" aria-live="polite">
                {period}
              </span>
              {loading ? <span className="work-caption">{t('Wczytywanie…')}</span> : null}
            </>
          }
          search={
            <label className="tasks-search-field calendar-search">
              <Icon name="search" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('Szukaj w tym widoku')}
                aria-label={t('Szukaj wydarzeń i zadań w wybranym okresie')}
              />
            </label>
          }
          actions={
            <div
              className="tasks-segments app-toolbar__segments"
              role="group"
              aria-label={t('Widok kalendarza')}
            >
              {views.map(([key, label]) => (
                <button
                  type="button"
                  key={key}
                  className={`tasks-filter-button${view === key ? ' is-active' : ''}`}
                  aria-pressed={view === key}
                  onClick={() => {
                    setAnchor(selected);
                    setView(key);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          }
        />
        {error ? (
          <div className="calendar-status" role="alert">
            {error}
            <button
              type="button"
              className="tasks-filter-button"
              onClick={() => setRevision((value) => value + 1)}
            >
              {t('Spróbuj ponownie')}
            </button>
          </div>
        ) : null}
        <div className="tasks-table-wrap calendar-shell">
          <div className="calendar-body">
            <div className="calendar-main">
              {view === 'month' ? (
                month(anchor)
              ) : view === 'year' ? (
                <div className="calendar-view calendar-view--year is-active">
                  <div className="calendar-year-grid">
                    {Array.from({ length: 12 }, (_, index) => {
                      const first = new Date(anchor.getFullYear(), index, 1),
                        start = monthBounds(first).start;
                      return (
                        <div className="calendar-year-month" key={index}>
                          <button
                            type="button"
                            className="calendar-year-month-title"
                            {...rovingTarget('month', selected.getMonth() === index)}
                            onKeyDown={(event) => moveFocus(event, first, 'month')}
                            onClick={() => chooseDate(first, 'month')}
                          >
                            {first.toLocaleDateString(locale, { month: 'long' })}
                          </button>
                          <div className="calendar-year-weekdays">
                            {weekdays.map((label) => (
                              <span key={label}>{label[0]}</span>
                            ))}
                          </div>
                          <div className="calendar-year-days">
                            {Array.from({ length: 42 }, (_, i) => {
                              const date = addDays(start, i);
                              return (
                                <button
                                  type="button"
                                  key={dateKey(date)}
                                  className={`calendar-year-day ${onDay(date).length ? 'calendar-year-day--has-events' : ''}`}
                                  {...rovingTarget(
                                    'date',
                                    date.getMonth() === index && isSelected(date),
                                  )}
                                  onKeyDown={(event) => moveFocus(event, date, 'date')}
                                  disabled={date.getMonth() !== index}
                                  aria-current={
                                    date.getMonth() === index && dateKey(date) === today
                                      ? 'date'
                                      : undefined
                                  }
                                  aria-label={formatDate(date, true)}
                                  onClick={() => chooseDate(date, 'day')}
                                >
                                  {date.getMonth() === index ? date.getDate() : ''}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                timeView()
              )}
            </div>
          </div>
        </div>
      </section>
      {editor ? (
        <EventEditor
          readOnly={!!initial.read_only}
          event={editor.event}
          date={editor.date}
          allDay={editor.allDay}
          api={initial.api_url}
          urls={config.urls}
          csrfToken={csrfToken}
          onClose={() => setEditor(undefined)}
          onSaved={(message, saved) => {
            if (saved)
              setEvents((current) =>
                current.some((item) => item.id === saved.id)
                  ? current.map((item) => (item.id === saved.id ? saved : item))
                  : [...current, saved],
              );
            setEditor(undefined);
            setRevision((value) => value + 1);
            window.dispatchEvent(new Event('ancore:calendar-changed'));
            window.showNotification?.(message, 'success');
          }}
        />
      ) : null}
    </div>
  );
}
