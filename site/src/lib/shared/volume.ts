// A volume's spine (docs/site/components.md#component-reference "Volume"): its widths, its grounds,
// and how words break into its panels' lines.

import { capitalize } from '#lib/wording/grammar.ts';

export const SPINE_WIDTHS = ['xs', 's', 'm', 'l', 'xl'] as const;
export type SpineWidth = (typeof SPINE_WIDTHS)[number];

/** A line of a spine's panel; `sup` is an ordinal's suffix ("5" "th" " Edition"). */
export interface SpineLine {
  text: string;
  sup?: string;
  rest?: string;
}

/**
 * A book's ground: `type` its type's accent, `binding` the sidebar's binding (the Variant Rules
 * group), `rule` the rules pages' brown.
 */
export type SpineTone = 'type' | 'binding' | 'rule';

/** The most characters a title's line holds before it breaks, and a series line's. */
export const TITLE_LINE = 10;
export const SERIES_LINE = 13;

const ORDINAL = /^(.*?\d)(st|nd|rd|th)\b(.*)$/;

/** One line of a panel, an ordinal's suffix raised. */
export const spineLine = (text: string): SpineLine => {
  const match = ORDINAL.exec(text);
  return match ? { text: match[1]!, sup: match[2]!, rest: match[3]! } : { text };
};

/**
 * Words as a spine's lines: "and" reads "&", each word capitalized, "&" starting a line with the
 * word after it, and words joined on a line while it holds at most `max` characters.
 */
export function spineLines(text: string, max: number): SpineLine[] {
  const words = text
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => (word.toLowerCase() === 'and' ? '&' : capitalize(word)));
  const tokens: string[] = [];
  for (let i = 0; i < words.length; i++) {
    if (words[i] === '&' && i + 1 < words.length) tokens.push(`& ${words[++i]}`);
    else tokens.push(words[i]!);
  }
  const lines: string[] = [];
  for (const token of tokens) {
    const last = lines.at(-1);
    if (last !== undefined && `${last} ${token}`.length <= max) lines[lines.length - 1] = `${last} ${token}`;
    else lines.push(token);
  }
  return lines.map(spineLine);
}

