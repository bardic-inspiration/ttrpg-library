import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { armorAc, armorRows } from '#rulesets/dnd-5e-2024/armor.ts';
import { deriveCreature } from '#rulesets/dnd-5e-2024/derive.ts';
import { tables } from '#rulesets/dnd-5e-2024/index.ts';
import type { LinkedEntry } from '#rulesets/module.ts';
import type { CreatureStats } from '#rulesets/dnd-5e-2024/types.ts';

// docs/site/create.md#suggestions; #953.
const read = (dir: string): LinkedEntry[] =>
  readdirSync(join(process.cwd(), dir))
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(process.cwd(), dir, f), 'utf8')) as LinkedEntry);
const rows = armorRows(read('content/dnd-5e-2024/equipment'), { primitives: read('rulesets/dnd-5e-2024/rules/equipment') } as never);
const wearing = (ac: { note?: string }, gear: string[] = [], dex = 14) =>
  armorAc({ ac: { value: 10, ...ac }, gear: gear.map((ref) => ({ ref: `equipment/${ref}` })), abilities: { dex } } as unknown as CreatureStats, rows)?.ac;

describe('XP at CR 0', () => {
  const rat = (text: string) => ({ ...(read('content/dnd-5e-2024/creature')[0]!.stats as CreatureStats), cr: 0, traits: [], bonusActions: [], reactions: [], legendaryActions: undefined, actions: [{ name: 'Burn', kind: 'other' as const, text }] });

  it('counts damage written in prose', () => {
    expect(deriveCreature(rat('The target takes {dmg:1d4:fire}.'), tables).xp).toBe(10);
    expect(deriveCreature(rat('The target takes 2 (1d4) Fire damage.'), tables).xp).toBe(10);
    expect(deriveCreature(rat('It regains 1d4 Hit Points.'), tables).xp).toBe(0);
  });
});

describe('armorAc', () => {
  it('gives the AC of every SRD creature with armor or a shield in its gear', () => {
    const geared = read('content/dnd-5e-2024/creature').filter(
      (e) => e.author === 'publisher' && ((e.stats as CreatureStats).gear ?? []).some((g) => typeof g !== 'string' && rows.some((r) => r.key === g.ref)),
    );
    expect(geared).toHaveLength(28);
    for (const e of geared) expect(armorAc(e.stats as CreatureStats, rows)?.ac, e.id).toBe((e.stats as CreatureStats).ac.value);
  });

  it('reads each armor’s Dexterity rule, and a shield', () => {
    expect(wearing({ note: 'plate armor, shield' })).toBe(20);
    expect(wearing({ note: 'chain shirt' }, [], 18)).toBe(15);
    expect(wearing({ note: 'studded leather' }, [], 18)).toBe(16);
    expect(wearing({}, ['shield'])).toBe(14);
  });

  it('takes the note over the gear, and homebrew armor counts', () => {
    expect(wearing({ note: 'leather armor' }, ['plate-armor'])).toBe(13);
    expect(wearing({ note: 'silvered chain coat' })).toBe(15);
  });

  it('gives nothing for natural armor, anything unknown, or nothing worn', () => {
    expect(wearing({ note: 'natural armor' }, ['plate-armor'])).toBeUndefined();
    expect(wearing({ note: 'natural armor, shield' })).toBeUndefined();
    expect(wearing({ note: 'mage armor' })).toBeUndefined();
    expect(wearing({}, ['longsword'])).toBeUndefined();
  });
});
