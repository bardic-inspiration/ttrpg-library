// The search palette (docs/site.md#search-palette): modal dialog searching every entry in
// library.json and every section in data/<ruleset>/rules.json, with a live preview beside the
// results from 56rem and full-screen below 35rem.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { fetchFresh } from '../../lib/fetch-fresh.ts';
import type { FacetData, LibraryRecord, Registry } from '../../lib/gallery/config.ts';
import { previewUrl } from '../../lib/gallery/preview.ts';
import { splitNameHeader } from '../../lib/detail.ts';
import {
  buildPaletteGroups,
  highlightMatch,
  loadRulesIndex,
  readRecent,
  type PaletteItem,
  type RulesIndexItem,
} from '../../lib/palette.ts';
import SearchIcon from '../../icons/Search.tsx';
import Kbd from '../shared/Kbd.tsx';
import Modal, { ComboboxInput } from '../shared/Modal.tsx';

export interface SearchPaletteProps {
  open: boolean;
  onClose: () => void;
  returnFocus?: () => HTMLElement | null | undefined;
  base: string;
  ruleset: string;
  registry: Registry;
  facetData: FacetData;
  loadRecords: () => Promise<LibraryRecord[]>;
}

const fragmentCache = new Map<string, { html: string; subtitle?: string }>();

export default function SearchPalette({
  open,
  onClose,
  returnFocus,
  base,
  ruleset,
  registry,
  facetData,
  loadRecords,
}: SearchPaletteProps) {
  const [query, setQuery] = useState('');
  const [records, setRecords] = useState<LibraryRecord[]>([]);
  const [rules, setRules] = useState<RulesIndexItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [previewState, setPreviewState] = useState<{ url: string; html?: string; subtitle?: string; loading: boolean; failed: boolean }>({
    url: '',
    loading: false,
    failed: false,
  });

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setRecent(readRecent());
    setQuery('');
    setActiveIndex(0);
    // Focus input after showModal() opens the dialog.
    queueMicrotask(() => inputRef.current?.focus());
    if (loaded) return;
    let alive = true;
    Promise.all([loadRecords(), loadRulesIndex(base, ruleset)])
      .then(([recs, rls]) => {
        if (!alive) return;
        setRecords(recs);
        setRules(rls);
        setLoaded(true);
      })
      .catch(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [open, base, ruleset, loaded]);

  const groups = useMemo(
    () => buildPaletteGroups(query, records, rules, registry, facetData, { base, ruleset, recent }),
    [query, records, rules, registry, facetData, base, ruleset, recent],
  );

  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, loaded]);

  const selected: PaletteItem | undefined = flat[activeIndex] ?? flat[0];

  // Scroll the active option into view inside the listbox.
  useEffect(() => {
    if (!open || !selected) return;
    const opt = listRef.current?.querySelector<HTMLElement>(`#${CSS.escape(selected.optionId)}`);
    opt?.scrollIntoView({ block: 'nearest' });
  }, [open, selected?.optionId]);

  // Fetch entry preview fragment on demand when an entry is selected.
  useEffect(() => {
    if (!open || !selected || selected.kind !== 'entry' || !selected.record) {
      setPreviewState({ url: '', loading: false, failed: false });
      return;
    }
    const url = previewUrl(base, selected.record);
    const cached = fragmentCache.get(url);
    if (cached) {
      setPreviewState({ url, html: cached.html, subtitle: cached.subtitle, loading: false, failed: false });
      return;
    }
    setPreviewState({ url, loading: true, failed: false });
    let alive = true;
    fetchFresh(url)
      .then((res) => (res.ok ? res.text() : Promise.reject(res.status)))
      .then((raw) => {
        const split = splitNameHeader(raw);
        fragmentCache.set(url, { html: split.body, subtitle: split.subtitle });
        if (alive) setPreviewState({ url, html: split.body, subtitle: split.subtitle, loading: false, failed: false });
      })
      .catch(() => {
        if (alive) setPreviewState({ url, loading: false, failed: true });
      });
    return () => {
      alive = false;
    };
  }, [open, selected?.url, base]);

  const navigate = (item: PaletteItem) => {
    onClose();
    window.location.assign(item.url);
  };

  const onInputKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (flat.length > 0) setActiveIndex((i) => (i + 1) % flat.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (flat.length > 0) setActiveIndex((i) => (i - 1 + flat.length) % flat.length);
    } else if (event.key === 'Enter' && selected) {
      event.preventDefault();
      navigate(selected);
    }
  };

  const renderName = (name: string) => {
    const hl = highlightMatch(name, query);
    if (!hl) return name;
    return (
      <>
        {hl.before}
        <mark class="palette__match">{hl.match}</mark>
        {hl.after}
      </>
    );
  };

  let flatCursor = 0;

  return (
    <Modal id="search-palette" label="Search library" open={open} onClose={onClose} returnFocus={returnFocus} class="palette">
      <div class="palette__sheet">
        <div class="palette__field">
          <SearchIcon class="palette__icon" />
          <ComboboxInput
            inputRef={inputRef}
            class="palette__input"
            label="Search creatures, spells, items, rules"
            controls="palette-results"
            activeDescendant={selected?.optionId}
            placeholder="Search creatures, spells, items, rules…"
            value={query}
            onInput={setQuery}
            onKeyDown={onInputKeyDown}
          />
          <Kbd>Esc</Kbd>
        </div>

        <div class="palette__body">
          <div class="palette__results">
            {/* Messages stay outside the listbox, which holds only groups of options. */}
            {!loaded && (
              <p class="palette__empty" role="status">
                Loading…
              </p>
            )}
            {loaded && flat.length === 0 && query.trim() !== '' && (
              <p class="palette__empty" role="status">
                Nothing matches “{query.trim()}”. Try a shorter word.
              </p>
            )}
            <div ref={listRef} id="palette-results" role="listbox" aria-label="Search results">
              {loaded &&
                groups.map((group) => (
                  <div class="palette__group" role="group" aria-label={group.label} key={group.label}>
                    <p class="palette__group-label" aria-hidden="true">
                      {group.label}
                    </p>
                    {group.items.map((item) => {
                      const idx = flatCursor++;
                      const isSelected = idx === activeIndex;
                      return (
                        <a
                          key={item.optionId}
                          id={item.optionId}
                          role="option"
                          aria-selected={isSelected}
                          href={item.url}
                          class={`palette__option${isSelected ? ' palette__option--selected' : ''}`}
                          data-type={item.kind === 'entry' ? item.type : undefined}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={(event) => {
                            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                            event.preventDefault();
                            navigate(item);
                          }}
                        >
                          <span class="palette__option-name">{renderName(item.name)}</span>
                          <span class="palette__option-meta">{item.meta}</span>
                        </a>
                      );
                    })}
                  </div>
                ))}
            </div>
          </div>

          <div class="palette__preview" role="region" aria-label="Preview">
            {selected?.kind === 'rule' && selected.rule && (
              <div class="palette__preview-inner palette__preview-inner--rule">
                <p class="eyebrow palette__preview-eyebrow">{selected.rule.pageTitle}</p>
                <h2 class="palette__preview-title">{selected.rule.title}</h2>
                <div class="palette__preview-content" dangerouslySetInnerHTML={{ __html: selected.rule.html }} />
              </div>
            )}
            {selected?.kind === 'entry' && selected.record && (
              <div class="palette__preview-inner" data-type={selected.record.type}>
                <p class="eyebrow palette__preview-eyebrow">{selected.meta}</p>
                <h2 class="palette__preview-title">{selected.record.name}</h2>
                {previewState.subtitle && (
                  <p class="palette__preview-subtitle" dangerouslySetInnerHTML={{ __html: previewState.subtitle }} />
                )}
                {selected.record.summary && <p class="palette__preview-desc">{selected.record.summary}</p>}
                {previewState.loading && <p class="palette__preview-status">Loading the preview…</p>}
                {previewState.failed && <p class="palette__preview-status">The preview couldn’t be loaded. Open the page instead.</p>}
                {previewState.html && <div class="palette__preview-fragment" dangerouslySetInnerHTML={{ __html: previewState.html }} />}
              </div>
            )}
          </div>
        </div>

        <footer class="palette__foot">
          <span>
            <Kbd>↑</Kbd> <Kbd>↓</Kbd> move
          </span>
          <span>
            <Kbd>Enter</Kbd> open
          </span>
          <span>
            <Kbd>Esc</Kbd> close
          </span>
        </footer>
      </div>
    </Modal>
  );
}
