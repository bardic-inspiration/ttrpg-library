// Selectable list with a preview pane (docs/site/rules.md#rules-pages "List view"): a rules page's
// conditions, weapon masteries, or glossary, a campaign's characters, lore, and maps, and the table of
// a `:::preview-list` directive. Its items, their related group ("Caused by", "Used by"), and the
// optional A–Z rail come from the data (`lib/rules/list.ts`). A list with room for it keeps a preview
// open beside it, so the list is one width whatever is picked; a narrower one opens the preview over it.
// Renders nothing until mounted so without JavaScript the <noscript> reference sections stand alone.
import { Fragment } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import SearchField from '../shared/SearchField.tsx';
import Sheet from '../shared/Sheet.tsx';
import { hashId } from '#site/lib/detail/hash-target.ts';
import { fold } from '#lib/text.ts';
import { bracketed } from '#site/lib/rules/name-tag.ts';
import { railLetter, type PreviewListConfig, type PreviewListItem } from '#site/lib/rules/list.ts';
import { capitalize, sayText } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import Button from '../shared/Button.tsx';
import CopyLinkButton from '../shared/CopyLinkButton.tsx';
import { Chip } from '../shared/Controls.tsx';
import { Details, DisclosureButton } from '../shared/Disclosure.tsx';
import EntryRow from '../shared/EntryRow.tsx';
import Kbd from '../shared/Kbd.tsx';
import PanelHead from '../shared/PanelHead.tsx';
import PreviewShell, { usePaneQuery } from '../shared/PreviewShell.tsx';
import './preview-list.css';

export interface PreviewListProps {
  items: PreviewListItem[];
  config: PreviewListConfig;
  /** Site base URL ending in `/`. */
  base: string;
  /** Official source label for the preview footer (e.g. "SRD 5.2"). */
  sourceLabel: string;
  /** Explicit modal override for tests; by default the list's own width decides (`PANE_MIN_REM`). */
  modal?: boolean;
  /** Accordion mode: a chevron beside the heading closes the list under it (open at first). Needs a heading. */
  accordion?: boolean;
  /** Render immediately without waiting for mount; for SSR tests. */
  ready?: boolean;
}

/** Extracts a known item id from `#<type>-<id>`, or undefined. */
export function itemFromHash(hash: string, type: string, ids: ReadonlySet<string>): string | undefined {
  const target = hashId(hash);
  const prefix = `${type}-`;
  const id = target.startsWith(prefix) ? target.slice(prefix.length) : undefined;
  return id !== undefined && ids.has(id) ? id : undefined;
}

/** From this width, in rem, a list has room for its preview beside it; a narrower one opens the preview over it. */
export const PANE_MIN_REM = 49;

const scroller = (): HTMLElement => (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
/** How far, in pixels, a press on the rail travels before it is a drag instead of a click or tap. */
const GLIDE_SLOP = 4;
const matches = (item: PreviewListItem, query: string) => fold(item.name).includes(query) || fold(item.summary ?? '').includes(query) || (item.tag !== undefined && fold(bracketed(item.tag)).includes(query));

export default function PreviewList({ items, config, base, sourceLabel, modal: modalOverride, accordion = false, ready: initialReady = false }: PreviewListProps) {
  // Whether the list has room for the pane: unknown until it's measured, and the preview waits for it.
  const [roomy, setRoomy] = useState<boolean | undefined>(modalOverride === undefined ? undefined : !modalOverride);
  const modal = modalOverride ?? !roomy;
  const measured = modalOverride !== undefined || roomy !== undefined;
  // A list too narrow for the pane on a page that is wide (a text's column): its dialog is a drawer at the right.
  const widePage = usePaneQuery();
  const prefix = `${config.type}-`;
  const ids = useMemo(() => new Set(items.filter((c) => !c.href).map((c) => c.id)), [items]);
  const initialHash = typeof window === 'undefined' ? undefined : itemFromHash(window.location.hash, config.type, ids);

  const [ready, setReady] = useState(initialReady);
  const [listOpen, setListOpen] = useState(true);
  const collapsible = accordion && config.heading !== undefined;
  const shut = collapsible && !listOpen;
  const [query, setQuery] = useState('');
  const [pickedId, setSelectedId] = useState<string | undefined>(initialHash);
  const [focusedId, setFocusedId] = useState<string | undefined>(() => initialHash ?? items[0]?.id);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(() => initialHash !== undefined);
  const [scrollNonce, setScrollNonce] = useState(0);
  const [tops, setTops] = useState<Record<string, number>>({});
  const [letter, setLetter] = useState<string | undefined>();
  const [glide, setGlide] = useState<{ x: number; y: number } | undefined>();

  const pendingScroll = useRef<string | undefined>(initialHash);
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const rowButtons = useRef(new Map<string, HTMLElement>());
  const searchRef = useRef<HTMLInputElement>(null);
  const rowsRef = useRef<HTMLUListElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const pressed = useRef<{ x: number; y: number } | undefined>(undefined);
  const gliding = useRef(false);
  const glided = useRef(false);

  const foldedQuery = fold(query.trim());
  const filtered = useMemo(() => (foldedQuery === '' ? items : items.filter((c) => matches(c, foldedQuery))), [items, foldedQuery]);
  // Filtering can hide the selected row. Keep its hash and pick for when the query clears.
  const picked = pickedId && filtered.find((c) => c.id === pickedId);
  const selected = picked || (modal ? undefined : filtered.find((c) => !c.href));
  const selectedId = selected?.id;
  const railOn = config.rail && filtered.length > 0;
  const letters = useMemo(() => {
    const first = new Map<string, string>();
    for (const item of filtered) {
      const l = railLetter(item.name);
      if (!first.has(l)) first.set(l, item.id);
    }
    return first;
  }, [filtered]);

  useEffect(() => {
    setReady(true);
  }, []);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (modalOverride !== undefined || !root) return;
    const measure = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      setRoomy(root.getBoundingClientRect().width >= PANE_MIN_REM * rem);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [ready, modalOverride]);

  // A wide pane keeps its selection but carries no modal request into a narrower layout.
  useEffect(() => {
    if (!modal) setDrawerOpen(false);
  }, [modal]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => {
      const id = itemFromHash(window.location.hash, config.type, ids);
      if (!id) return;
      pendingScroll.current = id;
      setScrollNonce((n) => n + 1);
      const q = fold(query.trim());
      const item = items.find((c) => c.id === id);
      if (q !== '' && item && !matches(item, q)) setQuery('');
      setSelectedId(id);
      setFocusedId(id);
      setDrawerOpen(modal);
      setListOpen(true);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [ids, items, query, config.type, modal]);

  useEffect(() => {
    if (!ready || !pendingScroll.current) return;
    const id = pendingScroll.current;
    const row = rowRefs.current.get(id);
    if (row) {
      pendingScroll.current = undefined;
      row.scrollIntoView?.({ block: 'nearest' });
    }
  }, [ready, query, selectedId, scrollNonce]);

  // The rail's medals sit at the first row of each letter; the current one follows the page's scroll.
  useEffect(() => {
    const list = rowsRef.current;
    if (!railOn || !list) return;
    const measure = () => {
      const base = list.getBoundingClientRect().top;
      const next: Record<string, number> = {};
      for (const li of list.children) {
        const l = li.getAttribute('data-letter');
        if (!l || next[l] !== undefined) continue;
        const name = li.querySelector('.preview-list__name')?.getBoundingClientRect();
        if (name) next[l] = name.top + name.height / 2 - base;
      }
      setTops((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    const track = () => {
      const top = list.getBoundingClientRect().top;
      let current: string | undefined;
      for (const li of list.children) {
        if (top + (li as HTMLElement).offsetTop <= window.innerHeight * 0.25) current = li.getAttribute('data-letter') ?? current;
      }
      setLetter((prev) => (current ?? list.children[0]?.getAttribute('data-letter') ?? prev) || undefined);
    };
    measure();
    track();
    window.addEventListener('scroll', track, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('scroll', track);
      window.removeEventListener('resize', measure);
    };
  }, [railOn, filtered, ready, selectedId, modal]);

  if (!ready) return null;

  const updateHash = (id: string) => {
    if (typeof window === 'undefined') return;
    const nextHash = `#${encodeURIComponent(prefix + id)}`;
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
    setDrawerOpen(modal);
    updateHash(id);
  };

  // Only the dialog closes: the pane beside the list stays, so the list keeps its width.
  const closePreview = modal ? () => setDrawerOpen(false) : undefined;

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
      if (!modal && !next.href) {
        setSelectedId(next.id);
        updateHash(next.id);
      }
    } else if (filtered[index]?.href) {
      return;
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      select(id);
    } else if (event.key === 'Escape' && closePreview && drawerOpen) {
      event.preventDefault();
      event.stopPropagation();
      closePreview();
    }
  };

  const jumpTo = (l: string) => {
    const id = letters.get(l);
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (id) rowRefs.current.get(id)?.scrollIntoView?.({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
  };

  // Gliding on the rail scrolls the page like a scroll bar: the pointer's height in the window is how
  // far down the page it goes, wherever the pointer is sideways. Leaving the window cancels it. A
  // press that stays put is a click, which belongs to the medal under it.
  const glideTo = (event: PointerEvent) => {
    const page = scroller();
    page.scrollTop = Math.min(1, Math.max(0, event.clientY / window.innerHeight)) * (page.scrollHeight - window.innerHeight);
    setGlide({ x: event.clientX, y: event.clientY });
  };
  const onRailDown = (event: PointerEvent) => {
    pressed.current = { x: event.clientX, y: event.clientY };
    glided.current = false;
  };
  const onRailMove = (event: PointerEvent) => {
    const from = pressed.current;
    if (!from) return;
    if (!gliding.current) {
      if (Math.hypot(event.clientX - from.x, event.clientY - from.y) < GLIDE_SLOP) return;
      gliding.current = true;
      glided.current = true;
      (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    }
    if (event.clientX < 0 || event.clientY < 0 || event.clientX > window.innerWidth || event.clientY > window.innerHeight) {
      stopGlide(event);
      return;
    }
    glideTo(event);
  };
  const stopGlide = (event?: PointerEvent) => {
    pressed.current = undefined;
    gliding.current = false;
    if (event) (event.currentTarget as HTMLElement).releasePointerCapture?.(event.pointerId);
    setGlide(undefined);
  };
  // The click that ends a drag is not a medal's: the page stays where the glide left it.
  const onRailClick = (event: MouseEvent) => {
    if (!glided.current || event.detail === 0) return;
    glided.current = false;
    event.stopPropagation();
  };

  const previewOpen = measured && selected !== undefined && !shut && (modal ? drawerOpen : true);
  const tabTarget = filtered.some((c) => c.id === focusedId) ? focusedId : filtered[0]?.id;
  const related = selected?.related;
  const maxBucketCount = related ? Math.max(...related.buckets.map((b) => b.entries.length), 1) : 1;
  const searchId = `${prefix}find`;
  const nameId = `${prefix}preview-name`;
  const currentLetter = letter && letters.has(letter) ? letter : [...letters.keys()][0];

  const chips = (item: PreviewListItem) =>
    item.includes.length > 0 && (
      <div class="preview-list__includes">
        <span class="preview-list__includes-label">{sayText('list.includes')}</span>
        {item.includes.map((inc) => (
          <Chip key={inc.id} tone="type" class="preview-list__chip" onPress={() => select(inc.id, { scroll: true })}>
            {inc.name}
          </Chip>
        ))}
      </div>
    );

  return (
    <div ref={rootRef} class="preview-list" data-type={config.type} data-preview={!modal && !shut ? 'pane' : undefined}>
      <Sheet as="section" class="preview-list__sheet" label={`${config.nouns} list`}>
        {config.heading && (
          <header class="preview-list__heading" data-shut={shut || undefined}>
            <h2 class="preview-list__title">
              {collapsible ? (
                <DisclosureButton class="preview-list__toggle" controls={`${prefix}toolbar`} open={listOpen} onToggle={setListOpen} label={config.heading.title} />
              ) : (
                config.heading.title
              )}
            </h2>
            {config.heading.html && !shut && <div class="rules-text" dangerouslySetInnerHTML={{ __html: config.heading.html }} />}
          </header>
        )}
        <div class="preview-list__toolbar" id={`${prefix}toolbar`} role="search" hidden={shut}>
          <SearchField inputRef={searchRef} class="preview-list__search" id={searchId} label={`Find ${config.a}`} placeholder={`Find ${config.a}…`} value={query} onInput={setQuery} />
        </div>

        {filtered.length === 0 ? (
          <div class="preview-list__empty" hidden={shut}>
            <p class="preview-list__empty-text" role="status">{sayText('list.noMatches', { nouns: config.nouns, query: query.trim() })}</p>
            <Button variant="secondary" onClick={() => {
              setQuery('');
              searchRef.current?.focus();
            }}>
              {sayText('list.clearSearch')}
            </Button>
          </div>
        ) : (
          <div class="preview-list__body" hidden={shut}>
            {railOn && (
              <nav
                class="preview-list__rail"
                aria-label="Jump to letter"
                onPointerDown={onRailDown}
                onPointerMove={onRailMove}
                onPointerUp={() => stopGlide()}
                onPointerCancel={() => stopGlide()}
                onPointerLeave={() => {
                  if (!gliding.current) pressed.current = undefined;
                }}
                onClickCapture={onRailClick}
              >
                {[...letters.keys()].map((l) =>
                  tops[l] === undefined ? null : (
                    <Button
                      key={l}
                      variant="ghost"
                      class="preview-list__medal"
                      style={{ insetBlockStart: `${tops[l]}px` }}
                      aria-label={`Jump to ${l}`}
                      aria-current={l === currentLetter ? 'true' : undefined}
                      onClick={() => jumpTo(l)}
                    >
                      <span class="preview-list__mark">{l}</span>
                    </Button>
                  ),
                )}
              </nav>
            )}
            <ul class="preview-list__rows" ref={rowsRef}>
              {filtered.map((c, index) => {
                const isSelected = selectedId === c.id;
                const heading = c.group !== undefined && c.group !== filtered[index - 1]?.group;
                return (
                  <Fragment key={c.id}>
                  {heading && (
                    <li class="preview-list__group">
                      <h3 class="preview-list__group-title">{c.group}</h3>
                    </li>
                  )}
                  <li
                    ref={(el) => {
                      if (el) rowRefs.current.set(c.id, el);
                      else rowRefs.current.delete(c.id);
                    }}
                    id={`${prefix}${c.id}`}
                    class="preview-list__row"
                    data-letter={railLetter(c.name)}
                    data-selected={isSelected || undefined}
                    style={c.depth ? { '--preview-list-depth': c.depth } : undefined}
                  >
                    {c.href !== undefined ? (
                      <a
                        class="preview-list__pick preview-list__link"
                        href={`${base}${c.href}`}
                        tabIndex={c.id === tabTarget ? 0 : -1}
                        ref={(el) => {
                          if (el) rowButtons.current.set(c.id, el);
                          else rowButtons.current.delete(c.id);
                        }}
                        onFocus={() => setFocusedId(c.id)}
                        onKeyDown={(e) => onRowKeyDown(c.id, e)}
                      >
                        <span class="preview-list__name">
                          {c.name}
                          {c.tag && <span class="preview-list__tag"> {bracketed(c.tag)}</span>}
                        </span>
                        <span aria-hidden="true">→</span>
                      </a>
                    ) : (
                    <Button
                      variant="ghost"
                      class="preview-list__pick"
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
                      <span class="preview-list__top">
                        <span class="preview-list__name">
                          {c.name}
                          {c.tag && <span class="preview-list__tag"> {bracketed(c.tag)}</span>}
                        </span>
                        {c.markHtml && <span class="preview-list__mark-slot" dangerouslySetInnerHTML={{ __html: c.markHtml }} />}
                      </span>
                      {(c.count || c.summary) && (
                        <span class="preview-list__summary">
                          {c.count && <span class="preview-list__count">{c.count}</span>}
                          {c.count && c.summary && ' · '}
                          {c.summary &&
                            (c.summaryHtml !== undefined ? (
                              <span class="preview-list__effects-line" dangerouslySetInnerHTML={{ __html: c.summaryHtml }} />
                            ) : (
                              <span class="preview-list__effects-line">{c.summary}</span>
                            ))}
                        </span>
                      )}
                    </Button>
                    )}
                    {chips(c)}
                  </li>
                  </Fragment>
                );
              })}
            </ul>
          </div>
        )}
      </Sheet>

      {glide && railOn && (
        <div class="preview-list__bubble" aria-hidden="true" style={{ '--glide-x': `${glide.x}px`, '--glide-y': `${glide.y}px` }}>
          {currentLetter}
        </div>
      )}

      <PreviewShell
        id={`${prefix}preview`}
        class="rules-preview"
        labelledBy={nameId}
        open={previewOpen}
        modal={modal}
        placement={widePage ? 'right' : 'bottom'}
        onClose={closePreview}
        returnFocus={() => (selectedId ? rowButtons.current.get(selectedId) : undefined)}
        type={config.type}
        scrollKey={selected?.id}
        head={
          selected && (
            <PanelHead
              eyebrow={capitalize(config.noun)}
              title={
                <>
                  {selected.name}
                  {selected.tag && <span class="preview-list__tag"> {bracketed(selected.tag)}</span>}
                </>
              }
              titleId={nameId}
              onClose={closePreview}
              closeLabel="Close preview"
            >
              {chips(selected)}
              <div class="preview-pane__actions">
                <CopyLinkButton
                  variant="labeled"
                  buttonVariant="secondary"
                  class="rules-preview__copy"
                  label={sayText('list.copyLink', { name: selected.name })}
                  target={`${prefix}${selected.id}`}
                  title={selected.name}
                />
              </div>
            </PanelHead>
          )
        }
        foot={
          modal || sourceLabel !== '' ? (
            <p class="preview-pane__foot-line">
              <span>{sourceLabel}</span>
              {modal && (
                <span class="preview-pane__hint">
                  <Kbd>Esc</Kbd> closes
                </span>
              )}
            </p>
          ) : undefined
        }
      >
        {selected && (
          <div class="rules-preview__body" tabIndex={0}>
            <div class="rules-preview__effects">
              {selected.intro && <p>{selected.intro}</p>}
              {selected.bodyHtml.map((html, i) => (
                <div key={i} class="rules-text" dangerouslySetInnerHTML={{ __html: html }} />
              ))}
            </div>

            {related && (
              <div class="rules-preview__caused-by">
                <div class="rules-preview__caused-head">
                  <h3 class="rules-preview__caused-title">{related.title}</h3>
                  <span class="rules-preview__caused-total">{related.totalLabel}</span>
                </div>
                {related.buckets.length === 0 ? (
                  <p class="rules-preview__empty">{related.emptyLabel}</p>
                ) : related.flat ? (
                  <ul class="entry-rows rules-preview__entries">
                    {related.buckets.flatMap((bucket) => bucket.entries).map((entry) => (
                      <EntryRow
                        key={entry.key}
                        href={`${base}${entry.path}`}
                        name={entry.name}
                        keyLine={entry.keyLine}
                        type={entry.type}
                        rarity={entry.rarity}
                        source={!entry.official ? { official: false, ...(entry.sourceName && { name: entry.sourceName }) } : undefined}
                      />
                    ))}
                  </ul>
                ) : (
                  <div class="rules-preview__buckets">
                    {related.buckets.map((bucket) => (
                      <Details
                        key={`${selected.id}-${bucket.label}`}
                        class="rules-preview__bucket"
                        summary={
                          <span class="rules-preview__bucket-row" data-type={bucket.type}>
                            <span class="rules-preview__bucket-label">{bucket.label}</span>
                            <span class="rules-preview__bar" aria-hidden="true">
                              <span class="rules-preview__bar-fill" style={{ width: `${Math.round((bucket.entries.length / maxBucketCount) * 100)}%` }} />
                            </span>
                            <span class="rules-preview__bucket-count">{bucket.entries.length.toLocaleString('en')}</span>
                          </span>
                        }
                      >
                        <ul class="entry-rows rules-preview__entries">
                          {bucket.entries.map((entry) => (
                            <EntryRow
                              key={entry.key}
                              href={`${base}${entry.path}`}
                              name={entry.name}
                              keyLine={entry.keyLine}
                              type={entry.type}
                              rarity={entry.rarity}
                              source={!entry.official ? { official: false, ...(entry.sourceName && { name: entry.sourceName }) } : undefined}
                            />
                          ))}
                        </ul>
                      </Details>
                    ))}
                  </div>
                )}
                {related.link && (
                  <p class="rules-preview__immune">
                    <a href={`${base}${related.link.url}`}>
                      {related.link.label} <span aria-hidden="true">→</span>
                    </a>
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </PreviewShell>
    </div>
  );
}
