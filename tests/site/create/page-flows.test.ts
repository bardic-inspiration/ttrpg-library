// @vitest-environment happy-dom
// The keyboard and phone flows of the ten page forms (docs/site/create.md#page-forms), on each type's blank sheet and on its
// first set-1 entry: every line of the sheet opens its editor card and Done closes it and gives focus back to the line, and on a
// phone the card is a bottom dialog; a problem's link in the margin puts focus on the control it concerns.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { h, render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it } from 'vitest';
import { contextFromBundle } from '#lib/check/bundle.ts';
import type { Issue } from '#lib/check/index.ts';
import type { Registry } from '#lib/registry.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import { draftProblems } from '#site/lib/create/problems.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { Draft, DraftMeta, PageFormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { checkBundle, loadComponentsFor, read, RULESET, set1 } from './helpers.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));
const CONTENT = join(process.cwd(), 'content', RULESET);
const load = (type: string, id: string) => JSON.parse(readFileSync(join(CONTENT, type, `${id}.json`), 'utf8')) as Entry;

const PAGE_TYPES = Object.keys(forms);

let root: HTMLDivElement | undefined;
function mount(vnode: ComponentChildren) {
  root = document.createElement('div');
  document.body.appendChild(root);
  render(vnode, root);
  return root;
}

afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = undefined;
  }
});

/** A type's draft as the create page opens it: blank, or a library entry with its components' drafts. */
function opened(type: string, id?: string): Draft {
  const form = forms[type] as PageFormModule;
  if (!id) return form.blank?.() ?? { name: '', summary: '', stats: {}, rest: {} };
  const entry = load(type, id);
  const draft = form.toDraft(entry);
  if (!form.components?.length) return draft;
  const components = loadComponentsFor(entry);
  return { ...draft, components: Object.fromEntries(form.components.map((spec) => [spec.type, spec.toDraft(components.filter((c) => c.type === spec.type))])) };
}

function Harness({ type, start, phone = false, problems = [] }: { type: string; start: Draft; phone?: boolean; problems?: Issue[] }) {
  const [draft, setDraft] = useState(start);
  const [author, setAuthor] = useState('tester');
  return h(PageForm, { form: forms[type] as PageFormModule, type, draft, onChange: setDraft, author, onAuthorChange: setAuthor, problems, phone, library: [] });
}

const lineTriggers = (el: HTMLElement) => [...el.querySelectorAll<HTMLButtonElement>('.page-form__sheet .page-line > .page-line__trigger')];
const doneOf = (el: ParentNode) => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Done');

const cases = PAGE_TYPES.flatMap((type) => [[type, 'blank'], ...(set1.ids[type] ?? []).slice(0, 2).map((id) => [type, id])] as [string, string][]);

describe('the page forms by keyboard', () => {
  it('covers the ten types', () => {
    expect(PAGE_TYPES.sort()).toEqual(['background', 'class', 'condition', 'creature', 'equipment', 'feat', 'item', 'species', 'spell', 'subclass']);
  });

  it.each(cases)('%s %s: each line opens its card under it, and Done gives focus back to the line', async (type, id) => {
    const el = mount(h(Harness, { type, start: opened(type, id === 'blank' ? undefined : id) }));
    await flush();
    const count = lineTriggers(el).length;
    // A sheet with no line yet offers its optional parts where they would print.
    if (count === 0) expect(el.querySelector('.page-form__sheet .page-ghost-add')).toBeTruthy();
    for (let i = 0; i < count; i++) {
      const trigger = lineTriggers(el)[i]!;
      const path = trigger.dataset.controlPath!;
      trigger.focus();
      trigger.click();
      await flush();
      const line = trigger.closest<HTMLElement>('.page-line')!;
      const card = line.querySelector<HTMLElement>(`:scope > .page-editor-card[data-card-body="${CSS.escape(path)}"]`);
      expect(card, `${path} opens its card`).toBeTruthy();
      expect(line.classList.contains('page-line--open')).toBe(true);
      // Tab from the line reaches the card: the card follows its line in the DOM.
      expect(trigger.compareDocumentPosition(card!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(el.querySelectorAll('.page-editor-card')).toHaveLength(1);
      doneOf(card!)!.click();
      await flush();
      expect(el.querySelectorAll('.page-editor-card'), `${path} closes`).toHaveLength(0);
      expect(document.activeElement, `${path} gives focus back`).toBe(lineTriggers(el)[i]);
    }
  });

  it.each(PAGE_TYPES)('%s: on a phone a line opens its card as a bottom dialog with Done', async (type) => {
    // The first set-1 entry of the type whose sheet prints a line.
    let el: HTMLElement | undefined;
    for (const id of set1.ids[type] ?? []) {
      el = mount(h(Harness, { type, start: opened(type, id), phone: true }));
      await flush();
      if (lineTriggers(el).length) break;
      render(null, root!);
      root!.remove();
      root = undefined;
      el = undefined;
    }
    expect(el, 'a set-1 entry prints a line').toBeTruthy();
    const trigger = lineTriggers(el!)[0]!;
    trigger.click();
    await flush();
    const dialog = el!.querySelector<HTMLDialogElement>('dialog.dialog--bottom');
    expect(dialog).toBeTruthy();
    expect(dialog!.querySelector(`[data-card-body="${CSS.escape(trigger.dataset.controlPath!)}"]`)).toBeTruthy();
    doneOf(dialog!)!.click();
    await flush();
    expect(el!.querySelector('dialog.dialog--bottom')).toBeNull();
    expect(document.activeElement, 'Done gives focus back to the line').toBe(lineTriggers(el!)[0]);
  });
});

describe('a card opened from a ghost add', () => {
  it('gives focus to its new line on Done', async () => {
    const el = mount(h(Harness, { type: 'item', start: opened('item') }));
    await flush();
    const add = [...el.querySelectorAll<HTMLButtonElement>('.page-ghost-add')].find((b) => b.textContent === '+ Charges')!;
    add.focus();
    add.click();
    await flush();
    const card = el.querySelector<HTMLElement>('[data-card-body="charges"]');
    expect(card).toBeTruthy();
    doneOf(card!)!.click();
    await flush();
    expect(document.activeElement).toBe(el.querySelector('[data-card-path="charges"] > .page-line__trigger'));
  });
});

describe('a named draft’s problems', () => {
  it.each(PAGE_TYPES)('%s: each one still open names a control on the sheet', async (type) => {
    const form = forms[type] as PageFormModule;
    const start: Draft = { ...opened(type), name: 'Test Thing', summary: 'A thing for the form’s test.' };
    const problems = draftProblems(form.toEntry(start, META(type)), context()).filter((p) => p.level === 'error');
    // `act` runs the effects that register the cards and move focus, which otherwise wait for the next frame.
    await act(() => void mount(h(Harness, { type, start, problems })));
    const el = root!;
    const links = [...el.querySelectorAll<HTMLButtonElement>('.page-margin__problem')];
    for (const [i, problem] of problems.entries()) {
      await act(() => links[i]!.click());
      expect(document.activeElement?.closest('[data-control-path]'), problem.message).toBeTruthy();
    }
  });
});

const META = (type: string): DraftMeta => ({ ruleset: RULESET, type, id: 'flow-test', author: 'tester', meta: { createdAt: '2026-12-21', source: { kind: 'user' } } });
const context = () => contextFromBundle(checkBundle(), ruleset, read('config/types.json') as Registry, new Set());

describe('problem links', () => {
  it.each(PAGE_TYPES.flatMap((type) => [[type, false], [type, true]] as const))('%s (phone %s): a blank draft’s problems each put focus on the control they concern', async (type, phone) => {
    const form = forms[type] as PageFormModule;
    const start = opened(type);
    const problems = draftProblems(form.toEntry(start, META(type)), context()).filter((p) => form.controlOf?.(p.message));
    expect(problems.length, 'a blank draft has a problem with a control').toBeGreaterThan(0);
    const el = mount(h(Harness, { type, start, problems, phone }));
    await flush();
    const links = [...el.querySelectorAll<HTMLButtonElement>('.page-margin__problem')];
    expect(links).toHaveLength(problems.length);
    for (const [i, problem] of problems.entries()) {
      const path = form.controlOf!(problem.message)!;
      links[i]!.click();
      await flush();
      const active = document.activeElement as HTMLElement | null;
      const owner = active?.closest<HTMLElement>('[data-control-path]');
      expect(owner?.dataset.controlPath, `${problem.message} focuses ${path}`).toBe(path);
    }
  });
});
