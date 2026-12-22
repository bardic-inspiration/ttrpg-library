// The ruleset's phrase skeletons as the editor's `/` items (docs/rulesets.md#the-ruleset-module): text whose `{slot:<kind>:<label>}`s
// the editor shows as chips to fill (docs/site/create.md#slots).
import { SLOT_TOKEN, slotBody } from '#lib/slots.ts';
import type { SnippetItem } from '#site/components/shared/RulesTextEditor.tsx';
import { SLOT_VALUES } from './slots.ts';

export interface Skeleton {
  id: string;
  label: string;
  types: string[];
  text: string;
}

/** A skeleton's text with every slot filled by `sample`, as the text rules read it. */
export const filled = (text: string, sample: string): string => text.replace(SLOT_TOKEN, sample);

/** What `/` inserts in the prose of `type`: the values that go in as one slot, then the skeletons. A creature's damage and dice are its own tokens. */
export const snippetsFor = (skeletons: Skeleton[], type: string): SnippetItem[] => [
  ...SLOT_VALUES.filter((value) => type !== 'creature' || (value.kind !== 'damage' && value.kind !== 'dice')).map((value) => ({
    id: `value-${value.kind}`,
    label: value.label,
    hint: value.hint,
    text: `{${slotBody(value)}}`,
  })),
  ...skeletons.filter((s) => s.types.includes(type)).map((s) => ({ id: s.id, label: s.label, hint: 'Phrase', text: s.text })),
];
