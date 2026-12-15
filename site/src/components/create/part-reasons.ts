// What the create page tells the author when a part can't be taken (lib/create/tools.ts `whyNot`).
import type { WhyNot } from '#site/lib/create/tools.ts';

export const whyNotText = (why: WhyNot, type: string): string =>
  ({
    'wrong-kind': `A ${type} doesn't take this kind of part.`,
    'spellcasting-locked': 'Spellcasting is locked.',
    'has-spellcasting': 'The draft already has spellcasting. Remove it first.',
  })[why];
