// The ruleset's calibration (docs/rulesets.md#the-ruleset-module): per-entry numbers and creature-type
// profiles the create forms read. Every number comes from `deriveCreature`, `creatureDpr`, or the stored
// stats, so no page computes one.

import { weaponRows } from './weapons.ts';
import type { Calibration, LinkedEntry } from '../module.ts';
import type { RulesData } from '#lib/rules.ts';
import { armorRows } from './armor.ts';
import { creatureDpr } from './balance.ts';
import { deriveCreature } from './derive.ts';
import { itemHints, spellHints } from './hints.ts';
import { PUBLISHER } from '../module.ts';
import tablesJson from './tables.json' with { type: 'json' };
import type { Ability, CreatureStats, ItemStats, SpellStats, Tables } from './types.ts';

const tables = tablesJson as Tables;

/** A creature type needs this many creatures for a profile. */
export const MIN_PROFILE = 3;

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
};

/** The share of `items` for which `has` holds, to two places. */
const share = (count: number, total: number): number => Math.round((count / total) * 100) / 100;

const head = (e: LinkedEntry) => ({ id: e.id, name: e.name, official: e.author === PUBLISHER });

function creatureRows(entries: LinkedEntry[]) {
  return entries.map((e) => {
    const stats = e.stats as CreatureStats;
    const derived = deriveCreature(stats, tables);
    const { dpr, kind, roll } = creatureDpr(stats, tables);
    return {
      ...head(e),
      creatureType: stats.creatureType,
      cr: stats.cr,
      ac: stats.ac.value,
      hp: derived.hp.average,
      attackBonus: kind === 'attack' && roll !== undefined ? roll : null,
      dpr,
      saveDc: kind === 'save' && roll !== undefined ? roll : null,
      spellcasting: stats.spellcasting !== undefined,
      abilities: stats.abilities,
    };
  });
}

function creatureProfiles(entries: LinkedEntry[]): Record<string, unknown> {
  const byType = new Map<string, CreatureStats[]>();
  for (const e of entries) {
    const stats = e.stats as CreatureStats;
    byType.set(stats.creatureType, [...(byType.get(stats.creatureType) ?? []), stats]);
  }
  const profiles: Record<string, unknown> = {};
  for (const [type, group] of [...byType].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (group.length < MIN_PROFILE) continue;
    const n = group.length;
    const shares = (names: (s: CreatureStats) => string[]): Record<string, number> => {
      const counts = new Map<string, number>();
      for (const s of group) for (const name of new Set(names(s))) counts.set(name, (counts.get(name) ?? 0) + 1);
      return Object.fromEntries([...counts].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, count]) => [name, share(count, n)]));
    };
    const kinds = new Map<string, number>();
    for (const s of group) for (const a of s.actions ?? []) kinds.set(a.kind, (kinds.get(a.kind) ?? 0) + 1);
    profiles[type] = {
      count: n,
      abilities: Object.fromEntries(tables.abilities.map((a: Ability) => [a, median(group.map((s) => s.abilities[a]))])),
      senses: shares((s) => Object.keys(s.senses ?? {}).filter((k) => k !== 'note')),
      damageImmunities: shares((s) => s.immunities?.damage ?? []),
      conditionImmunities: shares((s) => (s.immunities?.conditions ?? []).map((c) => c.ref)),
      actionKinds: [...kinds].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1)).map(([kind]) => kind),
    };
  }
  return profiles;
}

function spellRows(entries: LinkedEntry[]) {
  return entries.map((e) => {
    const stats = e.stats as SpellStats;
    return {
      ...head(e),
      level: stats.level,
      school: stats.school,
      damageHints: { ...spellHints(stats), statBlock: (stats.statBlocks ?? []).length > 0 },
    };
  });
}

function itemRows(entries: LinkedEntry[], resolve: (key: string) => LinkedEntry | undefined) {
  return entries.map((e) => {
    const stats = e.stats as ItemStats;
    const bonuses = (stats.modifiers ?? []).flatMap((m) =>
      m.kind === 'ability-set' ? [] : [m.value ?? Math.max(0, ...Object.values(m.byVariant ?? {}))],
    );
    const levels = (stats.spells ?? []).flatMap(({ spell }) => {
      if (typeof spell === 'string') return [];
      const target = resolve(spell.ref);
      return target?.type === 'spell' ? [(target.stats as SpellStats).level] : [];
    });
    return {
      ...head(e),
      rarity: stats.rarity,
      category: stats.category,
      bonus: bonuses.length ? Math.max(...bonuses) : null,
      charges: typeof stats.charges?.max === 'number' ? stats.charges.max : null,
      spellLevels: levels,
      hints: itemHints(stats),
    };
  });
}

export function calibrate(type: string, entries: LinkedEntry[], rules?: RulesData): Calibration | undefined {
  const own = entries.filter((e) => e.type === type).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (type === 'creature') return { rows: creatureRows(own), profiles: creatureProfiles(own), armor: armorRows(entries, rules), weapons: weaponRows(rules) };
  if (type === 'spell') return { rows: spellRows(own) };
  if (type === 'item') {
    const byKey = new Map(entries.map((e) => [`${e.type}/${e.id}`, e]));
    return { rows: itemRows(own, (key) => byKey.get(key)) };
  }
  return undefined;
}
