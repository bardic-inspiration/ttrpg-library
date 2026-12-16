// The words of a suggestion chip (docs/site/create.md#suggestions): what the chip says, and the reason shown when it is
// clicked. `lib/create/suggestions.ts` holds the numbers; the wording lives here.
import { COLUMN_LABEL, type SuggestionChip } from '#site/lib/create/suggestions.ts';

const plain = (rarity: string): string => rarity.replace('-', ' ');

export function chipText(chip: SuggestionChip): { label: string; detail: string } {
  const { column, target, actual, estimate, chosen } = chip.facts;
  if (chip.kind === 'column') {
    const name = COLUMN_LABEL[column!];
    return {
      label: `${name} is off for CR ${chosen}`,
      detail: `CR ${chosen} targets ${name} ${target}; this creature has ${actual}. Its numbers read as about CR ${estimate}.`,
    };
  }
  if (chip.kind === 'level') {
    return {
      label: `Damage reads as level ${estimate}`,
      detail: `Damage of ${actual} is about a level ${estimate} spell (${target} damage); this one is level ${chosen}.`,
    };
  }
  return {
    label: `Its numbers read as ${plain(estimate)}`,
    detail: `The item's charges, spells, bonus, and extra damage fit the ${plain(target)} row of the balance targets; it is marked ${plain(chosen)}.`,
  };
}
