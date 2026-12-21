// @vitest-environment happy-dom
// The create page's draft store (docs/site/create.md#drafts).
import { beforeEach, describe, expect, it } from 'vitest';
import { autosaveDraft, DRAFTS_STORAGE_KEY, deleteDraft, draftKey, forkDraft, freeId, listDrafts, loadDraft, resetPageDrafts, saveDraft, type DraftStore } from '#site/lib/create/drafts.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { userLibraryStorageKey } from '#site/lib/user-library/local-provider.ts';
import { fixtures, read, RULESET } from './helpers.ts';

const memory = (initial: Record<string, string> = {}): DraftStore & { map: Map<string, string> } => {
  const map = new Map(Object.entries(initial));
  return { map, getItem: (key) => map.get(key) ?? null, setItem: (key, value) => void map.set(key, value), removeItem: (key) => void map.delete(key) };
};
/** Where a guest's user-library records are kept: the drafts' store. */
const LIBRARY_KEY = userLibraryStorageKey({ kind: 'guest' });
const record = (entry: Entry, savedAt: string) => ({
  id: draftKey(entry), ownerId: 'guest', ruleset: entry.ruleset, type: entry.type, entryId: entry.id, name: entry.name,
  working: null, workingAt: null, saved: { entry, components: [] }, savedAt, license: 'CC-BY-4.0',
});
const troll = fixtures.find((f) => f.id === 'troll')!.entry;
const jackal = fixtures.find((f) => f.id === 'jackal')!.entry;
const spell = fixtures.find((f) => f.id === 'fire-bolt')!.entry;

beforeEach(resetPageDrafts);

describe('drafts', () => {
  it('saves, lists, loads, and deletes', () => {
    const store = memory();
    const key = saveDraft(troll, new Date('2026-01-01'), store);
    saveDraft(jackal, new Date('2026-02-01'), store);
    saveDraft(spell, new Date('2026-03-01'), store);
    expect(key).toBe(draftKey(troll));
    expect(listDrafts('dnd-5e-2024', 'creature', store).map((d) => d.entry.id)).toEqual(['jackal', 'troll']);
    expect(loadDraft(key, store)?.entry).toEqual(troll);
    expect(loadDraft(key, store)?.components).toEqual([]);
    deleteDraft(key, store);
    expect(loadDraft(key, store)).toBeUndefined();
    expect(listDrafts('dnd-5e-2024', 'creature', store).map((d) => d.entry.id)).toEqual(['jackal']);
  });

  it('gives a first save a free id, so it never replaces another draft', () => {
    const store = memory();
    expect(freeId(troll, store)).toBe('troll');
    saveDraft(troll, new Date(), store);
    expect(freeId(troll, store)).toBe('troll-2');
    saveDraft({ ...troll, id: 'troll-2' }, new Date(), store);
    expect(freeId(troll, store)).toBe('troll-3');
    expect(freeId({ ...troll, type: 'spell' }, store)).toBe('troll');
  });

  it('returns the key a first save fixed', () => {
    const store = memory();
    autosaveDraft({ ...troll, id: 'zug', name: 'Zug' }, new Date(), store);
    const key = saveDraft({ ...troll, id: 'zug', name: 'Zugrat Raider' }, new Date(), store);
    expect(key).toBe(draftKey({ ...troll, id: 'zugrat-raider' }));
    expect(loadDraft(key, store)?.entry.id).toBe('zugrat-raider');
  });

  it('keeps a draft across a page load', () => {
    const store = memory();
    saveDraft(troll, new Date(), store);
    resetPageDrafts();
    expect(loadDraft(draftKey(troll), store)?.entry.id).toBe('troll');
  });

  it('reads an older stored draft without components as components: []', () => {
    const key = draftKey(troll);
    const store = memory({
      [DRAFTS_STORAGE_KEY]: JSON.stringify({ [key]: { entry: troll, updatedAt: '2026-01-01T00:00:00.000Z' } }),
    });
    const loaded = loadDraft(key, store);
    expect(loaded?.entry).toEqual(troll);
    expect(loaded?.components).toEqual([]);
  });

  it('saves, loads, and forks a draft with components', () => {
    const store = memory();
    const dwarf = read('content', RULESET, 'species', 'dwarf.json') as Entry;
    const darkvision = read('content', RULESET, 'species-trait', 'dwarf-darkvision.json') as Entry;
    const resilience = read('content', RULESET, 'species-trait', 'dwarf-dwarven-resilience.json') as Entry;
    const key = saveDraft(dwarf, new Date('2026-01-01'), store, [darkvision, resilience]);
    resetPageDrafts();
    const loaded = loadDraft(key, store);
    expect(loaded?.components.map((c) => c.id)).toEqual(['dwarf-darkvision', 'dwarf-dwarven-resilience']);

    const forkedKey = forkDraft(key, new Date('2026-01-02'), store);
    expect(forkedKey).toBe('dnd-5e-2024/species/dwarf-fork');
    const forked = loadDraft(forkedKey!, store)!;
    expect(forked.forkOf).toBe(key);
    expect(forked.entry.id).toBe('dwarf-fork');
    expect(forked.components.map((c) => c.id)).toEqual(['dwarf-fork-darkvision', 'dwarf-fork-dwarven-resilience']);
    const traits = (forked.entry.stats as { traits: { ref: string }[] }).traits;
    expect(traits[0]?.ref).toBe('species-trait/dwarf-fork-darkvision');
    expect(traits[1]?.ref).toBe('species-trait/dwarf-fork-dwarven-resilience');
  });

  it.each(['not json', '[1,2]', '"text"'])('resets a corrupt store (%s) instead of throwing', (raw) => {
    const store = memory({ [LIBRARY_KEY]: raw });
    expect(listDrafts('dnd-5e-2024', 'creature', store)).toEqual([]);
    saveDraft(troll, new Date(), store);
    expect(JSON.parse(store.map.get(LIBRARY_KEY)!)).toHaveProperty([draftKey(troll)]);
  });

  it('drops a malformed draft and keeps the rest', () => {
    const store = memory({ [LIBRARY_KEY]: JSON.stringify({ bad: { entry: 1 }, [draftKey(troll)]: record(troll, '2026-01-01T00:00:00.000Z') }) });
    expect(listDrafts('dnd-5e-2024', 'creature', store).map((d) => d.key)).toEqual([draftKey(troll)]);
  });

  it('migrates the old drafts key into the user library once, as saved entries, and removes it', () => {
    const old = { [draftKey(troll)]: { entry: troll, updatedAt: '2026-01-01T00:00:00.000Z' }, bad: { entry: 1 } };
    const store = memory({ [DRAFTS_STORAGE_KEY]: JSON.stringify(old) });
    expect(listDrafts('dnd-5e-2024', 'creature', store).map((d) => [d.key, d.updatedAt])).toEqual([[draftKey(troll), '2026-01-01T00:00:00.000Z']]);
    expect(store.map.has(DRAFTS_STORAGE_KEY)).toBe(false);
    expect(JSON.parse(store.map.get(LIBRARY_KEY)!)[draftKey(troll)].saved.entry).toEqual(troll);
  });

  it('lasts for the page when storage is blocked', () => {
    const blocked: DraftStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    saveDraft(troll as Entry, new Date(), blocked);
    expect(loadDraft(draftKey(troll), blocked)?.entry).toEqual(troll);
    resetPageDrafts();
    expect(loadDraft(draftKey(troll), blocked)).toBeUndefined();
  });
});
