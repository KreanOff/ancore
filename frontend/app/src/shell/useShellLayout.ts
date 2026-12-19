import { t } from '../shared/i18n';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { read, write } from './storage';
import { acquireInert } from '../shared/inert';
import {
  RIGHT_SIDEBAR_MIN,
  RIGHT_SIDEBAR_STORAGE,
  rightSidebarDragWidth,
  rightSidebarSizing,
  savedRightSidebarWidth,
} from './sidebarSizing';

type PanelResize = {
  id: number;
  x: number;
  width: number;
  scale: number;
  value: number;
  target: HTMLDivElement;
  preference: number | null;
};

function shellMetrics() {
  const style = getComputedStyle(document.body);
  return {
    scale: Math.max(0.1, parseFloat(style.getPropertyValue('--app-ui-scale')) || 1),
    gap: parseFloat(style.getPropertyValue('--app-shell-gap')) || 0,
    rightDefault:
      parseFloat(style.getPropertyValue('--app-right-sidebar-default-width')) ||
      (document.querySelector('.work-task-page') ? 342 : 296),
  };
}

export function useShellLayout() {
  const [rightCollapsed, setRightCollapsed] = useState(
    () => read<boolean>('ancoreRightSidebarCollapsed', false) === true,
  );
  const [rightOpened, setRightOpened] = useState(false);
  const [viewport, setViewport] = useState(innerWidth);
  const [rightWidth, setRightWidth] = useState(() =>
    savedRightSidebarWidth(read<unknown>(RIGHT_SIDEBAR_STORAGE, null)),
  );
  const [metrics, setMetrics] = useState(shellMetrics);
  const rightNarrow = viewport <= 1100;
  const rightExpanded = rightNarrow ? rightOpened : !rightCollapsed;
  const rightResizable = !rightNarrow && rightExpanded;
  const rightResize = useRef<PanelResize>();
  const rightTrigger = useRef<HTMLButtonElement | null>(null);
  const { width: rightClamped, max: rightMax } = rightSidebarSizing({
    viewport,
    ...metrics,
    rightPreference: rightWidth,
    rightVisible: rightResizable,
  });
  useLayoutEffect(() => {
    const measure = () => {
      const next = shellMetrics();
      setMetrics((previous) =>
        Object.keys(next).every(
          (key) => previous[key as keyof typeof next] === next[key as keyof typeof next],
        )
          ? previous
          : next,
      );
    };
    measure();
    const frame = requestAnimationFrame(measure);
    // A lazy initial task mount changes the panel token after the shell is ready.
    // Observe its effect on the content box without watching the whole DOM.
    const content = document.querySelector('.main-content');
    const observer = new ResizeObserver(measure);
    if (content) observer.observe(content);
    document.addEventListener('ancore:content-loaded', measure);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('ancore:content-loaded', measure);
      window.removeEventListener('resize', measure);
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const closeRightDrawer = () => {
      stopRightResize(false);
      setRightOpened(false);
    };
    const update = () => {
      if (
        document.getElementById('app-right-sidebar')?.contains(document.activeElement) ||
        document.activeElement?.matches('[data-right-sidebar-resizer]')
      )
        document
          .querySelector<HTMLElement>('[data-right-sidebar-toggle]')
          ?.focus({ preventScroll: true });
      setViewport(innerWidth);
      closeRightDrawer();
    };
    window.addEventListener('resize', update, { signal });
    window.addEventListener('blur', () => stopRightResize(false), { signal });
    document.addEventListener('ancore:content-unloading', closeRightDrawer, { signal });
    for (const name of [
      'ancore:global-search-open',
      'ancore:notifications-open',
      'ancore:workspace-menu-open',
      'ancore:topnav-open',
    ])
      window.addEventListener(name, closeRightDrawer, { signal });
    return () => {
      controller.abort();
      stopRightResize(false);
      document.body.classList.remove('right-sidebar-resizing', 'right-sidebar-open');
    };
  }, []);
  useLayoutEffect(() => {
    for (const target of [document.documentElement, document.body]) {
      target.classList.toggle('right-sidebar-collapsed', rightCollapsed);
    }
    document.body.classList.toggle('right-sidebar-open', rightOpened && rightNarrow);
    const rightPanel = document.getElementById('app-right-sidebar');
    if (rightPanel) {
      rightPanel.hidden = !rightExpanded;
      rightPanel.classList.toggle('app-right-sidebar--visible', rightOpened && rightNarrow);
      if (rightExpanded) window.AncoreCustomSelect?.refresh(rightPanel);
    }
    if (rightWidth !== null || rightClamped !== metrics.rightDefault)
      document.documentElement.style.setProperty(
        '--app-right-sidebar-user-width',
        `${rightClamped}px`,
      );
    else document.documentElement.style.removeProperty('--app-right-sidebar-user-width');
  }, [
    rightCollapsed,
    rightOpened,
    rightNarrow,
    rightExpanded,
    rightWidth,
    rightClamped,
    metrics.rightDefault,
  ]);
  useEffect(() => {
    if (!rightResizable) {
      stopRightResize(false);
      if (document.activeElement?.matches('[data-right-sidebar-resizer]'))
        document
          .querySelector<HTMLElement>('[data-right-sidebar-toggle]')
          ?.focus({ preventScroll: true });
    }
  }, [rightResizable]);
  useEffect(() => {
    if (!rightNarrow || !rightOpened) return;
    const releaseBackground = acquireInert(
      document.querySelectorAll<HTMLElement>(
        // Keep the modal host available to dialogs opened from the right drawer.
        '.main-content > .page-container > :not(#app-page-modals)',
      ),
    );
    document.getElementById('app-right-sidebar')?.focus({ preventScroll: true });
    const trap = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('.tasks-modal.is-open')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRight();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = [
        ...document.querySelectorAll<HTMLElement>(
          '#app-right-sidebar :is(a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]), [data-right-sidebar-toggle]',
        ),
      ].filter(
        (element) =>
          element.getClientRects().length &&
          element.tabIndex >= 0 &&
          !element.matches(':disabled') &&
          !element.closest('[hidden], [inert], [aria-hidden="true"]'),
      );
      const first = items[0],
        last = items[items.length - 1];
      const outside = !items.some((item) => item === document.activeElement);
      if (event.shiftKey && (document.activeElement === first || outside)) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && (document.activeElement === last || outside)) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', trap);
    return () => {
      releaseBackground();
      document.removeEventListener('keydown', trap);
    };
  }, [rightOpened, rightNarrow]);
  function closeRight() {
    setRightOpened(false);
    const trigger = rightTrigger.current?.isConnected
      ? rightTrigger.current
      : document.querySelector<HTMLElement>('[data-right-sidebar-toggle]');
    trigger?.focus({ preventScroll: true });
  }
  function toggleRight(event: MouseEvent<HTMLButtonElement>) {
    if (!rightExpanded) rightTrigger.current = event.currentTarget;
    window.dispatchEvent(new CustomEvent('ancore:sidebar-toggle'));
    if (rightNarrow) {
      setRightOpened((value) => !value);
      return;
    }
    if (!rightCollapsed && document.activeElement?.matches('[data-right-sidebar-resizer]'))
      document
        .querySelector<HTMLElement>('[data-right-sidebar-toggle]')
        ?.focus({ preventScroll: true });
    const next = !rightCollapsed;
    setRightCollapsed(next);
    write('ancoreRightSidebarCollapsed', next);
  }
  function persistRight(value: number) {
    const next = Math.min(rightMax, Math.max(RIGHT_SIDEBAR_MIN, value));
    setRightWidth(next);
    write(RIGHT_SIDEBAR_STORAGE, Math.round(next));
  }
  function stopRightResize(commit: boolean) {
    const drag = rightResize.current;
    if (!drag) return;
    rightResize.current = undefined;
    document.body.classList.remove('right-sidebar-resizing');
    if (drag.target.hasPointerCapture(drag.id)) drag.target.releasePointerCapture(drag.id);
    if (commit && drag.value !== drag.width) {
      setRightWidth(drag.value);
      write(RIGHT_SIDEBAR_STORAGE, Math.round(drag.value));
    } else setRightWidth(drag.preference);
  }
  function resetRightWidth() {
    stopRightResize(false);
    setRightWidth(null);
    try {
      localStorage.removeItem(RIGHT_SIDEBAR_STORAGE);
    } catch {
      /* UI works without storage. */
    }
  }
  return {
    rightExpanded,
    rightResizable,
    toggleRight,
    closeRight,
    rightLabel: rightNarrow
      ? rightOpened
        ? t('Zamknij prawy panel boczny')
        : t('Otwórz prawy panel boczny')
      : rightCollapsed
        ? t('Rozwiń prawy panel boczny')
        : t('Zwiń prawy panel boczny'),
    rightResizer: {
      role: 'separator',
      'aria-orientation': 'vertical' as const,
      'aria-controls': 'app-right-sidebar',
      'aria-label': t('Zmień szerokość prawego panelu'),
      'aria-valuemin': RIGHT_SIDEBAR_MIN,
      'aria-valuemax': rightMax,
      'aria-valuenow': Math.round(rightClamped),
      'aria-valuetext': t('{size} pikseli', { size: Math.round(rightClamped) }),
      tabIndex: rightResizable ? 0 : -1,
      onDoubleClick: resetRightWidth,
      onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
        if (!rightResizable || event.button || !event.isPrimary) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        rightResize.current = {
          id: event.pointerId,
          x: event.clientX,
          width: rightClamped,
          scale: metrics.scale,
          value: rightClamped,
          target: event.currentTarget,
          preference: rightWidth,
        };
        document.body.classList.add('right-sidebar-resizing');
      },
      onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
        const drag = rightResize.current;
        if (drag?.id !== event.pointerId) return;
        event.preventDefault();
        drag.value = rightSidebarDragWidth(drag.width, drag.x, event.clientX, drag.scale, rightMax);
        setRightWidth(drag.value);
      },
      onPointerUp: (event: PointerEvent<HTMLDivElement>) => {
        if (rightResize.current?.id === event.pointerId) stopRightResize(true);
      },
      onPointerCancel: () => stopRightResize(false),
      onLostPointerCapture: () => stopRightResize(false),
      onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (!rightResizable) return;
        const value =
          event.key === 'Home'
            ? RIGHT_SIDEBAR_MIN
            : event.key === 'End'
              ? rightMax
              : event.key === 'ArrowLeft'
                ? rightClamped + (event.shiftKey ? 24 : 8)
                : event.key === 'ArrowRight'
                  ? rightClamped - (event.shiftKey ? 24 : 8)
                  : undefined;
        if (value !== undefined) {
          event.preventDefault();
          persistRight(value);
        }
      },
    },
  };
}
