// One card in a type's cards view (docs/site/gallery.md#gallery "Cards"): its key line as an eyebrow beside
// its bookmark, its art or a map's diagram, its name linking to its page, its subtitle when it says
// more than the type's label, its summary up to three lines, and, pinned to the card's foot so a row
// of cards lines up, its ability strip, its figures, and its source, with the Homebrew tag and author
// for homebrew. The whole card opens its entry through the shared card link,
// and the bookmark sits above that link (docs/site/components.md#component-reference "Click targets"). Accents
// come from data-type, never per-type CSS. With `rows`, as on a type's list, the card is focusable
// and a click outside its links previews it, so only its name opens its page
// (docs/site/gallery.md#gallery "The preview pane"); the previewed card is marked `aria-current`.
import { useMemo } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { CardConfig, LibraryRecord } from '#site/lib/gallery/config.ts';
import { isHomebrew } from '#site/lib/gallery/list.ts';
import { sentence, type PhraseBook } from '#lib/wording/book.ts';
import { counted, list } from '#lib/wording/grammar.ts';
import { toPlain } from '#lib/wording/phrase.ts';
import CardLink, { linkedCard } from './CardLink.tsx';
import Media from './Media.tsx';
import Tag from './Tag.tsx';
import Rating from './Rating.tsx';
import Die, { dieOf } from '#site/icons/Die.tsx';
import { ratingOf } from '#site/lib/gallery/ratings.ts';
import Bookmark from './Bookmark.tsx';
import { rowProps, type RowHandlers } from './DataTable.tsx';
import './card.css';

// Keep a separator with the fact before it, while letting long facts wrap inside a narrow card.
const keyParts = (line: string): ComponentChildren => {
  const parts = line.split(' · ');
  if (parts.length === 1) return line;
  return parts.map((part, i) => <span key={i}>{part}{i < parts.length - 1 && ' · '}</span>);
};

const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;

const abilityList = (raw: unknown): string[] =>
  Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string').map((v) => v.toLowerCase()) : [];

type Formatter = (value: unknown, book: PhraseBook | undefined) => string | undefined;

/** The footer formatters, keyed by the facet path a type's `card.footer` names; any other path reads as plain text. */
const FOOTER_FORMATTERS: Record<string, Formatter> = {
  'derived.casterType': (value, book) => {
    if (typeof value !== 'string') return undefined;
    const key = `class.casterFooter.${value}`;
    if (book?.sentences[key] !== undefined) return toPlain(sentence(book, key));
    return book?.vocabulary.casterType?.[value] ?? value;
  },
  'derived.subclassCount': (value, book) => (typeof value === 'number' ? counted(value, 'subclass', book?.plurals) : undefined),
};

function formatFooterItem(path: string, value: unknown, book: PhraseBook | undefined): string | undefined {
  if (value === undefined || value === null) return undefined;
  const format = FOOTER_FORMATTERS[path];
  if (format) return format(value, book);
  return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
}

/** A subtitle with each die it names, as a class's hit die, drawn as the tables draw it. */
const subtitleDice = (text: string): ComponentChildren =>
  text.split(/(?<![\w-])(d\d+)(?![\w-])/i).map((part, index) => {
    const die = index % 2 === 1 ? dieOf(part) : undefined;
    return die ? <Die key={index} die={die} label={die.toUpperCase()} /> : part;
  });

export interface LibraryCardProps {
  record: LibraryRecord;
  /** Scope the heading to the occurrence when an entry appears more than once on the page. */
  nameId?: string;
  /** Its key line (docs/site/gallery.md#key-lines). */
  keyLine: string;
  /** Its subtitle, when it says more than the type's label and its summary. */
  subtitle?: string;
  /** Its source's name, as the table's Source column reads it; without it, as on that source's own page, the foot names no source. */
  source?: string;
  /** A line in its foot, such as how many entries use a rule. */
  note?: string;
  /** The art's URL under the site base, when the entry has art. */
  imageSrc?: string;
  /** Whether the entry is in the Collection. */
  collected: boolean;
  /** Toggles the entry in the Collection; without it, the card has no bookmark. */
  onCollect?: (collected: boolean) => void;
  /** What a reader does with the list's cards; without it, the whole card opens its entry. */
  rows?: RowHandlers;
  /** Whether it's the list's first card, which takes Tab focus until another has had it. */
  first?: boolean;
  /** Optional card layout configuration (`config/types.json`). */
  card?: CardConfig;
  /** The ruleset's phrase book, for formatted card metadata and ability labels. */
  book?: PhraseBook;
  /** Its name's heading level: 2 in a list, deeper under a page's sections. */
  level?: number;
}

function LibraryCard({ rows, first = false, ...props }: LibraryCardProps) {
  const { record, keyLine, subtitle, source, note, imageSrc, collected, onCollect, card, book, level } = props;
  const nameId = props.nameId ?? `card-${record.type}-${record.id}-name`;
  const onFollow = rows?.onFollow;
  // Row focus and preview selection only change the article's attributes.
  const content = useMemo(
    () => cardBody({ ...props, nameId, onFollow }),
    [record, keyLine, subtitle, source, note, imageSrc, collected, onCollect, card, book, level, nameId, onFollow],
  );
  return (
    <article class={rows ? 'card' : `card ${linkedCard}`} data-type={record.type} aria-labelledby={nameId} {...rowProps(rows, record, first, 'aria-current')}>
      {content}
    </article>
  );
}

type LibraryContentProps = Omit<LibraryCardProps, 'rows' | 'first'> & { nameId: string; onFollow?: RowHandlers['onFollow'] };

function cardBody({ record, nameId, keyLine, subtitle, source, note, imageSrc, collected, onCollect, onFollow, card, book, level = 2 }: LibraryContentProps) {
  const Name = `h${level}` as 'h2';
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
  const rating = ratingOf(record);
  const hasFoot = source !== undefined || note !== undefined || rating !== null;
  const footerItems = (card?.footer ?? [])
    .map((path) => formatFooterItem(path, record.facets[path], book))
    .filter((item): item is string => item !== undefined);

  return (
    <>
      <div class="card__top">
        <p class="card__key">{keyParts(keyLine)}</p>
        {onCollect && <Bookmark name={record.name} collected={collected} onChange={onCollect} />}
      </div>
      {imageSrc ? <Media variant="art" src={imageSrc} name={record.name} lazy /> : record.diagram ? <Media variant="thumbnail" diagram={record.diagram} name={record.name} /> : null}
      <Name class="card__name" id={nameId}>
        <CardLink href={record.url} onClick={onFollow && (() => onFollow(record))}>
          {record.name}
        </CardLink>
      </Name>
      {subtitle && <p class="card__subtitle">{subtitleDice(subtitle)}</p>}
      {record.summary && <p class="card__summary">{record.summary}</p>}
      {(strip || footerItems.length > 0 || hasFoot) && (
        <div class="card__footer">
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
          {hasFoot && (
            <p class="card__foot">
              {source !== undefined && homebrew && <Tag official={false} class="card__tag" />}
              {source !== undefined && <span class="card__source">{homebrew ? `${source} · by ${record.author}` : source}</span>}
              {note !== undefined && <span class="card__note">{note}</span>}
              {rating && <Rating mean={rating.mean} count={rating.count} />}
            </p>
          )}
        </div>
      )}
    </>
  );
}

export interface CompactCardProps {
  /** The card's page. */
  href: string;
  name: string;
  /** Its status tag, beside the name's line. */
  tag?: ComponentChildren;
  /** Its italic tagline. */
  tagline?: string;
  /** Its name's heading level; without it the name is plain text in the link. */
  level?: number;
  /** Extra rows under the tagline, as the class page's feature list and actions. */
  children?: ComponentChildren;
  /** Data and state attributes on the card's root. */
  root?: Record<string, string | undefined>;
}

function CompactCard({ href, name, tag, tagline, level, children, root }: CompactCardProps) {
  const Name = level ? (`h${level}` as 'h2') : 'span';
  return (
    <article class={`card card--compact ${linkedCard}`} {...root}>
      <div class="card__heading">
        <Name class="card__name">
          <CardLink href={href}>{name}</CardLink>
        </Name>
        {tag}
      </div>
      {tagline && <p class="card__tagline">{tagline}</p>}
      {children}
    </article>
  );
}

export interface RuleCardProps {
  /** The rule's place on its rules page. */
  href: string;
  name: string;
  /** Its key line, as a library card's eyebrow. */
  keyLine: string;
  /** Its entry type, for the accent. */
  type?: string;
  subtitle?: string;
  /** Its summary as markup, when it draws something (the dice of a weapon's damage). */
  summaryHtml?: string;
  /** Its figures, as a library card's footer items. */
  meta?: string[];
  /** The source's name. */
  source: string;
  /** What sits above the key line, such as a preview's way back. */
  lead?: ComponentChildren;
  level?: number;
}

/** A rule a page defines, such as a weapon, in a library card's arrangement. */
function RuleCard({ href, name, keyLine, type, subtitle, summaryHtml, meta = [], source, lead, level = 2 }: RuleCardProps) {
  const Name = `h${level}` as 'h2';
  return (
    <article class={`card ${linkedCard}`} data-type={type}>
      {lead}
      <p class="card__key">{keyParts(keyLine)}</p>
      <Name class="card__name">
        <CardLink href={href}>{name}</CardLink>
      </Name>
      {subtitle && <p class="card__subtitle">{subtitle}</p>}
      {summaryHtml && <p class="card__summary" dangerouslySetInnerHTML={{ __html: summaryHtml }} />}
      <div class="card__footer">
        {meta.length > 0 && (
          <p class="card__meta">
            {meta.map((item, index) => (
              <span key={index} class="card__meta-item">
                {item}
              </span>
            ))}
          </p>
        )}
        <p class="card__foot">
          <span class="card__source">{source}</span>
        </p>
      </div>
    </article>
  );
}

export interface SourceCardProps {
  /** The spine's label, the source's status word. */
  spine: string;
  /** The source's status, for the spine's color. */
  status: 'official' | 'homebrew';
  /** The source summary: its Tag, name, by-line, and TypeBar. The summary holds the card link. */
  children: ComponentChildren;
}

function SourceCard({ spine, status, children }: SourceCardProps) {
  return (
    <article class={`card card--source ${linkedCard}`} data-status={status}>
      <span class="card__spine" aria-hidden="true">
        {spine}
      </span>
      <div class="card__body">{children}</div>
    </article>
  );
}

export type CardProps =
  | ({ layout?: 'library' } & LibraryCardProps)
  | ({ layout: 'compact' } & CompactCardProps)
  | ({ layout: 'rule' } & RuleCardProps)
  | ({ layout: 'source' } & SourceCardProps);

/** The one linked card (docs/site/components.md#component-reference "Card"): a named layout fixes the slots it arranges. */
export default function Card(props: CardProps) {
  switch (props.layout) {
    case 'compact':
      return <CompactCard {...props} />;
    case 'rule':
      return <RuleCard {...props} />;
    case 'source':
      return <SourceCard {...props} />;
    default:
      return <LibraryCard {...props} />;
  }
}
