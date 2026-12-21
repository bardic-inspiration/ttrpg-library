// @vitest-environment happy-dom
// Reading a submission (docs/site/user-library.md#reading-a-submission): Changes since against the previous version and
// against the live entry, a live entry that can't load, the moderators' decisions in the foot, and the collision note.
import { h, render } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import type { CreatureStats } from '#rulesets/dnd-5e-2024/types.ts';
import ModerationPage from '#site/components/reviews/ModerationPage.tsx';
import SubmissionView from '#site/components/submissions/SubmissionView.tsx';
import StatBlockView from '#site/components/templates/StatBlockView.tsx';
import { getAuthProvider, resetAuthProvider } from '#site/lib/auth/provider.ts';
import { differingPaths, linesOf } from '#site/lib/create/compare.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { resetLibraryLoader } from '#site/lib/data/library-view.ts';
import { templateFor } from '#site/lib/entries/template.ts';
import { resetReviewsProvider } from '#site/lib/reviews/provider.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries, lookupsFrom } from '#site/lib/rules/lookups.ts';
import { SUBMISSIONS_STORAGE_KEY } from '#site/lib/submissions/local-provider.ts';
import { resetSubmissionsProvider } from '#site/lib/submissions/provider.ts';
import type { Submission } from '#site/lib/submissions/types.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import { changesBetween } from '#site/lib/create/changes.ts';
import type { StatBlockName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { fixtures } from '../create/helpers.ts';

const troll = fixtures.find((f) => f.id === 'troll')!.entry as Entry;
const changed: Entry = structuredClone(troll);
(changed.stats as CreatureStats).ac = { value: 20 };
const lookupsJson = JSON.stringify(lookupEntries(loadRules().filter((r) => r.ruleset === 'dnd-5e-2024')));

const sub = (patch: Partial<Submission>): Submission => ({
  id: 'sub-1', userEntryId: 'dnd-5e-2024/creature/troll', ownerId: 'demo-user', ownerUsername: 'pip', ruleset: 'dnd-5e-2024', type: 'creature',
  entryId: 'troll', name: troll.name, version: 1, kind: 'new', entry: { entry: troll, components: [] }, status: 'withdrawn', submittedAt: '2026-05-01T00:00:00Z', ...patch,
});
const v1 = sub({});
const v2 = sub({ id: 'sub-2', version: 2, status: 'pending', entry: { entry: changed, components: [] } });

/** The lines a static render of both entries says differ, through the same helpers. */
function expectedPaths(a: Entry, b: Entry): Set<string> {
  const lookups = lookupsFrom(JSON.parse(lookupsJson));
  const template = templateFor((registryJson as never as Record<string, { types: Record<string, { template: string }> }>)['dnd-5e-2024']!.types.creature!.template) as StatBlockName;
  const lines = (entry: Entry) => {
    const div = document.createElement('div');
    div.innerHTML = renderToString(h(StatBlockView, { template, entry, derived: ruleset.derive('creature', entry.stats) as Record<string, unknown>, refs: { names: new Map(), ruleset: entry.ruleset }, lookups, module: ruleset, target: forms.creature!.target!(entry) }));
    return linesOf(div);
  };
  return differingPaths(lines(a), lines(b));
}

let root: HTMLDivElement;
let live: Response | undefined;
let library: { ruleset: string; type: string; id: string; name: string }[] = [];
const flush = () => act(async () => {});
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 100 && !ok(); i++) await act(async () => new Promise((r) => setTimeout(r, 50)));
};
const toggle = () => root.querySelector<HTMLButtonElement>('.submission-view__compare [role="switch"]');

beforeEach(() => {
  window.localStorage.clear();
  resetAuthProvider();
  resetReviewsProvider();
  resetSubmissionsProvider();
  live = undefined;
  library = [];
  resetLibraryLoader();
  vi.stubGlobal('fetch', async (url: string) => (String(url).endsWith('lookups.json') ? new Response(lookupsJson) : String(url).endsWith('library.json') ? new Response(JSON.stringify(library)) : (live ?? new Response('', { status: 404 }))));
  root = document.createElement('div');
  document.body.append(root);
});
afterEach(() => {
  render(null, root);
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

async function view(submission: Submission, submissions: Submission[]) {
  await act(async () => render(h(SubmissionView, { base: '/', submission, submissions, onClose: () => {} }), root));
  await until(() => root.querySelector('.submission-view__entry') !== null && toggle() !== null);
}

describe('a snapshot’s refs', () => {
  it('print as the names the library has for them', async () => {
    library = [{ ruleset: 'dnd-5e-2024', type: 'spell', id: 'misty-step', name: 'Misty Step' }];
    const item = fixtures.find((f) => f.type === 'item')!.entry as Entry;
    const entry = { ...item, stats: { ...(item.stats as object), effect: 'You can cast {ref:spell/misty-step}.' } } as Entry;
    await act(async () => render(h(SubmissionView, { base: '/', submission: sub({ type: 'item', status: 'pending', entry: { entry, components: [] } }), submissions: [], onClose: () => {} }), root));
    await until(() => root.querySelector('.submission-view__entry') !== null);
    expect(root.querySelector('.submission-view__entry')!.textContent).toContain('You can cast Misty Step.');
  });
});

describe('Changes since', () => {
  it('marks exactly the lines that differ from the previous version, and names them', async () => {
    await view(v2, [v1, v2]);
    await act(async () => toggle()!.click());
    await flush();
    const marked = new Set([...root.querySelectorAll<HTMLElement>('.submission-view__entry [data-differs="true"]')].map((e) => e.dataset.field!));
    const expected = expectedPaths(changed, troll);
    expect(marked).toEqual(expected);
    expect(expected.size).toBeGreaterThan(0);
    expect(root.querySelector('.submission-view__compare')!.textContent).toContain(`Changes since v1: ${changesBetween({ entry: troll, components: [] }, { entry: changed, components: [] }).join(', ')}`);
    await act(async () => toggle()!.click());
    expect(root.querySelector('[data-differs="true"]')).toBeNull();
  });

  it('compares an update with the live entry', async () => {
    live = new Response(JSON.stringify(troll));
    await view(sub({ kind: 'update', status: 'pending', entry: { entry: changed, components: [] } }), []);
    await until(() => toggle()?.disabled === false);
    await act(async () => toggle()!.click());
    await flush();
    expect(root.querySelector('.submission-view__compare')!.textContent).toContain('Changes since the live entry:');
    expect(root.querySelectorAll('[data-differs="true"]').length).toBeGreaterThan(0);
  });

  it('says when the live entry couldn’t be loaded and leaves the toggle off', async () => {
    await view(sub({ kind: 'update', status: 'pending' }), []);
    await until(() => root.textContent!.includes("couldn't be loaded"));
    expect(root.textContent).toContain("The live entry couldn't be loaded");
    expect(toggle()!.disabled).toBe(true);
    expect(toggle()!.getAttribute('aria-checked')).toBe('false');
  });

  it('isn’t offered on a first version', async () => {
    await act(async () => render(h(SubmissionView, { base: '/', submission: sub({ status: 'pending' }), submissions: [], onClose: () => {} }), root));
    await until(() => root.querySelector('.submission-view__entry') !== null);
    expect(toggle()).toBeNull();
  });
});

describe('Changes since on a page form’s type', () => {
  const spell = fixtures.find((f) => f.id === 'fire-bolt')!.entry as Entry;
  const spellSub = (patch: Partial<Submission>) => sub({ type: 'spell', entryId: 'fire-bolt', userEntryId: 'dnd-5e-2024/spell/fire-bolt', name: spell.name, entry: { entry: spell, components: [] }, ...patch });
  const summary = () => root.querySelector('.submission-view__compare')!.textContent!;
  const compare = async (submission: Submission, submissions: Submission[]) => {
    await view(submission, submissions);
    await until(() => toggle()?.disabled === false);
    await act(async () => toggle()!.click());
    await flush();
  };

  it('names the fields that changed, though the sheet has no preview lines', async () => {
    const edited = structuredClone(spell);
    (edited.stats as { effect: string }).effect = 'Something else.';
    (edited.stats as { castingTime: { amount: number; unit: string } }).castingTime = { unit: 'bonus-action', amount: 1 };
    const first = spellSub({});
    const second = spellSub({ id: 'sub-2', version: 2, status: 'pending', entry: { entry: edited, components: [] } });
    await compare(second, [first, second]);
    expect(summary()).toContain('Changes since v1: Casting time, Effect');
  });

  it('names a class’s features that changed, against the live class and its parts', async () => {
    // A component has no summary of its own.
    const { summary: _summary, ...base } = spell;
    const part = (name: string, text: string) => ({ ...base, type: 'class-feature', id: `sparker-${name.toLowerCase()}`, name, stats: { levels: [1], text } }) as Entry;
    const parent = { ...spell, type: 'class', id: 'sparker', name: 'Sparker', stats: { features: [{ ref: 'class-feature/sparker-spark' }, { ref: 'class-feature/sparker-flare' }] } } as Entry;
    const parts = [part('Spark', 'x'), part('Flare', 'y')];
    vi.stubGlobal('fetch', async (url: string) =>
      new Response(String(url).endsWith('lookups.json') ? lookupsJson : String(url).endsWith('library.json') ? '[]' : JSON.stringify(String(url).endsWith('.components.json') ? parts : parent)),
    );
    await compare(
      sub({ type: 'class', kind: 'update', status: 'pending', entryId: 'sparker', name: 'Sparker', entry: { entry: parent, components: [parts[0]!, part('Flare', 'brighter')] } }),
      [],
    );
    expect(summary()).toContain('Changes since the live entry: Flare');
    // A moderator reads the class's features too, under its block.
    const shown = root.querySelector('.submission-view__entry')!.textContent!;
    expect(shown).toContain('Spark');
    expect(shown).toContain('brighter');
  });
});

describe('from the queue', () => {
  async function queue(username: string, submissions: Submission[]) {
    window.localStorage.setItem(SUBMISSIONS_STORAGE_KEY, JSON.stringify({ submissions, events: [] }));
    await getAuthProvider().signIn({ username, password: 'demo' });
    window.history.replaceState(null, '', '/moderation/?queue=submissions');
    const records = [{ ruleset: 'dnd-5e-2024', type: 'creature', id: 'troll', name: 'Troll', url: '/x' }];
    await act(async () => render(h(ModerationPage, { base: '/', records: records as never }), root));
    await flush();
    await act(async () => root.querySelector<HTMLButtonElement>('.entry-row__open')!.click());
    await flush();
  }

  it('puts the decisions in the foot, and each opens its box on the row', async () => {
    await queue('sable', [sub({ id: 'sub-9', entryId: 'ogre', name: 'Ogre', status: 'pending' })]);
    const foot = [...root.querySelectorAll('.submission-view__foot button')].map((b) => b.textContent);
    expect(foot).toEqual(['Approve', 'Comment', 'Reject']);
    await act(async () => [...root.querySelectorAll<HTMLButtonElement>('.submission-view__foot button')].find((b) => b.textContent === 'Reject')!.click());
    await act(async () => new Promise((r) => setTimeout(r, 10)));
    expect(root.querySelector('#queue-panel-sub-9 textarea')).not.toBeNull();
    expect(document.activeElement).toBe(root.querySelector('#queue-panel-sub-9 textarea'));
  });

  it('shows no decisions on a moderator’s own submission, and names a collision’s target', async () => {
    await queue('sable', [sub({ ownerId: 'demo-moderator', ownerUsername: 'sable', status: 'pending' })]);
    expect(root.querySelector('.submission-view__foot')).toBeNull();
    const note = root.querySelector('.submission-view__body .submissions-queue__warn')!;
    expect(note.textContent).toContain('Name collision with Troll in the Library.');
    expect(note.querySelector('a')!.getAttribute('href')).toBe('/dnd-5e-2024/creature/troll/');
  });
});
