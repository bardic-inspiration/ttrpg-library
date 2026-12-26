// @vitest-environment happy-dom
// Page form primitives (docs/site/create.md#page-forms): scrub by keys and typed value, stepped
// scrubbing, cycle and toggle chips, ability picks with max, one editor card open at a time,
// Done and Escape returning focus, entry list add/move/remove, phone bottom dialog, and problem links.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { h, render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { useState } from 'preact/hooks';
import type { Issue } from '#lib/check/index.ts';
import type { Draft, PageFormModule, PageProps } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { AbilityChips, CycleChip, ToggleChip } from '#site/components/create/page/Chips.tsx';
import { PageFormContext } from '#site/components/create/page/context.ts';
import EditableLine from '#site/components/create/page/EditableLine.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import EntryList from '#site/components/create/page/EntryList.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import LevelTrack from '#site/components/create/page/LevelTrack.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import PageForm from '#site/components/create/page/PageForm.tsx';
import RefSearch from '#site/components/create/page/RefSearch.tsx';
import RulesDataEditor from '#site/components/create/page/RulesDataEditor.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';

// Long enough for effects, which run after a frame.
const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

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

describe('Scrub', () => {
  it('reads a number typed with the page’s minus sign', async () => {
    const changes: number[] = [];
    const el = mount(h(Scrub<number>, { label: 'Bonus', value: 1, onChange: (next) => changes.push(next) }));
    const spin = el.querySelector<HTMLElement>('[role="spinbutton"]')!;
    spin.focus();
    spin.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await flush();
    const input = el.querySelector<HTMLInputElement>('input')!;
    input.value = '\u22123';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await flush();
    expect(changes).toEqual([-3]);
  });

  it('steps with ArrowUp/ArrowDown, Shift for 10, clamps to min/max, and accepts typed values', async () => {
    function Harness() {
      const [val, setVal] = useState(10);
      return h(Scrub<number>, { label: 'Speed', value: val, min: 0, max: 60, step: 5, onChange: setVal });
    }
    const el = mount(h(Harness, {}));
    const spin = el.querySelector<HTMLElement>('[role="spinbutton"]')!;
    expect(spin.getAttribute('aria-label')).toBe('Speed');
    expect(spin.textContent).toBe('10');

    spin.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await flush();
    expect(spin.textContent).toBe('15');

    spin.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true, bubbles: true }));
    await flush();
    expect(spin.textContent).toBe('60');

    spin.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await flush();
    expect(spin.textContent).toBe('55');

    // Enter switches to typed input, Enter commits.
    spin.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await flush();
    const input = el.querySelector<HTMLInputElement>('input')!;
    expect(input).toBeTruthy();
    input.value = '25';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await flush();
    expect(el.querySelector('[role="spinbutton"]')!.textContent).toBe('25');
  });

  it('keeps every digit typed straight onto a focused number', async () => {
    const changes: number[] = [];
    const el = mount(h(Scrub<number>, { label: 'Range', value: 60, onChange: (next) => changes.push(next) }));
    const spin = el.querySelector<HTMLElement>('[role="spinbutton"]')!;
    spin.focus();
    spin.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
    await flush();
    const input = el.querySelector<HTMLInputElement>('input')!;
    // The browser puts each next key in place of the selection.
    for (const key of '20') input.setRangeText(key, input.selectionStart!, input.selectionEnd!, 'end');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    input.dispatchEvent(new Event('blur'));
    await flush();
    expect(changes).toEqual([120]);
  });

  /** A mouse pressed on the number and moved through `points`, as [x, y]. */
  async function dragging(points: [number, number][]) {
    const seen: number[] = [];
    function Harness() {
      const [val, setVal] = useState(10);
      return h(Scrub<number>, { label: 'Speed', value: val, onChange: (next) => (seen.push(next), setVal(next)) });
    }
    const el = mount(h(Harness, {}));
    const spin = el.querySelector<HTMLElement>('[role="spinbutton"]')!;
    const at = async (type: string, [clientX, clientY]: [number, number]) => {
      spin.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, clientX, clientY }));
      await flush();
    };
    await at('pointerdown', points[0]!);
    for (const point of points.slice(1)) await at('pointermove', point);
    await at('pointerup', points.at(-1)!);
    return { el, seen };
  }

  it('rises as it is dragged up and gives the starting value back when the drag returns to where it began', async () => {
    const { seen } = await dragging([[50, 100], [50, 97], [50, 67], [50, 97]]);
    expect(Math.max(...seen)).toBeGreaterThan(10);
    expect(seen.at(-1)).toBe(10);
  });

  it('falls as it is dragged down', async () => {
    const { seen } = await dragging([[50, 100], [50, 103], [50, 133]]);
    expect(seen.at(-1)).toBeLessThan(10);
  });

  it('ignores a sideways drag, which neither scrubs nor opens the box', async () => {
    const { el, seen } = await dragging([[50, 100], [90, 100], [130, 100]]);
    expect(seen).toEqual([]);
    expect(el.querySelector('input')).toBeNull();
  });

  it('opens its box to type in on a press that doesn’t move', async () => {
    const { el } = await dragging([[50, 100]]);
    expect(el.querySelector('input')).toBeTruthy();
  });

  it('scrubs through fixed steps by index', async () => {
    const levels = [
      { value: 0, label: 'Cantrip' },
      { value: 1, label: '1st' },
      { value: 2, label: '2nd' },
    ] as const;
    function Harness() {
      const [val, setVal] = useState<number>(0);
      return h(Scrub<number>, { label: 'Level', value: val, steps: levels, onChange: setVal });
    }
    const el = mount(h(Harness, {}));
    const spin = el.querySelector<HTMLElement>('[role="spinbutton"]')!;
    expect(spin.textContent).toBe('Cantrip');

    spin.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await flush();
    expect(spin.textContent).toBe('1st');

    spin.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await flush();
    expect(spin.textContent).toBe('2nd');

    // Clamps at end of steps.
    spin.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await flush();
    expect(spin.textContent).toBe('2nd');
  });
});

describe('Chips and ListPick', () => {
  it('toggles ToggleChip with aria-pressed and cycles CycleChip with a live announcement', async () => {
    function Harness() {
      const [ritual, setRitual] = useState(false);
      const [die, setDie] = useState('d6');
      return h(
        'div',
        null,
        h(ToggleChip, { label: 'Ritual', value: ritual, onChange: setRitual }),
        h(CycleChip<string>, { label: 'Hit die', value: die, options: ['d6', 'd8', 'd10'], onChange: setDie }),
      );
    }
    const el = mount(h(Harness, {}));
    const [toggleBtn, cycleBtn] = Array.from(el.querySelectorAll<HTMLButtonElement>('button'));
    expect(toggleBtn!.getAttribute('aria-pressed')).toBe('false');
    toggleBtn!.click();
    await flush();
    expect(toggleBtn!.getAttribute('aria-pressed')).toBe('true');

    expect(cycleBtn!.textContent).toContain('d6');
    cycleBtn!.click();
    await flush();
    expect(cycleBtn!.textContent).toContain('d8');
    const status = el.querySelector('[role="status"]')!;
    expect(status.textContent).toBe('Hit die: d8');
  });

  it('enforces max picks on AbilityChips and prints join word', async () => {
    function Harness() {
      const [picks, setPicks] = useState<string[]>(['str']);
      return h(AbilityChips, { label: 'Abilities', value: picks, max: 2, join: 'both', onChange: setPicks });
    }
    const el = mount(h(Harness, {}));
    const buttons = Array.from(el.querySelectorAll<HTMLButtonElement>('button'));
    expect(buttons).toHaveLength(6);
    expect(el.textContent).toContain('both');

    // Pick DEX (2nd) -> succeeds.
    buttons[1]!.click();
    await flush();
    expect(buttons[1]!.getAttribute('aria-pressed')).toBe('true');

    // Pick CON (3rd) -> ignored because max is 2.
    buttons[2]!.click();
    await flush();
    expect(buttons[2]!.getAttribute('aria-pressed')).toBe('false');

    // Unpick STR -> succeeds.
    buttons[0]!.click();
    await flush();
    expect(buttons[0]!.getAttribute('aria-pressed')).toBe('false');
  });

  it('selects a vocabulary option in ListPick', async () => {
    let picked = 'Evocation';
    const el = mount(h(ListPick, { label: 'School', value: picked, options: ['Evocation', 'Illusion'], onChange: (v) => (picked = v) }));
    const select = el.querySelector<HTMLSelectElement>('select')!;
    expect(select.getAttribute('aria-label')).toBe('School');
    select.value = 'Illusion';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(picked).toBe('Illusion');
  });
});

describe('PageForm, EditableLine, EntryList, and problem links', () => {
  interface TestStats {
    note: string;
    extra?: string;
    items: string[];
  }

  function TestSheet({ draft, onChange }: PageProps) {
    const stats = draft.stats as TestStats;
    const setStats = (patch: Partial<TestStats>) => onChange({ ...draft, stats: { ...stats, ...patch } });
    return h(
      'div',
      null,
      h(EditText, { label: 'Name', path: 'name', value: draft.name, onChange: (name) => onChange({ ...draft, name: name ?? '' }) }),
      h(
        EditableLine,
        {
          path: 'first',
          label: 'First line',
          controls: ['first.note'],
          editor: h(EditText, { label: 'First note', path: 'first.note', value: stats.note, onChange: (note) => setStats({ note: note ?? '' }) }),
        },
        `Note: ${stats.note}`,
      ),
      h(
        EditableLine,
        {
          path: 'second',
          label: 'Second line',
          editor: h(EditText, { label: 'Extra', path: 'second.extra', value: stats.extra, onChange: (extra) => setStats({ extra: extra ?? '' }) }),
        },
        'Second',
      ),
      h(EntryList<string>, {
        path: 'items',
        label: 'Effects',
        noun: 'effect',
        items: stats.items,
        onChange: (items) => setStats({ items }),
        create: () => 'Added',
        summary: (item) => item,
        render: (item, i, update) => h(EditText, { label: `Effect ${i + 1}`, path: `items.${i}`, value: item, onChange: (v) => update(v ?? '') }),
      }),
      h(GhostAdd, { label: 'Optional', onAdd: () => setStats({ extra: 'hi' }), openPath: 'second' }),
    );
  }

  const testModule: PageFormModule = {
    layout: 'page',
    Sheet: TestSheet,
    marginPanels: [
      {
        id: 'rules',
        title: 'Rules data',
        Panel: ({ draft, onChange }) =>
          h(RulesDataEditor, {
            kind: 'training',
            value: (draft.rest.training as { armor?: ('light-armor')[] } | undefined) ?? undefined,
            onChange: (training) => onChange({ ...draft, rest: { ...draft.rest, training } }),
          }),
      },
    ],
    controlOf: (message) => {
      if (message.includes('note')) return 'first.note';
      if (message.includes('name')) return 'name';
      return undefined;
    },
    toDraft: (e) => ({ name: e.name, summary: e.summary, stats: e.stats, rest: {} }),
    toEntry: (d, m) => ({ ...m, name: d.name, summary: d.summary, stats: d.stats }),
  };

  function Harness({ phone = false, problems = [] as Issue[] }: { phone?: boolean; problems?: Issue[] }) {
    const [author, setAuthor] = useState('Ada');
    const [draft, setDraft] = useState<Draft>({
      name: 'Test',
      summary: 'Summary',
      stats: { note: 'Alpha', items: ['One', 'Two'] } satisfies TestStats,
      rest: {},
    });
    return h(PageForm, { form: testModule, type: 'spell', draft, onChange: setDraft, author, onAuthorChange: setAuthor, problems, phone });
  }

  it('keeps at most one editor card open at a time and returns focus on Done and Escape', async () => {
    // `act` runs the effects that listen for Escape and an outside press, which otherwise wait for the next frame.
    await act(() => void mount(h(Harness, { phone: false })));
    const el = root!;
    const firstTrigger = el.querySelector<HTMLButtonElement>('[data-control-path="first"]')!;
    const secondTrigger = el.querySelector<HTMLButtonElement>('[data-control-path="second"]')!;

    await act(() => firstTrigger.click());
    expect(el.querySelectorAll('.page-editor-card')).toHaveLength(1);
    expect(el.querySelector('[data-card-body="first"]')).toBeTruthy();

    // Opening second closes first.
    await act(() => secondTrigger.click());
    expect(el.querySelectorAll('.page-editor-card')).toHaveLength(1);
    expect(el.querySelector('[data-card-body="second"]')).toBeTruthy();

    // Done closes and returns focus to secondTrigger.
    const doneBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('.page-editor-card button')).find((b) => b.textContent === 'Done')!;
    await act(() => doneBtn.click());
    expect(el.querySelectorAll('.page-editor-card')).toHaveLength(0);
    expect(document.activeElement).toBe(secondTrigger);

    // Escape closes and returns focus to firstTrigger.
    await act(() => firstTrigger.click());
    const card = el.querySelector<HTMLElement>('.page-editor-card')!;
    await act(() => void card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(el.querySelectorAll('.page-editor-card')).toHaveLength(0);
    expect(document.activeElement).toBe(firstTrigger);

    // A press elsewhere closes it and leaves focus where the press put it.
    await act(() => firstTrigger.click());
    const name = el.querySelector<HTMLInputElement>('[data-control-path="name"]')!;
    await act(() => {
      name.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      name.focus();
    });
    expect(el.querySelectorAll('.page-editor-card')).toHaveLength(0);
    expect(document.activeElement).toBe(name);
  });

  it('leaves a card open when Escape closes only a list inside it', async () => {
    const el = mount(h(Harness, { phone: false }));
    el.querySelector<HTMLButtonElement>('[data-control-path="first"]')!.click();
    await flush();
    const card = el.querySelector<HTMLElement>('.page-editor-card')!;
    const used = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    card.querySelector('input')!.addEventListener('keydown', (event) => event.preventDefault(), { once: true });
    card.querySelector('input')!.dispatchEvent(used);
    await flush();
    expect(el.querySelectorAll('.page-editor-card')).toHaveLength(1);
  });

  it('adds, moves, and removes items in EntryList', async () => {
    const el = mount(h(Harness, { phone: false }));
    const addBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === '+ Effect')!;
    addBtn.click();
    await flush();
    expect(el.querySelectorAll('[data-card-path^="items."]')).toHaveLength(3);
    // Newly added item's card is open.
    expect(el.querySelector('[data-card-body="items.2"]')).toBeTruthy();

    // Move item 3 earlier -> now at index 1.
    const earlierBtn = el.querySelector<HTMLButtonElement>('button[aria-label="Earlier: effect 3"]')!;
    earlierBtn.click();
    await flush();
    const triggers = Array.from(el.querySelectorAll<HTMLElement>('[data-card-path^="items."] .page-line__content')).map((n) => n.textContent);
    expect(triggers).toEqual(['One', 'Added', 'Two']);

    // Remove item at index 1.
    const removeBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('.page-editor-card button')).find((b) => b.textContent === 'Remove')!;
    removeBtn.click();
    await flush();
    const afterRemove = Array.from(el.querySelectorAll<HTMLElement>('[data-card-path^="items."] .page-line__content')).map((n) => n.textContent);
    expect(afterRemove).toEqual(['One', 'Two']);
  });

  it('opens the card holding a problem control and focuses it, or focuses the sheet top when no control matches', async () => {
    const problems: Issue[] = [
      { level: 'error', message: 'Check the note field' },
      { level: 'warning', message: 'General entry warning' },
    ];
    // `act` runs the effects that register the card and move focus, which otherwise wait for the next frame.
    await act(() => void mount(h(Harness, { problems })));
    const el = root!;
    const problemBtns = Array.from(el.querySelectorAll<HTMLButtonElement>('.page-margin__problem'));
    expect(problemBtns).toHaveLength(2);

    // First problem routes to `first.note`, opening card `first` and focusing its input.
    await act(() => problemBtns[0]!.click());
    expect(el.querySelector('[data-card-body="first"]')).toBeTruthy();
    const noteInput = el.querySelector<HTMLInputElement>('[data-control-path="first.note"]')!;
    expect(document.activeElement).toBe(noteInput);

    // Second problem has no controlOf match -> focuses the sheet's top.
    await act(() => problemBtns[1]!.click());
    expect(document.activeElement).toBe(el.querySelector('.page-form__sheet'));
  });

  it('renders EditorCard in a bottom Dialog on phone width', async () => {
    const el = mount(h(Harness, { phone: true }));
    const firstTrigger = el.querySelector<HTMLButtonElement>('[data-control-path="first"]')!;
    firstTrigger.click();
    await flush();
    const dialog = el.querySelector<HTMLDialogElement>('dialog.dialog--bottom');
    expect(dialog).toBeTruthy();
    expect(el.querySelector('[data-card-body="first"]')).toBeTruthy();
  });
});

describe('the style guide’s Page forms sample', () => {
  it('shows the level track and opens FeatureCard, OptionCard, and StartingEquipmentCard in their cards', async () => {
    const { default: PageFormDemo } = await import('#site/styleguide/PageFormDemo.tsx');
    const el = mount(h(PageFormDemo, {}));
    await flush();
    expect(el.querySelector('.page-level-track')).toBeTruthy();
    expect(el.querySelector('.page-level-track__cell--stray')).toBeTruthy();
    expect(el.querySelector('[role="combobox"][data-control-path="focus"]')).toBeTruthy();
    const open = async (path: string, card: string) => {
      el.querySelector<HTMLButtonElement>(`[data-card-path="${path}"] > .page-line__trigger`)!.click();
      await flush();
      expect(el.querySelector(`[data-card-body="${path}"] ${card}`), `${path} holds ${card}`).toBeTruthy();
    };
    await open('features.0', '.page-feature-card');
    await open('options.0', '.page-option-card');
    await open('equipment.0', '[data-control-path="equipment.0.items"]');
    // A track cell holding a feature opens that feature's card.
    [...el.querySelectorAll<HTMLButtonElement>('.page-level-track__cell')].find((c) => c.textContent === '7')!.click();
    await flush();
    expect(el.querySelector('[data-card-body="features.1"] .page-feature-card')).toBeTruthy();
  });
});

describe('Escape in a number field', () => {
  it('leaves the value, though the input blurs as it unmounts', async () => {
    const changes: number[] = [];
    const el = mount(h(Scrub<number>, { label: 'Range', value: 60, onChange: (next) => changes.push(next) }));
    el.querySelector<HTMLElement>('[role="spinbutton"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await flush();
    const input = el.querySelector<HTMLInputElement>('input')!;
    input.value = '999';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    // A browser fires blur on the input as it is removed.
    input.dispatchEvent(new Event('blur'));
    await flush();
    expect(changes).toEqual([]);
  });
});

describe('a printed line’s button', () => {
  it('closes its card with Escape while focus is still on the line', async () => {
    const calls: (string | undefined)[] = [];
    const context = { open: 'casting', setOpen: (path: string | undefined) => calls.push(path), focus: () => {}, phone: false, records: [], registerCard: () => () => {} };
    const el = mount(h(PageFormContext.Provider, { value: context }, h(EditableLine, { path: 'casting', label: 'Casting time', editor: null }, 'Action')));
    el.querySelector('.page-line__trigger')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(calls).toEqual([undefined]);
  });

  it('takes its accessible name from what it prints', async () => {
    const el = mount(h(EditableLine, { path: 'casting', label: 'Casting time', editor: null }, 'Casting Time: Action'));
    const button = el.querySelector('button')!;
    expect(button.hasAttribute('aria-label')).toBe(false);
    expect(el.querySelector(`#${CSS.escape(button.getAttribute('aria-labelledby')!)}`)!.textContent).toBe('Casting Time: Action');
  });

  it('opens its card when its text is pressed, but not when a link in it is', async () => {
    const opened: (string | undefined)[] = [];
    const context = { open: undefined, setOpen: (path: string | undefined) => opened.push(path), focus: () => {}, phone: false, records: [], registerCard: () => () => {} };
    const el = mount(h(PageFormContext.Provider, { value: context }, h(EditableLine, { path: 'gear', label: 'Gear', editor: null }, h('a', { href: '#longsword' }, 'Longsword'), h('em', null, ' and rope'))));
    const link = el.querySelector('a')!;
    link.click();
    expect(opened).toEqual([]);
    expect(link.target).toBe('_blank');
    el.querySelector('em')!.click();
    expect(opened).toEqual(['gear']);
  });
});

describe('a press outside an open card', () => {
  it('closes the card and leaves focus where the reader pressed', async () => {
    const calls: [string | undefined, unknown][] = [];
    const context = { open: 'casting', setOpen: (path: string | undefined, opener?: HTMLElement | null) => calls.push([path, opener]), focus: () => {}, phone: false, records: [], registerCard: () => () => {} };
    // `act` runs the effect that listens for the press.
    await act(() => void mount(h('div', null, h('p', null, 'Elsewhere'), h(PageFormContext.Provider, { value: context }, h(EditableLine, { path: 'casting', label: 'Casting time', editor: h('input', {}) }, 'Action')))));
    const el = root!;
    el.querySelector('.page-editor-card input')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(calls).toEqual([]);
    el.querySelector('p')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(calls).toEqual([[undefined, null]]);
  });
});

describe('RefSearch', () => {
  const RECORDS = [{ type: 'equipment', id: 'longsword', name: 'Longsword' }, { type: 'item', id: 'flame-tongue', name: 'Flame Tongue' }];
  const search = async (query: string, text = true) => {
    const added: string[] = [];
    const el = mount(h(RefSearch, { label: 'Add gear', records: RECORDS, onRef: (ref: string) => added.push(ref), ...(text && { onText: (typed: string) => added.push(`text:${typed}`) }) }));
    const input = el.querySelector('input')!;
    input.value = query;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    const options = [...el.querySelectorAll('[role="option"] .entry-row__name')].map((o) => o.textContent);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await flush();
    return { added, options, input };
  };

  it('finds a library entry by part of its name, with or without a leading @, and adds its ref', async () => {
    for (const query of ['longsw', '@Longsword']) expect((await search(query)).added).toEqual(['equipment/longsword']);
  });

  it('lists the entries it offers before anything is typed, and adds none until one is chosen', async () => {
    const added: string[] = [];
    const el = mount(h(RefSearch, { label: 'Add gear', records: RECORDS, offer: RECORDS.slice(0, 1), onRef: (ref: string) => added.push(ref) }));
    const input = el.querySelector('input')!;
    const press = async (key: string) => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      await flush();
    };
    input.focus();
    await flush();
    expect([...el.querySelectorAll('[role="option"] .entry-row__name')].map((o) => o.textContent)).toEqual(['Longsword']);
    await press('Enter');
    expect(added).toEqual([]);
    await press('ArrowDown');
    await press('Enter');
    expect(added).toEqual(['equipment/longsword']);
  });

  it('clears for the next one once an entry is added', async () => {
    expect((await search('flame')).input.value).toBe('');
  });

  it('offers what was typed as text only where the list takes it and the library has nothing by that name', async () => {
    expect((await search('Bone lantern')).added).toEqual(['text:Bone lantern']);
    expect((await search('Bone lantern', false)).added).toEqual([]);
    expect((await search('longsword')).options).toEqual(['Longsword']);
  });
});

describe('LevelTrack', () => {
  // happy-dom lays nothing out: twenty cells 32px apart in a box that holds ten.
  const sizes: Record<string, (el: HTMLElement) => number> = {
    offsetLeft: (el) => [...(el.parentElement?.children ?? [])].indexOf(el) * 32,
    offsetWidth: () => 30,
    clientWidth: () => 320,
    scrollWidth: () => 640,
  };
  const before = Object.keys(sizes).map((key) => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const);
  beforeEach(() => {
    for (const [key, size] of Object.entries(sizes)) {
      Object.defineProperty(HTMLElement.prototype, key, {
        configurable: true,
        get(this: HTMLElement) {
          return size(this);
        },
      });
    }
  });
  afterEach(() => {
    for (const [key, own] of before) {
      if (own) Object.defineProperty(HTMLElement.prototype, key, own);
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
    }
  });

  const cells = Array.from({ length: 20 }, (_, i) => ({ level: i + 1, kind: 'neutral' as const }));
  const open = async (openAt?: number) => {
    const at = mount(h(LevelTrack, { title: 'Subclass features', cells, ...(openAt && { openAt }) }));
    await act(async () => {
      await flush();
    });
    return at.querySelector<HTMLElement>('.page-level-track__scroll')!;
  };

  it('opens with the level it was given in view, and says which way more levels are', async () => {
    const box = await open(14);
    expect(box.scrollLeft).toBeGreaterThan(0);
    expect(13 * 32).toBeGreaterThanOrEqual(box.scrollLeft);
    expect(13 * 32 + 30).toBeLessThanOrEqual(box.scrollLeft + 320);
    expect(box.hasAttribute('data-more-before')).toBe(true);
  });

  it('opens at the first level when that one already shows', async () => {
    const box = await open(3);
    expect(box.scrollLeft).toBe(0);
    expect(box.hasAttribute('data-more-before')).toBe(false);
    expect(box.hasAttribute('data-more-after')).toBe(true);
  });
});
