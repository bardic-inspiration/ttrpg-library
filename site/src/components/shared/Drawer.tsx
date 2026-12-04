// A drawer (docs/styling.md#shared-components "Drawer"): a modal dialog from the page's right edge,
// or with `placement="bottom"` a sheet risen from the bottom, over a scrim: a fixed head with a rule under it, a body that scrolls, and an optional fixed foot on
// the raised sheet. Escape and the scrim close it, and focus returns to the control that opened it.
// Its caller holds whether it's open and renders its parts, a Close button in the head.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import './shared.css';

export interface DrawerProps {
  id: string;
  /** The id of the heading that names it. */
  labelledBy: string;
  open: boolean;
  /** Called when the reader closes it by Escape or the scrim. */
  onClose: () => void;
  /** What takes focus once it closes: the control that opened it. */
  returnFocus?: () => HTMLElement | null | undefined;
  class?: string;
  /** From the right edge (`end`, the default), or risen from the bottom to near the top. */
  placement?: 'end' | 'bottom';
  /** Renders a still copy in place, not modal; for the style guide. */
  sample?: boolean;
  head: ComponentChildren;
  /** The body, which scrolls. */
  children: ComponentChildren;
  foot?: ComponentChildren;
}

export default function Drawer({ id, labelledBy, open, onClose, returnFocus, class: extra, placement = 'end', sample = false, head, children, foot }: DrawerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    const el = dialog.current;
    if (!el || sample) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
    if (!open && wasOpen.current) returnFocus?.()?.focus();
    wasOpen.current = open;
  }, [open, sample]);

  return (
    <dialog
      ref={dialog}
      id={id}
      class={['drawer', placement === 'bottom' ? 'drawer--bottom' : '', sample ? 'drawer--sample' : '', extra].filter(Boolean).join(' ')}
      aria-labelledby={labelledBy}
      open={sample || undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || sample) return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
      // The sheet fills the dialog, so a click on the dialog itself is a click on the scrim.
      onClick={(event) => {
        if (event.target === event.currentTarget && !sample) onClose();
      }}
    >
      <div class="drawer__sheet">
        <header class="drawer__head">{head}</header>
        <div class="drawer__body">{children}</div>
        {foot !== undefined && <footer class="drawer__foot">{foot}</footer>}
      </div>
    </dialog>
  );
}
