// The rules-text editor (docs/site/components.md#component-reference "Rules-text editor"): one editor for every prose field of
// the create forms. It reads and writes the markdown subset, so an author never types Markdown or token syntax. Text reads as the detail
// page renders it: tables as grids, lists as lists, tokens and refs as chips showing their values.
// Formatting appears where it is needed, never as a toolbar: on a selection, at `/` (blocks and
// tokens), at `@` (library refs), in a table, and as a faint hint on an empty line.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { baseKeymap, chainCommands, toggleMark } from 'prosemirror-commands';
import { history, redo, undo } from 'prosemirror-history';
import { InputRule, inputRules, undoInputRule, wrappingInputRule } from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import type { Node as PMNode } from 'prosemirror-model';
import { Fragment, Slice } from 'prosemirror-model';
import { liftListItem, sinkListItem, splitListItem, wrapInList } from 'prosemirror-schema-list';
import { EditorState, Plugin, TextSelection, type Transaction } from 'prosemirror-state';
import {
  addColumnAfter, addColumnBefore, addRowAfter, addRowBefore, deleteColumn, deleteRow, deleteTable, goToNextCell, tableEditing,
} from 'prosemirror-tables';
import { dieNode } from '#site/icons/die.ts';
import { Decoration, DecorationSet, EditorView, type NodeView } from 'prosemirror-view';
import { blankTable, docFrom, DICE, isCaption, menuTrigger, schema, tableAt, textFrom } from '#site/lib/create/rules-text-schema.ts';
import Button from './Button.tsx';
import Floating from './Floating.tsx';
import './shared.css';

/** A library entry the `@` menu can link. `body` is the ref token's inside, such as `ref:condition/prone`. */
export interface RefHit {
  body: string;
  label: string;
  /** What it is, as a short word: Condition, Spell. */
  kind?: string;
}

/** One item of the `/` menu that inserts a token. */
export interface TokenItem {
  id: string;
  label: string;
  hint?: string;
  /** The token's inside, without braces: `dc:con`. */
  body: string;
}

/** A phrase the `/` menu inserts as text. Each `‹slot›` in it is a field to fill: the first is selected on insert and Tab moves to the next. */
export interface SnippetItem {
  id: string;
  label: string;
  hint?: string;
  /** The markdown-subset text, with `‹slot›` placeholders. */
  text: string;
}

/** The mark of a slot to fill in a snippet's text. */
export const SLOT = /‹[^›\n]+›/;

/** Finds the rules names in one block of text (`lib/create/editor-support.ts`'s `mentionFinder`). */
export type MentionFinder = (text: string, seen: Set<string>) => { from: number; to: number; term: { name: string; body: string } }[];

export interface RulesTextEditorProps {
  label: string;
  /** The stored markdown-subset text. */
  value: string;
  onChange: (value: string) => void;
  /** The text a token shows (`DC 15`), or undefined when its body is not a valid token. The caller binds the ruleset and `derived`. */
  tokenText?: (body: string) => string | undefined;
  /** The `@` search over the library. */
  refs?: (query: string) => RefHit[];
  /** The name a ref shows as; its last path segment by default. */
  refLabel?: (body: string) => string | undefined;
  /** The tokens `/` offers. */
  tokens?: TokenItem[];
  /** Phrases `/` offers. */
  snippets?: SnippetItem[];
  /** Underlines the rules names a click links. */
  mentions?: MentionFinder;
  class?: string;
  /** Filled with the editor's view while it is mounted, for a form that moves focus into it and for tests. */
  viewRef?: { current: EditorView | null };
}

interface MenuItem {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
}

const HINT = 'Type / for blocks and values, @ to link';

const titleCase = (text: string) => text.replace(/-/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** The chip inside a token or ref atom. */
function chipView(node: PMNode, props: () => Pick<RulesTextEditorProps, 'tokenText' | 'refLabel'>, open: (dom: HTMLElement) => void): NodeView {
  const dom = document.createElement('span');
  const body = String(node.attrs.body);
  dom.contentEditable = 'false';
  dom.tabIndex = 0;
  dom.setAttribute('role', 'button');
  dom.title = `{${body}}`;
  if (node.type.name === 'ref') {
    dom.className = 'rte-chip chip chip--rule';
    dom.textContent = props().refLabel?.(body) ?? titleCase(body.split('/').pop() ?? body);
  } else {
    const text = props().tokenText?.(body);
    dom.className = `rte-chip chip chip--type${text === undefined && props().tokenText ? ' rte-chip--invalid' : ''}`;
    dom.textContent = text ?? `{${body}}`;
  }
  dom.addEventListener('click', () => open(dom));
  dom.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      open(dom);
    }
  });
  return { dom, ignoreMutation: () => true, stopEvent: (event) => event.type === 'keydown' || event.type === 'click' };
}

/** The next `‹slot›` at or after `from`, as a range of the document. */
export function nextSlot(doc: PMNode, from: number): { from: number; to: number } | null {
  let found: { from: number; to: number } | null = null;
  doc.descendants((node, pos) => {
    if (found || !node.isText) return !found;
    const re = new RegExp(SLOT.source, 'g');
    for (const m of (node.text ?? '').matchAll(re)) {
      const start = pos + m.index;
      if (start >= from) {
        found = { from: start, to: start + m[0].length };
        break;
      }
    }
    return !found;
  });
  return found;
}

function marksOn(state: EditorState, name: 'em' | 'strong'): boolean {
  const { from, to, empty } = state.selection;
  const type = schema.marks[name]!;
  return empty ? false : state.doc.rangeHasMark(from, to, type);
}

export default function RulesTextEditor({ label, value, onChange, tokenText, refs, refLabel, tokens = [], snippets = [], mentions, class: extra, viewRef }: RulesTextEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLSpanElement>(null);
  const view = useRef<EditorView | null>(null);
  // The texts the editor has sent and the parent has not yet handed back, oldest first: a value that comes back is an echo of one of them, however late.
  const pending = useRef<string[]>([]);
  const latest = useRef({ onChange, tokenText, refLabel, mentions });
  latest.current = { onChange, tokenText, refLabel, mentions };
  const [snap, setSnap] = useState<EditorState | null>(null);
  const [focused, setFocused] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [linking, setLinking] = useState<{ from: number; to: number; query: string } | null>(null);
  const [chip, setChip] = useState<{ pos: number; dom: HTMLElement } | null>(null);
  const [index, setIndex] = useState(0);
  const active = useRef<{ key: string; items: MenuItem[]; index: number } | null>(null);

  // The editor is made once; later prop changes reach it through refs and `setProps`.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const q = (name: string) => schema.nodes[name]!;
    const dcRule = new InputRule(/(^|\s)DC (\d{1,2}) $/, (state, match, start, end) => {
      const body = `dc=${match[2]}`;
      if (latest.current.tokenText && latest.current.tokenText(body) === undefined) return null;
      return state.tr.replaceWith(start + (match[1] ?? '').length, end, [q('token').create({ body }), schema.text(' ')]);
    });
    const plugins: Plugin[] = [
      inputRules({
        rules: [
          wrappingInputRule(/^\s*[-*]\s$/, q('bullet_list')),
          wrappingInputRule(/^(\d+)\.\s$/, q('ordered_list'), (match) => ({ order: Number(match[1]) })),
          dcRule,
        ],
      }),
      keymap({
        Backspace: undoInputRule,
        Enter: splitListItem(q('list_item')),
        Tab: chainCommands(
          (state, dispatch) => {
            const next = nextSlot(state.doc, state.selection.to);
            if (!next) return false;
            dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, next.from, next.to)).scrollIntoView());
            return true;
          },
          goToNextCell(1),
          sinkListItem(q('list_item')),
        ),
        'Shift-Tab': chainCommands(goToNextCell(-1), liftListItem(q('list_item'))),
        'Shift-Enter': (state, dispatch) => {
          dispatch?.(state.tr.replaceSelectionWith(q('hard_break').create({ soft: false })).scrollIntoView());
          return true;
        },
        'Mod-b': toggleMark(schema.marks.strong!),
        'Mod-i': toggleMark(schema.marks.em!),
        'Mod-z': undo,
        'Mod-y': redo,
        'Shift-Mod-z': redo,
      }),
      keymap(baseKeymap),
      history(),
      tableEditing(),
      new Plugin({
        props: {
          decorations(state) {
            const decorations: Decoration[] = [];
            state.doc.descendants((node, pos, parent, i) => {
              if (isCaption(node, parent?.maybeChild(i + 1))) decorations.push(Decoration.node(pos, pos + node.nodeSize, { class: 'rte-caption' }));
            });
            const find = latest.current.mentions;
            if (find) {
              // A first-mention term already linked in the field counts as seen.
              const seen = new Set<string>();
              state.doc.descendants((node) => {
                if (node.type.name === 'ref') seen.add(String(node.attrs.body));
              });
              state.doc.descendants((node, pos) => {
                if (!node.isTextblock) return true;
                const text = node.textBetween(0, node.content.size, undefined, '\uFFFC');
                for (const m of find(text, seen)) {
                  const from = pos + 1 + m.from;
                  decorations.push(
                    Decoration.inline(from, pos + 1 + m.to, { class: 'rte-mention', title: `Link ${m.term.name} to the library`, 'data-body': m.term.body, 'data-from': String(from), 'data-to': String(pos + 1 + m.to) }),
                  );
                }
                return false;
              });
            }
            const { $from, empty } = state.selection;
            if (empty && $from.parent.type.name === 'paragraph' && $from.parent.content.size === 0 && $from.depth <= 3 && !['table_cell', 'table_header'].includes($from.node(Math.max(0, $from.depth - 1)).type.name)) {
              decorations.push(Decoration.node($from.before(), $from.after(), { class: 'rte-empty', 'data-hint': HINT }));
            }
            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
    const nodeViews = {
      token: (node: PMNode, _v: EditorView, getPos: () => number | undefined) => chipView(node, () => latest.current, (dom) => setChip({ pos: getPos() ?? 0, dom })),
      ref: (node: PMNode, _v: EditorView, getPos: () => number | undefined) => chipView(node, () => latest.current, (dom) => setChip({ pos: getPos() ?? 0, dom })),
    };
    const state = EditorState.create({ doc: docFrom(value), plugins });
    const editor = new EditorView(el, {
      state,
      nodeViews,
      attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': label, class: 'rte__content rules-text' },
      handleKeyDown: (_v, event) => {
        const menu = active.current;
        if (!menu || menu.items.length === 0) return false;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          const step = event.key === 'ArrowDown' ? 1 : -1;
          setIndex((menu.index + step + menu.items.length) % menu.items.length);
          return true;
        }
        if (event.key === 'Enter' || event.key === 'Tab') {
          menu.items[menu.index]?.run();
          return true;
        }
        if (event.key === 'Escape') {
          setDismissed(menuTrigger(editor.state)?.from ?? -1);
          setLinking(null);
          return true;
        }
        return false;
      },
      handleDOMEvents: {
        focus: () => (setFocused(true), false),
        blur: () => (setFocused(false), false),
        mousedown: () => (setDragging(true), false),
        click: (v, event) => {
          const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('.rte-mention');
          if (!target) return false;
          const from = Number(target.dataset.from);
          const to = Number(target.dataset.to);
          v.dispatch(v.state.tr.replaceWith(from, to, schema.nodes.ref!.create({ body: target.dataset.body })).scrollIntoView());
          return true;
        },
      },
      dispatchTransaction(tr: Transaction) {
        const next = editor.state.apply(tr);
        editor.updateState(next);
        setSnap(next);
        if (tr.docChanged) {
          const text = textFrom(next.doc);
          pending.current.push(text);
          latest.current.onChange(text);
        }
      },
    });
    view.current = editor;
    if (viewRef) viewRef.current = editor;
    setSnap(editor.state);
    const release = () => setDragging(false);
    document.addEventListener('mouseup', release);
    return () => {
      document.removeEventListener('mouseup', release);
      editor.destroy();
      view.current = null;
      if (viewRef) viewRef.current = null;
    };
    // Made once: the label and the later props are read through refs and effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A value changed from outside replaces the document; the editor's own output coming back is ignored.
  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    const echo = pending.current.indexOf(value);
    if (echo !== -1) {
      pending.current.splice(0, echo + 1);
      return;
    }
    if (value === textFrom(editor.state.doc)) return;
    pending.current = [];
    editor.updateState(EditorState.create({ doc: docFrom(value), plugins: editor.state.plugins }));
    setSnap(editor.state);
  }, [value]);

  // Chips redraw when the values they show change.
  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    const open = (node: PMNode, getPos: () => number | undefined) => chipView(node, () => latest.current, (dom) => setChip({ pos: getPos() ?? 0, dom }));
    editor.setProps({ nodeViews: { token: (node, _v, getPos) => open(node, getPos), ref: (node, _v, getPos) => open(node, getPos) } });
  }, [tokenText, refLabel]);

  useEffect(() => view.current?.dom.setAttribute('aria-label', label), [label]);

  // The on-screen keyboard shrinks the visual viewport: the caret's line scrolls back into view above it.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv || !focused) return;
    const keep = () => view.current?.dispatch(view.current.state.tr.scrollIntoView());
    vv.addEventListener('resize', keep);
    return () => vv.removeEventListener('resize', keep);
  }, [focused]);

  const editor = view.current;
  const state = snap;

  // What is open, and where. One surface at a time: a trigger menu, the chip editor, the table tools, or the selection menu.
  const trigger = state && focused ? menuTrigger(state) : null;
  const triggerOpen = trigger && dismissed !== trigger.from ? trigger : null;
  const link = state && linking && state.selection.from === linking.from && state.selection.to === linking.to ? linking : null;
  const table = state && editor ? tableAt(state) : null;
  const selecting = state && focused && !dragging && !state.selection.empty && state.selection instanceof TextSelection;

  const insertNode = (node: PMNode, from: number, to: number) => {
    if (!editor) return;
    const tr = editor.state.tr.replaceWith(from, to, node);
    editor.dispatch(tr.scrollIntoView());
    editor.focus();
  };

  const refItems = (query: string, from: number, to: number): MenuItem[] =>
    (refs?.(query) ?? []).map((hit) => ({
      id: hit.body,
      label: hit.label,
      hint: hit.kind,
      run: () => {
        insertNode(schema.nodes.ref!.create({ body: hit.body }), from, to);
        setLinking(null);
      },
    }));

  const slashItems = (query: string, from: number, to: number): MenuItem[] => {
    if (!editor) return [];
    const clear = () => editor.state.tr.delete(from, to);
    const block = (id: string, text: string, hint: string, run: (tr: Transaction) => void): MenuItem => ({
      id,
      label: text,
      hint,
      run: () => {
        const tr = clear();
        run(tr);
        editor.dispatch(tr.scrollIntoView());
        editor.focus();
      },
    });
    const list = (id: string, text: string, hint: string, type: 'bullet_list' | 'ordered_list'): MenuItem => ({
      id,
      label: text,
      hint,
      run: () => {
        editor.dispatch(clear());
        wrapInList(schema.nodes[type]!)(editor.state, editor.dispatch);
        editor.focus();
      },
    });
    const items: MenuItem[] = [
      list('bullets', 'Bulleted list', 'One item per line', 'bullet_list'),
      list('numbers', 'Numbered list', 'Steps in order', 'ordered_list'),
      block('table', 'Table', 'A grid with a header row', (tr) => {
        const here = tr.doc.resolve(from);
        const empty = here.parent.content.size === 0;
        const at = empty ? here.before() : here.after();
        tr.replaceWith(at, empty ? here.after() : at, blankTable());
        tr.setSelection(TextSelection.near(tr.doc.resolve(at + 3)));
      }),
      block('run-in', 'Run-in heading', 'A bold-italic lead: Heading.', (tr) => {
        const lead = schema.text('Heading.', [schema.marks.em!.create(), schema.marks.strong!.create()]);
        tr.insert(from, lead);
        tr.setSelection(TextSelection.create(tr.doc, from, from + 'Heading.'.length));
      }),
      ...snippets.map((snippet) => ({
        id: `snippet-${snippet.id}`,
        label: snippet.label,
        hint: snippet.hint ?? 'Skeleton',
        run: () => {
          const content = docFrom(snippet.text).content;
          // A single paragraph goes in as its inline content, so the phrase lands where the caret is.
          const inline = content.childCount === 1 && content.firstChild!.type.name === 'paragraph' ? content.firstChild!.content : content;
          const tr = clear().replace(from, from, new Slice(Fragment.from(inline), 0, 0));
          const slot = nextSlot(tr.doc, from);
          if (slot) tr.setSelection(TextSelection.create(tr.doc, slot.from, slot.to));
          editor.dispatch(tr.scrollIntoView());
          editor.focus();
        },
      })),
      ...tokens.map((token) => ({
        id: token.id,
        label: token.label,
        hint: token.hint ?? tokenText?.(token.body) ?? `{${token.body}}`,
        run: () => {
          insertNode(schema.nodes.token!.create({ body: token.body }), from, to);
        },
      })),
    ];
    const needle = query.toLowerCase();
    return items.filter((item) => `${item.label} ${item.hint ?? ''}`.toLowerCase().includes(needle));
  };

  let menu: { key: string; title: string; items: MenuItem[] } | null = null;
  if (editor && state) {
    if (triggerOpen?.kind === 'slash') menu = { key: `slash-${triggerOpen.from}`, title: 'Insert', items: slashItems(triggerOpen.query, triggerOpen.from, triggerOpen.to) };
    else if (triggerOpen?.kind === 'ref') menu = { key: `ref-${triggerOpen.from}`, title: 'Link to the library', items: refItems(triggerOpen.query, triggerOpen.from, triggerOpen.to) };
    else if (link) menu = { key: `link-${link.from}`, title: 'Link to the library', items: refItems(link.query, link.from, link.to) };
  }
  const menuKey = menu?.key ?? null;
  useEffect(() => setIndex(0), [menuKey, menu?.items.length]);
  active.current = menu ? { key: menu.key, items: menu.items, index: Math.min(index, Math.max(0, menu.items.length - 1)) } : null;

  // Where the open surface hangs: the caret or the chip.
  let place: { top: number; left: number; width: number; height: number } | null = null;
  const box = wrap.current?.getBoundingClientRect();
  if (box && editor && state) {
    const rel = (r: { top: number; left: number; width: number; height: number }) => ({ top: r.top - box.top, left: r.left - box.left, width: r.width, height: r.height });
    try {
      if (chip) place = rel(chip.dom.getBoundingClientRect());
      else if (menu && (triggerOpen || link)) {
        const c = editor.coordsAtPos((triggerOpen ?? link)!.from);
        place = rel({ top: c.top, left: c.left, width: 1, height: c.bottom - c.top });
      } else if (selecting) {
        const c = editor.coordsAtPos(state.selection.from);
        place = rel({ top: c.top, left: c.left, width: 1, height: c.bottom - c.top });
      }
    } catch {
      place = null;
    }
  }
  const run = (command: (state: EditorState, dispatch?: (tr: Transaction) => void) => boolean) => {
    if (!editor) return;
    command(editor.state, editor.dispatch);
    editor.focus();
  };
  const keep = (event: Event) => event.preventDefault();

  const runIn = () => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    const on = marksOn(editor.state, 'em') && marksOn(editor.state, 'strong');
    const tr = editor.state.tr;
    for (const name of ['em', 'strong'] as const) {
      if (on) tr.removeMark(from, to, schema.marks[name]!);
      else tr.addMark(from, to, schema.marks[name]!.create());
    }
    editor.dispatch(tr);
    editor.focus();
  };

  const caption = () => {
    if (!editor || !table) return;
    const { doc, tr } = editor.state;
    const before = doc.resolve(table.pos).nodeBefore;
    if (isCaption(before, table.node)) {
      editor.dispatch(tr.delete(table.pos - before!.nodeSize, table.pos));
    } else {
      const title = schema.nodes.paragraph!.create(null, schema.text('Table title', [schema.marks.strong!.create()]));
      tr.insert(table.pos, title);
      tr.setSelection(TextSelection.create(tr.doc, table.pos + 1, table.pos + 1 + 'Table title'.length));
      editor.dispatch(tr);
    }
    editor.focus();
  };

  const setDie = (die: string) => {
    if (!editor || !table) return;
    const header = table.node.child(0).child(0);
    const start = table.pos + 1 + 1;
    const tr = editor.state.tr.replaceWith(start + 1, start + header.nodeSize - 1, schema.nodes.paragraph!.create(null, schema.text(die)));
    editor.dispatch(tr);
    editor.focus();
  };

  const closeChip = () => setChip(null);
  const chipNode = chip && state ? state.doc.nodeAt(chip.pos) : null;
  const [draft, setDraft] = useState('');
  useEffect(() => {
    if (chipNode) setDraft(String(chipNode.attrs.body));
  }, [chip?.pos, chipNode?.attrs.body]);
  const draftText = useMemo(() => tokenText?.(draft), [draft, tokenText]);

  const caret = place;
  return (
    <div class={['rte', extra].filter(Boolean).join(' ')} ref={wrap}>
      <span class="rte__label" aria-hidden="true">
        {label}
      </span>
      <div class="rte__box" ref={host} data-empty={state?.doc.textContent === '' && state.doc.childCount === 1 ? 'true' : undefined} />
      <span
        ref={anchor}
        class="rte__anchor"
        aria-hidden="true"
        style={caret ? { top: `${caret.top}px`, left: `${caret.left}px`, width: `${Math.max(1, caret.width)}px`, height: `${caret.height}px` } : { display: 'none' }}
      />
      {caret && menu && !chip && (
        <Floating key={menu.key} anchor={anchor} open label={menu.title} trigger="click" placement="auto" focus={false} class="rte-menu" onClose={() => (setDismissed(triggerOpen?.from ?? -1), setLinking(null))}>
          <p class="rte-menu__title">{menu.title}</p>
          {menu.items.length === 0 ? (
            <p class="rte-menu__empty">{menu.key.startsWith('slash') ? 'Nothing matches.' : refs ? 'No library entry matches.' : 'Search is not available here.'}</p>
          ) : (
            <ul class="rte-menu__list" role="listbox" aria-label={menu.title}>
              {menu.items.map((item, i) => (
                <li key={item.id} role="option" aria-selected={i === active.current?.index}>
                  <button type="button" class="rte-menu__item" data-active={i === active.current?.index ? 'true' : undefined} onMouseDown={keep} onClick={item.run}>
                    <span>{item.label}</span>
                    {item.hint && <span class="rte-menu__hint">{item.hint}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Floating>
      )}
      {caret && !menu && !chip && selecting && (
        <Floating key={`sel-${state!.selection.from}`} anchor={anchor} open label="Format" trigger="click" placement="auto" focus={false} class="rte-menu rte-menu--bar" onClose={() => undefined}>
          <div class="rte-bar" role="toolbar" aria-label="Format">
            <Button variant="ghost" aria-pressed={marksOn(state!, 'strong')} onMouseDown={keep} onClick={() => run(toggleMark(schema.marks.strong!))}>
              <strong>Bold</strong>
            </Button>
            <Button variant="ghost" aria-pressed={marksOn(state!, 'em')} onMouseDown={keep} onClick={() => run(toggleMark(schema.marks.em!))}>
              <em>Italic</em>
            </Button>
            <Button variant="ghost" aria-pressed={marksOn(state!, 'em') && marksOn(state!, 'strong')} onMouseDown={keep} onClick={runIn}>
              Run-in heading
            </Button>
            {refs && (
              <Button variant="ghost" onMouseDown={keep} onClick={() => setLinking({ from: state!.selection.from, to: state!.selection.to, query: state!.doc.textBetween(state!.selection.from, state!.selection.to, ' ') })}>
                Link
              </Button>
            )}
          </div>
        </Floating>
      )}
      {table && focused && !menu && !chip && (
        <div class="rte-tools" role="toolbar" aria-label="Table">
          <span class="rte-tools__group" role="group" aria-label="Rows">
            <Button variant="ghost" onMouseDown={keep} onClick={() => run(addRowBefore)}>Row above</Button>
            <Button variant="ghost" onMouseDown={keep} onClick={() => run(addRowAfter)}>Row below</Button>
            <Button variant="ghost" onMouseDown={keep} onClick={() => run(deleteRow)}>Delete row</Button>
          </span>
          <span class="rte-tools__group" role="group" aria-label="Columns">
            <Button variant="ghost" onMouseDown={keep} onClick={() => run(addColumnBefore)}>Column left</Button>
            <Button variant="ghost" onMouseDown={keep} onClick={() => run(addColumnAfter)}>Column right</Button>
            <Button variant="ghost" onMouseDown={keep} onClick={() => run(deleteColumn)}>Delete column</Button>
          </span>
          <span class="rte-tools__group" role="group" aria-label="Roll die">
            {DICE.map((die) => (
              <Button key={die} variant="ghost" label={die.toUpperCase()} aria-pressed={table.node.child(0).child(0).textContent === die} onMouseDown={keep} onClick={() => setDie(die)}>
                {dieNode({ die, label: die.toUpperCase() })}
              </Button>
            ))}
          </span>
          <span class="rte-tools__group" role="group" aria-label="Table">
            <Button variant="ghost" onMouseDown={keep} onClick={caption}>{isCaption(state!.doc.resolve(table.pos).nodeBefore, table.node) ? 'Remove title' : 'Add title'}</Button>
            <Button variant="ghost" onMouseDown={keep} onClick={() => run(deleteTable)}>Delete table</Button>
          </span>
        </div>
      )}
      {caret && chip && chipNode && (
        <Floating key={`chip-${chip.pos}`} anchor={anchor} open label={chipNode.type.name === 'ref' ? 'Link' : 'Value'} trigger="click" class="rte-menu rte-menu--chip" onClose={closeChip}>
          {chipNode.type.name === 'token' ? (
            <label class="rte-chip-edit">
              <span class="rte-menu__title">Value</span>
              <input
                type="text"
                value={draft}
                aria-invalid={tokenText && draftText === undefined ? 'true' : undefined}
                onInput={(event) => setDraft(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && editor && (!tokenText || draftText !== undefined)) {
                    editor.dispatch(editor.state.tr.setNodeMarkup(chip.pos, undefined, { body: draft }));
                    closeChip();
                    editor.focus();
                  }
                }}
              />
              <span class="rte-menu__hint">{tokenText ? (draftText ?? 'Not a value the ruleset reads.') : `{${draft}}`}</span>
            </label>
          ) : (
            <p class="rte-menu__hint">{`{${String(chipNode.attrs.body)}}`}</p>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              if (!editor) return;
              editor.dispatch(editor.state.tr.delete(chip.pos, chip.pos + 1));
              closeChip();
              editor.focus();
            }}
          >
            Remove
          </Button>
        </Floating>
      )}
    </div>
  );
}
