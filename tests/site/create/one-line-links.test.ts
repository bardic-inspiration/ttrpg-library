// @vitest-environment happy-dom
// A one-line text that can hold a link (docs/site/create.md#the-editor-in-the-forms): a casting trigger and a starting
// equipment line written as text.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { afterEach, describe, expect, it } from 'vitest';
import RulesTextEditor, { type RulesTextEditorProps } from '#site/components/shared/RulesTextEditor.tsx';
import { parseLine, serialize } from '#site/lib/create/markdown-subset.ts';
import { read, RULESET } from './helpers.ts';

const flush = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

/** Every casting trigger and starting equipment line written as text in the library. */
function lines(): string[] {
  const out: string[] = [];
  for (const type of ['spell', 'class', 'background']) {
    const dir = join('content', RULESET, type);
    for (const file of readdirSync(join(import.meta.dirname, '../../..', dir))) {
      const stats = (read(dir, file) as { stats: { castingTime?: { trigger?: string }; equipment?: { items?: unknown[] }[] } }).stats;
      if (stats.castingTime?.trigger) out.push(stats.castingTime.trigger);
      for (const option of stats.equipment ?? []) out.push(...(option.items ?? []).filter((item): item is string => typeof item === 'string'));
    }
  }
  return out;
}

let host: HTMLDivElement | undefined;
afterEach(() => {
  if (host) {
    render(null, host);
    host.remove();
    host = undefined;
  }
});

async function mount(value: string, props: Partial<RulesTextEditorProps> = {}) {
  host = document.createElement('div');
  document.body.appendChild(host);
  const changes: string[] = [];
  const viewRef: { current: EditorView | null } = { current: null };
  await act(() => render(h(RulesTextEditor, { label: 'Trigger', line: true, value, viewRef, onChange: (next) => changes.push(next), ...props }), host!));
  await flush();
  return { view: viewRef.current!, changes, root: host };
}

const atEnd = (view: EditorView) => view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
const press = (view: EditorView, key: string, init: KeyboardEventInit = {}) => view.dom.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));

describe('a one-line text with links', () => {
  it('reads and writes every such line in the library unchanged', () => {
    const found = lines();
    expect(found.some((line) => line.includes('{ref:'))).toBe(true);
    for (const line of found) expect(serialize(parseLine(line))).toBe(line);
  });

  it('keeps what would start a block as text', () => {
    for (const line of ['1. Arrows', '- Rope', '# 3']) {
      const doc = parseLine(line);
      expect(doc.content).toEqual([{ type: 'paragraph', content: [{ type: 'text', text: line }] }]);
      expect(parseLine(serialize(doc))).toEqual(doc);
    }
  });

  it('shows a link by its name, and Enter and Shift+Enter leave the line whole', async () => {
    const { view, changes, root } = await mount('when hit by an {ref:glossary/unarmed-strike}', { refLabel: () => 'Unarmed Strike' });
    expect(root.querySelector('.rte-chip__words')?.textContent).toBe('Unarmed Strike');
    expect(root.textContent).not.toContain('{ref:');
    await act(() => {
      atEnd(view);
      press(view, 'Enter');
      press(view, 'Enter', { shiftKey: true });
    });
    expect(view.state.doc.childCount).toBe(1);
    expect(changes).toEqual([]);
  });

  it('offers only links at /', async () => {
    const { view, changes, root } = await mount('', { refs: () => [{ body: 'ref:spell/shield', label: 'Shield' }], snippets: [{ id: 'x', label: 'Shield phrase', text: 'x' }] });
    view.focus();
    await act(() => {
      atEnd(view);
      view.dispatch(view.state.tr.insertText('/sh'));
    });
    await flush();
    const offered = [...root.querySelectorAll<HTMLElement>('.rte-menu [role="option"]')];
    expect(offered.map((option) => option.textContent)).toEqual(['Shield']);
    await act(() => offered[0]!.click());
    expect(changes.at(-1)).toBe('{ref:spell/shield}');
  });

  it('joins pasted lines into one', async () => {
    const { view, changes } = await mount('');
    view.focus();
    await act(() => {
      view.pasteText('20 Arrows\n\n- a Quiver\nand Rope');
    });
    expect(view.state.doc.childCount).toBe(1);
    expect(view.state.doc.firstChild!.type.name).toBe('paragraph');
    expect(changes.at(-1)).toBe('20 Arrows - a Quiver and Rope');
  });
});
