import { t } from '../shared/i18n';
import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../shared/Icon';
interface NoteLayout {
  open: boolean;
  left: number;
  top: number;
  width: number;
  height: number;
}
const clamp = (n: number, min: number, max: number) =>
  Math.min(Math.max(n, min), Math.max(min, max));
function noteViewport() {
  // Pointer coordinates and window dimensions are measured before CSS zoom.
  const scale = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
  return { scale, width: innerWidth / scale, height: innerHeight / scale };
}
function geometry(note: Partial<NoteLayout>, view = noteViewport()): NoteLayout {
  const left = note.left ?? Math.min(view.width - 288, 24);
  const top = note.top ?? 92;
  const width = clamp(note.width ?? Math.min(280, view.width - 16), 180, view.width - left - 8);
  const height = clamp(note.height ?? Math.min(220, view.height - 16), 140, view.height - top - 8);
  return {
    open: !!note.open,
    width,
    height,
    left: clamp(left, 8, view.width - width - 8),
    top: clamp(top, 8, view.height - height - 8),
  };
}
function readLayout(layoutKey: string, key: string) {
  try {
    // Older v2 notes store the layout together with the text.
    const data = JSON.parse(localStorage.getItem(layoutKey) ?? localStorage.getItem(key) ?? '{}'),
      valid: Partial<NoteLayout> = {};
    if (typeof data?.open === 'boolean') valid.open = data.open;
    for (const field of ['left', 'top', 'width', 'height'] as const)
      if (Number.isFinite(data?.[field])) valid[field] = data[field];
    return geometry(valid);
  } catch {
    return geometry({});
  }
}
function readText(key: string) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '{}')?.text;
    return typeof value === 'string' ? value : '';
  } catch {
    return '';
  }
}
export default function Sticker({ user }: { user: string }) {
  const key = 'ancore:sticky-note:v2:user:' + user;
  const layoutKey = key + ':layout';
  const [note, setNote] = useState(() => readLayout(layoutKey, key));
  const [content, setContent] = useState(() => readText(key));
  const latest = useRef(note);
  latest.current = note;
  const text = useRef<HTMLTextAreaElement>(null),
    button = useRef<HTMLButtonElement>(null);
  const gesture = useRef<{
    id: number;
    x: number;
    y: number;
    note: NoteLayout;
    resize: boolean;
    view: ReturnType<typeof noteViewport>;
  }>();
  function editText(value: string) {
    setContent(value);
    try {
      // Preserve a legacy layout before the first text-only write.
      if (localStorage.getItem(layoutKey) === null)
        localStorage.setItem(layoutKey, JSON.stringify(note));
      localStorage.setItem(key, JSON.stringify({ text: value }));
    } catch {
      /* Keep the note usable without storage. */
    }
  }
  function update(next: NoteLayout, save = true) {
    latest.current = next;
    setNote(next);
    if (save) {
      try {
        localStorage.setItem(layoutKey, JSON.stringify(next));
      } catch {
        /* Keep the note usable without storage. */
      }
    }
  }
  useEffect(() => {
    if (note.open) text.current?.focus({ preventScroll: true });
  }, [note.open]);
  useEffect(() => {
    const resize = () => {
      if (latest.current.open) update(geometry(latest.current));
    };
    const syncText = (event: StorageEvent) => {
      if (event.key === key || event.key === null) setContent(readText(key));
    };
    window.addEventListener('resize', resize);
    window.addEventListener('storage', syncText);
    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('storage', syncText);
      document.body.classList.remove('app-sticky-note-dragging', 'app-sticky-note-resizing');
    };
  }, [key]);
  function start(event: PointerEvent<HTMLElement>, resize: boolean) {
    if (event.button !== 0 && event.pointerType !== 'touch') return;
    if (!resize && (event.target as HTMLElement).closest('button')) return;
    event.preventDefault();
    event.stopPropagation();
    gesture.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      note: latest.current,
      resize,
      view: noteViewport(),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    document.body.classList.add(resize ? 'app-sticky-note-resizing' : 'app-sticky-note-dragging');
  }
  function move(event: PointerEvent<HTMLElement>) {
    const active = gesture.current;
    if (!active || active.id !== event.pointerId) return;
    const { note, view } = active;
    const dx = (event.clientX - active.x) / view.scale,
      dy = (event.clientY - active.y) / view.scale;
    update(
      active.resize
        ? geometry({ ...note, width: note.width + dx, height: note.height + dy }, view)
        : {
            ...note,
            left: clamp(note.left + dx, 8, view.width - note.width - 8),
            top: clamp(note.top + dy, 8, view.height - note.height - 8),
          },
      false,
    );
  }
  function finish(event: PointerEvent<HTMLElement>) {
    if (gesture.current?.id !== event.pointerId) return;
    gesture.current = undefined;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    document.body.classList.remove('app-sticky-note-dragging', 'app-sticky-note-resizing');
    update(geometry(latest.current));
  }
  const gestureProps = {
    onPointerMove: move,
    onPointerUp: finish,
    onPointerCancel: finish,
    onLostPointerCapture: finish,
  };
  return (
    <>
      {createPortal(
        <button
          ref={button}
          type="button"
          className={'tasks-icon-button app-topbar__action' + (note.open ? ' is-open' : '')}
          aria-label="Sticker"
          title="Sticker"
          aria-controls="app-sticky-note"
          aria-expanded={note.open}
          onClick={() => update(geometry({ ...note, open: !note.open }))}
        >
          <Icon name="sticky-note" />
        </button>,
        document.getElementById('app-global-actions-host')!,
      )}
      {createPortal(
        <section
          className="app-sticky-note"
          id="app-sticky-note"
          aria-label="Sticker"
          data-react-screen="sticker"
          hidden={!note.open}
          style={{ left: note.left, top: note.top, width: note.width, height: note.height }}
        >
          <header
            className="app-sticky-note__bar"
            onPointerDown={(event) => start(event, false)}
            {...gestureProps}
          >
            <span className="app-sticky-note__title">
              <Icon name="sticky-note" />
              Sticker
            </span>
            <button
              type="button"
              className="app-sticky-note__close"
              aria-label={t('Zamknij sticker')}
              title={t('Zamknij sticker')}
              onClick={() => {
                update({ ...note, open: false });
                button.current?.focus();
              }}
            >
              <Icon name="x" />
            </button>
          </header>
          <label className="u-sr-only" htmlFor="app-sticky-note-text">
            {t('Treść stickera')}
          </label>
          <textarea
            ref={text}
            className="app-sticky-note__text"
            id="app-sticky-note-text"
            placeholder={t('Napisz notatkę...')}
            value={content}
            onChange={(event) => editText(event.target.value)}
          />
          <button
            type="button"
            className="app-sticky-note__resize"
            aria-label={t('Zmień rozmiar stickera')}
            title={t('Zmień rozmiar stickera')}
            onPointerDown={(event) => start(event, true)}
            {...gestureProps}
            onKeyDown={(event) => {
              if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
              event.preventDefault();
              const step = event.shiftKey ? 40 : 12;
              update(
                geometry({
                  ...note,
                  width:
                    note.width +
                    (event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0),
                  height:
                    note.height +
                    (event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0),
                }),
              );
            }}
          />
        </section>,
        document.getElementById('app-sticker-host')!,
      )}
    </>
  );
}
