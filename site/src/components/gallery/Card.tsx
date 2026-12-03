// One card in a type's cards view (docs/site.md#gallery "Cards"): its key line as an eyebrow beside
// its bookmark, its art or a map's diagram, its name linking to its page, its subtitle when it says
// more than the type's label, its summary up to three lines, and a footer with its source, and the
// Homebrew tag and author for homebrew. The whole card opens its entry through the shared card link,
// and the bookmark sits above that link (docs/styling.md#shared-components "Click targets"). Accents
// come from data-type, never per-type CSS.
import type { LibraryRecord } from '../../lib/gallery/config.ts';
import { isHomebrew } from '../../lib/gallery/list.ts';
import CardLink, { linkedCard } from '../shared/CardLink.tsx';
import Bookmark from '../cart/Bookmark.tsx';

export interface CardProps {
  record: LibraryRecord;
  /** Its key line (docs/site.md#key-lines). */
  keyLine: string;
  /** Its subtitle, when it says more than the type's label and its summary. */
  subtitle?: string;
  /** Its source's name, as the table's Source column reads it. */
  source: string;
  /** The art's URL under the site base, when the entry has art. */
  imageSrc?: string;
  /** Whether the entry is in the Collection. */
  inCart: boolean;
  onCart?: (inCart: boolean) => void;
}

export default function Card({ record, keyLine, subtitle, source, imageSrc, inCart, onCart }: CardProps) {
  const id = `card-${record.type}-${record.id}`;
  const homebrew = isHomebrew(record);
  return (
    <article class={`card ${linkedCard}`} data-type={record.type} aria-labelledby={`${id}-name`}>
      <div class="card__top">
        <p class="card__key">{keyLine}</p>
        <Bookmark name={record.name} inCart={inCart} onChange={onCart} />
      </div>
      {imageSrc && <img class="card__art" src={imageSrc} alt={record.name} loading="lazy" />}
      {/* The build checked and rewrote the diagram (lib/diagram.ts), so it holds only shapes and text. */}
      {!imageSrc && record.diagram && <div class="card__thumbnail" dangerouslySetInnerHTML={{ __html: record.diagram }} />}
      <h2 class="card__name" id={`${id}-name`}>
        <CardLink href={record.url}>{record.name}</CardLink>
      </h2>
      {subtitle && <p class="card__subtitle">{subtitle}</p>}
      {record.summary && <p class="card__summary">{record.summary}</p>}
      <p class="card__foot">
        {homebrew && <span class="card__homebrew">Homebrew</span>}
        <span class="card__source">{homebrew ? `${source} · by ${record.author}` : source}</span>
      </p>
    </article>
  );
}

/** A card's subtitle: the entry's, unless it says only the type's label or repeats the summary. */
export const cardSubtitle = (subtitle: string | undefined, typeLabel: string, summary: string): string | undefined =>
  subtitle === undefined || subtitle === '' || subtitle === typeLabel || subtitle === summary ? undefined : subtitle;
