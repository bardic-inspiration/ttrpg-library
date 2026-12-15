// Archetype starts (docs/site/create.md#archetype-starts): every creature type with a profile yields a valid CR 5 start that reads
// as about CR 5, and a start takes what the library's creatures of the type have.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { balance, estimateCr } from '#rulesets/dnd-5e-2024/balance.ts';
import { calibrate } from '#rulesets/dnd-5e-2024/calibrate.ts';
import { ruleset, tables } from '#rulesets/dnd-5e-2024/index.ts';
import type { CreatureStats } from '#rulesets/dnd-5e-2024/types.ts';
import type { LinkedEntry } from '#rulesets/module.ts';
import { checkEntry } from '#lib/check/index.ts';
import { contextFromBundle } from '#lib/check/bundle.ts';
import type { Registry } from '#lib/registry.ts';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { donorRows, roleOf, startChoices, startFrom, type CreatureRow, type Profile } from '#site/lib/create/archetype.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import { checkBundle } from './helpers.ts';

const dir = join(process.cwd(), 'content/dnd-5e-2024/creature');
const library = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as LinkedEntry);
const calibration = calibrate('creature', library)!;
const rows = calibration.rows as unknown as CreatureRow[];
const profiles = calibration.profiles as unknown as Record<string, Profile>;
const byId = new Map(library.map((e) => [e.id, e]));
const context = contextFromBundle(checkBundle(), ruleset, registryJson as unknown as Registry, new Set());

function start(type: string, cr: number) {
  const role = startChoices(rows, profiles, balance).find((c) => c.type === type)!.roles[0]!;
  const donors = donorRows(rows, balance, type, role, cr).map((r) => byId.get(r.id)!.stats as CreatureStats);
  return startFrom({ type, cr, profile: profiles[type]!, donors, balance, tables });
}

describe('roles', () => {
  it('read from the data: casters cast, controllers save, and the rest split by damage against Armor Class', () => {
    const roles = new Set(rows.map((row) => roleOf(row, balance)));
    expect([...roles].sort()).toEqual(['brute', 'caster', 'controller', 'skirmisher']);
    for (const row of rows) if (row.spellcasting) expect(roleOf(row, balance)).toBe('caster');
  });

  it('puts a creature of the type nearest the challenge rating first', () => {
    const [first] = donorRows(rows, balance, 'beast', 'brute', 5);
    expect(first).toBeDefined();
    const best = Math.min(...rows.filter((r) => r.creatureType === 'beast' && roleOf(r, balance) === 'brute').map((r) => Math.abs(r.cr - 5)));
    expect(Math.abs(first!.cr - 5)).toBe(best);
  });
});

describe('archetype starts', () => {
  for (const type of Object.keys(profiles)) {
    it(`gives a ${type} a valid start at CR 5 that reads as about CR 5`, () => {
      const stats = start(type, 5);
      const form = forms.creature!;
      const draft = { ...form.blank!(), name: 'Start', summary: 'A start from the library.', stats };
      const entry = form.toEntry(draft, { ruleset: 'dnd-5e-2024', type: 'creature', id: 'start-test', author: 'Test', meta: { createdAt: '2026-01-01', source: { kind: 'user' } } });
      expect(checkEntry(entry, context).filter((issue) => issue.level === 'error')).toEqual([]);
      expect(Math.abs(estimateCr(stats, balance, tables).cr - 5)).toBeLessThanOrEqual(1);
      expect(stats.cr).toBe(5);
    });
  }

  it("takes the type's median abilities, so a Vampire-type start isn't given INT 6 and a Beast start isn't given Slam", () => {
    // Rescale moves the scores that drive the main attack and save; the mental scores stay the type's median.
    for (const type of ['undead', 'beast', 'fiend']) {
      const { abilities } = start(type, 5);
      for (const ability of ['int', 'wis', 'cha'] as const) expect(abilities[ability]).toBe(Math.round(profiles[type]!.abilities[ability]));
    }
    expect((start('beast', 5).actions ?? []).map((a) => a.name)).not.toContain('Slam');
  });
});
