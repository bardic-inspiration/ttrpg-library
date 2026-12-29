// Renders the docs/content-model.md#text-fields markdown subset to HTML (docs/content-model.md#text-fields, docs/site/detail.md#detail-page). The
// validator already rejects everything outside the subset with the same
// `marked` lexer; rendering is sanitized anyway, so a construct that slipped
// through reads as its plain text, never as markup: raw HTML is escaped,
// links and images keep only their text, and headings read as paragraphs.
// Pipe tables render as one site-wide table (docs/site/templates.md#templates), inside a box that
// scrolls on its own when the table is wider than the text column; a bold
// line directly above a table is its title, rendered as the caption. A
// `{ref:<type>/<id>}` token renders as the target's current name, linked to
// its detail page, or a primitive's or group's anchor on its rules page, and
// `{ref:map/<id>#<zone-id>}` as "Map › Zone", linked to the zone's anchor on
// the map's page (docs/content-model.md#references): the only link text can carry.

import { renderToString } from 'preact-render-to-string';
import { Lexer, Marked, type Token, type TokenizerAndRendererExtension, type Tokens } from 'marked';
import { tableTitleAt } from '#lib/table-title.ts';
import { leadingRefToken, splitZone } from '#lib/refs.ts';
import { SLOT_TOKEN, slotLabel } from '#lib/slots.ts';
import { dieNode, dieOf } from '#site/icons/die.ts';
import { escapeMarkdown } from '#lib/wording/phrase.ts';
import { url } from '../url.ts';

export const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

/** What `{ref:…}` links resolve against: names by `<type>/<id>`, and the entry's ruleset (refs never cross one). */
export interface TextRefs {
  names: Map<string, string>;
  ruleset: string;
  /** Paths under the site base for targets that aren't entries: a primitive's or group's anchor on its rules page, a component's on its parent's page. */
  paths?: Map<string, string>;
  /** Render refs as their names rather than links (print and PNG capture, where links aren't interactive). */
  plain?: boolean;
  /** Targets with a name but no page of their own yet, such as an unsaved draft's parts: each reads as its name. */
  unlinked?: ReadonlySet<string>;
  /** Override the site base URL (used by Node build scripts outside Astro). */
  base?: string;
}

/** Parses a rule path `<ruleset>/rules/<page>/#<anchor>` into its page and anchor id, or undefined. */
export function parseRulePath(path: string): { ruleset: string; page: string; id: string } | undefined {
  const match = /^([^/]+)\/rules\/([^/#]+)\/#([^#]+)$/.exec(path.replace(/^\//, ''));
  return match ? { ruleset: match[1]!, page: match[2]!, id: match[3]! } : undefined;
}

/** The links for the text being rendered now; parsing is synchronous, so one at a time. */
let current: TextRefs | undefined;
/** Whether pipe-table cells in the text being rendered now draw dice icons (`withDice`). */
let currentTableDice = false;

interface RefToken {
  type: 'ref';
  raw: string;
  key: string;
  id: string;
  /** Display text, `{ref:<key> <text>}`, read in place of the target's name. */
  display?: string;
}

/** A ref's display text or name, or its id when the name isn't known (validation makes that rare). */
const refName = (token: RefToken): string => token.display ?? current?.names.get(token.key) ?? token.id;

const refExtension: TokenizerAndRendererExtension = {
  name: 'ref',
  level: 'inline',
  start: (src: string) => {
    const i = src.indexOf('{ref:');
    return i === -1 ? undefined : i;
  },
  tokenizer(src: string) {
    const token = leadingRefToken(src);
    if (!token) return undefined;
    const display = token.text === undefined ? {} : { display: token.text };
    return { type: 'ref', raw: token.raw, key: token.key, id: token.key.slice(token.key.indexOf('/') + 1), ...display } satisfies RefToken;
  },
  renderer(token) {
    const ref = token as unknown as RefToken;
    const name = escapeHtml(refName(ref));
    if (!current?.names.has(ref.key) || current.plain || current.unlinked?.has(ref.key)) return name;
    const { key, zone } = splitZone(ref.key);
    const path = current.paths?.get(ref.key) ?? `${current.ruleset}/${key}/${zone === undefined ? '' : `#zone-${zone}`}`;
    const clean = path.startsWith('/') ? path.slice(1) : path;
    const href = current.base !== undefined ? `${current.base}${clean}` : url(path);
    return `<a class="ref-link" href="${escapeHtml(href)}">${name}</a>`;
  },
};

const LEADING_SLOT = new RegExp(`^${SLOT_TOKEN.source}`);

/** A value a draft's phrase still needs (docs/site/create.md#slots), as its label in brackets. Only a draft holds one: the validator refuses it in an entry. */
const slotExtension: TokenizerAndRendererExtension = {
  name: 'slot',
  level: 'inline',
  start: (src: string) => {
    const i = src.indexOf('{slot:');
    return i === -1 ? undefined : i;
  },
  tokenizer(src: string) {
    const match = LEADING_SLOT.exec(src);
    return match ? { type: 'slot', raw: match[0], text: `‹${slotLabel(match[1]!)}›` } : undefined;
  },
  renderer: (token) => `<span class="text-slot">${escapeHtml(String(token.text))}</span>`,
};

/** The words a reader sees in inline tokens, with each ref as its target's name. */
const plain = (tokens: Token[]): string =>
  tokens
    .map((t) => {
      if (t.type === 'ref') return refName(t as unknown as RefToken);
      const kids = (t as { tokens?: Token[] }).tokens;
      if (kids) return plain(kids);
      return 'text' in t && typeof t.text === 'string' ? t.text : '';
    })
    .join('');

type TitledTable = Tokens.Table & { title?: Tokens.Strong; repeatsHeading?: boolean };

const marked = new Marked({
  gfm: true,
  extensions: [refExtension, slotExtension],
  renderer: {
    html({ text }: Tokens.HTML | Tokens.Tag) {
      return escapeHtml(text);
    },
    link({ tokens }: Tokens.Link) {
      return this.parser.parseInline(tokens);
    },
    image({ text }: Tokens.Image) {
      return escapeHtml(text);
    },
    heading({ tokens }: Tokens.Heading) {
      return `<p>${this.parser.parseInline(tokens)}</p>\n`;
    },
    table({ header, rows, title, repeatsHeading }: TitledTable) {
      const cell = (c: Tokens.TableCell, tag: 'th' | 'td') => {
        // A one-word cell, such as a die range "9–10", never breaks at its dash.
        const text = plain(c.tokens).trim();
        const single = !/\s/.test(c.text.trim());
        const classes = [
          c.align && `md-table__cell--${c.align}`,
          single && 'md-table__cell--nowrap',
          // Keep a short quantity with its unit. A sentence needs room to wrap in its own column.
          !single && (/^\d[\d,.]*\s+\p{L}{1,5}\.?$/u.test(text) || (tag === 'th' && text.length <= 12)) && 'md-table__cell--short',
          text.length >= 60 && /\s/.test(text) && 'md-table__cell--prose',
        ].filter(Boolean);
        const die = tag === 'th' ? dieOf(plain(c.tokens)) : undefined;
        const inline = this.parser.parseInline(c.tokens);
        const content = die ? renderToString(dieNode({ die, label: die.toUpperCase() })) : currentTableDice ? withDice(inline) : inline;
        const attrs = (tag === 'th' ? ' scope="col"' : '') + (classes.length ? ` class="${classes.join(' ')}"` : '');
        return `<${tag}${attrs}>${content}</${tag}>`;
      };
      // A titled table is labeled by its title; an untitled one by its column headers.
      const label = title ? plain(title.tokens) : header.map((c) => plain(c.tokens)).join(', ');
      const caption = title ? `<caption${repeatsHeading ? ' class="visually-hidden"' : ''}>${this.parser.parseInline(title.tokens)}</caption>` : '';
      const head = `<thead><tr>${header.map((c) => cell(c, 'th')).join('')}</tr></thead>`;
      const body = `<tbody>${rows.map((row) => `<tr>${row.map((c) => cell(c, 'td')).join('')}</tr>`).join('')}</tbody>`;
      // Focusable and labeled, so a keyboard can scroll it when it overflows.
      return `<div class="md-table" role="region" tabindex="0" aria-label="Table: ${escapeHtml(label)}"><table>${caption}${head}${body}</table></div>\n`;
    },
  },
});

/**
 * Plain text made safe to splice into markdown, so a name like "Bite *Hot*"
 * reads as written: every character markdown could treat as syntax is
 * backslash-escaped.
 */
/**
 * Rendered text with each die it names ("1d8", "2d6") drawn as the site's die art
 * (icons/die.ts): each die of a roll is a drawing of its own. Only text between tags is read, so
 * an attribute is never rewritten.
 */
export function withDice(html: string): string {
  return html
    .split(/(<[^>]*>)/)
    .map((part) =>
      part.startsWith('<')
        ? part
        : part.replace(/\b(\d*)(d(?:4|6|8|10|12|20))\b/gi, (_match, count: string, die: string) => {
            const n = Math.max(1, Number(count) || 1);
            const node = renderToString(dieNode({ die: die.toLowerCase(), label: die.toUpperCase() }));
            return n >= 3 ? `${n}${node}` : node.repeat(n);
          }),
    )
    .join('');
}

export { escapeMarkdown };

/**
 * A text led by its bold-italic name. A text that opens with a list, a table, or a directive starts on the
 * line under the name, since none of them can follow it on its line.
 */
export function runIn(label: string, text: string): string {
  const first = new Lexer().lex(text)[0]?.type;
  const block = text.startsWith(':::') || first === 'list' || first === 'table';
  return `***${escapeMarkdown(label)}.***${block ? '\n\n' : ' '}${text}`;
}

/** Renders with `refs` as the current link context, restoring the previous one after. */
function withRefs(refs: TextRefs | undefined, render: () => string, tableDice = false): string {
  const previous = current;
  const previousTableDice = currentTableDice;
  current = refs;
  currentTableDice = tableDice;
  try {
    return render();
  } finally {
    current = previous;
    currentTableDice = previousTableDice;
  }
}

/** HTML for a markdown-subset text field that reads inline, inside a line: no paragraph wrapper. */
export const renderInlineMarkdown = (text: string, refs?: TextRefs): string =>
  withRefs(refs, () => marked.parseInline(text, { async: false }));

/** Moves each table title (docs/content-model.md#tables-in-text) from its paragraph onto the table it titles. */
function attachTableTitles(tokens: Token[], sectionHeading?: string): Token[] {
  return tokens.flatMap((token, i) => {
    const title = tableTitleAt(tokens, i);
    if (title) {
      const table = tokens.slice(i + 1).find((t) => t.type === 'table') as TitledTable;
      table.title = title;
      table.repeatsHeading = sectionHeading !== undefined && sectionHeading === plain(title.tokens);
      return [];
    }
    return [token];
  });
}

export interface MarkdownOptions {
  /** Keep a matching caption as the table's accessible name without repeating the section heading on screen. */
  sectionHeading?: string;
  /** Draw each bullet list as the site's throughline list (`.throughline`, docs/styling.md#shared-components), as a rules page does. */
  throughline?: boolean;
  /** Render each top-level list as numbered (`true`) or bulleted (`false`), whichever way it's written; nested lists stay as written. */
  ordered?: boolean;
  /** Draw dice icons (`withDice`) inside pipe-table cells, leaving body prose as plain text. */
  tableDice?: boolean;
}

/** HTML for a markdown-subset text field. `refs` turns `{ref:…}` tokens into links. */
export const renderMarkdown = (text: string, refs?: TextRefs, options: MarkdownOptions = {}): string => {
  const tokens = marked.lexer(text);
  if (options.ordered !== undefined) {
    for (const token of tokens) {
      if (token.type === 'list') {
        token.ordered = options.ordered;
        token.start = options.ordered ? 1 : '';
      }
    }
  }
  const html = withRefs(refs, () => marked.parser(attachTableTitles(tokens, options.sectionHeading)), options.tableDice === true);
  return options.throughline ? html.replaceAll('<ul>', '<ul class="throughline">') : html;
};
