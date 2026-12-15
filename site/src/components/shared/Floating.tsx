// The floating surface (docs/site/components.md#component-reference "Floating"): a non-modal panel placed
// under an anchor, inside the viewport, following the anchor as the page scrolls or resizes. A click
// outside it closes it, and so does Escape; the caller says what closing means. `trigger="click"` is
// a button's popover: it keeps to the room below the anchor, scrolling on its own, and takes focus
// when it opens, never a field in it, so a phone's keyboard stays down. `trigger="hover"` is a
// preview in place, flipped above the anchor when there's more room there, and shown in the top
// layer so a page's sticky header, whose backdrop blur would otherwise make it the panel's
// containing block, never offsets it. `layout="card"` leaves the surface to a Card inside it. The
// caller owns the trigger, whether it's open, and the panel's parts.
import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { computePreviewPosition, PREVIEW_GAP, PREVIEW_MARGIN, type Spacing } from '#site/lib/shell/hover-preview.ts';
import './shared.css';

/** Why a floating surface asked to close. */
export type FloatingClose = 'escape' | 'outside';

export interface FloatingProps {
  id?: string;
  /** What the panel is placed against. */
  anchor?: RefObject<HTMLElement | null>;
  /** `below` always opens under the anchor; `auto` opens above it when there is more room there and the panel does not fit below. */
  placement?: 'below' | 'auto';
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

export default function Floating({ id, anchor: given, placement = 'below', open, sample = false, onClose, trigger, label, class: extra, type, layout = 'panel', focus = true, panelRef, children }: FloatingProps) {
  const own = useRef<HTMLDivElement>(null);
  const none = useRef<HTMLElement>(null);
  const anchor = given ?? none;
  const panel = panelRef ?? own;
  const close = useRef(onClose);
  close.current = onClose;

  // A hover preview is a manual popover: promoted to the top layer, where `position: fixed` reads
  // the viewport whatever its ancestors do.
  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el || sample || trigger !== 'hover') return;
    el.showPopover?.();
    return () => {
      if (el.isConnected && el.matches?.(':popover-open')) el.hidePopover?.();
    };
  }, [open, sample, trigger]);

  // Placed under the anchor as the page scrolls or resizes.
  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el || sample) return;
    const place = () => {
      const rect = anchor.current?.getBoundingClientRect();
      if (!rect) return;
      const room = spacing();
      const view = { width: window.innerWidth, height: window.innerHeight };
      if (trigger === 'hover') {
        const pos = computePreviewPosition(rect, { width: el.offsetWidth, height: el.offsetHeight }, view, room);
        el.style.top = `${pos.top}px`;
        el.style.left = `${pos.left}px`;
        return;
      }
      const left = Math.min(Math.max(room.margin, rect.left), Math.max(room.margin, view.width - el.offsetWidth - room.margin));
      el.style.left = `${left}px`;
      const below = Math.max(0, view.height - rect.bottom - room.gap - room.margin);
      const above = Math.max(0, rect.top - room.gap - room.margin);
      el.style.maxBlockSize = `${below}px`;
      if (placement === 'auto' && el.scrollHeight > below && above > below) {
        el.style.maxBlockSize = `${above}px`;
        el.style.top = `${rect.top - room.gap - Math.min(el.scrollHeight, above)}px`;
        return;
      }
      el.style.top = `${rect.bottom + room.gap}px`;
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    // Its content can change while it stays open (a rule preview's links and Back), so it re-places
    // as its own size changes.
    const resized = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(place);
    resized?.observe(el);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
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

  // A button's popover takes focus itself; a hover preview does only when the caller pins it.
  useEffect(() => {
    if (open && trigger === 'click' && !sample && focus) panel.current?.focus();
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
      popover={trigger === 'hover' && !sample ? 'manual' : undefined}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        close.current('escape');
      }}
    >
      {children}
    </div>
  );
}
