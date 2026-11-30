// The Library's menu (docs/site.md#gallery "Filters", docs/styling.md#accessibility): the Type
// dropdown, Sources, and the active type's filters, flat and always in view, each in its control:
// chips, checkboxes, a two-grip range slider, a single max-level input, a toggle switch, or a
// searchable checkbox dropdown. The menu's shape comes from lib/gallery/menu.ts.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { FilterDef } from '../../lib/gallery/config.ts';
import type { FilterValue } from '../../lib/gallery/state.ts';
import { HOMEBREW_LABEL, OFFICIAL_LABEL, SOURCES_LABEL, type FilterNode, type LibraryMenu, type TypeOption, type ValueNode } from '../../lib/gallery/menu.ts';
import { parseNumber } from '../../lib/gallery/values.ts';
import { formatValue } from '../../lib/format.ts';
import DieIcon from '../../icons/Die.tsx';
import { Checkbox, Chip, MultiSelect, RangeSlider, Toggle } from '../shared/Controls.tsx';

export const idFor = (path: string) => `filter-${path.replace(/[^a-z0-9-]/gi, '-')}`;

/** The Type dropdown: one type at a time, each option with its count ("Spells (4)"). */
export function TypeSelect({ types, onChange }: { types: TypeOption[]; onChange: (key: string) => void }) {
  return (
    <div class="menu__type">
      <label for="gallery-type">Type</label>
      <select id="gallery-type" value={types.find((t) => t.selected)?.key} onChange={(e) => onChange((e.currentTarget as HTMLSelectElement).value)}>
        {types.map((t) => (
          <option key={t.key} value={t.key}>
            {t.label} ({t.count})
          </option>
        ))}
      </select>
    </div>
  );
}

export interface MenuProps {
  menu: LibraryMenu;
  filters: Map<string, FilterValue>;
  /** Sets an enum filter's values; Official and Homebrew set the author filter's. */
  onEnum: (path: string, values: string[]) => void;
  onRange: (path: string, min: number | undefined, max: number | undefined) => void;
}

const selectedOf = (filters: Map<string, FilterValue>, path: string) => {
  const value = filters.get(path);
  return value?.kind === 'enum' ? value.values : [];
};

const flip = (values: string[], key: string) => (values.includes(key) ? values.filter((v) => v !== key) : [...values, key]);

function Count({ n }: { n: number }) {
  return (
    <span class="menu__count">
      ({n}
      <span class="visually-hidden"> {n === 1 ? 'entry' : 'entries'}</span>)
    </span>
  );
}

/** Sources, then the type's filters. */
export function Menu({ menu, filters, onEnum, onRange }: MenuProps) {
  const { official, homebrew } = menu.sources;
  const authors = selectedOf(filters, 'author');
  return (
    <>
      <section class="menu__sources" aria-labelledby="menu-sources">
        <h2 id="menu-sources" class="menu__heading">
          {SOURCES_LABEL}
        </h2>
        <ul class="menu__values">
          <li class="menu__value">
            <Checkbox id="filter-sources-official" checked={official.selected} onChange={() => onEnum('author', flip(authors, official.key))}>
              {OFFICIAL_LABEL} <Count n={official.count} />
            </Checkbox>
          </li>
          {homebrew && (
            <li class="menu__value">
              <Checkbox id="filter-sources-homebrew" checked={homebrew.value.selected} onChange={() => onEnum('author', flip(authors, homebrew.value.key))}>
                {HOMEBREW_LABEL} <Count n={homebrew.value.count} />
              </Checkbox>
            </li>
          )}
        </ul>
        {homebrew && homebrew.filters.length > 0 && (
          <div class="menu__source-dropdowns">
            {homebrew.filters.map((node) => {
              if (node.kind !== 'combobox') return null;
              const path = node.def.path;
              const selected = selectedOf(filters, path);
              return (
                <MultiSelect
                  key={path}
                  id={idFor(path)}
                  label={node.def.label}
                  options={node.values}
                  inline
                  onToggle={(key) => onEnum(path, flip(selected, key))}
                />
              );
            })}
          </div>
        )}
      </section>
      {menu.filters.map((node) => (
        <Filter key={node.def.path} node={node} filters={filters} onEnum={onEnum} onRange={onRange} />
      ))}
    </>
  );
}

interface FilterProps {
  node: FilterNode;
  filters: Map<string, FilterValue>;
  onEnum: MenuProps['onEnum'];
  onRange: MenuProps['onRange'];
}

/** One filter, labeled, with its values in view. */
function Filter({ node, filters, onEnum, onRange }: FilterProps) {
  const path = node.def.path;
  const id = idFor(path);
  const selected = selectedOf(filters, path);
  const toggle = (key: string) => onEnum(path, flip(selected, key));
  const active = filters.get(path) !== undefined || undefined;
  if (node.kind === 'toggle') {
    return (
      <div class="menu__filter menu__filter--toggle" data-active={active}>
        <Toggle checked={node.value.selected} onChange={() => toggle(node.value.key)}>
          {node.value.label} <Count n={node.value.count} />
        </Toggle>
      </div>
    );
  }
  if (node.kind === 'max') {
    return <MaxInput id={id} def={node.def} value={filters.get(path)} onChange={(max) => onRange(path, undefined, max)} />;
  }
  if (node.kind === 'combobox') {
    const chosen = node.values.filter((v) => v.selected);
    return (
      <div class="menu__filter menu__filter--combobox" data-active={chosen.length > 0 || undefined}>
        <MultiSelect id={id} label={node.def.label} options={node.values} onToggle={toggle} />
        {chosen.length > 0 && (
          <ul class="menu__chips" aria-label={`${node.def.label} chosen`}>
            {chosen.map((v) => (
              <li key={v.key}>
                <Chip pressed onChange={() => onEnum(path, selected.filter((k) => k !== v.key))}>
                  {v.label} <Count n={v.count} />
                  <span aria-hidden="true"> ×</span>
                </Chip>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }
  return (
    <fieldset class={`menu__filter menu__filter--${node.kind}`} data-active={active}>
      <legend class="menu__label">{node.def.label}</legend>
      {node.kind === 'range' && (
        <RangeSlider
          id={id}
          label={node.def.label}
          stops={node.stops}
          min={filters.get(path)?.kind === 'range' ? (filters.get(path) as { kind: 'range'; min?: number }).min : undefined}
          max={filters.get(path)?.kind === 'range' ? (filters.get(path) as { kind: 'range'; max?: number }).max : undefined}
          format={(n) => formatValue(n, node.def.format)}
          onChange={(min, max) => onRange(path, min, max)}
        />
      )}
      {node.kind === 'chips' && (
        <ul class={['menu__chips', node.def.columns === 2 && 'menu__chips--cols-2'].filter(Boolean).join(' ')}>
          {node.values.map((value) => {
            const isDie = node.def.vocabulary === 'hitDie';
            return (
              <li key={value.key}>
                <Chip
                  pressed={value.selected}
                  class={isDie ? 'chip--die' : undefined}
                  rarity={node.def.vocabulary === 'rarity' ? value.key : undefined}
                  school={node.def.vocabulary === 'school' ? value.key : undefined}
                  title={isDie ? value.label : undefined}
                  onChange={() => toggle(value.key)}
                >
                  {isDie ? (
                    <>
                      <DieIcon die={value.key} />
                      <span class="visually-hidden">{value.label}</span>
                    </>
                  ) : (
                    value.label
                  )}{' '}
                  <Count n={value.count} />
                </Chip>
              </li>
            );
          })}
        </ul>
      )}
      {node.kind === 'checkboxes' && <Values id={id} values={node.values} onToggle={toggle} />}
    </fieldset>
  );
}

/** A vertical list of checkboxes, one non-wrapping line per entry. */
function Values({ id, values, onToggle }: { id: string; values: ValueNode[]; onToggle: (key: string) => void }) {
  return (
    <ul class="menu__values">
      {values.map((value) => (
        <li key={value.key} class="menu__value menu__value--single-line">
          <Checkbox id={`${id}-${value.key.replace(/[^a-z0-9-]/gi, '-')}`} checked={value.selected} onChange={() => onToggle(value.key)}>
            <span class="menu__value-text">{value.label}</span> <Count n={value.count} />
          </Checkbox>
          {value.children.length > 0 && <Values id={`${id}-${value.key}`} values={value.children} onToggle={onToggle} />}
        </li>
      ))}
    </ul>
  );
}

/**
 * A single max-value input (e.g. Feats → Level), filtering for entries available at or below the
 * entered number (including entries with no prerequisite).
 */
function MaxInput({
  id,
  def,
  value,
  onChange,
}: {
  id: string;
  def: FilterDef;
  value: FilterValue | undefined;
  onChange: (max: number | undefined) => void;
}) {
  const current = value?.kind === 'range' ? value.max : undefined;
  const show = (n: number | undefined) => (n === undefined ? '' : formatValue(n, def.format));
  const [text, setText] = useState(show(current));
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (input.current !== document.activeElement) setText(show(current));
  }, [current]);
  return (
    <div class="menu__filter menu__filter--max" data-active={current !== undefined || undefined}>
      <label class="menu__label" for={id}>
        {def.label}
      </label>
      <input
        ref={input}
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        max={20}
        placeholder="Any"
        value={text}
        onInput={(e) => {
          const next = (e.currentTarget as HTMLInputElement).value;
          setText(next);
          const n = parseNumber(next);
          if (n !== undefined || next.trim() === '') onChange(n);
        }}
        onBlur={() => setText(show(current))}
      />
    </div>
  );
}
