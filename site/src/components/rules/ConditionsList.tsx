// Selectable list and preview pane for the Conditions rules page (docs/site.md#rules-pages).
// Renders nothing until mounted so without JavaScript the <noscript> reference sections stand alone.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import CloseIcon from '../../icons/Close.tsx';
import LinkIcon from '../../icons/Link.tsx';
import SearchIcon from '../../icons/Search.tsx';
import { conditionCopyLabel, conditionNoCausedBy, conditionNoMatches, type ConditionItem } from '../../lib/condition.ts';
import { fold } from '../../lib/gallery/view.ts';
import { copySectionLink } from '../../lib/rules-page.ts';
import Button from '../shared/Button.tsx';
import { Details } from '../shared/Disclosure.tsx';
import EntryRow from '../shared/EntryRow.tsx';
import Kbd from '../shared/Kbd.tsx';
import PreviewShell, { usePaneQuery } from '../shared/PreviewShell.tsx';
import './conditions.css';

export interface ConditionsListProps {
  conditions: ConditionItem[];
  /** Site base URL ending in `/`. */
  base: string;
  /** Official source label for the preview footer (e.g. "SRD 5.2"). */
  sourceLabel: string;
  /** Explicit modal override for tests; defaults to `!usePaneQuery()`. */
  modal?: boolean;
  /** Render immediately without waiting for mount; for SSR tests. */
  ready?: boolean;
}

/** Extracts a known condition id from `#condition-<id>`, or undefined. */
export function conditionFromHash(hash: string, ids: ReadonlySet<string>): string | undefined {
  const match = /^#condition-([a-z0-9-]+)$/.exec(hash);
  return match && ids.has(match[1]!) ? match[1]! : undefined;
}

export default function ConditionsList({ conditions, base, sourceLabel, modal: modalOverride, ready: initialReady = false }: ConditionsListProps) {
  const wide = usePaneQuery(modalOverride === undefined ? undefined : !modalOverride);
  const modal = modalOverride ?? !wide;
  const ids = useMemo(() => new Set(conditions.map((c) => c.id)), [conditions]);
  const initialHash = typeof window === 'undefined' ? undefined : conditionFromHash(window.location.hash, ids);

  const [ready, setReady] = useState(initialReady);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | undefined>(() => initialHash ?? (modal ? undefined : conditions[0]?.id));
  const [focusedId, setFocusedId] = useState<string | undefined>(() => initialHash ?? conditions[0]?.id);
  const [paneOpen, setPaneOpen] = useState<boolean>(() => initialHash !== undefined || !modal);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(() => initialHash !== undefined);
  const [scrollNonce, setScrollNonce] = useState(0);

  const pendingScroll = useRef<string | undefined>(initialHash);
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const rowButtons = useRef(new Map<string, HTMLButtonElement>());

  const foldedQuery = fold(query.trim());
  const filtered = useMemo(() => {
    if (foldedQuery === '') return conditions;
    return conditions.filter(
      (c) => fold(c.name).includes(foldedQuery) || c.effects.some((e) => fold(e.name).includes(foldedQuery)),
    );
  }, [conditions, foldedQuery]);

  useEffect(() => {
    setReady(true);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => {
      const id = conditionFromHash(window.location.hash, ids);
      if (!id) return;
      pendingScroll.current = id;
      setScrollNonce((n) => n + 1);
      const q = fold(query.trim());
      const cond = conditions.find((c) => c.id === id);
      if (q !== '' && cond && !fold(cond.name).includes(q) && !cond.effects.some((e) => fold(e.name).includes(q))) {
        setQuery('');
      }
      setSelectedId(id);
      setFocusedId(id);
      setPaneOpen(true);
      setDrawerOpen(true);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [ids, conditions, query]);

  useEffect(() => {
    if (!ready || !pendingScroll.current) return;
    const id = pendingScroll.current;
    const row = rowRefs.current.get(id);
    if (row) {
      pendingScroll.current = undefined;
      row.scrollIntoView?.({ block: 'nearest' });
    }
  }, [ready, query, selectedId, scrollNonce]);

  if (!ready) return null;

  const updateHash = (id: string) => {
    if (typeof window === 'undefined') return;
    const nextHash = `#condition-${id}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
    }
  };

  const select = (id: string, { scroll = false }: { scroll?: boolean } = {}) => {
    if (!filtered.some((c) => c.id === id)) setQuery('');
    if (scroll) {
      pendingScroll.current = id;
      setScrollNonce((n) => n + 1);
    }
    setSelectedId(id);
    setFocusedId(id);
    setPaneOpen(true);
    setDrawerOpen(true);
    updateHash(id);
  };

  const closePreview = () => {
    if (modal) setDrawerOpen(false);
    else setPaneOpen(false);
  };

  const onRowKeyDown = (id: string, event: KeyboardEvent) => {
    if (event.target !== event.currentTarget) return;
    const index = filtered.findIndex((c) => c.id === id);
    if (index === -1) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const nextIndex =
        event.key === 'ArrowDown'
          ? Math.min(index + 1, filtered.length - 1)
          : event.key === 'ArrowUp'
            ? Math.max(index - 1, 0)
            : event.key === 'Home'
              ? 0
              : filtered.length - 1;
      const next = filtered[nextIndex];
      if (!next) return;
      setFocusedId(next.id);
      rowButtons.current.get(next.id)?.focus();
      if (!modal && paneOpen) {
        setSelectedId(next.id);
        updateHash(next.id);
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      select(id);
    } else if (event.key === 'Escape' && previewOpen) {
      event.preventDefault();
      event.stopPropagation();
      closePreview();
    }
  };

  const previewOpen = modal ? drawerOpen : paneOpen;
  const selected = selectedId ? conditions.find((c) => c.id === selectedId) : undefined;
  const tabTarget = filtered.some((c) => c.id === focusedId) ? focusedId : filtered[0]?.id;
  const maxBucketCount = selected ? Math.max(...selected.causedBy.buckets.map((b) => b.entries.length), 1) : 1;
  const searchId = 'conditions-find';
  const nameId = 'conditions-preview-name';

  return (
    <div class="conditions-list" data-type="condition" data-preview={!modal && previewOpen && selected ? 'pane' : undefined}>
      <section class="conditions-list__sheet rules-sheet" aria-label="Conditions list">
        <div class="conditions-list__toolbar" role="search">
          <div class="conditions-list__search">
            <SearchIcon />
            <label for={searchId} class="visually-hidden">
              Find a condition
            </label>
            <input
              id={searchId}
              type="search"
              placeholder="Find a condition…"
              value={query}
              onInput={(e) => setQuery((e.currentTarget as HTMLInputElement).value)}
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div class="conditions-list__empty">
            <p class="conditions-list__empty-text">{conditionNoMatches(query.trim())}</p>
            <Button variant="secondary" onClick={() => setQuery('')}>
              Clear search
            </Button>
          </div>
        ) : (
          <ul class="conditions-list__rows">
            {filtered.map((c) => {
              const isSelected = selectedId === c.id;
              return (
                <li
                  key={c.id}
                  ref={(el) => {
                    if (el) rowRefs.current.set(c.id, el);
                    else rowRefs.current.delete(c.id);
                  }}
                  id={`condition-${c.id}`}
                  class="conditions-list__row"
                  data-condition={c.id}
                  data-selected={isSelected || undefined}
                >
                  <Button
                    variant="ghost"
                    class="conditions-list__pick"
                    aria-pressed={isSelected}
                    tabIndex={c.id === tabTarget ? 0 : -1}
                    ref={(el: HTMLButtonElement | null) => {
                      if (el) rowButtons.current.set(c.id, el);
                      else rowButtons.current.delete(c.id);
                    }}
                    onClick={() => select(c.id)}
                    onFocus={() => setFocusedId(c.id)}
                    onKeyDown={(e) => onRowKeyDown(c.id, e)}
                  >
                    <span class="conditions-list__name">{c.name}</span>
                    <span class="conditions-list__summary">
                      <span class="conditions-list__count">{c.effectCount}</span>
                      {c.effectSummary && <span class="conditions-list__effects-line"> · {c.effectSummary}</span>}
                    </span>
                  </Button>
                  {c.includes.length > 0 && (
                    <div class="conditions-list__includes">
                      <span class="conditions-list__includes-label">Includes</span>
                      {c.includes.map((inc) => (
                        <Button
                          key={inc.id}
                          variant="secondary"
                          class="conditions-list__chip"
                          onClick={() => select(inc.id, { scroll: true })}
                        >
                          {inc.name}
                        </Button>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <PreviewShell
        id="conditions-preview"
        labelledBy={nameId}
        open={previewOpen && selected !== undefined}
        modal={modal}
        onClose={closePreview}
        returnFocus={() => (selectedId ? rowButtons.current.get(selectedId) : undefined)}
        type="condition"
        scrollKey={selected?.id}
        head={
          selected && (
            <div class="preview-pane__intro">
              <div class="preview-pane__top">
                <p class="preview-pane__key">Condition</p>
                <Button variant="ghost" class="preview-pane__close" label="Close preview" onClick={closePreview}>
                  <CloseIcon />
                </Button>
              </div>
              <h2 class="preview-pane__name" id={nameId}>
                {selected.name}
              </h2>
              {selected.includes.length > 0 && (
                <div class="conditions-list__includes">
                  <span class="conditions-list__includes-label">Includes</span>
                  {selected.includes.map((inc) => (
                    <Button
                      key={inc.id}
                      variant="secondary"
                      class="conditions-list__chip"
                      onClick={() => select(inc.id, { scroll: true })}
                    >
                      {inc.name}
                    </Button>
                  ))}
                </div>
              )}
              <div class="preview-pane__actions">
                <Button
                  variant="secondary"
                  class="conditions-preview__copy"
                  aria-label={conditionCopyLabel(selected.name)}
                  onClick={() => void copySectionLink(`condition-${selected.id}`, selected.name)}
                >
                  <LinkIcon /> Copy link
                </Button>
              </div>
            </div>
          )
        }
        foot={
          <p class="preview-pane__foot-line">
            <span>{sourceLabel}</span>
            <span class="preview-pane__hint">
              <Kbd>Esc</Kbd> closes
            </span>
          </p>
        }
      >
        {selected && (
          <div class="conditions-preview__body" tabIndex={0}>
            <div class="conditions-preview__effects">
              <p>{selected.intro}</p>
              {selected.effects.map((effect) => (
                <div key={effect.name} class="rules-text" dangerouslySetInnerHTML={{ __html: effect.html }} />
              ))}
            </div>

            <div class="conditions-preview__caused-by">
              <div class="conditions-preview__caused-head">
                <h3 class="conditions-preview__caused-title">Caused by</h3>
                <span class="conditions-preview__caused-total">{selected.causedBy.totalLabel}</span>
              </div>
              {selected.causedBy.buckets.length === 0 ? (
                <p class="conditions-preview__empty">{conditionNoCausedBy()}</p>
              ) : (
                <div class="conditions-preview__buckets">
                  {selected.causedBy.buckets.map((bucket) => (
                    <Details
                      key={`${selected.id}-${bucket.label}`}
                      class="conditions-preview__bucket"
                      summary={
                        <span class="conditions-preview__bucket-row" data-type={bucket.type}>
                          <span class="conditions-preview__bucket-label">{bucket.label}</span>
                          <span class="conditions-preview__bar" aria-hidden="true">
                            <span
                              class="conditions-preview__bar-fill"
                              style={{ width: `${Math.round((bucket.entries.length / maxBucketCount) * 100)}%` }}
                            />
                          </span>
                          <span class="conditions-preview__bucket-count">{bucket.entries.length.toLocaleString('en')}</span>
                        </span>
                      }
                    >
                      <ul class="entry-rows conditions-preview__entries">
                        {bucket.entries.map((entry) => (
                          <EntryRow
                            key={entry.key}
                            href={`${base}${entry.path}`}
                            name={entry.name}
                            keyLine={entry.keyLine}
                            type={entry.type}
                            source={!entry.official ? { official: false, ...(entry.sourceName && { name: entry.sourceName }) } : undefined}
                          />
                        ))}
                      </ul>
                    </Details>
                  ))}
                </div>
              )}
              {selected.causedBy.immuneCreatureCount > 0 && selected.causedBy.immuneUrl && (
                <p class="conditions-preview__immune">
                  <a href={`${base}${selected.causedBy.immuneUrl}`}>
                    {selected.causedBy.immuneLabel} <span aria-hidden="true">→</span>
                  </a>
                </p>
              )}
            </div>
          </div>
        )}
      </PreviewShell>
    </div>
  );
}
