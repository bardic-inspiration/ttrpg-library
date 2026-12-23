// The random edits of the create forms' rules-text editor (issue #925, lens A): a sequence of edits made from a seed, so any failure
// replays from its number alone. The editor test (`tests/evaluate-create/random-editor.eval.ts`) and the browser run
// (`random-browser.ts`) play the same sequences. Positions are fractions of the text, so an edit means something whatever came before it,
// and a sequence with edits taken out still plays, which is how a failure is shrunk to the edits that cause it.

/** A small seeded generator (mulberry32): the same seed gives the same numbers everywhere. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Edit =
  | { do: 'type'; text: string }
  | { do: 'key'; key: string; mods?: ('Shift' | 'Control')[]; times?: number }
  | { do: 'caret'; at: number }
  | { do: 'select'; from: number; to: number }
  /** Types a space, the trigger, and what to search for, then takes the match with Enter. */
  | { do: 'insert'; trigger: '/' | '@'; query: string }
  /** Leaves the menu a trigger opened without taking anything. */
  | { do: 'abandon'; trigger: '/' | '@' }
  /** Opens the nth chip and fills it, or closes it with Escape. */
  | { do: 'chip'; nth: number; how: 'fill' | 'escape' | 'remove' }
  | { do: 'cut' | 'copy' | 'paste' }
  /** Closes the card and opens it again from what was saved. */
  | { do: 'reopen' };

const WORDS = ['The target', 'takes', 'a creature', 'within 5 feet', 'until the', 'end', 'of', 'its next turn', '.', ',', 'and', 'saves', '1 minute', '-', '2.'];
/** Characters Markdown or the tokens give a meaning, typed only by the `odd` alphabet. */
const ODD = ['*', '**', '_', '\\', '|', '{', '}', '`', '# ', '> ', '+ ', '1) ', '<b>', '[a](b)', '~~x~~', '&amp;', '😀', '\u00a0', 'http://a.co', '---', '‹x›'];

export type Alphabet = 'plain' | 'odd';

export const SLASH_QUERIES = ['bulleted', 'numbered', 'table', 'run-in', 'area', 'ability', 'condition', 'duration', 'saving throw effect', 'save or condition', 'damage', 'dc', 'proficiency'];
export const AT_QUERIES = ['prone', 'poisoned', 'fireball'];

/** The edits of a seed, the same every time. */
export function edits(seed: number, length = 24, alphabet: Alphabet = 'plain'): Edit[] {
  const next = rng(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
  const one = (): Edit => {
    const roll = next();
    if (roll < 0.26) return { do: 'type', text: `${next() < 0.6 ? ' ' : ''}${alphabet === 'odd' && next() < 0.5 ? pick(ODD) : pick(WORDS)}` };
    if (roll < 0.31) return { do: 'key', key: 'Enter' };
    if (roll < 0.36) return { do: 'key', key: 'Enter', mods: ['Shift'] };
    if (roll < 0.47) return { do: 'insert', trigger: '/', query: pick(SLASH_QUERIES) };
    if (roll < 0.51) return { do: 'insert', trigger: '@', query: pick(AT_QUERIES) };
    if (roll < 0.54) return { do: 'abandon', trigger: pick(['/', '@'] as const) };
    if (roll < 0.62) return { do: 'chip', nth: Math.floor(next() * 4), how: pick(['fill', 'fill', 'escape', 'remove'] as const) };
    if (roll < 0.69) return { do: 'key', key: 'Backspace', times: 1 + Math.floor(next() * 6) };
    if (roll < 0.72) return { do: 'key', key: 'Delete', times: 1 + Math.floor(next() * 4) };
    if (roll < 0.77) return { do: 'caret', at: next() };
    if (roll < 0.82) return { do: 'select', from: next(), to: next() };
    if (roll < 0.85) return { do: 'cut' };
    if (roll < 0.87) return { do: 'copy' };
    if (roll < 0.9) return { do: 'paste' };
    if (roll < 0.92) return { do: 'key', key: pick(['b', 'i']), mods: ['Control'] };
    if (roll < 0.95) return { do: 'key', key: 'z', mods: ['Control'], times: 1 + Math.floor(next() * 3) };
    if (roll < 0.97) return { do: 'key', key: 'y', mods: ['Control'], times: 1 + Math.floor(next() * 2) };
    if (roll < 0.98) return { do: 'key', key: 'Tab' };
    return { do: 'reopen' };
  };
  return Array.from({ length }, one);
}

/** The shortest run of edits found that still fails: drops ever smaller stretches while `fails` holds. */
export async function shrink(list: Edit[], fails: (edits: Edit[]) => Promise<boolean>): Promise<Edit[]> {
  let now = list;
  for (let size = Math.ceil(now.length / 2); size >= 1; size = size === 1 ? 0 : Math.ceil(size / 2)) {
    for (let at = 0; at < now.length; ) {
      const without = [...now.slice(0, at), ...now.slice(at + size)];
      if (without.length < now.length && (await fails(without))) now = without;
      else at += size;
    }
  }
  return now;
}

/**
 * The likeliest cause of a break, read from the stored text, so one bug doesn't hide another. `other` is worth a look by hand.
 * - `cell-break`: a line break in a table cell, which splits the row.
 * - `break-at-end`: a line break that ends its paragraph, whose backslash is left behind.
 * - `escaped-number`: a paragraph that starts "2.", stored `\2.`, which Markdown doesn't read as an escape.
 * - `emphasis-at-edge`: bold or italic that starts or ends in a space or against a letter, whose asterisks print.
 * - `marker-after-break`, `marker-after-space`, `marker-alone`: a line that starts as a list would, and becomes one.
 * - `four-spaces`: a line that starts with four spaces, which Markdown reads as code.
 */
export function causeOf(text: string, prints: string): string {
  if (/(?:^|\n)\s*\|[^\n]*\\\n/.test(text)) return 'cell-break';
  if (/\\\s*(?:\n\s*(?:\n|- |\d+\. )|$)/.test(text)) return 'break-at-end';
  if (/(?:^|\n) *(?:- +|\d+\. +)*\\\d+[.)]/.test(text)) return 'escaped-number';
  if (/\*/.test(prints.replace(/\\\*/g, ''))) return 'emphasis-at-edge';
  if (/\\\n\s*(?:[-+*>#]\s|\d+[.)]\s)/.test(text)) return 'marker-after-break';
  if (/(?:^|\n)(?: *(?:- |\d+\. ) *)*(?:[-+]|\d+[.)])\s*(?=\n|$)/.test(text)) return 'marker-alone';
  if (/(?:^|\n)(?: +| *(?:- |\d+\. ) *)(?:[-+]|\d+[.)])\s/.test(text)) return 'marker-after-space';
  if (/(?:^|\n) {4,}\S/.test(text)) return 'four-spaces';
  return 'other';
}

/** One edit as a reader would say it. */
export function say(edit: Edit): string {
  switch (edit.do) {
    case 'type': return `type ${JSON.stringify(edit.text)}`;
    case 'key': return `${[...(edit.mods ?? []), edit.key].join('+')}${edit.times && edit.times > 1 ? ` ×${edit.times}` : ''}`;
    case 'caret': return `caret at ${edit.at.toFixed(2)}`;
    case 'select': return `select ${edit.from.toFixed(2)}–${edit.to.toFixed(2)}`;
    case 'insert': return `insert ${edit.trigger}${edit.query}`;
    case 'abandon': return `open and leave ${edit.trigger}`;
    case 'chip': return `chip ${edit.nth}: ${edit.how}`;
    default: return edit.do;
  }
}
