import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { linkEntries, type RefEntry } from '#lib/refs.ts';
import { checkVariantRule } from '#rulesets/dnd-5e-2024/checks.ts';
import type { VariantRuleStats } from '#rulesets/dnd-5e-2024/types.ts';
import { validateLibrary } from '#scripts/validate/index.ts';
import { loadEnvelopeValidator, loadRuleset } from '#scripts/validate/schema.ts';
import { formatErrors } from '#lib/check/schema.ts';
import { FIXTURES, tempLibrary } from '#tests/support/helpers.ts';

const ruleset = await loadRuleset('dnd-5e-2024');
const envelope = await loadEnvelopeValidator();
const validateStats = ruleset!.stats.get('variant-rule')!;

const MINI_LIBRARY_CONTENT = join(FIXTURES, 'variant-rule-library/content');
const temps: string[] = [];
afterEach(async () => {
  await Promise.all(temps.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function loadMiniLibraryEntries(): Promise<Record<string, any>[]> {
  const root = join(MINI_LIBRARY_CONTENT, 'dnd-5e-2024');
  const files = (await readdir(root, { recursive: true })).filter((f) => f.endsWith('.json')).sort();
  return Promise.all(files.map(async (f) => JSON.parse(await readFile(join(root, f), 'utf8')) as Record<string, any>));
}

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

describe('variant-rule multi-source mini-library validation', () => {
  it('validates all contrasting variant rules and dependent entries across types and sources with zero errors or warnings', async () => {
    const result = await validateLibrary(MINI_LIBRARY_CONTENT);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);

    const byKey = new Map(result.entries.map((e) => [`${e.entry.type}/${e.entry.id}`, e]));
    const hexCrawl = byKey.get('variant-rule/3d6-hex-crawl')!;
    const extremeWeather = byKey.get('variant-rule/extreme-weather-rules')!;
    const herbalism = byKey.get('variant-rule/advanced-herbalism-and-alchemy')!;

    // Multi-hop requires: encounter/blizzard-ambush -> 3d6-hex-crawl -> extreme-weather-rules
    expect(hexCrawl.refs.some((r) => r.path === 'requires[0]' && r.key === 'variant-rule/extreme-weather-rules')).toBe(true);
    expect(extremeWeather.refBy.some((r) => r.key === 'variant-rule/3d6-hex-crawl' && r.path === 'requires[0]')).toBe(true);
    expect(extremeWeather.refBy.some((r) => r.key === 'encounter/blizzard-ambush' && r.path === 'requires[1]')).toBe(true);
    expect(extremeWeather.refBy.some((r) => r.key === 'condition/frostbitten' && r.path === 'requires[0]')).toBe(true);
    expect(extremeWeather.refBy.some((r) => r.key === 'equipment/storm-cloak' && r.path === 'requires[0]')).toBe(true);
    expect(hexCrawl.refBy.some((r) => r.key === 'map/whispering-pines-hex' && r.path === 'requires[0]')).toBe(true);
    expect(herbalism.refBy.some((r) => r.key === 'feat/field-botanist' && r.path === 'requires[0]')).toBe(true);
    expect(herbalism.refBy.some((r) => r.key === 'item/aetherial-tincture' && r.path === 'requires[0]')).toBe(true);
  });
});

describe('variant-rule adversarial breakage tests (fail closed)', () => {
  async function validateEntries(entries: Record<string, any>[]) {
    const lib = await tempLibrary(entries);
    temps.push(lib.repo);
    return validateLibrary(lib.content, { assetsRoot: lib.repo });
  }

  it('rejects replaces or modifies omitting affects', async () => {
    for (const mode of ['replaces', 'modifies']) {
      const rule = baseEnvelope({ id: `missing-affects-${mode}`, name: `Missing Affects ${mode}`, stats: { mode, domain: 'combat', sections: [{ id: 's', title: 'S', text: 'Rule.' }] } });
      const res = await validateEntries([rule]);
      expect(res.errors.some((e) => e.message.includes('affects'))).toBe(true);
    }
  });

  it('rejects empty affects: [] or empty requires: [] (situational field rule)', async () => {
    const emptyAffects = baseEnvelope({
      id: 'empty-affects',
      name: 'Empty Affects',
      stats: { mode: 'expands', domain: 'combat', affects: [], sections: [{ id: 's', title: 'S', text: 'Rule.' }] },
    });
    const emptyRequires = baseEnvelope({ id: 'empty-requires', name: 'Empty Requires', requires: [] });
    const res = await validateEntries([emptyAffects, emptyRequires]);
    expect(res.errors.some((e) => e.file.includes('empty-affects') && e.message.includes('affects'))).toBe(true);
    expect(res.errors.some((e) => e.file.includes('empty-requires') && e.message.includes('requires'))).toBe(true);
  });

  it('rejects requires pointing to a missing variant-rule or a non-variant-rule entry', async () => {
    const missing = baseEnvelope({ id: 'missing-req', name: 'Missing Req', requires: [{ ref: 'variant-rule/does-not-exist' }] });
    const wrongType = baseEnvelope({ id: 'wrong-type-req', name: 'Wrong Type Req', requires: [{ ref: 'condition/blinded' }] });
    const res = await validateEntries([missing, wrongType]);
    expect(res.errors.some((e) => e.file.includes('missing-req') && e.message.includes('does not resolve'))).toBe(true);
    expect(res.errors.some((e) => e.file.includes('wrong-type-req') && e.message.includes('requires'))).toBe(true);
  });

  it('rejects self-dependency and 2-node or 3-node circular requires chains', async () => {
    const self = baseEnvelope({ id: 'rule-self', name: 'Rule Self', requires: [{ ref: 'variant-rule/rule-self' }] });
    const a2 = baseEnvelope({ id: 'rule-a2', name: 'Rule A2', requires: [{ ref: 'variant-rule/rule-b2' }] });
    const b2 = baseEnvelope({ id: 'rule-b2', name: 'Rule B2', requires: [{ ref: 'variant-rule/rule-a2' }] });
    const a3 = baseEnvelope({ id: 'rule-a3', name: 'Rule A3', requires: [{ ref: 'variant-rule/rule-b3' }] });
    const b3 = baseEnvelope({ id: 'rule-b3', name: 'Rule B3', requires: [{ ref: 'variant-rule/rule-c3' }] });
    const c3 = baseEnvelope({ id: 'rule-c3', name: 'Rule C3', requires: [{ ref: 'variant-rule/rule-a3' }] });

    const res = await validateEntries([self, a2, b2, a3, b3, c3]);
    expect(res.errors.some((e) => e.file.includes('rule-self') && e.message.includes('cannot require itself'))).toBe(true);
    expect(res.errors.some((e) => e.file.includes('rule-a2') && e.message.includes('circular requires dependency'))).toBe(true);
    expect(res.errors.some((e) => e.file.includes('rule-a3') && e.message.includes('circular requires dependency: variant-rule/rule-a3 › variant-rule/rule-b3 › variant-rule/rule-c3 › variant-rule/rule-a3'))).toBe(true);
  });

  it('rejects removing a variant-rule entry that another entry still requires', async () => {
    const entries = (await loadMiniLibraryEntries()).filter((e) => !(e.type === 'variant-rule' && e.id === 'advanced-herbalism-and-alchemy'));
    const res = await validateEntries(entries);
    expect(res.errors.some((e) => e.file.includes('field-botanist') && e.message.includes('does not resolve'))).toBe(true);
    expect(res.errors.some((e) => e.file.includes('aetherial-tincture') && e.message.includes('does not resolve'))).toBe(true);
  });

  it('rejects duplicate sections[].id within one variant-rule', async () => {
    const dup = baseEnvelope({
      id: 'dup-sections',
      name: 'Dup Sections',
      stats: {
        mode: 'expands',
        domain: 'exploration',
        sections: [
          { id: 'watch', title: 'Watch 1', text: 'First.' },
          { id: 'watch', title: 'Watch 2', text: 'Second.' },
        ],
      },
    });
    const res = await validateEntries([dup]);
    expect(res.errors.some((e) => e.file.includes('dup-sections') && e.message.includes('duplicate section id "watch"'))).toBe(true);
  });

  it('rejects unknown directives, malformed :::preview-list, and {ref:...} in summary', async () => {
    const badDirective = baseEnvelope({
      id: 'bad-directive',
      name: 'Bad Directive',
      stats: {
        mode: 'expands',
        domain: 'exploration',
        sections: [{ id: 's', title: 'S', text: ':::accordion\nHidden.\n:::' }],
      },
    });
    const badPreviewList = baseEnvelope({
      id: 'bad-preview-list',
      name: 'Bad Preview List',
      stats: {
        mode: 'expands',
        domain: 'exploration',
        sections: [{ id: 's', title: 'S', text: ':::preview-list noun="item"\nNot a pipe table.\n:::' }],
      },
    });
    const refInSummary = baseEnvelope({
      id: 'ref-in-summary',
      name: 'Ref In Summary',
      summary: 'See {ref:condition/exhaustion} for full wilderness rules.',
    });
    const res = await validateEntries([badDirective, badPreviewList, refInSummary]);
    expect(res.errors.some((e) => e.file.includes('bad-directive') && e.message.includes('accordion'))).toBe(true);
    expect(res.errors.some((e) => e.file.includes('bad-preview-list') && e.message.includes('preview-list'))).toBe(true);
    expect(res.errors.some((e) => e.file.includes('ref-in-summary') && e.message.includes('summary: a {ref:…} token works only in text fields'))).toBe(true);
  });

  it('rejects cross-source links and requires from a rules extension (condition/equipment) to a variant-rule in a different source', async () => {
    const rule = baseEnvelope({
      id: 'source-a-rule',
      name: 'Source A Rule',
      source: 'Source A',
    });
    const crossRequiresCondition: Record<string, any> = {
      ruleset: 'dnd-5e-2024',
      source: 'Source B',
      author: 'bardic-inspiration',
      type: 'condition',
      id: 'cross-cond',
      name: 'Cross Cond',
      summary: 'A condition requiring a variant rule from another source.',
      requires: [{ ref: 'variant-rule/source-a-rule' }],
      stats: { effects: [{ name: 'Chilled', text: 'Speed halved.' }] },
      meta: { createdAt: '2026-12-15', source: { kind: 'manual' } },
    };
    const crossTextEquipment: Record<string, any> = {
      ruleset: 'dnd-5e-2024',
      source: 'Source B',
      author: 'bardic-inspiration',
      type: 'equipment',
      id: 'cross-gear',
      name: 'Cross Gear',
      summary: 'Equipment linking to a variant rule from another source.',
      stats: {
        group: 'adventuring-gear',
        text: 'Used with {ref:variant-rule/source-a-rule}.',
      },
      meta: { createdAt: '2026-12-15', source: { kind: 'manual' } },
    };
    const res = await validateEntries([rule, crossRequiresCondition, crossTextEquipment]);
    expect(res.errors.some((e) => e.file.includes('cross-cond') && e.message.includes('requires[0]: an extension links only to rules data, official entries, and entries that share its source'))).toBe(true);
    expect(res.errors.some((e) => e.file.includes('cross-gear') && e.message.includes('stats.text: an extension links only to rules data, official entries, and entries that share its source'))).toBe(true);
  });
});

