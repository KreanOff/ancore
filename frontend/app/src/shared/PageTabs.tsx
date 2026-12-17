import { type HTMLAttributes, useLayoutEffect, useRef } from 'react';

export function PageTabs({
  label,
  children,
  className = '',
  ...props
}: HTMLAttributes<HTMLElement> & { label: string }) {
  const tabs = useRef<HTMLElement>(null);
  const lastActive = useRef<Element | null>(null);
  const observer = useRef<ResizeObserver>();
  useLayoutEffect(() => {
    const nav = tabs.current!;
    const active = nav.querySelector<HTMLElement>(
      '[aria-current="page"], [aria-selected="true"], [aria-pressed="true"]',
    );
    if (active === lastActive.current && observer.current) return;
    lastActive.current = active;
    observer.current?.disconnect();
    // Scroll only this strip. A page-level scrollIntoView also moves the surrounding panels.
    function reveal() {
      if (!active || !nav.clientWidth) return;
      const inset = parseFloat(getComputedStyle(nav).paddingInlineStart) || 0;
      const left = Math.max(0, active.offsetLeft - inset);
      const right = active.offsetLeft + active.offsetWidth + inset;
      if (left < nav.scrollLeft) nav.scrollLeft = left;
      else if (right > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = right - nav.clientWidth;
    }
    observer.current = new ResizeObserver(reveal);
    observer.current.observe(nav);
    if (active) observer.current.observe(active);
    reveal();
  });
  useLayoutEffect(
    () => () => {
      observer.current?.disconnect();
      observer.current = undefined;
    },
    [],
  );
  return (
    <nav
      {...props}
      ref={tabs}
      className={`notifications-tabs work-tabs app-page-tabs ${className}`}
      aria-label={label}
    >
      {children}
    </nav>
  );
}
