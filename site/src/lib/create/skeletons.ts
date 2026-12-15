// The ruleset's phrase skeletons as the editor's `/` items (docs/rulesets.md#the-ruleset-module): a `{slot:<label>}` hole becomes a
// `‹label›` the author fills, the first selected on insert and Tab moving to the next.
import type { SnippetItem } from '#site/components/shared/RulesTextEditor.tsx';

export interface Skeleton {
  id: string;
  label: string;
  types: string[];
  text: string;
}

const SLOT_HOLE = /\{slot:([^{}:]+)\}/g;

/** A skeleton's text with its holes as the editor shows them. */
export const withSlots = (text: string): string => text.replace(SLOT_HOLE, (_, label: string) => `‹${label}›`);

/** A skeleton's text with every hole filled by `sample`, as the text rules read it. */
export const filled = (text: string, sample: string): string => text.replace(SLOT_HOLE, sample);

/** The skeletons the prose of `type` offers. */
export const snippetsFor = (skeletons: Skeleton[], type: string): SnippetItem[] =>
  skeletons.filter((s) => s.types.includes(type)).map((s) => ({ id: s.id, label: s.label, hint: 'Skeleton', text: withSlots(s.text) }));
