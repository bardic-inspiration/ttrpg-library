import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { calibrate } from '#rulesets/dnd-5e-2024/calibrate.ts';
import { deriveCreature } from '#rulesets/dnd-5e-2024/derive.ts';
import { tables } from '#rulesets/dnd-5e-2024/index.ts';
import type { LinkedEntry } from '#rulesets/module.ts';
import type { CreatureStats } from '#rulesets/dnd-5e-2024/types.ts';

// docs/rulesets.md#the-ruleset-module (`calibrate`); #760.
const ROOT = join(import.meta.dirname, '../../../content/dnd-5e-2024');
const library: LinkedEntry[] = ['creature', 'spell', 'item'].flatMap((type) =>
  readdirSync(join(ROOT, type))
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(ROOT, type, f), 'utf8')) as LinkedEntry),
);
const of = (type: string) => library.filter((e) => e.type === type);

describe('calibrate', () => {
  it.each(['creature', 'spell', 'item'])('has a row for every %s of the library', (type) => {
    const rows = calibrate(type, library)!.rows;
    expect(rows.map((r) => r.id)).toEqual(of(type).map((e) => e.id).sort());
  });

  it('gives a creature the CR, AC, and HP its detail page derives', () => {
    const rows = calibrate('creature', library)!.rows;
    for (const id of ['troll', 'jackal']) {
      const stats = of('creature').find((e) => e.id === id)!.stats as CreatureStats;
      expect(rows.find((r) => r.id === id)).toMatchObject({ cr: stats.cr, ac: stats.ac.value, hp: deriveCreature(stats, tables).hp.average });
    }
  });

  it('gives a profile only to a creature type with 3 or more creatures', () => {
    const { rows, profiles } = calibrate('creature', library)!;
    const counts = new Map<string, number>();
    for (const r of rows) counts.set(r.creatureType as string, (counts.get(r.creatureType as string) ?? 0) + 1);
    const expected = [...counts].filter(([, n]) => n >= 3).map(([t]) => t).sort();
    expect(Object.keys(profiles!).sort()).toEqual(expected);
    for (const [type, profile] of Object.entries(profiles!)) expect((profile as { count: number }).count).toBe(counts.get(type));
  });

  it('gives a spell and an item the hints their prose reads as', () => {
    const spells = calibrate('spell', library)!.rows;
    expect(spells.find((r) => r.id === 'fireball')!.damageHints).toMatchObject({ dice: '8d6', area: true, save: true });
    const items = calibrate('item', library)!.rows;
    expect(items.every((r) => typeof r.hints === 'object')).toBe(true);
  });

  it('writes nothing for other types', () => {
    expect(calibrate('feat', library)).toBeUndefined();
  });
});
