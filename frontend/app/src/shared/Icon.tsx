import type { CSSProperties } from 'react';

// Keep the SVG in the template's position so direct-child CSS still applies.
export function Icon({
  name,
  className,
  style,
}: {
  name: string;
  className?: string;
  style?: CSSProperties;
}) {
  const icons = globalThis.window?.AncoreIcons;
  const symbol = icons?.safeName(name);
  return (
    <svg
      className={`ancore-icon ${className || ''}`}
      style={style}
      data-icon={symbol}
      data-icon-source={symbol}
      viewBox="0 0 24 24"
      width="24"
      height="24"
      aria-hidden="true"
      focusable="false"
    >
      {icons && <use href={`${icons.sprite}#${symbol}`} fill="currentColor" stroke="none" />}
    </svg>
  );
}
