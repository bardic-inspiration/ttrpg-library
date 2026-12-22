// The rules-text editor's document model (docs/site/create.md#the-rules-text-editor): ProseMirror's schema for exactly the
// markdown subset's nodes, plus the `token`, `ref`, and `slot` atoms, and the pure helpers the editor's menus and
// table tools build on. No DOM here, so the tests run it without a browser.
import { Fragment, Schema, type Mark, type Node as PMNode, type NodeSpec } from 'prosemirror-model';
import { tableNodes } from 'prosemirror-tables';
import type { EditorState } from 'prosemirror-state';
import { dieNames } from '#site/icons/die.ts';
import { parse, serialize, type DocNode } from './markdown-subset.ts';

const atom = (kind: 'token' | 'ref' | 'slot'): NodeSpec => ({
  inline: true,
  group: 'inline',
  atom: true,
  attrs: { body: { default: '' } },
  // Copied text carries the atom's kind and body, so a chip pastes as a chip.
  toDOM: (node) => ['span', { class: `rte-chip rte-chip--${kind}`, 'data-atom': kind, 'data-body': String(node.attrs.body) }, `{${String(node.attrs.body)}}`],
  parseDOM: [{ tag: `span[data-atom="${kind}"]`, getAttrs: (dom) => ({ body: (dom as HTMLElement).dataset.body ?? '' }) }],
});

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
    em: { parseDOM: [{ tag: 'em' }], toDOM: () => ['em', 0] },
    strong: { parseDOM: [{ tag: 'strong' }], toDOM: () => ['strong', 0] },
  },
});

/** The editor document for stored text. */
export const docFrom = (source: string): PMNode => schema.nodeFromJSON(parse(source));

/** The stored text for an editor document. */
export const textFrom = (doc: PMNode): string => serialize(doc.toJSON() as DocNode);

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

/**
 * The `@` or `/` menu the caret is in: a trigger character at the start of a line, after a space, or after a chip,
 * then a query up to the caret, which may hold spaces ("magic missile"). A `/` after a word stays plain, so a fraction like 1/2
 * opens nothing.
 */
export function menuTrigger(state: EditorState): MenuTrigger | null {
  const { selection } = state;
  if (!selection.empty) return null;
  const { $from } = selection;
  if (!$from.parent.isTextblock) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼');
  const match = /(^|\s|￼)([@/])((?:[^\s@/￼][^@/￼]{0,40})?)$/.exec(before);
  if (!match) return null;
  const query = match[3] ?? '';
  const to = $from.pos;
  return { kind: match[2] === '@' ? 'ref' : 'slash', from: to - query.length - 1, to, query };
}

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
    if (!child.isText || !child.marks.some((m) => m.type.name === 'strong') || child.marks.some((m) => m.type.name === 'em')) only = false;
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
