// A class's training as its form builds it (docs/site/create.md#the-class-form): the armor, weapons, and tools chosen, and the
// words the class prints for them, in the SRD's wording. Armor and weapons are stored twice, as data (`training.start`) and as
// printed (`armor`, `weapons`), so the words follow the data until the author writes their own. Tools are only words, which
// `readTools` reads back.
import type { ClassStats } from '#rulesets/dnd-5e-2024/types.ts';
import { list, toPlain } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { ARMOR_GROUPS } from '#site/components/create/page/rules-fields.ts';

type Training = ClassStats['training']['start'];
export type ArmorGroup = NonNullable<Training['armor']>[number];
export type WeaponTraining = NonNullable<Training['weapons']>[number];
export type WeaponGroup = WeaponTraining['group'];

export const NO_TRAINING = 'None';

export const ARMOR_ORDER = ARMOR_GROUPS.map((group) => group.id);
const ARMOR_WORDS: Record<Exclude<ArmorGroup, 'shields'>, string> = { 'light-armor': 'Light', 'medium-armor': 'Medium', 'heavy-armor': 'Heavy' };
export const WEAPON_ORDER = ['simple-weapons', 'martial-weapons'] as const satisfies readonly WeaponGroup[];
const WEAPON_WORDS: Record<WeaponGroup, string> = { 'simple-weapons': 'Simple', 'martial-weapons': 'Martial' };

/** "A", "A and B", "A, B, and C". */
const series = (items: readonly string[], join: 'and' | 'or'): string => toPlain(list([...items], join));

/** `picked` with `item` on or off, in the order of `all`. */
export const toggled = <T>(picked: readonly T[], item: T, on: boolean, all: readonly T[]): T[] =>
  all.filter((each) => (each === item ? on : picked.includes(each)));

/** "Light and Medium armor and Shields". */
export function armorText(groups: readonly ArmorGroup[]): string {
  const worn = ARMOR_ORDER.flatMap((group) => (group !== 'shields' && groups.includes(group) ? [ARMOR_WORDS[group]] : []));
  const parts = [...(worn.length ? [`${series(worn, 'and')} armor`] : []), ...(groups.includes('shields') ? ['Shields'] : [])];
  return parts.join(' and ') || NO_TRAINING;
}

/** "Simple weapons and Martial weapons that have the Finesse or Light property"; `nameOf` names a weapon property's ref. */
export function weaponsText(weapons: readonly WeaponTraining[], nameOf: (ref: string) => string): string {
  if (weapons.length === 0) return NO_TRAINING;
  if (weapons.every((weapon) => !weapon.properties?.length)) return `${series(weapons.map((weapon) => WEAPON_WORDS[weapon.group]), 'and')} weapons`;
  return series(
    weapons.map((weapon) => {
      const only = (weapon.properties ?? []).map(({ ref }) => nameOf(ref));
      return `${WEAPON_WORDS[weapon.group]} weapons${only.length ? ` that have the ${series(only, 'or')} property` : ''}`;
    }),
    'and',
  );
}

/** Every combination of `all`, for reading printed words back. */
const subsets = <T>(all: readonly T[]): T[][] => all.reduce<T[][]>((sets, item) => [...sets, ...sets.map((set) => [...set, item])], [[]]);

/** The armor chosen: the data, or what the printed words say while there is none. */
export const armorOf = (stats: ClassStats): ArmorGroup[] => stats.training.start.armor ?? subsets(ARMOR_ORDER).find((set) => armorText(set) === stats.armor) ?? [];

/** The weapons chosen: the data, or what the printed words say while there is none. */
export const weaponsOf = (stats: ClassStats): WeaponTraining[] =>
  stats.training.start.weapons ??
  subsets(WEAPON_ORDER).map((set) => set.map((group): WeaponTraining => ({ group }))).find((set) => weaponsText(set, String) === stats.weapons) ??
  [];

/** `stats` trained as `next` when the class is its character's first, its printed words following unless the author wrote their own. */
export function withTraining(stats: ClassStats, next: Training, nameOf: (ref: string) => string): ClassStats {
  const armor = next.armor ?? [];
  const weapons = next.weapons ?? [];
  const follows = (words: string, now: string) => !words || words === now;
  return {
    ...stats,
    training: { ...stats.training, start: { ...(weapons.length > 0 && { weapons }), ...(armor.length > 0 && { armor }) } },
    armor: follows(stats.armor, armorText(armorOf(stats))) ? armorText(armor) : stats.armor,
    weapons: follows(stats.weapons, weaponsText(weaponsOf(stats), nameOf)) ? weaponsText(weapons, nameOf) : stats.weapons,
  };
}

/** The kinds of tool a class may let its player choose among, by their equipment refs. */
export const TOOL_KINDS = [
  { ref: 'equipment/artisans-tools', name: "Artisan's Tools", plural: "Artisan's Tools" },
  { ref: 'equipment/gaming-set', name: 'Gaming Set', plural: 'Gaming Sets' },
  { ref: 'equipment/musical-instrument', name: 'Musical Instrument', plural: 'Musical Instruments' },
] as const;

/** A class's tools: the ones it names, and how many its player chooses among some kinds. */
export interface ToolTraining {
  named: string[];
  choose: number;
  kinds: string[];
}

const REF = /\{ref:(equipment\/[a-z0-9-]+)\}/g;

/** "{ref:equipment/thieves-tools}", "Choose 3 Musical Instruments", "Choose one type of … or …", or undefined for no tools. */
export function toolsText({ named, choose, kinds }: ToolTraining): string | undefined {
  const given = series(named.map((ref) => `{ref:${ref}}`), 'and');
  const only = kinds.length === 1 && choose > 1 ? TOOL_KINDS.find((kind) => kind.ref === kinds[0]) : undefined;
  const picked = kinds.length === 0 ? '' : only ? `${choose} ${only.plural}` : `${choose === 1 ? 'one type' : `${choose} types`} of ${series(kinds.map((ref) => `{ref:${ref}}`), 'or')}`;
  if (!picked) return given || undefined;
  return given ? `${given}, and choose ${picked}` : `Choose ${picked}`;
}

/** The tools `text` names, or undefined for words `toolsText` doesn't write. A closing "(see …)" reads the same without it. */
export function readTools(text: string | undefined): ToolTraining | undefined {
  const words = (text ?? '').replace(/\s*\(see [^)]*\)$/, '');
  const [, given = '', picked] = /^(.*?)(?:(?:, and c|^C)hoose (.*))?$/s.exec(words)!;
  const refs = (part: string) => [...part.matchAll(REF)].map((match) => match[1]!);
  const count = picked === undefined ? undefined : /^(one|\d+) /.exec(picked)?.[1];
  const plural = TOOL_KINDS.find((kind) => picked === `${count} ${kind.plural}`);
  const read: ToolTraining = {
    named: refs(given),
    choose: count === undefined || count === 'one' ? 1 : Number(count),
    kinds: plural ? [plural.ref] : refs(picked ?? ''),
  };
  return (toolsText(read) ?? '') === words ? read : undefined;
}
