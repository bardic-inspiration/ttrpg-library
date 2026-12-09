// Text and derived data for dnd-5e-2024 weapons on the Weapons page (docs/site.md#rules-pages "List
// view"): a row's facts line, a preview's rules, and the SRD magic items that use the weapon as a base.

import { byName, type GroupTree, type Primitive } from '../../../lib/rules.ts';
import type { EquipmentStats } from '../../../rulesets/dnd-5e-2024/types.ts';
import { costText, damageText, propertyDetail, weightText } from './equipment.ts';
import { escapeHtml, escapeMarkdown, renderMarkdown, withDice, type TextRefs } from './markdown.ts';
import type { RulesContext } from './rules.ts';
import type { RulesListEntry, RulesListItem } from './rules-list.ts';
import { name, nounFor, pluralOf, sayText } from './wording.ts';

/** The most magic items a weapon's preview lists. */
const MAGIC_LIMIT = 5;

/** Rarities from the rarest down; one not listed (such as "varies") reads after them. */
const RARITY_ORDER = ['artifact', 'legendary', 'very-rare', 'rare', 'uncommon', 'common'];
const rarityRank = (rarity: string | undefined): number => {
  const at = RARITY_ORDER.indexOf(rarity ?? '');
  return at === -1 ? RARITY_ORDER.length : at;
};

/** The properties that set how many hands a weapon takes, as the SRD names them. */
const HANDS = ['weapon-property/two-handed', 'weapon-property/versatile'];

/** "Martial", "Melee": the words its group and its parent give it. */
function weaponCategory(tree: GroupTree | undefined, group: string): string[] {
  const leaf = tree?.byId.get(group);
  const parent = leaf?.parent === undefined ? undefined : tree?.byId.get(leaf.parent);
  return [parent?.qualifier, leaf?.heading].filter((word): word is string => word !== undefined);
}

/**
 * The SRD magic items that name this weapon, or a group it belongs to, as their base item, rarest
 * first and those that name the weapon itself before those that name any weapon of a kind.
 */
function magicItems(ctx: RulesContext, tree: GroupTree | undefined, weapon: Primitive): RulesListEntry[] {
  const own = `equipment/${weapon.id}`;
  const keys = [own, ...(tree?.groups.filter((g) => tree.contains(g.id, weapon)).map((g) => `equipment/${g.id}`) ?? [])];
  const found = new Map<string, { entry: RulesListEntry; rarity?: string; specific: boolean }>();
  for (const key of keys) {
    for (const link of ctx.links.get(key)?.refBy ?? []) {
      const target = ctx.targets.get(link.key);
      if (!link.key.startsWith('item/') || !link.path.startsWith('stats.baseItem') || !target?.official) continue;
      const prior = found.get(link.key);
      if (prior) {
        prior.specific ||= key === own;
        continue;
      }
      found.set(link.key, {
        entry: {
          key: link.key,
          name: target.name,
          path: target.path,
          type: 'item',
          official: true,
          ...(target.keyLine !== undefined && { keyLine: target.keyLine }),
          ...(target.rarity !== undefined && { rarity: target.rarity }),
        },
        ...(target.rarity !== undefined && { rarity: target.rarity }),
        specific: key === own,
      });
    }
  }
  return [...found.values()]
    .sort((a, b) => Number(b.specific) - Number(a.specific) || rarityRank(a.rarity) - rarityRank(b.rarity) || byName(a.entry, b.entry))
    .slice(0, MAGIC_LIMIT)
    .map(({ entry }) => entry);
}

/** The list items for every weapon on the Weapons page. */
export function weaponListItems(ctx: RulesContext, primitives: Primitive[]): RulesListItem[] {
  const refs: TextRefs = { names: ctx.names, ruleset: ctx.data.ruleset, paths: ctx.paths };
  const tree = ctx.data.groups.get('equipment');
  const textOf = (ref: string): string => String(ctx.data.primitives.find((p) => `${p.type}/${p.id}` === ref)?.stats.text ?? '');
  const nameOf = (ref: string): string => ctx.names.get(ref) ?? ref;

  return primitives.map((primitive) => {
    const stats = primitive.stats as unknown as EquipmentStats;
    const weapon = stats.weapon!;
    const hands = (weapon.properties ?? []).filter((p) => HANDS.includes(p.ref)).map((p) => nameOf(p.ref));
    const shown = [...weaponCategory(tree, stats.group), ...hands, name('damageType', weapon.damage.type)].join(' · ');
    const summary = [...weaponCategory(tree, stats.group), ...hands, damageText(weapon.damage)].join(' · ');
    const facts = [
      `***Category.*** ${weaponCategory(tree, stats.group).join(' ')}`,
      `***Damage.*** ${damageText(weapon.damage)}`,
      ...(stats.cost ? [`***Cost.*** ${costText(stats.cost)}`] : []),
      ...(stats.weight !== undefined ? [`***Weight.*** ${weightText(stats.weight)}`] : []),
    ].join('  \n');
    const properties = (weapon.properties ?? []).map((p) => {
      const detail = propertyDetail(weapon, p);
      return `***${nameOf(p.ref)}${detail ? ` (${escapeMarkdown(detail)})` : ''}.*** ${textOf(p.ref)}`;
    });
    const mastery = `***Mastery: ${nameOf(weapon.mastery.ref)}.*** ${textOf(weapon.mastery.ref)}`;
    const magic = magicItems(ctx, tree, primitive);
    return {
      id: primitive.id,
      name: primitive.name,
      summary,
      lead: withDice(escapeHtml(String(weapon.damage.dice ?? weapon.damage.flat))),
      summaryHtml: escapeHtml(shown),
      includes: [],
      bodyHtml: [facts, ...properties, mastery].map((text) => renderMarkdown(text, refs)),
      ...(magic.length > 0 && {
        related: {
          title: `Magic ${pluralOf(primitive.name)}:`,
          totalLabel: sayText('list.entryCount', { count: magic.length.toLocaleString('en'), entries: nounFor(magic.length, 'item') }),
          emptyLabel: '',
          buckets: [{ label: '', type: 'item', entries: magic }],
          flat: true,
        },
      }),
    };
  });
}
