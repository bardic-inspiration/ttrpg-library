// Text-field checks for every type (docs/content-model.md#text-fields, docs/licensing.md, docs/content-model.md#validation "All types"):
// the markdown subset, its pipe tables, and the blocklist.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Lexer, type Token, type Tokens } from 'marked';
import { tableTitleAt } from '#lib/table-title.ts';
import { splitDirectives } from '#lib/directives/parse.ts';
import { directive } from '#lib/directives/registry.ts';
import type { TermMatcher } from '#lib/text.ts';

/**
 * Constructs outside the docs/content-model.md#text-fields subset, by `marked` token type. The site renders
 * text with `marked` too, so the check sees the same structure as the reader.
 * `def` is a reference-link definition (`[x]: https://...`).
 */
const DISALLOWED: Record<string, string> = {
  heading: 'a heading',
  link: 'a link',
  def: 'a link',
  image: 'an image',
  html: 'HTML',
};

/**
 * Child tokens of a block or inline token, whatever key `marked` keeps them
 * under. A table's cells come back as `table_cell` blocks, so each cell's
 * words stay separate and its inline tokens are checked like any other.
 */
function children(token: Token): Token[] {
  if (token.type === 'table') {
    const table = token as Tokens.Table;
    return [table.header, ...table.rows].flat().map((cell) => ({ type: 'table_cell', raw: cell.text, tokens: cell.tokens }) as Token);
  }
  const t = token as Token & { tokens?: Token[]; items?: Token[] };
  return [...(t.tokens ?? []), ...(t.items ?? [])];
}

/**
 * The cells of one table line: the leading and trailing pipe trimmed, then
 * split on every pipe that isn't escaped (`\|` stays inside a cell).
 */
function cellCount(line: string): number {
  const trimmed = line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '');
  return trimmed.split(/(?<!\\)\|/).length;
}

/**
 * Shape problems in one pipe table (docs/content-model.md#tables-in-text). `marked` pads a short row
 * and drops a long row's extra cells, so the row lengths are counted from the
 * raw lines rather than from the parsed rows.
 */
function tableProblems(table: Tokens.Table): string[] {
  const problems: string[] = [];
  const columns = table.header.length;
  const lines = table.raw.replace(/\n+$/, '').split('\n');
  const rows = lines.slice(2);
  if (table.header.some((cell) => cell.text.trim() === '')) problems.push('a table header cell is empty');
  if (rows.length === 0) problems.push('a table has no rows under its header');
  rows.forEach((line, i) => {
    const count = cellCount(line);
    if (count !== columns) problems.push(`table row ${i + 1} has ${count} ${count === 1 ? 'cell' : 'cells'}; its header has ${columns}`);
  });
  return problems;
}

/**
 * A paragraph line that starts with a pipe: a table `marked` couldn't parse,
 * usually because the delimiter row (`|---|---|`) is missing or has a
 * different number of columns than the header.
 */
const BROKEN_TABLE_LINE = /^\s*\|/m;

/** The disallowed constructs in `text`, each once, in order of first appearance. */
export function markdownViolations(text: string): string[] {
  const found = new Set<string>();
  const visit = (tokens: Token[]) => {
    for (const token of tokens) {
      const name = DISALLOWED[token.type];
      if (name) found.add(name);
      else visit(children(token));
    }
  };
  visit(new Lexer().lex(text));
  return [...found];
}

/** A table title holds only plain words: no markup, links, or tokens, since it's also the table's label. */
const plainTitle = (title: Tokens.Strong): boolean =>
  title.tokens.every((t) => t.type === 'text' && !/[{}]/.test(t.raw));

/** Malformed pipe tables and table titles in `text`, one message per problem, in order. */
export function tableViolations(text: string): string[] {
  const found: string[] = [];
  const visit = (tokens: Token[]) => {
    for (const [i, token] of tokens.entries()) {
      const title = tableTitleAt(tokens, i);
      if (title) {
        if (!plainTitle(title)) found.push('a table title (a **bold** line directly above a table) holds only plain text');
      } else if (token.type === 'table') found.push(...tableProblems(token as Tokens.Table));
      else if (token.type === 'paragraph' && BROKEN_TABLE_LINE.test(token.raw)) {
        found.push('a line starts with "|" but isn\'t part of a table; a table needs a header row, then a delimiter row such as |---|---| with one cell per column');
      } else visit(children(token));
    }
  };
  visit(new Lexer().lex(text));
  return found;
}

/** One message per disallowed construct or malformed table in the markdown at `path`. */
function checkMarkdownPart(path: string, text: string): string[] {
  return [
    ...markdownViolations(text).map(
      (name) =>
        `${path}: ${name} is not allowed; text fields use only paragraphs, **bold**, *italic*, lists, line breaks, and pipe tables`,
    ),
    ...tableViolations(text).map((problem) => `${path}: ${problem}`),
  ];
}

/** Whether `body` is exactly one list: a list token and nothing but blank space around it. */
const isOneList = (body: string): boolean => {
  const tokens = new Lexer().lex(body).filter((t) => t.type !== 'space');
  return tokens.length === 1 && tokens[0]!.type === 'list';
};

/** Whether `body` is exactly one table: a table token and nothing but blank space around it. */
const isOneTable = (body: string): boolean => {
  const tokens = new Lexer().lex(body).filter((t) => t.type !== 'space');
  return tokens.length === 1 && tokens[0]!.type === 'table';
};

/**
 * One message per problem in the text at `path` (docs/content-model.md#directives): the parser's
 * problems, then for each directive its name (known, and in `allowed`), options (known, flag or
 * value as the registry says), and body (not empty, one list for a `list` body, one table for a `table` body). The markdown
 * check runs on each markdown segment and each directive body. `allowed` is the directives the
 * entry's type allows; it's empty for a field that takes none.
 */
export function checkMarkdown(path: string, text: string, allowed: ReadonlySet<string> = new Set()): string[] {
  const { segments, problems } = splitDirectives(text);
  const messages = problems.map((problem) => `${path}: ${problem}`);
  for (const segment of segments) {
    if (segment.kind === 'markdown') {
      messages.push(...checkMarkdownPart(path, segment.text));
      continue;
    }
    const where = `${path}: directive "${segment.name}" (line ${segment.line})`;
    const def = directive(segment.name);
    if (!def) {
      messages.push(`${where} is not a known directive`);
      continue;
    }
    if (!allowed.has(segment.name)) messages.push(`${where} is not allowed in this field; only some types allow it in their stats text`);
    for (const [option, value] of Object.entries(segment.options)) {
      const kind = Object.hasOwn(def.options, option) ? def.options[option] : undefined;
      if (!kind) messages.push(`${where} has an unknown option "${option}"`);
      else if (kind === 'flag' && value !== true) messages.push(`${where}: the option "${option}" is a flag and takes no value`);
      else if (kind === 'text' && value === true) messages.push(`${where}: the option "${option}" needs a value, as ${option}="…"`);
    }
    if (segment.body.trim() === '') messages.push(`${where} has an empty body`);
    else if (def.body === 'list' && !isOneList(segment.body)) messages.push(`${where} needs a body of exactly one list`);
    else if (def.body === 'table' && !isOneTable(segment.body)) messages.push(`${where} needs a body of exactly one table`);
    else messages.push(...checkMarkdownPart(path, segment.body));
  }
  return messages;
}

export const BLOCKLIST_FILE = 'config/blocklist.json';

/** Reads the blocklist: a JSON array of non-empty strings. */
export async function loadBlocklist(root: string): Promise<string[]> {
  const terms: unknown = JSON.parse(await readFile(join(root, BLOCKLIST_FILE), 'utf8'));
  if (!Array.isArray(terms) || !terms.every((t) => typeof t === 'string' && t.trim() !== '')) {
    throw new Error(`${BLOCKLIST_FILE} must be a JSON array of non-empty strings`);
  }
  return terms as string[];
}

/** Every string under `value` with its path, such as `stats.actions[0].text`. */
export function stringsIn(value: unknown, path: string): { path: string; text: string }[] {
  if (typeof value === 'string') return [{ path, text: value }];
  if (Array.isArray(value)) return value.flatMap((item, i) => stringsIn(item, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, item]) => stringsIn(item, path ? `${path}.${key}` : key));
  }
  return [];
}

/** A component has no `summary` (docs/content-model.md#components). */
type TextEntry = { name: string; summary?: string; description?: string; stats: unknown };

/** `name`, `summary`, `description`, and every string in `stats` (which holds `descriptors`), with their paths. */
const textFields = (entry: TextEntry): { path: string; text: string }[] => [
  { path: 'name', text: entry.name },
  ...(entry.summary === undefined ? [] : [{ path: 'summary', text: entry.summary }]),
  ...(entry.description === undefined ? [] : [{ path: 'description', text: entry.description }]),
  ...stringsIn(entry.stats, 'stats'),
];

/**
 * Placeholder markers (docs/content-model.md#validation): the all-caps ones as whole words and in
 * capitals only, so "to do" and "tbd" in prose pass, and "lorem ipsum" in any case.
 */
const PLACEHOLDER = /\b(?:TODO|TBD|FIXME|XXX)\b|\blorem ipsum\b/gi;
const isPlaceholder = (match: string): boolean => /^lorem ipsum$/i.test(match) || match === match.toUpperCase();

/** Placeholder text in any text-bearing field, one message per match (docs/content-model.md#validation). */
export function checkPlaceholders(entry: TextEntry): string[] {
  return textFields(entry).flatMap(({ path, text }) =>
    [...text.matchAll(PLACEHOLDER)]
      .map((m) => m[0])
      .filter(isPlaceholder)
      .map((match) => `${path}: "${match}" is placeholder text; write the entry's own text`),
  );
}

/**
 * The docs/licensing.md#blocklist blocklist over `name`, `summary`, `description`, and every string in
 * `stats` (which holds `descriptors`). `matches` is a `termMatcher` over the
 * blocklist. One message per match.
 */
export function checkBlocklist(entry: TextEntry, matches: TermMatcher): string[] {
  return textFields(entry).flatMap(({ path, text }) =>
    matches(text).map((match) => `${path}: "${match}" is on the blocklist (${BLOCKLIST_FILE}); use an SRD or original name`),
  );
}
