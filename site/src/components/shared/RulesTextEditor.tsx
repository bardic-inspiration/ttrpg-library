// The rules-text editor (docs/site/components.md#component-reference "Rules-text editor"): one editor for every prose field of
// the create forms. It reads and writes the markdown subset, so an author never types Markdown or token syntax. Text reads as the detail
// page renders it: tables as grids, lists as lists, tokens and refs as chips showing their values, and a slot (docs/site/create.md#slots)
// as a chip that asks for one.
// Formatting appears where it is needed, never as a toolbar: on a selection, at `/` (blocks and
// tokens), at `@` (library refs), in a table, and as a faint hint on an empty line.
import type { ComponentChildren } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { baseKeymap, chainCommands, toggleMark } from 'prosemirror-commands';
import { history, redo, undo } from 'prosemirror-history';
import { InputRule, inputRules, undoInputRule, wrappingInputRule } from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import type { Mark, Node as PMNode } from 'prosemirror-model';
import { Fragment, Slice } from 'prosemirror-model';
import { liftListItem, sinkListItem, splitListItem, wrapInList } from 'prosemirror-schema-list';
import { EditorState, NodeSelection, Plugin, TextSelection, type Transaction } from 'prosemirror-state';
import {
  addColumnAfter, addColumnBefore, addRowAfter, addRowBefore, deleteColumn, deleteRow, deleteTable, goToNextCell, tableEditing,
} from 'prosemirror-tables';
import { dieNode } from '#site/icons/die.ts';
import { Decoration, DecorationSet, EditorView, type NodeView } from 'prosemirror-view';
import { parseSlot, slotBody, slotLabel, type Slot, type SlotKind } from '#lib/slots.ts';
import {
  ATOMS, blankTable, docFrom, DICE, inlineFrom, isCaption, joinCells, joinLine, joinWrapped, lineFrom, menuTrigger, nextSlot, removeTable, schema, settleStep,
  slotsIn, startsAWord, surfaces, surfacesPlugin, tableAt, textFrom, type MenuTrigger, type SurfaceChange,
} from '#site/lib/create/rules-text-schema.ts';
import { rankItems } from '#site/lib/create/skeletons.ts';
import Button from './Button.tsx';
import { OptionList, PickList } from './Combobox.tsx';
import Floating from './Floating.tsx';
import './shared.css';
import { refName } from '#site/lib/create/ref-name.ts';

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
  /** Other words a search finds it by. */
  keywords?: readonly string[];
  /** The token's inside, without braces: `dc:con`. */
  body: string;
  /** A slot it goes in as, so its form words it, where the field has one. */
  opens?: Slot;
  /** Listed before what a search matches as well as it. */
  lead?: boolean;
}

/** Text the `/` menu inserts. Each slot in it is a chip to fill: the first opens on insert, and filling one opens the next. */
export interface SnippetItem {
  id: string;
  label: string;
  hint?: string;
  /** Other words a search finds it by. */
  keywords?: readonly string[];
  /** Offered before the blocks: the field's own phrase. */
  first?: boolean;
  /** A line a search shows under what it finds, not an item to pick: its `keywords` are what calls it up. */
  note?: boolean;
  /** The markdown-subset text, with `{slot:<kind>:<label>}`s. */
  text: string;
}

/** Finds the rules names in one block of text (`lib/create/editor-support.ts`'s `mentionFinder`). */
export type MentionFinder = (text: string, seen: Set<string>) => { from: number; to: number; term: { name: string; body: string } }[];

/** Values written as plain words, which the editor marks; pressing one opens its control on it. */
export interface TextValues {
  /** The values in one block of stored text, its links and tokens as written, each with the kind of control it opens. */
  find: (text: string) => { from: number; to: number; kind: SlotKind }[];
  /** The control on the words as written; `replace` puts new words in their place, and `keep` holds them until it closes. */
  editor: (words: string, kind: SlotKind, replace: (text: string) => void, keep: (text: string) => void) => ComponentChildren;
}

export interface RulesTextEditorProps {
  label: string;
  /** The label is only the editor's accessible name: what's around it names the field on the page. */
  hideLabel?: boolean;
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
  /** Phrases and slots `/` offers. */
  snippets?: SnippetItem[];
  /** What a slot's chip opens; `fill` puts stored text in its place. Nothing for a slot that is typed over in place. */
  slotEditor?: (slot: Slot, fill: (text: string) => void) => ComponentChildren;
  /**
   * What a token's or a link's chip opens, and its title. A token with none has nothing to edit, so its chip only goes; a link with
   * none opens the search.
   */
  chipEditor?: (body: string, replace: (text: string) => void, keep: (text: string) => void) => { title: string; control: ComponentChildren } | null;
  /** The token a phrase typed in full stands for, "7 (2d6) Fire damage". */
  typedToken?: (phrase: string) => string | undefined;
  values?: TextValues;
  /** A short text on one line, holding links only: `/` offers them, and Enter does nothing. */
  line?: boolean;
  /** What an empty editor says in place of the hint on `/` and `@`. */
  placeholder?: string;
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
  keywords?: readonly string[];
  run: () => void;
}

/** What the panel on a value in words is headed. */
const VALUE_TITLES: Partial<Record<SlotKind, string>> = { area: 'Area', damage: 'Damage', dice: 'Dice' };

const HINT = 'Type / for blocks and values, @ to link';
const LINE_HINT = 'Type / or @ to link';

/** The blocks `/` offers in every field, above its phrases and values. */
const BLOCKS = { bullets: 'Bulleted list', numbers: 'Numbered list', table: 'Table', runIn: 'Run-in heading' };

/** A panel's first control of any kind. */
const CONTROL = 'input, select, textarea, button, [role=spinbutton]';

/** The open chip and the closed menus change with no edit of their own. */
const change = (state: EditorState, value: SurfaceChange) => state.tr.setMeta(surfaces, value);

/** An atom between `from` and `to` as it is stored. */
const written = (node: PMNode): string => (ATOMS.has(node.type.name) ? `{${String(node.attrs.body)}}` : '\uFFFC');
const storedBetween = (doc: PMNode, from: number, to: number): string => doc.textBetween(from, to, undefined, written);

/** One block's text as it is stored, and the position in the document at each of its offsets. */
function storedBlock(node: PMNode, start: number): { text: string; at: (number | undefined)[] } {
  let text = '';
  const at: (number | undefined)[] = [];
  node.forEach((child, offset) => {
    const pos = start + offset;
    const words = child.isText ? child.text! : written(child);
    // Nothing starts or ends inside an atom.
    for (let i = 0; i < words.length; i++) at.push(child.isText || i === 0 ? pos + i : undefined);
    text += words;
  });
  at.push(start + node.content.size);
  return { text, at };
}

/** The values in words of the block that starts at `start`, as positions in the document. */
function valuesIn(node: PMNode, start: number, find: TextValues['find']): { from: number; to: number; kind: SlotKind }[] {
  const { text, at } = storedBlock(node, start);
  return find(text).flatMap((found) => {
    const from = at[found.from];
    const to = at[found.to];
    return from === undefined || to === undefined ? [] : [{ from, to, kind: found.kind }];
  });
}

/** The value in words the caret is inside. A table's header names its die, which the table's own buttons pick. */
function valueAtCaret(state: EditorState, find: TextValues['find'] | undefined): { from: number; to: number; kind: SlotKind } | undefined {
  const { $from, empty } = state.selection;
  if (!find || !empty || !$from.parent.isTextblock) return undefined;
  for (let depth = $from.depth; depth >= 0; depth--) if ($from.node(depth).type.name === 'table_header') return undefined;
  return valuesIn($from.parent, $from.start(), find).find((value) => value.from < $from.pos && $from.pos < value.to);
}

/** `content` in `marks`, on top of its own. */
const marked = (content: Fragment, marks: readonly Mark[]): Fragment => {
  const nodes: PMNode[] = [];
  content.forEach((node) => {
    nodes.push(node.isInline ? node.mark(marks.reduce((set, mark) => mark.addToSet(set), node.marks)) : node.copy(marked(node.content, marks)));
  });
  return Fragment.from(nodes);
};

/** The marks what is typed over `from` to `to` would take: those toggled on or off, else those of the text there. */
const marksAt = (state: EditorState, from: number, to: number): readonly Mark[] =>
  state.storedMarks ?? state.doc.resolve(from).marksAcross(state.doc.resolve(to)) ?? [];


interface ChipActions {
  props: () => Pick<RulesTextEditorProps, 'tokenText' | 'refLabel' | 'chipEditor'>;
  open: () => void;
  remove: () => void;
}

/** A chip: a token's value, a ref's name, or what a slot asks for, with an × that takes it out. */
function chipView(node: PMNode, { props, open, remove }: ChipActions): NodeView {
  const dom = document.createElement('span');
  const body = String(node.attrs.body);
  const kind = node.type.name;
  dom.contentEditable = 'false';
  dom.dataset.kind = kind;
  let text: string;
  if (kind === 'slot') {
    text = slotLabel(body);
    dom.className = 'rte-chip rte-chip--slot chip chip--type';
  } else if (kind === 'ref') {
    text = props().refLabel?.(body) ?? refName(body);
    dom.className = 'rte-chip chip chip--rule';
  } else {
    const value = props().tokenText?.(body);
    text = value ?? `{${body}}`;
    dom.className = `rte-chip chip chip--type${value === undefined && props().tokenText ? ' rte-chip--invalid' : ''}`;
  }
  const words = document.createElement('span');
  words.className = 'rte-chip__words';
  words.textContent = text;
  if (kind !== 'token' || props().chipEditor?.(body, () => undefined, () => undefined)) {
    words.tabIndex = -1;
    words.setAttribute('role', 'button');
    words.title = kind === 'slot' ? `Fill in: ${text}` : kind === 'ref' ? 'Change this link' : 'Change this value';
    words.addEventListener('click', open);
  }
  // Its × is drawn by the stylesheet, so the chip's text is its words alone.
  const cross = document.createElement('button');
  cross.type = 'button';
  cross.className = 'rte-chip__remove';
  cross.tabIndex = -1;
  cross.setAttribute('aria-label', `Remove ${text}`);
  cross.addEventListener('mousedown', (event) => event.preventDefault());
  cross.addEventListener('click', remove);
  dom.append(words, cross);
  return { dom, ignoreMutation: () => true, stopEvent: (event) => event.type === 'click' || (event.target as HTMLElement | null) === cross };
}

/** Lets go of the selected words, which closes the selection bar, and keeps the caret where they ended. */
function closeSelection(editor: EditorView): void {
  editor.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, editor.state.selection.to)));
  editor.focus();
}

function marksOn(state: EditorState, name: 'em' | 'strong'): boolean {
  const { from, to, empty } = state.selection;
  const type = schema.marks[name]!;
  return empty ? false : state.doc.rangeHasMark(from, to, type);
}

export default function RulesTextEditor({ label, value, onChange, tokenText, refs, refLabel, tokens = [], snippets = [], slotEditor, mentions, chipEditor, typedToken, values, line, placeholder, hideLabel, class: extra, viewRef }: RulesTextEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLSpanElement>(null);
  const id = useId();
  const view = useRef<EditorView | null>(null);
  // The texts the editor has sent and the parent has not yet handed back, oldest first: a value that comes back is an echo of one of them, however late.
  const pending = useRef<string[]>([]);
  const latest = useRef({ onChange, tokenText, refLabel, mentions, slotEditor, chipEditor, typedToken, values, placeholder });
  latest.current = { onChange, tokenText, refLabel, mentions, slotEditor, chipEditor, typedToken, values, placeholder };
  const [snap, setSnap] = useState<EditorState | null>(null);
  const [focused, setFocused] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [linking, setLinking] = useState<{ from: number; to: number; query: string } | null>(null);
  /** The value in words whose control is open, and the words it was opened on. */
  const [valued, setValued] = useState<{ from: number; to: number; kind: SlotKind; words: string } | null>(null);
  const valuedRef = useRef(valued);
  /** What the open value's form would write, kept when the panel is left; undefined until something in it changes. */
  const draft = useRef<string | undefined>(undefined);
  const keepDraft = (text: string) => (draft.current = text);
  const panel = useRef<HTMLDivElement>(null);
  /** Whether `/` or `@` has anything for what follows a word. */
  const matches = useRef<(kind: MenuTrigger['kind'], query: string) => boolean>(() => false);
  const [index, setIndex] = useState(0);
  const onBlur = useRef<() => void>(() => undefined);
  const active = useRef<{ key: string; from: number | undefined; items: MenuItem[]; index: number } | null>(null);

  const removeAt = (pos: number) => {
    const editor = view.current;
    if (!editor?.state.doc.nodeAt(pos)) return;
    editor.dispatch(editor.state.tr.delete(pos, pos + 1));
    editor.focus();
  };
  /** Selects the chip at `pos` and opens it. A slot with no editor of its own is typed over, so the text keeps focus. */
  const openAt = (pos: number) => {
    const editor = view.current;
    const node = editor?.state.doc.nodeAt(pos);
    if (!editor || !node) return;
    const slot = node.type.name === 'slot' ? parseSlot(String(node.attrs.body)) : undefined;
    const typedOver = node.type.name === 'slot' && !(slot && latest.current.slotEditor?.(slot, () => undefined));
    draft.current = undefined;
    // A token with no control of its own is selected, and nothing opens.
    const bare = node.type.name === 'token' && !latest.current.chipEditor?.(String(node.attrs.body), () => undefined, () => undefined);
    if (bare) return void editor.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)));
    editor.dispatch(change(editor.state, { chip: typedOver ? null : pos }).setSelection(NodeSelection.create(editor.state.doc, pos)).scrollIntoView());
    if (typedOver) editor.focus();
  };
  /** Closes the chip's panel, first writing what was changed in its form. */
  const closeChip = (write: boolean) => {
    const editor = view.current;
    const pos = editor ? surfaces.getState(editor.state)!.chip : null;
    if (!editor || pos === null) return;
    const node = editor.state.doc.nodeAt(pos);
    const text = draft.current;
    const tr = change(editor.state, { chip: null });
    draft.current = undefined;
    if (write && text !== undefined && node?.type.name === 'token') tr.replaceWith(pos, pos + 1, inlineFrom(text, node.marks));
    editor.dispatch(tr);
  };
  const close = useRef((write: boolean) => (closeChip(write), closeValue(write)));
  close.current = (write) => (closeChip(write), closeValue(write));
  const openSlot = useRef(openAt);
  openSlot.current = openAt;
  const chipViews = () => {
    const make = (node: PMNode, _view: EditorView, getPos: () => number | undefined) =>
      chipView(node, { props: () => latest.current, open: () => openSlot.current(getPos() ?? 0), remove: () => removeAt(getPos() ?? -1) });
    return { token: make, ref: make, slot: make };
  };
  /** Closes the control on a value in words, first writing what was changed in it, where the words still stand. */
  const closeValue = (write: boolean) => {
    const text = draft.current;
    const open = valuedRef.current;
    if (open) draft.current = undefined;
    const editor = view.current;
    if (write && open && editor && text !== undefined && text !== open.words && storedBetween(editor.state.doc, open.from, open.to) === open.words) {
      editor.dispatch(editor.state.tr.replaceWith(open.from, open.to, inlineFrom(text, marksAt(editor.state, open.from, open.to))));
    }
    setValued((valuedRef.current = null));
  };
  /** Puts new words where a value's were, in their marks. */
  const replaceWords = (from: number, to: number, text: string) => {
    const editor = view.current;
    if (!editor) return;
    const content = inlineFrom(text, marksAt(editor.state, from, to));
    const tr = editor.state.tr.replaceWith(from, to, content);
    draft.current = undefined;
    editor.dispatch(tr.setSelection(TextSelection.create(tr.doc, from + content.size)).scrollIntoView());
    setValued((valuedRef.current = null));
    editor.focus();
  };
  /** Puts stored text where the atom at `pos` was, in its marks. A filled slot leads to the next one. */
  const replaceAt = (pos: number, text: string) => {
    const editor = view.current;
    const node = editor?.state.doc.nodeAt(pos);
    if (!editor || !node) return;
    draft.current = undefined;
    const content = inlineFrom(text, node.marks);
    const tr = editor.state.tr.replaceWith(pos, pos + 1, content);
    const end = pos + content.size;
    const next = node.type.name === 'slot' ? nextSlot(tr.doc, end) : undefined;
    editor.dispatch(tr.setSelection(TextSelection.create(tr.doc, end)).setMeta(surfaces, { chip: null }).scrollIntoView());
    if (next !== undefined) return openAt(next);
    editor.focus();
  };

  // The editor is made once; later prop changes reach it through refs and `setProps`.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const read = line ? lineFrom : docFrom;
    const q = (name: string) => schema.nodes[name]!;
    const dcRule = new InputRule(/(^|\s)DC (\d{1,2}) $/, (state, match, start, end) => {
      const body = `dc=${match[2]}`;
      // Only prose that reads tokens takes one; elsewhere "DC 15" stays as typed.
      if (latest.current.tokenText?.(body) === undefined) return null;
      const from = start + (match[1] ?? '').length;
      const marks = marksAt(state, from, end);
      return state.tr.replaceWith(from, end, [q('token').create({ body }, undefined, marks), schema.text(' ', marks)]);
    });
    // A damage phrase typed in full becomes its value, once what ends it is typed.
    const damageRule = new InputRule(/(^|[^\d])(\d+ \(\d+d\d+(?: ?[+−-] ?\d+)?\) [A-Z][a-z]+ damage)([\s.,;:])$/, (state, match, start, end) => {
      const body = latest.current.typedToken?.(match[2]!);
      if (body === undefined) return null;
      const from = start + (match[1] ?? '').length;
      const marks = marksAt(state, from, end);
      return state.tr.replaceWith(from, end, [q('token').create({ body }, undefined, marks), schema.text(match[3]!, marks)]);
    });
    /** Opens the control on a value in words. */
    const openValue = (state: EditorState, { from, to, kind }: { from: number; to: number; kind: SlotKind }) => {
      draft.current = undefined;
      setValued((valuedRef.current = { from, to, kind, words: storedBetween(state.doc, from, to) }));
    };
    const plugins: Plugin[] = [
      surfacesPlugin(),
      // A letter or a digit typed against a value would read as part of it. A link's own "s" is its plural.
      new Plugin({
        props: {
          handleTextInput(v, from, to, text) {
            const before = v.state.doc.resolve(from).nodeBefore?.type.name;
            if (from !== to || (before !== 'token' && before !== 'slot') || !/^[\p{L}\p{N}]/u.test(text)) return false;
            v.dispatch(v.state.tr.insertText(` ${text}`, from, to).scrollIntoView());
            return true;
          },
        },
      }),
      // A line has no blocks to start and no values to write.
      ...(line
        ? [keymap({ Enter: (state) => !(state.selection instanceof NodeSelection), 'Shift-Enter': () => true })]
        : [
            inputRules({
              rules: [
                wrappingInputRule(/^\s*[-*]\s$/, q('bullet_list')),
                wrappingInputRule(/^(\d+)\.\s$/, q('ordered_list'), (match) => ({ order: Number(match[1]) })),
                dcRule,
                damageRule,
              ],
            }),
          ]),
      keymap({
        Backspace: chainCommands(undoInputRule, removeTable(-1)),
        Delete: removeTable(1),
        Enter: chainCommands((state, dispatch) => {
          // Enter on a chip the arrow keys reached opens it.
          if (!(state.selection instanceof NodeSelection) || !ATOMS.has(state.selection.node.type.name)) return false;
          if (dispatch) openSlot.current(state.selection.from);
          return true;
        }, (state, dispatch) => {
          // Enter inside a value in words opens it too; at either end it starts a paragraph, as after any word.
          const value = valueAtCaret(state, latest.current.values?.find);
          if (!value) return false;
          if (dispatch) openValue(state, value);
          return true;
        }, splitListItem(q('list_item'))),
        Tab: chainCommands(
          (state, dispatch) => {
            const next = nextSlot(state.doc, state.selection.to);
            if (next === undefined) return false;
            if (dispatch) openSlot.current(next);
            return true;
          },
          goToNextCell(1),
          sinkListItem(q('list_item')),
        ),
        'Shift-Tab': chainCommands(goToNextCell(-1), liftListItem(q('list_item'))),
        'Shift-Enter': (state, dispatch) => {
          // A cell is one line.
          if (/^table_(cell|header)$/.test(state.selection.$from.node(-1)?.type.name ?? '')) return true;
          dispatch?.(state.tr.replaceSelectionWith(q('hard_break').create({ soft: false })).scrollIntoView());
          return true;
        },
        // A browser moves no caret from a selected chip to the start of the text.
        'Mod-Home': (state, dispatch) => {
          if (!(state.selection instanceof NodeSelection)) return false;
          dispatch?.(change(state, { chip: null }).setSelection(TextSelection.atStart(state.doc)).scrollIntoView());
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
            const values = latest.current.values;
            if (values) {
              state.doc.descendants((node, pos) => {
                // A table's header names its die, which the table's own buttons pick.
                if (node.type.name === 'table_header') return false;
                if (!node.isTextblock) return true;
                for (const { from, to, kind } of valuesIn(node, pos + 1, values.find)) {
                  decorations.push(Decoration.inline(from, to, { class: 'rte-value', title: 'Change this value', 'data-value': kind, 'data-from': String(from), 'data-to': String(to) }));
                }
                return false;
              });
            }
            const { $from, empty } = state.selection;
            if (empty && $from.parent.type.name === 'paragraph' && $from.parent.content.size === 0 && $from.depth <= 3 && !['table_cell', 'table_header'].includes($from.node(Math.max(0, $from.depth - 1)).type.name)) {
              decorations.push(Decoration.node($from.before(), $from.after(), { class: 'rte-empty', 'data-hint': line ? (latest.current.placeholder ?? LINE_HINT) : HINT }));
            }
            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
    const state = EditorState.create({ doc: read(value), plugins });
    /** Whether the paste in hand was copied from an editor of this kind, which keeps its own paragraphs. */
    let ownPaste = false;
    const editor = new EditorView(el, {
      state,
      nodeViews: chipViews(),
      attributes: { role: 'textbox', 'aria-multiline': String(!line), 'aria-label': label, class: 'rte__content rules-text' },
      transformPastedHTML: (html) => {
        ownPaste = html.includes('data-pm-slice');
        return ownPaste || !/<t[dh][\s>]/i.test(html) ? html : joinCells(html);
      },
      transformPastedText: (text) => ((ownPaste = false), text),
      transformPasted: (slice) => (line ? joinLine(slice) : ownPaste ? slice : joinWrapped(slice)),
      handleKeyDown: (_v, event) => {
        const menu = active.current;
        // Escape closes the selection bar, and only it: the card around the text stays.
        const selected = editor.state.selection;
        if (event.key === 'Escape' && !menu && !selected.empty && selected instanceof TextSelection) {
          event.preventDefault();
          event.stopPropagation();
          closeSelection(editor);
          return true;
        }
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
          event.preventDefault();
          event.stopPropagation();
          if (menu.from !== undefined) editor.dispatch(change(editor.state, { dismiss: menu.from }));
          setLinking(null);
          return true;
        }
        return false;
      },
      handleDOMEvents: {
        focus: () => (setFocused(true), false),
        blur: () => (onBlur.current(), false),
        mousedown: () => (setDragging(true), false),
        click: (v, event) => {
          const value = (event.target as HTMLElement | null)?.closest<HTMLElement>('.rte-value');
          if (value && v.state.selection.empty) {
            openValue(v.state, { from: Number(value.dataset.from), to: Number(value.dataset.to), kind: value.dataset.value as SlotKind });
            return true;
          }
          const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('.rte-mention');
          if (!target) return false;
          const from = Number(target.dataset.from);
          const to = Number(target.dataset.to);
          v.dispatch(v.state.tr.replaceWith(from, to, schema.nodes.ref!.create({ body: target.dataset.body }, undefined, marksAt(v.state, from, to))).scrollIntoView());
          return true;
        },
      },
      dispatchTransaction(tr: Transaction) {
        const before = editor.state.doc;
        const next = editor.state.apply(tr);
        editor.updateState(next);
        setSnap(next);
        // An edit the stored text doesn't hold, such as a new blank line, sends nothing.
        const text = tr.docChanged ? textFrom(next.doc) : undefined;
        if (text !== undefined && text !== textFrom(before)) {
          pending.current.push(text);
          latest.current.onChange(text);
        }
      },
    });
    view.current = editor;
    if (viewRef) viewRef.current = editor;
    setSnap(editor.state);
    let pressed = false;
    const press = () => (pressed = true);
    const release = () => {
      pressed = false;
      setDragging(false);
    };
    // What a press took focus from, such as the table's buttons, stays until its click has landed.
    const blurred = () => {
      const gone = () => setTimeout(() => view.current === editor && setFocused(editor.hasFocus()));
      if (pressed) document.addEventListener('mouseup', gone, { once: true });
      else setFocused(false);
    };
    onBlur.current = blurred;
    document.addEventListener('mousedown', press, true);
    document.addEventListener('mouseup', release);
    // Focus gone from the editor and its panels leaves the document as it is stored. A press that took it there
    // finishes first, so nothing moves from under the pointer.
    const settleIfLeft = () =>
      setTimeout(() => {
        if (view.current !== editor || wrap.current?.contains(document.activeElement) || surfaces.getState(editor.state)!.chip !== null) return;
        const step = settleStep(editor.state);
        if (step) editor.dispatch(step);
      });
    const left = () => {
      if (pressed) document.addEventListener('mouseup', settleIfLeft, { once: true });
      else settleIfLeft();
    };
    const root = wrap.current;
    root?.addEventListener('focusout', left);
    return () => {
      root?.removeEventListener('focusout', left);
      document.removeEventListener('mouseup', settleIfLeft);
      document.removeEventListener('mousedown', press, true);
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
    editor.updateState(EditorState.create({ doc: (line ? lineFrom : docFrom)(value), plugins: editor.state.plugins }));
    setSnap(editor.state);
  }, [value]);

  // Chips redraw when the values they show change.
  useEffect(() => {
    view.current?.setProps({ nodeViews: chipViews() });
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
  const open = state ? surfaces.getState(state)! : null;
  const chip = open?.chip ?? null;
  matches.current = (kind, query) => startsAWord(query, line || kind === 'ref' ? (refs?.(query) ?? []).map((hit) => hit.label) : [...Object.values(BLOCKS), ...snippets.filter((s) => !s.note).map((s) => s.label), ...tokens.map((t) => t.label)]);
  const trigger = state && focused ? menuTrigger(state, matches.current) : null;
  const triggerOpen = trigger && !open!.dismissed.includes(trigger.from) ? trigger : null;
  const link = state && linking && state.selection.from === linking.from && state.selection.to === linking.to ? linking : null;
  const table = state && editor ? tableAt(state) : null;
  const selecting = state && focused && !dragging && !state.selection.empty && state.selection instanceof TextSelection;

  const insertNode = (node: PMNode, from: number, to: number) => {
    if (!editor) return;
    const tr = editor.state.tr.replaceWith(from, to, node.mark(marksAt(editor.state, from, to)));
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
    const phrase = (snippet: SnippetItem): MenuItem => ({
      id: `snippet-${snippet.id}`,
      label: snippet.label,
      ...(snippet.hint && { hint: snippet.hint }),
      ...(snippet.keywords && { keywords: snippet.keywords }),
      run: () => {
        const content = docFrom(snippet.text).content;
        // A single paragraph goes in as its inline content, so the phrase lands where the caret is.
        const inline = marked(content.childCount === 1 && content.firstChild!.type.name === 'paragraph' ? content.firstChild!.content : content, marksAt(editor.state, from, to));
        const tr = clear();
        const size = tr.doc.content.size;
        tr.replace(from, from, new Slice(Fragment.from(inline), 0, 0));
        const end = from + tr.doc.content.size - size;
        const slot = slotsIn(tr.doc).find((pos) => pos >= from && pos < end);
        editor.dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(end), -1)).scrollIntoView());
        editor.focus();
        if (slot !== undefined) openSlot.current(slot);
      },
    });
    const offered = snippets.filter((snippet) => !snippet.note);
    const items: MenuItem[] = [
      ...offered.filter((snippet) => snippet.first).map(phrase),
      list('bullets', BLOCKS.bullets, 'One item per line', 'bullet_list'),
      list('numbers', BLOCKS.numbers, 'Steps in order', 'ordered_list'),
      block('table', BLOCKS.table, 'A grid with a header row', (tr) => {
        const here = tr.doc.resolve(from);
        const empty = here.parent.content.size === 0;
        const at = empty ? here.before() : here.after();
        tr.replaceWith(at, empty ? here.after() : at, blankTable());
        tr.setSelection(TextSelection.near(tr.doc.resolve(at + 3)));
      }),
      block('run-in', BLOCKS.runIn, 'A bold-italic lead: Heading.', (tr) => {
        const lead = schema.text('Heading.', [schema.marks.em!.create(), schema.marks.strong!.create()]);
        tr.insert(from, lead);
        tr.setSelection(TextSelection.create(tr.doc, from, from + 'Heading.'.length));
      }),
      ...offered.filter((snippet) => !snippet.first).map(phrase),
      ...tokens.map((token) => ({
        id: token.id,
        label: token.label,
        ...(token.keywords && { keywords: token.keywords }),
        ...(token.lead && { lead: true }),
        hint: token.hint ?? tokenText?.(token.body) ?? `{${token.body}}`,
        run: () => {
          const slot = token.opens && slotEditor?.(token.opens, () => undefined) ? token.opens : undefined;
          insertNode(slot ? schema.nodes.slot!.create({ body: slotBody(slot) }) : schema.nodes.token!.create({ body: token.body }), from, to);
          if (slot) openSlot.current(from);
        },
      })),
    ];
    return rankItems(items, query);
  };

  /** The line a search shows for what `/` doesn't insert. */
  const noteFor = (query: string): string | undefined => {
    const needle = query.trim().toLowerCase();
    if (needle.length < 3) return undefined;
    return snippets.find((snippet) => snippet.note && snippet.keywords?.some((word) => word.startsWith(needle)))?.label;
  };

  let menu: { key: string; title: string; items: MenuItem[]; empty: string; note?: string | undefined } | null = null;
  if (editor && state) {
    const target = line || triggerOpen?.kind === 'ref' ? (triggerOpen ?? link) : link;
    if (!line && triggerOpen?.kind === 'slash') menu = { key: `slash-${triggerOpen.from}`, title: 'Insert', items: slashItems(triggerOpen.query, triggerOpen.from, triggerOpen.to), empty: 'Nothing matches.', note: noteFor(triggerOpen.query) };
    else if (target) {
      menu = {
        key: `link-${target.from}`,
        title: 'Link to the library',
        items: refItems(target.query, target.from, target.to),
        empty: !refs ? 'Search is not available here.' : target.query.trim() ? 'No library entry matches.' : 'Type a name to search the library',
      };
    }
  }
  // Words typed past the last match are text, not a search.
  if (menu && triggerOpen?.query.includes(' ') && menu.items.length === 0 && !menu.note) menu = null;
  const menuKey = menu?.key ?? null;
  useEffect(() => setIndex(0), [menuKey, menu?.items.length, triggerOpen?.query]);
  active.current = menu ? { key: menu.key, from: triggerOpen?.from, items: menu.items, index: Math.min(index, Math.max(0, menu.items.length - 1)) } : null;

  // Where the open surface hangs: the caret or the chip.
  let place: { top: number; left: number; width: number; height: number } | null = null;
  const box = wrap.current?.getBoundingClientRect();
  if (box && editor && state) {
    const rel = (r: { top: number; left: number; width: number; height: number }) => ({ top: r.top - box.top, left: r.left - box.left, width: r.width, height: r.height });
    try {
      const chipDom = chip === null ? null : editor.nodeDOM(chip);
      if (chipDom instanceof HTMLElement) place = rel(chipDom.getBoundingClientRect());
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

  const found = chip !== null && state && chip < state.doc.content.size ? state.doc.nodeAt(chip) : null;
  const chipNode = found && ATOMS.has(found.type.name) ? found : null;
  const chipSlot = chipNode?.type.name === 'slot' ? parseSlot(String(chipNode.attrs.body)) : undefined;
  const slotsLeft = state ? slotsIn(state.doc).length : 0;

  // The words a value's control was opened on, gone once an edit has moved them.
  const words = valued && state && valued.to <= state.doc.content.size && storedBetween(state.doc, valued.from, valued.to) === valued.words ? valued : null;
  if (words && editor && !chipNode) {
    try {
      const c = editor.coordsAtPos(words.from);
      if (box) place = { top: c.top - box.top, left: c.left - box.left, width: 1, height: c.bottom - c.top };
    } catch {
      place = null;
    }
  }

  const caret = place;
  const panelKey = caret && chipNode ? `chip-${chip}-${String(chipNode.attrs.body)}` : caret && words ? `value-${words.from}` : null;
  const chipPanel = chipNode && !chipSlot ? chipEditor?.(String(chipNode.attrs.body), (text) => replaceAt(chip!, text), keepDraft) : null;

  // A panel takes focus as it opens, so keys reach it, and closes once focus has left it and its own menus.
  useLayoutEffect(() => {
    const el = panel.current;
    if (!el || panelKey === null) return;
    if (!el.contains(document.activeElement)) {
      const first = el.querySelector<HTMLElement>(CONTROL) ?? el;
      first.focus({ preventScroll: true });
      if (first instanceof HTMLInputElement) first.select();
    }
    const left = () => setTimeout(() => el.isConnected && !el.contains(document.activeElement) && close.current(true));
    el.addEventListener('focusout', left);
    return () => el.removeEventListener('focusout', left);
  }, [panelKey]);
  return (
    <div class={['rte', line && 'rte--line', extra].filter(Boolean).join(' ')} ref={wrap}>
      {!hideLabel && (
        <span class="rte__label" aria-hidden="true">
          {label}
        </span>
      )}
      {slotsLeft > 0 && (
        <Button variant="ghost" class="rte__slots" onMouseDown={keep} onClick={() => state && openAt(nextSlot(state.doc, chip === null ? state.selection.to : chip + 1)!)}>
          {slotsLeft} to fill
        </Button>
      )}
      <div class="rte__box" ref={host} data-empty={state?.doc.textContent === '' && state.doc.childCount === 1 ? 'true' : undefined} />
      <span
        ref={anchor}
        class="rte__anchor"
        aria-hidden="true"
        style={caret ? { top: `${caret.top}px`, left: `${caret.left}px`, width: `${Math.max(1, caret.width)}px`, height: `${caret.height}px` } : { display: 'none' }}
      />
      {caret && menu && chip === null && (
        <Floating key={menu.key} anchor={anchor} open label={menu.title} trigger="click" placement="auto" focus={false} class="rte-menu" onClose={(reason) => (reason === 'escape' && triggerOpen && editor?.dispatch(change(editor.state, { dismiss: triggerOpen.from })), setLinking(null))}>
          <p class="rte-menu__title">{menu.title}</p>
          <OptionList
            id={`${id}-menu`}
            label={menu.title}
            options={menu.items.map((item) => ({ value: item.id, label: item.label, ...(item.hint && { hint: item.hint }) }))}
            active={active.current?.index ?? 0}
            onActive={setIndex}
            onPick={(_, i) => menu.items[i]?.run()}
            empty={menu.note ?? menu.empty}
          />
          {menu.note && menu.items.length > 0 && <p class="option-list__empty">{menu.note}</p>}
        </Floating>
      )}
      {caret && !menu && chip === null && !words && selecting && (
        <Floating key={`sel-${state!.selection.from}`} anchor={anchor} open label="Format" trigger="click" placement="auto" focus={false} class="rte-menu rte-menu--bar" onClose={(reason) => reason === 'escape' && editor && closeSelection(editor)}>
          <div class="rte-bar" role="toolbar" aria-label="Format">
            {!line && (
              <Button variant="ghost" aria-pressed={marksOn(state!, 'strong')} onMouseDown={keep} onClick={() => run(toggleMark(schema.marks.strong!))}>
                <strong>Bold</strong>
              </Button>
            )}
            <Button variant="ghost" aria-pressed={marksOn(state!, 'em')} onMouseDown={keep} onClick={() => run(toggleMark(schema.marks.em!))}>
              <em>Italic</em>
            </Button>
            {!line && (
              <Button variant="ghost" aria-pressed={marksOn(state!, 'em') && marksOn(state!, 'strong')} onMouseDown={keep} onClick={runIn}>
                Run-in heading
              </Button>
            )}
            {refs && (
              <Button variant="ghost" onMouseDown={keep} onClick={() => setLinking({ from: state!.selection.from, to: state!.selection.to, query: state!.doc.textBetween(state!.selection.from, state!.selection.to, ' ') })}>
                Link
              </Button>
            )}
          </div>
        </Floating>
      )}
      {table && focused && !menu && chip === null && !words && (
        <div class="rte-tools" role="toolbar" aria-label="Table">
          <span class="rte-tools__group" role="group" aria-label="Rows">
            <Button variant="ghost" onMouseDown={keep} onClick={() => run(addRowBefore)}>Row above</Button>
            <Button variant="ghost" onMouseDown={keep} onClick={() => run(addRowAfter)}>Row below</Button>
            <Button variant="ghost" onMouseDown={keep} onClick={() => run(deleteRow)}>Remove row</Button>
          </span>
          <span class="rte-tools__group" role="group" aria-label="Columns">
            <Button variant="ghost" onMouseDown={keep} onClick={() => run(addColumnBefore)}>Column left</Button>
            <Button variant="ghost" onMouseDown={keep} onClick={() => run(addColumnAfter)}>Column right</Button>
            <Button variant="ghost" onMouseDown={keep} onClick={() => run(deleteColumn)}>Remove column</Button>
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
            <Button variant="ghost" onMouseDown={keep} onClick={() => run(deleteTable)}>Remove table</Button>
          </span>
        </div>
      )}
      {panelKey !== null && words && !chipNode && (
        <Floating
          key={panelKey}
          panelRef={panel}
          anchor={anchor}
          open
          label={VALUE_TITLES[words.kind] ?? 'Value'}
          trigger="click"
          placement="auto"
          class="rte-menu rte-menu--chip"
          focus={false}
          onClose={(reason) => {
            closeValue(reason !== 'escape');
            if (reason === 'escape') editor?.focus();
          }}
        >
          <p class="rte-menu__title">{VALUE_TITLES[words.kind] ?? 'Value'}</p>
          {values?.editor(words.words, words.kind, (text) => replaceWords(words.from, words.to, text), keepDraft)}
        </Floating>
      )}
      {panelKey !== null && chipNode && chip !== null && (
        <Floating
          key={panelKey}
          panelRef={panel}
          anchor={anchor}
          open
          label={chipSlot?.label ?? chipPanel?.title ?? 'Change link'}
          trigger="click"
          placement="auto"
          class="rte-menu rte-menu--chip"
          focus={false}
          onClose={(reason) => {
            closeChip(reason !== 'escape');
            if (reason === 'escape') editor?.focus();
          }}
        >
          <p class="rte-menu__title">{chipSlot?.label ?? chipPanel?.title ?? 'Change link'}</p>
          {chipSlot ? (
            slotEditor?.(chipSlot, (text) => replaceAt(chip, text))
          ) : chipPanel ? (
            chipPanel.control
          ) : (
            <PickList
              label="Link to"
              placeholder="Link to…"
              find={(query) => (refs?.(query) ?? []).map((hit) => ({ value: `{${hit.body}}`, label: hit.label, ...(hit.kind && { hint: hit.kind }) }))}
              empty="Type a name to search the library"
              onPick={(option) => replaceAt(chip, option.value)}
            />
          )}
        </Floating>
      )}
    </div>
  );
}
