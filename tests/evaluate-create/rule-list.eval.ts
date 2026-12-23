// A test aid for the create forms' /evaluate rounds, lens B: the rule list and its comparison hold together, so a round's numbers
// mean what they say. Run with `npx vitest run --config tests/evaluate-create/vitest.config.ts tests/evaluate-create/rule-list.eval.ts`.
import { describe, expect, it } from 'vitest';
import { explain, matches, reads, testHolds } from '#scripts/evaluate-create/compare-rules.ts';
import { creatureNumbers } from '#scripts/evaluate-create/creature-numbers.ts';
import { loadLibraryFiles } from '#scripts/evaluate-create/library-breaks.ts';
import { withChange } from '#scripts/evaluate-create/perturb.ts';
import { LIBRARY_BREAKS, multiattackNames } from '#scripts/evaluate-create/rule-breaks.ts';
import { GLOSSARY_WITHOUT_RULES, RULES, glossaryRules } from '#scripts/evaluate-create/rules.ts';
import type { CreatureStats } from '#rulesets/dnd-5e-2024/types.ts';

const library = loadLibraryFiles();

describe('the rule list', () => {
  it('names each rule once, with evidence for its status and a treatment when the form lacks it', () => {
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length);
    expect(RULES.filter((r) => !r.test && !r.evidence).map((r) => r.id)).toEqual([]);
    expect(RULES.filter((r) => r.status === 'absent' && !r.treatment).map((r) => r.id)).toEqual([]);
    expect(RULES.filter((r) => r.library && !LIBRARY_BREAKS[r.library]).map((r) => r.id)).toEqual([]);
  });

  it('starts each test from an entry the library has, and says of every glossary entry what it gives a form', () => {
    expect(RULES.flatMap((r) => (r.test && !library.get(r.test.from) ? [r.id] : []))).toEqual([]);
    const glossary = library.entries.filter((e) => e.type === 'glossary').map((e) => e.id);
    expect(glossary.filter((id) => !glossaryRules(id) && !GLOSSARY_WITHOUT_RULES[id])).toEqual([]);
  });
});

describe('the comparison', () => {
  it('tells a rule’s move from the value’s own print, and leaves the rest unexplained', () => {
    const change = { path: 'abilities.con', input: 'abilities.con', to: 24 };
    const moves = Object.fromEntries(explain(RULES, 'creature', change, ['fact HP', 'fact AC']).map((m) => [m.key, m.by]));
    expect(moves['fact HP']).toContain('creature.hp');
    expect(moves['fact AC']).toEqual([]);
    expect(matches('actions.*[other].text', 'actions.*[other].text')).toBe(true);
    expect(reads(RULES.find((r) => r.id === 'spell.slot-base')!, 'creature', { path: 'level', input: 'level' })).toBe(false);
  });

  it('fails an absent rule’s test when a problem answers it', () => {
    const rule = RULES.find((r) => r.id === 'creature.hover-fly')!;
    expect(testHolds(rule, ['line speed']).holds).toBe(true);
    expect(testHolds(rule, ['line speed', 'problem + Speed hover: needs a Fly Speed']).holds).toBe(false);
  });

  it('finds a derived number that didn’t move', () => {
    const troll = library.get('creature/troll')!.stats as CreatureStats;
    const text = { 'fact HP': '94 ( 9 d10 + 45 )' };
    const hp = (s: CreatureStats) => creatureNumbers(s, { text }).wrong.filter((w) => w.where === 'fact HP');
    expect(hp(troll)).toEqual([]);
    expect(hp(withChange(troll, 'abilities.con', 24))).toHaveLength(1);
  });

  it('reads the attacks a Multiattack names', () => {
    expect(multiattackNames('The troll makes three Rend attacks, using Bite or Tail Slap in any combination.')).toEqual(['Rend', 'Bite', 'Tail Slap']);
  });
});
