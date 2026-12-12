// A library card's subtitle (docs/site/gallery.md#gallery "Cards"): the type's card line when it has one, then
// the entry's own subtitle when it says more than the type's label and the summary. The type's list
// and the hover preview draw the same card from it.

import type { PhraseBook } from '#lib/wording/index.ts';
import { cardSubtitle } from '#site/rulesets/dnd-5e-2024/lib/subtitle.ts';
import { keyLine, keyLineKey, type KeyLineType } from '../entries/key-line.ts';
import type { LibraryRecord } from './config.ts';

/** The subtitle under a card's name, or undefined when it has none. `subtitle` is the entry's own, from its preview fragment. */
export function libraryCardSubtitle(
  book: PhraseBook | undefined,
  info: KeyLineType,
  record: Pick<LibraryRecord, 'facets' | 'summary'>,
  subtitle: string | undefined,
): string | undefined {
  const line = book?.sentences[keyLineKey(info.type, 'cardLine')] !== undefined ? keyLine(book, info, record.facets, 'cardLine') : undefined;
  return [line, cardSubtitle(subtitle, info.label, record.summary)].filter(Boolean).join(' · ') || undefined;
}
