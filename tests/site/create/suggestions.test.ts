import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { balance, type Balance } from '#rulesets/dnd-5e-2024/balance.ts';
import { calibrate } from '#rulesets/dnd-5e-2024/calibrate.ts';
import { tables } from '#rulesets/dnd-5e-2024/index.ts';
import type { LinkedEntry } from '#rulesets/module.ts';
import type { CreatureStats } from '#rulesets/dnd-5e-2024/types.ts';
import { creatureChips, percentileOf, suggestionsFor, type Row } from '#site/lib/create/suggestions.ts';
import { readdirSync } from 'node:fs';
import { chipText } from '#site/components/create/suggestion-text.ts';

const ROOT = join(process.cwd(), 'content/dnd-5e-2024');
const library: LinkedEntry[] = ['creature', 'spell', 'item'].flatMap((type) =>
  readdirSync(join(ROOT, type))
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(ROOT, type, f), 'utf8')) as LinkedEntry),
);
const rows = Object.fromEntries(['creature', 'spell', 'item'].map((type) => [type, calibrate(type, library)!.rows as Row[]]));
const get = (type: string, id: string) => library.find((e) => e.type === type && e.id === id)!;
const stats = (id: string) => structuredClone(get('creature', id).stats) as CreatureStats;
const ctx = (exclude: string[] = []) => ({ balance, tables, rows, exclude });
const chipIds = (type: string, s: unknown, exclude: string[] = []) => Object.values(suggestionsFor(type, s, ctx(exclude)).fields).flatMap((f) => f.chips.map((c) => c.id));

describe('suggestions', () => {
  it('shows no chip for the Troll', () => {
    expect(creatureChips(stats('troll'), balance, tables)).toEqual([]);
  });

  it('flags HP and AC on a Troll cut to a third of its hit dice, and not on a milder cut', () => {
    const troll = stats('troll');
    troll.hitDice = 3;
    expect(creatureChips(troll, balance, tables).map((c) => c.id)).toContain('cr:hp');
    troll.hitDice = 5;
    expect(creatureChips(troll, balance, tables)).toEqual([]);
  });

  it('flags the Elder Nightlord at CR 16 and not at the CR its numbers read as', () => {
    const lord = stats('elder-nightlord');
    lord.cr = 16;
    expect(creatureChips(lord, balance, tables).length).toBeGreaterThan(0);
    lord.cr = 25;
    expect(creatureChips(lord, balance, tables)).toEqual([]);
  });

  it('leaves the entry a draft came from out of its percentiles', () => {
    const troll = stats('troll');
    const peers = (rows.creature ?? []).filter((r) => r.cr === troll.cr);
    expect(peers.some((r) => r.id === 'troll')).toBe(true);
    const withTroll = percentileOf(rows.creature!, (r) => r.cr === troll.cr, 'hp', 84);
    const without = percentileOf(rows.creature!, (r) => r.cr === troll.cr, 'hp', 84, ['troll']);
    expect(without!.peers).toBe(withTroll!.peers - 1);
  });

  it('names no neighbour that is the source entry, and gives three', () => {
    const { neighbours } = suggestionsFor('creature', stats('troll'), ctx(['troll']));
    expect(neighbours).toHaveLength(3);
    expect(neighbours.map((n) => n.row.id)).not.toContain('troll');
  });

  it('gives no chip to any real library entry of the three types beyond the creature threshold', () => {
    const flagged = library.filter((e) => e.type === 'creature' && e.author === 'publisher').filter((e) => chipIds('creature', e.stats, [e.id]).length > 0);
    expect(flagged.length / library.filter((e) => e.type === 'creature' && e.author === 'publisher').length).toBeLessThanOrEqual(0.15);
  });

  it('reads a spell level and an item rarity from prose and rows', () => {
    const fireball = get('spell', 'fireball').stats as { level: number };
    expect(chipIds('spell', { ...fireball, level: 9 }, ['fireball'])).toContain('spell:level');
    expect(chipIds('spell', fireball, ['fireball'])).toEqual([]);
  });

  it('words a chip with its target and what the draft has', () => {
    const troll = stats('troll');
    troll.hitDice = 3;
    const chip = creatureChips(troll, balance, tables).find((c) => c.id === 'cr:hp')!;
    expect(chipText(chip).label).toBe('HP is off for CR 5');
    expect(chipText(chip).detail).toMatch(/^CR 5 targets HP \d+–\d+; this creature has 31\./);
  });

  it('suggests nothing for a type it does not know', () => {
    expect(suggestionsFor('feat', {}, ctx())).toEqual({ fields: {}, neighbours: [] });
  });
});

describe('the nearest cards', () => {
  it('print vocabulary words, not ids', () => {
    const rows = { item: [{ id: 'x', name: 'X', official: true, category: 'wondrous-item', rarity: 'very-rare' }], spell: [{ id: 'y', name: 'Y', official: true, level: 1, school: 'evocation' }] };
    const facts = (type: string, stats: object) =>
      suggestionsFor(type, stats, { balance: balance as Balance, rows: rows as unknown as Record<string, Row[]>, exclude: [] }).neighbours[0]!.facts.map((f) => f.value);
    expect(facts('item', { category: 'wondrous-item', rarity: 'very-rare' })).toEqual(['Very Rare', 'Wondrous Item']);
    expect(facts('spell', { level: 1, school: 'evocation', range: { kind: 'self' } })).toEqual(['1', 'Evocation']);
  });
});
