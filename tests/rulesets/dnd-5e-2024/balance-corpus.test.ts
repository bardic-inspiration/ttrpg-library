import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  balance,
  estimateCr,
  estimateRarity,
  estimateSpellLevel,
  type ItemHints,
  type SpellHints,
} from '#rulesets/dnd-5e-2024/balance.ts';
import { tables } from '#rulesets/dnd-5e-2024/index.ts';
import type { CreatureStats, ItemStats, SpellStats } from '#rulesets/dnd-5e-2024/types.ts';

interface Official<S> {
  id: string;
  name: string;
  stats: S;
}

const ROOT = join(import.meta.dirname, '../../../content/dnd-5e-2024');
const official = <S>(type: string): Official<S>[] =>
  readdirSync(join(ROOT, type))
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(ROOT, type, f), 'utf8')))
    .filter((e) => e.author === 'publisher');

const share = (misses: string[], total: number): number => 1 - misses.length / total;
const report = (misses: string[]): string => `\n${misses.length} misses:\n${misses.join('\n')}`;

const crIndex = (cr: number): number => balance.creature.findIndex((r) => r.cr === cr);

/** Damage dice of a spell as written in its effect: the first "NdN ... damage" roll, summed with any alongside it. */
export function spellHints(stats: SpellStats): SpellHints {
  const text = stats.effect;
  const rolls = [...text.matchAll(/(\d+d\d+) (?:[A-Z][a-z]+(?:,? (?:or |and )?[A-Z][a-z]+)*) damage/g)].map((m) => m[1]!);
  const distinct = [...new Set(rolls)];
  const area = stats.range.area !== undefined || /each creature/i.test(text);
  const save = /saving throw/i.test(text);
  const attack = /spell attack/i.test(text);
  // Damage that no roll delivers (an unarmed strike, an incidental effect) doesn't make a damage spell.
  const dice = rolls.length > 0 && (save || attack) ? distinct.join('+') : undefined;
  const rider = Math.min(2, new Set(text.match(/\b(?:Prone|Restrained|Frightened|Blinded|Poisoned|Stunned|Paralyzed|Incapacitated|Charmed|Grappled|Speed|Deafened)\b|\{ref:condition\/[a-z]+\}/g)).size);
  const repeating = /start of (?:each|the creature's|its) turn|ends its turn|first time on a turn|enters the (?:wall's )?area|each turn/i.test(text);
  return { ...(dice ? { dice } : {}), area, save, attack, rider, repeating };
}

export function itemHints(stats: ItemStats): ItemHints {
  const bonus = /\+(\d) bonus to (?:attack|AC|Armor Class|saving)/i.exec(stats.effect);
  const extra = /extra (\d+d\d+)/i.exec(stats.effect);
  return { ...(bonus ? { flatBonus: Number(bonus[1]) } : {}), ...(extra ? { extraDamage: extra[1]! } : {}) };
}

describe('the estimators over the SRD', () => {
  it('put the challenge rating exact or within 1 step on 85% of creatures, and flag at most 15%', () => {
    const creatures = official<CreatureStats>('creature');
    const off: string[] = [];
    const flagged: string[] = [];
    for (const { id, stats } of creatures) {
      const est = estimateCr(stats, balance, tables);
      if (Math.abs(crIndex(est.cr) - crIndex(stats.cr)) > 1) off.push(`${id}: CR ${stats.cr}, estimated ${est.cr} (${est.defensive}/${est.offensive})`);
      if (est.flags.length > 0) flagged.push(`${id}: CR ${stats.cr}, ${est.flags.join(', ')}`);
    }
    expect(share(off, creatures.length), report(off)).toBeGreaterThanOrEqual(0.85);
    expect(flagged.length / creatures.length, report(flagged)).toBeLessThanOrEqual(0.15);
  });

  it('put the spell level within 1 on 80% of damage spells', () => {
    const misses: string[] = [];
    let total = 0;
    for (const { id, stats } of official<SpellStats>('spell')) {
      const level = estimateSpellLevel(spellHints(stats), balance);
      if (level === null) continue;
      total++;
      if (Math.abs(level - stats.level) > 1) misses.push(`${id}: level ${stats.level}, estimated ${level}`);
    }
    expect(total).toBeGreaterThan(50);
    expect(share(misses, total), report(misses)).toBeGreaterThanOrEqual(0.8);
  });

  it('put the rarity within 1 step on 85% of magic items', () => {
    const levels = new Map(official<SpellStats>('spell').map((s) => [`spell/${s.id}`, s.stats.level]));
    const rarities = balance.item.map((r) => r.rarity as string);
    const misses: string[] = [];
    let total = 0;
    for (const { id, stats } of official<ItemStats>('item')) {
      if (stats.rarity === 'artifact' || stats.rarity === 'varies') continue;
      total++;
      const { rarity } = estimateRarity(stats, itemHints(stats), balance, (ref) => levels.get(ref));
      if (Math.abs(rarities.indexOf(rarity) - rarities.indexOf(stats.rarity)) > 1) {
        misses.push(`${id}: ${stats.rarity}, estimated ${rarity}`);
      }
    }
    expect(share(misses, total), report(misses)).toBeGreaterThanOrEqual(0.85);
  });
});
