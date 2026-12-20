// Only the view's vertical scroll areas count. Menus, dialogs and the tab strip
// can scroll independently of the content.
const viewports = [
  '.work-content',
  '.tasks-kanban-column__list',
  '.work-timeline-viewport',
  '.work-report-scroll',
  '.tasks-tag-sheet',
  '.documents-table-scroll',
  '.documents-grid-scroll',
].join(',');
const collapseAt = 32;

export function watchSpaceBanner(titlebar: HTMLElement, onChange: (compact: boolean) => void) {
  const page = titlebar.closest<HTMLElement>('.tasks-workspace, .documents-page');
  if (!page) return;

  function canCollapse(pane: HTMLElement) {
    if (pane.scrollTop < collapseAt) return false;
    // Keep some scroll range after the header shrinks. Otherwise a short
    // list would immediately snap back to the top and reopen the banner.
    const compactHeight = parseFloat(
      getComputedStyle(titlebar).getPropertyValue('--page-header-tab-height'),
    );
    const heightSaved = titlebar.offsetHeight - compactHeight;
    return pane.scrollHeight - pane.clientHeight > heightSaved + 1;
  }

  const panes = () => [...page.querySelectorAll<HTMLElement>(viewports)];
  let active = panes().find(canCollapse);
  const resize = new ResizeObserver(checkTop);

  // A column can also disappear when filtering or folding a group.
  function checkTop() {
    if (active?.isConnected && active.scrollTop > 0) return;
    resize.disconnect();
    active = panes().find((pane) => pane.scrollTop > 0);
    if (active) resize.observe(active);
    else onChange(false);
  }

  function onScroll(event: Event) {
    const pane = event.target as HTMLElement;
    if (!pane.matches(viewports)) return;
    if (active) {
      if (pane === active) checkTop();
    } else if (canCollapse(pane)) {
      active = pane;
      resize.observe(active);
      onChange(true);
    }
  }

  if (active) resize.observe(active);
  onChange(!!active);
  page.addEventListener('scroll', onScroll, { capture: true, passive: true });
  return () => {
    page.removeEventListener('scroll', onScroll, true);
    resize.disconnect();
  };
}
