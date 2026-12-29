// @vitest-environment happy-dom
// The Your library page and its ways in (docs/site/user-library.md#the-page).
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import AccountMenu from '#site/components/auth/AccountMenu.tsx';
import DrawerAccount from '#site/components/auth/DrawerAccount.tsx';
import UserLibraryPage, { creatableTypes } from '#site/components/user-library/UserLibraryPage.tsx';
import { getAuthProvider, resetAuthProvider } from '#site/lib/auth/provider.ts';
import type { Registry } from '#site/lib/gallery/config.ts';
import { TOAST_ID } from '#site/lib/shared/toast.ts';
import { getUserLibraryProvider, resetUserLibraryProvider } from '#site/lib/user-library/provider.ts';
import type { Slot, UserEntry } from '#site/lib/user-library/types.ts';
import { ago, draftRows, filterCounts, ledgerRows, libraryCounts, mostPublished } from '#site/lib/user-library/view.ts';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { fixtures } from '../create/helpers.ts';

const registry = registryJson as unknown as Registry;
const troll = fixtures.find((f) => f.id === 'troll')!.entry;
const spell = fixtures.find((f) => f.id === 'fire-bolt')!.entry;
const NOW = new Date('2026-06-01T12:00:00Z');

const slot = (id: string, name: string, base = troll): Slot => ({ entry: { ...base, id, name }, components: [] });
function rec(id: string, at: { working?: string; saved?: string }, extra: Partial<UserEntry> = {}, base = troll): UserEntry {
  return {
    id: `${base.ruleset}/${base.type}/${id}`,
    ownerId: 'demo-user',
    ruleset: base.ruleset,
    type: base.type,
    entryId: id,
    name: id,
    working: at.working ? slot(id, id, base) : null,
    workingAt: at.working ?? null,
    saved: at.saved ? slot(id, id, base) : null,
    savedAt: at.saved ?? null,
    license: 'CC-BY-4.0',
    ...extra,
  };
}

let root: HTMLDivElement;
const flush = () => act(async () => {});
const mount = async () => {
  await act(async () => render(h(UserLibraryPage, { base: '/', now: NOW, problems: { count: () => 0, libraryIds: () => [] } }), root));
  await flush();
};
const text = () => root.textContent ?? '';
const buttons = (label: string) => [...root.querySelectorAll('button')].filter((b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === label);
const put = async (records: UserEntry[]) => {
  for (const r of records) await getUserLibraryProvider().restore(r);
  await flush();
};

beforeEach(async () => {
  window.localStorage.clear();
  resetAuthProvider();
  resetUserLibraryProvider();
  document.body.innerHTML = `<div id="${TOAST_ID}"></div>`;
  root = document.createElement('div');
  document.body.append(root);
});
afterEach(() => render(null, root));

describe('what the page shows', () => {
  const records = [
    rec('aaa', { working: '2026-06-01T11:00:00Z' }),
    rec('bbb', { working: '2026-06-01T11:30:00Z' }),
    rec('aaa-fork', { working: '2026-06-01T10:00:00Z' }, { forkOf: 'dnd-5e-2024/creature/aaa' }),
    rec('saved-old', { saved: '2026-05-01T00:00:00Z' }),
    rec('saved-new', { saved: '2026-05-20T00:00:00Z', working: '2026-05-31T00:00:00Z' }),
    rec('fire', { saved: '2026-05-25T00:00:00Z' }, { publishedKey: 'dnd-5e-2024/spell/fire' }, spell),
  ];

  it('lists drafts newest first, with forks under their parent', () => {
    expect(draftRows(records).map(({ record, fork }) => [record.entryId, fork])).toEqual([['bbb', false], ['aaa', false], ['aaa-fork', true]]);
  });

  it('orders the ledger by its last change, saved or working', () => {
    expect(ledgerRows(records).map((r) => r.entryId)).toEqual(['saved-new', 'fire', 'saved-old']);
  });

  it('counts drafts, entries, and published entries, and each filter over a type', () => {
    expect(libraryCounts(records)).toEqual({ drafts: 3, entries: 3, published: 1 });
    expect(filterCounts(ledgerRows(records), [])).toEqual({ all: 3, progress: 2, review: 0, published: 1 });
    expect(filterCounts(ledgerRows(records), [], 'spell')).toEqual({ all: 1, progress: 0, review: 0, published: 1 });
  });

  it('links the published entries on the type with the most of them', () => {
    expect(mostPublished(records)).toEqual({ ruleset: 'dnd-5e-2024', type: 'spell' });
    expect(mostPublished(records.filter((r) => !r.publishedKey))).toBeUndefined();
  });

  it('says how long ago in a few words', () => {
    expect(ago('2026-06-01T11:59:30Z', NOW)).toBe('just now');
    expect(ago('2026-06-01T11:56:00Z', NOW)).toBe('4 min ago');
    expect(ago('2026-06-01T09:00:00Z', NOW)).toBe('3 h ago');
    expect(ago('2026-05-30T12:00:00Z', NOW)).toBe('2 days ago');
    expect(ago('2026-01-01T00:00:00Z', NOW)).toBe('2026-01-01');
  });

  it('offers a New link for every type with a create form', () => {
    expect(creatableTypes(registry).map((t) => t.type)).toEqual(['background', 'class', 'condition', 'creature', 'equipment', 'feat', 'item', 'species', 'spell', 'subclass']);
  });
});

describe('the page', () => {
  it('asks a guest to sign in, and lists their drafts and saved entries, which move into the profile they sign in to', async () => {
    await put([rec('guesty', { working: '2026-06-01T11:00:00Z' }, { ownerId: 'guest' }), rec('kept', { saved: '2026-06-01T11:56:00Z' }, { ownerId: 'guest' })]);
    await mount();
    expect(text()).toContain('Sign in to keep a library.');
    expect(text()).toContain('guesty');
    expect(text()).toContain('moves into the first profile you sign in to');
    const rows = [...root.querySelectorAll('.user-library__drafts > li')];
    expect(rows.map((li) => li.textContent)).toEqual(['guestyCreature · autosaved 1 h ago', 'keptCreature · saved 4 min ago']);
    expect(rows.map((li) => li.querySelector('button')?.getAttribute('aria-label'))).toEqual(['Delete draft guesty', 'Delete entry kept']);
    expect(rows.every((li) => li.querySelector('button svg[aria-hidden=true]'))).toBe(true);
  });

  it('distinguishes an empty library from a filter with no matching saved entries', async () => {
    await getAuthProvider().switchProfile!('demo-user');
    await mount();
    const notice = () => [...root.querySelectorAll('.user-library__empty')].at(-1)?.textContent;
    const empty = notice();
    expect(empty).toBeTruthy();
    await put([rec('kept', { saved: '2026-05-31T00:00:00Z' })]);
    const show = root.querySelector<HTMLSelectElement>('.user-library__filter-narrow')!;
    await act(async () => {
      show.value = 'review';
      show.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(notice()).toBeTruthy();
    expect(notice()).not.toBe(empty);
  });

  it('shows the header, drafts, and the ledger for a signed-in author', async () => {
    await getAuthProvider().switchProfile!('demo-user');
    await put([rec('drafty', { working: '2026-06-01T11:56:00Z' }), rec('kept', { saved: '2026-05-31T12:00:00Z' })]);
    await mount();
    expect(root.querySelector('h1')!.textContent).toBe('Your library');
    expect([...root.querySelectorAll('.page-hero .facts__cell')].map((cell) => cell.textContent)).toEqual(['Drafts1', 'Entries1', 'Published0']);
    expect(root.querySelector('a[href="/dnd-5e-2024/create/creature/?draft=dnd-5e-2024%2Fcreature%2Fdrafty"]')).not.toBeNull();
    expect(text()).toContain('autosaved 4 min ago');
    const row = root.querySelector('.entry-row--ledger')!;
    expect(row.textContent).toContain('saved 1 day ago');
    expect(row.querySelector('.status-tag')!.textContent).toBe('Saved');
    expect(buttons('Submit')[0]!.disabled).toBe(false);
    expect(text()).not.toContain('Your published entries in the Library');
  });

  it('makes Edit the primary action of an entry with unsaved changes', async () => {
    await getAuthProvider().switchProfile!('demo-user');
    await put([rec('dirty', { saved: '2026-05-20T00:00:00Z', working: '2026-05-31T00:00:00Z' })]);
    await mount();
    const row = root.querySelector('.entry-row--ledger')!;
    expect(row.textContent).toContain('Unsaved changes');
    expect(row.querySelector('.entry-row__actions a')!.textContent).toBe('Edit');
    expect(buttons('Submit')).toEqual([]);
  });

  it('deletes a draft, and Undo puts it back unchanged', async () => {
    await getAuthProvider().switchProfile!('demo-user');
    const draft = rec('gone', { working: '2026-06-01T11:00:00Z' });
    await put([draft]);
    await mount();
    await act(async () => buttons('Delete draft gone')[0]!.click());
    await flush();
    expect(getUserLibraryProvider().getSnapshot()).toEqual([]);
    const toast = document.getElementById(TOAST_ID)!;
    expect(toast.textContent).toBe('Deleted goneUndo');
    await act(async () => toast.querySelector('button')!.click());
    await flush();
    expect(getUserLibraryProvider().getSnapshot()).toEqual([draft]);
    expect(text()).toContain('gone');
  });

  it('filters the ledger by status and type', async () => {
    await getAuthProvider().switchProfile!('demo-user');
    await put([rec('kept', { saved: '2026-05-31T00:00:00Z' }), rec('fire', { saved: '2026-05-30T00:00:00Z' }, {}, spell)]);
    await mount();
    const [show, type] = [...root.querySelectorAll<HTMLSelectElement>('.user-library__filters select')];
    expect([...show!.options].map((o) => o.textContent)).toEqual(['All (2)', 'In progress (2)', 'In review (0)', 'Published (0)']);
    expect([...type!.options].map((o) => o.textContent)).toEqual(['All types', 'Creature', 'Spell']);
    await act(async () => {
      type!.value = 'spell';
      type!.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect([...root.querySelectorAll('.entry-row--ledger .entry-row__name')].map((a) => a.textContent)).toEqual(['fire']);
    await act(async () => {
      show!.value = 'review';
      show!.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(text()).toContain('Nothing here with these filters.');
  });

  it('shows the published link on the type with most published entries', async () => {
    await getAuthProvider().switchProfile!('demo-user');
    await put([rec('fire', { saved: '2026-05-30T00:00:00Z' }, { publishedKey: 'dnd-5e-2024/spell/fire' }, spell)]);
    await mount();
    expect(root.querySelector('a[href="/dnd-5e-2024/spell/?f.author=pip"]')!.textContent).toBe('Your published entries in the Library →');
  });
});

describe('ways in', () => {
  it('links Your library from the account menu and leaves the drawer link to the sidebar', async () => {
    await getAuthProvider().switchProfile!('demo-user');
    await act(async () => render(h(AccountMenu, { base: '/' }), root));
    await flush();
    await act(async () => root.querySelector<HTMLButtonElement>('.account-trigger')!.click());
    expect(root.querySelector('a[href="/your-library/"]')!.textContent).toContain('Your library');
    await act(async () => render(h(DrawerAccount, { base: '/' }), root));
    await flush();
    expect(root.querySelector('a[href="/profile/"]')).not.toBeNull();
    expect(root.querySelector('a[href="/your-library/"]')).toBeNull();
  });
});
