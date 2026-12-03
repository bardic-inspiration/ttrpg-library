// The popover (docs/styling.md#shared-components "Popover"): a button that opens a non-modal dialog
// under it, named for what it holds. The dialog sits under its button, or above it when there's no
// room below, inside the viewport, and follows its button as the page scrolls. Opening it moves focus
// into it; Escape or a click outside closes it, and Escape returns focus to its button.
import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import './shared.css';

/** The space kept between an open popover and the viewport's edges, in pixels. */
const VIEWPORT_MARGIN = 12;
/** The space between a popover and its button, in pixels. */
const GAP = 6;

export interface PopoverProps {
  id: string;
  /** The dialog's name, shown at its top. */
  label: string;
  /** The wrapper's class, and the button's. */
  class: string;
  buttonClass: string;
  /** Whether the button shows as active: its setting is in force. */
  active?: boolean;
  /** The button's content. */
  trigger: ComponentChildren;
  /** Where focus goes on opening, in order of preference: the first selector that matches, else the dialog. */
  focus: string[];
  children: ComponentChildren;
}

/** A button and its popover. Changing a value inside keeps it open. */
export default function Popover({ id, label, class: wrapper, buttonClass, active, trigger, focus, children }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };

  usePlacement(open, button, popover);

  useEffect(() => {
    if (!open) return;
    const panel = popover.current;
    const first = focus.map((selector) => panel?.querySelector<HTMLElement>(selector)).find((el) => el);
    (first ?? panel)?.focus();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel?.contains(target) && !button.current?.contains(target)) close(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const popoverId = `${id}-popover`;
  return (
    <div class={wrapper} data-open={open || undefined}>
      <button
        ref={button}
        type="button"
        class={buttonClass}
        aria-expanded={open}
        aria-controls={popoverId}
        data-active={active || undefined}
        onClick={() => (open ? close(false) : setOpen(true))}
      >
        {trigger}
      </button>
      {open && (
        <div
          ref={popover}
          id={popoverId}
          class="popover"
          role="dialog"
          aria-label={label}
          tabIndex={-1}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              close(true);
            }
          }}
        >
          <p class="popover__label" aria-hidden="true">
            {label}
          </p>
          {children}
        </div>
      )}
    </div>
  );
}

/** Places an open popover under its button, or above it when there's no room below, inside the viewport, as the page scrolls or resizes. */
function usePlacement(open: boolean, anchor: RefObject<HTMLElement | null>, floating: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const a = anchor.current?.getBoundingClientRect();
      const el = floating.current;
      if (!a || !el) return;
      const { innerWidth: vw, innerHeight: vh } = window;
      const height = el.offsetHeight;
      const width = el.offsetWidth;
      const below = vh - a.bottom - GAP - VIEWPORT_MARGIN;
      const above = a.top - GAP - VIEWPORT_MARGIN;
      const top = height > below && above > below ? Math.max(VIEWPORT_MARGIN, a.top - GAP - height) : a.bottom + GAP;
      const left = Math.min(Math.max(VIEWPORT_MARGIN, a.left), Math.max(VIEWPORT_MARGIN, vw - width - VIEWPORT_MARGIN));
      el.style.top = `${top}px`;
      el.style.left = `${left}px`;
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open]);
}
