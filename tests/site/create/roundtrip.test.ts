// The create forms' round trip (docs/site/create.md#round-trip): an entry opened and written back keeps every content field.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Entry } from '#site/lib/data/library.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import { roundTripLoss } from '#site/lib/create/problems.ts';
import { fixtures, set1 } from './helpers.ts';

describe('set 1 round-trips through the forms', () => {
  it('lists 52 entries', () => {
    expect(fixtures).toHaveLength(52);
    expect(Object.keys(set1.ids)).toEqual(['creature', 'spell', 'item', 'condition', 'feat', 'background', 'equipment']);
  });

  it.each(fixtures.map((f) => [f.type, f.id, f] as const))('%s %s', (type, _id, { entry }) => {
    const form = forms[type]!;
    const meta = { ruleset: entry.ruleset, type: entry.type, id: entry.id, author: entry.author, meta: entry.meta };
    const back = form.toEntry(form.toDraft(entry), meta);
    for (const field of ['name', 'summary', 'description', 'stats'] as const) expect(back[field]).toEqual(entry[field]);
    expect(roundTripLoss(entry, form)).toEqual([]);
  });
});

describe.each([
  ['creature', 500],
  ['spell', 400],
  ['item', 400],
  ['condition', 2],
  ['feat', 10],
  ['background', 4],
  ['equipment', 10],
] as const)('every library %s round-trips through its form', (type, floor) => {
  const dir = join(process.cwd(), 'content', 'dnd-5e-2024', type);
  const entries = readdirSync(dir).filter((file) => file.endsWith('.json')).map((file) => JSON.parse(readFileSync(join(dir, file), 'utf8')) as Entry);

  it('covers the whole library', () => {
    expect(entries.length).toBeGreaterThan(floor);
  });

  it('loses nothing in any of them', () => {
    const form = forms[type]!;
    const lost = entries.flatMap((entry) => {
      const meta = { ruleset: entry.ruleset, type: entry.type, id: entry.id, author: entry.author, meta: entry.meta };
      const back = form.toEntry(form.toDraft(entry), meta);
      return [...roundTripLoss(entry, form).map((issue) => `${entry.id}: ${issue.message}`), ...(JSON.stringify(Object.keys(back.stats as object).sort()) === JSON.stringify(Object.keys(entry.stats as object).sort()) ? [] : [`${entry.id}: stat keys differ`])];
    });
    expect(lost).toEqual([]);
  });
});
