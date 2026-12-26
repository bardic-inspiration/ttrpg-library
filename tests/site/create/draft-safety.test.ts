// @vitest-environment happy-dom
// The create page keeps a draft through leaving, reloading, a second tab, and Delete (docs/site/create.md#saving).
import { h, render } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CreatePage, { AUTOSAVE_MS } from '#site/components/create/CreatePage.tsx';
import { resetAuthProvider } from '#site/lib/auth/provider.ts';
import { TOAST_ID } from '#site/lib/shared/toast.ts';
import { loadDraft } from '#site/lib/create/drafts.ts';
import { getUserLibraryProvider, resetUserLibraryProvider } from '#site/lib/user-library/provider.ts';
import { checkBundle, read, RULESET } from './helpers.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 100));
const roots: HTMLElement[] = [];

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  resetAuthProvider();
  resetUserLibraryProvider();
  const toast = document.createElement('div');
  toast.id = TOAST_ID;
  document.body.appendChild(toast);
  const files: Record<string, unknown> = {
    'check.json': checkBundle(),
    'library.json': [],
    'lookups.json': [],
    'fireball.json': read('content', RULESET, 'spell', 'fireball.json'),
    'creature.json': { rows: [], profiles: { beast: {} } },
  };
  vi.stubGlobal('fetch', async (url: string) => new Response(JSON.stringify(files[url.split('/').pop()!] ?? { rows: [] })));
});

afterEach(() => {
  for (const root of roots.splice(0)) {
    render(null, root);
  }
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function openPage(type = 'spell', template = 'spell-card', search = ''): Promise<HTMLElement> {
  window.history.replaceState(null, '', `/${search}`);
  const root = document.createElement('div');
  document.body.appendChild(root);
  roots.push(root);
  render(h(CreatePage, { base: '/', ruleset: RULESET, type, form: type, template: template as never, label: type }), root);
  for (let i = 0; i < 40 && !root.querySelector('.page-form'); i++) await flush();
  await flush();
  return root;
}

async function set(el: HTMLElement, path: string, value: string) {
  const input = el.querySelector<HTMLInputElement>(`[data-control-path="${path}"]`)!;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await flush();
}
/** Leaving the page writes an edit still waiting for its autosave. */
async function leave() {
  window.dispatchEvent(new Event('pagehide'));
  await flush();
}
const button = (el: ParentNode, text: string) => Array.from(el.querySelectorAll<HTMLElement>('button, [role="menuitem"]')).find((b) => b.textContent!.trim() === text);
async function press(el: ParentNode, text: string) {
  button(el, text)!.click();
  await flush();
}
const records = () => getUserLibraryProvider().getSnapshot();
const names = () => records().map((r) => r.name).sort();
const ids = () => records().map((r) => r.entryId).sort();
const toast = () => document.getElementById(TOAST_ID)!;
const draftParam = () => new URLSearchParams(window.location.search).get('draft');

describe('a draft with no name', () => {
  it('writes nothing until it is edited', async () => {
    await openPage();
    await leave();
    expect(records()).toEqual([]);
  });

  it('writes nothing for an author alone, which the first edit then carries', async () => {
    const el = await openPage('creature', 'stat-block');
    await set(el, 'author', 'Pip');
    await leave();
    expect(records()).toEqual([]);
    expect(button(el, 'Start from a type, role, and challenge rating')).toBeDefined();
    await set(el, 'name', 'Mossfire');
    await leave();
    expect(loadDraft(records()[0]!.id)!.entry.author).toBe('Pip');
  });

  it('is kept as untitled, then untitled-2, and its first Save takes its name', async () => {
    const first = await openPage();
    await set(first, 'summary', 'An ember.');
    await leave();
    expect(ids()).toEqual(['untitled']);
    const second = await openPage();
    await set(second, 'summary', 'A spark.');
    await leave();
    expect(ids()).toEqual(['untitled', 'untitled-2']);
    await set(second, 'name', 'Mossfire');
    await press(second, 'Save');
    expect(ids()).toEqual(['mossfire', 'untitled']);
  });
});

describe('the address', () => {
  it('names the draft from its first edit, so a reload at once opens it', async () => {
    const el = await openPage();
    await set(el, 'name', 'Mossfire');
    expect(draftParam()).toBe(`${RULESET}/spell/mossfire`);
    expect(loadDraft(draftParam()!)!.entry.name).toBe('Mossfire');
  });

  it('keeps ?from= until a copy is edited, and then names the copy', async () => {
    const el = await openPage('spell', 'spell-card', '?from=fireball');
    await leave();
    expect(window.location.search).toBe('?from=fireball');
    await set(el, 'name', 'My Fireball');
    expect(window.location.search).toBe(`?draft=${encodeURIComponent(records()[0]!.id)}`);
  });
});

describe('one draft in two tabs', () => {
  async function two() {
    const first = await openPage();
    await set(first, 'name', 'Shared');
    await press(first, 'Save');
    const second = await openPage('spell', 'spell-card', window.location.search);
    await set(second, 'name', 'Second');
    await leave();
    await set(first, 'name', 'First');
    return { first, second };
  }
  it('stops the older tab writing, and says so', async () => {
    const { first, second } = await two();
    await new Promise((resolve) => setTimeout(resolve, AUTOSAVE_MS + 100));
    expect(names()).toEqual(['Second']);
    expect(first.querySelector('[role="alert"]')!.textContent).toContain('This draft was changed in another tab.');
    expect(second.querySelector('[role="alert"]')).toBeNull();
    await press(first, 'Save');
    expect(names()).toEqual(['Second']);
  });

  it('keeps the older tab’s later edits as a fork when it is closed', async () => {
    await two();
    await leave();
    expect(ids()).toEqual(['shared', 'shared-fork']);
    expect(records().find((r) => r.entryId === 'shared-fork')!.forkOf).toBe(`${RULESET}/spell/shared`);
    expect(names()).toEqual(['First', 'Second']);
  });

  it('writes no fork for a tab closed with nothing changed since the other wrote', async () => {
    const first = await openPage();
    await set(first, 'name', 'Shared');
    await press(first, 'Save');
    const second = await openPage('spell', 'spell-card', window.location.search);
    await set(second, 'name', 'Second');
    await leave();
    expect(first.querySelector('[role="alert"]')).not.toBeNull();
    expect(ids()).toEqual(['shared']);
    expect(names()).toEqual(['Second']);
  });

  it('loads that version, and writes again', async () => {
    const { first } = await two();
    await press(first, 'Load that version');
    expect(first.querySelector('[role="alert"]')).toBeNull();
    await set(first, 'name', 'Third');
    await leave();
    expect(names()).toEqual(['Third']);
  });

  it('keeps both, this tab’s as a fork', async () => {
    const { first } = await two();
    await press(first, 'Keep both');
    expect(first.querySelector('[role="alert"]')).toBeNull();
    expect(ids()).toEqual(['shared', 'shared-fork']);
    expect(records().find((r) => r.entryId === 'shared-fork')!.forkOf).toBe(`${RULESET}/spell/shared`);
    expect(names()).toEqual(['First', 'Second']);
    expect(draftParam()).toBe(`${RULESET}/spell/shared-fork`);
    await set(first, 'name', 'Third');
    await leave();
    expect(names()).toEqual(['Second', 'Third']);
  });
});

describe('Delete in Drafts', () => {
  async function savedThenDeleted() {
    const el = await openPage();
    await set(el, 'name', 'Cinder Hound');
    await press(el, 'Save');
    await set(el, 'author', 'Pip');
    await leave();
    const before = records()[0]!;
    await press(el.querySelector('#create-drafts')!, 'Delete');
    return { el, before };
  }

  it('says so, and Undo brings the whole record back', async () => {
    const { before } = await savedThenDeleted();
    expect(records()).toEqual([]);
    expect(toast().textContent).toContain('Deleted Cinder Hound.');
    await press(toast(), 'Undo');
    expect(records()).toEqual([before]);
  });

  it('keeps what was written since, when Undo finds the key taken', async () => {
    const { el } = await savedThenDeleted();
    await set(el, 'author', 'Ren');
    await leave();
    await press(toast(), 'Undo');
    expect(ids()).toEqual(['cinder-hound', 'cinder-hound-2']);
  });
});

describe('Start from', () => {
  it('says what it replaces only on a draft with content, and stays on offer after the autosave', async () => {
    const el = await openPage('creature', 'stat-block');
    const dialog = () => el.querySelector('#create-archetype')!.textContent!;
    expect(dialog()).not.toContain('Undo brings it back');
    await press(el, '+ Trait');
    await leave();
    expect(dialog()).toContain('Undo brings it back');
    await press(el, 'More');
    expect(button(el, 'Start from')).toBeDefined();
  });
});

describe('Save', () => {
  it('names the entry and links Your library, and the header names the draft', async () => {
    const el = await openPage();
    expect(el.querySelector('.page-hero__eyebrow')!.textContent).toBe('Create');
    await set(el, 'name', 'Cinder Hound');
    expect(el.querySelector('.page-hero__eyebrow')!.textContent).toBe('Create · Cinder Hound');
    await press(el, 'Save');
    expect(toast().textContent).toContain('Saved Cinder Hound');
    expect(toast().querySelector('a')!.getAttribute('href')).toBe('/your-library/');
  });
});
