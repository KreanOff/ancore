import { t, locale } from '../shared/i18n';
export type View = 'day' | 'week' | 'month' | 'year';
export interface CalendarEvent {
  id: number | string;
  title: string;
  description: string;
  start: string;
  end: string;
  all_day: boolean;
  color: string;
  source: string;
  url?: string;
}
export const views: [View, string][] = [
  ['day', t('Dzień')],
  ['week', t('Tydzień')],
  ['month', t('Miesiąc')],
  ['year', t('Rok')],
];
export const weekdays =
  locale === 'en-GB'
    ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    : ['Pon', 'Wto', 'Śro', 'Czw', 'Pią', 'Sob', 'Nie'];
export const day = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
export function addDays(date: Date, count: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + count);
  return next;
}
export const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const localInput = (date: Date) =>
  `${dateKey(date)}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
// All-day values describe calendar dates in the API, not browser-local instants.
export const eventDate = (event: CalendarEvent, name: 'start' | 'end' = 'start') =>
  new Date(event.all_day ? event[name].slice(0, 19) : event[name]);
export const eventInput = (event: CalendarEvent, name: 'start' | 'end') =>
  event.all_day ? event[name].slice(0, 16) : localInput(eventDate(event, name));
export function eventDateValue(
  value: string,
  allDay: boolean,
  original?: { event: CalendarEvent; name: 'start' | 'end' },
) {
  if (allDay) return value;
  // Preserve seconds and the second occurrence of a repeated DST hour on an untouched field.
  if (original && !original.event.all_day && eventInput(original.event, original.name) === value)
    return original.event[original.name];
  const date = new Date(value);
  const repeated = [-1, 1].some((direction) => {
    const offset = new Date(date.getTime() + direction * 86400000).getTimezoneOffset();
    return (
      offset !== date.getTimezoneOffset() &&
      localInput(new Date(date.getTime() + (offset - date.getTimezoneOffset()) * 60000)) ===
        value.slice(0, 16)
    );
  });
  if (Number.isNaN(date.getTime()) || localInput(date) !== value.slice(0, 16) || repeated)
    throw new Error(
      t(
        'Wybierz prawidłową datę i godzinę. Ta godzina nie istnieje lub występuje dwukrotnie po zmianie czasu.',
      ),
    );
  return date.toISOString();
}
export function weekStart(date: Date) {
  return addDays(day(date), -((date.getDay() + 6) % 7));
}
export function monthBounds(date: Date) {
  const start = weekStart(new Date(date.getFullYear(), date.getMonth(), 1));
  const end = addDays(weekStart(new Date(date.getFullYear(), date.getMonth() + 1, 0)), 7);
  return { start, end };
}
export function bounds(date: Date, view: View) {
  if (view === 'month') return monthBounds(date);
  if (view === 'year')
    return {
      start: new Date(date.getFullYear(), 0, 1),
      end: new Date(date.getFullYear() + 1, 0, 1),
    };
  const start = view === 'week' ? weekStart(date) : day(date);
  return { start, end: addDays(start, view === 'week' ? 7 : 1) };
}
export function periodStep(date: Date, view: View, step: number) {
  if (view === 'day' || view === 'week') return addDays(date, step * (view === 'week' ? 7 : 1));
  const year = date.getFullYear() + (view === 'year' ? step : 0);
  const month = date.getMonth() + (view === 'month' ? step : 0);
  return new Date(year, month, Math.min(date.getDate(), new Date(year, month + 1, 0).getDate()));
}
export const formatDate = (date: Date, long = false) =>
  date.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'long',
    ...(long ? { weekday: 'long' } : {}),
  });
export const time = (date: Date) =>
  date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
export function occurs(event: CalendarEvent, date: Date) {
  const start = eventDate(event),
    end = eventDate(event, 'end'),
    from = day(date);
  // Task deadlines are points; timed events use an exclusive end boundary.
  const point = start.getTime() === end.getTime() && start >= from;
  return start < addDays(from, 1) && (end > from || point);
}
export function lanes(events: CalendarEvent[], date: Date) {
  const positioned = events
    .filter((event) => !event.all_day && occurs(event, date))
    .map((event) => {
      const start = new Date(event.start),
        end = new Date(event.end);
      const minute = start < day(date) ? 0 : start.getHours() * 60 + start.getMinutes();
      return {
        event,
        start: minute,
        end: Math.min(
          1440,
          Math.max(
            minute + 24,
            end >= addDays(day(date), 1) ? 1440 : end.getHours() * 60 + end.getMinutes(),
          ),
        ),
        lane: 0,
        count: 1,
      };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);
  let group: typeof positioned = [],
    end = -1;
  const finish = () => {
    const occupied: number[] = [];
    for (const item of group) {
      let index = occupied.findIndex((last) => last <= item.start);
      if (index < 0) index = occupied.length;
      occupied[index] = item.end;
      item.lane = index;
    }
    group.forEach((item) => {
      item.count = occupied.length;
    });
  };
  for (const item of positioned) {
    if (group.length && item.start >= end) {
      finish();
      group = [];
      end = -1;
    }
    group.push(item);
    end = Math.max(end, item.end);
  }
  finish();
  return positioned;
}
