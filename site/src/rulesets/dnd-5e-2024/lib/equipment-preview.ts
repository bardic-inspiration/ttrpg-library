// What a hover preview shows of dnd-5e-2024 equipment (docs/site/search.md#rule-and-entry-previews): a card's
// key line and subtitle from its group, one summary line (a weapon's damage, properties, and
// mastery with the damage drawn as dice; an armor's AC; a tool's ability and use; any other
// gear's first sentence), and its weight and cost.

import type { GroupTree } from '#lib/rules.ts';
import type { EquipmentStats } from '#rulesets/dnd-5e-2024/types.ts';
import { escapeHtml, withDice, type TextRefs } from '#site/lib/entries/markdown.ts';
import { firstSentence } from '#site/lib/rules/list.ts';
import { armorClassText, damageText, equipmentLines, propertyDetail } from './equipment.ts';
import { name } from './wording.ts';

/** The card a hover preview draws for a piece of equipment. */
export interface EquipmentPreviewCard {
  keyLine: string;
  subtitle?: string;
  summaryHtml?: string;
  meta: string[];
}

/** The lines a card carries as its figures rather than its summary. */
const FIGURES = ['Weight', 'Cost'];

/** The summary line's parts, as plain text. */
function summaryParts(stats: EquipmentStats, refs: TextRefs): string[] {
  const { weapon, armor, tool } = stats;
  if (weapon) {
    const properties = (weapon.properties ?? []).map((p) => {
      const detail = propertyDetail(weapon, p);
      return `${refs.names.get(p.ref) ?? p.ref}${detail ? ` (${detail})` : ''}`;
    });
    return [damageText(weapon.damage), ...properties, `Mastery: ${refs.names.get(weapon.mastery.ref) ?? weapon.mastery.ref}`];
  }
  if (armor) {
    return [
      `AC ${armorClassText(armor, stats.group === 'shields')}`,
      ...(armor.strength !== undefined ? [`Str ${armor.strength}`] : []),
      ...(armor.stealthDisadvantage ? ['Stealth disadvantage'] : []),
    ];
  }
  if (tool) return [name('ability', tool.ability), firstSentence(tool.utilize, refs)];
  if (stats.text) return [firstSentence(stats.text, refs)];
  return equipmentLines(stats, false)
    .filter((line) => !FIGURES.includes(line.label))
    .slice(0, 3)
    .map((line) => `${line.label} ${line.value}`);
}

/** The card for equipment `stats`, its group read from the `equipment` group tree. */
export function equipmentPreviewCard(stats: EquipmentStats, tree: GroupTree | undefined, refs: TextRefs): EquipmentPreviewCard {
  const group = tree?.byId.get(stats.group);
  let root = group;
  while (root?.parent !== undefined && tree?.byId.get(root.parent)) root = tree.byId.get(root.parent);
  const keyLine = root?.noun ?? root?.name ?? stats.group;
  const subtitle = group && group.name !== keyLine && group.name !== root?.name ? group.name : undefined;
  const parts = summaryParts(stats, refs).filter((part) => part !== '');
  const lines = equipmentLines(stats, stats.group === 'shields');
  const meta = FIGURES.flatMap((label) => {
    const value = lines.find((line) => line.label === label)?.value;
    return value === undefined || value === '—' ? [] : [value];
  });
  return {
    keyLine,
    ...(subtitle && { subtitle }),
    ...(parts.length > 0 && { summaryHtml: withDice(escapeHtml(parts.join(' · '))) }),
    meta,
  };
}
