// The dialog (docs/site/components.md#component-reference "Dialog"): the one modal base, a native `<dialog>`
// over the ink scrim. `placement` picks its form: `center` holds the caller's own markup, as the
// Recent Searches palette does; `right` is a drawer from the page's right edge, and `bottom` a sheet
// risen from the bottom, each a fixed head with a rule under it, a body that scrolls, and an optional
// fixed foot on the raised sheet. Escape and the scrim close it, and focus returns to the control
// that opened it. Its caller holds whether it's open and renders its parts, a Close button in the head.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import './shared.css';

export type DialogPlacement = 'center' | 'right' | 'bottom';

interface DialogBase {
  id: string;
  placement?: DialogPlacement;
  open: boolean;
  /** Called when the reader closes it by Escape or the scrim. */
  onClose: () => void;
  /** What takes focus once it closes: the control that opened it. */
  returnFocus?: () => HTMLElement | null | undefined;
  class?: string;
  /** Renders a still copy in place, not modal; for the style guide. */
  sample?: boolean;
  /** `right` and `bottom`: the fixed head above the body. */
  head?: ComponentChildren;
  /** `right` and `bottom`: the fixed foot on the raised sheet. */
  foot?: ComponentChildren;
  children: ComponentChildren;
}

/** A dialog is named by a heading it holds (`labelledBy`) or by a plain `label`. */
export type DialogProps = DialogBase & ({ labelledBy: string; label?: undefined } | { label: string; labelledBy?: undefined });

export default function Dialog({ id, placement = 'center', labelledBy, label, open, onClose, returnFocus, class: extra, sample = false, head, foot, children }: DialogProps) {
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

  const sheet = placement !== 'center';
  return (
    <dialog
      ref={dialog}
      id={id}
      class={['dialog', `dialog--${placement}`, sample ? 'dialog--sample' : '', extra].filter(Boolean).join(' ')}
      aria-labelledby={labelledBy}
      aria-label={label}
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
      // A sheet fills the dialog, so a click on the dialog itself is a click on the scrim.
      onClick={(event) => {
        if (event.target === event.currentTarget && !sample) onClose();
      }}
    >
      {sheet ? (
        <div class="dialog__sheet">
          <header class="dialog__head">{head}</header>
          <div class="dialog__body">{children}</div>
          {foot !== undefined && <footer class="dialog__foot">{foot}</footer>}
        </div>
      ) : (
        children
      )}
    </dialog>
  );
}
