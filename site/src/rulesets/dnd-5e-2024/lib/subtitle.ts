// An entry's subtitle as plain text (docs/site/gallery.md#gallery "The table"): the line its stat block's
// header shows under its name, "Large Aberration, Lawful Evil", read with the same helpers its
// template uses, with refs read by name. A list row shows it under the name; a card when it says
// more than the type's label.

import type { CharacterStats, CreatureStats, EquipmentStats, FeatStats, ItemStats, MapStats, SpellStats, SubclassStats } from '#rulesets/dnd-5e-2024/types.ts';
import { classLevels } from './character.ts';
import { sizeTypeLine } from './creature.ts';
import { featHeading } from './feat.ts';
import { formatTitle } from '#lib/format.ts';
import { subtitleLine, withEquipmentNames } from './item.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { renderInlineMarkdown } from '#site/lib/entries/markdown.ts';
import { baseLookup } from '#site/lib/rules/data.ts';
import type { RulesData } from '#lib/rules.ts';
import { levelLine } from './spell.ts';
import { templateFor } from '#site/lib/entries/template.ts';

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };

/** Inline markdown as the text it reads: its refs by name, its tags dropped. */
export const plainMarkdown = (markdown: string, names: Map<string, string>, ruleset: string): string =>
  renderInlineMarkdown(markdown, { names, ruleset, plain: true })
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|#39);/g, (e) => ENTITIES[e] ?? e);

/** The fixed subtitles of the templates whose header names the type. */
const FIXED: Record<string, string> = {
  'background-card': 'Background',
  'class-page': 'Class',
  'condition-card': 'Condition',
  'species-page': 'Species',
};

/**
 * An entry's subtitle by its registry `template`, as its stat block's header reads it; a template
 * with no subtitle of its own (the generic layout, an encounter's or module's page) reads its summary.
 */
export function entrySubtitle(
  entry: Pick<Entry, 'ruleset' | 'name' | 'summary' | 'stats'>,
  template: string | undefined,
  names: Map<string, string>,
  rules: RulesData[],
  /** Field paths the view shows on its own, such as its columns' `path`s, which the subtitle leaves out. */
  omit: readonly string[] = [],
): string {
  const name = templateFor(template);
  const fixed = FIXED[name];
  if (fixed !== undefined) return fixed;
  const s = entry.stats;
  switch (name) {
    case 'creature-stat-block':
      return sizeTypeLine(s as CreatureStats);
    case 'spell-card':
      return plainMarkdown(levelLine(s as SpellStats), names, entry.ruleset);
    case 'item-card':
      return subtitleLine(s as ItemStats, withEquipmentNames(baseLookup(rules), names), omit);
    case 'feat-card':
      return plainMarkdown(featHeading(s as FeatStats), names, entry.ruleset);
    case 'equipment-card': {
      if (omit.includes('stats.group')) return '';
      const group = (s as EquipmentStats).group;
      return rules.find((r) => r.ruleset === entry.ruleset)?.groups.get('equipment')?.byId.get(group)?.name ?? group;
    }
    case 'character-profile':
      return classLevels(s as CharacterStats, names);
    case 'map-page':
      return `${formatTitle((s as MapStats).scale)} map`;
    case 'subclass-page':
      return (s as SubclassStats).tagline;
    default:
      return entry.summary;
  }
}

/** A card's subtitle: the entry's, unless it says only the type's label or repeats the summary. */
export const cardSubtitle = (subtitle: string | undefined, typeLabel: string, summary: string): string | undefined =>
  subtitle === undefined || subtitle === '' || subtitle === typeLabel || subtitle === summary ? undefined : subtitle;
