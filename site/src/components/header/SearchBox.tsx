// The search field (docs/site.md#search): a combobox whose dropdown suggests a few entries, and
// rules where the scope has them, matching its text within the current filter set, and ends with
// Recent Searches, which opens the Recent Searches modal through OPEN_RECENT_EVENT.
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { LibraryRecord, Registry } from '../../lib/gallery/config.ts';
import {
  buildSuggestions,
  highlightMatch,
  loadRulesIndex,
  OPEN_RECENT_EVENT,
  SEARCH_FIELD_ATTR,
  type RulesIndexItem,
} from '../../lib/palette.ts';
import SearchIcon from '../../icons/Search.tsx';
import { ComboboxInput } from '../shared/ComboboxInput.tsx';
import './search.css';

export interface SearchBoxProps {
  /** Prefix for the listbox's and options' ids, unique on the page. */
  id: string;
  base: string;
  ruleset: string;
  registry: Registry;
  /** The current filter set's entries, read each time the field opens its dropdown. */
  loadEntries: () => Promise<LibraryRecord[]>;
  /** Whether the scope takes in the ruleset's rules, which a type's filter set leaves out. */
  withRules: boolean;
  class?: string;
  placeholder: string;
  /** Shown after the field while it's out of focus, such as a shortcut hint. */
  hint?: ComponentChildren;
  /** Shown over the empty field while it's out of focus, in place of its placeholder. */
  idle?: ComponentChildren;
}

export default function SearchBox({ id, base, ruleset, registry, loadEntries, withRules, class: extra, placeholder, hint, idle }: SearchBoxProps) {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<LibraryRecord[]>([]);
  const [rules, setRules] = useState<RulesIndexItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    Promise.all([loadEntries(), withRules ? loadRulesIndex(base, ruleset) : Promise.resolve([])])
      .then(([recs, rls]) => {
        if (!alive) return;
        setEntries(recs);
        setRules(rls);
        setLoaded(true);
      })
      .catch(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [open, base, ruleset, withRules, loadEntries]);

  const suggestions = useMemo(() => buildSuggestions(query, entries, rules, registry, { base, ruleset }), [query, entries, rules, registry, base, ruleset]);
  // The suggestions, then Recent Searches, which arrows reach too.
  const count = suggestions.length + 1;
  const recentIndex = suggestions.length;
  const listId = `${id}-suggestions`;
  const recentId = `${id}-recent`;

  useEffect(() => setActiveIndex(-1), [query]);

  const close = () => {
    setOpen(false);
    setActiveIndex(-1);
  };
  const openRecent = () => {
    close();
    window.dispatchEvent(new CustomEvent(OPEN_RECENT_EVENT, { detail: { trigger: inputRef.current } }));
  };
  const go = (url: string) => {
    close();
    window.location.assign(url);
  };
  const choose = (index: number) => {
    if (index === recentIndex) openRecent();
    else if (suggestions[index]) go(suggestions[index].url);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) return setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex((i) => (i === -1 ? (step === 1 ? 0 : count - 1) : (i + step + count) % count));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (activeIndex !== -1) choose(activeIndex);
      else if (suggestions[0]) go(suggestions[0].url);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      if (open) close();
      else inputRef.current?.blur();
    }
  };

  const activeId = activeIndex === -1 ? undefined : activeIndex === recentIndex ? recentId : suggestions[activeIndex]?.optionId;

  const renderName = (name: string) => {
    const hl = highlightMatch(name, query);
    if (!hl) return name;
    return (
      <>
        {hl.before}
        <mark class="site-search__match">{hl.match}</mark>
        {hl.after}
      </>
    );
  };

  const resting = !focused && query === '';

  return (
    <div
      ref={box}
      class={['site-search', extra].filter(Boolean).join(' ')}
      role="search"
      onFocusOut={(event) => {
        if (box.current?.contains(event.relatedTarget as Node | null)) return;
        setFocused(false);
        close();
      }}
    >
      <SearchIcon class="site-search__icon" />
      <ComboboxInput
        inputRef={inputRef}
        class="site-search__input"
        label={placeholder.replace(/…$/, '')}
        controls={listId}
        activeDescendant={open ? activeId : undefined}
        placeholder={idle && resting ? '' : placeholder}
        value={query}
        expanded={open}
        attrs={{ [SEARCH_FIELD_ATTR]: '', autocomplete: 'off' }}
        onInput={(value) => {
          setQuery(value);
          setOpen(true);
        }}
        onFocus={() => {
          setFocused(true);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {idle && resting && (
        <span class="site-search__idle" aria-hidden="true">
          {idle}
        </span>
      )}
      {hint && !focused && <span class="site-search__hint">{hint}</span>}
      <div class="floating site-search__menu" hidden={!open}>
        {open && !loaded && query.trim() !== '' && (
          <p class="site-search__status" role="status">
            Loading…
          </p>
        )}
        {open && loaded && query.trim() !== '' && suggestions.length === 0 && (
          <p class="site-search__status" role="status">
            Nothing here matches “{query.trim()}”.
          </p>
        )}
        <div id={listId} role="listbox" aria-label="Suggestions">
          {open &&
            suggestions.map((item, index) => (
              <a
                key={item.optionId}
                id={item.optionId}
                role="option"
                aria-selected={index === activeIndex}
                tabIndex={-1}
                href={item.url}
                class={`site-search__option${index === activeIndex ? ' site-search__option--active' : ''}`}
                data-type={item.kind === 'entry' ? item.type : undefined}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  go(item.url);
                }}
              >
                <span class="site-search__name">{renderName(item.name)}</span>
                <span class="site-search__label">{item.label}</span>
              </a>
            ))}
          {open && (
            <div
              id={recentId}
              role="option"
              aria-selected={activeIndex === recentIndex}
              class={`site-search__option site-search__recent${activeIndex === recentIndex ? ' site-search__option--active' : ''}`}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(recentIndex)}
              onClick={openRecent}
            >
              Recent Searches
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
