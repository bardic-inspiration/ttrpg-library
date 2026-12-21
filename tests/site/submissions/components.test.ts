// @vitest-environment happy-dom
// A class's features through the user library and submissions (docs/site/user-library.md): every copy and every id change
// carries the components, their ids and the class's refs following the class's id.
import { describe, expect, it } from 'vitest';
import type { StorageBackend, UserProfile } from '#site/lib/auth/types.ts';
import { assignIds } from '#site/lib/create/components.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { createLocalSubmissionsProvider } from '#site/lib/submissions/local-provider.ts';
import { releaseFiles } from '#site/lib/submissions/release-files.ts';
import { createLocalUserLibraryProvider } from '#site/lib/user-library/local-provider.ts';
import type { Slot } from '#site/lib/user-library/types.ts';

const pip: UserProfile = { id: 'demo-user', username: 'pip', displayName: 'Pip', role: 'user', bio: '', createdAt: '' };
const sable: UserProfile = { id: 'demo-admin', username: 'ada', displayName: 'Ada', role: 'admin', bio: '', createdAt: '' };

function memory(): StorageBackend {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}

const envelope = { ruleset: 'dnd-5e-2024', author: 'pip', meta: { createdAt: '2026-12-21', source: { kind: 'user' as const } } };

/** A class with two features, their ids and refs as the create page writes them. */
function classSlot(id: string, name: string, features = ['Spark', 'Flare']): Slot {
  const components = features.map((feature) => ({ ...envelope, type: 'class-feature', id: `${id}-${feature.toLowerCase()}`, name: feature, stats: { levels: [1], text: 'x' } }) as Entry);
  const entry = { ...envelope, type: 'class', id, name, summary: 'x', stats: { features: components.map((c) => ({ ref: `class-feature/${c.id}` })) } } as Entry;
  return assignIds(entry, components);
}

/** The ids a slot's parts have, and the ids its class lists. */
const shape = (slot: Slot) => ({
  id: slot.entry.id,
  parts: slot.components.map((c) => c.id),
  refs: (slot.entry.stats as { features: { ref: string }[] }).features.map((f) => f.ref),
});
const matching = (id: string) => ({ id, parts: [`${id}-spark`, `${id}-flare`], refs: [`class-feature/${id}-spark`, `class-feature/${id}-flare`] });

function world(start: UserProfile | null = pip) {
  let who = start;
  let t = Date.parse('2026-01-01T00:00:00Z');
  const now = () => new Date((t += 60_000));
  const store = memory();
  const scope = () => (who ? ({ kind: 'user', userId: who.id } as const) : ({ kind: 'guest' } as const));
  let subs!: ReturnType<typeof createLocalSubmissionsProvider>;
  const lib = createLocalUserLibraryProvider({ store, scope, now, submissions: () => subs.getSnapshot() });
  subs = createLocalSubmissionsProvider({
    store,
    currentUser: () => who,
    userLibrary: () => lib,
    userLibraryFor: (owner) => createLocalUserLibraryProvider({ store, scope: () => ({ kind: 'user', userId: owner }), now }),
    now,
  });
  const get = (key: string) => lib.getSnapshot().find((r) => r.id === key)!;
  return { lib, subs, get, as: (u: UserProfile | null) => void (who = u) };
}

const KEY = 'dnd-5e-2024/class/sparker';

describe('a class with two features', () => {
  it('keeps them, with matching ids, through autosave, save, reopen, fork, and submit', async () => {
    const w = world();
    await w.lib.autosave('dnd-5e-2024/class/spa', classSlot('spa', 'Sparker'));
    expect(shape(w.get('dnd-5e-2024/class/spa').working!)).toEqual(matching('spa'));
    // The first save moves the draft to its name's id.
    const saved = await w.lib.save('dnd-5e-2024/class/spa');
    expect(saved.ok && saved.entry.id).toBe(KEY);
    expect(shape(w.get(KEY).saved!)).toEqual(matching('sparker'));
    const forked = await w.lib.fork(KEY);
    expect(forked.ok && shape(forked.entry.working!)).toEqual(matching('sparker-fork'));
    const sent = await w.subs.submit(KEY, { problems: 0, policyChecked: true });
    expect(sent.ok && shape(sent.submission.entry)).toEqual(matching('sparker'));
  });

  it('moves their ids when the library already holds the class’s id', async () => {
    const w = world();
    await w.lib.autosave(KEY, classSlot('sparker', 'Sparker'));
    await w.lib.save(KEY);
    const sent = await w.subs.submit(KEY, { problems: 0, policyChecked: true, libraryIds: ['sparker'] });
    expect(sent.ok && shape(sent.submission.entry)).toEqual(matching('sparker-2'));
    expect(shape(w.get('dnd-5e-2024/class/sparker-2').saved!)).toEqual(matching('sparker-2'));
  });

  it('moves their ids when a guest’s draft meets the account’s own', async () => {
    const w = world(null);
    await w.lib.autosave(KEY, classSlot('sparker', 'Sparker'));
    w.as(pip);
    await w.lib.autosave(KEY, classSlot('sparker', 'Sparker'));
    await w.lib.moveGuestEntries();
    expect(shape(w.get('dnd-5e-2024/class/sparker-2').working!)).toEqual(matching('sparker-2'));
  });

  it('releases each file, and lists a dropped feature’s file for removal in an update', async () => {
    const w = world();
    await w.lib.autosave(KEY, classSlot('sparker', 'Sparker'));
    await w.lib.save(KEY);
    const publish = async () => {
      const sent = await w.subs.submit(KEY, { problems: 0, policyChecked: true });
      w.as(sable);
      await w.subs.approve(sent.ok ? sent.submission.id : '');
      const release = await w.subs.startRelease();
      w.as(pip);
      return releaseFiles(release.ok ? release.submissions : [], w.subs.getSnapshot());
    };
    const file = (type: string, id: string) => `content/dnd-5e-2024/${type}/${id}.json`;
    const spark = file('class-feature', 'sparker-spark');
    const flare = file('class-feature', 'sparker-flare');
    expect((await publish()).map((f) => f.name)).toEqual([file('class', 'sparker'), spark, flare]);
    await w.lib.autosave(KEY, classSlot('sparker', 'Sparker', ['Spark']));
    await w.lib.save(KEY);
    const update = await publish();
    expect(update.map((f) => f.name)).toEqual([file('class', 'sparker'), spark, 'REMOVE.txt']);
    expect(new TextDecoder().decode(update.at(-1)!.data)).toBe(`${flare}\n`);
  });
});
