// What the create page tells the author when a part can't be taken (lib/create/tools.ts `whyNot`).
import type { WhyNot } from '#site/lib/create/tools.ts';

export const whyNotText = (why: WhyNot, type: string): string =>
  ({
    'wrong-kind': `A ${type} doesn't take this kind of part.`,
    'spellcasting-locked': 'Spellcasting is locked.',
    'has-spellcasting': 'The draft already has spellcasting. Remove it first.',
  })[why];

/** What the parts bin is for, by the parts a type's draft can take (`takes`). */
const PURPOSE: Readonly<Record<string, string>> = {
  creature: 'Take traits, actions, and spellcasting from a library entry.',
  spell: 'Take stat blocks from a library entry.',
  item: 'Take spells and stat blocks from a library entry.',
};

export const partsPurpose = (type: string): string => PURPOSE[type] ?? 'Take parts from a library entry.';
