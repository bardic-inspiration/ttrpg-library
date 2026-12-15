// The rules-text editor's document model (docs/site/create.md#the-rules-text-editor): ProseMirror's schema for exactly the
// markdown subset's nodes, plus the `token` and `ref` atoms, and the pure helpers the editor's menus and
// table tools build on. No DOM here, so the tests run it without a browser.
import { Schema, type Node as PMNode, type NodeSpec } from 'prosemirror-model';
import { tableNodes } from 'prosemirror-tables';
import type { EditorState } from 'prosemirror-state';
import { dieNames } from '#site/icons/die.ts';
import { parse, serialize, type DocNode } from './markdown-subset.ts';

const atom = (kind: 'token' | 'ref'): NodeSpec => ({
  inline: true,
  group: 'inline',
  atom: true,
  attrs: { body: { default: '' } },
  toDOM: (node) => ['span', { class: `rte-chip rte-chip--${kind}`, 'data-body': String(node.attrs.body) }, `{${String(node.attrs.body)}}`],
  parseDOM: [{ tag: `span[data-${kind}]`, getAttrs: (dom) => ({ body: (dom as HTMLElement).dataset.body ?? '' }) }],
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

// --- Menus -------------------------------------------------------------------------------------

export interface MenuTrigger {
  kind: 'ref' | 'slash';
  /** Where the trigger character is, and where the typed query ends. */
  from: number;
  to: number;
  query: string;
}

/**
 * The `@` or `/` menu the caret is in: a trigger character at the start of a line or after a space,
 * then a query up to the caret. A `/` opens only where a block could go, so a fraction like 1/2
 * stays plain.
 */
export function menuTrigger(state: EditorState): MenuTrigger | null {
  const { selection } = state;
  if (!selection.empty) return null;
  const { $from } = selection;
  if (!$from.parent.isTextblock) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼');
  const match = /(^|\s)([@/])([^\s@/￼]*)$/.exec(before);
  if (!match) return null;
  const query = match[3] ?? '';
  const to = $from.pos;
  return { kind: match[2] === '@' ? 'ref' : 'slash', from: to - query.length - 1, to, query };
}

/** The dice a table's header cell can name: the ones the site draws (`icons/die.ts`), so a die cell here is a die cell there. */
export const DICE: string[] = dieNames();
export interface Roll {
  from: number;
  to: number;
  die: string;
  /** How many dice: the number written before it, or one. */
  count: number;
}

/** The rolls in a text ("d6", "2d8"): a die the site draws, with an optional count before it, as the detail page reads them. */
export function diceIn(text: string): Roll[] {
  const rolls: Roll[] = [];
  for (const match of text.matchAll(/\b(\d*)(d\d+)\b/gi)) {
    const die = match[2]!.toLowerCase();
    if (!DICE.includes(die)) continue;
    rolls.push({ from: match.index, to: match.index + match[0].length, die, count: Math.max(1, Number(match[1]) || 1) });
  }
  return rolls;
}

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
