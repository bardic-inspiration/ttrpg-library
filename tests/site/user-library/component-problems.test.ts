// @vitest-environment happy-dom
// Your library's problem count runs the create page's checks on a parent's components too, so one with an invalid part
// can't be submitted (docs/site/user-library.md#the-page).
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useProblems, type Problems } from '#site/components/user-library/use-problems.ts';
import { assignIds } from '#site/lib/create/components.ts';
import { resetLibraryLoader } from '#site/lib/data/library-view.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { Entry } from '#site/lib/data/library.ts';
import type { Slot } from '#site/lib/user-library/types.ts';
import { checkBundle, loadComponentsFor, read, RULESET } from '../create/helpers.ts';

let root: HTMLDivElement | undefined;
afterEach(() => {
  if (root) render(null, root);
  vi.unstubAllGlobals();
  resetLibraryLoader();
});

describe('a subclass’s problem count', () => {
  const meta = { ruleset: RULESET, type: 'subclass', id: 'sparkers', author: 'pip', meta: { createdAt: '2026-12-21', source: { kind: 'user' as const } } };
  /** A library subclass as the user's own, its first feature moved to `level` when given. */
  const subclass = (level?: number): Slot => {
    const original = read('content', RULESET, 'subclass', 'fiend-patron.json') as Entry;
    const parts = loadComponentsFor(original).map((c, i): Entry => (i === 0 && level !== undefined ? { ...c, stats: { ...(c.stats as object), levels: [level] } } : c));
    const form = forms.subclass!;
    const { source: _source, ...own } = form.toEntry(form.toDraft(original), meta);
    const whole = assignIds({ ...own, name: 'Sparkers' }, form.components!.flatMap((spec) => spec.toEntries(spec.toDraft(parts), meta)));
    return { entry: whole.entry, components: whole.components.map(({ source: _s, ...c }) => c as Entry) };
  };
  /** The count for `slot` once loaded, with the class's data file served or not. */
  const count = async (slot: Slot, served: boolean) => {
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.endsWith('check.json')) return new Response(JSON.stringify(checkBundle()));
      if (url.includes('/class/warlock')) return served ? new Response(JSON.stringify(url.endsWith('.components.json') ? [] : read('content', RULESET, 'class', 'warlock.json'))) : new Response('', { status: 404 });
      return new Response('[]');
    });
    let problems!: Problems;
    const records = [{ ruleset: RULESET, saved: slot, working: null } as never];
    function Probe() {
      problems = useProblems('/', records);
      return null;
    }
    root = document.createElement('div');
    await act(async () => render(h(Probe, {}), root!));
    for (let i = 0; i < 100 && problems.count(slot) === undefined; i++) await act(async () => new Promise((r) => setTimeout(r, 20)));
    const found = problems.count(slot);
    render(null, root);
    return found!;
  };

  it('includes a feature at a level its class has no subclass feature at, and a class that can’t be read', async () => {
    const clean = await count(subclass(), true);
    expect(await count(subclass(4), true)).toBeGreaterThan(clean);
    expect(await count(subclass(), false)).toBe(clean + 1);
  });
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

describe('a creature’s problem count', () => {
  /** The count for `slot` once loaded, with `library` as the library's records. */
  const count = async (slot: Slot, library: object[]) => {
    resetLibraryLoader();
    vi.stubGlobal('fetch', async (url: string) => new Response(JSON.stringify(url.endsWith('check.json') ? checkBundle() : url.endsWith('library.json') ? library : [])));
    let problems!: Problems;
    const records = [{ ruleset: RULESET, saved: slot, working: null } as never];
    function Probe() {
      problems = useProblems('/', records);
      return null;
    }
    root = document.createElement('div');
    await act(async () => render(h(Probe, {}), root!));
    for (let i = 0; i < 100 && problems.count(slot) === undefined; i++) await act(async () => new Promise((r) => setTimeout(r, 20)));
    const found = problems.count(slot);
    render(null, root);
    return found!;
  };

  it('includes a spell typed as text that the library holds', async () => {
    const { source: _source, ...troll } = read('content', RULESET, 'creature', 'troll.json') as Entry;
    const entry = {
      ...troll,
      id: 'mossfire-troll',
      name: 'Mossfire Troll',
      author: 'pip',
      meta: { createdAt: '2026-12-21', source: { kind: 'user' as const } },
      stats: { ...(troll.stats as object), spellcasting: { ability: 'int', atWill: ['Fireball'] } },
    } as Entry;
    const slot: Slot = { entry, components: [] };
    const fireball = { ruleset: RULESET, type: 'spell', id: 'fireball', name: 'Fireball' };
    expect(await count({ ...slot }, [fireball])).toBe((await count({ ...slot }, [])) + 1);
  });
});
