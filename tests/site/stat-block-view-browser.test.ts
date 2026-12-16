// @vitest-environment happy-dom
// `StatBlockView` in a browser-like environment (docs/site/templates.md#templates): mounted into a DOM with the
// lookups file as the only rules data, the way the create page's preview runs.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { h, render } from 'preact';
import { describe, expect, it } from 'vitest';
import StatBlockView from '#site/components/templates/StatBlockView.tsx';
import { rulesetModule } from '#site/lib/data/library.ts';
import { lookupEntries, lookupsFrom } from '#site/lib/rules/lookups.ts';
import { loadRules } from '#site/lib/rules/data.ts';

const module = rulesetModule('dnd-5e-2024');
const lookups = lookupsFrom(JSON.parse(JSON.stringify(lookupEntries(loadRules().filter((r) => r.ruleset === 'dnd-5e-2024')))));
const read = (type: string, id: string) => JSON.parse(readFileSync(join(process.cwd(), 'content/dnd-5e-2024', type, `${id}.json`), 'utf8')) as { id: string; name: string; type: string; ruleset: string; stats: unknown };

describe('StatBlockView in the browser', () => {
  it.each([
    ['creature', 'troll', 'creature-stat-block'],
    ['spell', 'fireball', 'spell-card'],
    ['item', 'vorpal-sword', 'item-card'],
    ['item', 'figurine-of-wondrous-power', 'item-card'],
    ['item', 'weapon-1-2-or-3', 'item-card'],
  ] as const)('mounts %s %s', (type, id, template) => {
    const entry = read(type, id) as never as Parameters<typeof StatBlockView>[0]['entry'];
    const derived = module.derive(entry.type, entry.stats, undefined) as Record<string, unknown>;
    const root = document.createElement('div');
    document.body.append(root);
    render(h(StatBlockView, { template, entry, derived, refs: { names: new Map(), ruleset: entry.ruleset }, lookups, module }), root);
    const block = root.querySelector('section.statblock');
    expect(block?.getAttribute('data-type')).toBe(type);
    expect(block?.querySelector('.statblock-header h2')?.textContent).toBe(entry.name);
    expect(block?.querySelector('.statblock-header__subtitle')?.textContent).not.toBe('');
    render(null, root);
  });
});
