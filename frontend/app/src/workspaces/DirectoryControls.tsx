import { ToolbarChoiceFilter, ToolbarSort } from '../shared/DirectoryToolbar';

type Choice = readonly [value: string, label: string];
type Options = {
  label: string;
  choices: readonly Choice[];
  value: string;
  onChange: (value: string) => void;
};

function choices(options: Options, close: () => void) {
  return options.choices.map(([value, label]) => (
    <button
      key={value}
      type="button"
      role="menuitemradio"
      aria-checked={options.value === value}
      className={options.value === value ? 'is-active' : undefined}
      onClick={() => {
        close();
        options.onChange(value);
      }}
    >
      {label}
    </button>
  ));
}

export function DirectoryControls({ filter, sort }: { filter: Options; sort: Options }) {
  return (
    <>
      <ToolbarChoiceFilter
        label={filter.label}
        value={filter.value}
        options={filter.choices.map(([value, label]) => ({ value, label }))}
        onChange={filter.onChange}
      />
      <ToolbarSort
        label={sort.label}
        current={sort.choices.find(([value]) => value === sort.value)?.[1] || ''}
        searchable={false}
        menuClass="tasks-sort-menu"
      >
        {(close) => choices(sort, close)}
      </ToolbarSort>
    </>
  );
}

export const nameSortChoices = [
  ['', 'Kolejność domyślna'],
  ['name', 'Nazwa A-Z'],
  ['-name', 'Nazwa Z-A'],
] as const;
