// Choosing from a list by typing (docs/site/components.md#component-reference "Combobox"): a box that shows the choice in force and,
// while it has focus, its options in a Floating list under it, narrowed by what's typed. `PickList` is the same list with its box
// always open, for a popover that holds one choice. `OptionList` draws the options for both, and for the rules-text editor's menus.
import type { ComponentChildren } from 'preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { rankOptions } from '#site/lib/search/search.ts';
import { ComboboxInput } from './ComboboxInput.tsx';
import Floating from './Floating.tsx';
import './shared.css';

export interface ComboOption {
  value: string;
  label: string;
  /** What it is, or what it reads as, beside the label. */
  hint?: string;
  /** The heading it sits under while nothing is typed. */
  group?: string;
}

/** The most options a list draws; typing narrows the rest into view. */
const MOST = 80;

export interface OptionListProps {
  id: string;
  label: string;
  options: readonly (ComboOption & { key?: string })[];
  /** The option Enter picks, or -1 for none. */
  active: number;
  /** The option in force. */
  selected?: string;
  onPick: (option: ComboOption, index: number) => void;
  /** Takes the option the pointer is over, which becomes the active one: one row is lit, the one Enter takes. */
  onActive: (index: number) => void;
  /** Shown when there's no option. */
  empty?: ComponentChildren;
}

/** A listbox of options, the active one kept in view. A press leaves focus where it is, so the box being typed in keeps its caret. */
export function OptionList({ id, label, options, active, selected, onPick, onActive, empty }: OptionListProps) {
  const list = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    list.current?.querySelector('[data-active]')?.scrollIntoView?.({ block: 'nearest' });
  }, [active, options.length]);
  if (options.length === 0) return <p class="option-list__empty">{empty ?? 'Nothing matches.'}</p>;
  const shown = options.slice(0, MOST);
  return (
    <>
      <ul class="option-list" role="listbox" tabIndex={-1} id={id} aria-label={label} ref={list}>
        {shown.flatMap((option, i) => [
          ...(option.group && option.group !== shown[i - 1]?.group
            ? [<li key={`group-${option.group}`} class="option-list__group" role="presentation">{option.group}</li>]
            : []),
          <li
            key={option.key ?? option.value}
            id={`${id}-${i}`}
            class="option-list__item"
            role="option"
            aria-selected={option.value === selected || (selected === undefined && i === active)}
            data-active={i === active ? 'true' : undefined}
            onMouseDown={(event) => event.preventDefault()}
            onMouseMove={() => i !== active && onActive(i)}
            onClick={() => onPick(option, i)}
          >
            <span>{option.label}</span>
            {option.hint && <span class="option-list__hint">{option.hint}</span>}
          </li>,
        ])}
      </ul>
      {options.length > MOST && <p class="option-list__empty">{options.length - MOST} more; type to narrow</p>}
    </>
  );
}

/** The value of the option that keeps what was typed. */
const TYPED = '\u0000typed';

/** The options for what's typed, with one that keeps the words themselves when the list allows it and holds none like them. */
function narrowed(options: readonly ComboOption[], typed: string, keep: ((text: string) => string) | undefined): ComboOption[] {
  const query = typed.trim();
  const found = rankOptions(options, query).map((option) => (query ? { ...option, group: undefined } : option)) as ComboOption[];
  if (!keep || !query || found.some((option) => option.label.toLowerCase() === query.toLowerCase())) return found;
  return [...found, { value: TYPED, label: keep(query) }];
}

export interface ComboboxProps {
  /** Accessible name. */
  label: string;
  /** The chosen option's value, or `''` for none. */
  value: string;
  options: readonly ComboOption[];
  /** Takes the picked option's value, or `''` when the box is emptied. */
  onPick: (value: string) => void;
  /** Takes words the options don't hold. Without it, words that match nothing go back to the choice in force. */
  onText?: (text: string) => void;
  /** What the box shows when `value` is none of the options: words kept by `onText`. */
  text?: string;
  /** The options are only suggestions: every keystroke goes to `onText`, as in a plain text box. */
  suggest?: boolean;
  /** Names the option that keeps the typed words; "Use “…”" by default. */
  keep?: (text: string) => string;
  placeholder?: string;
  class?: string;
  /** Other attributes for the box, such as a data marker. */
  attrs?: Record<string, string>;
}

export default function Combobox({ label, value, options, onPick, onText, text, suggest, keep = (typed) => `Use “${typed}”`, placeholder, class: extra, attrs }: ComboboxProps) {
  const id = useId();
  const box = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  /** What has been typed since the box took focus, until it's a choice. */
  const [typed, setTyped] = useState<string | undefined>(undefined);
  /** The option an arrow key has moved to. */
  const [index, setIndex] = useState<number | undefined>(undefined);
  const chosen = options.find((option) => option.value === value);
  const shown = chosen?.label ?? text ?? value;
  const list = open ? narrowed(options, typed ?? '', suggest || !onText ? undefined : keep) : [];
  // Until an arrow key moves it, the choice in force is active, or the best match for what's typed. A suggestion waits for the arrow key.
  const start = typed === undefined ? list.findIndex((option) => option.value === value) : -1;
  const active = Math.min(index ?? (suggest ? start : Math.max(0, start)), list.length - 1);

  const show = () => setOpen(true);
  const close = () => {
    setOpen(false);
    setTyped(undefined);
    setIndex(undefined);
  };
  const pick = (option: ComboOption) => {
    if (option.value === TYPED) onText?.((typed ?? '').trim());
    else onPick(option.value);
    close();
  };
  /** Leaving the box settles what was typed: an option by its name, words when they're allowed, or back to the choice in force. */
  const settle = () => {
    if (typed !== undefined && !suggest) {
      const words = typed.trim();
      const same = options.find((option) => option.label.toLowerCase() === words.toLowerCase());
      if (words === '') {
        if (shown !== '') onPick('');
      } else if (same) {
        if (same.value !== value) onPick(same.value);
      } else if (onText && words !== shown) onText(words);
    }
    close();
  };

  return (
    <span class={['combobox', extra].filter(Boolean).join(' ')}>
      <ComboboxInput
        inputRef={box}
        class="combobox__box"
        label={label}
        controls={`${id}-list`}
        {...(open && active >= 0 && { activeDescendant: `${id}-list-${active}` })}
        expanded={open}
        {...(placeholder !== undefined && { placeholder })}
        value={typed ?? shown}
        onFocus={() => box.current?.select()}
        onInput={(next) => {
          setTyped(next);
          setIndex(undefined);
          setOpen(true);
          if (suggest) onText?.(next);
        }}
        onBlur={settle}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!open) return show();
            if (list.length === 0) return;
            const step = event.key === 'ArrowDown' ? 1 : -1;
            setIndex((Math.max(active, step === 1 ? -1 : 0) + step + list.length) % list.length);
          } else if (event.key === 'Enter') {
            if (!open) return;
            event.preventDefault();
            const option = list[active];
            if (option) pick(option);
            else settle();
          } else if (event.key === 'Tab' && open && typed !== undefined && typed.trim() !== '' && !suggest) {
            // Tab takes the match it's on, and moves on.
            const option = list[active];
            if (option) pick(option);
          } else if (event.key === 'Escape' && open) {
            // Only the list closes: a card or dialog around the box stays.
            event.preventDefault();
            event.stopPropagation();
            close();
          }
        }}
        attrs={{ autocomplete: 'off', spellcheck: 'false', ...attrs }}
        onClick={show}
      />
      <Floating anchor={box} open={open} label={`${label} choices`} trigger="click" placement="auto" topLayer focus={false} class="combobox__list" onClose={() => setOpen(false)}>
        <OptionList id={`${id}-list`} label={label} options={list} active={active} selected={value} onPick={pick} onActive={setIndex} />
      </Floating>
    </span>
  );
}

export interface PickListProps {
  /** The list's accessible name, and its box's. */
  label: string;
  /** The options for what's typed. */
  find: (query: string) => ComboOption[];
  onPick: (option: ComboOption) => void;
  /** Takes the typed words when no option is like them. */
  onText?: (text: string) => void;
  placeholder?: string;
  /** Shown when nothing matches. */
  empty?: string;
}

/** One choice in a popover: a box, focused as it opens, over its options. Enter takes the active option. */
export function PickList({ label, find, onPick, onText, placeholder, empty }: PickListProps) {
  const id = useId();
  const box = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const found = find(query);
  const words = query.trim();
  const list = onText && words && !found.some((option) => option.label.toLowerCase() === words.toLowerCase()) ? [...found, { value: TYPED, label: `Use “${words}”` }] : found;
  const active = Math.min(index, list.length - 1);
  const pick = (option: ComboOption) => (option.value === TYPED ? onText?.(words) : onPick(option));
  // As it opens, before a key can land elsewhere; its panel isn't placed yet, so the page mustn't scroll to it.
  useLayoutEffect(() => box.current?.focus({ preventScroll: true }), []);
  return (
    <div class="pick-list">
      <ComboboxInput
        inputRef={box}
        class="pick-list__box"
        label={label}
        controls={`${id}-list`}
        {...(active >= 0 && { activeDescendant: `${id}-list-${active}` })}
        {...(placeholder !== undefined && { placeholder })}
        value={query}
        onInput={(next) => {
          setQuery(next);
          setIndex(0);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (list.length > 0) setIndex((active + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length);
          } else if (event.key === 'Enter') {
            event.preventDefault();
            const option = list[active];
            if (option) pick(option);
          }
        }}
        attrs={{ autocomplete: 'off', spellcheck: 'false' }}
      />
      <OptionList id={`${id}-list`} label={label} options={list} active={active} onPick={pick} onActive={setIndex} {...(empty && { empty })} />
    </div>
  );
}
