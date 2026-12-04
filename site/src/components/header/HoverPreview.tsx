// Rule and entry previews in place (docs/site.md#rule-and-entry-previews): hover preview on fine
// pointers (220ms for rules, 380ms for entries, 260ms leave delay, closes on scroll) and click/tap
// non-modal dialog for rule links with in-preview navigation and "← Back to <rule>".
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { cartKey } from '../../lib/cart.ts';
import { splitNameHeader } from '../../lib/detail.ts';
import { fetchFresh } from '../../lib/fetch-fresh.ts';
import { galleryConfig, type FacetData, type LibraryRecord, type Registry } from '../../lib/gallery/config.ts';
import { footSource, previewUrl } from '../../lib/gallery/preview.ts';
import { keyLine } from '../../lib/key-line.ts';
import { loadRulesIndex, type RulesIndexItem } from '../../lib/palette.ts';
import { phraseBook } from '../../lib/phrases.ts';
import {
  computePreviewPosition,
  ENTRY_HOVER_MS,
  LEAVE_CLOSE_MS,
  previewTargetFor,
  RULE_HOVER_MS,
  type PreviewTarget,
} from '../../lib/preview-popover.ts';
import { typeKey } from '../../lib/type-key.ts';
import Button from '../shared/Button.tsx';

export interface HoverPreviewProps {
  base: string;
  ruleset: string;
  registry: Registry;
  facetData: FacetData;
  loadRecords: () => Promise<LibraryRecord[]>;
}

interface RuleContent {
  kind: 'rule';
  item: RulesIndexItem;
  href: string;
}

interface EntryContent {
  kind: 'entry';
  record: LibraryRecord;
  eyebrow: string;
  subtitle?: string;
  source: string;
}

interface OpenPreview {
  mode: 'hover' | 'dialog';
  anchor: HTMLAnchorElement;
  content: RuleContent | EntryContent;
  history: RuleContent[];
}

const subtitleCache = new Map<string, string | undefined>();

function sourceLabel(record: LibraryRecord, registry: Registry): string {
  if (record.source) return record.source;
  return record.author === 'publisher' ? (registry[record.ruleset]?.label ?? 'Official') : 'Uncollected homebrew';
}

export default function HoverPreview({ base, ruleset, registry, facetData, loadRecords }: HoverPreviewProps) {
  const [open, setOpen] = useState<OpenPreview | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const openTimer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);
  const openRef = useRef<OpenPreview | null>(null);
  openRef.current = open;
  // The preview being loaded: a newer request, or the pointer leaving a hovered link, makes it stale.
  const pending = useRef<{ anchor: HTMLAnchorElement; mode: 'hover' | 'dialog' } | null>(null);

  const clearTimers = () => {
    if (openTimer.current !== undefined) window.clearTimeout(openTimer.current);
    if (closeTimer.current !== undefined) window.clearTimeout(closeTimer.current);
    openTimer.current = undefined;
    closeTimer.current = undefined;
  };

  const closePreview = (refocus = false) => {
    clearTimers();
    const prev = openRef.current;
    setOpen(null);
    if (refocus && prev?.mode === 'dialog') prev.anchor.focus();
  };

  const resolveTarget = async (target: PreviewTarget): Promise<RuleContent | EntryContent | undefined> => {
    if (target.kind === 'rule') {
      const rules = await loadRulesIndex(base, ruleset);
      const item = rules.find((r) => r.page === target.page && r.id === target.id);
      if (!item) return undefined;
      return { kind: 'rule', item, href: `${base}${ruleset}/rules/${item.page}/#${item.id}` };
    }
    const records = await loadRecords();
    const record = records.find((r) => cartKey(r) === target.key);
    if (!record) return undefined;
    const config = galleryConfig(registry, facetData);
    const info = config.types.get(typeKey(record.ruleset, record.type));
    const eyebrow = info ? keyLine(phraseBook(record.ruleset), info, record.facets) : (registry[record.ruleset]?.types[record.type]?.label ?? record.type);
    const fragUrl = previewUrl(base, record);
    let subtitle: string | undefined;
    if (subtitleCache.has(fragUrl)) {
      subtitle = subtitleCache.get(fragUrl);
    } else {
      try {
        const res = await fetchFresh(fragUrl);
        if (res.ok) {
          const split = splitNameHeader(await res.text());
          subtitle = split.subtitle;
        }
      } catch {
        // Subtitle is optional; keep going with summary.
      }
      subtitleCache.set(fragUrl, subtitle);
    }
    return {
      kind: 'entry',
      record,
      eyebrow,
      subtitle,
      source: footSource(record, sourceLabel(record, registry)),
    };
  };

  /** Opens the target's preview; resolves to false when there's nothing to preview. */
  const showTarget = async (target: PreviewTarget, mode: 'hover' | 'dialog', pushHistory = false): Promise<boolean> => {
    const request = { anchor: target.anchor, mode };
    pending.current = request;
    const content = await resolveTarget(target);
    // Superseded or abandoned while loading: open nothing, and don't follow the link either.
    if (pending.current !== request) return true;
    pending.current = null;
    if (!content) return false;
    setOpen((prev) => {
      if (pushHistory && prev && prev.content.kind === 'rule' && content.kind === 'rule') {
        return {
          mode: prev.mode,
          anchor: prev.anchor,
          content,
          history: [...prev.history, prev.content],
        };
      }
      return { mode, anchor: target.anchor, content, history: [] };
    });
    return true;
  };

  // Document-level hover, click, scroll, and outside-click listeners.
  useEffect(() => {
    const isFinePointer = () => typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

    const onPointerOver = (event: PointerEvent) => {
      if (!isFinePointer()) return;
      const el = event.target instanceof Element ? event.target : null;
      if (el && panelRef.current?.contains(el)) {
        if (closeTimer.current !== undefined) {
          window.clearTimeout(closeTimer.current);
          closeTimer.current = undefined;
        }
        return;
      }
      const target = previewTargetFor(event.target, base);
      if (!target) return;
      // Don't replace a pinned click dialog on hover.
      if (openRef.current?.mode === 'dialog') return;
      // Ignore hovering links inside the preview itself.
      if (panelRef.current?.contains(target.anchor)) return;
      clearTimers();
      if (openRef.current?.anchor === target.anchor) return;
      const delay = target.kind === 'rule' ? RULE_HOVER_MS : ENTRY_HOVER_MS;
      openTimer.current = window.setTimeout(() => {
        showTarget(target, 'hover').catch(() => undefined);
      }, delay);
    };

    const onPointerOut = (event: PointerEvent) => {
      if (openRef.current?.mode === 'dialog') return;
      const related = event.relatedTarget instanceof Node ? event.relatedTarget : null;
      const current = openRef.current;
      const loading = pending.current;
      if (related && (panelRef.current?.contains(related) || current?.anchor.contains(related) || loading?.anchor.contains(related))) return;
      if (openTimer.current !== undefined) {
        window.clearTimeout(openTimer.current);
        openTimer.current = undefined;
      }
      if (loading?.mode === 'hover') pending.current = null;
      if (!current) return;
      closeTimer.current = window.setTimeout(() => {
        setOpen((prev) => (prev?.mode === 'hover' ? null : prev));
      }, LEAVE_CLOSE_MS);
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = previewTargetFor(event.target, base);
      if (target?.kind === 'rule') {
        const insidePreview = panelRef.current?.contains(target.anchor) ?? false;
        // Don't intercept the footer's "Open in <page> →" link.
        if (target.anchor.classList.contains('hover-preview__open')) return;
        event.preventDefault();
        clearTimers();
        // The click was taken from the link, so give it back if there's no preview to show.
        const follow = () => window.location.assign(target.anchor.href);
        showTarget(target, 'dialog', insidePreview).then((shown) => shown || follow(), follow);
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (!openRef.current) return;
      const node = event.target instanceof Node ? event.target : null;
      if (node && (panelRef.current?.contains(node) || openRef.current.anchor.contains(node))) return;
      closePreview(true);
    };

    const onScroll = (event: Event) => {
      if (!openRef.current || openRef.current.mode !== 'hover') return;
      const node = event.target instanceof Node ? event.target : null;
      if (node && panelRef.current?.contains(node)) return;
      closePreview(false);
    };

    document.addEventListener('pointerover', onPointerOver);
    document.addEventListener('pointerout', onPointerOut);
    document.addEventListener('click', onClick);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      clearTimers();
      document.removeEventListener('pointerover', onPointerOver);
      document.removeEventListener('pointerout', onPointerOut);
      document.removeEventListener('click', onClick);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [base, ruleset]);

  // Focus dialog when opened by click/tap.
  useEffect(() => {
    if (open?.mode === 'dialog') {
      panelRef.current?.focus();
    }
  }, [open?.mode, open?.anchor]);

  // Place the preview under its anchor, flipping above if needed, clamped 12px inside viewport.
  useLayoutEffect(() => {
    const el = panelRef.current;
    if (!open || !el) return;
    const place = () => {
      const rect = open.anchor.getBoundingClientRect();
      const pos = computePreviewPosition(
        rect,
        { width: el.offsetWidth, height: el.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
      );
      el.style.top = `${pos.top}px`;
      el.style.left = `${pos.left}px`;
    };
    place();
    // The dialog stays open while the page scrolls, so it follows its link.
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  if (!open) return null;

  const { content, history } = open;
  const previous = history[history.length - 1];
  const label = content.kind === 'rule' ? content.item.title : content.record.name;

  return (
    <div
      ref={panelRef}
      class="hover-preview"
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      data-type={content.kind === 'entry' ? content.record.type : undefined}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          closePreview(true);
        }
      }}
    >
      <header class="hover-preview__head">
        {previous && (
          <Button
            variant="link"
            class="hover-preview__back"
            onClick={() =>
              setOpen((prev) =>
                prev && prev.history.length > 0
                  ? { ...prev, content: prev.history[prev.history.length - 1]!, history: prev.history.slice(0, -1) }
                  : prev,
              )
            }
          >
            ← Back to {previous.item.title}
          </Button>
        )}
        <p class={`eyebrow hover-preview__eyebrow${content.kind === 'rule' ? ' hover-preview__eyebrow--rule' : ''}`}>
          {content.kind === 'rule' ? content.item.pageTitle : content.eyebrow}
        </p>
        <h2 class="hover-preview__title">{label}</h2>
        {content.kind === 'entry' && content.subtitle && (
          <p class="hover-preview__subtitle" dangerouslySetInnerHTML={{ __html: content.subtitle }} />
        )}
      </header>

      <div class="hover-preview__body">
        {content.kind === 'rule' ? (
          <div class="hover-preview__content" dangerouslySetInnerHTML={{ __html: content.item.html }} />
        ) : (
          content.record.summary && <p class="hover-preview__desc">{content.record.summary}</p>
        )}
      </div>

      <footer class="hover-preview__foot">
        <span class="hover-preview__source">{content.kind === 'rule' ? 'Rules' : content.source}</span>
        <a
          class="hover-preview__open"
          href={content.kind === 'rule' ? content.href : content.record.url}
          onClick={() => closePreview(false)}
        >
          {content.kind === 'rule' ? `Open in ${content.item.pageTitle} →` : 'Open page →'}
        </a>
      </footer>
    </div>
  );
}
