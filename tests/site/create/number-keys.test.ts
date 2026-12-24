// @vitest-environment happy-dom
// Numbers and dice in the create forms (docs/site/create.md#page-forms): the number a card prints, the dice box, and a slot form's number
// answer the same keys, keep to their limits, and take Escape without closing what holds them.
import { afterEach, describe, expect, it } from 'vitest';
import { h, render, type ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import DiceField from '#site/components/create/page/DiceField.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import SlotEditor from '#site/components/create/SlotEditor.tsx';
import Menu from '#site/components/shared/Menu.tsx';
import type { SlotSpec } from '#site/lib/create/slots.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));
let root: HTMLDivElement | undefined;
function mount(vnode: ComponentChildren) {
  root = document.createElement('div');
  document.body.appendChild(root);
  render(vnode, root);
  return root;
}
afterEach(() => {
  if (root) render(null, root);
  root?.remove();
  root = undefined;
});

/** Whether the key got past the control, to the card around it. */
let passed: string[] = [];
const card = (child: ComponentChildren) => h('div', { onKeyDown: (event: KeyboardEvent) => void (event.defaultPrevented || passed.push(event.key)) }, child);

async function key(el: Element, name: string, shiftKey = false) {
  el.dispatchEvent(new KeyboardEvent('keydown', { key: name, shiftKey, bubbles: true, cancelable: true }));
  await flush();
}
async function type(el: HTMLInputElement, text: string) {
  el.value = text;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  await flush();
}
async function leave(el: HTMLElement) {
  el.blur();
  await flush();
}

interface Control {
  /** The control at 20, held to 1..99; `value` reads what it holds now. */
  mount: () => { el: HTMLElement; value: () => number };
  /** Focuses it and gives the box that takes typing. */
  open: (el: HTMLElement) => Promise<HTMLInputElement>;
}

const openScrub = async (el: HTMLElement) => {
  const spin = el.querySelector<HTMLElement>('[role="spinbutton"]')!;
  spin.focus();
  await key(spin, 'Enter');
  return el.querySelector('input')!;
};

const CONTROLS: Record<string, Control> = {
  'a printed number': {
    mount: () => {
      let latest = 20;
      function Harness() {
        const [value, setValue] = useState(latest);
        latest = value;
        return card(h(Scrub<number>, { label: 'Score', value, min: 1, max: 99, onChange: setValue }));
      }
      return { el: mount(h(Harness, {})), value: () => latest };
    },
    open: openScrub,
  },
  'a dice box': {
    mount: () => {
      let latest: string | number = '20d6';
      function Harness() {
        const [value, setValue] = useState<string | number>(latest);
        latest = value;
        return card(h(DiceField, { label: 'Damage', value, onChange: setValue }));
      }
      return { el: mount(h(Harness, {})), value: () => Number(String(latest).split('d')[0]) };
    },
    open: async (el) => {
      const box = el.querySelector('input')!;
      box.focus();
      await flush();
      return box;
    },
  },
  'a slot form’s number': {
    mount: () => {
      let words = '';
      const spec: SlotSpec = { control: 'form', fields: [{ key: 'n', label: 'Number', control: 'number', min: 1, max: 99 }], start: { n: 20 }, text: ({ n }) => String(n) };
      const el = mount(card(h(SlotEditor, { label: 'Number', spec, onFill: (text) => (words = text) })));
      return {
        el,
        value: () => {
          el.querySelector('form')!.requestSubmit();
          return Number(words);
        },
      };
    },
    open: openScrub,
  },
};

describe.each(Object.entries(CONTROLS))('%s', (_name, control) => {
  const start = async () => {
    passed = [];
    const mounted = control.mount();
    const box = await control.open(mounted.el);
    passed = [];
    return { ...mounted, box };
  };

  it.each([
    ['ArrowUp', false, 21],
    ['ArrowDown', false, 19],
    ['ArrowUp', true, 30],
    ['ArrowDown', true, 10],
  ])('steps on %s, Shift %s', async (name, shift, expected) => {
    const { box, value } = await start();
    await key(box, name, shift);
    expect(value()).toBe(expected);
  });

  it('goes back to the number it had on Escape, and keeps the card open', async () => {
    const { box, value } = await start();
    await type(box, '7');
    await key(box, 'ArrowUp');
    await key(box, 'Escape');
    expect(passed).not.toContain('Escape');
    expect(value()).toBe(20);
  });

  it('goes back to the number it had when emptied and left', async () => {
    const { box, value } = await start();
    await type(box, '2');
    await type(box, '');
    await leave(box);
    expect(value()).toBe(20);
  });

  it.each([
    ['99999', 99],
    ['0', 1],
    ['-5', 1],
  ])('takes %s as its limit', async (text, expected) => {
    const { box, value } = await start();
    await type(box, text);
    await leave(box);
    expect(value()).toBe(expected);
  });
});

describe('a dice box’s limits', () => {
  const dice = (start: string | number) => {
    let latest = start;
    function Harness() {
      const [value, setValue] = useState<string | number>(latest);
      latest = value;
      return h(DiceField, { label: 'Charges', value, flat: true, bonus: true, onChange: setValue });
    }
    return { el: mount(h(Harness, {})), value: () => latest };
  };

  it.each([
    [7, '99999', 999],
    ['2d6', '200d8 + 5000', '99d8 + 999'],
  ])('holds %s typed over with %s', async (from, text, expected) => {
    const { el, value } = dice(from);
    await type(el.querySelector('input')!, text);
    expect(value()).toBe(expected);
  });

  it('leaves Escape to the card when nothing changed', async () => {
    passed = [];
    const el = mount(card(h(DiceField, { label: 'Charges', value: 7, flat: true, onChange: () => {} })));
    await key(el.querySelector('input')!, 'Escape');
    expect(passed).toEqual(['Escape']);
  });
});

describe('a dragged number', () => {
  it('keeps the focus it has, so the panel around it stays open', async () => {
    const el = mount(h(Scrub<number>, { label: 'Size', value: 20, onChange: () => {} }));
    const spin = el.querySelector<HTMLElement>('[role="spinbutton"]')!;
    spin.focus();
    const press = (name: string, clientY: number) => spin.dispatchEvent(new PointerEvent(name, { pointerId: 1, pointerType: 'mouse', button: 0, clientY, bubbles: true }));
    press('pointerdown', 100);
    press('pointermove', 40);
    press('pointerup', 40);
    await flush();
    expect(document.activeElement).toBe(spin);
  });
});

describe('a stepped list', () => {
  it('takes a number past either end as that end', async () => {
    const seen: number[] = [];
    const el = mount(h(Scrub<number>, { label: 'Level', value: 3, steps: [1, 2, 3, 4, 5], onChange: (next) => seen.push(next) }));
    const box = await openScrub(el);
    await type(box, '99');
    await leave(box);
    expect(seen).toEqual([5]);
  });
});

describe('a menu opened from the keyboard', () => {
  const open = async (current: boolean, detail: number) => {
    const items = ['d4', 'd6'].map((label) => ({ label, onSelect: () => {}, ...(current && label === 'd6' && { current: true }) }));
    const el = mount(h(Menu, { id: 'm', label: 'Die', items }));
    el.querySelector('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    return document.activeElement?.textContent;
  };

  it('puts focus on its first item', async () => expect(await open(false, 0)).toBe('d4'));
  it('puts focus on the item in force', async () => expect(await open(true, 0)).toBe('d6'));
  it('leaves focus off the items for a pointer', async () => expect(['d4', 'd6']).not.toContain(await open(true, 1)));
});
