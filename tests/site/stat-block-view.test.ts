// `StatBlockView` (docs/site/templates.md#templates) assembles a simple entry's stat block in Preact, so the create page
// can render a draft with the detail page's own code. In the browser it reads the rules data only
// through `lookups`, built from the served lookups file; its render equals the static build's.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { afterEach, describe, expect, it, vi } from 'vitest';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#lib/registry.ts';
import StatBlockTemplate from '#site/components/templates/StatBlockTemplate.astro';
import StatBlockView from '#site/components/templates/StatBlockView.tsx';
import { entryNames, loadEntries, refPaths, rulesetModule } from '#site/lib/data/library.ts';
import { loadLookupEntries } from '#site/lib/create/lookups.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries, lookupsFrom } from '#site/lib/rules/lookups.ts';
import { templateFor } from '#site/lib/entries/template.ts';
import type { StatBlockName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';
import { createContainer } from '#tests/support/container.ts';

const ROOT = process.cwd();
const rules = loadRules();
const all = loadEntries(rules);
const names = entryNames(all, rules);
const paths = refPaths(rules, all);
const registry = registryJson as unknown as Registry;
const module = rulesetModule('dnd-5e-2024');
// What the browser has: the served lookups file, round-tripped through JSON as the fetch delivers it.
const served = JSON.parse(JSON.stringify(lookupEntries(rules.filter((r) => r.ruleset === 'dnd-5e-2024'))));
const lookups = lookupsFrom(served);
const normalize = (html: string) => html.replace(/\s+/g, ' ').replace(/> </g, '><').trim();

const FIXTURES = [
  ['creature', 'troll'],
  ['spell', 'fireball'],
  ['item', 'vorpal-sword'],
  ['item', 'figurine-of-wondrous-power'], // embedded stat blocks
  ['item', 'weapon-1-2-or-3'], // rarity variants
] as const;

const find = (type: string, id: string) => all.find(({ entry }) => entry.ruleset === 'dnd-5e-2024' && entry.type === type && entry.id === id)!;
const templateOf = (type: string) => templateFor(registry['dnd-5e-2024']!.types[type]?.template) as StatBlockName;

afterEach(() => vi.unstubAllGlobals());

describe('StatBlockView', () => {
  it.each(FIXTURES)('renders %s %s as the static build does', async (type, id) => {
    const { entry, derived } = find(type, id);
    const template = templateOf(type);
    const built = await (await createContainer()).renderToString(StatBlockTemplate, { props: { template, entry, derived, names, paths } });
    const browser = renderToString(
      h(StatBlockView, { template, entry, derived, refs: { names, ruleset: entry.ruleset, paths }, lookups, module }),
    );
    expect(browser).toContain('class="statblock"');
    expect(normalize(browser)).toBe(normalize(built));
  });

  it('words an item’s base item from the served index alone', () => {
    const { entry, derived } = find('item', 'weapon-1-2-or-3');
    const html = renderToString(h(StatBlockView, { template: 'item-card', entry, derived, refs: { names, ruleset: entry.ruleset, paths }, lookups, module }));
    const without = renderToString(h(StatBlockView, { template: 'item-card', entry, derived, refs: { names, ruleset: entry.ruleset, paths }, lookups: { base: () => undefined, equipmentGroup: () => undefined }, module }));
    expect(html).not.toBe(without);
  });

  it('fetches the lookups file once and reads it as the build does', async () => {
    const fetched = vi.fn(async () => new Response(JSON.stringify(served)));
    vi.stubGlobal('fetch', fetched);
    const loaded = lookupsFrom(await loadLookupEntries('/', 'dnd-5e-2024'));
    await loadLookupEntries('/', 'dnd-5e-2024');
    expect(fetched).toHaveBeenCalledTimes(1);
    expect((fetched.mock.calls as unknown as string[][])[0]![0]).toBe('/data/dnd-5e-2024/lookups.json');
    expect(loaded.base('equipment/melee-weapons')).toEqual(lookups.base('equipment/melee-weapons'));
    expect(loaded.equipmentGroup('melee-weapons')).toBeDefined();
  });

  it('serves every lookup the build reads', () => {
    for (const data of rules.filter((r) => r.ruleset === 'dnd-5e-2024')) {
      for (const primitive of data.primitives) {
        const key = `${primitive.type}/${primitive.id}`;
        expect(lookups.base(key), key).toBeDefined();
      }
      for (const tree of data.groups.values()) for (const g of tree.groups) expect(lookups.base(`${tree.type}/${g.id}`), `${tree.type}/${g.id}`).toBeDefined();
    }
  });
});

/** Every repo file a module reaches by value imports, relative or `#`. Type imports are erased, so they don't count. */
const aliases = Object.entries((JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { imports: Record<string, string> }).imports).map(
  ([key, target]) => [key.replace(/\*$/, ''), target.replace(/\*$/, '')] as const,
);
function reachable(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  const source = readFileSync(join(ROOT, file), 'utf8').replace(/^\s*(?:import|export)\s+type\b[^;]*;/gm, '');
  for (const match of source.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)) {
    const spec = match[1]!;
    const alias = aliases.find(([prefix]) => spec.startsWith(prefix));
    const target = spec.startsWith('.') ? resolve(ROOT, dirname(file), spec) : alias ? resolve(ROOT, alias[1], spec.slice(alias[0].length)) : undefined;
    if (target && /\.(ts|tsx)$/.test(target)) reachable(target.slice(ROOT.length + 1), seen);
  }
  return seen;
}

describe('what StatBlockView imports', () => {
  const graph = reachable('site/src/components/templates/StatBlockView.tsx');

  it('reaches no Node built-in and no library loader', () => {
    const bad: string[] = [];
    for (const file of graph) {
      const source = readFileSync(join(ROOT, file), 'utf8');
      if (/\bfrom\s*['"]node:/.test(source)) bad.push(`${file} imports node:`);
      if (/^\s*import\s+(?!type\b)[^;]*from\s*['"]#site\/lib\/data\/library\.ts['"]/m.test(source)) bad.push(`${file} imports library.ts values`);
      if (file.startsWith('scripts/')) bad.push(file);
    }
    expect(bad).toEqual([]);
  });

  it('keeps loadRules out of the part configs', () => {
    expect(readFileSync(join(ROOT, 'site/src/rulesets/dnd-5e-2024/lib/stat-block-configs.ts'), 'utf8')).not.toMatch(/\bloadRules\b/);
    expect([...graph].filter((f) => f === 'site/src/lib/rules/data.ts')).toEqual([]);
  });
});
