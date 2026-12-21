// @vitest-environment happy-dom
// The create page on a blank draft (docs/site/create.md#the-create-page): suggestions read a draft whose empty fields
// were pruned, and a suggestion that fails can't stop the form.
import { h, render } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { balance, type Balance } from '#rulesets/dnd-5e-2024/balance.ts';
import type { Tables } from '#rulesets/dnd-5e-2024/types.ts';
import CreatePage from '#site/components/create/CreatePage.tsx';
import * as suggestions from '#site/lib/create/suggestions.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { DraftMeta } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { checkBundle, read, RULESET } from './helpers.ts';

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
  it('takes a name, and its title and problems follow', async () => {
    const el = await openBlankSpell();
    const before = count(el);
    await typeName(el, 'Mossfire');
    expect(el.querySelector('.create-header__name')!.textContent).toBe('Mossfire');
    expect(count(el)).toBeLessThan(before);
  });

  it('keeps working when a suggestion fails', async () => {
    vi.spyOn(suggestions, 'suggestionsFor').mockImplementation(() => {
      throw new Error('no suggestion');
    });
    const el = await openBlankSpell();
    await typeName(el, 'Mossfire');
    expect(el.querySelector('.create-header__name')!.textContent).toBe('Mossfire');
  });
});

describe('a copy whose parts can’t load', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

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
