// The Library's menu (docs/site.md#gallery "Filters", docs/styling.md#accessibility): the Type
// dropdown, Sources, and the active type's filters, flat and always in view, each in its control:
// chips, checkboxes (a groups facet's nested), min and max inputs, a toggle chip, or a type-ahead
// field. The menu's shape comes from lib/gallery/menu.ts.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { FilterDef } from '../../lib/gallery/config.ts';
import type { FilterValue } from '../../lib/gallery/state.ts';
import { HOMEBREW_LABEL, OFFICIAL_LABEL, SOURCES_LABEL, type FilterNode, type LibraryMenu, type TypeOption, type ValueNode } from '../../lib/gallery/menu.ts';
import { parseNumber } from '../../lib/gallery/values.ts';
import { formatValue } from '../../lib/format.ts';
import { Checkbox, Chip } from '../shared/Controls.tsx';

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
      {n}
      <span class="visually-hidden"> {n === 1 ? 'entry' : 'entries'}</span>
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
              <div class="menu__nested">
                {homebrew.filters.map((node) => (
                  <Filter key={node.def.path} node={node} filters={filters} onEnum={onEnum} onRange={onRange} />
                ))}
              </div>
            </li>
          )}
        </ul>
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
        <Chip pressed={node.value.selected} onChange={() => toggle(node.value.key)}>
          {node.value.label} <Count n={node.value.count} />
        </Chip>
      </div>
    );
  }
  if (node.kind === 'combobox') return <Combobox node={node} id={id} selected={selected} onEnum={(values) => onEnum(path, values)} />;
  return (
    <fieldset class={`menu__filter menu__filter--${node.kind}`} data-active={active}>
      <legend class="menu__label">{node.def.label}</legend>
      {node.kind === 'range' && <Range id={id} def={node.def} bounds={node.bounds} value={filters.get(path)} onChange={(min, max) => onRange(path, min, max)} />}
      {node.kind === 'chips' && (
        <ul class="menu__chips">
          {node.values.map((value) => (
            <li key={value.key}>
              <Chip pressed={value.selected} onChange={() => toggle(value.key)}>
                {value.label} <Count n={value.count} />
              </Chip>
            </li>
          ))}
        </ul>
      )}
      {node.kind === 'checkboxes' && <Values id={id} values={node.values} onToggle={toggle} />}
    </fieldset>
  );
}

/** A vertical list of checkboxes; a group's groups sit indented under it, always open. */
function Values({ id, values, onToggle }: { id: string; values: ValueNode[]; onToggle: (key: string) => void }) {
  return (
    <ul class="menu__values">
      {values.map((value) => (
        <li key={value.key} class="menu__value">
          <Checkbox id={`${id}-${value.key.replace(/[^a-z0-9-]/gi, '-')}`} checked={value.selected} onChange={() => onToggle(value.key)}>
            {value.label} <Count n={value.count} />
          </Checkbox>
          {value.children.length > 0 && <Values id={`${id}-${value.key}`} values={value.children} onToggle={onToggle} />}
        </li>
      ))}
    </ul>
  );
}

/**
 * A long enum's type-ahead field: its suggestions are the values not yet chosen, and choosing one,
 * by its whole name or, with Enter, the first name that starts with the text, adds it as a chip.
 * Each chosen value's chip removes it.
 */
function Combobox({ node, id, selected, onEnum }: { node: { def: FilterDef; values: ValueNode[] }; id: string; selected: string[]; onEnum: (values: string[]) => void }) {
  const [text, setText] = useState('');
  const open = node.values.filter((v) => !v.selected);
  const chosen = node.values.filter((v) => v.selected);
  const fold = (s: string) => s.trim().toLowerCase();
  const add = (value: ValueNode | undefined) => {
    if (!value) return false;
    onEnum([...selected, value.key]);
    setText('');
    return true;
  };
  return (
    <div class="menu__filter menu__filter--combobox" data-active={chosen.length > 0 || undefined}>
      <label class="menu__label" for={`${id}-input`}>
        {node.def.label}
      </label>
      <input
        id={`${id}-input`}
        type="text"
        list={`${id}-options`}
        autocomplete="off"
        value={text}
        onInput={(e) => {
          const next = (e.currentTarget as HTMLInputElement).value;
          if (!add(open.find((v) => fold(v.label) === fold(next)))) setText(next);
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || fold(text) === '') return;
          e.preventDefault();
          add(open.find((v) => fold(v.label).startsWith(fold(text))));
        }}
      />
      <datalist id={`${id}-options`}>
        {open.map((v) => (
          <option key={v.key} value={v.label} />
        ))}
      </datalist>
      {chosen.length > 0 && (
        <ul class="menu__chips" aria-label={`${node.def.label} chosen`}>
          {chosen.map((v) => (
            <li key={v.key}>
              <Chip pressed onChange={() => onEnum(selected.filter((k) => k !== v.key))}>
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

/**
 * A range filter's min and max inputs, which accept fractions such as `1/8`. Each bound commits only
 * text that parses or is empty, so typing `1/8` or `1.5` passes through `1/` and `1.` without
 * clearing the filter, and keeps the other bound as the filter holds it.
 */
function Range({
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
    <div class="menu__range">
      <Bound id={`${id}-min`} label="Min" value={current.min} placeholder={bounds ? show(bounds.min) : ''} show={show} onCommit={(min) => onChange(min, current.max)} />
      <Bound id={`${id}-max`} label="Max" value={current.max} placeholder={bounds ? show(bounds.max) : ''} show={show} onCommit={(max) => onChange(current.min, max)} />
    </div>
  );
}

/**
 * One bound's input. Its text is the reader's while it has focus; otherwise it shows the filter's
 * value, following it when the filter changes from outside (a cleared filter) and when focus leaves.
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
