import { t } from '../shared/i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import type { ToastMessage } from './navigation-types';

const DEFAULT_DURATION = 5000;
const EXIT_DURATION = 150;

interface Toast extends ToastMessage {
  id: number;
  duration: number;
  hiding?: boolean;
  key?: string;
}

function ToastCard({
  item,
  dismiss,
  remove,
}: {
  item: Toast;
  dismiss: (id: number) => void;
  remove: (id: number) => void;
}) {
  const { id, duration, hiding } = item;
  const remaining = useRef(duration);
  const previousFocus = useRef<HTMLElement | null>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;

  useEffect(() => {
    if (hiding) {
      const timer = setTimeout(() => remove(id), EXIT_DURATION);
      return () => clearTimeout(timer);
    }
    if (paused || duration <= 0) return;

    const startedAt = performance.now();
    const timer = setTimeout(() => dismiss(id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (performance.now() - startedAt));
    };
  }, [dismiss, duration, hiding, id, paused, remove]);

  return (
    <div
      data-toast-id={id}
      data-notification-key={item.key}
      className={`notification ${item.type}${hiding ? ' hiding' : ''}`}
      onPointerEnter={(event) => {
        if (event.pointerType !== 'touch') setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onFocus={(event) => {
        previousFocus.current =
          event.relatedTarget instanceof HTMLElement ? event.relatedTarget : null;
        setFocused(true);
      }}
      onBlur={() => setFocused(false)}
    >
      <span
        className="notification__message"
        role={item.type.split(/\s+/).includes('error') ? 'alert' : 'status'}
      >
        {item.message}
      </span>
      <button
        type="button"
        className="notification__close"
        aria-label={t('Zamknij powiadomienie')}
        tabIndex={hiding ? -1 : undefined}
        onClick={(event) => {
          if (
            document.activeElement === event.currentTarget &&
            previousFocus.current?.isConnected
          ) {
            previousFocus.current.focus({ preventScroll: true });
          }
          dismiss(id);
        }}
      />
    </div>
  );
}

export default function Toasts({ initial }: { initial: ToastMessage[] }) {
  const [items, setItems] = useState<Toast[]>([]);
  const count = useRef(0);
  const dismiss = useCallback((id: number) => {
    setItems((previous) =>
      previous.map((item) => (item.id === id && !item.hiding ? { ...item, hiding: true } : item)),
    );
  }, []);
  const remove = useCallback((id: number) => {
    setItems((previous) => previous.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    const show = (
      message: string,
      type = 'info',
      options: { duration?: number; dedupeKey?: string } = {},
    ) => {
      if (!message) return null;
      const id = ++count.current;
      const duration = options.duration ?? DEFAULT_DURATION;
      flushSync(() =>
        setItems((previous) => [
          ...previous.filter((item) => !options.dedupeKey || item.key !== options.dedupeKey),
          {
            id,
            message,
            type,
            duration: Number.isFinite(duration) ? duration : DEFAULT_DURATION,
            key: options.dedupeKey,
          },
        ]),
      );
      return document.querySelector<HTMLElement>(`[data-toast-id="${id}"]`);
    };
    const hide = (element: HTMLElement | null | undefined) => {
      if (element?.dataset.toastId) dismiss(Number(element.dataset.toastId));
    };
    window.showNotification = show;
    window.hideNotification = window.closeNotification = hide;
    // Schedule outside the effect commit because the compatibility API returns a DOM handle.
    const initialTimer = setTimeout(
      () => initial.forEach((item) => show(item.message, item.type)),
      0,
    );
    const incoming = (event: Event) =>
      (event as CustomEvent<ToastMessage[]>).detail.forEach((item) =>
        show(item.message, item.type),
      );
    document.addEventListener('ancore:messages', incoming);
    return () => {
      clearTimeout(initialTimer);
      document.removeEventListener('ancore:messages', incoming);
      if (window.showNotification === show) {
        delete window.showNotification;
        delete window.hideNotification;
        delete window.closeNotification;
      }
    };
  }, [dismiss, initial]);
  return createPortal(
    items.length ? (
      <div className="notifications-container">
        {items.map((item) => (
          <ToastCard key={item.id} item={item} dismiss={dismiss} remove={remove} />
        ))}
      </div>
    ) : null,
    document.getElementById('app-notifications')!,
  );
}
