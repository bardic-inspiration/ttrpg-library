// The editor's live checks and links (docs/site/create.md#the-editor-in-the-forms): the validator's blocklist message, a literal number offered as
// a token, a rules name offered as a link, the `@` search, and the skeletons.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { termMatcher } from '#lib/text.ts';
import { checkEntry } from '#lib/check/index.ts';
import { ruleset as rulesetModule, tables } from '#rulesets/dnd-5e-2024/index.ts';
import type { CreatureStats, DerivedCreature } from '#rulesets/dnd-5e-2024/types.ts';
import { blocklistMessages, convertLiteral, literalsIn, mentionFinder, mentionTerms, refChoices, srdNameMessages } from '#site/lib/create/editor-support.ts';
import { filled, snippetsFor, type Skeleton, withSlots } from '#site/lib/create/skeletons.ts';
import { markdownViolations } from '#lib/check/text.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries } from '#site/lib/rules/lookups.ts';
import { skeletonProblems } from '../../../scripts/validate/balance.ts';
import { contextFromBundle } from '#lib/check/bundle.ts';
import type { Registry } from '#lib/registry.ts';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { checkBundle, fixtures, RULESET } from './helpers.ts';

const lookups = lookupEntries(loadRules().filter((r) => r.ruleset === RULESET));
const troll = fixtures.find((f) => f.id === 'troll')!.entry;
const derived = rulesetModule.derive('creature', troll.stats as unknown as CreatureStats) as unknown as DerivedCreature;

describe('originality checks', () => {
  it('shows the validator\'s own blocklist message', () => {
    const matcher = termMatcher(['Waterdeep']);
    const [message] = blocklistMessages('A road to Waterdeep.', matcher);
    expect(message).toMatch(/"Waterdeep" is on the blocklist/);
    const context = contextFromBundle(checkBundle(), rulesetModule, registryJson as unknown as Registry, new Set());
    const issues = checkEntry({ ...troll, summary: 'A road to Waterdeep, or so.', stats: troll.stats }, { ...context, blocklist: matcher });
    expect(issues.map((i) => i.message)).toContain(`summary: ${message}`);
  });
  it('says when a name is an SRD name', () => {
    expect(srdNameMessages('Fireball', new Set(['fireball']))[0]).toMatch(/is an SRD name/);
    expect(srdNameMessages('Emberfall', new Set(['fireball']))).toEqual([]);
  });
});

describe('literal numbers', () => {
  it('offers a token for "DC 15"', () => {
    const [literal] = literalsIn('Each target must succeed on a DC 15 saving throw.', derived, tables);
    expect(literal!.message).toMatch(/writes a derived number/);
    expect(literal!.token).toBeDefined();
    expect(convertLiteral('Each target must succeed on a DC 15 saving throw.', literal!)).toMatch(/\{dc[:=]\w+\} saving throw/);
  });
  it('leaves a token alone', () => {
    expect(literalsIn('Succeed on a {dc:con} saving throw.', derived, tables)).toEqual([]);
  });
});

describe('rule mentions', () => {
  const find = mentionFinder(mentionTerms(lookups));
  it('offers a link to the condition for "Poisoned"', () => {
    const text = 'The target has the Poisoned condition.';
    const [mention] = find(text, new Set());
    expect(text.slice(mention!.from, mention!.to)).toBe('Poisoned');
    expect(mention!.term.body).toBe('ref:condition/poisoned');
  });
  it('leaves a sentence start and a lower-case word plain', () => {
    expect(find('Poisoned creatures stumble. The poisoned stumble.', new Set())).toEqual([]);
  });
  it('links a glossary term at its first mention only', () => {
    const found = find('Roll with Advantage, then again with Advantage.', new Set());
    expect(found).toHaveLength(1);
  });
});

describe('the @ search', () => {
  const records = [{ type: 'spell', id: 'fireball', name: 'Fireball' }];
  it('finds library entries and rules by name', () => {
    expect(refChoices('fireb', records, lookups).map((h) => h.body)).toContain('ref:spell/fireball');
    expect(refChoices('poisoned', records, lookups).map((h) => h.body)).toContain('ref:condition/poisoned');
  });
});

describe('skeletons', () => {
  const skeletons = JSON.parse(readFileSync('rulesets/dnd-5e-2024/skeletons.json', 'utf8')) as Skeleton[];
  it('validates against its schema', async () => {
    expect(await skeletonProblems(skeletons)).toEqual([]);
  });
  it('passes the text rules once its slots are filled', () => {
    for (const skeleton of skeletons) {
      expect(markdownViolations(filled(skeleton.text, 'sample'))).toEqual([]);
      expect(withSlots(skeleton.text)).not.toContain('{slot:');
    }
  });
  it('is offered to the types it names', () => {
    expect(snippetsFor(skeletons, 'item').map((s) => s.id)).toContain('charges-and-recharge');
    expect(snippetsFor(skeletons, 'item').map((s) => s.id)).not.toContain('attack-with-rider');
  });
});
