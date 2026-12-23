// A test aid for the create forms' /evaluate rounds, lens B (rule coverage): for each rule of `rules.ts` a script can test on a
// finished entry, whether the entry breaks it. `library-breaks.ts` runs these over the library, since a warning that fires on SRD
// entries is wrong. Nothing here is a ruleset check, and the site doesn't import it.
import { abilityMod, deriveCreature, diceAverage } from '../../rulesets/dnd-5e-2024/derive.ts';
import { costInGp } from '../../rulesets/dnd-5e-2024/equipment.ts';
import { itemHints } from '../../rulesets/dnd-5e-2024/hints.ts';
import { tables } from '../../rulesets/dnd-5e-2024/index.ts';
import type { Ability, Action, BackgroundStats, ClassFeatureStats, ClassStats, CreatureStats, EquipmentStats, FeatStats, ItemStats, SpeciesStats, SpellStats, StartingOption, SubclassStats } from '../../rulesets/dnd-5e-2024/types.ts';

export interface LibraryEntry {
  type: string;
  id: string;
  name: string;
  author?: string;
  stats: unknown;
}
export interface Library {
  /** Every entry and rules primitive, by `<type>/<id>`. */
  get(key: string): LibraryEntry | undefined;
  /** An equipment group and each group over it, itself first. */
  groupsOf(group: string): string[];
}

/** What's wrong when the entry breaks the rule, `false` when it keeps it, and `undefined` when the rule doesn't apply to it. */
export type Verdict = string | false | undefined;
export interface LibraryBreak {
  type: string;
  breaks(entry: LibraryEntry, library: Library): Verdict;
}

// Creatures.
const ACTIONS = ['traits', 'actions', 'bonusActions', 'reactions'] as const;
const actionsOf = (s: CreatureStats): Action[] => [...ACTIONS.flatMap((list) => s[list] ?? []), ...(s.legendaryActions?.items ?? [])];
const PROSE = ['text', 'onHit', 'onFailure', 'onSuccess', 'onFailureOrSuccess'] as const;
export const proseOf = (a: Action): string => PROSE.map((field) => a[field] ?? '').join('\n');
const idOf = (ref: string): string => ref.slice(ref.indexOf('/') + 1);
const lower = (s: string): string => s.toLowerCase();

const SHIELD_NOTE = /(?:^|,\s*)shield$/i;
/** The SRD armor an Armor Class note names, and whether it adds a shield. */
export function armorOfNote(note: string | undefined, library: Library): { armor?: EquipmentStats['armor']; id?: string; shield: boolean } {
  const shield = SHIELD_NOTE.test(note ?? '');
  const id = lower((note ?? '').replace(SHIELD_NOTE, '')).trim().replace(/\s+/g, '-');
  const found = id ? library.get(`equipment/${id}`) : undefined;
  const armor = (found?.stats as EquipmentStats | undefined)?.armor;
  return { ...(armor && { armor, id }), shield };
}
/** The Armor Class armor gives at a Dexterity modifier (SRD 5.2 "Equipment": Armor table). */
export const armorClass = (armor: NonNullable<EquipmentStats['armor']>, dex: number, shield: boolean): number =>
  armor.ac + (armor.dex ? Math.min(dex, armor.dexMax ?? dex) : 0) + (shield ? 2 : 0);

const gearRefs = (s: CreatureStats): string[] => (s.gear ?? []).flatMap((g) => (typeof g === 'string' ? [] : [g.ref]));
const isAttack = (a: Action): boolean => a.kind.endsWith('attack');
/** The weapon an attack is named for ("Longsword", "Light Crossbow"). */
const weaponNamed = (a: Action, library: Library): LibraryEntry | undefined => {
  const found = library.get(`equipment/${lower(a.name).replace(/[^a-z0-9]+/g, '-')}`);
  return (found?.stats as EquipmentStats | undefined)?.weapon ? found : undefined;
};
const NUMBER = 'one|two|three|four|five|six|seven|eight|\\d+';

/** The attack names a Multiattack's text gives ("two Claw attacks", "using Bite or Claw in any combination"). */
export function multiattackNames(text: string): string[] {
  const plain = text.replace(/\{[^{}]*\}/g, ' ').replace(/[*_]/g, '');
  const counted = [...plain.matchAll(new RegExp(`\\b(?:${NUMBER})\\s+((?:[A-Z][\\w'’-]+)(?:\\s+[A-Z][\\w'’-]+)*)\\s+attacks?\\b`, 'g'))].map((m) => m[1]!);
  const using = [...plain.matchAll(/\busing ([A-Z][^.;]*?)(?: in any combination|[.;]|$)/g)].flatMap((m) => m[1]!.split(/,\s*(?:or\s+|and\s+)?|\s+or\s+|\s+and\s+/)).filter((n) => /^[A-Z][\w'’ -]+$/.test(n));
  return [...new Set([...counted, ...using].map((n) => n.trim().replace(/ (?:once|twice)(?: more| each)?$/, '')))];
}

const DAMAGE_WORD = 'Acid|Bludgeoning|Cold|Fire|Force|Lightning|Necrotic|Piercing|Poison|Psychic|Radiant|Slashing|Thunder';
/** Whether prose deals damage dice of its own: a `{dmg:…}` token. */
export const damageInProse = (text: string): string[] => [...text.matchAll(/\{dmg:(\d+d\d+)[^{}]*\}/g)].map((m) => m[1]!);

const creature = (breaks: (s: CreatureStats, library: Library, entry: LibraryEntry) => Verdict): LibraryBreak => ({ type: 'creature', breaks: (e, l) => breaks(e.stats as CreatureStats, l, e) });

// Spells and items.
const spell = (breaks: (s: SpellStats, library: Library, entry: LibraryEntry) => Verdict): LibraryBreak => ({ type: 'spell', breaks: (e, l) => breaks(e.stats as SpellStats, l, e) });
const item = (breaks: (s: ItemStats, library: Library, entry: LibraryEntry) => Verdict): LibraryBreak => ({ type: 'item', breaks: (e, l) => breaks(e.stats as ItemStats, l, e) });
const equipment = (breaks: (s: EquipmentStats, library: Library, entry: LibraryEntry) => Verdict): LibraryBreak => ({ type: 'equipment', breaks: (e, l) => breaks(e.stats as EquipmentStats, l, e) });
const cls = (breaks: (s: ClassStats, library: Library, entry: LibraryEntry) => Verdict): LibraryBreak => ({ type: 'class', breaks: (e, l) => breaks(e.stats as ClassStats, l, e) });
const background = (breaks: (s: BackgroundStats, library: Library, entry: LibraryEntry) => Verdict): LibraryBreak => ({ type: 'background', breaks: (e, l) => breaks(e.stats as BackgroundStats, l, e) });
const feat = (breaks: (s: FeatStats, library: Library, entry: LibraryEntry) => Verdict): LibraryBreak => ({ type: 'feat', breaks: (e, l) => breaks(e.stats as FeatStats, l, e) });
const species = (breaks: (s: SpeciesStats, library: Library, entry: LibraryEntry) => Verdict): LibraryBreak => ({ type: 'species', breaks: (e, l) => breaks(e.stats as SpeciesStats, l, e) });

const plainText = (text: string): string => text.replace(/\{ref:[a-z-]+\/([a-z0-9-]+)(?:\|([^{}]*))?\}/g, (_, id: string, label?: string) => label ?? id.replace(/-/g, ' '));
const SHAPES = 'cone|cube|cylinder|emanation|line|sphere';
/** The areas a text names: "20-foot-radius Sphere", "60-foot Cone". */
export const areasIn = (text: string): { size: number; shape: string }[] =>
  [...plainText(text).matchAll(new RegExp(`(\\d+)-foot(?:-radius|-long|-square)?,?(?: \\d+-foot-(?:wide|high|tall|thick))?,? (${SHAPES})\\b`, 'gi'))].map((m) => ({ size: Number(m[1]), shape: lower(m[2]!) }));
const firstDamage = (text: string): string | undefined => new RegExp(`(\\d+d\\d+)(?: \\+ [^.]{0,40}?)? (?:${DAMAGE_WORD})`).exec(text)?.[1];

/** The spell levels of the Spell Scroll table (SRD 5.2 "Magic Items A–Z"): the save DC and attack bonus a spell of a level gives. */
export const SCROLL: readonly { rarity: string; dc: number; attack: number }[] = [
  { rarity: 'common', dc: 13, attack: 5 }, { rarity: 'common', dc: 13, attack: 5 }, { rarity: 'uncommon', dc: 13, attack: 5 }, { rarity: 'uncommon', dc: 15, attack: 7 },
  { rarity: 'rare', dc: 15, attack: 7 }, { rarity: 'rare', dc: 17, attack: 9 }, { rarity: 'very-rare', dc: 17, attack: 9 }, { rarity: 'very-rare', dc: 18, attack: 10 },
  { rarity: 'very-rare', dc: 18, attack: 10 }, { rarity: 'legendary', dc: 19, attack: 11 },
];
const spellLevels = (s: ItemStats, library: Library) =>
  (s.spells ?? []).flatMap((row) => {
    const level = typeof row.spell === 'string' ? undefined : (library.get(row.spell.ref)?.stats as SpellStats | undefined)?.level;
    return level === undefined ? [] : [{ row, level }];
  });
const rollMean = (roll: string | number): number | undefined => {
  if (typeof roll === 'number') return roll;
  const m = /^(\d+d\d+)(?: \+ (\d+))?$/.exec(roll);
  return m ? diceAverage(m[1]!) + Number(m[2] ?? 0) : /^\d+$/.test(roll) ? Number(roll) : undefined;
};
const rollMost = (roll: string): number | undefined => {
  const m = /^(\d+)d(\d+)(?: \+ (\d+))?$/.exec(roll);
  return m ? Number(m[1]) * Number(m[2]) + Number(m[3] ?? 0) : /^\d+$/.test(roll) ? Number(roll) : undefined;
};
const RARITIES = ['common', 'uncommon', 'rare', 'very-rare', 'legendary'];
const bonusesOf = (s: ItemStats): number[] =>
  (s.modifiers ?? []).filter((m) => m.kind !== 'ability-set').flatMap((m) => (m.byVariant ? Object.values(m.byVariant) : m.value === undefined ? [] : [m.value]));

const properties = (s: EquipmentStats): string[] => (s.weapon?.properties ?? []).map((p) => idOf(p.ref));
const STEP = ['d4', 'd6', 'd8', 'd10', 'd12'];

// Classes: a feature's levels, by name.
const levelsNamed = (s: { features: { ref: string }[] }, library: Library, name: RegExp): number[] =>
  s.features.flatMap(({ ref }) => {
    const f = library.get(ref);
    return f && name.test(f.name) ? (f.stats as ClassFeatureStats).levels.map((l) => (typeof l === 'number' ? l : l.level)) : [];
  });
const STRONG: Ability[] = ['dex', 'con', 'wis'];
const falls = (values: readonly number[]): number => values.findIndex((v, i) => i > 0 && v < values[i - 1]!);

/** A starting-equipment option's worth in GP, or undefined when an item in it has no price to read. */
export function worth(option: StartingOption, library: Library): number | undefined {
  let total = option.gp ?? 0;
  for (const it of option.items ?? []) {
    if (typeof it === 'string') return undefined;
    const cost = (library.get(it.ref)?.stats as EquipmentStats | undefined)?.cost;
    if (!cost) return undefined;
    total += costInGp(cost) * (it.count ?? 1);
  }
  return Math.round(total * 100) / 100;
}

const HEIGHT = /about (\d+)(?:[–-](\d+))? feet/;
/** The most a creature of a size stands, in feet: the space the SRD's Size table gives it, with room over it. */
const HEIGHT_RANGE: Record<string, [number, number]> = { tiny: [0, 3], small: [2, 4], medium: [4, 8], large: [7, 16], huge: [12, 32], gargantuan: [20, 999] };

export const LIBRARY_BREAKS: Readonly<Record<string, LibraryBreak>> = {
  // Creature.
  'creature.ac-armor': creature((s, l) => {
    const { armor, shield, id } = armorOfNote(s.ac.note, l);
    if (!armor) return undefined;
    const by = armorClass(armor, abilityMod(s.abilities.dex), shield);
    return by !== s.ac.value && `AC ${s.ac.value}, ${id}${shield ? ' and shield' : ''} gives ${by}`;
  }),
  'creature.ac-unarmored': creature((s) => {
    if (s.ac.note !== undefined) return undefined;
    const by = 10 + abilityMod(s.abilities.dex);
    return by !== s.ac.value && `AC ${s.ac.value}, 10 + DEX is ${by}`;
  }),
  'creature.ac-below-dex': creature((s) => {
    const by = 10 + abilityMod(s.abilities.dex);
    return s.ac.value < by && `AC ${s.ac.value} is under 10 + DEX (${by})`;
  }),
  'creature.ac-gear': creature((s, l) => {
    const worn = gearRefs(s).flatMap((ref) => { const e = l.get(ref); return (e?.stats as EquipmentStats | undefined)?.armor ? [e!] : []; });
    const { armor, shield, id } = armorOfNote(s.ac.note, l);
    if (!armor && !shield && worn.length === 0) return undefined;
    const body = worn.filter((e) => (e.stats as EquipmentStats).group !== 'shields');
    if (armor && !body.some((e) => e.id === id)) return `the AC note says ${id}, which isn't in the gear`;
    if (shield && !worn.some((e) => (e.stats as EquipmentStats).group === 'shields')) return "the AC note says a shield, which isn't in the gear";
    return false;
  }),
  'creature.gear-armor-ac': creature((s, l) => {
    const worn = gearRefs(s).flatMap((ref) => { const e = l.get(ref); return (e?.stats as EquipmentStats | undefined)?.armor ? [e!.stats as EquipmentStats] : []; });
    if (worn.length === 0) return undefined;
    const body = worn.find((g) => g.group !== 'shields')?.armor;
    const shield = worn.some((g) => g.group === 'shields');
    const dex = abilityMod(s.abilities.dex);
    const by = body ? armorClass(body, dex, shield) : 10 + dex + (shield ? 2 : 0);
    return by !== s.ac.value && `AC ${s.ac.value}, its gear gives ${by}`;
  }),
  'creature.attack-gear': creature((s, l) => {
    const named = actionsOf(s).filter(isAttack).flatMap((a) => weaponNamed(a, l) ?? []);
    if (named.length === 0) return undefined;
    const missing = named.filter((w) => !gearRefs(s).includes(`equipment/${w.id}`));
    return missing.length > 0 && `attacks with ${missing.map((w) => w.name).join(', ')}, not in its gear`;
  }),
  'creature.gear-attack': creature((s, l) => {
    const held = gearRefs(s).filter((ref) => (l.get(ref)?.stats as EquipmentStats | undefined)?.weapon);
    if (held.length === 0) return undefined;
    const text = JSON.stringify(actionsOf(s)).toLowerCase();
    const unused = held.filter((ref) => !text.includes(l.get(ref)!.name.toLowerCase()) && !text.includes(ref));
    return unused.length > 0 && `carries ${unused.join(', ')} and never attacks with it`;
  }),
  'creature.weapon-damage': creature((s, l) => {
    const pairs = actionsOf(s).filter(isAttack).flatMap((a) => { const w = weaponNamed(a, l); return w ? [{ a, w: (w.stats as EquipmentStats).weapon! }] : []; });
    if (pairs.length === 0) return undefined;
    for (const { a, w } of pairs) {
      const d = a.damage?.[0];
      if (d?.type !== w.damage.type) return `${a.name} deals ${d?.type}, the weapon ${w.damage.type}`;
      const die = (dice?: string) => dice?.replace(/^\d+/, '');
      if (w.damage.dice && ![die(w.damage.dice), die(w.versatile)].includes(die(d?.dice))) return `${a.name} rolls ${d?.dice}, the weapon ${w.damage.dice}`;
    }
    return false;
  }),
  'creature.weapon-range': creature((s, l) => {
    const pairs = actionsOf(s).filter((a) => isAttack(a) && a.range).flatMap((a) => { const w = weaponNamed(a, l); const range = (w?.stats as EquipmentStats | undefined)?.weapon?.range; return range ? [{ a, range }] : []; });
    if (pairs.length === 0) return undefined;
    const off = pairs.find(({ a, range }) => a.range!.normal !== range.normal || a.range!.long !== range.long);
    return off ? `${off.a.name} ranges ${off.a.range!.normal}/${off.a.range!.long}, the weapon ${off.range.normal}/${off.range.long}` : false;
  }),
  'creature.multiattack-names': creature((s) => {
    const multi = (s.actions ?? []).find((a) => /^multiattack/i.test(a.name));
    if (!multi?.text) return undefined;
    const has = actionsOf(s).map((a) => lower(a.name));
    const missing = multiattackNames(multi.text).filter((n) => !has.some((h) => h === lower(n) || h.startsWith(`${lower(n)} (`) || `${h}s` === lower(n)));
    return missing.length > 0 && `Multiattack names ${missing.join(', ')}, which the creature lacks`;
  }),
  'creature.damage-in-prose': creature((s) => {
    const from = actionsOf(s).filter((a) => a.kind === 'other' && damageInProse(a.text ?? '').length > 0);
    return from.length > 0 ? `${from.map((a) => a.name).join(', ')} deals damage in its text` : false;
  }),
  'creature.attack-in-prose': creature((s) => {
    const from = actionsOf(s).filter((a) => /(?:Melee|Ranged|Melee or Ranged) Attack Roll:/i.test(proseOf(a)));
    return from.length > 0 ? `${from.map((a) => a.name).join(', ')} writes an attack as prose` : false;
  }),
  'creature.xp-prose-damage': creature((s) => {
    if (s.cr !== 0) return undefined;
    const fields = actionsOf(s).some((a) => (a.damage ?? []).length > 0);
    return !fields && actionsOf(s).some((a) => /\bdamage\b/i.test(proseOf(a)) && damageInProse(proseOf(a)).length > 0) && 'CR 0, 0 XP, and its text deals damage';
  }),
  'creature.hover-fly': creature((s) => (s.speed.hover ? s.speed.fly === undefined && 'hovers without a Fly Speed' : undefined)),
  'creature.resist-immune': creature((s) => {
    const immune = s.immunities?.damage ?? [];
    const lists = [immune, s.resistances ?? [], s.vulnerabilities ?? []].map((l) => new Set(l));
    if (lists.filter((l) => l.size > 0).length < 2) return undefined;
    const twice = [...lists[0]!, ...lists[1]!, ...lists[2]!].find((t, i, all) => all.indexOf(t) !== i);
    return twice !== undefined && `${twice} is in two of its lists`;
  }),
  'creature.lair-uses': creature((s) => {
    const inLair = s.legendaryActions?.usesInLair !== undefined || actionsOf(s).some((a) => /in lair/i.test(a.uses ?? ''));
    if (!inLair && !s.lair) return undefined;
    return inLair && !s.lair ? 'has more uses in a lair, and no lair' : false;
  }),
  'creature.range-long': creature((s) => {
    const ranged = actionsOf(s).filter((a) => a.range?.long !== undefined);
    if (ranged.length === 0) return undefined;
    const off = ranged.find((a) => a.range!.long! <= a.range!.normal);
    return off ? `${off.name}'s long range is ${off.range!.long}, its normal ${off.range!.normal}` : false;
  }),
  'creature.recharge-in-name': creature((s) => {
    const off = actionsOf(s).find((a) => /\(\s*(?:recharge|\d+\s*\/\s*day)/i.test(`${a.name} ${a.text ?? ''}`));
    return off ? `${off.name} writes its recharge or uses in words` : false;
  }),
  'creature.spell-attack-shown': creature((s, l) => {
    const c = s.spellcasting;
    if (!c) return undefined;
    const spells = [...(c.atWill ?? []), ...Object.values(c.perDay ?? {}).flatMap((x) => x ?? [])].flatMap((x) => (typeof x === 'string' ? [] : [l.get(x.ref)]));
    const attacks = spells.filter((x) => /spell attack/i.test((x?.stats as SpellStats | undefined)?.effect ?? ''));
    return attacks.length > 0 && !c.includeAttack && `casts ${attacks.map((x) => x!.name).join(', ')} with no attack bonus shown`;
  }),
  'creature.spell-dc-shown': creature((s, l) => {
    const c = s.spellcasting;
    if (!c?.noSaveDc) return undefined;
    const spells = [...(c.atWill ?? []), ...Object.values(c.perDay ?? {}).flatMap((x) => x ?? [])].flatMap((x) => (typeof x === 'string' ? [] : [l.get(x.ref)]));
    const saves = spells.filter((x) => /saving throw/i.test((x?.stats as SpellStats | undefined)?.effect ?? ''));
    return saves.length > 0 && `casts ${saves.map((x) => x!.name).join(', ')} with no save DC shown`;
  }),
  'creature.save-success': creature((s) => {
    const saves = actionsOf(s).filter((a) => a.kind === 'save' && (a.damage ?? []).length > 0);
    if (saves.length === 0) return undefined;
    const off = saves.find((a) => a.onSuccess === undefined);
    return off ? `${off.name} deals damage and says nothing of a success` : false;
  }),
  'creature.swarm-size': creature((s) => {
    if (!s.swarm) return undefined;
    const order = Object.keys(tables.sizes);
    return order.indexOf(s.swarm) >= order.indexOf(s.size[0]!) && `a ${s.size[0]} swarm of ${s.swarm} creatures`;
  }),
  'creature.passive-perception': creature((s) => {
    const d = deriveCreature(s, tables);
    return d.passivePerception !== 10 + (d.skills.perception ?? d.abilityMods.wis) && 'off';
  }),

  // Spell.
  'spell.cantrip-scaling': spell((s) => {
    if (s.level !== 0 || !s.cantripUpgrade) return undefined;
    const steps = [...s.cantripUpgrade.matchAll(/(\d+) \((\d+d\d+)\)/g)].map((m) => ({ level: Number(m[1]), dice: m[2]! }));
    if (steps.length === 0) return undefined;
    if (steps.map((x) => x.level).join() !== '5,11,17') return `scales at levels ${steps.map((x) => x.level).join(', ')}`;
    const base = firstDamage(s.effect) ?? /(\d+d\d+)/.exec(s.effect)?.[1];
    const [count, die] = (base ?? '').split('d').map(Number);
    if (!count) return undefined;
    const off = steps.find((x, i) => x.dice !== `${count + i + 1}d${die}`);
    return off ? `starts at ${base} and reads ${off.dice} at level ${off.level}` : false;
  }),
  'spell.higher-level-base': spell((s) => {
    const above = [...(s.higherLevels ?? '').matchAll(/slot levels? above (\d)/g)].map((m) => Number(m[1]));
    if (above.length === 0) return undefined;
    const off = above.find((n) => n !== s.level);
    return off !== undefined && `level ${s.level}, and its text counts slots above ${off}`;
  }),
  'spell.higher-level-die': spell((s) => {
    const gain = /damage(?: \([^)]*\))? increases by (\d+)d(\d+)/i.exec(s.higherLevels ?? '');
    const base = firstDamage(s.effect);
    if (!gain || !base) return undefined;
    return Number(gain[2]) !== Number(base.split('d')[1]) && `deals ${base} and gains ${gain[1]}d${gain[2]}`;
  }),
  'spell.area-field': spell((s) => {
    const named = areasIn(s.effect);
    if (!s.range.area && named.length === 0) return undefined;
    if (!s.range.area) return `its text names a ${named[0]!.size}-foot ${named[0]!.shape} and its range has no area`;
    if (named.length === 0) return false;
    return !named.some((a) => a.shape === s.range.area!.shape && a.size === s.range.area!.size) && `its range says ${s.range.area.size}-foot ${s.range.area.shape}, its text ${named.map((a) => `${a.size}-foot ${a.shape}`).join(', ')}`;
  }),
  'spell.area-mismatch': spell((s) => {
    const named = areasIn(s.effect);
    if (!s.range.area || named.length === 0) return undefined;
    return !named.some((a) => a.shape === s.range.area!.shape && a.size === s.range.area!.size) && `its range says ${s.range.area.size}-foot ${s.range.area.shape}, its text ${named.map((a) => `${a.size}-foot ${a.shape}`).join(', ')}`;
  }),
  'spell.duration-text': spell((s) => {
    if (!/\bfor the duration\b|\buntil the spell ends\b/i.test(s.effect)) return undefined;
    return s.duration.kind === 'instantaneous' && 'is Instantaneous, and its text lasts "for the duration"';
  }),
  'spell.range-text': spell((s) => {
    if (!/\bwithin range\b/i.test(s.effect)) return undefined;
    return (s.range.kind === 'self' || s.range.kind === 'touch') && `has a range of ${s.range.kind}, and its text says "within range"`;
  }),
  'spell.touch-text': spell((s) => (s.range.kind === 'touch' ? !/\btouch/i.test(s.effect) && 'has a range of Touch, and its text touches nothing' : undefined)),
  'spell.material-cost': spell((s) => {
    const m = s.components.m;
    if (!m) return undefined;
    const inText = /([\d,]+)\+? GP/i.exec(m.text)?.[1]?.replace(/,/g, '');
    if (inText === undefined && m.costGp === undefined) return undefined;
    if (inText === undefined) return `costs ${m.costGp} GP, and its material names no cost`;
    if (m.costGp === undefined) return `its material says ${inText} GP, and it has no cost`;
    return Number(inText) !== m.costGp && !m.text.replace(/,/g, '').includes(`${m.costGp}`) && `costs ${m.costGp} GP, and its material says ${inText} GP`;
  }),
  'spell.material-consumed': spell((s) => {
    const m = s.components.m;
    if (!m) return undefined;
    const says = /consume/i.test(m.text);
    if (!says && !m.consumed) return undefined;
    return says !== (m.consumed === true) && (says ? 'its material is consumed in words, not in its data' : 'its material is consumed in its data, not in words');
  }),
  'spell.concentration-repeat': spell((s) => {
    if (s.duration.kind !== 'timed' || s.duration.unit === 'round') return undefined;
    const repeats = /start of each of its turns|ends its turn (?:there|in)|starts its turn (?:there|in)/i.test(s.effect);
    if (!repeats) return undefined;
    return !s.duration.concentration && 'repeats each turn without Concentration';
  }),
  'spell.ritual-level': spell((s) => (s.ritual ? s.level === 0 && 'a cantrip is a Ritual' : undefined)),
  'spell.no-components': spell((s) => !s.components.v && !s.components.s && !s.components.m && 'has no component'),

  // Item.
  'item.charge-cost-max': item((s) => {
    const max = typeof s.charges?.max === 'number' ? s.charges.max : undefined;
    const costs = (s.spells ?? []).flatMap((x) => (x.chargeCost === undefined ? [] : [x.maxChargeCost ?? x.chargeCost]));
    if (max === undefined || costs.length === 0) return undefined;
    return Math.max(...costs) > max && `spends ${Math.max(...costs)} of its ${max} charges`;
  }),
  'item.recharge-max': item((s) => {
    const max = typeof s.charges?.max === 'number' ? s.charges.max : undefined;
    const roll = /^(\d+(?:d\d+)?(?: \+ \d+)?) daily/.exec(s.charges?.recharge ?? '')?.[1];
    const most = roll && rollMost(roll);
    if (max === undefined || !most) return undefined;
    return most > max && `regains up to ${most} of its ${max} charges`;
  }),
  'item.charges-count': item((s) => {
    const max = typeof s.charges?.max === 'number' ? s.charges.max : undefined;
    const said = /\bhas (\d+) charges\b/.exec(s.effect)?.[1];
    if (max === undefined || said === undefined) return undefined;
    return Number(said) !== max && `has ${max} charges, and its text says ${said}`;
  }),
  'item.recharge-half': item((s) => {
    const max = typeof s.charges?.max === 'number' ? s.charges.max : undefined;
    const roll = /^(\d+(?:d\d+)?(?: \+ \d+)?) daily/.exec(s.charges?.recharge ?? '')?.[1];
    const mean = roll && rollMean(roll);
    if (max === undefined || !mean) return undefined;
    return mean > max / 2 && `regains ${mean} of its ${max} charges on average`;
  }),
  'item.bonus-rarity': item((s) => {
    const bonus = Math.max(0, ...bonusesOf(s));
    if (bonus === 0 || !RARITIES.includes(s.rarity)) return undefined;
    const armor = s.category === 'armor' || (s.modifiers ?? []).some((m) => m.kind === 'ac-bonus');
    const steps = bonus > 3 ? undefined : (armor ? ['rare', 'very-rare', 'legendary'] : ['uncommon', 'rare', 'very-rare'])[bonus - 1]!;
    return steps !== undefined && RARITIES.indexOf(s.rarity) < RARITIES.indexOf(steps) && `a +${bonus} ${armor ? 'armor' : 'bonus'} at ${s.rarity}, usually ${steps}`;
  }),
  'item.modifier-text': item((s) => {
    const said = itemHints(s).flatBonus;
    const held = bonusesOf(s);
    if (said === undefined && held.length === 0) return undefined;
    if (said === undefined || held.length === 0) return undefined;
    return !held.includes(said) && `its text says +${said}, its Rules data +${held.join(', +')}`;
  }),
  'item.modifier-missing': item((s) => {
    const said = /(?:^|\. |, )you (?:have|gain) a \+(\d) bonus to (?:attack rolls and damage rolls|AC|Armor Class|saving throws)/i.exec(s.effect)?.[1];
    if (said === undefined) return undefined;
    return bonusesOf(s).length === 0 && `its text says +${said}, and its Rules data nothing`;
  }),
  'item.dc-attack': item((s) => {
    const both = (s.spells ?? []).filter((x) => x.saveDc !== undefined && x.attackBonus !== undefined);
    if (both.length === 0) return undefined;
    const off = both.find((x) => x.attackBonus !== x.saveDc! - 8);
    return off ? `DC ${off.saveDc} with +${off.attackBonus}` : false;
  }),
  'item.dc-level': item((s, l) => {
    const rows = spellLevels(s, l).filter(({ row }) => row.saveDc !== undefined);
    if (rows.length === 0) return undefined;
    const off = rows.find(({ row, level }) => row.saveDc! < SCROLL[level]!.dc);
    return off ? `a level ${off.level} spell at DC ${off.row.saveDc}, the Spell Scroll table gives ${SCROLL[off.level]!.dc}` : false;
  }),
  'item.attunement-power': item((s, l) => {
    const bonus = Math.max(0, ...bonusesOf(s));
    const level = Math.max(-1, ...spellLevels(s, l).map((x) => x.level));
    if (['potion', 'scroll'].includes(s.category) || (bonus < 2 && level < 3)) return undefined;
    return !s.attunement.required && (bonus >= 2 ? `a +${bonus} bonus without attunement` : `a level ${level} spell without attunement`);
  }),
  'item.consumable': item((s) => (['potion', 'scroll'].includes(s.category) ? (s.attunement.required || s.charges !== undefined) && `a ${s.category} with ${s.charges ? 'charges' : 'attunement'}` : undefined)),
  'item.charges-text': item((s) => {
    const says = /\bexpend (?:\d+|one|any|up to)[^.]{0,30}charges?\b|\bhas \d+ charges\b/i.test(s.effect);
    if (!says) return undefined;
    return s.charges === undefined && 'its text spends charges it has no count of';
  }),
  'item.curse-text': item((s) => {
    const says = /\bcursed?\b/i.test(plainText(s.effect).replace(/remove curse|bestow curse/gi, ''));
    if (!says && !s.cursed) return undefined;
    return says !== (s.cursed === true) && (says ? 'its text curses, and it has no Cursed' : 'is Cursed, and its text says nothing of it');
  }),
  'item.attune-text': item((s) => (/\battune(?:d|ment)?\b/i.test(plainText(s.effect)) ? !s.attunement.required && 'its text needs attunement, and it requires none' : undefined)),
  'item.base-category': item((s, l) => {
    const refs = s.baseItem ? [...(s.baseItem.oneOf ?? []), ...(s.baseItem.any ?? [])] : [];
    if (refs.length === 0) return undefined;
    const want = s.category === 'armor' ? 'armor' : 'weapons';
    const groups = refs.flatMap(({ ref }) => { const e = l.get(ref); return e ? [l.groupsOf((e.stats as EquipmentStats).group)] : [l.groupsOf(idOf(ref))]; });
    const off = groups.findIndex((g) => !g.includes(want) && !(s.category === 'weapon' && g.includes('ammunition')));
    return off >= 0 && `a ${s.category} made from ${refs[off]?.ref}`;
  }),
  'item.spell-text-name': item((s, l) => {
    const refs = (s.spells ?? []).flatMap((x) => (typeof x.spell === 'string' ? [x.spell] : [l.get(x.spell.ref)?.name ?? '']));
    const inText = [...s.effect.matchAll(/\{ref:(spell\/[a-z0-9-]+)[^{}]*\}/g)].filter((m) => /cast[^.]{0,60}$/i.test(s.effect.slice(0, m.index)));
    if (inText.length === 0) return undefined;
    const missing = inText.map((m) => l.get(m[1]!)?.name ?? m[1]!).filter((n) => !refs.includes(n));
    return missing.length > 0 && `its text casts ${missing.join(', ')}, not in its Spells`;
  }),

  // Equipment.
  'equipment.versatile-two-handed': equipment((s) => (s.weapon ? properties(s).includes('versatile') && properties(s).includes('two-handed') && 'is Versatile and Two-Handed' : undefined)),
  'equipment.light-heavy': equipment((s) => (s.weapon ? properties(s).includes('light') && properties(s).includes('heavy') && 'is Light and Heavy' : undefined)),
  'equipment.versatile-step': equipment((s) => {
    const [base, two] = [s.weapon?.damage.dice, s.weapon?.versatile];
    if (!base || !two) return undefined;
    const at = (dice: string) => STEP.indexOf(dice.replace(/^1/, ''));
    return at(two) !== at(base) + 1 && `deals ${base}, or ${two} in two hands`;
  }),
  'equipment.loading-ammunition': equipment((s) => (properties(s).includes('loading') ? !properties(s).includes('ammunition') && 'is Loading without Ammunition' : undefined)),
  'equipment.nick-light': equipment((s) => (s.weapon?.mastery.ref === 'mastery-property/nick' ? !properties(s).includes('light') && 'has Nick and is not Light' : undefined)),
  'equipment.ranged-property': equipment((s, l) => {
    if (!s.weapon) return undefined;
    const ranged = l.groupsOf(s.group).some((g) => /ranged/.test(g));
    const p = properties(s);
    if (ranged) return !p.includes('ammunition') && !p.includes('thrown') && 'is a Ranged weapon with neither Ammunition nor Thrown';
    return p.includes('ammunition') && 'is a Melee weapon with Ammunition';
  }),
  'equipment.reach-ranged': equipment((s, l) => (properties(s).includes('reach') ? l.groupsOf(s.group).some((g) => /ranged/.test(g)) && 'is a Ranged weapon with Reach' : undefined)),
  'equipment.armor-dex': equipment((s) => {
    if (!s.armor || s.group === 'shields') return undefined;
    const by = s.group === 'light-armor' ? 'dex' : s.group === 'medium-armor' ? 'dex2' : 'none';
    const has = !s.armor.dex ? 'none' : s.armor.dexMax === undefined ? 'dex' : `dex${s.armor.dexMax}`;
    return by !== has && `${s.group} adds ${has}, not ${by}`;
  }),
  'equipment.weapon-dice': equipment((s, l) => {
    if (!s.weapon?.damage.dice) return undefined;
    const simple = l.groupsOf(s.group).some((g) => /simple/.test(g));
    const mean = diceAverage(s.weapon.damage.dice);
    return mean > (simple ? 4 : 7) && `a ${simple ? 'Simple' : 'Martial'} weapon that deals ${s.weapon.damage.dice}`;
  }),

  // Class and subclass.
  'class.asi-levels': cls((s, l) => {
    const levels = levelsNamed(s, l, /^Ability Score Improvement$/);
    const missing = [4, 8, 12, 16].filter((n) => !levels.includes(n));
    return missing.length > 0 && `no Ability Score Improvement at ${missing.join(', ')}`;
  }),
  'class.epic-boon': cls((s, l) => !levelsNamed(s, l, /^Epic Boon$/).includes(19) && 'no Epic Boon at 19'),
  'class.save-pair': cls((s) => s.savingThrows.filter((a) => STRONG.includes(a)).length !== 1 && `saves with ${s.savingThrows.join(' and ')}`),
  'class.prepared-falls': cls((s) => {
    const c = s.spellcasting;
    if (!c) return undefined;
    const at = Math.max(falls(c.prepared), falls(c.cantrips ?? []));
    return at >= 0 && `its counts fall at level ${at + 1}`;
  }),
  'class.column-falls': cls((s) => {
    const columns = (s.columns ?? []).map((c) => ({ name: c.name, values: c.values.map((v) => Number(/\d+/.exec(v)?.[0] ?? 0)) }));
    if (columns.length === 0) return undefined;
    const off = columns.find((c) => falls(c.values) >= 0);
    return off ? `${off.name} falls at level ${falls(off.values) + 1}` : false;
  }),
  'class.skills-choose': cls((s) => (s.skills.from ? s.skills.choose > s.skills.from.length && `chooses ${s.skills.choose} of ${s.skills.from.length} skills` : undefined)),
  'class.casting-primary': cls((s) => (s.spellcasting ? !s.primaryAbility.abilities.includes(s.spellcasting.ability) && `casts with ${s.spellcasting.ability}, not a primary ability` : undefined)),
  'class.subclass-start': cls((s) => s.subclassLevels[0] !== 3 && `its first subclass level is ${s.subclassLevels[0]}`),
  'class.training-multiclass': cls((s) => {
    const m = s.training.multiclass;
    if (!m) return undefined;
    const start = s.training.start.armor ?? [];
    const extra = (m.armor ?? []).filter((a) => !start.includes(a));
    return extra.length > 0 && `a multiclass trains with ${extra.join(', ')}, the class doesn't`;
  }),
  'subclass.spell-levels': {
    type: 'subclass',
    breaks: (e, l) => {
      const s = e.stats as SubclassStats;
      const cl = l.get(s.class.ref)?.stats as ClassStats | undefined;
      const rows = s.features.flatMap(({ ref }) => ((l.get(ref)?.stats as ClassFeatureStats | undefined)?.grants ?? []).flatMap((g) => (g.kind === 'spells' && g.byLevel ? Object.entries(g.byLevel) : [])));
      if (!cl?.spellcasting || rows.length === 0) return undefined;
      const top = (level: number) => (cl.spellcasting!.progression === 'full' ? Math.min(9, Math.ceil(level / 2)) : cl.spellcasting!.progression === 'half' ? Math.min(5, Math.ceil(level / 4)) : Math.min(5, Math.ceil(level / 2)));
      const off = rows.flatMap(([level, refs]) => refs.map((r) => ({ level: Number(level), ref: r.ref, at: (l.get(r.ref)?.stats as SpellStats | undefined)?.level ?? 0 }))).find((x) => x.at > top(x.level));
      return off ? `${off.ref} is level ${off.at}, given at class level ${off.level}` : false;
    },
  },

  // Background, feat, species, condition.
  'background.package-worth': background((s, l) => {
    const sum = worth(s.equipment[0]!, l);
    if (sum === undefined) return undefined;
    return Math.abs(sum - 50) > 1 && `its package is worth ${sum} GP`;
  }),
  'background.tool-in-package': background((s) => {
    const items = s.equipment[0]?.items ?? [];
    return !items.some((i) => typeof i !== 'string' && i.ref === s.tool.ref) && `its package lacks ${s.tool.ref}`;
  }),
  'background.tool-choose': background((s, l) => {
    const e = l.get(s.tool.ref);
    const many = e ? (e.stats as EquipmentStats).variants !== undefined : l.groupsOf(idOf(s.tool.ref)).length > 0;
    return many !== (s.tool.choose === true) && (many ? `${s.tool.ref} comes in kinds, and none is chosen` : `chooses a kind of ${s.tool.ref}, which has none`);
  }),
  'background.feat-note': background((s, l) => {
    const f = l.get(s.feat.ref);
    const lists = ((f?.stats as FeatStats | undefined)?.grants ?? []).some((g) => g.kind === 'spells');
    return lists ? !s.feat.note && `${s.feat.ref} needs its spell list named` : undefined;
  }),
  'feat.asi': feat((s) => {
    if (s.category !== 'general' && s.category !== 'epic-boon') return undefined;
    const says = /ability score|increase (?:your|one|two)[^.]* by \d/i.test(JSON.stringify(s.benefits ?? s.text));
    return !says && `a ${s.category} feat with no ability score increase`;
  }),
  'feat.asi-cap': feat((s) => {
    const cap = /maximum of (\d+)/.exec(JSON.stringify(s.benefits ?? s.text ?? ''))?.[1];
    if (!cap) return undefined;
    const by = s.category === 'epic-boon' ? 30 : 20;
    return Number(cap) !== by && `a ${s.category} feat raises a score to ${cap}`;
  }),
  'feat.fighting-style': feat((s) => (s.category === 'fighting-style' ? !/fighting style/i.test(s.prerequisite ?? '') && 'a Fighting Style feat without the Fighting Style Feature' : undefined)),
  'feat.asi-grant': feat((s) => {
    const says = /increase[^.]*(?:Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma|ability) (?:score)?[^.]* by \d/i.test(JSON.stringify(s.benefits ?? s.text ?? ''));
    if (!says) return undefined;
    return !(s.modifiers ?? []).some((m) => m.kind === 'ability-bonus') && 'its text raises a score, and its Rules data nothing';
  }),
  'species.speed': species((s) => ![30, 35].includes(s.speed) && `a Speed of ${s.speed}`),
  'species.type': species((s) => s.creatureType !== 'humanoid' && `is a ${s.creatureType}`),
  'species.size-repeat': species((s) => (s.sizes.length > 1 ? s.sizes[0]!.size === s.sizes[1]!.size && 'lists one size twice' : undefined)),
  'species.size-height': species((s) => {
    const off = s.sizes.find(({ size, height }) => {
      const read = HEIGHT.exec(height);
      if (!read) return false;
      const [low, high] = HEIGHT_RANGE[size]!;
      return Number(read[1]) < low || Number(read[2] ?? read[1]) > high;
    });
    return off ? `${off.size}, ${off.height}` : false;
  }),
  'condition.repeat': { type: 'condition', breaks: (e) => { const names = (e.stats as { effects?: { name: string }[] }).effects?.map((x) => lower(x.name)) ?? []; return names.some((n, i) => names.indexOf(n) !== i) && 'names an effect twice'; } },

  // Any prose: an average written beside its dice.
  'editor.average-spell': spell((s) => averageOff(`${s.effect}\n${s.higherLevels ?? ''}`)),
  'editor.average-item': item((s) => averageOff(s.effect)),
};

/** An average printed beside dice it isn't the average of: "10 (2d6)". */
export function averageOff(text: string): Verdict {
  const found = [...text.matchAll(/\b(\d+) \((\d+d\d+)(?: ([+−-]) (\d+))?\)/g)].filter((m) => Number(m[1]) > 0);
  if (found.length === 0) return undefined;
  const off = found.find((m) => Number(m[1]) !== diceAverage(m[2]!) + (m[3] === '+' ? 1 : -1) * Number(m[4] ?? 0));
  return off ? `"${off[0]}"` : false;
}
