import { type DragEvent, type PointerEvent, useEffect, useLayoutEffect, useRef } from 'react';
import type { DetailData } from './types';

const itemSelector = '[data-work-motion-item]';
const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';
type Group = {
  column: HTMLElement;
  list: HTMLElement | null;
  slot: HTMLElement | null;
  cards: HTMLElement[];
  origin: number;
};
type Snapshot = { node: HTMLElement; rect: DOMRect; parent: HTMLElement | null };
type Drag = {
  source: HTMLElement;
  preview: HTMLElement;
  layer: HTMLElement;
  marker: HTMLElement;
  group: Group | null;
  width: number;
  height: number;
  lastFrame: number;
  index: number;
  x: number;
  y: number;
  offsetX: number;
  offsetY: number;
  scale: number;
};

// The list is ordered, but cards can wrap and have different heights.
function firstCard(cards: HTMLElement[], y: number, midpoint = true) {
  let low = 0,
    high = cards.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    const rect = cards[mid].getBoundingClientRect();
    if (y < (midpoint ? rect.top + rect.height / 2 : rect.bottom)) high = mid;
    else low = mid + 1;
  }
  return low;
}

function visibleCards(list: HTMLElement, cards: HTMLElement[]) {
  const box = list.getBoundingClientRect();
  if (box.right <= 0 || box.left >= innerWidth || !box.height) return [];
  // Include one neighbour at each edge so a card entering the viewport can move smoothly.
  const start = Math.max(0, firstCard(cards, box.top, false) - 1);
  let end = start;
  while (end < cards.length && cards[end].getBoundingClientRect().top < box.bottom) end++;
  return cards.slice(start, end + 1);
}

function scrollStep(point: number, start: number, end: number) {
  const edge = Math.min(48, (end - start) / 4);
  if (edge <= 0) return 0;
  if (point < start + edge) return -10 * Math.min(1, (start + edge - point) / edge);
  if (point > end - edge) return 10 * Math.min(1, (point - end + edge) / edge);
  return 0;
}

// Own only transient decorations. React owns the task nodes and their order.
export function useItemMotion(data: DetailData, onCancel: () => void) {
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const positions = useRef<Map<string, Snapshot> | null>(null);
  const animations = useRef(new Map<HTMLElement, Animation>());
  const landings = useRef(new Map<HTMLElement, { preview: HTMLElement; animation: Animation }>());
  const frame = useRef(0);
  const startedOnControl = useRef(false);
  const cancel = useRef(onCancel);
  cancel.current = onCancel;
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function capture(groups?: Group[]) {
    positions.current = null;
    if (reduced() || !root.current) return;
    let elements: HTMLElement[];
    if (data.view !== 'board') {
      // A backlog group can push later sprints down the same scroll area.
      elements = [...root.current.querySelectorAll<HTMLElement>(itemSelector)];
    } else if (groups) {
      elements = groups.flatMap(({ list, cards }) => (list ? visibleCards(list, cards) : []));
    } else {
      elements = [
        ...root.current.querySelectorAll<HTMLElement>('.tasks-kanban-column__list'),
      ].flatMap((list) =>
        visibleCards(list, [...list.querySelectorAll<HTMLElement>(itemSelector)]),
      );
    }
    const snapshot = new Map<string, Snapshot>();
    for (const node of elements) {
      const landing = landings.current.get(node);
      snapshot.set(node.dataset.workMotionItem!, {
        node,
        rect: (landing?.preview || node).getBoundingClientRect(),
        parent: landing ? null : node.parentElement,
      });
    }
    positions.current = snapshot;
  }
  function clone(source: HTMLElement, width = source.offsetWidth, height = source.offsetHeight) {
    const copy = source.cloneNode(true) as HTMLElement;
    copy.classList.remove('is-board-arriving', 'is-motion-landing', 'is-dragging');
    copy.removeAttribute('draggable');
    for (const node of [copy, ...copy.querySelectorAll('*')]) {
      for (const attribute of [...node.attributes])
        if (
          attribute.name === 'id' ||
          attribute.name === 'for' ||
          (attribute.name.startsWith('data-') && !attribute.name.startsWith('data-icon')) ||
          ['aria-controls', 'aria-labelledby', 'popovertarget', 'tabindex'].includes(attribute.name)
        )
          node.removeAttribute(attribute.name);
    }
    // A row moved to document.body still needs its list's container queries.
    let preview = copy;
    if (copy.classList.contains('work-issue-row--list')) {
      preview = document.createElement('div');
      preview.className = 'work-list-drag-preview';
      preview.append(copy);
    }
    preview.classList.add('work-board-drag-preview');
    preview.inert = true;
    preview.setAttribute('aria-hidden', 'true');
    preview.style.width = `${width}px`;
    preview.style.height = `${height}px`;
    return preview;
  }
  function clearLandings() {
    landings.current.forEach(({ animation, preview }, node) => {
      animation.cancel();
      preview.remove();
      node.classList.remove('is-motion-landing');
    });
    landings.current.clear();
  }
  function animateLayout() {
    const previous = positions.current;
    positions.current = null;
    if (!previous) return;
    for (const { node } of previous.values()) {
      animations.current.get(node)?.cancel();
      animations.current.delete(node);
    }
    clearLandings();
    if (reduced()) return;
    // Finish layout reads before the first animation or landing preview writes to the DOM.
    const layouts = [...previous].flatMap(([id, snapshot]) => {
      const node = snapshot.node.isConnected
        ? snapshot.node
        : root.current?.querySelector<HTMLElement>(`[data-work-motion-item="${id}"]`);
      if (!node) return [];
      const rect = node.getBoundingClientRect();
      if (!rect.width || !rect.height) return [];
      const width = node.offsetWidth,
        height = node.offsetHeight;
      return [{ node, rect, width, height, from: snapshot.rect, parent: snapshot.parent }];
    });
    layouts.forEach(({ node, rect, width, height, from, parent }) => {
      const scale = rect.width / width || 1;
      const x = (from.left - rect.left) / scale,
        y = (from.top - rect.top) / scale;
      if (Math.abs(x) < 1 && Math.abs(y) < 1) return;
      if (parent !== node.parentElement) {
        // A floating copy can cross scroll containers without being clipped by them.
        const preview = clone(node, width, height);
        preview.classList.add('work-item-landing-preview');
        preview.style.transform = `translate(${rect.left / scale}px, ${rect.top / scale}px)`;
        document.body.append(preview);
        node.classList.add('is-motion-landing');
        const animation = preview.animate(
          [
            {
              transform: `translate(${from.left / scale}px, ${from.top / scale}px)`,
              rotate: '1.25deg',
              scale: '1.02',
            },
            {
              transform: `translate(${rect.left / scale}px, ${rect.top / scale}px)`,
              rotate: '0deg',
              scale: '1',
            },
          ],
          { duration: 360, easing },
        );
        landings.current.set(node, { preview, animation });
        animation.onfinish = () => {
          preview.remove();
          node.classList.remove('is-motion-landing');
          landings.current.delete(node);
          if (node.isConnected)
            node.animate(
              [
                { boxShadow: '0 0 0 2px var(--system-accent)' },
                { boxShadow: '0 0 0 0 transparent' },
              ],
              { duration: 400, easing },
            );
        };
        return;
      }
      const animation = node.animate(
        [{ transform: `translate(${x}px, ${y}px)` }, { transform: 'translate(0, 0)' }],
        { duration: 320, easing },
      );
      animations.current.set(node, animation);
      animation.onfinish = () => {
        if (animations.current.get(node) === animation) animations.current.delete(node);
      };
    });
  }
  function hideSlot(current: Drag) {
    if (current.group?.slot) current.group.slot.style.display = '';
    else current.marker.remove();
  }
  function clearTarget(current: Drag, animate = true) {
    const group = current.group;
    if (!group) return;
    if (animate) capture([group]);
    hideSlot(current);
    group.column.classList.remove('is-drag-over', 'is-backlog-drop-target');
    current.group = null;
    current.index = -1;
    if (animate) animateLayout();
  }
  function clearDrag(animate = true) {
    const current = drag.current;
    if (!current) return;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    clearTarget(current, animate);
    current.layer.remove();
    current.source.classList.remove('is-dragging');
    drag.current = null;
  }
  function movePreview(current: Drag) {
    const x = Math.max(8, Math.min(current.x - current.offsetX, innerWidth - current.width - 8));
    const y = Math.max(8, Math.min(current.y - current.offsetY, innerHeight - current.height - 8));
    current.preview.style.transform = `translate3d(${x / current.scale}px, ${y / current.scale}px, 0)`;
  }
  function getGroup(current: Drag, column: HTMLElement): Group {
    if (current.group?.column === column) return current.group;
    const list = column.querySelector<HTMLElement>('.tasks-issue-list');
    const cards = [...(list?.querySelectorAll<HTMLElement>(itemSelector) || [])];
    const origin = cards.indexOf(current.source);
    if (origin >= 0) cards.splice(origin, 1);
    return {
      column,
      list,
      cards,
      origin,
      slot: list?.querySelector<HTMLElement>('.work-board-slot') || null,
    };
  }
  function insertion(current: Drag, group: Group, y: number) {
    if (current.group === group && current.index !== group.origin) {
      const marker = group.slot || current.marker;
      const bounds = marker.getBoundingClientRect();
      if (bounds.height && y >= bounds.top && y <= bounds.bottom) return current.index;
    }
    return firstCard(group.cards, y);
  }
  function positionTarget(current: Drag, group: Group) {
    const index = insertion(current, group, current.y);
    const old = current.group;
    if (old === group && current.index === index) return;
    const { column, list, slot, cards, origin } = group;
    const before = cards[index];
    const changed = old !== group;
    capture(changed && old ? [old, group] : [group]);
    if (changed) {
      clearTarget(current, false);
      column.classList.add(data.view === 'board' ? 'is-drag-over' : 'is-backlog-drop-target');
    }
    current.group = group;
    current.index = index;
    if (!list || index === origin) hideSlot(current);
    else if (slot) {
      // Changing flex order avoids re-inserting a node and re-styling the whole board.
      slot.style.order = before?.style.order || '0';
      slot.style.height = current.marker.style.height;
      slot.style.display = 'block';
    } else {
      list.insertBefore(
        current.marker,
        before || list.querySelector('.app-load-more, .work-backlog-create, .work-board-create'),
      );
    }
    animateLayout();
  }
  function schedule() {
    if (drag.current && !frame.current) frame.current = requestAnimationFrame(tick);
  }
  function tick(time: number) {
    frame.current = 0;
    const current = drag.current;
    if (!current) return;
    const hit = document.elementFromPoint(current.x, current.y);
    const inside = hit && root.current?.contains(hit) ? hit : null;
    const column = inside?.closest<HTMLElement>('[data-work-drop-group]');
    const board = inside?.closest<HTMLElement>('.tasks-kanban-board');
    const group =
      column && !column.classList.contains('is-drop-unavailable')
        ? getGroup(current, column)
        : null;
    const pane =
      data.view === 'backlog'
        ? root.current
        : (group?.list ?? column?.querySelector<HTMLElement>('.tasks-issue-list'));
    const vertical = pane?.getBoundingClientRect();
    const horizontal = board?.getBoundingClientRect();
    const dt = current.lastFrame ? Math.min(2, (time - current.lastFrame) / (1000 / 60)) : 1;
    current.lastFrame = time;
    const dy = vertical ? scrollStep(current.y, vertical.top, vertical.bottom) * dt : 0;
    const dx = horizontal ? scrollStep(current.x, horizontal.left, horizontal.right) * dt : 0;
    if (group) positionTarget(current, group);
    else clearTarget(current);
    movePreview(current);
    if (pane && dy && column) {
      const top = pane.scrollTop;
      pane.scrollTop += dy;
      if (pane.scrollTop !== top) schedule();
    }
    if (board && dx) {
      const left = board.scrollLeft;
      board.scrollLeft += dx;
      if (board.scrollLeft !== left) schedule();
    }
  }
  function target(event?: DragEvent) {
    const current = drag.current;
    if (!current) return null;
    // A native drop can arrive between two frames. Resolve it without moving the slot.
    const column = event
      ? (event.target as Element).closest<HTMLElement>('[data-work-drop-group]')
      : current.group?.column;
    if (
      !column ||
      !root.current?.contains(column) ||
      column.classList.contains('is-drop-unavailable')
    )
      return null;
    const group = getGroup(current, column);
    const index = event ? insertion(current, group, event.clientY) : current.index;
    const before = group.cards[index],
      after = group.cards[index - 1];
    return {
      group: column.dataset.workDropGroup!,
      before: before ? Number(before.dataset.workMotionItem) : null,
      after: after ? Number(after.dataset.workMotionItem) : null,
    };
  }
  function start(event: DragEvent) {
    const source = event.currentTarget as HTMLElement;
    if (startedOnControl.current) {
      event.preventDefault();
      return false;
    }
    clearDrag(false);
    const rect = source.getBoundingClientRect();
    const preview = clone(source);
    const image = document.createElement('canvas');
    image.width = image.height = 1;
    image.className = 'work-board-native-drag-image';
    // Removing two consecutive body children can invalidate styles on the entire page.
    const layer = document.createElement('div');
    layer.style.display = 'contents';
    layer.append(preview, image);
    const marker = document.createElement('div');
    marker.className = 'work-item-drop-slot';
    marker.style.height = `${source.offsetHeight}px`;
    marker.setAttribute('aria-hidden', 'true');
    drag.current = {
      source,
      preview,
      layer,
      marker,
      group: null,
      width: rect.width,
      height: rect.height,
      lastFrame: 0,
      index: -1,
      x: event.clientX,
      y: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      scale: rect.width / source.offsetWidth || 1,
    };
    movePreview(drag.current);
    document.body.append(layer);
    event.dataTransfer.setDragImage(image, 0, 0);
    // Changing the source before the native snapshot can cancel the browser's drag.
    frame.current = requestAnimationFrame((time) => {
      source.classList.add('is-dragging');
      tick(time);
    });
    return true;
  }
  function pointerDown(event: PointerEvent) {
    // Native dragstart targets the draggable article, even when pressed on its button.
    startedOnControl.current = !!(event.target as Element).closest(
      'button, input, select, textarea, [role="menu"]',
    );
  }
  function over(event: DragEvent) {
    const current = drag.current;
    if (!current) return;
    const column = (event.target as Element).closest<HTMLElement>('[data-work-drop-group]');
    if (!column || !root.current?.contains(column)) return;
    move(event.clientX, event.clientY);
    if (column.classList.contains('is-drop-unavailable')) {
      event.dataTransfer.dropEffect = 'none';
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }
  function move(x: number, y: number) {
    const current = drag.current;
    if (!current || (current.x === x && current.y === y)) return;
    current.x = x;
    current.y = y;
    schedule();
  }
  function prepareDrop() {
    const current = drag.current;
    capture();
    if (current && positions.current) {
      positions.current.set(current.source.dataset.workMotionItem!, {
        node: current.source,
        rect: current.preview.getBoundingClientRect(),
        parent: null,
      });
    }
    clearDrag(false);
  }
  useLayoutEffect(() => {
    root.current
      ?.querySelectorAll<HTMLElement>(`${itemSelector} a, ${itemSelector} img`)
      .forEach((node) => {
        if (node.draggable) node.draggable = false;
      });
    animateLayout();
  }, [data]);
  useEffect(() => {
    const onDragOver = (event: globalThis.DragEvent) => {
      if (event.clientX || event.clientY) move(event.clientX, event.clientY);
    };
    const end = () => {
      if (drag.current) {
        clearDrag();
        cancel.current();
      }
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') end();
    };
    document.addEventListener('dragover', onDragOver);
    document.addEventListener('scroll', schedule, { capture: true, passive: true });
    window.addEventListener('resize', schedule);
    document.addEventListener('dragend', end);
    document.addEventListener('keydown', key);
    window.addEventListener('blur', end);
    return () => {
      clearDrag(false);
      animations.current.forEach((animation) => animation.cancel());
      clearLandings();
      document.removeEventListener('dragover', onDragOver);
      document.removeEventListener('scroll', schedule, { capture: true });
      window.removeEventListener('resize', schedule);
      document.removeEventListener('dragend', end);
      document.removeEventListener('keydown', key);
      window.removeEventListener('blur', end);
    };
  }, []);
  return {
    root,
    start,
    over,
    pointerDown,
    clearDrag,
    capture,
    prepareDrop,
    target,
  };
}
