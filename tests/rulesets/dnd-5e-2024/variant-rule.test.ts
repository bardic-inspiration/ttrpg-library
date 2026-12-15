import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { linkEntries, type RefEntry } from '#lib/refs.ts';
import { checkVariantRule } from '#rulesets/dnd-5e-2024/checks.ts';
import type { VariantRuleStats } from '#rulesets/dnd-5e-2024/types.ts';
import { loadEnvelopeValidator, loadRuleset, formatErrors } from '#scripts/validate/schema.ts';
import { FIXTURES } from '#tests/support/helpers.ts';

const ruleset = await loadRuleset('dnd-5e-2024');
const envelope = await loadEnvelopeValidator();
const validateStats = ruleset!.stats.get('variant-rule')!;

const baseEnvelope = (overrides: Record<string, unknown> = {}) => ({
  ruleset: 'dnd-5e-2024',
  author: 'bardic-inspiration',
  type: 'variant-rule',
  id: 'test-rule',
  name: 'Test Rule',
  summary: 'A standalone variant rule used to test schema and dependency checks.',
  stats: {
    mode: 'expands',
    domain: 'exploration',
    sections: [{ id: 'overview', title: 'Overview', text: 'Roll 1d6.' }],
  },
  meta: { createdAt: '2026-12-15', source: { kind: 'manual' } },
  ...overrides,
});

describe('variant-rule schema & checks', () => {
  it('validates the 3d6-hex-crawl fixture against envelope and variant-rule schemas', async () => {
    const raw = JSON.parse(await readFile(join(FIXTURES, 'variant-rule/3d6-hex-crawl.json'), 'utf8'));
    expect(envelope(raw), formatErrors(envelope.errors).join('\n')).toBe(true);
    expect(validateStats(raw.stats), formatErrors(validateStats.errors, 'stats').join('\n')).toBe(true);
    expect(checkVariantRule(raw.stats as VariantRuleStats)).toEqual([]);
  });

  it('requires affects when mode is modifies or replaces, and allows omitting it for expands', () => {
    const base = { domain: 'combat', sections: [{ id: 'rule', title: 'Rule', text: 'Use flanking.' }] };
    expect(validateStats({ mode: 'expands', ...base })).toBe(true);
    expect(validateStats({ mode: 'modifies', ...base })).toBe(false);
    expect(validateStats({ mode: 'replaces', ...base })).toBe(false);
    expect(validateStats({ mode: 'modifies', affects: ['Flanking'], ...base })).toBe(true);
    expect(validateStats({ mode: 'replaces', affects: ['Initiative'], ...base })).toBe(true);
  });

  it('rejects duplicate section ids', () => {
    const issues = checkVariantRule({
      mode: 'expands',
      domain: 'exploration',
      sections: [
        { id: 'watch', title: 'Watch 1', text: 'First.' },
        { id: 'watch', title: 'Watch 2', text: 'Second.' },
      ],
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]!.path).toBe('stats.sections[1].id');
  });

  it('validates optional requires on the envelope schema', () => {
    expect(envelope(baseEnvelope({ requires: [{ ref: 'variant-rule/3d6-hex-crawl', note: 'uses watch rules' }] }))).toBe(true);
    expect(envelope(baseEnvelope({ requires: [] }))).toBe(false);
    expect(envelope(baseEnvelope({ requires: [{ ref: 'spell/fireball' }] }))).toBe(false);
  });
});

describe('envelope requires ref resolution and cycle detection', () => {
  const entry = (type: string, id: string, requires?: { ref: string; note?: string }[]): RefEntry => ({
    file: `content/dnd-5e-2024/${type}/${id}.json`,
    ruleset: 'dnd-5e-2024',
    type,
    id,
    stats: {},
    ...(requires && { requires }),
  });

  it('resolves valid requires and creates forward and back links', () => {
    const rule = entry('variant-rule', '3d6-hex-crawl');
    const spell = entry('spell', 'wild-compass', [{ ref: 'variant-rule/3d6-hex-crawl' }]);
    const { links, issues } = linkEntries([rule, spell]);
    expect(issues).toEqual([]);
    expect(links.get('spell/wild-compass')?.refs).toEqual([{ path: 'requires[0]', key: 'variant-rule/3d6-hex-crawl' }]);
    expect(links.get('variant-rule/3d6-hex-crawl')?.refBy).toEqual([{ path: 'requires[0]', key: 'spell/wild-compass' }]);
  });

  it('rejects broken, non-variant-rule, self, and circular requires', () => {
    const missing = entry('spell', 'broken', [{ ref: 'variant-rule/missing' }]);
    expect(linkEntries([missing]).issues[0]?.message).toContain('does not resolve');

    const wrongType = entry('spell', 'wrong-type', [{ ref: 'spell/fireball' }]);
    expect(linkEntries([wrongType, entry('spell', 'fireball')]).issues[0]?.message).toContain('can only reference a variant-rule');

    const self = entry('variant-rule', 'self-loop', [{ ref: 'variant-rule/self-loop' }]);
    expect(linkEntries([self]).issues[0]?.message).toContain('cannot require itself');

    const a = entry('variant-rule', 'rule-a', [{ ref: 'variant-rule/rule-b' }]);
    const b = entry('variant-rule', 'rule-b', [{ ref: 'variant-rule/rule-a' }]);
    const cycleIssues = linkEntries([a, b]).issues;
    expect(cycleIssues.some((i) => i.message.includes('circular requires dependency'))).toBe(true);
  });
});
