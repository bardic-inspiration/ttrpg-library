// @vitest-environment happy-dom
// Profile-partitioned Collection storage: guest backward compatibility, isolation across
// profiles, live updates on profile switch, and optional guest-to-account copy.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getAuthProvider, resetAuthProvider } from '#site/lib/auth/provider.ts';
import { USER_KEY_PREFIX } from '#site/lib/auth/scoped-storage.ts';
import {
  COLLECTION_STORAGE_KEY,
  collectionStorageKey,
  copyGuestCollectionToUser,
  readCollection,
  readGuestCollection,
  resetPageCollection,
  setCollected,
} from '#site/lib/collection/store.ts';
import { useCollection } from '#site/lib/collection/use-collection.ts';

function CollectionProbe() {
  const keys = useCollection();
  return h('output', { 'data-testid': 'probe' }, keys.join(','));
}

let root: HTMLDivElement | null = null;

beforeEach(() => {
  window.localStorage.clear();
  resetAuthProvider();
  resetPageCollection();
});

afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = null;
  }
});

describe('profile-partitioned Collection', () => {
  it('keeps signed-out collections under the legacy guest key', () => {
    setCollected('dnd-5e-2024/spell/fireball', true);
    expect(collectionStorageKey()).toBe(COLLECTION_STORAGE_KEY);
    expect(JSON.parse(window.localStorage.getItem(COLLECTION_STORAGE_KEY)!)).toEqual([
      'dnd-5e-2024/spell/fireball',
    ]);
  });

  it('isolates collections between guest and signed-in profiles', async () => {
    const auth = getAuthProvider();
    setCollected('dnd-5e-2024/spell/shield', true);

    await auth.switchProfile!('demo-user');
    expect(collectionStorageKey()).toBe(`${USER_KEY_PREFIX}demo-user:cart`);
    expect(readCollection()).toEqual([]);

    setCollected('dnd-5e-2024/creature/goblin', true);
    expect(readCollection()).toEqual(['dnd-5e-2024/creature/goblin']);

    await auth.switchProfile!('demo-admin');
    expect(readCollection()).toEqual([]);
    setCollected('dnd-5e-2024/item/rope', true);

    await auth.switchProfile!('demo-user');
    expect(readCollection()).toEqual(['dnd-5e-2024/creature/goblin']);

    await auth.signOut();
    expect(readCollection()).toEqual(['dnd-5e-2024/spell/shield']);
  });

  it('copies guest entries into a user partition without disturbing the guest partition', async () => {
    const auth = getAuthProvider();
    setCollected('dnd-5e-2024/spell/shield', true);
    setCollected('dnd-5e-2024/spell/fireball', true);

    const created = await auth.signUp({ username: 'aria', password: 'secret' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    expect(readCollection()).toEqual([]);
    const added = copyGuestCollectionToUser(created.value.id);
    expect(added).toBe(2);
    expect(readCollection()).toEqual(['dnd-5e-2024/spell/shield', 'dnd-5e-2024/spell/fireball']);
    expect(readGuestCollection()).toEqual(['dnd-5e-2024/spell/shield', 'dnd-5e-2024/spell/fireball']);
  });

  it('updates useCollection live when switching profiles or signing out', async () => {
    const auth = getAuthProvider();
    setCollected('dnd-5e-2024/spell/guest-spell', true);

    root = document.createElement('div');
    document.body.append(root);
    await act(async () => {
      render(h(CollectionProbe, null), root!);
    });
    expect(root.textContent).toBe('dnd-5e-2024/spell/guest-spell');

    await act(async () => {
      await auth.switchProfile!('demo-user');
    });
    expect(root.textContent).toBe('');

    await act(async () => {
      setCollected('dnd-5e-2024/creature/pip-pet', true);
    });
    expect(root.textContent).toBe('dnd-5e-2024/creature/pip-pet');

    await act(async () => {
      await auth.signOut();
    });
    expect(root.textContent).toBe('dnd-5e-2024/spell/guest-spell');
  });
});
