// The rules-text editor's document model (docs/site/create.md#the-rules-text-editor): ProseMirror's schema for exactly the
// markdown subset's nodes, plus the `token`, `ref`, and `slot` atoms, and the pure helpers the editor's menus and
// table tools build on. No DOM here, so the tests run it without a browser.
import { Fragment, Schema, Slice, type Mark, type Node as PMNode, type NodeSpec } from 'prosemirror-model';
import { tableNodes } from 'prosemirror-tables';
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from 'prosemirror-state';
import { CellSelection, TableMap } from 'prosemirror-tables';
import { dieNames } from '#site/icons/die.ts';
import { parse, parseLine, serialize, settle, type DocNode } from './markdown-subset.ts';

const atom = (kind: 'token' | 'ref' | 'slot'): NodeSpec => ({
  inline: true,
  group: 'inline',
  atom: true,
  attrs: { body: { default: '' } },
  // Copied text carries the atom's kind and body, so a chip pastes as a chip.
  toDOM: (node) => ['span', { class: `rte-chip rte-chip--${kind}`, 'data-atom': kind, 'data-body': String(node.attrs.body) }, `{${String(node.attrs.body)}}`],
  parseDOM: [{ tag: `span[data-atom="${kind}"]`, getAttrs: (dom) => ({ body: (dom as HTMLElement).dataset.body ?? '' }) }],
});

/** The inline nodes that show as chips. */
export const ATOMS = new Set(['token', 'ref', 'slot']);

const tables = tableNodes({ tableGroup: 'block', cellContent: 'paragraph', cellAttributes: { align: { default: null } } });

export const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { content: 'inline*', group: 'block', parseDOM: [{ tag: 'p' }], toDOM: () => ['p', 0] },
    bullet_list: { content: 'list_item+', group: 'block', attrs: { attached: { default: false } }, parseDOM: [{ tag: 'ul' }], toDOM: () => ['ul', 0] },
    ordered_list: { content: 'list_item+', group: 'block', attrs: { order: { default: 1 }, attached: { default: false } }, parseDOM: [{ tag: 'ol' }], toDOM: (node) => ['ol', { start: node.attrs.order }, 0] },
    list_item: { content: 'paragraph block*', parseDOM: [{ tag: 'li' }], toDOM: () => ['li', 0] },
    hard_break: { inline: true, group: 'inline', selectable: false, attrs: { soft: { default: false } }, parseDOM: [{ tag: 'br' }], toDOM: () => ['br'] },
    token: atom('token'),
    ref: atom('ref'),
    slot: atom('slot'),
    ...tables,
    text: { group: 'inline' },
  },
  marks: {
    // Other editors write bold and italic as `b` and `i`, or as a style alone; Google Docs wraps a whole paste in a `b` that isn't bold.
    em: { parseDOM: [{ tag: 'em' }, { tag: 'i', getAttrs: (dom) => (dom as HTMLElement).style.fontStyle !== 'normal' && null }, { style: 'font-style=italic' }], toDOM: () => ['em', 0] },
    strong: {
      parseDOM: [
        { tag: 'strong' },
        { tag: 'b', getAttrs: (dom) => !/^(normal|[1-4]00)$/.test((dom as HTMLElement).style.fontWeight) && null },
        { style: 'font-weight', getAttrs: (value) => /^(bold(er)?|[6-9]00)$/.test(value) && null },
      ],
      toDOM: () => ['strong', 0],
    },
  },
});

/** The editor document for stored text. */
export const docFrom = (source: string): PMNode => schema.nodeFromJSON(parse(source));

/** The editor document for a one-line text. */
export const lineFrom = (source: string): PMNode => schema.nodeFromJSON(parseLine(source));

/** The stored text for an editor document. */
export const textFrom = (doc: PMNode): string => serialize(doc.toJSON() as DocNode);

/** Makes `from`'s content read as `to`'s, by the smallest replacements, so the caret and the history stay with their words. */
function patch(tr: Transaction, from: PMNode, to: PMNode, pos: number): void {
  if (!from.inlineContent && from.childCount === to.childCount && to.content.content.every((child, i) => child.sameMarkup(from.child(i)))) {
    // Last child first, so the positions before it still hold.
    let end = pos + from.content.size;
    for (let i = from.childCount - 1; i >= 0; i--) {
      const child = from.child(i);
      end -= child.nodeSize;
      if (!child.eq(to.child(i))) patch(tr, child, to.child(i), end + 1);
    }
    return;
  }
  const start = from.content.findDiffStart(to.content);
  if (start === null) return;
  let { a, b } = from.content.findDiffEnd(to.content)!;
  const overlap = start - Math.min(a, b);
  if (overlap > 0) {
    a += overlap;
    b += overlap;
  }
  tr.replace(pos + start, pos + a, to.slice(start, b));
}

/**
 * The step that puts the editor's document in the form its stored text holds (`settle`), or null when it
 * already is. Undo skips it: it takes out only what was never stored.
 */
export function settleStep(state: EditorState): Transaction | null {
  const settled = schema.nodeFromJSON(settle(state.doc.toJSON() as DocNode));
  if (settled.eq(state.doc)) return null;
  const tr = state.tr;
  patch(tr, state.doc, settled, 0);
  if (!tr.doc.eq(settled)) tr.replaceWith(0, tr.doc.content.size, settled.content);
  return tr.setMeta('addToHistory', false);
}

/** A sentence's end, and whatever closes around it. */
const ENDED = /[.!?:]["'’”)\]]*\s*$/;

/**
 * Pasted paragraphs, with the lines a PDF wrapped joined up: a paragraph that stops without ending its
 * sentence runs on into the next. A paragraph that is all bold is a heading, and stays on its own.
 */
export function joinWrapped(slice: Slice): Slice {
  const heading = (node: PMNode) => node.content.content.every((c) => c.marks.some((m) => m.type.name === 'strong'));
  const plain = (node: PMNode) => node.type.name === 'paragraph' && node.childCount > 0 && !heading(node);
  const out: PMNode[] = [];
  slice.content.forEach((node) => {
    const last = out[out.length - 1];
    if (last && plain(last) && plain(node) && !ENDED.test(last.textContent)) {
      out[out.length - 1] = last.copy(last.content.addToEnd(schema.text(' ')).append(node.content));
    } else out.push(node);
  });
  return new Slice(Fragment.from(out), slice.openStart, slice.openEnd);
}

/** A paste into a one-line text: every block's words, in a row, with a space where a line or a block ended. */
export function joinLine(slice: Slice): Slice {
  const nodes: PMNode[] = [];
  const space = () => nodes.length > 0 && !/\s$/.test(nodes.at(-1)!.text ?? '') && nodes.push(schema.text(' '));
  const inline = (node: PMNode) => (node.type.name === 'hard_break' ? space() : nodes.push(node));
  slice.content.descendants((node) => {
    if (node.isTextblock) {
      space();
      // A list's marker is all that says it was one.
      node.forEach(inline);
      return false;
    }
    if (node.isInline) inline(node);
    return true;
  });
  return new Slice(Fragment.from(schema.nodes.paragraph!.create(null, nodes)), 1, 1);
}

/** A table cell holds one paragraph, so the paragraphs and breaks of a pasted one are joined with spaces. */
export function joinCells(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const cell of doc.querySelectorAll('td, th')) {
    for (const br of cell.querySelectorAll('br')) br.replaceWith(' ');
    for (const block of [...cell.querySelectorAll('p, div, li, ul, ol')]) block.replaceWith(' ', ...block.childNodes, ' ');
  }
  return doc.body.innerHTML;
}

/** The inline content of stored text that is one paragraph, each piece also carrying `marks`: what fills a slot. */
export function inlineFrom(source: string, marks: readonly Mark[] = []): Fragment {
  const nodes: PMNode[] = [];
  docFrom(source).firstChild?.forEach((node) => {
    nodes.push(node.mark(marks.reduce((set, mark) => mark.addToSet(set), node.marks)));
  });
  return Fragment.from(nodes);
}

/** The positions of the slots in a document, in order. */
export function slotsIn(doc: PMNode): number[] {
  const found: number[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === 'slot') found.push(pos);
  });
  return found;
}

/** The next slot at or after `from`, or from the start when none follows. */
export function nextSlot(doc: PMNode, from: number): number | undefined {
  const all = slotsIn(doc);
  return all.find((pos) => pos >= from) ?? all[0];
}

// --- Menus -------------------------------------------------------------------------------------

export interface MenuTrigger {
  kind: 'ref' | 'slash';
  /** Where the trigger character is, and where the typed query ends. */
  from: number;
  to: number;
  query: string;
}

/** Words too small to say which item a query after a word means: "and/or" isn't "Save or condition". */
const SMALL = /^(a|an|and|as|at|by|for|if|in|of|on|or|per|the|to)$/i;

/** Whether `query` starts a word of one of the labels, or a label. */
export function startsAWord(query: string, labels: readonly string[]): boolean {
  const needle = query.toLowerCase();
  return labels.some((label) =>
    [...label.toLowerCase().matchAll(/(?<=^|[\s(-])[^\s(-]+/g)].some((word) => (word.index === 0 || !SMALL.test(word[0])) && label.toLowerCase().startsWith(needle, word.index)),
  );
}

/**
 * The `@` or `/` menu the caret is in: a trigger character after anything but a digit, so a fraction like 1/2 opens
 * nothing, then a query up to the caret, which may hold spaces ("magic missile"). After a letter the trigger
 * holds only while the query is empty or `matches` it, so "and/or" and an email address stay text.
 */
export function menuTrigger(state: EditorState, matches: (kind: MenuTrigger['kind'], query: string) => boolean = () => false): MenuTrigger | null {
  const { selection } = state;
  if (!selection.empty) return null;
  const { $from } = selection;
  if (!$from.parent.isTextblock) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '\uFFFC');
  const match = /(?<![0-9])([@/])((?:[^\s@/\uFFFC][^@/\uFFFC]{0,40})?)$/.exec(before);
  if (!match) return null;
  const kind = match[1] === '@' ? 'ref' : 'slash';
  const query = match[2] ?? '';
  if (query && /\p{L}$/u.test(before.slice(0, match.index)) && !matches(kind, query)) return null;
  const to = $from.pos;
  return { kind, from: to - query.length - 1, to, query };
}

// --- What is open ------------------------------------------------------------------------------

export interface Surfaces {
  /** The position of the chip whose panel is open. */
  chip: number | null;
  /** Where each trigger character whose menu was closed is. */
  dismissed: readonly number[];
}

/** A change to what is open, as a transaction's meta. */
export interface SurfaceChange {
  chip?: number | null;
  dismiss?: number;
}

export const surfaces = new PluginKey<Surfaces>('surfaces');

/**
 * The open chip and the closed menus, held with the document so they move with their text. A chip that is
 * deleted closes its panel, and a closed trigger is forgotten once its character is gone.
 */
export const surfacesPlugin = (): Plugin<Surfaces> =>
  new Plugin<Surfaces>({
    key: surfaces,
    state: {
      init: () => ({ chip: null, dismissed: [] }),
      apply(tr, value, _old, state) {
        let { chip, dismissed } = value;
        if (tr.docChanged) {
          const moved = (pos: number) => {
            const result = tr.mapping.mapResult(pos, 1);
            return result.deletedAfter ? null : result.pos;
          };
          if (chip !== null) {
            const to = moved(chip);
            chip = to !== null && ATOMS.has(state.doc.nodeAt(to)?.type.name ?? '') ? to : null;
          }
          dismissed = dismissed.map(moved).filter((pos): pos is number => pos !== null && /^[@/]$/.test(state.doc.textBetween(pos, pos + 1)));
        }
        const change = tr.getMeta(surfaces) as SurfaceChange | undefined;
        if (change?.chip !== undefined) chip = change.chip;
        if (change?.dismiss !== undefined) dismissed = [...dismissed, change.dismiss];
        return { chip, dismissed };
      },
    },
  });

/** The dice a table's header cell can name: the ones the site draws (`icons/die.ts`), so a die cell here is a die cell there. */
export const DICE: string[] = dieNames();
/** The table the selection is in, and the cell under it. */
export function tableAt(state: EditorState): { pos: number; node: PMNode; cellPos: number } | null {
  const { $from } = state.selection;
  let cellPos = -1;
  for (let depth = $from.depth; depth > 0; depth--) {
    const name = $from.node(depth).type.name;
    if (name === 'table_cell' || name === 'table_header') cellPos = $from.before(depth);
    if (name === 'table') return { pos: $from.before(depth), node: $from.node(depth), cellPos };
  }
  return null;
}

/** A paragraph that is only one bold run, directly above a table, is its title (docs/content-model.md#tables-in-text). */
export function isCaption(node: PMNode | null | undefined, next: PMNode | null | undefined): boolean {
  if (!node || node.type.name !== 'paragraph' || next?.type.name !== 'table' || node.childCount === 0) return false;
  let only = true;
  node.forEach((child) => {
    if (child.type.name === 'hard_break' || !child.marks.some((m) => m.type.name === 'strong') || child.marks.some((m) => m.type.name === 'em')) only = false;
  });
  return only;
}

/** A blank table: a header row and two body rows of the given width. */
export function blankTable(columns = 2): PMNode {
  const cell = (type: 'table_header' | 'table_cell', text = '') =>
    schema.nodes[type]!.createAndFill(null, schema.nodes.paragraph!.create(null, text ? schema.text(text) : undefined))!;
  const row = (type: 'table_header' | 'table_cell', texts: string[]) => schema.nodes.table_row!.create(null, texts.map((t) => cell(type, t)));
  const heads = Array.from({ length: columns }, (_, i) => `Column ${i + 1}`);
  const blanks = Array.from({ length: columns }, () => '');
  return schema.nodes.table!.create(null, [row('table_header', heads), row('table_cell', blanks), row('table_cell', blanks)]);
}

/** Every cell of the table at `pos`, selected. */
function wholeTable(doc: PMNode, pos: number): CellSelection {
  const map = TableMap.get(doc.nodeAt(pos)!);
  const at = (cell: number) => doc.resolve(pos + 1 + map.map[cell]!);
  return new CellSelection(at(0), at(map.map.length - 1));
}

/**
 * Backspace (`dir` -1) and Delete (1) at a table: one press selects the table from the block beside it, or from
 * inside it when it holds nothing, and the next removes it. At a cell's edge the key only moves to the next cell
 * that way, so held down it empties a table.
 */
export const removeTable =
  (dir: -1 | 1) =>
  (state: EditorState, dispatch?: (tr: Transaction) => void): boolean => {
    const { selection, doc } = state;
    if (selection instanceof CellSelection) {
      if (!selection.isRowSelection() || !selection.isColSelection()) return false;
      const table = selection.$anchorCell.node(-1);
      const pos = selection.$anchorCell.before(-1);
      const tr = state.tr;
      // The document holds a block at least.
      if (selection.$anchorCell.node(-2).childCount === 1) tr.replaceWith(pos, pos + table.nodeSize, schema.nodes.paragraph!.create());
      else tr.delete(pos, pos + table.nodeSize);
      dispatch?.(tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(pos, tr.doc.content.size)), dir)).scrollIntoView());
      return true;
    }
    if (!selection.empty) return false;
    const { $from } = selection;
    const inside = tableAt(state);
    let pos: number | undefined;
    if (inside) {
      if (inside.node.content.content.every((row) => row.content.content.every((cell) => cell.firstChild!.childCount === 0))) pos = inside.pos;
      else if ($from.parentOffset === (dir < 0 ? 0 : $from.parent.content.size)) {
        const cells = TableMap.get(inside.node).map;
        const next = cells[cells.indexOf(inside.cellPos - inside.pos - 1) + dir];
        if (next === undefined) return false;
        // Inside the cell and its paragraph.
        const at = inside.pos + 1 + next;
        dispatch?.(state.tr.setSelection(TextSelection.create(doc, dir < 0 ? at + doc.nodeAt(at)!.nodeSize - 2 : at + 2)).scrollIntoView());
        return true;
      }
    } else if ($from.parentOffset === (dir < 0 ? 0 : $from.parent.content.size)) {
      // The nearest block beside the caret's, out through whatever it is the first or last of.
      for (let depth = $from.depth; depth > 0 && pos === undefined; depth--) {
        const edge = dir < 0 ? $from.before(depth) : $from.after(depth);
        const beside = dir < 0 ? doc.resolve(edge).nodeBefore : doc.resolve(edge).nodeAfter;
        if (!beside) continue;
        if (beside.type.name !== 'table') break;
        pos = dir < 0 ? edge - beside.nodeSize : edge;
      }
    }
    if (pos === undefined) return false;
    dispatch?.(state.tr.setSelection(wholeTable(doc, pos)).scrollIntoView());
    return true;
  };
