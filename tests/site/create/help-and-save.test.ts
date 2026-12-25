// @vitest-environment happy-dom
// What keeps help and Save in view (docs/site/create.md#the-create-page): a phone's row of buttons, the marks on controls
// with a problem, and where a blank page says to start.
import { h, render } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CreatePage from '#site/components/create/CreatePage.tsx';
import { checkBundle, read, RULESET } from './helpers.ts';

const wait = () => new Promise((resolve) => setTimeout(resolve, 300));
let root: HTMLDivElement | undefined;

afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = undefined;
  }
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

const TEMPLATES = { creature: 'creature-stat-block', species: 'generic' } as const;

async function open(type: keyof typeof TEMPLATES, { phone = false } = {}): Promise<HTMLDivElement> {
  const files: Record<string, unknown> = {
    'check.json': checkBundle(),
    'library.json': [],
    'lookups.json': [],
    'creature.json': { rows: [], profiles: { beast: {} } },
  };
  vi.stubGlobal('fetch', async (url: string) => new Response(JSON.stringify(files[url.split('/').pop()!] ?? { rows: [] }), { status: 200 }));
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: phone && query.includes('width'), media: query, addEventListener() {}, removeEventListener() {} }));
  root = document.createElement('div');
  document.body.appendChild(root);
  render(h(CreatePage, { base: '/', ruleset: RULESET, type, form: type, template: TEMPLATES[type], label: type }), root);
  for (let i = 0; i < 20 && !root.querySelector('.create-header'); i++) await wait();
  await wait();
  return root;
}

async function type(el: HTMLElement, path: string, value: string) {
  const input = el.querySelector<HTMLInputElement>(`[data-control-path="${path}"]`)!;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await wait();
}

const button = (el: HTMLElement, text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
const described = (control: Element) =>
  (control.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id)?.textContent ?? '');

describe('on a phone', () => {
  it('keeps Save and the problem count in a row of their own, outside the header', async () => {
    const el = await open('species', { phone: true });
    const bar = el.querySelector('.create-bar')!;
    expect(bar.parentElement).toBe(el.querySelector('.create-page'));
    expect(button(bar as HTMLElement, 'Save')).toBeDefined();
    expect(bar.querySelector('.create-header__problems')).not.toBeNull();
    expect(el.querySelectorAll('.create-header__problems')).toHaveLength(1);
  });

  it('leads from a problem in the list to its control', async () => {
    const el = await open('species', { phone: true });
    el.querySelector<HTMLButtonElement>('.create-header__problems')!.click();
    await wait();
    const problem = [...el.querySelectorAll<HTMLButtonElement>('#create-problems li button')].find((b) => /^Summary/.test(b.textContent!))!;
    problem.click();
    await wait();
    expect(el.querySelector<HTMLDialogElement>('#create-problems')!.open).toBe(false);
    expect((document.activeElement as HTMLElement).getAttribute('data-control-path')).toBe('summary');
  });
});

describe('a control with a problem', () => {
  it('is marked and described once the entry is edited, and loses the mark when fixed', async () => {
    const el = await open('species');
    const summary = el.querySelector<HTMLTextAreaElement>('[data-control-path="summary"]')!;
    expect(el.querySelector('[aria-invalid]')).toBeNull();
    await type(el, 'summary', 'Small.');
    expect(summary.getAttribute('aria-invalid')).toBe('true');
    expect(summary.hasAttribute('data-invalid')).toBe(true);
    expect(described(summary)).toEqual([expect.stringMatching(/^Summary: /)]);
    await type(el, 'summary', 'Small folk of the wet woods.');
    expect(summary.hasAttribute('aria-invalid')).toBe(false);
    expect(summary.hasAttribute('data-invalid')).toBe(false);
    expect(described(summary)).toEqual([]);
  });

  it('isn’t marked for a value that is only missing', async () => {
    const el = await open('species');
    await type(el, 'name', 'Mossfolk');
    expect(el.querySelector('[data-control-path="summary"]')!.hasAttribute('aria-invalid')).toBe(false);
    expect(el.querySelector('[data-control-path="author"]')!.hasAttribute('aria-invalid')).toBe(false);
  });
});

describe('where to start', () => {
  const START = 'Start from a type, role, and challenge rating';

  it('is under a blank creature’s header until the first edit', async () => {
    const el = await open('creature');
    expect(button(el, START)).toBeDefined();
    await type(el, 'name', 'Bog Hound');
    expect(button(el, START)).toBeUndefined();
  });

  it('asks for a required height as a prompt, not a faint add', async () => {
    const el = await open('species');
    expect(button(el, 'Choose a height…')).toBeDefined();
  });

  it('says what the parts bin is for, over its search', async () => {
    const el = await open('creature');
    expect(el.querySelector('#create-parts p')!.textContent).toMatch(/from a library entry\.$/);
  });
});
