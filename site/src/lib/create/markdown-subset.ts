// The markdown subset as an editor document (docs/site/create.md#the-rules-text-editor): `parse` reads a text field
// with the `marked` lexer the validator and the site use, and `serialize` writes it back in the form the
// library's own text takes, so `serialize(parse(text))` is `text`. `parse(serialize(doc))` is `settle(doc)`,
// the form of a document that Markdown can hold, so nothing typed comes back changed. The document is ProseMirror's JSON
// shape (`RulesTextEditor`'s schema), so the editor loads it with `Node.fromJSON`. Pure and Node-free.
import { Lexer, Tokenizer, type Token, type Tokens } from 'marked';

export interface DocMark {
  type: 'strong' | 'em';
}

export interface DocNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  text?: string;
  marks?: DocMark[];
}

/** Links and HTML are outside the subset, so they read as the words they are, with their escapes undone like any others'. */
class SubsetTokenizer extends Tokenizer {
  override link = () => undefined;
  override reflink = () => undefined;
  override autolink = () => undefined;
  override url = () => undefined;
  override tag = () => undefined;
}
const reader = () => ({ gfm: true, tokenizer: new SubsetTokenizer() });

const TOKEN = /\{([^{}]*)\}/g;

const text = (value: string, marks: DocMark[]): DocNode => (marks.length > 0 ? { type: 'text', text: value, marks } : { type: 'text', text: value });

/** A slot as drafts wrote it before slots had kinds: its label in angle quotes. */
const BRACKETED_SLOT = /‹([^‹›{}:\n]+)›/g;

/** The atom a token's inside makes. */
const atomType = (body: string): 'ref' | 'slot' | 'token' => (body.startsWith('ref:') ? 'ref' : body.startsWith('slot:') ? 'slot' : 'token');

/** The characters written as entities, so that no reader of the stored text takes one for a token's or a slot's mark. */
const ENTITY = /&#(123|125|8249);/g;
const decode = (value: string): string => value.replace(ENTITY, (_, code: string) => String.fromCharCode(Number(code)));

/** Plain text split into text, and `{ref:…}`, `{slot:…}`, and ruleset token atoms. */
function withAtoms(source: string, marks: DocMark[]): DocNode[] {
  const value = source.replace(BRACKETED_SLOT, (_, label: string) => `{slot:text:${label}}`);
  const out: DocNode[] = [];
  let at = 0;
  for (const match of value.matchAll(TOKEN)) {
    if (match.index > at) out.push(...lines(value.slice(at, match.index), marks));
    const body = match[1] ?? '';
    out.push({ type: atomType(body), attrs: { body }, ...(marks.length > 0 ? { marks } : {}) });
    at = match.index + match[0].length;
  }
  if (at < value.length) out.push(...lines(value.slice(at), marks));
  return out;
}

/** A soft line break inside a paragraph is kept as a break node, so it survives. */
function lines(value: string, marks: DocMark[]): DocNode[] {
  const out: DocNode[] = [];
  value.split('\n').forEach((part, i) => {
    if (i > 0) out.push({ type: 'hard_break', attrs: { soft: true } });
    if (part !== '') out.push(text(decode(part), marks));
  });
  return out;
}

function inline(tokens: Token[], marks: DocMark[] = []): DocNode[] {
  const out: DocNode[] = [];
  for (const token of tokens) {
    switch (token.type) {
      case 'strong':
      case 'em': {
        const mark: DocMark = { type: token.type };
        out.push(...inline((token as Tokens.Strong).tokens, marks.some((m) => m.type === mark.type) ? marks : [...marks, mark]));
        break;
      }
      case 'br':
        out.push({ type: 'hard_break', attrs: { soft: false } });
        break;
      case 'escape':
        out.push(text(token.raw.slice(1), marks));
        break;
      case 'text': {
        const t = token as Tokens.Text;
        if (t.tokens) out.push(...inline(t.tokens, marks));
        else out.push(...withAtoms(t.raw, marks));
        break;
      }
      default:
        out.push(...withAtoms(token.raw, marks));
    }
  }
  return normalize(out);
}

const sameMarks = (a?: DocMark[], b?: DocMark[]): boolean => (a ?? []).map((m) => m.type).join() === (b ?? []).map((m) => m.type).join();

/** Adjacent text nodes with the same marks become one; em comes before strong, the order the serializer writes. */
function normalize(nodes: DocNode[]): DocNode[] {
  const out: DocNode[] = [];
  for (const node of nodes) {
    if (node.marks) node.marks = [...node.marks].sort((a, b) => (a.type === 'em' ? -1 : 1) - (b.type === 'em' ? -1 : 1));
    const last = out[out.length - 1];
    if (node.type === 'text' && last?.type === 'text' && sameMarks(last.marks, node.marks)) last.text += node.text ?? '';
    else out.push(node);
  }
  return out;
}

const paragraph = (content: DocNode[]): DocNode => (content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' });

function listItem(item: Tokens.ListItem): DocNode {
  const content: DocNode[] = [];
  for (const token of item.tokens) {
    if (token.type === 'text') content.push(paragraph(inline((token as Tokens.Text).tokens ?? [token])));
    else content.push(...block([token]));
  }
  return { type: 'list_item', content: content.length > 0 ? content : [paragraph([])] };
}

function block(tokens: Token[]): DocNode[] {
  const out: DocNode[] = [];
  let before: Token | undefined;
  for (const token of tokens) {
    const previous = before;
    before = token;
    switch (token.type) {
      case 'space':
        break;
      case 'paragraph':
        out.push(paragraph(inline((token as Tokens.Paragraph).tokens)));
        break;
      case 'list': {
        const list = token as Tokens.List;
        // A list written on the line right after its paragraph, with no blank line between, stays attached.
        const attached = previous?.type === 'paragraph' && previous.raw.endsWith('\n');
        const attrs = { ...(list.ordered ? { order: list.start || 1 } : {}), ...(attached ? { attached: true } : {}) };
        out.push({ type: list.ordered ? 'ordered_list' : 'bullet_list', ...(Object.keys(attrs).length > 0 ? { attrs } : {}), content: list.items.map(listItem) });
        break;
      }
      case 'table': {
        const table = token as Tokens.Table;
        const cell = (kind: 'table_header' | 'table_cell', c: Tokens.TableCell, i: number): DocNode => ({ type: kind, attrs: { align: table.align[i] ?? null }, content: [paragraph(inline(c.tokens))] });
        out.push({
          type: 'table',
          content: [
            { type: 'table_row', content: table.header.map((c, i) => cell('table_header', c, i)) },
            ...table.rows.map((row) => ({ type: 'table_row', content: row.map((c, i) => cell('table_cell', c, i)) })),
          ],
        });
        break;
      }
      default:
        // A construct outside the subset (the validator rejects it): keep its source as text, so nothing is lost.
        out.push(paragraph(withAtoms(token.raw.replace(/\n+$/, ''), [])));
    }
  }
  return out;
}

/** The editor document for a text field. An empty text is one empty paragraph. */
export function parse(source: string): DocNode {
  const content = block(new Lexer(reader()).lex(source));
  return { type: 'doc', content: content.length > 0 ? content : [paragraph([])] };
}

/** The document for a one-line text: one paragraph, so what would start a block reads as words. */
export function parseLine(source: string): DocNode {
  return { type: 'doc', content: [paragraph(inline(Lexer.lexInline(source.replace(/\s*\n\s*/g, ' '), reader())))] };
}

// --- Settling ------------------------------------------------------------------------------------

type MarkType = DocMark['type'];
const MARKS: MarkType[] = ['em', 'strong'];
const MARK_OPEN: Record<MarkType, string> = { em: '*', strong: '**' };

/** One character, chip, or line break of a text block, with its marks. */
interface Unit {
  node: DocNode;
  em: boolean;
  strong: boolean;
}

const isBreak = (u: Unit): boolean => u.node.type === 'hard_break';
const isBlank = (u: Unit): boolean => u.node.type === 'text' && /^\s$/u.test(u.node.text!);
/** A chip is written in braces, which Markdown reads as punctuation. */
const charOf = (u: Unit): string => (u.node.type === 'text' ? u.node.text! : u.node.type === 'hard_break' ? '\n' : '{');
const isSpace = (u: Unit): boolean => /^\s$/u.test(charOf(u));
const isPunctuation = (u: Unit): boolean => /^[\p{P}\p{S}]$/u.test(charOf(u));

function unitsOf(nodes: DocNode[]): Unit[] {
  const out: Unit[] = [];
  for (const node of nodes) {
    const em = node.marks?.some((m) => m.type === 'em') ?? false;
    const strong = node.marks?.some((m) => m.type === 'strong') ?? false;
    if (node.type === 'text') {
      for (const ch of (node.text ?? '').replace(/\r\n?/g, '\n').replace(/\t/g, ' ')) {
        out.push(ch === '\n' ? { node: { type: 'hard_break', attrs: { soft: true } }, em: false, strong: false } : { node: { type: 'text', text: ch }, em, strong });
      }
    } else if (node.type === 'hard_break') {
      out.push({ node: { type: 'hard_break', attrs: { soft: node.attrs?.soft === true } }, em: false, strong: false });
    } else {
      out.push({ node: { type: node.type, attrs: { body: String(node.attrs?.body ?? '') } }, em, strong });
    }
  }
  return out;
}

function nodesOf(units: Unit[]): DocNode[] {
  return normalize(
    units.map(({ node, em, strong }) => {
      const marks: DocMark[] = [...(em ? [{ type: 'em' as const }] : []), ...(strong ? [{ type: 'strong' as const }] : [])];
      return { ...node, ...(marks.length > 0 ? { marks } : {}) };
    }),
  );
}

/**
 * No space at either end of a line, no break with no line before or after it, and no blank line a soft break would
 * make. The spaces that open the text are left to `settleInline`: a creature's on-hit text starts with one.
 */
function trimLines(units: Unit[]): Unit[] {
  const out: Unit[] = [];
  const dropBlanks = () => {
    while (out.length > 0 && isBlank(out[out.length - 1]!)) out.pop();
  };
  for (const unit of units) {
    const last = out[out.length - 1];
    if (isBreak(unit)) {
      dropBlanks();
      const end = out[out.length - 1];
      if (!end || (unit.node.attrs!.soft === true && isBreak(end))) continue;
      out.push(unit);
    } else if (!(isBlank(unit) && last && isBreak(last))) out.push(unit);
  }
  while (out.length > 0 && (isBlank(out[out.length - 1]!) || isBreak(out[out.length - 1]!))) out.pop();
  return out;
}

/** The runs of units under `mark`, each as `[from, to)`. */
function runs(units: Unit[], mark: MarkType): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < units.length; i++) {
    if (!units[i]![mark]) continue;
    const from = i;
    while (units[i + 1]?.[mark]) i++;
    out.push([from, i + 1]);
  }
  return out;
}

/**
 * Moves each mark's edges to where Markdown can open and close it: off spaces, and off punctuation that has
 * a letter on its other side (CommonMark's flanking rules).
 */
function fitMarks(units: Unit[]): void {
  // A value chip beside an edge counts as a word: a creature's sheet prints its number in its place, such as "+3".
  const word = (u: Unit | undefined) => u !== undefined && (u.node.type === 'token' || (!isSpace(u) && !isPunctuation(u)));
  for (let changed = true; changed; ) {
    changed = false;
    for (const mark of MARKS) {
      for (const [from, to] of runs(units, mark)) {
        const first = units[from]!;
        const last = units[to - 1]!;
        if (isSpace(first) || (isPunctuation(first) && word(units[from - 1]))) [first[mark], changed] = [false, true];
        if (isSpace(last) || (isPunctuation(last) && word(units[to]))) [last[mark], changed] = [false, true];
      }
    }
  }
}

/** Nodes as text to compare, without the backslashes a link's source keeps. */
const bare = (nodes: DocNode[]): string => JSON.stringify(nodes).replaceAll('\\\\', '');

/** Whether the editor reads the nodes back as they are, and the site, which reads links, finds the same marks. */
function readsBack(nodes: DocNode[]): boolean {
  const written = writeInline(nodes, false);
  return JSON.stringify(inline(Lexer.lexInline(written, reader()))) === JSON.stringify(nodes) && bare(inline(Lexer.lexInline(written))) === bare(nodes);
}

/** A text block's units with their marks where Markdown can write them. Those it still can't, such as two that cross, are dropped. */
function writable(units: Unit[]): DocNode[] {
  fitMarks(units);
  let nodes = nodesOf(units);
  if (!units.some((u) => u.em || u.strong) || readsBack(nodes)) return nodes;
  const shortestFirst = MARKS.flatMap((mark) => runs(units, mark).map(([from, to]) => ({ mark, from, to }))).sort((a, b) => a.to - a.from - (b.to - b.from));
  for (const { mark, from, to } of shortestFirst) {
    for (const unit of units.slice(from, to)) unit[mark] = false;
    fitMarks(units);
    nodes = nodesOf(units);
    if (readsBack(nodes)) break;
  }
  return nodes;
}

/**
 * A text block's content as Markdown can hold it. With `lead`, up to three spaces that open it stay, unless what
 * follows them would then read as a block.
 */
function settleInline(content: DocNode[], lead = false): DocNode[] {
  const units = trimLines(unitsOf(content));
  // Markdown reads a text of nothing but spaces, of any kind, as blank.
  if (units.every((u) => isSpace(u))) return [];
  let spaces = 0;
  while (isBlank(units[spaces]!)) spaces++;
  const rest = writable(units.slice(spaces).map((u) => ({ ...u })));
  const first = writeInline(rest, false).split('\n')[0]!;
  if (spaces === 0 || !lead || spaces > 3 || escapeLine(first) !== first) return rest;
  for (const unit of units.slice(0, spaces)) unit.em = unit.strong = false;
  return writable(units);
}

/** A cell is one line, so its paragraphs and line breaks are spaces. */
function settleCell(cell: DocNode): DocNode[] {
  const content = (cell.content ?? []).flatMap((block, i) => [...(i > 0 ? [{ type: 'text', text: ' ' }] : []), ...(block.content ?? [])]);
  const flat = unitsOf(content).map((u) => (isBreak(u) ? { node: { type: 'text', text: ' ' }, em: u.em, strong: u.strong } : u));
  // A break between two spaces leaves one.
  const units = flat.filter((u, i) => !(isBlank(u) && isBlank(flat[i - 1] ?? { node: { type: 'text', text: '' }, em: false, strong: false })));
  return settleInline(nodesOf(units));
}

/** The first row is the header, whose alignment holds for its column, and every row is as wide as the widest. */
function settleTable(table: DocNode): DocNode {
  const rows = (table.content ?? []).map((row) => (row.content ?? []).map((cell) => ({ align: cell.attrs?.align ?? null, content: settleCell(cell) })));
  const columns = Math.max(...rows.map((row) => row.length));
  const aligns = Array.from({ length: columns }, (_, i) => rows[0]![i]?.align ?? null);
  return {
    type: 'table',
    content: rows.map((row, r) => ({
      type: 'table_row',
      content: aligns.map((align, i) => ({ type: r === 0 ? 'table_header' : 'table_cell', attrs: { align }, content: [paragraph(row[i]?.content ?? [])] })),
    })),
  };
}

const isList = (node: DocNode): boolean => node.type === 'bullet_list' || node.type === 'ordered_list';
const isEmptyParagraph = (node: DocNode): boolean => node.type === 'paragraph' && !node.content;

const list = (type: string, order: number, attached: boolean, items: DocNode[]): DocNode => {
  const attrs = { ...(type === 'ordered_list' ? { order } : {}), ...(attached ? { attached: true } : {}) };
  return { type, ...(Object.keys(attrs).length > 0 ? { attrs } : {}), content: items };
};

/**
 * A list's items, without the blank ones. An item with no text of its own has no line to hang its blocks
 * from, so they stand between the list's two parts.
 */
function settleList(node: DocNode): DocNode[] {
  const start = Math.max(1, Number(node.attrs?.order ?? 1));
  const out: DocNode[] = [];
  let items: DocNode[] = [];
  let count = 0;
  const flush = () => {
    if (items.length > 0) out.push(list(node.type, start + count - items.length, out.length === 0 && node.attrs?.attached === true, items));
    items = [];
  };
  for (const item of node.content ?? []) {
    const blocks = settleBlocks(item.content ?? [], true);
    if (blocks.length === 0) continue;
    if (blocks[0]!.type === 'paragraph') {
      items.push({ type: 'list_item', content: blocks });
      count++;
    } else {
      flush();
      out.push(...blocks);
    }
  }
  flush();
  return out;
}

/** Only a list under a paragraph at the top of the text is written on the line after it. */
const detached = (node: DocNode): DocNode => (node.attrs?.attached ? list(node.type, Number(node.attrs.order ?? 1), false, node.content!) : node);

/** Blocks without blank paragraphs, with adjoining lists of one kind joined. */
function settleBlocks(nodes: DocNode[], nested = false): DocNode[] {
  const out: DocNode[] = [];
  const add = (node: DocNode) => {
    const last = out[out.length - 1];
    if (isList(node) && last?.type === node.type) {
      out[out.length - 1] = { ...last, content: [...last.content!, ...node.content!] };
    } else out.push(node);
  };
  for (const node of nodes) {
    if (isList(node)) settleList(node).map((part) => (nested ? detached(part) : part)).forEach(add);
    else if (node.type === 'table') {
      if (node.content?.some((row) => row.content?.length)) add(settleTable(node));
    }
    else {
      // Spaces under a list would put the paragraph in its last item.
      const block = paragraph(settleInline(node.content ?? [], !nested && !(out.length > 0 && isList(out[out.length - 1]!))));
      if (!isEmptyParagraph(block)) add(block);
    }
  }
  return out;
}

/**
 * The form of a document that its stored text holds: no blank paragraph, no trailing break, adjoining lists
 * of one kind joined, and each mark where Markdown can write it. `parse(serialize(doc))` is `settle(doc)`.
 */
export function settle(doc: DocNode): DocNode {
  const content = settleBlocks(doc.content ?? []);
  // A list stays on the line under its paragraph only where Markdown lets it end one.
  content.forEach((node, i) => {
    if (node.attrs?.attached && (content[i - 1]?.type !== 'paragraph' || Number(node.attrs.order ?? 1) !== 1)) {
      content[i] = detached(node);
    }
  });
  return { type: 'doc', content: content.length > 0 ? content : [paragraph([])] };
}

// --- Serializing -------------------------------------------------------------------------------

const BACKSLASH = String.fromCharCode(92);

/** What Markdown or a token reads as more than itself. */
const SPECIAL = /&(?=#?[A-Za-z0-9]+;)|[\\*_\x60~{}‹]/g;
const AS_ENTITY: Record<string, string> = { '{': '&#123;', '}': '&#125;', '‹': '&#8249;' };

/**
 * Where typed words would read as a link, an image, a web address, or HTML, none of which text holds: the character to
 * escape so that they stay the words they are.
 */
const LINKLIKE = /(?<=\])\((?!\s)|<(?=[A-Za-z!?/])|(?<=\b(?:https?|ftp)):(?=\/\/)|(?<=\bwww)\.(?=\S)|(?<=[A-Za-z0-9._+-])@(?=[A-Za-z0-9_-]+\.[A-Za-z0-9])/gi;

function escapeText(value: string, inCell: boolean): string {
  const out = value.replace(SPECIAL, (c) => AS_ENTITY[c] ?? BACKSLASH + c).replace(LINKLIKE, (c) => BACKSLASH + c);
  return inCell ? out.replace(/\|/g, (c) => BACKSLASH + c) : out;
}

/** Inline content as Markdown. Marks nest: the one that runs longer opens first. */
function writeInline(nodes: DocNode[], inCell: boolean): string {
  let out = '';
  const open: MarkType[] = [];
  const has = (node: DocNode | undefined, mark: MarkType) => node?.marks?.some((m) => m.type === mark) ?? false;
  const length = (from: number, mark: MarkType) => {
    let i = from;
    while (has(nodes[i], mark)) i++;
    return i - from;
  };
  const close = (keep: number) => {
    while (open.length > keep) out += MARK_OPEN[open.pop()!];
  };
  nodes.forEach((node, i) => {
    if (node.type === 'hard_break') {
      close(0);
      out += node.attrs?.soft ? '\n' : '\\\n';
      return;
    }
    const gone = open.findIndex((mark) => !has(node, mark));
    if (gone !== -1) close(gone);
    for (const mark of MARKS.filter((m) => has(node, m) && !open.includes(m)).sort((a, b) => length(i, b) - length(i, a))) {
      open.push(mark);
      out += MARK_OPEN[mark];
    }
    if (node.type === 'text') out += escapeText(node.text ?? '', inCell);
    else out += `{${String(node.attrs?.body ?? '')}}`;
  });
  close(0);
  return out;
}

/** What a line must not start with, or Markdown reads it as a list, heading, quote, rule, table, or definition. */
const LINE_MARKERS = [
  /^[-+](?=\s|$)/,
  /^#(?=#{0,5}(?:\s|$))/,
  /^>/,
  /^[-=](?=[-=]*\s*$)/,
  /^(?=.*-)[|:-](?=[|:\s-]*$)/,
  /^\|/,
  /^<(?=[A-Za-z!?/])/,
  /^\[(?=[^\]]*\]:|[ xX]\](?:\s|$))/,
];

function escapeLine(line: string): string {
  const ordered = /^(\d{1,9})([.)])(?=\s|$)/.exec(line);
  if (ordered) return `${ordered[1]}${BACKSLASH}${line.slice(ordered[1]!.length)}`;
  return LINE_MARKERS.some((marker) => marker.test(line)) ? BACKSLASH + line : line;
}

function writeBlock(node: DocNode): string {
  const content = node.content ?? [];
  switch (node.type) {
    case 'bullet_list':
    case 'ordered_list': {
      const start = Number(node.attrs?.order ?? 1);
      return content
        .map((item, i) => {
          const marker = node.type === 'bullet_list' ? '- ' : `${start + i}. `;
          const [first, ...rest] = item.content ?? [];
          const pad = ' '.repeat(marker.length);
          // A list sits on the next line; anything else, and a numbered list Markdown wouldn't start there, takes a
          // blank line, which makes the item loose.
          const tail = rest
            .map((part, k) => {
              const next = isList(part) && (item.content![k]!.type !== 'table') && Number(part.attrs?.order ?? 1) === 1;
              return `${next ? '\n' : '\n\n'}${writeBlock(part).split('\n').map((l) => (l ? pad + l : l)).join('\n')}`;
            })
            .join('');
          return `${marker}${writeBlock(first!)}${tail}`;
        })
        .join('\n');
    }
    case 'table': {
      const rows = content.map((row) => (row.content ?? []).map((cell) => writeInline(cell.content?.[0]?.content ?? [], true)));
      const head = content[0]?.content ?? [];
      const delimiter = head.map((cell) => {
        const align = cell.attrs?.align;
        return align === 'left' ? ':---' : align === 'right' ? '---:' : align === 'center' ? ':---:' : '---';
      });
      const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
      const [header = [], ...body] = rows;
      return [line(header), `|${delimiter.join('|')}|`, ...body.map(line)].join('\n');
    }
    default:
      return writeInline(content, false).split('\n').map(escapeLine).join('\n');
  }
}

/** The stored text for an editor document: its settled form, written. */
export function serialize(doc: DocNode): string {
  return (settle(doc).content ?? [])
    .map((node, i) => (i === 0 ? '' : node.attrs?.attached ? '\n' : '\n\n') + (isEmptyParagraph(node) ? '' : writeBlock(node)))
    .join('');
}
