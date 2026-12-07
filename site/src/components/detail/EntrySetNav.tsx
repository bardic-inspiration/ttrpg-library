// Detail page set navigation (docs/site.md#detail-page, docs/site.md#breadcrumbs): resolves the
// reader's set from session storage or the type's saved/default filters, renders the previous and
// next pager buttons beside the breadcrumb and the set line under it, updates the breadcrumb's
// middle item, handles Reset filters when outside the set, and wires swipe and ←/→ navigation.
import { useEffect, useRef, useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import ChevronLeftIcon from '../../icons/ChevronLeft.tsx';
import ChevronRightIcon from '../../icons/ChevronRight.tsx';
import { breadcrumbTrail } from '../../lib/breadcrumb.ts';
import {
  detailBreadcrumb,
  hasOpenOverlay,
  inRangeInput,
  inScrollableTable,
  pagerKeyDirection,
  resetDetailFilters,
  resolveDetailSet,
  swipeDirection,
  type DetailEntry,
  type ResolvedCrumb,
  type ResolvedSet,
} from '../../lib/detail-set.ts';
import { NO_FACET_DATA, type FacetData, type LibraryRecord, type Registry } from '../../lib/gallery/config.ts';
import { clearSet } from '../../lib/gallery/preview.ts';
import { loadLibrary } from '../../lib/library-view.ts';
import { showToast } from '../../lib/toast.ts';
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

/** Syncs the static `<nav class="breadcrumb">` list to the resolved set's breadcrumb trail. */
function syncBreadcrumb(crumbs: ResolvedCrumb[]): void {
  const list = document.querySelector<HTMLOListElement>('.detail-nav .breadcrumb__list');
  if (!list) return;
  list.replaceChildren(
    ...crumbs.map((crumb, i) => {
      const li = document.createElement('li');
      li.className = 'breadcrumb__item';
      if (i > 0) {
        const sep = document.createElement('span');
        sep.className = 'breadcrumb__separator';
        sep.setAttribute('aria-hidden', 'true');
        sep.textContent = '/';
        li.appendChild(sep);
      }
      if (crumb.href !== undefined) {
        const a = document.createElement('a');
        a.href = crumb.href;
        a.textContent = crumb.label;
        li.appendChild(a);
      } else {
        const span = document.createElement('span');
        span.setAttribute('aria-current', 'page');
        span.textContent = crumb.label;
        li.appendChild(span);
      }
      return li;
    }),
  );
}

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
        setResolved(resolveDetailSet(entry, all, registry, facetData, base));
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

  // After Reset filters, move focus to the newly rendered set line link.
  useEffect(() => {
    if (!focusSetLink.current || resolved?.kind !== 'in') return;
    focusSetLink.current = false;
    setLinkRef.current?.focus();
  }, [resolved]);

  // Clicking a margin link to another page clears the stored set so the target detail page uses its
  // own type's filters. An "On this page" link stays on this page, so the set is kept.
  useEffect(() => {
    const margin = document.querySelector<HTMLElement>('.entry-margin');
    if (!margin) return;
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href]');
      if (!link) return;
      if (link.pathname === window.location.pathname && link.search === window.location.search) return;
      clearSet();
    };
    margin.addEventListener('click', onClick);
    return () => margin.removeEventListener('click', onClick);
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
      if (event.touches.length !== 1 || hasOpenOverlay(document) || inScrollableTable(event.target) || inRangeInput(event.target)) {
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

  return (
    <>
      {(resolved.prev || resolved.next) && (
        <nav class="entry-pager" aria-label="In this set">
          {resolved.prev && (
            <a
              class="entry-pager__button entry-pager__prev"
              href={resolved.prev.url}
              rel="prev"
              title={`Previous: ${resolved.prev.name}`}
              aria-label={`Previous: ${resolved.prev.name}`}
            >
              <ChevronLeftIcon />
              <span class="entry-pager__name">{resolved.prev.name}</span>
            </a>
          )}
          {resolved.next && (
            <a
              class="entry-pager__button entry-pager__next"
              href={resolved.next.url}
              rel="next"
              title={`Next: ${resolved.next.name}`}
              aria-label={`Next: ${resolved.next.name}`}
            >
              <span class="entry-pager__name">{resolved.next.name}</span>
              <ChevronRightIcon />
            </a>
          )}
        </nav>
      )}
      <p class="entry-set-line">
        <a ref={setLinkRef} class="entry-set-line__link" href={resolved.href}>
          {resolved.setLine}
        </a>
      </p>
    </>
  );
}
