// An entry row (docs/styling.md#shared-components "Entry row"), with the same markup as
// EntryRow.astro: one link per entry, its name ellipsized, its key line at the right in its type's
// accent, and an optional second line in the muted ink. An `action`, such as the Collection's
// Remove, sits after the link, at the row's end.
import type { ComponentChildren } from 'preact';
import './shared.css';

export interface EntryRowProps {
  href: string;
  name: string;
  /** Its key line (docs/site.md#key-lines). */
  keyLine?: string;
  /** A second line, such as its source. */
  line?: string;
  /** Its type, for the accent; a row inside an element with data-type takes that one's. */
  type?: string;
  /** A control after the link. */
  action?: ComponentChildren;
}

export default function EntryRow({ href, name, keyLine, line, type, action }: EntryRowProps) {
  return (
    <li class={action === undefined ? 'entry-row' : 'entry-row entry-row--action'} data-type={type}>
      <a href={href}>
        <span class="entry-row__name">{name}</span>
        {keyLine !== undefined && <span class="entry-row__key">{keyLine}</span>}
        {line !== undefined && <span class="entry-row__line">{line}</span>}
      </a>
      {action}
    </li>
  );
}
