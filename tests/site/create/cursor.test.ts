// @vitest-environment happy-dom
// Where the keyboard is after an add or a remove (docs/site/create.md#page-forms): in what was added, and near what was taken out,
// never back at the top of the page.
import { afterEach, describe, expect, it } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { useState } from 'preact/hooks';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { Draft, PageFormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import { focusAdded, keepFocus } from '#site/components/shared/focus.ts';
import EntryList from '#site/components/create/page/EntryList.tsx';
import { Optional, Row } from '#site/components/create/page/Field.tsx';
import { OptionalText } from '#site/components/create/page/EditText.tsx';

let root: HTMLDivElement | undefined;
afterEach(() => {
  if (!root) return;
  render(null, root);
  root.remove();
  root = undefined;
});

/** Long enough for the redraw, its effects, and the focus that waits for both. */
const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 120)));

async function mount(form: PageFormModule, start: Draft = form.blank!()) {
  root = document.createElement('div');
  document.body.appendChild(root);
  function Harness() {
    const [draft, setDraft] = useState(start);
    return h(PageForm, { form, type: 'creature', draft, onChange: setDraft, author: '', onAuthorChange: () => {}, problems: [], phone: false });
  }
  await act(() => render(h(Harness, {}), root!));
  return root;
}

const press = (el: HTMLElement) =>
  act(() => {
    el.focus();
    el.click();
  });
const isBox = (el: Element | null) => !!el && el.matches('input:not([type="checkbox"]), textarea, select, [role="spinbutton"], [contenteditable="true"]');

describe('each add in the ten forms', () => {
  for (const [name, form] of Object.entries(forms)) {
    it(`puts the cursor in what it adds: ${name}`, async () => {
      const labels = [...(await mount(form as PageFormModule)).querySelectorAll('.page-form__sheet .page-ghost-add')].map((b) => b.getAttribute('aria-label') ?? b.textContent!);
      render(null, root!);
      root!.remove();
      for (const label of new Set(labels)) {
        const el = await mount(form as PageFormModule);
        const add = [...el.querySelectorAll<HTMLElement>('.page-form__sheet .page-ghost-add')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === label)!;
        await press(add);
        await settle();
        expect(isBox(document.activeElement), `${name}: ${label} left focus on ${document.activeElement?.outerHTML.slice(0, 80)}`).toBe(true);
        render(null, el);
        el.remove();
      }
      root = undefined;
    });
  }
});

it('leaves the cursor where it already is in something new, when another box draws late', async () => {
  root = document.body.appendChild(document.createElement('div'));
  focusAdded();
  root.innerHTML = '<textarea></textarea><button>Add</button>';
  const add = root.querySelector('button')!;
  add.focus();
  await settle();
  expect(document.activeElement).toBe(add);
});

it('goes to what was added in the sheet, not to a button the edit enables elsewhere on the page', async () => {
  root = document.body.appendChild(document.createElement('div'));
  root.innerHTML = '<button disabled>Undo</button><div class="page-form__sheet"><button>+ Feature</button></div>';
  const [undo, add] = [...root.querySelectorAll('button')] as [HTMLButtonElement, HTMLButtonElement];
  add.focus();
  focusAdded(add);
  undo.disabled = false;
  add.insertAdjacentHTML('beforebegin', '<button>New feature</button>');
  await act(() => new Promise<void>((done) => setTimeout(done, 700)));
  expect(document.activeElement?.textContent).toBe('New feature');
});

/** A form that is only the list under test. */
function only(Sheet: PageFormModule['Sheet'], stats: Draft['stats']): [PageFormModule, Draft] {
  const form = { layout: 'page', toDraft: () => ({}) as Draft, toEntry: () => ({}), Sheet } as unknown as PageFormModule;
  return [form, { name: '', summary: '', stats, rest: {} }];
}
const content = () => document.activeElement?.closest('[data-card-path]')?.querySelector('.page-line__content')?.textContent;

describe('removing', () => {
  const list = only(
    ({ draft, onChange }) =>
      h(EntryList<string>, {
        path: 'items',
        label: 'Items',
        noun: 'item',
        items: (draft.stats as Record<string, unknown>).items as string[],
        onChange: (items) => onChange({ ...draft, stats: { items } }),
        create: () => 'New',
        summary: (item) => item,
        render: (item) => h('input', { value: item }),
      }),
    { items: ['One', 'Two', 'Three'] },
  );

  const remove = async (el: HTMLElement, index: number) => {
    await press(el.querySelector<HTMLElement>(`[data-control-path="items.${index}"]`)!);
    await settle();
    await press([...el.querySelectorAll<HTMLElement>('.page-editor-card button')].find((b) => b.textContent === 'Remove')!);
    await settle();
  };

  it('goes to the item that took its place, then the one before, then the add', async () => {
    const el = await mount(...list);
    await remove(el, 1);
    expect(content()).toBe('Three');
    await remove(el, 1);
    expect(content()).toBe('One');
    await remove(el, 0);
    expect(document.activeElement?.textContent).toBe('+ Item');
  });

  it('does the same for a row’s ×', async () => {
    const el = await mount(
      ...only(
        ({ draft, onChange }) =>
          h(
            'div',
            {},
            ((draft.stats as Record<string, unknown>).items as string[]).map((item, i) =>
              h(Row, { key: i, remove: `Remove ${i + 1}`, onRemove: () => onChange({ ...draft, stats: { items: ((draft.stats as Record<string, unknown>).items as string[]).filter((_, at) => at !== i) } }), children: h('input', { value: item }) }),
            ),
          ),
        { items: ['One', 'Two'] },
      ),
    );
    await press(el.querySelector<HTMLElement>('[aria-label="Remove 1"]')!);
    await settle();
    expect((document.activeElement as HTMLInputElement).value).toBe('Two');
  });

  it('moves on when what it landed on goes a beat later, as a chip that follows a value does', async () => {
    const el = document.body.appendChild(document.createElement('div'));
    root = el;
    el.innerHTML = '<input /><span><button>Chip</button></span>';
    const chip = el.querySelector('span')!;
    keepFocus(chip);
    await settle();
    expect(document.activeElement).toBe(chip.firstElementChild);
    chip.remove();
    (document.activeElement as HTMLElement | null)?.blur?.();
    await settle();
    expect(document.activeElement).toBe(el.querySelector('input'));
  });

  it('stays where the reader presses, though what it landed on goes', async () => {
    const el = document.body.appendChild(document.createElement('div'));
    root = el;
    el.innerHTML = '<input /><span><button>Chip</button></span>';
    const chip = el.querySelector('span')!;
    keepFocus(chip);
    await settle();
    el.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    (document.activeElement as HTMLElement | null)?.blur?.();
    chip.remove();
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  it('goes to the text a spell’s unused box moved to', async () => {
    const blank = forms.spell!.blank!();
    const el = await mount(forms.spell as PageFormModule, { ...blank, stats: { ...(blank.stats as object), level: 0, higherLevels: 'More.' } as Draft['stats'] });
    await press([...el.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent!.startsWith('Move to'))!);
    await settle();
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Cantrip Upgrade');
  });

  it('goes to the add that stands where a removed value was', async () => {
    const el = await mount(
      ...only(
        ({ draft, onChange }) =>
          h(Optional, {
            label: 'Weight',
            present: (draft.stats as Record<string, unknown>).weight !== undefined,
            onAdd: () => {},
            onRemove: () => onChange({ ...draft, stats: {} }),
            children: h('input', {}),
          }),
        { weight: 1 },
      ),
    );
    await press(el.querySelector<HTMLElement>('[aria-label="Remove weight"]')!);
    await settle();
    expect(document.activeElement?.textContent).toBe('+ Weight');
  });
});

describe('an optional text', () => {
  it('keeps its box however empty, and leaves only by its ×', async () => {
    let note: unknown = 'Once';
    const el = await mount(
      ...only(
        ({ draft, onChange }) => {
          note = (draft.stats as Record<string, unknown>).note;
          return h(OptionalText, { label: 'Note', value: (draft.stats as Record<string, unknown>).note as string | undefined, onChange: (next) => onChange({ ...draft, stats: { note: next } }) });
        },
        { note: 'Once' },
      ),
    );
    const box = el.querySelector<HTMLInputElement>('input[aria-label="Note"]')!;
    await act(() => {
      box.value = '';
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(el.querySelector('input[aria-label="Note"]')).toBeTruthy();
    expect(note).toBeUndefined();
    await press(el.querySelector<HTMLElement>('[aria-label="Remove note"]')!);
    await settle();
    expect(document.activeElement?.textContent).toBe('+ Note');
  });
});
