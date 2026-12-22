// The markdown subset as an editor document (docs/site/create.md#the-rules-text-editor): `parse` reads a text field
// with the `marked` lexer the validator and the site use, and `serialize` writes it back in the form the
// library's own text takes, so `serialize(parse(text))` is `text`. The document is ProseMirror's JSON
// shape (`RulesTextEditor`'s schema), so the editor loads it with `Node.fromJSON`. Pure and Node-free.
import { Lexer, type Token, type Tokens } from 'marked';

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

const TOKEN = /\{([^{}]*)\}/g;

const text = (value: string, marks: DocMark[]): DocNode => (marks.length > 0 ? { type: 'text', text: value, marks } : { type: 'text', text: value });

/** A slot as drafts wrote it before slots had kinds: its label in angle quotes. */
const BRACKETED_SLOT = /‹([^‹›{}:\n]+)›/g;

/** The atom a token's inside makes. */
const atomType = (body: string): 'ref' | 'slot' | 'token' => (body.startsWith('ref:') ? 'ref' : body.startsWith('slot:') ? 'slot' : 'token');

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
    if (part !== '') out.push(text(part, marks));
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
  const content = block(new Lexer().lex(source));
  return { type: 'doc', content: content.length > 0 ? content : [paragraph([])] };
}

// --- Serializing -------------------------------------------------------------------------------

const MARK_OPEN: Record<DocMark['type'], string> = { em: '*', strong: '**' };
const ORDER: DocMark['type'][] = ['em', 'strong'];

const BACKSLASH = String.fromCharCode(92);

function escapeText(value: string, inCell: boolean): string {
  let out = value.replace(/[\\*_\x60]/g, (c) => BACKSLASH + c);
  if (inCell) out = out.replace(/\|/g, (c) => BACKSLASH + c);
  return out;
}

function serializeInline(nodes: DocNode[], inCell: boolean): string {
  let out = '';
  let open: DocMark['type'][] = [];
  const set = (want: DocMark['type'][]) => {
    let keep = 0;
    while (keep < open.length && keep < want.length && open[keep] === want[keep]) keep++;
    for (const mark of open.slice(keep).reverse()) out += MARK_OPEN[mark];
    for (const mark of want.slice(keep)) out += MARK_OPEN[mark];
    open = want;
  };
  for (const node of nodes) {
    const marks = ORDER.filter((m) => node.marks?.some((x) => x.type === m));
    if (node.type === 'hard_break') {
      set([]);
      out += node.attrs?.soft ? '\n' : '\\\n';
      continue;
    }
    set(marks);
    if (node.type === 'token' || node.type === 'ref' || node.type === 'slot') out += `{${String(node.attrs?.body ?? '')}}`;
    else out += escapeText(node.text ?? '', inCell);
  }
  set([]);
  return out;
}

const LEADING = /^(?:[-+*>#]\s|\d+[.)]\s)/;

function serializeBlock(node: DocNode): string {
  const content = node.content ?? [];
  switch (node.type) {
    case 'paragraph': {
      const line = serializeInline(content, false);
      return LEADING.test(line) ? BACKSLASH + line : line;
    }
    case 'bullet_list':
    case 'ordered_list': {
      const start = Number(node.attrs?.order ?? 1);
      return content
        .map((item, i) => {
          const marker = node.type === 'bullet_list' ? '- ' : `${start + i}. `;
          const [first, ...rest] = (item.content ?? []).map(serializeBlock);
          const pad = ' '.repeat(marker.length);
          const tail = rest.map((part) => `\n${part.split('\n').map((l) => (l ? pad + l : l)).join('\n')}`).join('');
          return `${marker}${first ?? ''}${tail}`;
        })
        .join('\n');
    }
    case 'table': {
      const rows = content.map((row) => (row.content ?? []).map((cell) => serializeInline(cell.content?.[0]?.content ?? [], true)));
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
      return serializeInline(content, false);
  }
}

/** The stored text for an editor document. */
export function serialize(doc: DocNode): string {
  const nodes = doc.content ?? [];
  let out = '';
  nodes.forEach((node, i) => {
    out += (i === 0 ? '' : node.attrs?.attached ? '\n' : '\n\n') + serializeBlock(node);
  });
  return out.replace(/\n+$/, '');
}
