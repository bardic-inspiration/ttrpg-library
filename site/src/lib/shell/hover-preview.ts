// Rule and entry hover/click previews (docs/site/search.md#rule-and-entry-previews): target detection,
// excluded-container checks, timing constants, and viewport-clamped placement math.

/** Hover delay for a rule link, in ms. */
export const RULE_HOVER_MS = 220;
/** Hover delay for an entry link, in ms. */
export const ENTRY_HOVER_MS = 380;
/** Grace delay before closing after pointer leaves both link and preview, in ms. */
export const LEAVE_CLOSE_MS = 260;
/** Fallback viewport margin for placed previews, in px; the `--floating-viewport-margin` token wins. */
export const PREVIEW_MARGIN = 12;
/** Fallback gap between the link and its preview, in px; the `--floating-gap` token wins. */
export const PREVIEW_GAP = 6;

/** Containers whose links never open hover or click previews. */
const EXCLUDED_SELECTOR = '#contents, .detail-pager, .breadcrumb, .list-table, .list-cards, .dialog, .search-dialog';

export type PreviewTarget =
  | { kind: 'rule'; page: string; id: string; href: string; anchor: HTMLAnchorElement }
  | { kind: 'entry'; key: string; href: string; anchor: HTMLAnchorElement };

/** Whether `element` sits inside a container that suppresses previews (sidebar, pager, breadcrumb, lists, drawer, search dialog). */
export function isExcludedLink(element: Element): boolean {
  return element.closest(EXCLUDED_SELECTOR) !== null;
}

/** Parses a rule link's page and anchor id from its data attributes or href (`/rules/<page>/#<id>`). */
export function extractRuleLink(anchor: HTMLAnchorElement): { page: string; id: string } | undefined {
  const page = anchor.getAttribute('data-rule-page');
  const id = anchor.getAttribute('data-rule-id');
  if (page && id) return { page, id };
  const href = anchor.getAttribute('href') ?? '';
  const match = /\/rules\/([^/#]+)\/#([^#]+)$/.exec(href);
  return match ? { page: match[1]!, id: match[2]! } : undefined;
}

/** Parses an entry link's `<ruleset>/<type>/<id>` key from its href, given the site base. */
export function extractEntryKey(anchor: HTMLAnchorElement, base = '/'): string | undefined {
  const raw = anchor.getAttribute('href') ?? '';
  const stripped = base !== '/' && raw.startsWith(base) ? raw.slice(base.length) : raw.replace(/^\//, '');
  const match = /^([^/]+)\/([^/]+)\/([^/#]+)\/(?:#.*)?$/.exec(stripped);
  if (!match || match[2] === 'rules' || match[2] === 'sources') return undefined;
  return `${match[1]}/${match[2]}/${match[3]}`;
}

/**
 * Classifies an anchor element as a previewable rule link, a previewable entry link (in rules
 * text), or undefined if it shouldn't trigger a preview.
 */
export function previewTargetFor(target: EventTarget | null, base = '/'): PreviewTarget | undefined {
  if (!(target instanceof Element)) return undefined;
  const anchor = target.closest<HTMLAnchorElement>('a[href]');
  if (!anchor || isExcludedLink(anchor)) return undefined;

  const rule = extractRuleLink(anchor);
  if (rule) {
    // Only rule links in rules text and bookmarks, and margin chips (not headings or navs).
    const isChip = anchor.classList.contains('chip--rule');
    const isRef = anchor.classList.contains('ref-link');
    const inPreview = anchor.closest('.hover-preview') !== null;
    if (isChip || isRef || inPreview) {
      return { kind: 'rule', page: rule.page, id: rule.id, href: anchor.href, anchor };
    }
    return undefined;
  }

  // Entry links in rules text carry `class="ref-link"`.
  if (anchor.classList.contains('ref-link')) {
    const entryKey = extractEntryKey(anchor, base);
    if (entryKey) return { kind: 'entry', key: entryKey, href: anchor.href, anchor };
  }
  return undefined;
}

/** The room kept from the viewport's edge and from the anchor, in px. */
export interface Spacing {
  margin: number;
  gap: number;
}

/** Computes fixed `{ top, left }` coordinates below `rect` (or flipped above if room is tight), clamped `margin` inside the viewport. */
export function computePreviewPosition(
  rect: { top: number; bottom: number; left: number },
  box: { width: number; height: number },
  viewport: { width: number; height: number; top?: number; left?: number },
  { margin, gap }: Spacing = { margin: PREVIEW_MARGIN, gap: PREVIEW_GAP },
): { top: number; left: number } {
  const minTop = (viewport.top ?? 0) + margin;
  const minLeft = (viewport.left ?? 0) + margin;
  const bottom = (viewport.top ?? 0) + viewport.height - margin;
  const right = (viewport.left ?? 0) + viewport.width - margin;
  const below = bottom - rect.bottom - gap;
  const above = rect.top - gap - minTop;
  const preferred = box.height > below && above > below ? rect.top - gap - box.height : rect.bottom + gap;
  const top = Math.max(minTop, Math.min(preferred, bottom - box.height));
  const left = Math.max(minLeft, Math.min(rect.left, right - box.width));
  return { top, left };
}

/** The visible rectangle a panel must stay in: the visual viewport, so an on-screen keyboard is not under it. */
export interface VisibleRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** The least height, in px, a `cover` panel settles for beside its anchor before it covers the anchor instead. */
const COVER_BELOW = 280;

/**
 * Places a click panel against `rect`: below it, or above it when the panel does not fit below and there is more room
 * above (`auto`). A `cover` panel does the same, but with too little room on either side it covers its anchor, for a panel too tall to
 * be of use in a sliver. `keep` holds it to the side it's on. `maxHeight` is the room the panel may scroll within, and the result stays
 * inside `view`, `margin` from its edges.
 */
export function placeClickPanel(
  rect: { top: number; bottom: number; left: number },
  box: { width: number; height: number },
  view: VisibleRect,
  { margin, gap }: Spacing,
  placement: 'below' | 'auto' | 'cover',
  keep?: 'below' | 'above',
): { top: number; left: number; maxHeight: number; side: 'below' | 'above' } {
  const minLeft = view.left + margin;
  const left = Math.min(Math.max(minLeft, rect.left), Math.max(minLeft, view.left + view.width - box.width - margin));
  const below = Math.max(0, view.top + view.height - rect.bottom - gap - margin);
  const above = Math.max(0, rect.top - view.top - gap - margin);
  const side = keep ?? (placement !== 'below' && box.height > below && above > below ? 'above' : 'below');
  const room = side === 'above' ? above : below;
  if (placement === 'cover' && room < Math.min(box.height, COVER_BELOW)) {
    const maxHeight = Math.max(0, view.height - 2 * margin);
    const top = side === 'above' ? view.top + margin : view.top + view.height - margin - Math.min(box.height, maxHeight);
    return { top, left, maxHeight, side };
  }
  if (side === 'above') return { top: rect.top - gap - Math.min(box.height, above), left, maxHeight: above, side };
  return { top: rect.bottom + gap, left, maxHeight: below, side };
}
