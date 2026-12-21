// Fork and compare (docs/site/create.md#fork-and-compare): a fork is a draft of its own that links to the one it came from, and
// compare marks the lines that differ.
import { describe, expect, it } from 'vitest';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { Window } from 'happy-dom';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import StatBlockView from '#site/components/templates/StatBlockView.tsx';
import { differingPaths, linesOf, markDiffering } from '#site/lib/create/compare.ts';
import { deleteDraft, forkDraft, groupForks, listDrafts, loadDraft, resetPageDrafts, saveDraft, type DraftStore } from '#site/lib/create/drafts.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { CreatureStats } from '#rulesets/dnd-5e-2024/types.ts';
import { templateFor } from '#site/lib/entries/template.ts';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#lib/registry.ts';
import type { StatBlockName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries, lookupsFrom } from '#site/lib/rules/lookups.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { fixtures } from './helpers.ts';

const memory = (): DraftStore => {
  const values = new Map<string, string>();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => void values.set(key, value), removeItem: (key) => void values.delete(key) };
};
const troll = fixtures.find((f) => f.type === 'creature' && f.id === 'troll')!.entry;
const lookups = lookupsFrom(JSON.parse(JSON.stringify(lookupEntries(loadRules().filter((r) => r.ruleset === 'dnd-5e-2024')))));
const template = templateFor((registryJson as unknown as Registry)['dnd-5e-2024']!.types.creature!.template) as StatBlockName;

function preview(entry: Entry): ParentNode {
  const target = forms.creature!.target!(entry);
  const html = renderToString(
    h(StatBlockView, { template, entry, derived: ruleset.derive('creature', entry.stats) as Record<string, unknown>, refs: { names: new Map(), ruleset: entry.ruleset }, lookups, module: ruleset, target }),
  );
  const window = new Window();
  window.document.body.innerHTML = html;
  return window.document.body as unknown as ParentNode;
}

describe('fork', () => {
  it('copies a saved draft into a new draft that links to it, and the two edit independently', () => {
    resetPageDrafts();
    const store = memory();
    const original = saveDraft({ ...troll, id: 'my-troll', name: 'My Troll' }, new Date('2026-01-01'), store);
    const forked = forkDraft(original, new Date('2026-01-02'), store)!;
    expect(forked).not.toBe(original);
    expect(loadDraft(forked, store)!.forkOf).toBe(original);
    expect(loadDraft(forked, store)!.entry.id).toBe('my-troll-fork');
    expect(loadDraft(original, store)!.forkOf).toBeUndefined();

    const edited = structuredClone(loadDraft(forked, store)!.entry);
    (edited.stats as CreatureStats).hitDice = 3;
    saveDraft(edited, new Date('2026-01-03'), store);
    expect((loadDraft(forked, store)!.entry.stats as CreatureStats).hitDice).toBe(3);
    expect((loadDraft(original, store)!.entry.stats as CreatureStats).hitDice).toBe((troll.stats as CreatureStats).hitDice);
    expect(loadDraft(forked, store)!.forkOf).toBe(original);
  });

  it('gives each fork its own id, and a fork of a fork stays one level of name', () => {
    resetPageDrafts();
    const store = memory();
    const original = saveDraft({ ...troll, id: 'my-troll', name: 'My Troll' }, new Date(), store);
    const first = forkDraft(original, new Date(), store)!;
    const second = forkDraft(original, new Date(), store)!;
    const third = forkDraft(first, new Date(), store)!;
    expect([first, second, third].map((key) => key.split('/').pop())).toEqual(['my-troll-fork', 'my-troll-fork-2', 'my-troll-fork-3']);
    expect(loadDraft(third, store)!.forkOf).toBe(first);
    expect(forkDraft('dnd-5e-2024/creature/none', new Date(), store)).toBeUndefined();
  });

  it('groups forks under their original in the menu, and leaves a fork whose original is gone standing alone', () => {
    resetPageDrafts();
    const store = memory();
    const a = saveDraft({ ...troll, id: 'aaa', name: 'Aaa' }, new Date('2026-01-01'), store);
    const b = saveDraft({ ...troll, id: 'bbb', name: 'Bbb' }, new Date('2026-01-02'), store);
    const fork = forkDraft(a, new Date('2026-01-03'), store)!;
    const grouped = groupForks(listDrafts('dnd-5e-2024', 'creature', store));
    expect(grouped.map(({ draft, fork: isFork }) => [draft.key.split('/').pop(), isFork])).toEqual([['bbb', false], ['aaa', false], ['aaa-fork', true]]);
    deleteDraft(a, store);
    expect(groupForks(listDrafts('dnd-5e-2024', 'creature', store)).map(({ draft, fork: isFork }) => [draft.key, isFork])).toEqual([[fork, false], [b, false]]);
  });
});

describe('compare', () => {
  it('marks the line a change touched and no other', () => {
    const changed = structuredClone(troll);
    (changed.stats as CreatureStats).ac = { value: 20 };
    const left = preview(troll);
    const right = preview(changed);
    const paths = differingPaths(linesOf(left), linesOf(right));
    expect(paths.size).toBeGreaterThan(0);
    expect(paths.has('defense')).toBe(true);
    expect(paths.has('abilities')).toBe(false);
    markDiffering(right, paths);
    const marked = [...right.querySelectorAll('[data-differs="true"]')];
    expect(marked.length).toBeGreaterThan(0);
    expect(marked.some((line) => /20/.test(line.textContent ?? ''))).toBe(true);
    expect(left.querySelectorAll('[data-differs]').length).toBe(0);
  });

  it('marks nothing when both sides are the same entry', () => {
    expect(differingPaths(linesOf(preview(troll)), linesOf(preview(structuredClone(troll)))).size).toBe(0);
  });

  it('marks a line one side lacks', () => {
    expect([...differingPaths(new Map([['a', ['x']]]), new Map([['a', ['x']], ['b', ['y']]]))]).toEqual(['b']);
  });
});
