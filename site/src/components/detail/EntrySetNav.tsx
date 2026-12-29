// Detail page set navigation (docs/site/detail.md#detail-page, docs/site/shell.md#breadcrumbs): resolves the
// reader's set from session storage or the type's saved/default filters, renders the pager beside the
// breadcrumb (the previous entry, this one's place in the set, and the next), updates the breadcrumb's
// middle item, handles Reset filters when outside the set, and wires swipe and ←/→ navigation.
import { useEffect, useRef, useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import ChevronLeftIcon from '#site/icons/ChevronLeft.tsx';
import ChevronRightIcon from '#site/icons/ChevronRight.tsx';
import { breadcrumbTrail } from '#site/lib/shell/breadcrumb.ts';
import { syncBreadcrumb } from '../shell/breadcrumb-list.ts';
import {
  detailBreadcrumb,
  hasOpenOverlay,
  inRangeInput,
  inSideScroller,
  pagerKeyDirection,
  resetDetailFilters,
  resolveDetailSet,
  swipeDirection,
  type DetailEntry,
  type ResolvedSet,
} from '#site/lib/detail/set.ts';
import { NO_FACET_DATA, type FacetData, type LibraryRecord, type Registry } from '#site/lib/gallery/config.ts';
import { clearSet } from '#site/lib/gallery/preview.ts';
import { loadLibrary } from '#site/lib/data/library-view.ts';
import { getReviewsProvider } from '#site/lib/reviews/provider.ts';
import { withRatings } from '#site/lib/gallery/ratings.ts';
import { showToast } from '#site/lib/shared/toast.ts';
import Button from '../shared/Button.tsx';
import './detail-nav.css';

export interface EntrySetNavProps {
  /** The site base URL, ending in `/`. */
  base: string;
  /** The current detail page's entry. */
  entry: DetailEntry;
  /** Ref targets' names and groups, for filter labels. */
  facetData?: FacetData;
  /** Preloaded records; for tests. */
  records?: LibraryRecord[];
  /** Navigation callback for ←/→ and swipe; defaults to `window.location.assign`. */
  onNavigate?: (url: string) => void;
}

const registry = registryJson as unknown as Registry;

/** Reader-facing text when the entry is outside the type's current filters. */
const outsideText = (filters: string): string => (filters ? `Not in your current filters (${filters})` : 'Not in your current filters');

export default function EntrySetNav({ base, entry, facetData = NO_FACET_DATA, records: given, onNavigate }: EntrySetNavProps) {
  const [records, setRecords] = useState<LibraryRecord[] | undefined>(given);
  const [resolved, setResolved] = useState<ResolvedSet | undefined>(() =>
    given ? resolveDetailSet(entry, given, registry, facetData, base) : undefined,
  );
  const setLinkRef = useRef<HTMLAnchorElement>(null);
  const focusSetLink = useRef(false);

  // Load library.json once (shared with HeaderActions) when records aren't supplied by tests.
  useEffect(() => {
    if (given) return;
    let active = true;
    loadLibrary(base)
      .then((all) => {
        if (!active) return;
        setRecords(all);
        setResolved(resolveDetailSet(entry, withRatings(all, getReviewsProvider().getSnapshot()), registry, facetData, base));
      })
      .catch(() => {
        // Without the index the page renders without a pager or set line.
      });
    return () => {
      active = false;
    };
  }, [base, entry, facetData, given]);

  // Keep the static breadcrumb's middle item in step with the resolved set.
  useEffect(() => {
    if (!resolved) return;
    const path = `${entry.ruleset}/${entry.type}/${entry.id}/`;
    const trail = breadcrumbTrail(registry, path, entry.name);
    if (trail) syncBreadcrumb(detailBreadcrumb(trail, resolved, base));
  }, [resolved, entry, base]);

  // After Reset filters, move focus to the entry's place in the set.
  useEffect(() => {
    if (!focusSetLink.current || resolved?.kind !== 'in') return;
    focusSetLink.current = false;
    setLinkRef.current?.focus();
  }, [resolved]);

  // Listen after the document's preview handler. Only following a margin link to another page
  // in this tab should clear the set so the destination can use its own type's filters.
  useEffect(() => {
    const margin = document.querySelector<HTMLElement>('.entry-margin');
    if (!margin) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!link || !margin.contains(link) || (link.target && link.target !== '_self')) return;
      if (link.pathname === window.location.pathname && link.search === window.location.search) return;
      clearSet();
    };
    window.addEventListener('click', onClick);
    return () => window.removeEventListener('click', onClick);
  }, []);

  // ← / → and quick horizontal swipe navigate to previous / next in the set.
  useEffect(() => {
    if (resolved?.kind !== 'in') return;
    const { prev, next } = resolved;
    if (!prev && !next) return;
    const go = (dir: 'prev' | 'next') => {
      const target = dir === 'prev' ? prev : next;
      if (!target) return;
      if (onNavigate) onNavigate(target.url);
      else window.location.assign(target.url);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const dir = pagerKeyDirection(event, document);
      if (!dir) return;
      const target = dir === 'prev' ? prev : next;
      if (!target) return;
      event.preventDefault();
      go(dir);
    };

    let start: { x: number; y: number; time: number } | undefined;
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1 || hasOpenOverlay(document) || inSideScroller(event.target) || inRangeInput(event.target)) {
        start = undefined;
        return;
      }
      const touch = event.touches[0]!;
      start = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    };
    const onTouchCancel = () => {
      start = undefined;
    };
    const onTouchEnd = (event: TouchEvent) => {
      if (!start || event.changedTouches.length !== 1) {
        start = undefined;
        return;
      }
      const touch = event.changedTouches[0]!;
      const dir = swipeDirection(touch.clientX - start.x, touch.clientY - start.y, Date.now() - start.time);
      start = undefined;
      if (dir) go(dir);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchCancel, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [resolved, onNavigate]);

  if (!resolved) return null;

  if (resolved.kind === 'out') {
    const onReset = () => {
      if (!records) return;
      const reset = resetDetailFilters(entry, records, registry, facetData, base);
      if (!reset) return;
      const { resolved: next, toast } = reset;
      focusSetLink.current = true;
      setResolved(next);
      showToast(toast);
    };
    return (
      <p class="entry-set-line entry-set-line--outside">
        <span class="entry-set-line__note">{outsideText(resolved.filters)}</span>
        <Button variant="secondary" class="entry-set-line__reset" onClick={onReset}>
          Reset filters
        </Button>
      </p>
    );
  }

  // Alone in an unfiltered list, an entry has no place worth giving.
  if (resolved.total === 1 && !resolved.narrowedBy) return null;
  const { prev, next } = resolved;
  return (
    <nav class="entry-pager" aria-label="In this set">
      {prev && (
        <a class="entry-pager__link entry-pager__prev" href={prev.url} rel="prev" title={`Previous: ${prev.name}`} aria-label={`Previous: ${prev.name}`}>
          <ChevronLeftIcon />
          <span class="entry-pager__name">{prev.name}</span>
        </a>
      )}
      <a ref={setLinkRef} class="entry-pager__place" href={resolved.href} title={resolved.setLine} aria-label={resolved.setLine}>
        {resolved.place}
        {resolved.narrowedBy && <span class="entry-pager__narrowed"> · {resolved.narrowedBy}</span>}
      </a>
      {next && (
        <a class="entry-pager__link entry-pager__next" href={next.url} rel="next" title={`Next: ${next.name}`} aria-label={`Next: ${next.name}`}>
          <span class="entry-pager__name">{next.name}</span>
          <ChevronRightIcon />
        </a>
      )}
    </nav>
  );
}
