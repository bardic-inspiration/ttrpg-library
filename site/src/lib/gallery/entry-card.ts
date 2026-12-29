// An entry's key line, read as its type's list reads it, and the Library's card for an entry a page
// shows outside a list (docs/site/templates.md#parts), both from the entry loaded at build time.

import registryJson from '@library/config/types.json' with { type: 'json' };
import { entryKey } from '#lib/refs.ts';
import { thumbnailDiagram } from '#lib/diagram/markup.ts';
import { at, refKeys } from '#lib/library-index.ts';
import { counted } from '../shell/sidebar-load.ts';
import { sourceName } from '../shell/sidebar.ts';
import { galleryConfig, type CardConfig, type LibraryRecord, type Registry, type TypeInfo } from './config.ts';
import { underKeyLine } from './card-subtitle.ts';
import { headerFacetData } from './facet-data.ts';
import { keyLine } from '../entries/key-line.ts';
import { entryPath, type Entry, type LoadedEntry } from '../data/library.ts';
import { phraseBook } from '../data/phrases.ts';
import { loadRules } from '../rules/data.ts';
import { cardSubtitle, entrySubtitle } from '#site/rulesets/dnd-5e-2024/lib/subtitle.ts';
import type { ArrangementContext } from '#site/rulesets/dnd-5e-2024/lib/arrangement.ts';
import { typeKey } from '../data/type-key.ts';
import { url } from '../url.ts';

const registry = registryJson as unknown as Registry;

/** The type's list config, with the names of any ref facet target the library's own facet data lacks, as a fixture's. */
function typeInfo(entry: Pick<Entry, 'ruleset' | 'type'>, facets: (info: TypeInfo) => Record<string, unknown>, names: Map<string, string>): TypeInfo | undefined {
  const data = headerFacetData();
  const info = galleryConfig(registry, data).types.get(typeKey(entry.ruleset, entry.type));
  if (!info) return undefined;
  const values = facets(info);
  const missing = info.fields.some((def) => {
    if (!def.ref) return false;
    const value = values[def.path];
    const keys = Array.isArray(value) ? value : value !== undefined ? [value] : [];
    return keys.some((k) => typeof k === 'string' && !(k in data.names) && names.has(k));
  });
  return missing ? galleryConfig(registry, { ...data, names: { ...data.names, ...Object.fromEntries(names) } }).types.get(typeKey(entry.ruleset, entry.type)) : info;
}

/** An entry's facet values, its key line (docs/site/gallery.md#key-lines), and its type's card config; nothing for a type the Library doesn't list. */
export function entryKeyLine(
  entry: Pick<Entry, 'ruleset' | 'type' | 'stats'>,
  derived: Record<string, unknown>,
  names: Map<string, string>,
): { keyLine: string; facets: Record<string, unknown>; card?: CardConfig } | undefined {
  const source = { stats: entry.stats, derived };
  const facetsOf = (info: TypeInfo) => Object.fromEntries(info.fields.map((def) => [def.path, def.ref ? refKeys(at(source, def.path)) : at(source, def.path)]));
  const info = typeInfo(entry, facetsOf, names);
  if (!info) return undefined;
  const facets = facetsOf(info);
  return { keyLine: keyLine(phraseBook(entry.ruleset), info, facets), facets, ...(info.card && { card: info.card }) };
}

/** What the Library's card (`Card.tsx`) shows for an entry, without its Collection state. */
export interface EntryCardData {
  record: LibraryRecord;
  keyLine: string;
  subtitle?: string;
  /** Its source's name; none on that source's own page. */
  source?: string;
  /** A line in the card's foot, such as how many entries use a rule. */
  note?: string;
  imageSrc?: string;
  card?: CardConfig;
}

/**
 * The Library's card for an entry a page shows: its record as library.json holds it, its key line,
 * its subtitle when it says more than its type's label, its source's name, its art, and a map's
 * diagram from `diagram`, its source.
 */
export function entryCard({ entry, derived }: LoadedEntry, names: Map<string, string>, diagram?: string): EntryCardData {
  const config = registry[entry.ruleset]?.types[entry.type];
  const label = config?.label ?? entry.type;
  const keyed = entryKeyLine(entry, derived, names);
  const zones = (entry.stats as { zones?: { id: string }[] }).zones;
  const full = cardSubtitle(entrySubtitle(entry, config?.template, names, loadRules()), label, entry.summary);
  const subtitle = underKeyLine(entry.type, full, keyed?.keyLine ?? label);
  return {
    record: {
      id: entry.id,
      ruleset: entry.ruleset,
      source: entry.source ?? null,
      author: entry.author,
      type: entry.type,
      name: entry.name,
      summary: entry.summary,
      url: url(entryPath(entry)),
      image: entry.image ?? null,
      diagram: diagram !== undefined && zones ? thumbnailDiagram(diagram, zones.map((z) => z.id), `${entry.type}/${entry.id}`) : null,
      facets: keyed?.facets ?? {},
      createdAt: (entry.meta as { createdAt?: string } | undefined)?.createdAt ?? null,
      refs: [],
      refBy: [],
    },
    keyLine: keyed?.keyLine ?? label,
    ...(subtitle !== undefined && { subtitle }),
    source: sourceName(registry, counted(entry)),
    ...(entry.image && { imageSrc: url(entry.image) }),
    ...(keyed?.card && { card: keyed.card }),
  };
}

/** What a part's Library cards need to show as a CardGallery (docs/site/templates.md#parts): the cards, their name heading level (one below the part's unless given), and a carousel row's name when two or more share it, their type's plural when they share one. */
export function partGallery(
  entries: LoadedEntry[],
  context: Pick<ArrangementContext, 'level' | 'refs' | 'diagram'>,
  level = Math.min(context.level + 1, 6),
): { cards: EntryCardData[]; level: number; layout: 'grid' | 'carousel'; label?: string; class: string } {
  const cards = entries.map((loaded) => entryCard(loaded, context.refs.names, loaded.entry.type === 'map' ? context.diagram(entryKey(loaded.entry)) : undefined));
  const types = [...new Set(entries.map(({ entry }) => entry.type))];
  const typeName = types.length === 1 ? registry[entries[0]!.entry.ruleset]?.types[types[0]!]?.plural : undefined;
  const row = entries.length > 1;
  return { cards, level, layout: row ? 'carousel' : 'grid', label: row ? (typeName ?? 'Entries') : undefined, class: 'part-library-cards' };
}
