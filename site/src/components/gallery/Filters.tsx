// The toolbar's filter buttons (docs/site/gallery.md#gallery "Filters"): Source, then the type's registry
// `filters`. A toggle filter is a pressed button in the toolbar itself; every other opens a non-modal
// popover under its button holding its control: chips, checkboxes (with Find above more than eight),
// a combobox's checkboxes (always with Find), a range's Min and Max with its presets, or the Sources
// controls. The values and counts come from lib/gallery/menu.ts.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { FilterDef } from '#site/lib/gallery/config.ts';
import type { FilterValue } from '#site/lib/gallery/state.ts';
import { HOMEBREW_LABEL, OFFICIAL_LABEL, type FilterNode, type LibraryMenu, type TypeOption, type ValueNode } from '#site/lib/gallery/menu.ts';
import { numberLabel, presetText, rangeText, schoolGlyph } from '#site/lib/gallery/list.ts';
import { parseNumber } from '#site/lib/gallery/values.ts';
import Count from '../shared/Count.tsx';
import { formatValue } from '#lib/format.ts';
import ChevronDownIcon from '#site/icons/ChevronDown.tsx';
import SortIcon from '#site/icons/Sort.tsx';
import SearchField from '../shared/SearchField.tsx';
import { fold } from '#lib/text.ts';
import { Checkbox, Chip, Radio, PressButton, SegmentedControl } from '../shared/Controls.tsx';
import Popover from '../shared/Popover.tsx';

/** The Type control, off a type's page (the style guide's gallery): a popover button naming the current type, holding one radio per type, each with its count ("Spells (4)"). */
export function TypeSelect({ types, onChange }: { types: TypeOption[]; onChange: (key: string) => void }) {
  const current = types.find((t) => t.selected);
  const trigger = (
    <>
      Type
      {current && <span class="filter-button__range">{current.label}</span>}
      <ChevronDownIcon />
    </>
  );
  return (
    <Popover id="gallery-type" label="Type" class="filter" panelClass="scroll-cue-block" buttonClass="filter-button" trigger={trigger}>
      <ul class="menu__values" role="radiogroup" aria-label="Type">
        {types.map((t) => (
          <li key={t.key} class="menu__value">
            <Radio id={`gallery-type-${t.key.replace(/[^a-z0-9-]/gi, '-')}`} name="gallery-type" checked={t.selected} onChange={() => onChange(t.key)}>
              {t.label} <EntryCount n={t.count} />
            </Radio>
          </li>
        ))}
      </ul>
    </Popover>
  );
}

/** The Sort control: a popover button naming the current sort, holding one radio per choice. */
export function SortMenu({ choices, value, onChange }: { choices: { path: string; label: string }[]; value: string; onChange: (path: string) => void }) {
  const current = choices.find((c) => c.path === value);
  const trigger = (
    <>
      <SortIcon />
      <span class="toolbar__sort-label">
        Sort{current && <> <span class="filter-button__range">{current.label}</span></>}
      </span>
      <ChevronDownIcon />
    </>
  );
  return (
    <Popover id="gallery-sort" label="Sort by" class="filter" panelClass="scroll-cue-block" buttonClass="filter-button" trigger={trigger}>
      <ul class="menu__values" role="radiogroup" aria-label="Sort by">
        {choices.map((c) => (
          <li key={c.path} class="menu__value">
            <Radio id={`gallery-sort-${c.path.replace(/[^a-z0-9-]/gi, '-')}`} name="gallery-sort" checked={c.path === value} onChange={() => onChange(c.path)}>
              {c.label}
            </Radio>
          </li>
        ))}
      </ul>
    </Popover>
  );
}

export const idFor = (path: string) => `filter-${path.replace(/[^a-z0-9-]/gi, '-')}`;

/** Checkboxes show a Find field above more values than this; a combobox always does. */
export const FIND_AFTER = 8;

const selectedOf = (filters: Map<string, FilterValue>, path: string) => {
  const value = filters.get(path);
  return value?.kind === 'enum' ? value.values : [];
};

const flip = (values: string[], key: string) => (values.includes(key) ? values.filter((v) => v !== key) : [...values, key]);

function EntryCount({ n }: { n: number }) {
  return <Count variant="plain" value={n} hint={n === 1 ? 'entry' : 'entries'} />;
}

export interface FiltersProps {
  menu: LibraryMenu;
  filters: Map<string, FilterValue>;
  /** Whether Sources differ from a fresh list's. */
  sourcesActive: boolean;
  /** Sets an enum filter's values; Official and Homebrew set the author filter's. */
  onEnum: (path: string, values: string[]) => void;
  onRange: (path: string, min: number | undefined, max: number | undefined) => void;
}

/** The filter buttons: Source, then each of the type's filters that shows. */
export function FilterButtons({ menu, filters, sourcesActive, onEnum, onRange }: FiltersProps) {
  const sourcesChosen = [...['ruleset', 'source', 'author'].flatMap((path) => selectedOf(filters, path))].length;
  return (
    <>
      <PopoverButton id="filter-sources" label="Source" count={sourcesActive ? sourcesChosen : undefined} active={sourcesActive}>
        <Sources menu={menu} filters={filters} onEnum={onEnum} onRange={onRange} />
      </PopoverButton>
      {menu.filters.map((node) => (
        <FilterButton key={node.def.path} node={node} filters={filters} onEnum={onEnum} onRange={onRange} />
      ))}
    </>
  );
}

interface FilterProps {
  node: FilterNode;
  filters: Map<string, FilterValue>;
  onEnum: FiltersProps['onEnum'];
  onRange: FiltersProps['onRange'];
}

/** One filter's button: a toggle pressed in place, an inline segmented control, or a button that opens its control. */
function FilterButton({ node, filters, onEnum, onRange }: FilterProps) {
  const path = node.def.path;
  const selected = selectedOf(filters, path);
  if (node.kind === 'toggle') {
    return (
      <PressButton class="filter-button filter-button--toggle" pressed={node.value.selected} onChange={() => onEnum(path, flip(selected, node.value.key))}>
        {node.value.label} <EntryCount n={node.value.count} />
      </PressButton>
    );
  }
  if (node.kind === 'segmented') {
    const current = selected.length === 0 ? '' : selected.length === 1 ? selected[0]! : '__multi__';
    return (
      <div class="filter-segmented">
        <span class="filter-segmented__label" aria-hidden="true">
          {node.def.label}
        </span>
        <SegmentedControl
          label={node.def.label}
          value={current}
          onChange={(value) => onEnum(path, value === '' ? [] : [value])}
          options={[
            { value: '', children: 'Any' },
            ...node.values.map((v) => ({ value: v.key, children: v.label })),
          ]}
        />
      </div>
    );
  }
  const value = filters.get(path);
  const range = value?.kind === 'range' ? rangeText(node.def, value.min, value.max) : undefined;
  return (
    <PopoverButton id={idFor(path)} label={node.def.label} count={selected.length > 0 ? selected.length : undefined} range={range} active={range !== undefined || selected.length > 0}>
      <FilterControl node={node} filters={filters} onEnum={onEnum} onRange={onRange} />
    </PopoverButton>
  );
}

/** The control a filter's popover holds. */
export function FilterControl({ node, filters, onEnum, onRange }: FilterProps) {
  const path = node.def.path;
  const selected = selectedOf(filters, path);
  const toggle = (key: string) => onEnum(path, flip(selected, key));
  const id = idFor(path);
  if (node.kind === 'range') return <Range id={id} def={node.def} bounds={node.bounds} value={filters.get(path)} onChange={(min, max) => onRange(path, min, max)} />;
  if (node.kind === 'chips') {
    const isSchool = node.def.vocabulary === 'school';
    return (
      <ul class="menu__chips">
        {node.values.map((value) => (
          <li key={value.key} data-empty={(value.count === 0 && !value.selected) || undefined}>
            <Chip pressed={value.selected} onChange={() => toggle(value.key)}>
              {isSchool && (
                <span class="school-glyph school-glyph--chip" data-school={value.key} aria-hidden="true">
                  {schoolGlyph(value.key, value.label)}
                </span>
              )}
              {node.def.vocabulary === 'rarity' ? (
                <span class="list-table__rarity" data-rarity={value.key}>{value.label}</span>
              ) : numberLabel(node.def, value.label)}{' '}
              <EntryCount n={value.count} />
            </Chip>
          </li>
        ))}
      </ul>
    );
  }
  if (node.kind === 'toggle' || node.kind === 'segmented') return null;
  return <FindValues id={id} label={node.def.label} values={node.values} find={node.kind === 'combobox' || countValues(node.values) > FIND_AFTER} onToggle={toggle} />;
}

const countValues = (values: ValueNode[]): number => values.reduce((n, v) => n + 1 + countValues(v.children), 0);

const flatten = (values: ValueNode[]): ValueNode[] => values.flatMap((v) => [{ ...v, children: [] }, ...flatten(v.children)]);

/** Checkboxes, with a Find field that narrows them to the values whose names contain its text. */
function FindValues({ id, label, values, find, onToggle }: { id: string; label: string; values: ValueNode[]; find: boolean; onToggle: (key: string) => void }) {
  const [text, setText] = useState('');
  const query = fold(text.trim());
  const shown = query === '' ? values : flatten(values).filter((v) => fold(v.label).includes(query));
  return (
    <>
      {find && (
        <SearchField id={`${id}-find`} label={`Find ${label.toLowerCase()}`} placeholder="Find…" value={text} onInput={setText} />
      )}
      {shown.length === 0 ? <p class="popover__none">No match</p> : <Values id={id} values={shown} onToggle={onToggle} />}
    </>
  );
}

/** A vertical list of checkboxes, each count at its right; a group's groups sit indented under it. */
function Values({ id, values, onToggle }: { id: string; values: ValueNode[]; onToggle: (key: string) => void }) {
  return (
    <ul class="menu__values">
      {values.map((value) => (
        <li key={value.key} class="menu__value" data-empty={(value.count === 0 && !value.selected) || undefined}>
          <Checkbox id={`${id}-${value.key.replace(/[^a-z0-9-]/gi, '-')}`} checked={value.selected} onChange={() => onToggle(value.key)}>
            {value.label} <EntryCount n={value.count} />
          </Checkbox>
          {value.children.length > 0 && <Values id={`${id}-${value.key}`} values={value.children} onToggle={onToggle} />}
        </li>
      ))}
    </ul>
  );
}

/** Sources: Official, and Homebrew with its Source and Author values under it, each with its count. */
function Sources({ menu, filters, onEnum, onRange }: Omit<FiltersProps, 'sourcesActive'>) {
  const { official, homebrew } = menu.sources;
  const authors = selectedOf(filters, 'author');
  // Unchecking Homebrew drops the Source and Author values under it too, which would bring it back in.
  const leaveHomebrew = () => {
    onEnum('author', authors.filter((v) => v === official.key));
    onEnum('source', []);
  };
  return (
    <ul class="menu__values">
      <li class="menu__value" data-empty={(official.count === 0 && !official.selected) || undefined}>
        <Checkbox id="filter-sources-official" checked={official.selected} onChange={() => onEnum('author', flip(authors, official.key))}>
          {OFFICIAL_LABEL} <EntryCount n={official.count} />
        </Checkbox>
      </li>
      {homebrew && (
        <li class="menu__value" data-empty={(homebrew.value.count === 0 && !homebrew.value.selected) || undefined}>
          <Checkbox id="filter-sources-homebrew" checked={homebrew.value.selected} onChange={() => (homebrew.value.selected ? leaveHomebrew() : onEnum('author', [...authors, homebrew.value.key]))}>
            {HOMEBREW_LABEL} <EntryCount n={homebrew.value.count} />
          </Checkbox>
          <div class="menu__nested">
            {homebrew.filters.map((node) => (
              <fieldset key={node.def.path} class="menu__filter">
                <legend class="menu__label">{node.def.label}</legend>
                <FilterControl node={node} filters={filters} onEnum={onEnum} onRange={onRange} />
              </fieldset>
            ))}
          </div>
        </li>
      )}
    </ul>
  );
}

interface PopoverButtonProps {
  id: string;
  label: string;
  /** The count of chosen values, shown in a pill. */
  count?: number;
  /** A range filter's range, shown in place of a count. */
  range?: string;
  active: boolean;
  children: ComponentChildren;
}

/** A filter button and its popover: the filter's label, its count or range, and a chevron. */
export function PopoverButton({ id, label, count, range, active, children }: PopoverButtonProps) {
  const trigger = (
    <>
      {label}
      {range !== undefined ? <span class="filter-button__range">{range}</span> : count !== undefined && <Count value={count} hint="chosen" />}
      <ChevronDownIcon />
    </>
  );
  return (
    <Popover id={id} label={label} class="filter" panelClass="scroll-cue-block" buttonClass="filter-button" active={active} trigger={trigger}>
      {children}
    </Popover>
  );
}

/**
 * A range filter's Min and Max inputs, which accept fractions such as `1/8`, and its presets as chips.
 * Each bound commits only text that parses or is empty, so typing `1/8` or `1.5` passes through `1/`
 * and `1.` without clearing the filter, and keeps the other bound as the filter holds it.
 */
export function Range({
  id,
  def,
  bounds,
  value,
  onChange,
}: {
  id: string;
  def: FilterDef;
  bounds: { min: number; max: number } | undefined;
  value: FilterValue | undefined;
  onChange: (min: number | undefined, max: number | undefined) => void;
}) {
  const current = value?.kind === 'range' ? value : { min: undefined, max: undefined };
  const show = (n: number | undefined) => (n === undefined ? '' : formatValue(n, def.format === 'cr' ? 'cr' : undefined));
  return (
    <>
      <div class="menu__range">
        <Bound id={`${id}-min`} label="Min" value={current.min} placeholder={bounds ? show(bounds.min) : ''} show={show} onCommit={(min) => onChange(min, current.max)} />
        <Bound id={`${id}-max`} label="Max" value={current.max} placeholder={bounds ? show(bounds.max) : ''} show={show} onCommit={(max) => onChange(current.min, max)} />
      </div>
      {def.presets && def.presets.length > 0 && (
        <ul class="menu__chips" aria-label={`${def.label} presets`}>
          {def.presets.map(([min, max]) => {
            const pressed = (current.min ?? null) === min && (current.max ?? null) === max;
            return (
              <li key={`${min}-${max}`}>
                <Chip pressed={pressed} onChange={(on) => (on ? onChange(min ?? undefined, max ?? undefined) : onChange(undefined, undefined))}>
                  {presetText(def, [min, max])}
                </Chip>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/**
 * One bound's input. Its text is the reader's while it has focus; otherwise it shows the filter's
 * value, following it when the filter changes from outside (a cleared filter, a preset) and when focus leaves.
 */
function Bound({
  id,
  label,
  value,
  placeholder,
  show,
  onCommit,
}: {
  id: string;
  label: string;
  value: number | undefined;
  placeholder: string;
  show: (n: number | undefined) => string;
  onCommit: (n: number | undefined) => void;
}) {
  const [text, setText] = useState(show(value));
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (input.current !== document.activeElement) setText(show(value));
  }, [value]);
  return (
    <span class="menu__bound">
      <label for={id}>{label}</label>
      <input
        ref={input}
        id={id}
        type="text"
        inputMode="decimal"
        size={4}
        value={text}
        placeholder={placeholder}
        onInput={(e) => {
          const next = (e.currentTarget as HTMLInputElement).value;
          setText(next);
          const n = parseNumber(next);
          if (n !== undefined || next.trim() === '') onCommit(n);
        }}
        onBlur={() => setText(show(value))}
      />
    </span>
  );
}
