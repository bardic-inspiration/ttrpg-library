// @vitest-environment happy-dom
// The rules-text editor's menus and panels (docs/site/create.md#the-rules-text-editor): where `/` and `@` open, that a chip's
// panel always closes, and that a value changed in it is kept.
import { afterEach, describe, expect, it } from 'vitest';
import { h, render, type ComponentChildren } from 'preact';
import { useContext, useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import { TextSelection } from 'prosemirror-state';
import { CellSelection } from 'prosemirror-tables';
import type { EditorView } from 'prosemirror-view';
import RulesTextEditor, { type RulesTextEditorProps } from '#site/components/shared/RulesTextEditor.tsx';
import { PageFormContext } from '#site/components/create/page/context.ts';
import EditableLine from '#site/components/create/page/EditableLine.tsx';
import SlotEditor from '#site/components/create/SlotEditor.tsx';
import { textFrom } from '#site/lib/create/rules-text-schema.ts';

const host = document.createElement('div');
const outside = document.createElement('button');
document.body.append(host, outside);
afterEach(() => act(() => render(null, host)));

const wait = () => act(() => new Promise<void>((done) => setTimeout(done, 5)));
const tokenText = (body: string) => (/^(dmg:\d+d\d+:\w+|dc=\d+)$/.test(body) ? `[${body}]` : undefined);
const REFS = [{ body: 'ref:condition/prone', label: 'Prone' }];
const props: Partial<RulesTextEditorProps> = {
  tokenText,
  refs: (q) => REFS.filter((hit) => hit.label.toLowerCase().includes(q.toLowerCase())),
  tokens: [{ id: 'dmg', label: 'Damage roll', body: 'dmg:2d6:slashing' }],
  snippets: [
    { id: 'cantrip', label: 'Cantrip upgrade', text: 'The damage increases by {slot:dice:Die}.' },
    { id: 'save', label: 'Save or condition', text: 'or else' },
  ],
  slotEditor: (slot, fill) =>
    h(SlotEditor, {
      label: slot.label,
      spec: { control: 'form', fields: [{ key: 'die', label: 'Die', control: 'dice', one: true }], start: { die: '1d6' }, text: (v) => String(v.die) },
      onFill: fill,
    }),
};

/** The editor in a page form's card, which Done takes down. */
function inCard(editor: ComponentChildren) {
  const Card = () => {
    const [open, setOpen] = useState<string | undefined>('text');
    const context = { ...useContext(PageFormContext), open, setOpen };
    return h(PageFormContext.Provider, { value: context }, h(EditableLine, { path: 'text', label: 'Text', editor }, 'Text'));
  };
  return h(Card, null);
}

async function mount(value = '', more: Partial<RulesTextEditorProps> = {}, wrap: (editor: ComponentChildren) => ComponentChildren = (editor) => editor) {
  const view = { current: null as EditorView | null };
  const changes: string[] = [];
  await act(() => {
    render(wrap(h(RulesTextEditor, { label: 'Text', value, onChange: (v: string) => changes.push(v), viewRef: view, ...props, ...more })), host);
  });
  await act(() => view.current!.focus());
  // happy-dom reports a selection change while ProseMirror is still setting it, which a browser never does, so it isn't read back.
  const { domSel } = view.current as unknown as { domSel: { onSelectionChange: () => void; ensureListener: () => void } };
  document.removeEventListener('selectionchange', domSel.onSelectionChange);
  domSel.ensureListener = () => undefined;
  return { view: view.current!, changes, stored: () => textFrom(view.current!.state.doc) };
}

/** Types at the caret, one character at a time, as the browser gives each to the editor. */
async function type(view: EditorView, text: string) {
  for (const char of text) {
    await act(() => {
      const { from, to } = view.state.selection;
      const plain = () => view.state.tr.insertText(char, from, to);
      if (!view.someProp('handleTextInput', (f) => f(view, from, to, char, plain))) view.dispatch(plain());
    });
  }
}
const toEnd = (view: EditorView) => act(() => view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc))));
const caret = (view: EditorView, pos: number) => act(() => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos))));

async function press(target: Element, key: string, init: KeyboardEventInit = {}): Promise<KeyboardEvent> {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  await act(() => void target.dispatchEvent(event));
  return event;
}
const menu = () => host.querySelector('.rte-menu:not(.rte-menu--chip, .rte-menu--bar)');
const panel = () => host.querySelector<HTMLElement>('.rte-menu--chip');
const click = (el: Element) => act(() => (el as HTMLElement).click());
const pick = (label: string) => click([...host.querySelectorAll('.rte-menu [role="option"]')].find((o) => o.querySelector('span')!.textContent === label)!);
const focusOn = async (el: HTMLElement) => {
  await act(() => el.focus());
  await wait();
};

const DICE_FORM = {
  control: 'form' as const,
  fields: [{ key: 'type', label: 'Type', control: 'options' as const, options: [{ value: 'slashing', label: 'Slashing' }, { value: 'fire', label: 'Fire' }] }],
  start: { dice: '2d6', type: 'slashing' },
  text: (v: Record<string, string | number>) => `{dmg:${v.dice}:${v.type}}`,
};

describe('a value changed in its panel', () => {
  const open = async (card = false) => {
    const tokenEditor = (_body: string, replace: (text: string) => void, keep: (text: string) => void) => ({
      title: 'Damage',
      control: h(SlotEditor, { label: 'Damage', spec: DICE_FORM, values: { dice: '2d6', type: 'slashing' }, onFill: replace, onDraft: keep }),
    });
    const editor = await mount('Hit for {dmg:2d6:slashing} now.', { chipEditor: tokenEditor }, card ? inCard : undefined);
    await click(host.querySelector('.rte-chip__words')!);
    const box = panel()!.querySelector('select')!;
    expect(panel()!.contains(document.activeElement)).toBe(true);
    await act(() => {
      box.value = 'fire';
      box.dispatchEvent(new Event('change', { bubbles: true }));
    });
    return { ...editor, box };
  };
  const KEPT = 'Hit for {dmg:2d6:fire} now.';

  it('is kept by Enter, which the text never takes', async () => {
    const { box, stored } = await open();
    const event = await press(box, 'Enter');
    expect(event.defaultPrevented).toBe(true);
    expect(panel()).toBeNull();
    expect(stored()).toBe(KEPT);
  });

  it('is kept when Tab takes focus away', async () => {
    const { stored } = await open();
    await focusOn(outside);
    expect(panel()).toBeNull();
    expect(stored()).toBe(KEPT);
  });

  const pointerDown = (el: Element) => act(() => void el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));

  it('is kept by a press elsewhere', async () => {
    const { changes } = await open();
    await pointerDown(outside);
    expect(panel()).toBeNull();
    expect(changes.at(-1)).toBe(KEPT);
  });

  it('is kept by a press on the card’s Done', async () => {
    const { changes } = await open(true);
    const done = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Done')!;
    await pointerDown(done);
    await click(done);
    expect(document.querySelector('.rte')).toBeNull();
    expect(changes.at(-1)).toBe(KEPT);
  });

  it('is left alone by Escape', async () => {
    const { box, stored } = await open();
    await press(box, 'Escape');
    await wait();
    expect(panel()).toBeNull();
    expect(stored()).toBe('Hit for {dmg:2d6:slashing} now.');
  });
});

describe('a value in words', () => {
  const TEXT = 'It takes 8d6 Fire damage at once.';
  const from = TEXT.indexOf('8d6') + 1;
  const to = from + '8d6 Fire damage'.length;
  const values = { find: (text: string) => [{ from: text.indexOf('8d6'), to: text.indexOf('8d6') + '8d6 Fire damage'.length, kind: 'damage' as const }].filter((v) => v.from >= 0), editor: (words: string) => h('input', { 'aria-label': 'Words', value: words }) };

  it('opens its control on Enter with the caret inside it', async () => {
    const { view, stored } = await mount(TEXT, { values });
    await caret(view, from + 4);
    await press(view.dom, 'Enter');
    expect(panel()?.querySelector<HTMLInputElement>('input[aria-label="Words"]')?.value).toBe('8d6 Fire damage');
    expect(stored()).toBe(TEXT);
  });

  it.each([from, to])('starts a paragraph on Enter at either end of it, as after any word: %i', async (pos) => {
    const { view, stored } = await mount(TEXT, { values });
    await caret(view, pos);
    await press(view.dom, 'Enter');
    expect(panel()).toBeNull();
    expect(stored().split('\n\n').map((part) => part.trim())).toEqual([TEXT.slice(0, pos - 1).trim(), TEXT.slice(pos - 1).trim()]);
  });
});

describe('a chip’s panel', () => {
  it('takes focus even with no box, so Escape reaches it and the menus still open (A-13)', async () => {
    const { view } = await mount();
    await type(view, '/cant');
    await pick('Cantrip upgrade');
    expect(panel()!.contains(document.activeElement)).toBe(true);
    await press(document.activeElement!, 'Escape');
    expect(panel()).toBeNull();
    await act(() => view.dispatch(view.state.tr.delete(0, view.state.doc.content.size)));
    await type(view, '/');
    expect(menu()).toBeTruthy();
  });

  it('closes when its chip is deleted', async () => {
    const { view } = await mount('Hit for {dmg:2d6:slashing}.');
    await click(host.querySelector('.rte-chip__words')!);
    await act(() => view.dispatch(view.state.tr.delete(0, view.state.doc.content.size)));
    expect(panel()).toBeNull();
  });

  it('lets Ctrl+Home take the caret from a selected blank to the start', async () => {
    const { view } = await mount('Before. ');
    await toEnd(view);
    await type(view, '/cant');
    await pick('Cantrip upgrade');
    expect(view.state.selection.empty).toBe(false);
    await press(view.dom, 'Home', { ctrlKey: true });
    expect(view.state.selection.empty).toBe(true);
    expect(view.state.selection.from).toBe(1);
    expect(panel()).toBeNull();
  });

  it('closes when focus leaves it, so the menus still open (A-14)', async () => {
    const { view } = await mount();
    await type(view, '/cant');
    await pick('Cantrip upgrade');
    await focusOn(view.dom);
    expect(panel()).toBeNull();
    await act(() => view.dispatch(view.state.tr.delete(0, view.state.doc.content.size)));
    await type(view, '/');
    expect(menu()).toBeTruthy();
  });
});

describe('where a menu opens', () => {
  it.each(['word', 'a (', 'a —', 'End.', 'an unused /', 'See {ref:condition/prone}'])('after %s (A-2)', async (before) => {
    for (const trigger of ['/', '@']) {
      const { view } = await mount(before);
      await toEnd(view);
      await type(view, trigger);
      expect(menu(), trigger).toBeTruthy();
      await act(() => render(null, host));
    }
  });

  it('stays open after a word while the query starts a word of an item', async () => {
    const { view } = await mount('word');
    await toEnd(view);
    await type(view, '/dama');
    expect(menu()?.textContent).toContain('Damage roll');
    await type(view, 'x');
    expect(menu()).toBeNull();
  });

  it.each(['and/or', '1/2', 'mail@home'])('leaves “%s” as text', async (text) => {
    const { view } = await mount();
    await type(view, text);
    expect(menu()).toBeNull();
  });

  it('forgets a closed trigger once its character is gone, and closes only that one (A-18)', async () => {
    const { view } = await mount('See ');
    await toEnd(view);
    await type(view, ' /x /');
    await press(view.dom, 'Escape');
    expect(menu()).toBeNull();
    const at = view.state.selection.from;
    await act(() => view.dispatch(view.state.tr.delete(at - 2, at)));
    await type(view, ' /');
    expect(menu()).toBeTruthy();
  });

  it('opens again at a trigger that a press elsewhere left behind', async () => {
    const { view } = await mount('Text');
    await toEnd(view);
    await type(view, ' /');
    await act(() => void outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    await focusOn(outside);
    expect(menu()).toBeNull();
    await focusOn(view.dom);
    await type(view, 'dam');
    expect(menu()).toBeTruthy();
  });
});

describe('what goes into the text', () => {
  it('puts a space between a value chip and the word typed after it, and none after a link (A-3)', async () => {
    const value = await mount('{dmg:2d6:slashing}');
    await toEnd(value.view);
    await type(value.view, 'to');
    expect(value.stored()).toBe('{dmg:2d6:slashing} to');
    await act(() => render(null, host));
    const link = await mount('{ref:condition/prone}');
    await toEnd(link.view);
    await type(link.view, 's');
    expect(link.stored()).toBe('{ref:condition/prone}s');
  });

  it('knows a bold link above a table as its title', async () => {
    await mount('**{ref:condition/prone}**\n\n| A |\n|---|\n| one |');
    expect(host.querySelector('.rte-caption')).toBeTruthy();
  });

  it('gives a chip the marks in force (A-20)', async () => {
    const { view, stored } = await mount('See ');
    await toEnd(view);
    await press(view.dom, 'i', { ctrlKey: true });
    await type(view, '@pro');
    await press(view.dom, 'Enter');
    await press(view.dom, 'i', { ctrlKey: true });
    await type(view, ' now');
    expect(stored()).toBe('See *{ref:condition/prone}* now');
  });
});

describe('a table', () => {
  const EMPTY = '|  |\n|---|\n|  |';
  const FULL = '| A |\n|---|\n| one |';
  const tables = (view: EditorView) => view.state.doc.content.content.filter((n) => n.type.name === 'table').length;

  it.each(['Backspace', 'Delete'])('is selected, then deleted, by %s (A-4)', async (key) => {
    const after = key === 'Backspace';
    const { view } = await mount(after ? `${FULL}\n\ntext` : `text\n\n${FULL}`);
    if (after) await caret(view, view.state.doc.child(0).nodeSize + 1);
    else await caret(view, view.state.doc.child(0).nodeSize - 1);
    await press(view.dom, key);
    expect(view.state.selection).toBeInstanceOf(CellSelection);
    expect(tables(view)).toBe(1);
    await press(view.dom, key);
    expect(tables(view)).toBe(0);
    expect(view.state.doc.textContent).toBe('text');
  });

  it('is selected by Backspace inside it when it is empty (A-4)', async () => {
    const { view } = await mount(EMPTY);
    await caret(view, 4);
    await press(view.dom, 'Backspace');
    await press(view.dom, 'Backspace');
    expect(tables(view)).toBe(0);
  });

  it.each(['Backspace', 'Delete'])('steps from cell to cell on %s, so it can be emptied by that key', async (key) => {
    const { view } = await mount('| A | B |\n|---|---|\n|  |  |');
    await caret(view, key === 'Backspace' ? view.state.doc.content.size - 4 : 4);
    for (let i = 0; i < 12 && tables(view) > 0; i++) await press(view.dom, key);
    // What a browser does itself, deleting a letter beside the caret, isn't done here.
    const { $from } = view.state.selection;
    expect($from.parent.textContent).toBe(key === 'Backspace' ? 'B' : 'A');
  });

  it('keeps its buttons until the press that leaves it is over (A-19)', async () => {
    const { view } = await mount(FULL);
    await caret(view, 4);
    const tools = () => host.querySelector('.rte-tools');
    expect(tools()).toBeTruthy();
    await act(() => void outside.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })));
    await focusOn(outside);
    expect(tools()).toBeTruthy();
    await act(() => void outside.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })));
    await wait();
    expect(tools()).toBeNull();
  });
});

describe('the selection bar', () => {
  it('closes on Escape, which keeps the text focused and reaches nothing around it', async () => {
    const { view } = await mount('Pick these words.');
    await act(() => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 5))));
    expect(host.querySelector('.rte-menu--bar')).toBeTruthy();
    const event = await press(view.dom, 'Escape');
    expect(host.querySelector('.rte-menu--bar')).toBeNull();
    expect(event.defaultPrevented).toBe(true);
    expect(view.state.selection.empty).toBe(true);
  });
});
