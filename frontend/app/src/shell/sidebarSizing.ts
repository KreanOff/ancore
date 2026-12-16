export const RIGHT_SIDEBAR_MIN = 240;
export const RIGHT_SIDEBAR_MAX = 520;
export const RIGHT_SIDEBAR_STORAGE = 'ancoreRightSidebarWidth';

export function savedRightSidebarWidth(value: unknown): number | null {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= RIGHT_SIDEBAR_MIN &&
    value <= RIGHT_SIDEBAR_MAX
    ? value
    : null;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function rightSidebarSizing({
  viewport,
  scale,
  gap,
  rightPreference,
  rightDefault,
  rightVisible,
}: {
  viewport: number;
  scale: number;
  gap: number;
  rightPreference: number | null;
  rightDefault: number;
  rightVisible: boolean;
}) {
  // Keep the content at least 360px wide between the outer gaps and the panel divider.
  const available = Math.floor(viewport / scale - 3 * gap - 360);
  const max = rightVisible
    ? clamp(available, RIGHT_SIDEBAR_MIN, RIGHT_SIDEBAR_MAX)
    : RIGHT_SIDEBAR_MAX;
  return { width: clamp(rightPreference ?? rightDefault, RIGHT_SIDEBAR_MIN, max), max };
}

export function rightSidebarDragWidth(
  startWidth: number,
  startX: number,
  clientX: number,
  scale: number,
  max: number,
) {
  return clamp(startWidth + (startX - clientX) / scale, RIGHT_SIDEBAR_MIN, max);
}
