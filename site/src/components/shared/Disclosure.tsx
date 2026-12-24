// The disclosure (docs/site/components.md#component-reference "Disclosure"): one toggle, its chevron on the
// left, turning down when open. A button disclosure opens a panel the caller renders and names with
// `controls`; a details disclosure holds its own panel. Astro pages render Details statically, its
// `summary` the named slot. A button's `line` layout is the toggle under a printed line.
import type { ComponentChildren, Ref } from 'preact';
import Button from './Button.tsx';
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
  /**
   * `line` lies under a printed line that opens its panel: no chevron and no words of its own, since the line names it
   * (`labelledBy`) and its caller's class places it.
   */
  layout?: 'line';
  /** The id of the printed line that names a `line` toggle. */
  labelledBy?: string;
  /** Control path for problem-link focus. */
  path?: string;
}

export function DisclosureButton({ id, controls, open, onToggle, label, iconOnly = false, class: extra, buttonRef, layout, labelledBy, path }: DisclosureButtonProps) {
  if (layout === 'line') {
    return (
      <Button variant="ghost" {...(extra && { class: extra })} id={id} aria-expanded={open} aria-controls={controls} aria-labelledby={labelledBy} data-control-path={path} onClick={() => onToggle(!open)}>
        {label}
      </Button>
    );
  }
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
