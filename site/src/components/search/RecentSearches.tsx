// The Recent Searches modal (docs/site/search.md#recent-searches): a dialog listing the recently viewed
// entries alone, which its field narrows, with a live preview beside them from 56rem and
// full-screen below 35rem. The search field's dropdown opens it.
import EntryRow from '../shared/EntryRow.tsx';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { fetchFresh } from '#site/lib/data/fetch-fresh.ts';
import type { FacetData, LibraryRecord, Registry } from '#site/lib/gallery/config.ts';
import { previewUrl } from '#site/lib/gallery/preview.ts';
import { splitNameHeader } from '#site/lib/detail/detail.ts';
import { readRecent, recentItems, type SearchItem } from '#site/lib/search/search.ts';
import Button from '../shared/Button.tsx';
import CloseIcon from '#site/icons/Close.tsx';
import SearchIcon from '#site/icons/Search.tsx';
import Kbd from '../shared/Kbd.tsx';
import { ComboboxInput } from '../shared/ComboboxInput.tsx';
import Dialog from '../shared/Dialog.tsx';
import PanelHead from '../shared/PanelHead.tsx';
import PreviewBody from '../shared/PreviewBody.tsx';

export interface RecentSearchesProps {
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

export default function RecentSearches({
  open,
  onClose,
  returnFocus,
  base,
  ruleset,
  registry,
  facetData,
  loadRecords,
}: RecentSearchesProps) {
  const [query, setQuery] = useState('');
  const [records, setRecords] = useState<LibraryRecord[]>([]);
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
    loadRecords()
      .then((recs) => {
        if (!alive) return;
        setRecords(recs);
        setLoaded(true);
      })
      .catch(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [open, loaded]);

  const flat = useMemo(() => recentItems(query, records, registry, facetData, { ruleset, recent }), [query, records, registry, facetData, ruleset, recent]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, loaded]);

  const selected: SearchItem | undefined = flat[activeIndex] ?? flat[0];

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

  const navigate = (item: SearchItem) => {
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

  return (
    <Dialog id="recent-searches" placement="center" label="Recent Searches" open={open} onClose={onClose} returnFocus={returnFocus} class="search-dialog">
      <div class="search-dialog__sheet">
        <div class="search-dialog__field">
          <SearchIcon class="search-dialog__icon" />
          <ComboboxInput
            inputRef={inputRef}
            class="search-dialog__input"
            label="Filter recent searches"
            controls="search-results"
            activeDescendant={selected?.optionId}
            placeholder="Filter recent searches…"
            value={query}
            onInput={setQuery}
            onKeyDown={onInputKeyDown}
          />
          <Button variant="ghost" label="Close recent searches" onClick={onClose}><CloseIcon /></Button>
        </div>

        <div class="search-dialog__body">
          <div class="search-dialog__results">
            {/* Messages stay outside the listbox, which holds only options. */}
            {!loaded && (
              <p class="search-dialog__empty" role="status">
                Loading…
              </p>
            )}
            {loaded && flat.length === 0 && (
              <p class="search-dialog__empty" role="status">
                {query.trim() === '' ? 'No recent searches yet. Entries you open show up here.' : `Nothing recent matches “${query.trim()}”.`}
              </p>
            )}
            <div ref={listRef} id="search-results" role="listbox" aria-label="Recent Searches">
              {loaded &&
                flat.map((item, idx) => {
                  const isSelected = idx === activeIndex;
                  return (
                    <EntryRow
                      variant="option"
                      key={item.optionId}
                      id={item.optionId}
                      href={item.url}
                      name={item.name}
                      query={query}
                      keyLine={item.meta}
                      active={isSelected}
                      type={item.type}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={(event) => {
                        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                        event.preventDefault();
                        navigate(item);
                      }}
                    />
                  );
                })}
            </div>
          </div>

          <div class="search-dialog__preview" role="region" aria-label="Preview" hidden={!selected}>
            {selected?.kind === 'entry' && selected.record && (
              <div class="search-dialog__preview-inner" data-type={selected.record.type}>
                <PanelHead eyebrow={selected.meta} title={selected.record.name} subtitleHtml={previewState.subtitle} />
                {selected.record.summary && <p class="search-dialog__preview-desc">{selected.record.summary}</p>}
                <PreviewBody
                  {...(previewState.loading
                    ? { state: 'loading' as const }
                    : previewState.failed
                      ? { state: 'failed' as const }
                      : { state: 'ready' as const, html: previewState.html ?? '' })}
                />
              </div>
            )}
          </div>
        </div>

        <footer class="search-dialog__foot">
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
    </Dialog>
  );
}
