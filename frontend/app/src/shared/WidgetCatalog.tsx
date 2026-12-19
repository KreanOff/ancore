import { t, locale } from './i18n';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { RightSidebarContent } from './RightSidebarContent';

export interface WidgetCatalogItem {
  id: string;
  label: string;
  icon?: string;
  description: string;
  preview: ReactNode;
  added?: boolean;
  previewWidth?: number;
  previewHeight?: number;
  previewCaption?: string;
}

const normalize = (value: string) =>
  value
    .toLocaleLowerCase(locale)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l');

function WidgetPreview({ item }: { item: WidgetCatalogItem }) {
  const viewport = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  const width = item.previewWidth ?? 560;
  const height = item.previewHeight ?? 420;
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    // Real widget controls are decorative in the catalog, including tab stops.
    element.inert = true;
    const measure = () =>
      setScale(Math.min(element.clientWidth / width, element.clientHeight / height));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [width, height]);
  return (
    <figure className="widget-catalog-preview">
      <div className="widget-catalog-preview-viewport" ref={viewport} aria-hidden="true">
        <div
          className="widget-catalog-preview-canvas work-summary"
          style={{ width, height, transform: `translate(-50%, -50%) scale(${scale})` }}
        >
          {item.preview}
        </div>
      </div>
      <figcaption>{item.previewCaption || t('Podgląd widżetu')}</figcaption>
    </figure>
  );
}

export default function WidgetCatalog({
  items,
  onAdd,
  onClose,
  disabled = false,
  limitMessage = '',
}: {
  items: WidgetCatalogItem[];
  onAdd: (id: string) => string | void;
  onClose?: () => void;
  disabled?: boolean;
  limitMessage?: string;
}) {
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [expanded, setExpanded] = useState<string>();
  const search = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const title = t('Dodaj gadżet');
  const sidebar = !onClose;
  const term = normalize(query.trim());
  const entries = items.filter((item) =>
    normalize(`${item.label} ${item.description}`).includes(term),
  );

  function filter(value: string) {
    setQuery(value);
    setExpanded(undefined);
    setNotice('');
  }

  function addButton(item: WidgetCatalogItem) {
    const label = `${item.added ? t('Dodano') : t('Dodaj')}: ${item.label}`;
    const style = sidebar ? 'tasks-icon-button widget-catalog-add' : 'tasks-filter-button';
    return (
      <button
        type="button"
        className={`${style} app-action-pill${item.added ? '' : ' app-action-primary'}`}
        disabled={disabled || item.added || !!limitMessage}
        aria-label={label}
        title={sidebar ? label : undefined}
        onClick={() =>
          setNotice(onAdd(item.id) ?? t('Dodano gadżet: {label}.', { label: item.label }))
        }
      >
        <Icon name={item.added ? 'check' : 'plus'} />
        {sidebar ? null : item.added ? t('Dodano') : t('Dodaj')}
      </button>
    );
  }

  const content = (
    <div className={sidebar ? 'widget-catalog-body' : 'tasks-modal__body widget-catalog-body'}>
      <label className="tasks-search-field widget-catalog-search">
        <Icon name="search" />
        <input
          ref={search}
          type="search"
          placeholder={t('Szukaj gadżetu…')}
          aria-label={t('Szukaj gadżetu')}
          value={query}
          onChange={(event) => filter(event.target.value)}
        />
      </label>
      {limitMessage ? (
        <p className="widget-catalog-limit" role="status">
          {limitMessage}
        </p>
      ) : null}
      {entries.length ? (
        <ul className="widget-catalog-list" aria-label={t('Dostępne gadżety')}>
          {entries.map((item) => {
            if (!sidebar)
              return (
                <li className="widget-catalog-item" key={item.id}>
                  <WidgetPreview item={item} />
                  <div className="widget-catalog-copy">
                    <h3>{item.label}</h3>
                    <p>{item.description}</p>
                    {addButton(item)}
                  </div>
                </li>
              );
            const open = expanded === item.id;
            const previewId = `${titleId}-preview-${item.id}`;
            return (
              <li className={`widget-catalog-row pulpit-gadget--${item.id}`} key={item.id}>
                <span className="pulpit-gadget-icon" aria-hidden="true">
                  <Icon name={item.icon ?? 'layout-dashboard'} />
                </span>
                <h3>{item.label}</h3>
                {addButton(item)}
                <p className="widget-catalog-row-description">{item.description}</p>
                <button
                  type="button"
                  className="widget-catalog-preview-toggle"
                  aria-label={t('Podgląd: {label}', { label: item.label })}
                  aria-expanded={open}
                  aria-controls={previewId}
                  onClick={() => setExpanded(open ? undefined : item.id)}
                >
                  {t('Podgląd')} <Icon name="chevron-down" />
                </button>
                <div id={previewId} className="widget-catalog-row-preview" hidden={!open}>
                  {open ? <WidgetPreview item={item} /> : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="widget-catalog-empty">
          <p role="status">{t('Brak pasujących gadżetów.')}</p>
          {sidebar && query ? (
            <button
              type="button"
              className="tasks-filter-button"
              onClick={() => {
                filter('');
                search.current?.focus();
              }}
            >
              {t('Wyczyść wyszukiwanie')}
            </button>
          ) : null}
        </div>
      )}
      <span
        className={sidebar && notice ? 'widget-catalog-feedback' : 'u-sr-only'}
        role="status"
        aria-live="polite"
      >
        {notice}
      </span>
    </div>
  );
  return onClose ? (
    <Modal
      title={title}
      size="compact"
      className="widget-catalog-modal"
      dialogClassName="widget-catalog-dialog"
      onClose={onClose}
    >
      {content}
    </Modal>
  ) : (
    <RightSidebarContent>
      <section className="widget-catalog-sidebar" aria-labelledby={titleId}>
        <h2 id={titleId}>{title}</h2>
        {content}
      </section>
    </RightSidebarContent>
  );
}
