// The floating surface (docs/site/components.md#component-reference "Floating"): a non-modal panel placed
// under an anchor, inside the viewport, following the anchor as the page scrolls or resizes. A click
// outside it closes it, and so does Escape; the caller says what closing means. `trigger="click"` is
// a button's popover: it keeps to the room below the anchor, scrolling on its own, and takes focus
// when it opens, never a field in it, so a phone's keyboard stays down. `trigger="hover"` is a
// preview in place, flipped above the anchor when there's more room there, and shown in the top
// layer so a page's sticky header, whose backdrop blur would otherwise make it the panel's
// containing block, never offsets it; `topLayer` does the same for a button's popover. `layout="card"` leaves the surface to a Card inside it. The
// caller owns the trigger, whether it's open, and the panel's parts.
import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { computePreviewPosition, placeClickPanel, PREVIEW_GAP, PREVIEW_MARGIN, type Spacing } from '#site/lib/shell/hover-preview.ts';
import './shared.css';

/** Why a floating surface asked to close. */
export type FloatingClose = 'escape' | 'outside';

export interface FloatingProps {
  id?: string;
  /** What the panel is placed against. */
  anchor?: RefObject<HTMLElement | null>;
  /** `below` always opens under the anchor; `auto` opens above it when there is more room there and the panel does not fit below; `cover` is `auto` that covers the anchor when neither side has room to be of use. */
  placement?: 'below' | 'auto' | 'cover';
  open: boolean;
  /** A sample for the style guide: set in the flow, placing and closing nothing. */
  sample?: boolean;
  onClose: (reason: FloatingClose) => void;
  trigger: 'click' | 'hover';
  /** The panel's accessible name. */
  label: string;
  class?: string;
  /** The accent type (`data-type`) its parts read. */
  type?: string;
  /** `panel` is the floating surface with its own parts; `card` holds one Card, which is the surface. */
  layout?: 'panel' | 'card';
  /** Shows a `click` panel in the top layer, over the page's sticky header and outside any container that would clip or offset it. A `hover` panel always is. */
  topLayer?: boolean;
  /** Other attributes for the panel, such as a data marker. */
  attrs?: Record<`data-${string}`, string>;
  /** `false` leaves focus where it is when a click panel opens, for a menu over a text editor that keeps the caret. */
  focus?: boolean;
  /** The panel itself, for a caller that tracks the pointer over it. */
  panelRef?: RefObject<HTMLDivElement | null>;
  children: ComponentChildren;
}

/** The viewport margin and the gap to the anchor, from their tokens. */
function spacing(): Spacing {
  const read = (name: string, fallback: number) => {
    const value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
    return Number.isFinite(value) ? value : fallback;
  };
  return { margin: read('--floating-viewport-margin', PREVIEW_MARGIN), gap: read('--floating-gap', PREVIEW_GAP) };
}

export default function Floating({ id, anchor: given, placement = 'below', open, sample = false, onClose, trigger, label, class: extra, type, layout = 'panel', topLayer = trigger === 'hover', attrs, focus = true, panelRef, children }: FloatingProps) {
  const own = useRef<HTMLDivElement>(null);
  const none = useRef<HTMLElement>(null);
  const anchor = given ?? none;
  const panel = panelRef ?? own;
  const close = useRef(onClose);
  close.current = onClose;

  // A top-layer panel is a manual popover, where `position: fixed` reads the viewport whatever its ancestors do.
  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el || sample || !topLayer) return;
    el.showPopover?.();
    return () => {
      if (el.isConnected && el.matches?.(':popover-open')) el.hidePopover?.();
    };
  }, [open, sample, topLayer]);

  // Placed under the anchor as the page scrolls or resizes.
  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el || sample) return;
    // The side a click panel opened on, which it keeps as its content changes, so it never jumps over its anchor mid-edit.
    let side: 'below' | 'above' | undefined;
    const place = () => {
      const rect = anchor.current?.getBoundingClientRect();
      if (!rect) return;
      const room = spacing();
      const view = { width: window.innerWidth, height: window.innerHeight };
      if (trigger === 'hover') {
        const vv = window.visualViewport;
        const top = Math.max(vv?.offsetTop ?? 0, document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0);
        const bottom = vv ? vv.height + vv.offsetTop : view.height;
        const visible = { top, left: vv?.offsetLeft ?? 0, width: vv?.width ?? view.width, height: bottom - top };
        el.style.setProperty('--floating-room', `${Math.max(0, visible.height - 2 * room.margin)}px`);
        el.style.maxInlineSize = `${Math.max(0, visible.width - 2 * room.margin)}px`;
        const pos = computePreviewPosition(rect, { width: el.offsetWidth, height: el.offsetHeight }, visible, room);
        el.style.top = `${pos.top}px`;
        el.style.left = `${pos.left}px`;
        return;
      }
      // The visual viewport, so a phone's on-screen keyboard is never under the panel.
      const vv = window.visualViewport;
      // The page's own right edge, since the viewport's width counts the gutter kept for a scrollbar.
      const width = Math.min(vv?.width ?? view.width, document.body.getBoundingClientRect().right || view.width);
      const visible = { top: vv?.offsetTop ?? 0, left: vv?.offsetLeft ?? 0, width, height: vv?.height ?? view.height };
      // Measuring at full height can drop the panel's own scroll, so it's put back.
      const scrolled = el.scrollTop;
      el.style.maxBlockSize = 'none';
      const at = placeClickPanel(rect, { width: el.offsetWidth, height: el.scrollHeight }, visible, room, placement, side);
      side = at.side;
      el.style.left = `${at.left}px`;
      el.style.top = `${at.top}px`;
      el.style.maxBlockSize = `${at.maxHeight}px`;
      el.scrollTop = scrolled;
    };
    // The page moved under the panel, so the better side may have changed. The panel's own scrolling moves nothing.
    const moved = (event: Event) => {
      if (event.target instanceof Node && event.target !== document && el.contains(event.target)) return;
      side = undefined;
      place();
    };
    place();
    window.addEventListener('scroll', moved, true);
    window.addEventListener('resize', moved);
    window.visualViewport?.addEventListener('resize', moved);
    window.visualViewport?.addEventListener('scroll', moved);
    // Its content can change while it stays open (a rule preview's links and Back), so it re-places
    // as its own size changes, and as its anchor's does (a printed line that grows with what's typed).
    const resized = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(place);
    resized?.observe(el);
    if (anchor.current) resized?.observe(anchor.current);
    return () => {
      window.removeEventListener('scroll', moved, true);
      window.removeEventListener('resize', moved);
      window.visualViewport?.removeEventListener('resize', moved);
      window.visualViewport?.removeEventListener('scroll', moved);
      resized?.disconnect();
    };
  }, [open, sample, trigger, placement, anchor.current]);

  useEffect(() => {
    if (!open || sample) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !anchor.current?.contains(target)) close.current('outside');
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open, sample]);

  // A button's popover takes focus itself, unless something in it already has it; a hover preview does only when the caller pins it.
  useEffect(() => {
    if (open && trigger === 'click' && !sample && focus && !panel.current?.contains(document.activeElement)) panel.current?.focus();
  }, [open, sample, trigger, focus]);

  if (!open) return null;
  return (
    <div
      ref={panel}
      id={id}
      class={['floating', `floating--${trigger === 'hover' ? 'hover' : 'popover'}`, layout === 'card' ? 'floating--card' : '', sample ? 'floating--sample' : '', extra].filter(Boolean).join(' ')}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      data-type={type}
      popover={topLayer && !sample ? 'manual' : undefined}
      {...attrs}
      onKeyDown={(event) => {
        // An Escape a control inside has used, such as a menu's, isn't for the panel.
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        event.stopPropagation();
        close.current('escape');
      }}
    >
      {children}
    </div>
  );
}
