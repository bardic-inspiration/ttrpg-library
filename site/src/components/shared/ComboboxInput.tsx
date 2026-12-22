// The combobox search input (docs/site/components.md#component-reference): ARIA combobox attributes for a
// search field that controls a listbox, kept in shared/.
import type { RefObject } from 'preact';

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
  onClick?: () => void;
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
  onClick,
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
      onClick={onClick}
      onBlur={onBlur}
      {...attrs}
    />
  );
}
