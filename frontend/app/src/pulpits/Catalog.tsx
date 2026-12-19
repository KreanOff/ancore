import { t } from '../shared/i18n';
import WidgetCatalog from '../shared/WidgetCatalog';
import GadgetCard from './Gadget';
import type { DetailData, GadgetValues } from './types';

// Catalog samples use the real gadget renderer, with explicit example values.
const samples: Partial<Record<string, GadgetValues>> = {
  progress: {
    count: 20,
    closed_count: 8,
    percent: 40,
    statuses: [
      { key: 'new', label: t('Nowe'), count: 6 },
      { key: 'in_progress', label: t('Realizowane'), count: 4 },
      { key: 'resolved', label: t('Rozwiązane'), count: 2 },
      { key: 'closed', label: t('Zamknięte'), count: 8 },
      { key: 'reopened', label: t('Ponownie otwarte'), count: 0 },
    ],
  },
  upcoming: {
    items: [
      {
        key: '12',
        title: t('Przejrzeć uwagi do projektu'),
        space: t('Projekt'),
        due: '2026-12-02',
        url: '#12',
      },
      {
        key: '8',
        title: t('Przygotować plan spotkania'),
        space: t('Zespół'),
        due: '2026-12-04',
        url: '#8',
      },
    ],
  },
  overdue: {
    items: [
      {
        key: '3',
        title: t('Uzupełnić dokumentację'),
        space: t('Projekt'),
        due: '2026-11-25',
        url: '#3',
      },
      {
        key: '7',
        title: t('Sprawdzić wyniki testów'),
        space: t('Zespół'),
        due: '2026-11-27',
        url: '#7',
      },
    ],
  },
  priorities: {
    priorities: [
      { key: 'urgent', label: t('Pilny'), count: 1 },
      { key: 'high', label: t('Wysoki'), count: 3 },
      { key: 'medium', label: t('Średni'), count: 4 },
      { key: 'low', label: t('Niski'), count: 2 },
      { key: 'none', label: t('Brak priorytetu'), count: 2 },
    ],
  },
};

export default function Catalog({
  data,
  busy,
  count,
  add,
}: {
  data: DetailData;
  busy: boolean;
  count: number;
  add: (kind: string) => string;
}) {
  return (
    <WidgetCatalog
      items={data.gadget_catalog.map((entry) => ({
        id: entry.kind,
        label: entry.name,
        icon: entry.icon,
        description: entry.description,
        previewWidth: 480,
        previewHeight: 420,
        previewCaption: t('Przykładowe dane'),
        preview: (
          <div className="dashboard-overview pulpits-page">
            <GadgetCard
              data={{
                ...(entry.sample ?? samples[entry.kind]),
                id: 0,
                kind: entry.kind,
                label: entry.name,
                icon: entry.icon,
                edit_url: '',
                delete_url: '',
                unavailable: false,
                caption: t('Zadania we wszystkich przestrzeniach Workspace'),
                empty: entry.empty,
                unit: entry.unit,
              }}
            />
          </div>
        ),
      }))}
      onAdd={add}
      disabled={busy}
      limitMessage={
        count >= data.max_gadgets
          ? t('Osiągnięto limit {max} gadżetów. Usuń jeden, aby dodać kolejny.', {
              max: data.max_gadgets,
            })
          : ''
      }
    />
  );
}
