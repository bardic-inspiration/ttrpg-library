// The Armor Class a creature's armor makes (docs/site/create.md#suggestions), by each armor's formula in the equipment
// rules and the library's homebrew armor. Nothing here is written to an entry: a creature's AC is the author's number.

import type { RulesData } from '#lib/rules.ts';
import type { LinkedEntry } from '../module.ts';
import { abilityMod } from './derive.ts';
import type { CreatureStats, EquipmentStats } from './types.ts';

type Formula = NonNullable<EquipmentStats['armor']>;

/** One armor or shield: its equipment key, name, and formula. A shield's `ac` adds to the armor's. */
export interface ArmorRow extends Pick<Formula, 'ac' | 'dex' | 'dexMax'> {
  key: string;
  name: string;
  shield?: true;
}

/** What an armor's Dexterity rule adds for a modifier. */
export const armorDex = (armor: Pick<Formula, 'dex' | 'dexMax'>, mod: number): number => (armor.dex ? Math.min(mod, armor.dexMax ?? Infinity) : 0);

/** Every armor and shield of the equipment rules, then of the library's own equipment. */
export function armorRows(entries: readonly LinkedEntry[], rules?: RulesData): ArmorRow[] {
  return [...(rules?.primitives ?? []), ...entries]
    .filter((e) => e.type === 'equipment')
    .flatMap(({ id, name, stats }): ArmorRow[] => {
      const { armor, group } = stats as EquipmentStats;
      if (!armor) return [];
      const { ac, dex, dexMax } = armor;
      return [{ key: `equipment/${id}`, name, ac, ...(dex && { dex }), ...(dexMax !== undefined && { dexMax }), ...(group === 'shields' && { shield: true as const }) }];
    });
}

/** The row a written name means: "Studded Leather Armor", or "studded leather". */
export function namedArmor(written: string, rows: readonly ArmorRow[]): ArmorRow | undefined {
  const wanted = written.trim().toLowerCase();
  return rows.find((row) => [row.name.toLowerCase(), row.name.toLowerCase().replace(/ armor$/, '')].includes(wanted));
}

/** The armor names an AC note lists: "chain shirt, shield". */
export const armorNames = (note: string | undefined): string[] => (note ?? '').split(/,| and /).map((part) => part.trim().toLowerCase()).filter(Boolean);

export interface ArmorAc {
  ac: number;
  /** The armor the number comes from; none for a shield alone. */
  armor?: ArmorRow;
  shield?: ArmorRow;
  /** What the Dexterity modifier adds. */
  dex: number;
}

/**
 * The AC from the armor and shield the AC note names, or else those in the gear. A note that names anything unknown, such as
 * natural armor, gives nothing, and so does a creature with neither armor nor shield.
 */
export function armorAc(stats: CreatureStats, rows: readonly ArmorRow[]): ArmorAc | undefined {
  const names = armorNames(stats.ac.note);
  const worn = names.length
    ? names.map((name) => namedArmor(name, rows))
    : (stats.gear ?? []).flatMap((item) => (typeof item === 'string' ? [] : (rows.find((row) => row.key === item.ref) ?? [])));
  if (worn.length === 0 || worn.some((row) => row === undefined)) return undefined;
  const found = worn as ArmorRow[];
  const mod = abilityMod(stats.abilities.dex);
  const shield = found.find((row) => row.shield);
  const [best] = found
    .filter((row) => !row.shield)
    .map((armor) => ({ armor, dex: armorDex(armor, mod) }))
    .sort((a, b) => b.armor.ac + b.dex - (a.armor.ac + a.dex));
  const dex = best ? best.dex : mod;
  return { ac: (best ? best.armor.ac + dex : 10 + dex) + (shield?.ac ?? 0), dex, ...(best && { armor: best.armor }), ...(shield && { shield }) };
}
