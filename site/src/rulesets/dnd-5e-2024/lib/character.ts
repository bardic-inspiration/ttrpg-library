// Text for a dnd-5e-2024 character's profile (docs/rulesets/dnd-5e-2024.md#characters, docs/site/templates.md#templates): its
// identity, combat, skill, proficiency, attack, spellcasting, feature, and equipment lines, composed
// from its stats and derived values through the phrase book, and its screen layout's parts from the
// entries it names. Every number arrives from the derived values; nothing here computes a rules value.

import { anchorId, ruleKey, type Primitive, type RulesData } from '#lib/rules.ts';
import { entryKey } from '#lib/refs.ts';
import { printMinus, signed } from '#rulesets/dnd-5e-2024/derive.ts';
import { classSpell } from '#rulesets/dnd-5e-2024/classes.ts';
import { tables } from '#rulesets/dnd-5e-2024/index.ts';
import type { CharacterAttack, CharacterStats, ClassFeatureStats, DerivedCharacter, DerivedClass, FeatStats, LinkedCharacter, LinkedClass, SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import { entryPath, type LoadedEntry } from '#site/lib/data/library.ts';
import { escapeMarkdown, type TextRefs } from '#site/lib/entries/markdown.ts';
import type { PropertyLine } from '#site/lib/entries/template.ts';
import { entryCard, type EntryCardData } from '#site/lib/gallery/entry-card.ts';
import type { RulesTableMember } from '#site/lib/rules/table.ts';
import type { TabItem } from '#site/lib/shared/tabs.ts';
import { url } from '#site/lib/url.ts';
import type { ClassProgressionProps } from '../templates/parts/ClassProgression.tsx';
import { classProgressionData, spellListTabsData, type SpellListTab } from './class.ts';
import { concat, countOf, joinWith, link, list, name, say, sayText, toMarkdown, toPlain, withNote, type Phrase } from './wording.ts';

export type Character = DerivedCharacter & LinkedCharacter;

const nameOf = (ref: string, names: Map<string, string>): string => names.get(ref) ?? ref.slice(ref.indexOf('/') + 1);

/** "Fighter 3 (Champion) / Wizard 2", the class levels in the order taken. */
export const classLevels = (s: CharacterStats, names: Map<string, string>): string =>
  s.classes
    .map((c) => {
      const slots = { class: nameOf(c.class.ref, names), level: String(c.level) };
      return c.subclass ? sayText('character.classLevelSubclass', { ...slots, subclass: nameOf(c.subclass.ref, names) }) : sayText('character.classLevel', slots);
    })
    .join(' / ');

/** Species and Background, each linked. */
export const identityLines = (s: CharacterStats): PropertyLine[] => [
  { label: 'Species', value: toMarkdown(link(s.species.ref)), markdown: true },
  { label: 'Background', value: toMarkdown(link(s.background.ref)), markdown: true },
];

const feet = (n: number): string => sayText('character.feet', { feet: String(n) });

/** "30 ft.", then any Climb, Swim, or Fly Speed. */
const speedText = (d: Character): string =>
  [feet(d.speed), ...(['climb', 'swim', 'fly'] as const).flatMap((mode) => (d.speeds?.[mode] === undefined ? [] : [`${name('speedMode', mode)} ${feet(d.speeds[mode]!)}`]))].join(', ');

/** Armor Class, Hit Points, Initiative, Speed, Proficiency Bonus, and Passive Perception. */
export const combatLines = (d: Character): PropertyLine[] => [
  { label: 'Armor Class', value: String(d.ac.value) },
  { label: 'Hit Points', value: String(d.hp) },
  { label: 'Initiative', value: signed(d.initiative) },
  { label: 'Speed', value: speedText(d) },
  { label: 'Proficiency Bonus', value: signed(d.proficiencyBonus) },
  { label: 'Passive Perception', value: String(d.passivePerception) },
];

/** The ability table's rows: each score, modifier, and saving throw, with proficient saves marked. */
export const abilityRows = (d: Character) =>
  tables.abilities.map((ability) => {
    const proficient = d.proficiencies.saves.some((s) => s.abilities.includes(ability));
    return {
      ability: ability.toUpperCase(),
      score: d.scores[ability],
      mod: signed(d.abilityMods[ability]),
      save: signed(d.saves[ability]),
      proficient,
    };
  });

export interface SkillItem {
  skill: string;
  bonus: string;
  /** "Proficient" or "Expertise", when it has one. */
  mark?: string;
}

const MARKS = { proficient: 'Proficient', expertise: 'Expertise' } as const;

/** Every skill with its bonus, alphabetized by name, its proficiency marked. */
export const skillItems = (d: Character): SkillItem[] =>
  Object.entries(d.skills)
    .map(([skill, { bonus, proficiency }]) => ({ skill: name('skill', skill), bonus: signed(bonus), ...(proficiency && { mark: MARKS[proficiency] }) }))
    .sort((a, b) => a.skill.localeCompare(b.skill));

/**
 * Saving Throws (left out with `saves: false`, where the ability boxes mark them), Armor and Weapons
 * as the starting class prints them, its Tools text, the tool picks, and the languages, each line
 * only when it has something.
 */
export function proficiencyLines(d: Character, { saves = true }: { saves?: boolean } = {}): PropertyLine[] {
  const p = d.proficiencies;
  const starting = p.training.find((t) => t.multiclass === undefined);
  const lines: PropertyLine[] = saves
    ? [{ label: 'Saving Throws', value: toPlain(list(tables.abilities.filter((a) => p.saves.some((s) => s.abilities.includes(a))).map((a) => name('ability', a)), 'and')) }]
    : [];
  if (starting?.armor) lines.push({ label: 'Armor', value: starting.armor });
  if (starting?.weapons) lines.push({ label: 'Weapons', value: starting.weapons });
  const tools: Phrase[] = [
    ...(starting?.tools ? [concat({ markdown: escapeMarkdown(starting.tools) })] : []),
    ...p.tools.map((t) => withNote(link(t.ref), t.note)),
  ];
  if (tools.length > 0) lines.push({ label: 'Tools', value: toMarkdown(joinWith(tools, ', ')), markdown: true });
  if (p.languages.length > 0) lines.push({ label: 'Languages', value: p.languages.map((l) => l.language).join(', ') });
  return lines;
}

/** Each later class's "As a Multiclass Character" text, headed with its class, as markdown. */
export const multiclassTraining = (d: Character, names: Map<string, string>): string[] =>
  d.proficiencies.training.flatMap((t) =>
    t.multiclass === undefined ? [] : [`***${escapeMarkdown(sayText('character.multiclass', { class: nameOf(t.source, names) }))}.***\n\n${t.multiclass}`],
  );

/**
 * One equipped weapon's attack as markdown, led by its linked name as an inline heading:
 * "***Longsword.*** +6 to hit, 1d8 + 3 Slashing damage, or 1d10 + 3 two-handed; Versatile; Mastery: Sap",
 * each minus printed as U+2212 (docs/rulesets/dnd-5e-2024.md#creature-display-forms).
 */
export function attackText(a: CharacterAttack): string {
  const damage = say('creature.damage', { amount: printMinus(a.damage.display), type: name('damageType', a.damage.type) });
  const twoHanded = a.versatile && printMinus(a.versatile.display);
  const hit = say('character.attack', { bonus: signed(a.attackBonus), damage: twoHanded ? say('character.versatile', { damage, twoHanded }) : damage });
  const parts: Phrase[] = [
    hit,
    ...(a.range ? [say('creature.range', { range: `${a.range.normal}/${a.range.long}` })] : []),
    ...(a.properties.length > 0 ? [joinWith(a.properties.map((p) => link(p.ref)), ', ')] : []),
    say('character.mastery', { mastery: link(a.mastery.ref) }),
  ];
  return `***${toMarkdown(link(a.ref))}.*** ${toMarkdown(joinWith(parts, '; '))}`;
}

/** Per casting class: its ability, save DC, and attack bonus, and its cantrip and prepared counts. */
export const spellcastingLines = (d: Character, names: Map<string, string>): PropertyLine[] =>
  d.spellcasting.map((c) => {
    const counts = c.cantrips > 0 ? sayText('character.spellCounts', { cantrips: countOf(c.cantrips, 'cantrip'), prepared: String(c.prepared) }) : `${c.prepared} prepared`;
    return {
      label: nameOf(c.class, names),
      value: `${sayText('character.spellcasting', { ability: name('ability', c.ability), dc: String(c.saveDc), bonus: signed(c.attackBonus) })}; ${counts}`,
    };
  });

/** Spell Slots per level, and Pact Magic's slots apart. */
export function slotLines(d: Character): PropertyLine[] {
  const lines: PropertyLine[] = [];
  if (d.spellSlots) lines.push({ label: 'Spell Slots', value: d.spellSlots.map((n, i) => sayText('character.slots', { slots: String(n), level: String(i + 1) })).join(', ') });
  if (d.pactSlots) lines.push({ label: 'Pact Magic Slots', value: sayText('character.slots', { slots: String(d.pactSlots.slots), level: String(d.pactSlots.slotLevel) }) });
  return lines;
}

/** The spell list by level, "Cantrips" then "Level 1" and up, each spell linked. */
export const spellLines = (d: Character): PropertyLine[] =>
  d.spells.map(({ level, spells }) => ({
    label: level === 0 ? 'Cantrips' : sayText('classFeature.level', { level: String(level) }),
    value: toMarkdown(joinWith(spells.map((ref) => link(ref)), ', ')),
    markdown: true,
  }));

/**
 * The features by source, each linked to its section: each class's and subclass's, the species'
 * traits, then the feats, each with the choice it's taken with and where it came from, and the
 * class options.
 */
export function featureLines(s: CharacterStats, d: Character, names: Map<string, string>): PropertyLine[] {
  const linked = (refs: string[]) => toMarkdown(joinWith(refs.map((ref) => link(ref)), ', '));
  const lines: PropertyLine[] = d.features
    .filter((group) => group.features.length > 0)
    .map((group) => ({ label: nameOf(group.source, names), value: linked(group.features.map((f) => f.ref)), markdown: true }));
  const feats = (s.feats ?? []).map((f) => {
    const from = f.source.level === undefined ? nameOf(f.source.ref, names) : sayText('character.classLevel', { class: nameOf(f.source.ref, names), level: String(f.source.level) });
    return withNote(link(f.ref), [f.note, from].filter((n): n is string => n !== undefined).join('; '));
  });
  if (feats.length > 0) lines.push({ label: 'Feats', value: toMarkdown(joinWith(feats, ', ')), markdown: true });
  return [...lines, ...optionLines(s)];
}

/** Its class options (Eldritch Invocations and the like), each linked to its section, when it has any. */
export const optionLines = (s: CharacterStats): PropertyLine[] =>
  s.options && s.options.length > 0 ? [{ label: 'Options', value: toMarkdown(joinWith(s.options.map((o) => link(o.ref)), ', ')), markdown: true }] : [];

/** Each equipped item, linked, with its base item, variant, and attunement noted: "Armor, +1, +2, or +3 (Chain Mail, +1)". */
export const equipmentItems = (s: CharacterStats): string[] =>
  (s.equipped ?? []).map((e) => {
    const notes: Phrase[] = [...(e.base ? [link(e.base.ref)] : []), ...(e.variant ? [concat(e.variant)] : []), ...(e.attuned ? [say('character.attuned')] : [])];
    return toMarkdown(withNote(link(e.ref), notes.length > 0 ? joinWith(notes, ', ') : undefined));
  });

// The screen layout's parts (docs/site/templates.md#templates): each reads the entries the page loads
// with the character (`shown`, its classes, subclasses, species, background, feats, and spells), and
// the equipped items from the rules data or those entries.

const shownEntry = (shown: LoadedEntry[], ref: string): LoadedEntry => {
  const found = shown.find(({ entry }) => entryKey(entry) === ref);
  if (!found) throw new Error(`The character page didn't load ${ref}`);
  return found;
};

/** The ability rows with the skills that use each ability, each with its bonus and proficiency, by name. */
export const abilitySkillRows = (d: Character) =>
  abilityRows(d).map((row) => ({
    ...row,
    skills: Object.entries(tables.skills)
      .filter(([, ability]) => ability.toUpperCase() === row.ability)
      .map(([skill]) => {
        const { bonus, proficiency } = d.skills[skill] ?? { bonus: 0 };
        return { name: name('skill', skill), bonus: signed(bonus), ...(proficiency && { proficiency, mark: MARKS[proficiency] }) };
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
  }));

/** The first word of its name, which marks its level on a Progression slider. */
export const firstName = (fullName: string): string => fullName.split(/\s+/, 1)[0] ?? fullName;

/**
 * Each class's Progression island props, as its class page has them, with the character's subclass
 * on the timeline, its level marked with its first name, the slider starting there, and each
 * feature linking to its class page.
 */
export function progressionProps(entry: { name: string; stats: unknown }, shown: LoadedEntry[], refs: TextRefs): ClassProgressionProps[] {
  const s = entry.stats as CharacterStats;
  return s.classes.map((c) => {
    const loaded = shownEntry(shown, c.class.ref);
    const cd = loaded.derived as unknown as DerivedClass & LinkedClass;
    const features = new Map(
      (loaded.components ?? []).map(({ entry: f }) => [`${f.type}/${f.id}`, { id: anchorId(`${f.type}/${f.id}`), name: f.name, text: (f.stats as ClassFeatureStats).text }]),
    );
    const subclass = c.subclass ? cd.subclassCards?.find((card) => card.ref === c.subclass!.ref) : undefined;
    if (c.subclass && !subclass) throw new Error(`${c.class.ref} lists no ${c.subclass.ref}`);
    const classPath = url(entryPath(loaded.entry));
    const data = classProgressionData(
      `${loaded.entry.id}-${firstName(entry.name).toLowerCase()}`,
      loaded.entry.name,
      { ...cd, subclassCards: subclass ? [subclass] : [] },
      features,
      refs,
      subclass ? url(`${loaded.entry.ruleset}/${subclass.ref}/`) : undefined,
      classPath,
    );
    return {
      ...data,
      classId: loaded.entry.id,
      initialLevel: c.level,
      ...(subclass && { initialSubclassId: subclass.id }),
      markers: [{ level: c.level, label: firstName(entry.name) }],
    };
  });
}

/**
 * Its spells as the class page's spell tabs, a tab per spell level in its own order, each level's tab
 * with a dot per slot it has at that level (spell slots, and Pact Magic's at its slot level).
 */
export function spellTabs(d: Character, shown: LoadedEntry[], refs: TextRefs): (SpellListTab & { dots?: TabItem['dots'] })[] {
  const spellList = d.spells.map(({ level, spells }) => ({ level, spells: spells.map((ref) => classSpell(ref, shownEntry(shown, ref).entry.stats as SpellStats)) }));
  return spellListTabsData({ spellList } as LinkedClass, refs).map((tab) => {
    const level = Number(tab.id);
    const slots = level > 0 ? (d.spellSlots?.[level - 1] ?? 0) : 0;
    const pact = d.pactSlots && d.pactSlots.slotLevel === level ? d.pactSlots.slots : 0;
    const count = slots + pact;
    if (count === 0) return tab;
    const label = [...(slots > 0 ? [countOf(slots, 'slot')] : []), ...(pact > 0 ? [sayText('character.pactSlots', { slots: countOf(pact, 'slot') })] : [])].join(', ');
    return { ...tab, dots: { count, label } };
  });
}

/**
 * The equipped items as rules table members, each linking to its page: an equipment primitive or
 * entry as itself; a magic item as its base item's statistics under its own name, variant, and
 * attunement. One that resolves nowhere fails the build (docs/site/templates.md#templates).
 */
export function equippedMembers(s: CharacterStats, shown: LoadedEntry[], rules: RulesData | undefined, paths: Map<string, string>, ruleset: string): RulesTableMember[] {
  const primitive = (ref: string): { primitive: Primitive; href: string } | undefined => {
    const rule = rules?.primitives.find((p) => ruleKey(p) === ref);
    if (rule) return { primitive: rule, href: url(paths.get(ref) ?? `${ruleset}/${ref}/`) };
    const loaded = shown.find(({ entry }) => entryKey(entry) === ref);
    return loaded ? { primitive: { type: loaded.entry.type, id: loaded.entry.id, name: loaded.entry.name, stats: loaded.entry.stats as Record<string, unknown> }, href: url(entryPath(loaded.entry)) } : undefined;
  };
  return (s.equipped ?? []).map((e) => {
    const own = primitive(e.ref);
    if (!own) throw new Error(`The character page didn't load ${e.ref}`);
    const base = e.base ? primitive(e.base.ref) : undefined;
    const notes: Phrase[] = [...(e.variant ? [concat(e.variant)] : []), ...(e.attuned ? [say('character.attuned')] : [])];
    const label = toPlain(withNote(own.primitive.name, notes.length > 0 ? joinWith(notes, ', ') : undefined));
    const stats = own.primitive.type === 'equipment' || !base ? own.primitive.stats : base.primitive.stats;
    return { primitive: { ...own.primitive, type: base && own.primitive.type !== 'equipment' ? base.primitive.type : own.primitive.type, name: label, stats }, href: own.href };
  });
}

/** Its species, background, and subclasses as the Library's cards, as their own pages describe them. */
export const optionCards = (s: CharacterStats, shown: LoadedEntry[], names: Map<string, string>): EntryCardData[] =>
  [s.species.ref, s.background.ref, ...s.classes.flatMap((c) => (c.subclass ? [c.subclass.ref] : []))].map((ref) => entryCard(shownEntry(shown, ref), names));

/** Its feats as the Library's cards, each named with its note and subtitled with its category and where it came from: "Origin Feat · from Soldier". */
export const featCards = (s: CharacterStats, shown: LoadedEntry[], names: Map<string, string>): EntryCardData[] =>
  (s.feats ?? []).map((f) => {
    const loaded = shownEntry(shown, f.ref);
    const card = entryCard(loaded, names);
    const from =
      f.source.level === undefined
        ? sayText('character.featFrom', { source: nameOf(f.source.ref, names) })
        : sayText('character.classLevel', { class: nameOf(f.source.ref, names), level: String(f.source.level) });
    const category = sayText('feat.heading', { category: name('featCategory', (loaded.entry.stats as FeatStats).category) });
    return { ...card, record: { ...card.record, name: toPlain(withNote(card.record.name, f.note)) }, subtitle: `${category} · ${from}` };
  });
