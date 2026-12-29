// @vitest-environment happy-dom
// Dedicated user profile page: guest partition view, profile editing, role capabilities,
// demo profile restoration, and local account deletion with partition cleanup.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ProfilePage from '#site/components/auth/ProfilePage.tsx';
import { getAuthProvider, resetAuthProvider } from '#site/lib/auth/provider.ts';
import { readCollection, resetPageCollection, setCollected } from '#site/lib/collection/store.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { getUserLibraryProvider, resetUserLibraryProvider } from '#site/lib/user-library/provider.ts';
import { fixtures } from './create/helpers.ts';

const troll = fixtures.find((f) => f.id === 'troll')!.entry as Entry;

const BASE = '/ttrpg-library/';
let root: HTMLDivElement | null = null;

function mount(): HTMLDivElement {
  root = document.createElement('div');
  document.body.append(root);
  return root;
}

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

describe('ProfilePage', () => {
  it('shows the guest partition count and allows quick-switching to a test profile', async () => {
    setCollected('dnd-5e-2024/spell/fireball', true);
    const container = mount();
    await act(async () => {
      render(h(ProfilePage, { base: BASE, records: [] }), container);
    });

    expect(container.querySelector('h1')?.textContent).toBe('Guest profile');
    expect(container.querySelector('.count')?.textContent).toBe('1');

    const switchBtn = [...container.querySelectorAll<HTMLButtonElement>('.auth-quick__btn')].find((b) =>
      b.textContent?.includes('Pip Goodbarrel'),
    );
    expect(switchBtn).toBeDefined();

    await act(async () => {
      switchBtn!.click();
      await Promise.resolve();
    });

    expect(container.querySelector('h1')?.textContent).toBe('Pip Goodbarrel');
    expect(document.activeElement).toBe(container.querySelector('h1'));
    expect(container.querySelector('.count')?.textContent).toBe('0');
  });

  it('links to Your library with the signed-in profile’s draft and entry counts', async () => {
    await getAuthProvider().switchProfile!('demo-user');
    resetUserLibraryProvider();
    await getUserLibraryProvider().autosave('dnd-5e-2024/creature/troll', { entry: { ...troll, id: 'troll' }, components: [] });
    const container = mount();
    await act(async () => {
      render(h(ProfilePage, { base: BASE, records: [] }), container);
    });

    const row = [...container.querySelectorAll('.profile-summary-item')].find((li) => li.querySelector('.profile-summary-item__title')?.textContent === 'Your library')!;
    expect(row.querySelector('.meta')?.textContent).toBe('1 draft · 0 entries');
    expect(row.querySelector('a')?.getAttribute('href')).toBe(`${BASE}your-library/`);
  });

  it('edits display name, bio, and profile tier and updates capabilities live', async () => {
    await getAuthProvider().switchProfile!('demo-user');
    const container = mount();
    await act(async () => {
      render(h(ProfilePage, { base: BASE, records: [] }), container);
    });

    const nameInput = container.querySelector<HTMLInputElement>('#profile-display-name')!;
    const bioInput = container.querySelector<HTMLTextAreaElement>('#profile-bio')!;
    const adminBtn = [...container.querySelectorAll<HTMLButtonElement>('.segmented__option')].find(
      (b) => b.textContent === 'Admin',
    )!;

    await act(async () => {
      nameInput.value = 'Pip the Archmage';
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
      bioInput.value = 'Runs weekly sandbox campaigns.';
      bioInput.dispatchEvent(new Event('input', { bubbles: true }));
      adminBtn.click();
    });

    expect(container.querySelector('.profile-capabilities')?.textContent).toContain('Site administration');

    const saveBtn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Save changes'),
    )!;
    await act(async () => {
      saveBtn.click();
    });

    const updated = getAuthProvider().getSessionSync()?.user;
    expect(updated?.displayName).toBe('Pip the Archmage');
    expect(updated?.bio).toBe('Runs weekly sandbox campaigns.');
    expect(updated?.role).toBe('admin');
    expect(document.activeElement).toBe(saveBtn);
  });

  it('deletes the signed-in local account and wipes only its partitioned collection', async () => {
    setCollected('dnd-5e-2024/spell/guest-only', true);
    const created = await getAuthProvider().signUp({ username: 'rowan', password: 'abc' });
    expect(created.ok).toBe(true);
    setCollected('dnd-5e-2024/creature/rowan-only', true);

    const container = mount();
    await act(async () => {
      render(h(ProfilePage, { base: BASE, records: [] }), container);
    });

    const deleteLink = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Delete local account'),
    )!;
    await act(async () => {
      deleteLink.click();
    });

    const cancel = container.querySelector<HTMLButtonElement>('.profile-danger .button--secondary')!;
    expect(document.activeElement).toBe(cancel);
    await act(() => (document.activeElement as HTMLButtonElement).click());
    expect(getAuthProvider().getSessionSync()?.user.username).toBe('rowan');
    const reopened = container.querySelector<HTMLButtonElement>('.profile-actions .button--link')!;
    expect(document.activeElement).toBe(reopened);
    await act(() => reopened.click());

    const confirmBtn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Confirm delete'),
    )!;
    await act(async () => {
      confirmBtn.click();
      await Promise.resolve();
    });

    expect(getAuthProvider().getSessionSync()).toBeNull();
    expect(container.querySelector('h1')?.textContent).toBe('Guest profile');
    expect(readCollection()).toEqual(['dnd-5e-2024/spell/guest-only']);
    expect(document.activeElement).toBe(container.querySelector('h1'));
  });
});
