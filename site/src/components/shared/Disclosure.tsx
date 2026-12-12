// The disclosure (docs/site/components.md#component-reference "Disclosure"): one toggle, its chevron on the
// left, turning down when open. A button disclosure opens a panel the caller renders and names with
// `controls`; a details disclosure holds its own panel. Astro pages render Details statically, its
// `summary` the named slot.
import type { ComponentChildren, Ref } from 'preact';
import './shared.css';

/** The chevron every disclosure shows, on its left. */
export function Chevron() {
  return <span class="chevron" aria-hidden="true" />;
}

export interface DisclosureButtonProps {
  id?: string;
  /** The id of the panel it opens. */
  controls: string;
  open: boolean;
  onToggle: (open: boolean) => void;
  /** Its name. With `iconOnly`, the name is the button's accessible name and only the chevron shows. */
  label: ComponentChildren;
  iconOnly?: boolean;
  class?: string;
  /** Optional ref to the button element, for returning focus when its panel closes. */
  buttonRef?: Ref<HTMLButtonElement>;
}

export function DisclosureButton({ id, controls, open, onToggle, label, iconOnly = false, class: extra, buttonRef }: DisclosureButtonProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      class={['disclosure', iconOnly && 'disclosure--icon', extra].filter(Boolean).join(' ')}
      id={id}
      aria-expanded={open}
      aria-controls={controls}
      {...(iconOnly && typeof label === 'string' ? { 'aria-label': label } : {})}
      onClick={() => onToggle(!open)}
    >
      <Chevron />
      {iconOnly ? null : label}
    </button>
  );
}

export interface DetailsProps {
  /** The summary's content; an Astro page passes it as the `summary` slot, which its types can't see. */
  summary?: ComponentChildren;
  children?: ComponentChildren;
  id?: string;
  class?: string;
  /** Extra classes on the summary. */
  summaryClass?: string;
  'data-type'?: string;
  open?: boolean;
}

/** A disclosure that holds its panel: a `<details>` whose summary is the toggle. */
export function Details({ summary, children, id, class: extra, summaryClass, 'data-type': type, open }: DetailsProps) {
  return (
    <details class={extra} id={id} data-type={type} open={open}>
      <summary class={['disclosure', summaryClass].filter(Boolean).join(' ')}>
        <Chevron />
        {summary}
      </summary>
      {children}
    </details>
  );
}
