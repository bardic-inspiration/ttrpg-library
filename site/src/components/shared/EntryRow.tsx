// An entry row (docs/styling.md#shared-components "Entry row"), with the same markup as
// EntryRow.astro: one link per entry, its name ellipsized, its key line at the right in its type's
// accent, and an optional second line in the muted ink. An `action`, such as the Collection's
// Remove, sits after the link, at the row's end.
import type { ComponentChildren } from 'preact';
import { statusLabel, statusTagClass } from './SourceBand.tsx';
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
  /** A different source than the page's: reads in its status color with a tagged source line. */
  source?: { official: boolean; name?: string };
  /** Marks rows past a margin list's first eight, collapsed until "Show all" is clicked. */
  overflow?: boolean;
  /** A control after the link. */
  action?: ComponentChildren;
}

export default function EntryRow({ href, name, keyLine, line, type, source, overflow, action }: EntryRowProps) {
  const cls = ['entry-row', source ? `entry-row--${source.official ? 'official' : 'homebrew'}` : '', action !== undefined ? 'entry-row--action' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <li class={cls} data-type={type} data-overflow={overflow ? '' : undefined}>
      <a href={href}>
        <span class="entry-row__name">{name}</span>
        {keyLine !== undefined && <span class="entry-row__key">{keyLine}</span>}
        {line !== undefined && <span class="entry-row__line">{line}</span>}
        {source !== undefined && (
          <span class="entry-row__line entry-row__source">
            <span class={statusTagClass(source.official, false)}>{statusLabel(source.official)}</span>
            {source.name !== undefined && <span>{source.name}</span>}
          </span>
        )}
      </a>
      {action}
    </li>
  );
}
