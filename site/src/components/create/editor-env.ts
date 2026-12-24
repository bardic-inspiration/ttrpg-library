// What the forms' rules-text editors share (docs/site/create.md#the-editor-in-the-forms): the create page builds one environment from the
// ruleset, the library, and the draft's derived values, and every prose field reads it through this context.
import { createContext } from 'preact';
import type { SlotKind } from '#lib/slots.ts';
import type { TermMatcher } from '#lib/text.ts';
import type { TextRefs } from '#site/lib/entries/markdown.ts';
import type { DerivedCreature, Tables } from '#rulesets/dnd-5e-2024/types.ts';
import type { TextKind } from '#site/lib/create/skeletons.ts';
import type { SlotSpec } from '#site/lib/create/slots.ts';
import type { Lookups } from '#site/lib/rules/lookups.ts';
import type { MentionFinder, RefHit, SnippetItem, TokenItem } from '#site/components/shared/RulesTextEditor.tsx';

export interface EditorEnv {
  /** The type being created; only creature prose offers tokens and checks literal numbers. */
  type: string;
  tables?: Tables;
  /** The draft's derived values, a beat behind the typing. */
  derived?: DerivedCreature;
  tokenText?: (body: string) => string | undefined;
  tokens: TokenItem[];
  refs: (query: string) => RefHit[];
  refLabel: (body: string) => string | undefined;
  /** What the sheet's printed lines resolve `{ref:…}` against. */
  textRefs: TextRefs;
  /** The rules data's names for a base item's equipment and groups. */
  baseItem?: Lookups['base'];
  mentions: MentionFinder;
  /** The phrases and values `/` offers in a field of one kind. */
  snippets: (kind: TextKind) => SnippetItem[];
  /** What each kind of slot opens, in this type's prose. */
  slots?: Record<SlotKind, SlotSpec>;
  blocklist?: TermMatcher;
  srdNames?: ReadonlySet<string>;
}

export const EditorEnvContext = createContext<EditorEnv | null>(null);
