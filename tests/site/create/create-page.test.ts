// @vitest-environment happy-dom
// The create page on a blank draft (docs/site/create.md#the-create-page): suggestions read a draft whose empty fields
// were pruned, and a suggestion that fails can't stop the form.
import { h, render } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { balance, type Balance } from '#rulesets/dnd-5e-2024/balance.ts';
import type { Tables } from '#rulesets/dnd-5e-2024/types.ts';
import CreatePage from '#site/components/create/CreatePage.tsx';
import { objectRefs } from '#lib/refs.ts';
import { getAuthProvider, resetAuthProvider } from '#site/lib/auth/provider.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { getUserLibraryProvider, resetUserLibraryProvider } from '#site/lib/user-library/provider.ts';
import * as suggestions from '#site/lib/create/suggestions.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { DraftMeta } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { checkBundle, loadComponentsFor, read, RULESET } from './helpers.ts';

const tables = read('rulesets', RULESET, 'tables.json') as Tables;

const meta = (type: string): DraftMeta => ({ ruleset: RULESET, type, id: 'blank', author: 'tester', meta: { createdAt: '2026-12-21', source: { kind: 'user' } } });

describe('every form’s blank draft', () => {
  it.each(Object.keys(forms))('%s: suggests without throwing', (type) => {
    const form = forms[type]!;
    const draft = form.blank?.() ?? { name: '', summary: '', stats: {}, rest: {} };
    const entry = form.toEntry(draft, meta(type));
    expect(() =>
      suggestions.suggestionsFor(type, entry.stats, { balance: balance as Balance, tables, rows: {}, exclude: [] }),
    ).not.toThrow();
  });
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 300));
let root: HTMLDivElement | undefined;

afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = undefined;
  }
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  // A first edit writes its draft and names it in the address, which the next page would otherwise open.
  window.history.replaceState(null, '', '/');
  window.localStorage.clear();
  resetUserLibraryProvider();
  resetAuthProvider();
});

async function openBlankSpell(): Promise<HTMLDivElement> {
  const files: Record<string, unknown> = { 'check.json': checkBundle(), 'library.json': [], 'lookups.json': [] };
  vi.stubGlobal('fetch', async (url: string) => {
    const file = files[url.split('/').pop()!] ?? { rows: [] };
    return new Response(JSON.stringify(file), { status: 200 });
  });
  root = document.createElement('div');
  document.body.appendChild(root);
  render(h(CreatePage, { base: '/', ruleset: RULESET, type: 'spell', form: 'spell', template: 'spell-card', label: 'Spell' }), root);
  for (let i = 0; i < 20 && !root.querySelector('.create-header'); i++) await flush();
  await flush();
  return root;
}

async function typeName(el: HTMLElement, name: string) {
  const input = el.querySelector<HTMLInputElement>('[data-control-path="name"]')!;
  input.value = name;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await flush();
}

const count = (el: HTMLElement) => Number(el.querySelector('.create-header__problems')!.textContent!.replace(/\D+/g, ''));

describe('a blank spell on the create page', () => {
  it('takes a name: its problems follow, and the heading still names the type', async () => {
    const el = await openBlankSpell();
    const before = count(el);
    await typeName(el, 'Mossfire');
    expect(el.querySelector('h1')!.textContent).toBe('New Spell');
    expect(count(el)).toBeLessThan(before);
  });

  it('keeps working when a suggestion fails', async () => {
    vi.spyOn(suggestions, 'suggestionsFor').mockImplementation(() => {
      throw new Error('no suggestion');
    });
    const el = await openBlankSpell();
    const before = count(el);
    await typeName(el, 'Mossfire');
    expect(count(el)).toBeLessThan(before);
  });
});

describe('a copy whose parts can’t load', () => {
  it('says so instead of opening without them', async () => {
    window.history.replaceState(null, '', '/?from=warlock');
    const files: Record<string, unknown> = { 'check.json': checkBundle(), 'library.json': [], 'lookups.json': [], 'warlock.json': read('content', RULESET, 'class', 'warlock.json') };
    vi.stubGlobal('fetch', async (url: string) => {
      const name = url.split('/').pop()!;
      if (name === 'warlock.components.json') return new Response('', { status: 500 });
      return new Response(JSON.stringify(files[name] ?? { rows: [] }), { status: 200 });
    });
    root = document.createElement('div');
    document.body.appendChild(root);
    render(h(CreatePage, { base: '/', ruleset: RULESET, type: 'class', form: 'class', template: 'generic', label: 'Class' }), root);
    for (let i = 0; i < 20 && !root.querySelector('.create-header, [role="alert"]'); i++) await flush();
    expect(root.querySelector('.create-header')).toBeNull();
    expect(root.querySelector('[role="alert"]')!.textContent).toContain('parts couldn’t load');
  });
});

describe('a class copy’s autosave', () => {
  const original = read('content', RULESET, 'class', 'warlock.json') as Entry;
  async function openCopy() {
    window.history.replaceState(null, '', '/?from=warlock');
    const files: Record<string, unknown> = { 'check.json': checkBundle(), 'library.json': [], 'lookups.json': [], 'spell-rows.json': [], 'warlock.json': original, 'warlock.components.json': loadComponentsFor(original) };
    vi.stubGlobal('fetch', async (url: string) => new Response(JSON.stringify(files[url.split('/').pop()!] ?? { rows: [] })));
    root = document.createElement('div');
    document.body.appendChild(root);
    render(h(CreatePage, { base: '/', ruleset: RULESET, type: 'class', form: 'class', template: 'generic', label: 'Class' }), root);
    for (let i = 0; i < 40 && !root.querySelector('.page-form'); i++) await flush();
    return root;
  }
  const stored = () => getUserLibraryProvider().getSnapshot()[0]?.working;
  const ids = () => {
    const slot = stored()!;
    return { id: slot.entry.id, parts: slot.components.map((c) => c.id), refs: objectRefs(slot.entry.stats).map((r) => r.ref).filter((r) => r.startsWith('class-')) };
  };
  const follows = (id: string) => {
    const got = ids();
    expect(got.id).toBe(id);
    expect(got.parts).toHaveLength(loadComponentsFor(original).length);
    expect(got.parts.every((part) => part.startsWith(`${id}-`))).toBe(true);
    expect(got.refs.map((r) => r.split('/')[1]!).sort()).toEqual([...got.parts].sort());
  };

  it('keeps the class’s features', async () => {
    const el = await openCopy();
    await typeName(el, 'Sparker');
    await new Promise((resolve) => setTimeout(resolve, 2100));
    follows('warlock-copy');
  }, 15000);

  it('keeps them when the page is left before the autosave', async () => {
    const el = await openCopy();
    await typeName(el, 'Sparker');
    window.dispatchEvent(new Event('pagehide'));
    follows('warlock-copy');
  }, 15000);

  it('writes the signed-in username as the author, in a locked field', async () => {
    await getAuthProvider().signIn({ username: 'pip', password: 'demo' });
    const el = await openCopy();
    const author = el.querySelector<HTMLInputElement>('.page-margin [data-control-path="author"]')!;
    expect(author.value).toBe('pip');
    expect(author.readOnly).toBe(true);
    await typeName(el, 'Sparker');
    window.dispatchEvent(new Event('pagehide'));
    expect([stored()!.entry, ...stored()!.components].map((e) => e.author)).toEqual(Array(stored()!.components.length + 1).fill('pip'));
  }, 15000);
});

describe('a subclass of the author’s own class', () => {
  it('checks its levels against the class in the user library, names what a problem is about, and says the class must be published', async () => {
    window.localStorage.clear();
    resetAuthProvider();
    resetUserLibraryProvider();
    const classMeta = meta('class');
    const weaver = forms.class!.toEntry({ ...forms.class!.blank!(), name: 'Weaver', stats: { ...(forms.class!.blank!().stats as object), subclassLevels: [3, 9] } }, { ...classMeta, id: 'weaver' });
    const key = `${RULESET}/class/weaver`;
    await getUserLibraryProvider().autosave(key, { entry: weaver, components: [] });
    await getUserLibraryProvider().save(key);

    const files: Record<string, unknown> = { 'check.json': checkBundle(), 'library.json': [], 'lookups.json': [] };
    vi.stubGlobal('fetch', async (url: string) => {
      const name = url.split('/').pop()!;
      return name === 'weaver.json' ? new Response('', { status: 404 }) : new Response(JSON.stringify(files[name] ?? { rows: [] }), { status: 200 });
    });
    root = document.createElement('div');
    document.body.appendChild(root);
    render(h(CreatePage, { base: '/', ruleset: RULESET, type: 'subclass', form: 'subclass', template: 'subclass-page' as never, label: 'Subclass' }), root);
    for (let i = 0; i < 20 && !root.querySelector('.create-header'); i++) await flush();
    const pick = root.querySelector<HTMLSelectElement>('[data-control-path="class"]')!;
    pick.value = 'class/weaver';
    pick.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
    Array.from(root.querySelectorAll('button')).find((b) => b.textContent === '+ Feature')!.click();
    await flush();
    const problems = Array.from(root.querySelectorAll('.page-margin__problem')).map((b) => b.textContent);
    expect(problems).toContain('Features: add a feature at level 9, a subclass level of Weaver');
    expect(problems).toContain('Feature 1, name: fill this in');
    expect(problems).toContain('Class: publish Weaver before this subclass: it is only in your library');
  });
});
