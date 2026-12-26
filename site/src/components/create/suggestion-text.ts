// The words of a suggestion chip (docs/site/create.md#suggestions): what the chip says, and the reason shown when it is
// clicked. `lib/create/suggestions.ts` holds the numbers; the wording lives here.
import { signed } from '#rulesets/dnd-5e-2024/derive.ts';
import { COLUMN_LABEL, type SuggestionChip, type Uncounted } from '#site/lib/create/suggestions.ts';

/** "Not counted: Fire Aura (3d6), 4 spells." */
export function uncountedText({ sources, spells }: Uncounted): string {
  const parts = [...sources.map((s) => `${s.name} (${s.dice.join(' + ')})`), ...(spells ? [`${spells} ${spells === 1 ? 'spell' : 'spells'}`] : [])];
  return `Not counted: ${parts.join(', ')}.`;
}

const plain = (rarity: string): string => rarity.replace('-', ' ');

export function chipText(chip: SuggestionChip): { label: string; detail: string; use?: string } {
  const { column, target, actual, estimate, chosen, miss, pieces = [], dex = 0, strong, concentration } = chip.facts;
  if (chip.kind === 'armor') {
    const names = pieces.map((p) => p.name).join(' and ');
    const bare = pieces.every((p) => p.name === 'shield');
    const parts = [...(bare ? ['no armor 10'] : []), ...pieces.map((p) => `${p.name} ${p.name === 'shield' ? signed(p.ac) : p.ac}`), ...(dex ? [`Dexterity ${signed(dex)}`] : [])].join(', ');
    return {
      label: `${names.charAt(0).toUpperCase()}${names.slice(1)} ${pieces.length > 1 ? 'give' : 'gives'} ${target}`,
      detail: `By the equipment rules: ${parts}. The AC says ${actual}.`,
      use: `Use ${target}`,
    };
  }
  if (chip.kind === 'column') {
    const name = COLUMN_LABEL[column!];
    return {
      label: miss ? `${name} ${actual} is ${miss.side} CR ${chosen}'s ${miss.limit}` : `${name} ${actual} reads as about CR ${estimate}`,
      detail: `CR ${chosen} targets ${name} ${target}; this creature has ${actual}. Its numbers read as about CR ${estimate}.`,
    };
  }
  if (chip.kind === 'level') {
    return {
      label: `Damage reads as level ${estimate}`,
      detail: `Damage of ${actual} is about a level ${estimate} spell (${target} damage); this one is level ${chosen}.${concentration ? ' Damage that repeats usually takes Concentration.' : ''}`,
    };
  }
  if (chip.kind === 'attunement') {
    const why = strong && 'bonus' in strong ? `a +${strong.bonus} bonus` : `a level ${strong?.spellLevel} spell`;
    return { label: 'Usually requires attunement', detail: `An item with ${why} usually requires attunement. Leave it off if you mean it.` };
  }
  return {
    label: `Its numbers read as ${plain(estimate)}`,
    detail: `The item's charges, spells, bonus, and extra damage fit the ${plain(target)} row of the balance targets; it is marked ${plain(chosen)}.`,
  };
}
