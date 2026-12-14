// Directives in text (docs/content-model.md#directives): `:::name options` … `:::` blocks inside a
// text field, and the list default that turns a list into a timeline. One parser, so the validator
// and the site split text the same way. No site imports.

import { Lexer, type Tokens } from 'marked';

export type Segment =
  | { kind: 'markdown'; text: string }
  | { kind: 'directive'; name: string; options: Record<string, string | true>; body: string; line: number };

export interface Split {
  segments: Segment[];
  problems: string[];
}

const OPENING = /^:::([a-z][a-z0-9-]*)(?:[ \t]+(.*))?$/;
const CLOSING = /^:::[ \t]*$/;
const OPTION = /^([a-z][a-z0-9-]*)(?:="([^"]*)")?(?:[ \t]+|$)/;

/** The options on an opening line: bare flags and `key="value"`, or a problem when the rest isn't one. */
function parseOptions(rest: string, line: number, problems: string[]): Record<string, string | true> {
  const options: Record<string, string | true> = {};
  let remaining = rest.trim();
  while (remaining !== '') {
    const match = OPTION.exec(remaining);
    if (!match) {
      problems.push(`line ${line}: malformed directive options "${remaining}"; use a bare flag or key="value"`);
      break;
    }
    const [whole, key, value] = match as unknown as [string, string, string | undefined];
    if (Object.hasOwn(options, key)) problems.push(`line ${line}: the option "${key}" is given twice`);
    else options[key] = value ?? true;
    remaining = remaining.slice(whole.length);
  }
  return options;
}

/**
 * Splits `text` into markdown and directive segments, in order. A blank-only markdown stretch is
 * dropped. Problems (an unclosed, nested, stray, or malformed `:::` line) are reported rather than
 * thrown, with the line number, so the validator can name each.
 */
export function splitDirectives(text: string): Split {
  const segments: Segment[] = [];
  const problems: string[] = [];
  const lines = text.split('\n');
  let markdown: string[] = [];
  let open: { name: string; options: Record<string, string | true>; line: number; body: string[] } | undefined;
  const flush = () => {
    const joined = markdown.join('\n');
    if (joined.trim() !== '') segments.push({ kind: 'markdown', text: joined });
    markdown = [];
  };
  lines.forEach((raw, i) => {
    const line = i + 1;
    const isFence = raw.startsWith(':::');
    if (open) {
      if (!isFence) open.body.push(raw);
      else if (CLOSING.test(raw)) {
        segments.push({ kind: 'directive', name: open.name, options: open.options, body: open.body.join('\n'), line: open.line });
        open = undefined;
      } else problems.push(`line ${line}: a directive can't nest another; "${raw.trim()}" opens one inside "${open.name}" (line ${open.line})`);
      return;
    }
    if (!isFence) {
      markdown.push(raw);
      return;
    }
    if (CLOSING.test(raw)) {
      problems.push(`line ${line}: a closing ::: has no directive open`);
      return;
    }
    const match = OPENING.exec(raw);
    if (!match) {
      problems.push(`line ${line}: malformed directive line "${raw.trim()}"; write ":::name options" to open and ":::" to close`);
      return;
    }
    flush();
    open = { name: match[1]!, options: parseOptions(match[2] ?? '', line, problems), line, body: [] };
  });
  if (open) problems.push(`line ${open.line}: the directive "${open.name}" is never closed; end it with a line of ":::"`);
  flush();
  return { segments, problems };
}

/**
 * The list default: splits `markdown` around its top-level lists of two or more items and turns
 * each into a `timeline` directive with no options. A one-item list stays markdown, and so does the
 * text before, between, and after lists.
 */
export function listTimelines(markdown: string): Segment[] {
  const out: Segment[] = [];
  let pending = '';
  let line = 1;
  const flush = () => {
    if (pending.trim() !== '') out.push({ kind: 'markdown', text: pending.replace(/^\n+|\n+$/g, '') });
    pending = '';
  };
  for (const token of new Lexer().lex(markdown)) {
    if (token.type === 'list' && (token as Tokens.List).items.length >= 2) {
      flush();
      out.push({ kind: 'directive', name: 'timeline', options: {}, body: token.raw.replace(/\n+$/, ''), line });
    } else pending += token.raw;
    line += token.raw.split('\n').length - 1;
  }
  flush();
  return out;
}
