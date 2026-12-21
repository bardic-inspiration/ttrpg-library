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
import SubmissionView, { changedNames } from '#site/components/submissions/SubmissionView.tsx';
import StatBlockView from '#site/components/templates/StatBlockView.tsx';
import { getAuthProvider, resetAuthProvider } from '#site/lib/auth/provider.ts';
import { differingPaths, linesOf } from '#site/lib/create/compare.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { templateFor } from '#site/lib/entries/template.ts';
import { resetReviewsProvider } from '#site/lib/reviews/provider.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries, lookupsFrom } from '#site/lib/rules/lookups.ts';
import { SUBMISSIONS_STORAGE_KEY } from '#site/lib/submissions/local-provider.ts';
import { resetSubmissionsProvider } from '#site/lib/submissions/provider.ts';
import type { Submission } from '#site/lib/submissions/types.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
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
  vi.stubGlobal('fetch', async (url: string) => (String(url).endsWith('lookups.json') ? new Response(lookupsJson) : (live ?? new Response('', { status: 404 }))));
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

describe('Changes since', () => {
  it('marks exactly the lines that differ from the previous version, and names them', async () => {
    await view(v2, [v1, v2]);
    await act(async () => toggle()!.click());
    await flush();
    const marked = new Set([...root.querySelectorAll<HTMLElement>('.submission-view__entry [data-differs="true"]')].map((e) => e.dataset.field!));
    const expected = expectedPaths(changed, troll);
    expect(marked).toEqual(expected);
    expect(expected.size).toBeGreaterThan(0);
    expect(root.querySelector('.submission-view__compare')!.textContent).toContain(`Changes since v1: ${changedNames(expected, forms.creature!.sections).join(', ')}`);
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
