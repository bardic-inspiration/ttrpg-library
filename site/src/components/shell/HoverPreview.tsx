// Rule and entry previews in place (docs/site/search.md#rule-and-entry-previews): hover preview on fine
// pointers (220ms for rules, 380ms for entries, 260ms leave delay, closes on scroll) and click/tap
// non-modal dialog for rule links with in-preview navigation and "← Back to <rule>".
import { useEffect, useRef, useState } from 'preact/hooks';
import { collectionKey } from '#site/lib/collection/store.ts';
import { splitNameHeader } from '#site/lib/detail/detail.ts';
import { fetchFresh } from '#site/lib/data/fetch-fresh.ts';
import { libraryCardSubtitle } from '#site/lib/gallery/card-subtitle.ts';
import { galleryConfig, type CardConfig, type FacetData, type LibraryRecord, type Registry } from '#site/lib/gallery/config.ts';
import { keyLine } from '#site/lib/entries/key-line.ts';
import CloseIcon from '#site/icons/Close.tsx';
import { previewUrl } from '#site/lib/gallery/preview.ts';
import { loadRulesIndex, type RulesIndexItem } from '#site/lib/search/search.ts';
import { phraseBook } from '#site/lib/data/phrases.ts';
import {
  ENTRY_HOVER_MS,
  LEAVE_CLOSE_MS,
  previewTargetFor,
  RULE_HOVER_MS,
  type PreviewTarget,
} from '#site/lib/shell/hover-preview.ts';
import { typeKey } from '#site/lib/data/type-key.ts';
import Button from '../shared/Button.tsx';
import Card from '../shared/Card.tsx';
import Floating from '../shared/Floating.tsx';
import PanelHead from '../shared/PanelHead.tsx';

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
  /** The same key line as the gallery card. */
  label: string;
  subtitle?: string;
  source: string;
  card?: CardConfig;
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
  const anchorRef = useRef<HTMLElement | null>(null);
  const openTimer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);
  const openRef = useRef<OpenPreview | null>(null);
  openRef.current = open;
  anchorRef.current = open?.anchor ?? null;
  // The preview being loaded: a newer request, or the pointer leaving a hovered link, makes it stale.
  const pending = useRef<{ anchor: HTMLAnchorElement; mode: 'hover' | 'dialog' } | null>(null);

  /** Drops a hover preview that is waiting to open or still loading. */
  const cancelOpen = () => {
    if (openTimer.current !== undefined) window.clearTimeout(openTimer.current);
    openTimer.current = undefined;
    if (pending.current?.mode === 'hover') pending.current = null;
  };

  const cancelClose = () => {
    if (closeTimer.current !== undefined) window.clearTimeout(closeTimer.current);
    closeTimer.current = undefined;
  };

  const clearTimers = () => {
    cancelOpen();
    cancelClose();
  };

  const closePreview = (refocus = false) => {
    clearTimers();
    pending.current = null;
    const prev = openRef.current;
    setOpen(null);
    if (refocus && prev?.mode === 'dialog' && prev.anchor.isConnected) {
      prev.anchor.focus({ preventScroll: true });
      // Reflow can move the link beyond the viewport. Leave a visible link where it is.
      prev.anchor.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  };

  const resolveTarget = async (target: PreviewTarget): Promise<RuleContent | EntryContent | undefined> => {
    if (target.kind === 'rule') {
      const rules = await loadRulesIndex(base, ruleset);
      const item = rules.find((r) => r.page === target.page && r.id === target.id);
      if (!item) return undefined;
      return { kind: 'rule', item, href: `${base}${ruleset}/rules/${item.page}/#${item.id}` };
    }
    const records = await loadRecords();
    const record = records.find((r) => collectionKey(r) === target.key);
    if (!record) return undefined;
    const info = galleryConfig(registry, facetData).types.get(typeKey(record.ruleset, record.type));
    const fragUrl = previewUrl(base, record);
    let fragmentSubtitle: string | undefined;
    if (subtitleCache.has(fragUrl)) {
      fragmentSubtitle = subtitleCache.get(fragUrl);
    } else {
      try {
        const res = await fetchFresh(fragUrl);
        if (res.ok) {
          const split = splitNameHeader(await res.text());
          fragmentSubtitle = split.subtitle;
        }
      } catch {
        // Subtitle is optional; keep going with summary.
      }
      subtitleCache.set(fragUrl, fragmentSubtitle);
    }
    const book = phraseBook(record.ruleset);
    const label = info ? keyLine(book, info, record.facets) : registry[record.ruleset]?.types[record.type]?.label ?? record.type;
    const subtitle = info ? libraryCardSubtitle(book, info, record, fragmentSubtitle, label) : undefined;
    return {
      kind: 'entry',
      record,
      label,
      ...(subtitle !== undefined && { subtitle }),
      source: sourceLabel(record, registry),
      ...(info?.card && { card: info.card }),
    };
  };

  /** Opens the target's preview; resolves to false when there's nothing to preview. */
  const showTarget = async (target: PreviewTarget, mode: 'hover' | 'dialog', pushHistory = false): Promise<boolean> => {
    const request = { anchor: target.anchor, mode };
    pending.current = request;
    const content = await resolveTarget(target).catch(() => undefined);
    // Superseded or abandoned while loading: open nothing, and don't follow the link either.
    if (pending.current !== request) return true;
    pending.current = null;
    if (!content) return false;
    setOpen((prev) => {
      if (pushHistory && prev && prev.content.kind === 'rule' && content.kind === 'rule') {
        return {
          mode,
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

    // The click owns the preview even before its request has finished.
    const pinned = () => openRef.current?.mode === 'dialog' || pending.current?.mode === 'dialog';
    const onPointerOver = (event: PointerEvent) => {
      if (!isFinePointer()) return;
      const el = event.target instanceof Element ? event.target : null;
      // The pointer is back on the open preview, so it stays, and a link passed over on the way doesn't replace it.
      if (el && panelRef.current?.contains(el)) {
        clearTimers();
        return;
      }
      const target = previewTargetFor(event.target, base);
      if (!target) return;
      // Don't replace a pinned click dialog on hover.
      if (pinned()) return;
      clearTimers();
      if (openRef.current?.anchor === target.anchor) return;
      const delay = target.kind === 'rule' ? RULE_HOVER_MS : ENTRY_HOVER_MS;
      openTimer.current = window.setTimeout(() => {
        showTarget(target, 'hover').catch(() => undefined);
      }, delay);
    };

    const onPointerOut = (event: PointerEvent) => {
      if (pinned()) return;
      const related = event.relatedTarget instanceof Node ? event.relatedTarget : null;
      const current = openRef.current;
      const loading = pending.current;
      if (related && (panelRef.current?.contains(related) || current?.anchor.contains(related) || loading?.anchor.contains(related))) return;
      cancelOpen();
      // One countdown from when the pointer left: a second would outlive the next link's cancel and close its preview.
      if (!current || closeTimer.current !== undefined) return;
      closeTimer.current = window.setTimeout(() => {
        closeTimer.current = undefined;
        setOpen((prev) => (prev?.mode === 'hover' ? null : prev));
      }, LEAVE_CLOSE_MS);
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = previewTargetFor(event.target, base);
      if (target?.kind === 'rule') {
        const insidePreview = panelRef.current?.contains(target.anchor) ?? false;
        // Don't intercept the footer's "Open in <page> →" link or a preview card's name.
        if (target.anchor.matches('.hover-preview__open, .card-link')) return;
        event.preventDefault();
        clearTimers();
        // The click was taken from the link, so give it back if there's no preview to show.
        const follow = () => window.location.assign(target.anchor.href);
        showTarget(target, 'dialog', insidePreview).then((shown) => shown || follow(), follow);
      }
    };

    // A click may be dismissed before its first network response creates the panel.
    const cancelPending = (event: PointerEvent | KeyboardEvent) => {
      const request = pending.current;
      if (request?.mode !== 'dialog') return;
      if (event instanceof KeyboardEvent) {
        if (event.key === 'Escape') pending.current = null;
      } else if (event.target instanceof Node && !request.anchor.contains(event.target)) {
        pending.current = null;
      }
    };
    const onScroll = (event: Event) => {
      if (!openRef.current || pinned()) return;
      const node = event.target instanceof Node ? event.target : null;
      if (node && panelRef.current?.contains(node)) return;
      closePreview(false);
    };

    document.addEventListener('pointerdown', cancelPending);
    document.addEventListener('keydown', cancelPending);
    document.addEventListener('pointerover', onPointerOver);
    document.addEventListener('pointerout', onPointerOut);
    document.addEventListener('click', onClick);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      clearTimers();
      pending.current = null;
      document.removeEventListener('pointerdown', cancelPending);
      document.removeEventListener('keydown', cancelPending);
      document.removeEventListener('pointerover', onPointerOver);
      document.removeEventListener('pointerout', onPointerOut);
      document.removeEventListener('click', onClick);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [base, ruleset]);

  // Focus dialog when opened by click/tap.
  useEffect(() => {
    if (open?.mode === 'dialog') {
      const el = panelRef.current;
      if (!el) return;
      el.scrollTop = 0;
      const body = el.querySelector('.hover-preview__body');
      if (body) body.scrollTop = 0;
      el.focus({ preventScroll: true });
    }
  }, [open]);

  if (!open) return null;

  const { content, history } = open;
  const previous = history[history.length - 1];
  const label = content.kind === 'rule' ? content.item.title : content.record.name;
  const back = previous && (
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
  );
  const dismiss = open.mode === 'dialog' ? () => closePreview(true) : undefined;
  const ruleCard = content.kind === 'rule' ? content.item.card : undefined;

  // An entry is its library card; equipment is a card of the same arrangement.
  if (content.kind === 'entry' || ruleCard) {
    return (
      <Floating
        anchor={anchorRef}
        panelRef={panelRef}
        open
        trigger="hover"
        layout="card"
        label={label}
        class="hover-preview"
        type={content.kind === 'entry' ? content.record.type : 'equipment'}
        onClose={() => closePreview(true)}
      >
        {content.kind === 'entry' ? (
          <Card
            record={content.record}
            keyLine={content.label}
            subtitle={content.subtitle}
            source={content.source}
            collected={false}
            card={content.card}
            book={phraseBook(content.record.ruleset)}
          />
        ) : (
          <Card
            layout="rule"
            href={content.href}
            name={content.item.title}
            keyLine={ruleCard!.keyLine}
            type="equipment"
            subtitle={ruleCard!.subtitle}
            summaryHtml={ruleCard!.summaryHtml}
            meta={ruleCard!.meta}
            source={ruleCard!.source}
            lead={
              dismiss && (
                <div class="hover-preview__controls">
                  {back}
                  <Button variant="ghost" label="Close" onClick={dismiss}><CloseIcon /></Button>
                </div>
              )
            }
          />
        )}
      </Floating>
    );
  }

  return (
    <Floating anchor={anchorRef} panelRef={panelRef} open trigger="hover" label={label} class="hover-preview" onClose={() => closePreview(true)}>
      <header class="hover-preview__head">
        <PanelHead class="panel-head--rule" onClose={dismiss} lead={back} eyebrow={content.item.pageTitle} title={label} />
      </header>

      <div class="hover-preview__body">
        <div class="hover-preview__content" dangerouslySetInnerHTML={{ __html: content.item.html }} />
      </div>

      <footer class="hover-preview__foot">
        <span class="hover-preview__source">Rules</span>
        <a class="hover-preview__open" href={content.href} onClick={() => closePreview(false)}>
          Open in {content.item.pageTitle} →
        </a>
      </footer>
    </Floating>
  );
}
