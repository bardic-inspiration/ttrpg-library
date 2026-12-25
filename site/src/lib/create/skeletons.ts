// The ruleset's phrase skeletons as the editor's `/` items (docs/rulesets.md#the-ruleset-module): text whose `{slot:<kind>:<label>}`s
// the editor shows as chips to fill (docs/site/create.md#slots).
import { SLOT_TOKEN, slotBody } from '#lib/slots.ts';
import type { SnippetItem } from '#site/components/shared/RulesTextEditor.tsx';
import { SLOT_VALUES } from './slots.ts';

/**
 * What a text field of a form is for, which decides what `/` offers in it: rules text, a spell's higher-level slot or cantrip
 * upgrade box, a requirement or other bookkeeping, or flavour.
 */
export type TextKind = 'rules' | 'higher-level' | 'cantrip-upgrade' | 'note' | 'lore' | 'line';

export interface Skeleton {
  id: string;
  label: string;
  types: string[];
  /** The kinds of field that offer it, first in their menu. Without it, it is for rules text. */
  fields?: TextKind[];
  keywords?: string[];
  text: string;
}

/** A skeleton's text with every slot filled by `sample`, as the text rules read it. */
export const filled = (text: string, sample: string): string => text.replace(SLOT_TOKEN, sample);

/** A creature's attacks and breaths are actions, with fields of their own, so a search for one says so. */
const ATTACKS_NOTE: SnippetItem = { id: 'note-attacks', label: 'Attacks are added under Actions.', keywords: ['attack', 'breath'], text: '', note: true };

/**
 * What `/` inserts in a field of `kind` in `type`'s form: the field's own phrases, then the values that go in as one slot, then the
 * other phrases. A creature's damage and dice are its own tokens. Flavour takes neither.
 */
export function snippetsFor(skeletons: Skeleton[], type: string, kind: TextKind): SnippetItem[] {
  if (kind === 'lore' || kind === 'line') return [];
  const phrases = skeletons.filter((s) => s.types.includes(type) && (s.fields ?? ['rules']).includes(kind));
  const phrase = (s: Skeleton): SnippetItem => ({ id: s.id, label: s.label, hint: 'Phrase', text: s.text, ...(s.keywords && { keywords: s.keywords }), ...(s.fields && { first: true }) });
  const values = SLOT_VALUES.filter((value) => type !== 'creature' || (value.kind !== 'damage' && value.kind !== 'dice')).map(
    (value): SnippetItem => ({ id: `value-${value.kind}`, label: value.label, hint: value.hint, keywords: value.keywords, text: `{${slotBody(value)}}` }),
  );
  return [
    ...phrases.filter((s) => s.fields).map(phrase),
    ...values,
    ...phrases.filter((s) => !s.fields).map(phrase),
    ...(type === 'creature' && kind === 'rules' ? [ATTACKS_NOTE] : []),
  ];
}

interface Searched {
  label: string;
  hint?: string;
  keywords?: readonly string[];
  /** Listed before what a search matches as well as it. */
  lead?: boolean;
}

/** How well an item matches: at its label's start, at a word's start, in its hint, in a keyword, or only inside a word. */
function rank({ label, hint, keywords }: Searched, needle: string): number | undefined {
  const name = label.toLowerCase();
  if (name.startsWith(needle)) return 0;
  if (name.split(/[\s(-]+/).some((word, i) => i > 0 && name.slice(name.indexOf(word)).startsWith(needle))) return 1;
  if (hint?.toLowerCase().includes(needle)) return 2;
  if (keywords?.some((word) => word.startsWith(needle))) return 3;
  return name.includes(needle) ? 4 : undefined;
}

/** The items a query finds, best match first; among equals, those that lead, then in their own order. */
export function rankItems<T extends Searched>(items: readonly T[], query: string): T[] {
  const needle = query.toLowerCase();
  if (!needle) return [...items];
  return items
    .flatMap((item) => {
      const at = rank(item, needle);
      return at === undefined ? [] : [{ item, at }];
    })
    .sort((a, b) => a.at - b.at || Number(Boolean(b.item.lead)) - Number(Boolean(a.item.lead)))
    .map(({ item }) => item);
}
