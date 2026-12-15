// The editor reaches the library's tokens and refs (docs/site/create.md#the-editor-in-the-forms): every token and ref in the set-1 fixtures' prose
// is one an editor command can produce: `/` for a token, `@` for a ref, a mention link, or a literal-number conversion.
import { describe, expect, it } from 'vitest';
import { stringsIn } from '#lib/check/text.ts';
import { CREATURE_TOKENS, refInsertable } from '#site/lib/create/editor-support.ts';
import { loadEntries } from '#site/lib/data/library.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries } from '#site/lib/rules/lookups.ts';
import { fixtures, RULESET } from './helpers.ts';

const rules = loadRules();
const lookups = lookupEntries(rules.filter((r) => r.ruleset === RULESET));
const records = loadEntries(rules).map(({ entry: e }) => e).filter((e) => e.ruleset === RULESET).map((e) => ({ type: e.type, id: e.id, name: e.name }));

const kinds = new Set(CREATURE_TOKENS.map((t) => t.body.replace(/[:=].*$/, '')));
const producible = (body: string): boolean => (body.startsWith('ref:') ? refInsertable(body, records, lookups) : kinds.has(body.replace(/[:=].*$/, '')));

const found = fixtures.flatMap(({ type, id, entry }) =>
  [...stringsIn(entry.stats, 'stats'), ...stringsIn(entry.description ?? '', 'description')].flatMap(({ text }) =>
    [...text.matchAll(/\{([^{}]*)\}/g)].map((m) => ({ type, id, body: m[1]! })),
  ),
);

describe('token coverage on set 1', () => {
  it('finds tokens and refs to measure', () => {
    expect(found.length).toBeGreaterThan(20);
  });
  it('can produce at least 90% of them through the editor', () => {
    const missing = found.filter((f) => !producible(f.body));
    expect(missing.map((m) => `${m.type}/${m.id} {${m.body}}`)).toEqual([]);
    expect((found.length - missing.length) / found.length).toBeGreaterThanOrEqual(0.9);
  });
});
