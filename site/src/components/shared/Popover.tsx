// The popover (docs/site/components.md#component-reference "Popover"): a button that opens a Floating panel
// under it, in the top layer so a sticky header's blur never offsets it, named for what it holds. Escape returns focus to its button; a click outside closes it
// and leaves focus where the reader put it.
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import Floating, { type FloatingProps } from './Floating.tsx';

export interface PopoverProps {
  id: string;
  /** The dialog's name, shown at its top. */
  label: string;
  /** The wrapper's class, and the button's. */
  class: string;
  buttonClass: string;
  /** A class for the panel, such as a named layout. */
  panelClass?: string;
  /** By default the panel sits below its button. A long list can use the side with more room. */
  placement?: FloatingProps['placement'];
  /** Whether the button shows as active: its setting is in force. */
  active?: boolean;
  /** The button's content. */
  trigger: ComponentChildren;
  /** The panel's content; a function gets `close`, which closes the panel and returns focus to its button, and whether a key opened it. */
  children: ComponentChildren | ((close: () => void, byKey: boolean) => ComponentChildren);
}

/** A button and its popover. Changing a value inside keeps it open, unless the content closes it. */
export default function Popover({ id, label, class: wrapper, buttonClass, panelClass, placement = 'below', active, trigger, children }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const byKey = useRef(false);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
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
        onClick={(event) => {
          // A click a key made counts no presses.
          byKey.current = event.detail === 0;
          setOpen(!open);
        }}
      >
        {trigger}
      </button>
      <Floating
        id={popoverId}
        anchor={button}
        placement={placement}
        open={open}
        trigger="click"
        topLayer
        label={label}
        {...(panelClass && { class: panelClass })}
        onClose={(reason) => {
          setOpen(false);
          if (reason === 'escape') button.current?.focus();
        }}
      >
        <p class="floating__label" aria-hidden="true">
          {label}
        </p>
        {typeof children === 'function' ? children(close, byKey.current) : children}
      </Floating>
    </div>
  );
}
