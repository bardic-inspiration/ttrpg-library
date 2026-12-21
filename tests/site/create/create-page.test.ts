// @vitest-environment happy-dom
// The create page on a blank draft (docs/site/create.md#the-create-page): suggestions read a draft whose empty fields
// were pruned, and a suggestion that fails can't stop the form.
import { h, render } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { balance, type Balance } from '#rulesets/dnd-5e-2024/balance.ts';
import tables from '#rulesets/dnd-5e-2024/tables.json';
import type { Tables } from '#rulesets/dnd-5e-2024/types.ts';
import CreatePage from '#site/components/create/CreatePage.tsx';
import * as suggestions from '#site/lib/create/suggestions.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { DraftMeta } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { checkBundle, RULESET } from './helpers.ts';

const meta = (type: string): DraftMeta => ({ ruleset: RULESET, type, id: 'blank', author: 'tester', meta: { createdAt: '2026-12-21', source: { kind: 'user' } } });

describe('every form’s blank draft', () => {
  it.each(Object.keys(forms))('%s: suggests without throwing', (type) => {
    const form = forms[type]!;
    const draft = form.blank?.() ?? { name: '', summary: '', stats: {}, rest: {} };
    const entry = form.toEntry(draft, meta(type));
    expect(() =>
      suggestions.suggestionsFor(type, entry.stats, { balance: balance as Balance, tables: tables as unknown as Tables, rows: {}, exclude: [] }),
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
  render(h(CreatePage, { base: '/', ruleset: RULESET, type: 'spell', form: 'spell', template: 'spell', label: 'Spell' }), root);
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
