import { locale, t } from '../shared/i18n';
import { type PointerEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { dateLabel } from './types';

export type HistoryPoint = {
  date: string;
  period_start: string;
  collection_period: string;
  value: number | null;
  captured_at: string | null;
};

const number = new Intl.NumberFormat(locale);
const shortDate = new Intl.DateTimeFormat(locale, {
  day: 'numeric',
  month: 'short',
  timeZone: 'Europe/Warsaw',
});
const top = 33;
const bottom = 151;

function chartLayout(points: HistoryPoint[], width: number) {
  const peak = Math.max(1, ...points.map(({ value }) => value ?? 0));
  const step = Math.ceil(peak / 4);
  const highest = Math.ceil(peak / step);
  const maximum = highest * step;
  const left = Math.max(25, number.format(maximum).length * 7 + 10);
  const right = width - 10;
  const last = points.length - 1;
  const spacing = (right - left) / Math.max(1, last);
  const x = (index: number) => (last ? left + index * spacing : (left + right) / 2);
  const y = (value: number) => bottom - ((bottom - top) * value) / maximum;
  const levels = Array.from({ length: highest + 1 }, (_, i) => i * step);
  const divisions = Math.min(last, 6, Math.max(1, Math.floor((right - left) / 90)));
  const dates = Array.from({ length: divisions + 1 }, (_, i) => {
    const index = divisions ? Math.round((i * last) / divisions) : 0;
    const date = points[index].date;
    return {
      index,
      label:
        points[0].date.slice(0, 4) !== points[last].date.slice(0, 4)
          ? dateLabel(date)
          : shortDate.format(new Date(date)),
    };
  });

  const path = [];
  const markers = [];
  let latest = -1;
  for (const [index, { value }] of points.entries()) {
    if (value === null) continue;
    // Missing days keep their space on the axis and break the line.
    const start =
      index === 0 ||
      points[index - 1].value === null ||
      points[index - 1].collection_period !== points[index].collection_period;
    const isolated =
      start &&
      (points[index + 1]?.value == null ||
        points[index + 1].collection_period !== points[index].collection_period);
    const cx = x(index);
    const cy = y(value);
    if (!isolated) path.push(`${start ? 'M' : 'L'}${cx.toFixed(2)} ${cy.toFixed(2)}`);
    if (isolated || spacing >= 12) markers.push({ index, cx, cy });
    latest = index;
  }
  return { left, right, x, y, dates, levels, path: path.join(' '), markers, latest };
}

export default function ReportHistoryChart({
  points,
  label,
}: {
  points: HistoryPoint[];
  label: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [selected, setSelected] = useState<string>();
  useLayoutEffect(() => {
    const element = host.current!;
    const measure = () => setWidth(Math.max(220, element.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const { left, right, x, y, dates, levels, path, markers, latest } = useMemo(
    () => chartLayout(points, width),
    [points, width],
  );
  const last = points.length - 1;
  const cursor = points.findIndex(({ date }) => date === selected);
  const index = cursor < 0 ? latest : cursor;
  const current = points[index];
  if (latest < 0)
    return (
      <div ref={host} className="work-caption">
        {t('Brak pomiarów w tym okresie.')}
      </div>
    );
  const reading = `${dateLabel(current.date)} · ${current.value === null ? t('Brak pomiaru') : number.format(current.value)}`;

  function select(index: number) {
    setSelected(points[Math.max(0, Math.min(last, index))].date);
  }
  function inspect(event: PointerEvent<SVGSVGElement>) {
    // At a yearly scale a single marker can cover several otherwise empty days.
    const date = (event.target as SVGElement).dataset.date;
    if (date) {
      setSelected(date);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const position = ((event.clientX - rect.left) / rect.width) * width;
    select(Math.round(((position - left) / (right - left)) * last));
  }
  return (
    <div
      className="work-reports-chart work-report-history-chart"
      ref={host}
      role="slider"
      tabIndex={0}
      aria-label={t('Wykres zmian — {label}', { label })}
      aria-valuemin={1}
      aria-valuemax={points.length}
      aria-valuenow={index + 1}
      aria-valuetext={reading}
      onKeyDown={(event) => {
        const destinations: Record<string, number> = {
          Home: 0,
          End: last,
          PageUp: index + 7,
          PageDown: index - 7,
          ArrowLeft: index - 1,
          ArrowDown: index - 1,
          ArrowRight: index + 1,
          ArrowUp: index + 1,
        };
        if (!Object.hasOwn(destinations, event.key)) return;
        event.preventDefault();
        select(destinations[event.key]);
      }}
    >
      <svg
        viewBox={`0 0 ${width} 180`}
        aria-hidden="true"
        focusable="false"
        onPointerMove={inspect}
        onPointerDown={inspect}
      >
        {levels.map((level) => (
          <g key={level}>
            <line
              x1={left}
              x2={right}
              y1={y(level)}
              y2={y(level)}
              className="work-reports-gridline"
            />
            <text x={left - 8} y={y(level) + 4} textAnchor="end">
              {number.format(level)}
            </text>
          </g>
        ))}
        {dates.map((tick) => (
          <text
            key={tick.index}
            x={x(tick.index)}
            y={173}
            textAnchor={
              !last ? 'middle' : !tick.index ? 'start' : tick.index === last ? 'end' : 'middle'
            }
          >
            {tick.label}
          </text>
        ))}
        {path ? (
          <path d={path} className="work-reports-line" stroke="var(--system-accent)" />
        ) : null}
        <line
          x1={x(index)}
          x2={x(index)}
          y1={24}
          y2={bottom}
          stroke="var(--text-secondary)"
          strokeDasharray="3 4"
        />
        {markers.map((marker) => (
          <circle
            key={marker.index}
            data-date={points[marker.index].date}
            cx={marker.cx}
            cy={marker.cy}
            r={marker.index === index ? 5 : 3.5}
            className="work-reports-point"
            fill="var(--system-accent)"
          />
        ))}
        {current.value !== null && !markers.some((marker) => marker.index === index) ? (
          <circle
            pointerEvents="none"
            cx={x(index)}
            cy={y(current.value)}
            r={5}
            className="work-reports-point"
            fill="var(--system-accent)"
          />
        ) : null}
        <text
          x={Math.max(95, Math.min(width - 95, x(index)))}
          y={15}
          textAnchor="middle"
          className="work-report-history-value"
        >
          {reading}
        </text>
      </svg>
    </div>
  );
}
