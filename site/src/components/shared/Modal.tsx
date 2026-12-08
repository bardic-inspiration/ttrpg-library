// A centered modal dialog (docs/styling.md#shared-components): native `<dialog>` over the ink
// scrim. Escape and clicking the scrim close it and return focus to the caller's control.
import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import './shared.css';

export interface ModalProps {
  id: string;
  /** Accessible label for the dialog. */
  label: string;
  open: boolean;
  onClose: () => void;
  /** What takes focus once it closes. */
  returnFocus?: () => HTMLElement | null | undefined;
  class?: string;
  children: ComponentChildren;
}

export default function Modal({ id, label, open, onClose, returnFocus, class: extra, children }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
    if (!open && wasOpen.current) returnFocus?.()?.focus();
    wasOpen.current = open;
  }, [open]);

  return (
    <dialog
      ref={dialog}
      id={id}
      class={['modal', extra].filter(Boolean).join(' ')}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {children}
    </dialog>
  );
}

export interface ComboboxInputProps {
  inputRef?: RefObject<HTMLInputElement | null>;
  class?: string;
  label: string;
  controls: string;
  activeDescendant?: string;
  placeholder?: string;
  value: string;
  onInput: (value: string) => void;
  onKeyDown?: (event: KeyboardEvent) => void;
  /** Whether the listbox shows; a dialog's always does. */
  expanded?: boolean;
  onFocus?: () => void;
  onBlur?: (event: FocusEvent) => void;
  /** Other attributes for the input, such as a data marker. */
  attrs?: Record<string, string>;
}

/** A combobox search input controlling a listbox, keeping ARIA combobox attributes in shared/. */
export function ComboboxInput({
  inputRef,
  class: extra,
  label,
  controls,
  activeDescendant,
  placeholder,
  value,
  onInput,
  onKeyDown,
  expanded = true,
  onFocus,
  onBlur,
  attrs,
}: ComboboxInputProps) {
  return (
    <input
      ref={inputRef}
      type="search"
      class={extra}
      role="combobox"
      list={undefined}
      aria-label={label}
      aria-autocomplete="list"
      aria-controls={controls}
      aria-expanded={expanded ? 'true' : 'false'}
      aria-activedescendant={activeDescendant}
      placeholder={placeholder}
      value={value}
      onInput={(e) => onInput((e.currentTarget as HTMLInputElement).value)}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onBlur={onBlur}
      {...attrs}
    />
  );
}
