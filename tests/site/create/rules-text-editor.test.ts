// @vitest-environment happy-dom
// The rules-text editor's interaction (docs/site/create.md#the-rules-text-editor): `/` inserts a table that serializes as a valid pipe
// table, a bold-italic lead is a run-in heading, and a token chip shows the ruleset's own text.
import { afterEach, describe, expect, it } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import RulesTextEditor, { type RulesTextEditorProps } from '#site/components/shared/RulesTextEditor.tsx';
import { markdownViolations } from '#lib/check/text.ts';
import { blankTable, docFrom, isCaption, menuTrigger, schema, tableAt, textFrom } from '#site/lib/create/rules-text-schema.ts';
import { ruleset, tables } from '#rulesets/dnd-5e-2024/index.ts';
import { parseToken, renderToken } from '#rulesets/dnd-5e-2024/tokens.ts';
import type { CreatureStats, DerivedCreature } from '#rulesets/dnd-5e-2024/types.ts';
import { fixtures } from './helpers.ts';
import { EditorState } from 'prosemirror-state';

const troll = fixtures.find((f) => f.type === 'creature' && f.id === 'troll')?.entry;
const derived = ruleset.derive('creature', (troll as unknown as { stats: CreatureStats }).stats) as unknown as DerivedCreature;
const tokenText = (body: string) => {
  const { token } = parseToken(body, tables);
  return token ? renderToken(token, derived) : undefined;
};

const host = document.createElement('div');
document.body.append(host);
afterEach(() => act(() => render(null, host)));

async function mount(value: string, props: Partial<RulesTextEditorProps> = {}) {
  const view = { current: null as EditorView | null };
  const changes: string[] = [];
  await act(() => {
    render(h(RulesTextEditor, { label: 'Text', value, onChange: (v) => changes.push(v), viewRef: view, tokenText, ...props }), host);
  });
  return { view: view.current!, changes };
}

/** Types `text` at the end of the document, as the editor's own input would reach its state. */
async function typeAtEnd(view: EditorView, text: string) {
  await act(() => {
    const end = view.state.doc.content.size - 1;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, end)).insertText(text).scrollIntoView());
  });
}

describe('the editor', () => {
  it('inserts a grid for /table that serializes as a valid pipe table', async () => {
    const { view, changes } = await mount('');
    view.focus();
    await typeAtEnd(view, '/table');
    const item = [...host.querySelectorAll('.rte-menu [role="option"]')].find((b) => b.textContent?.startsWith('Table'));
    expect(item).toBeTruthy();
    await act(() => (item as HTMLElement).click());
    expect(view.state.doc.firstChild?.type.name).toBe('table');
    expect(host.querySelector('table')).toBeTruthy();
    const text = changes[changes.length - 1]!;
    expect(text).toMatch(/^\| Column 1 \| Column 2 \|\n\|---\|---\|\n\| {2}\| {2}\|\n\| {2}\| {2}\|$/);
    expect(markdownViolations(text)).toEqual([]);
  });

  it('writes a bold-italic lead as a run-in heading', async () => {
    const { view, changes } = await mount('Using the slot. The damage rises.');
    await act(() => {
      view.dispatch(view.state.tr.addMark(1, 16, schema.marks.em!.create()).addMark(1, 16, schema.marks.strong!.create()));
    });
    expect(changes[changes.length - 1]).toBe('***Using the slot.*** The damage rises.');
  });

  it('shows a token chip as the ruleset renders it, and a ref chip as its name', async () => {
    await mount('The target makes a {dc:con} save and is {ref:condition/prone}.');
    const chips = [...host.querySelectorAll('.rte-chip')].map((c) => c.textContent);
    expect(chips).toEqual([tokenText('dc:con'), 'Prone']);
    expect(chips[0]).toMatch(/^DC \d+$/);
  });

  it('opens the library menu at @ and links the pick', async () => {
    const { view, changes } = await mount('See ', {
      refs: (q) => [{ body: 'ref:condition/prone', label: 'Prone', kind: 'Condition' }].filter((hit) => hit.label.toLowerCase().includes(q.toLowerCase())),
    });
    view.focus();
    await typeAtEnd(view, '@pro');
    const item = host.querySelector('.rte-menu [role="option"]') as HTMLElement;
    expect(item.textContent).toContain('Prone');
    await act(() => item.click());
    expect(changes[changes.length - 1]).toBe('See {ref:condition/prone}');
  });

  const LINKS = {
    refs: (q: string) => [{ body: 'ref:condition/prone', label: 'Prone', kind: 'Condition' }].filter((hit) => hit.label.toLowerCase().includes(q.toLowerCase())),
  };
  const menu = () => host.querySelector('.rte-menu [role="option"]');
  const press = (view: EditorView, key: string) => act(() => void view.dom.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));

  it('opens both menus right after a link', async () => {
    const { view } = await mount('See {ref:condition/prone}', LINKS);
    view.focus();
    await typeAtEnd(view, '/');
    expect(menu()).toBeTruthy();
    await act(() => view.dispatch(view.state.tr.delete(view.state.selection.from - 1, view.state.selection.from)));
    await typeAtEnd(view, '@pro');
    expect(menu()?.textContent).toContain('Prone');
  });

  it('opens a menu where another was closed', async () => {
    const { view } = await mount('See ', LINKS);
    view.focus();
    await typeAtEnd(view, '/');
    await press(view, 'Escape');
    expect(menu()).toBeNull();
    await act(() => view.dispatch(view.state.tr.delete(view.state.selection.from - 1, view.state.selection.from)));
    await typeAtEnd(view, '@pro');
    expect(menu()?.textContent).toContain('Prone');
  });

  it('searches for a name with a space in it, and leaves a sentence alone', async () => {
    const { view } = await mount('', { refs: (q) => ['Magic Missile'].filter((n) => n.toLowerCase().startsWith(q.toLowerCase())).map((label) => ({ body: 'ref:spell/magic-missile', label })) });
    view.focus();
    await typeAtEnd(view, '@magic mi');
    expect(menu()?.textContent).toContain('Magic Missile');
    await typeAtEnd(view, 'nds think alike');
    expect(host.querySelector('.rte-menu')).toBeNull();
  });

  it('makes "DC 15" a token only where the prose reads tokens', async () => {
    /** Whether a space typed after "DC 15" is taken as the shorthand for a token. */
    const taken = async (props: Partial<RulesTextEditorProps>) => {
      const { view } = await mount('', props);
      await typeAtEnd(view, 'DC 15');
      const at = view.state.selection.from;
      let used: unknown;
      await act(() => {
        used = view.someProp('handleTextInput', (f) => f(view, at, at, ' ', () => view.state.tr.insertText(' ')));
      });
      return Boolean(used);
    };
    expect(await taken({ tokenText })).toBe(true);
    await act(() => render(null, host));
    expect(await taken({ tokenText: undefined })).toBe(false);
  });

  it('takes a chip out with its ×, and points a link somewhere else from its words', async () => {
    const { view, changes } = await mount('See {ref:condition/prone} and {ref:condition/stunned}.', { refs: () => [{ body: 'ref:condition/dazed', label: 'Dazed' }] });
    await act(() => (host.querySelectorAll('.rte-chip__remove')[1] as HTMLElement).click());
    expect(changes.at(-1)).toBe('See {ref:condition/prone} and .');
    await act(() => (host.querySelector('.rte-chip__words') as HTMLElement).click());
    const option = [...host.querySelectorAll<HTMLElement>('.rte-menu--chip [role="option"]')].find((o) => o.textContent === 'Dazed')!;
    await act(() => option.click());
    expect(textFrom(view.state.doc)).toBe('See {ref:condition/dazed} and .');
  });

  it('keeps the caret when the parent hands its values back late', async () => {
    const { view, changes } = await mount('Para one.');
    view.focus();
    await typeAtEnd(view, ' A');
    await typeAtEnd(view, 'B');
    const caret = view.state.selection.from;
    expect(changes).toEqual(['Para one. A', 'Para one. AB']);
    // The parent's state catches up one edit at a time, after the second edit is already in.
    for (const value of changes) {
      await act(() => {
        render(h(RulesTextEditor, { label: 'Text', value, onChange: () => undefined, viewRef: { current: null }, tokenText }), host);
      });
    }
    expect(textFrom(view.state.doc)).toBe('Para one. AB');
    expect(view.state.selection.from).toBe(caret);
  });

  it('replaces the text when the parent sets a value of its own', async () => {
    const { view } = await mount('Para one.');
    await act(() => {
      render(h(RulesTextEditor, { label: 'Text', value: 'Another text.', onChange: () => undefined, viewRef: { current: null }, tokenText }), host);
    });
    expect(textFrom(view.state.doc)).toBe('Another text.');
  });

  it('leaves text it only opened exactly as stored', async () => {
    const stored = '***Lead.*** Text with {pb} and {ref:glossary/speed}.\n\n- one\n- two';
    const { view, changes } = await mount(stored);
    expect(textFrom(view.state.doc)).toBe(stored);
    expect(changes).toEqual([]);
  });
});

describe('what leaving the editor and pasting into it do', () => {
  /** Focus to a button outside, then the wait the editor gives a press to finish. */
  const leave = () =>
    act(async () => {
      const outside = document.createElement('button');
      host.append(outside);
      outside.focus();
      await new Promise((done) => setTimeout(done, 5));
    });
  const paste = (view: EditorView, html: string) => act(() => void view.pasteHTML(html));

  it('settles the document when focus leaves, as a step Undo skips', async () => {
    const { view, changes } = await mount('');
    view.focus();
    await typeAtEnd(view, 'One ');
    await act(() => void view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })));
    expect(view.state.doc.childCount).toBe(2);
    await leave();
    expect(view.state.doc.childCount).toBe(1);
    expect(view.state.doc.textContent).toBe('One');
    expect(changes.at(-1)).toBe('One');
    await act(() => void view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true })));
    expect(view.state.doc.textContent).toBe('');
  });

  it('does nothing on Shift+Enter in a table cell', async () => {
    const { view } = await mount('| A |\n|---|\n| one |');
    await act(() => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.doc.content.size - 4))));
    const before = view.state.doc;
    await act(() => void view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true })));
    expect(view.state.doc.eq(before)).toBe(true);
  });

  it.each([
    ['b and i', '<p><b>Bold</b> and <i>slanted</i></p>', '**Bold** and *slanted*'],
    ['styles', '<p><span style="font-weight:700">Bold</span> and <span style="font-style:italic">slanted</span></p>', '**Bold** and *slanted*'],
    ['a b that is not bold', '<b style="font-weight:normal"><p>Plain.</p></b>', 'Plain.'],
    ['a cell of two paragraphs', '<table><tr><th>A</th></tr><tr><td><p>one</p><p>two</p></td></tr></table>', '| A |\n|---|\n| one two |'],
    ['lines a PDF wrapped', '<p>The target takes</p><p>a creature of its</p><p>choice.</p><p>Then it ends.</p>', 'The target takes a creature of its choice.\n\nThen it ends.'],
  ])('reads a paste of %s', async (_name, html, stored) => {
    const { view, changes } = await mount('');
    await paste(view, html);
    expect(changes.at(-1)).toBe(stored);
  });

  it('keeps the paragraphs of its own copy', async () => {
    const { view, changes } = await mount('');
    await paste(view, '<p data-pm-slice="1 1 []">One</p><p>Two</p>');
    expect(changes.at(-1)).toBe('One\n\nTwo');
  });
});

describe('the document helpers', () => {
  it('finds a menu trigger only at a line start or after a space', () => {
    const at = (text: string) => {
      const doc = docFrom(text);
      const state = EditorState.create({ doc, selection: TextSelection.create(doc, doc.content.size - 1) });
      return menuTrigger(state);
    };
    expect(at('/tab')).toMatchObject({ kind: 'slash', query: 'tab' });
    expect(at('See @pro')).toMatchObject({ kind: 'ref', query: 'pro' });
    expect(at('1/2')).toBeNull();
    expect(at('mail@home')).toBeNull();
  });

  it('knows a title from an ordinary bold paragraph, and finds the table under the caret', () => {
    const doc = docFrom('**Omens**\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n**Not a title**\n\nText.');
    expect(isCaption(doc.child(0), doc.child(1))).toBe(true);
    expect(isCaption(doc.child(2), doc.child(3))).toBe(false);
    const state = EditorState.create({ doc, selection: TextSelection.create(doc, 14) });
    expect(tableAt(state)?.node.type.name).toBe('table');
  });

  it('makes a blank table the validator accepts', () => {
    const doc = schema.nodes.doc!.create(null, [blankTable(3)]);
    expect(markdownViolations(textFrom(doc))).toEqual([]);
  });
});
