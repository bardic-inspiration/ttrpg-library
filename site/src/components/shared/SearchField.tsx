// The search field (docs/site/components.md#component-reference "Search field"): one boxed input with a
// search icon and a visually hidden label. Matching folds case and accents through `fold()`
// (lib/fold.ts), so every list narrows the same way. A Preact component that needs no behavior of
// its own, so Astro pages render it statically and wire the input by its `attrs`.
import type { RefObject } from 'preact';
import SearchIcon from '#site/icons/Search.tsx';
import './shared.css';

export interface SearchFieldProps {
  id: string;
  /** The accessible name; always visually hidden. */
  label: string;
  /** Pass for a controlled field; leave out when a script reads the input. */
  value?: string;
  onInput?: (value: string) => void;
  placeholder?: string;
  /** Show the search icon; on by default. */
  icon?: boolean;
  /** Hide the field's own `role="search"` landmark when a toolbar already provides one. */
  landmark?: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
  /** Other attributes for the input, such as a data marker. */
  attrs?: Record<string, string>;
  class?: string;
}

export default function SearchField({ id, label, value, onInput, placeholder, icon = true, landmark = false, inputRef, attrs, class: extra }: SearchFieldProps) {
  return (
    <div class={['search-field', extra].filter(Boolean).join(' ')} role={landmark ? 'search' : undefined}>
      {icon && <SearchIcon />}
      <label for={id} class="visually-hidden">
        {label}
      </label>
      <input
        ref={inputRef}
        id={id}
        type="search"
        autocomplete="off"
        placeholder={placeholder}
        value={value}
        onInput={onInput && ((event) => onInput((event.currentTarget as HTMLInputElement).value))}
        {...attrs}
      />
    </div>
  );
}
