import { t } from '../shared/i18n';
import { ToolbarChoiceFilter } from '../shared/DirectoryToolbar';
import { ToolbarChoiceSort } from '../shared/ToolbarQueryPanel';

type Choice = readonly [value: string, label: string];
type Options = {
  label: string;
  choices: readonly Choice[];
  value: string;
  onChange: (value: string) => void;
};

export function DirectoryControls({ filter, sort }: { filter: Options; sort: Options }) {
  return (
    <>
      <ToolbarChoiceFilter
        label={filter.label}
        field={filter.label}
        value={filter.value}
        options={filter.choices.map(([value, label]) => ({ value, label }))}
        onChange={filter.onChange}
      />
      <ToolbarChoiceSort
        label={sort.label}
        value={sort.value}
        options={sort.choices.map(([value, label]) => ({ value, label }))}
        onChange={sort.onChange}
        defaultValue={sort.choices[0]?.[0]}
      />
    </>
  );
}

export const nameSortChoices = [
  ['', t('Kolejność domyślna')],
  ['name', t('Nazwa A-Z')],
  ['-name', t('Nazwa Z-A')],
] as const;
