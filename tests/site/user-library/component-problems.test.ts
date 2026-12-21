// @vitest-environment happy-dom
// Your library's problem count runs the create page's checks on a parent's components too, so one with an invalid part
// can't be submitted (docs/site/user-library.md#the-page).
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useProblems, type Problems } from '#site/components/user-library/use-problems.ts';
import { assignIds } from '#site/lib/create/components.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { checkBundle, loadComponentsFor, read, RULESET } from '../create/helpers.ts';

let root: HTMLDivElement | undefined;
afterEach(() => {
  if (root) render(null, root);
  vi.unstubAllGlobals();
});

describe('a class’s problem count', () => {
  it('includes its features’ problems', async () => {
    vi.stubGlobal('fetch', async (url: string) => new Response(JSON.stringify(url.endsWith('check.json') ? checkBundle() : [])));
    const form = forms.class!;
    const original = read('content', RULESET, 'class', 'warlock.json') as Entry;
    const meta = { ruleset: RULESET, type: 'class', id: 'sparker', author: 'pip', meta: { createdAt: '2026-12-21', source: { kind: 'user' as const } } };
    const parts = form.components!.flatMap((spec) => spec.toEntries(spec.toDraft(loadComponentsFor(original).filter((c) => c.type === spec.type)), meta));
    const whole = assignIds(form.toEntry(form.toDraft(original), meta), parts);
    const broken = { entry: whole.entry, components: whole.components.map((c, i) => (i === 0 ? { ...c, stats: { ...(c.stats as object), text: '' } } : c)) };
    let problems!: Problems;
    function Probe() {
      problems = useProblems('/', [{ ruleset: RULESET } as never]);
      return null;
    }
    root = document.createElement('div');
    await act(async () => render(h(Probe, {}), root!));
    for (let i = 0; i < 100 && problems.count(whole) === undefined; i++) await act(async () => new Promise((r) => setTimeout(r, 50)));
    expect(problems.count(broken)).toBeGreaterThan(problems.count(whole)!);
    // What the validator finds between a class and its own features: here, no feature at the first subclass level.
    const levels = { ...(whole.entry.stats as { subclassLevels: number[] }), subclassLevels: [5] };
    const unmet = { ...whole, entry: { ...whole.entry, stats: levels } };
    expect(problems.count(unmet)).toBeGreaterThan(problems.count(whole)!);
  });
});
