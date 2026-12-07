// One card in a type's cards view (docs/site.md#gallery "Cards"): its key line as an eyebrow beside
// its bookmark, its art or a map's diagram, its name linking to its page, its subtitle when it says
// more than the type's label, its summary up to three lines, and a footer with its source, and the
// Homebrew tag and author for homebrew. The whole card opens its entry through the shared card link,
// and the bookmark sits above that link (docs/styling.md#shared-components "Click targets"). Accents
// come from data-type, never per-type CSS. With `rows`, as on a type's list, the card is focusable
// and a click outside its links previews it, so only its name opens its page
// (docs/site.md#gallery "The preview pane"); the previewed card is marked `aria-current`.
import type { CardConfig, LibraryRecord } from '../../lib/gallery/config.ts';
import { isHomebrew } from '../../lib/gallery/list.ts';
import { sentence, type PhraseBook } from '../../../../lib/wording/book.ts';
import { counted, list } from '../../../../lib/wording/grammar.ts';
import { toPlain } from '../../../../lib/wording/phrase.ts';
import CardLink, { linkedCard } from '../shared/CardLink.tsx';
import Bookmark from '../cart/Bookmark.tsx';
import { rowProps, type RowHandlers } from './Table.tsx';

const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;

const abilityList = (raw: unknown): string[] =>
  Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string').map((v) => v.toLowerCase()) : [];

function formatFooterItem(path: string, value: unknown, book: PhraseBook | undefined): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (path === 'derived.casterType' && typeof value === 'string') {
    const key = `class.casterFooter.${value}`;
    if (book?.sentences[key] !== undefined) return toPlain(sentence(book, key));
    return book?.vocabulary.casterType?.[value] ?? value;
  }
  if (path === 'derived.subclassCount' && typeof value === 'number') {
    return counted(value, 'subclass', book?.plurals);
  }
  return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
}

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
  /** What a reader does with the list's cards; without it, the whole card opens its entry. */
  rows?: RowHandlers;
  /** Whether it's the list's first card, which takes Tab focus until another has had it. */
  first?: boolean;
  /** Optional card layout configuration (`config/types.json`). */
  card?: CardConfig;
  /** The ruleset's phrase book, for formatted card metadata and ability labels. */
  book?: PhraseBook;
}

export default function Card({ record, keyLine, subtitle, source, imageSrc, inCart, onCart, rows, first = false, card, book }: CardProps) {
  const id = `card-${record.type}-${record.id}`;
  const homebrew = isHomebrew(record);
  const strip = card?.abilityStrip;
  const primaryAbilities = strip ? abilityList(record.facets[strip.primary]) : [];
  const saveAbilities = strip ? abilityList(record.facets[strip.saves]) : [];
  const primarySet = new Set(primaryAbilities);
  const saveSet = new Set(saveAbilities);
  const abilityLabel = (a: string) => book?.vocabulary.ability?.[a] ?? a.toUpperCase();
  const stripSummary = strip
    ? [
        primaryAbilities.length > 0 && `Primary ability: ${toPlain(list(primaryAbilities.map(abilityLabel), 'and'))}`,
        saveAbilities.length > 0 && `Saving throws: ${toPlain(list(saveAbilities.map(abilityLabel), 'and'))}`,
      ]
        .filter(Boolean)
        .join('. ')
    : '';
  const footerItems = (card?.footer ?? [])
    .map((path) => formatFooterItem(path, record.facets[path], book))
    .filter((item): item is string => item !== undefined);

  return (
    <article class={rows ? 'card' : `card ${linkedCard}`} data-type={record.type} aria-labelledby={`${id}-name`} {...rowProps(rows, record, first, 'aria-current')}>
      <div class="card__top">
        <p class="card__key">{keyLine}</p>
        <Bookmark name={record.name} inCart={inCart} onChange={onCart} />
      </div>
      {imageSrc && <img class="card__art" src={imageSrc} alt={record.name} loading="lazy" />}
      {/* The build checked and rewrote the diagram (lib/diagram.ts), so it holds only shapes and text. */}
      {!imageSrc && record.diagram && <div class="card__thumbnail" dangerouslySetInnerHTML={{ __html: record.diagram }} />}
      <h2 class="card__name" id={`${id}-name`}>
        <CardLink href={record.url} onClick={rows && (() => rows.onFollow(record))}>
          {record.name}
        </CardLink>
      </h2>
      {subtitle && <p class="card__subtitle">{subtitle}</p>}
      {record.summary && <p class="card__summary">{record.summary}</p>}
      {strip && (
        <div class="card__abilities">
          <div class="card__ability-strip" aria-hidden="true">
            {ABILITIES.map((ability) => (
              <span
                key={ability}
                class="card__ability"
                data-primary={primarySet.has(ability) || undefined}
                data-save={saveSet.has(ability) || undefined}
              >
                {ability.toUpperCase()}
                {saveSet.has(ability) && <span class="card__ability-dot" />}
              </span>
            ))}
          </div>
          {stripSummary && <span class="visually-hidden">{stripSummary}</span>}
        </div>
      )}
      {footerItems.length > 0 && (
        <p class="card__meta">
          {footerItems.map((item, index) => (
            <span key={index} class="card__meta-item">
              {item}
            </span>
          ))}
        </p>
      )}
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
