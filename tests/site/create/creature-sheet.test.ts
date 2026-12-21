// @vitest-environment happy-dom
// The creature create page (docs/site/create.md#the-creature-form): the stat block is the form, and the creature's tools work
// on it.
import { h, render } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CreatePage from '#site/components/create/CreatePage.tsx';
import { checkBundle, read, RULESET } from './helpers.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 300));
let root: HTMLDivElement | undefined;

afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = undefined;
  }
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});

async function openPage(query = ''): Promise<HTMLDivElement> {
  window.history.replaceState(null, '', `/${query}`);
  const files: Record<string, unknown> = {
    'check.json': checkBundle(),
    'library.json': [],
    'lookups.json': [],
    'jackal.json': read('content', RULESET, 'creature', 'jackal.json'),
  };
  vi.stubGlobal('fetch', async (url: string) => new Response(JSON.stringify(files[url.split('/').pop()!] ?? { rows: [] }), { status: 200 }));
  root = document.createElement('div');
  document.body.appendChild(root);
  render(h(CreatePage, { base: '/', ruleset: RULESET, type: 'creature', form: 'creature', template: 'creature-stat-block', label: 'Creature' }), root);
  for (let i = 0; i < 20 && !root.querySelector('.page-form'); i++) await flush();
  await flush();
  return root;
}

const button = (el: ParentNode, name: string) => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name)!;
const press = async (el: ParentNode, name: string) => {
  button(el, name).click();
  await flush();
};
const spin = (el: ParentNode, label: string) => el.querySelector<HTMLElement>(`[role="spinbutton"][aria-label="${label}"]`)!;
const step = async (el: ParentNode, label: string) => {
  spin(el, label).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
  await flush();
};

describe('the creature page', () => {
  it('is its stat block beside the margin, with no rail or separate preview', async () => {
    const el = await openPage('?from=jackal');
    expect(el.querySelector('.page-form__sheet .statblock[data-type="creature"]')).toBeTruthy();
    expect(el.querySelector('.page-margin')).toBeTruthy();
    expect(el.querySelector('.create-rail, .create-preview, .create-bar')).toBeNull();
  });

  it('offers each of its tools', async () => {
    const el = await openPage();
    await press(el, 'More');
    for (const item of ['Download', 'Copy JSON', 'Parts', 'Fork', 'Compare', 'Rescale', 'Drafts']) expect(button(el, item), item).toBeTruthy();
  });

  it('edits a value where it prints, and undoes it', async () => {
    const el = await openPage('?from=jackal');
    const before = spin(el, 'Hit dice').textContent;
    await step(el, 'Hit dice');
    expect(spin(el, 'Hit dice').textContent).toBe(String(Number(before) + 1));
    await press(el, 'Undo');
    expect(spin(el, 'Hit dice').textContent).toBe(before);
  });

  it('locks a field and an action', async () => {
    const el = await openPage('?from=jackal');
    await press(el, 'Lock Armor Class');
    expect(button(el, 'Unlock Armor Class').getAttribute('aria-pressed')).toBe('true');
    el.querySelector<HTMLButtonElement>('[data-card-path="actions.0"] > .page-line__trigger')!.click();
    await flush();
    await press(el, 'Lock action 1');
    expect(el.querySelector('[data-card-path="actions.0"] .page-line__content')!.textContent).toContain('Locked');
  });

  it('adds an optional line and spellcasting where they print, each with its card open', async () => {
    const el = await openPage();
    await press(el, '+ Resistances');
    expect(el.querySelector('[data-card-body="resistances"]')).toBeTruthy();
    await press(el, 'Fire');
    expect(el.querySelector('[data-card-path="resistances"] .page-line__content')!.textContent).toBe('Fire');
    await press(el, '+ Spellcasting');
    expect(el.querySelector('[data-card-body="spellcasting"]')).toBeTruthy();
  });
});
