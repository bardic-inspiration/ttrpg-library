// Text for a dnd-5e-2024 class and subclass (docs/rulesets.md#classes, docs/rulesets.md#subclasses):
// the Core Traits lines, the "Becoming a <Class> as a Level 1 or Multiclass Character" bullets, the
// Features table, feature and option headings, the summary's features by level, and the spell
// list, worded through the phrase book. Tables are markdown pipe tables, with each feature and
// spell a `{ref:…}` token, so they render with the site's table style.

import { levelFeatures } from '../../../rulesets/dnd-5e-2024/classes.ts';
import { signed } from '../../../rulesets/dnd-5e-2024/derive.ts';
import type { ClassFeatureStats, ClassOptionStats, ClassStats, DerivedClass, LinkedClass } from '../../../rulesets/dnd-5e-2024/types.ts';
import type { TocItem } from './accordion.ts';
import { renderInlineMarkdown, type TextRefs } from './markdown.ts';
import { startingEquipment } from './starting-equipment.ts';
import type { PropertyLine } from './template.ts';
import { escapeMarkdown, joinWith, link, list, markdown, name, say, sayMarkdown, sayText, toMarkdown, toPlain, withArticle, withNote, type Phrase } from './wording.ts';

export { levelFeatures };

/** The Core Traits table as labeled lines, in the SRD's order; Tool Proficiencies only when present. */
export function classLines(className: string, s: ClassStats, names: Map<string, string> = new Map()): PropertyLine[] {
  const abilities = s.primaryAbility.abilities.map((a) => name('ability', a));
  const skills = s.skills.from
    ? sayMarkdown('class.chooseSkills', { count: String(s.skills.choose), skills: list(s.skills.from.map((skill) => name('skill', skill)), 'or') })
    : sayMarkdown('class.chooseAnySkills', { count: String(s.skills.choose) });
  return [
    { label: 'Primary Ability', value: toMarkdown(s.primaryAbility.join ? list(abilities, s.primaryAbility.join) : abilities[0]!), markdown: true },
    { label: 'Hit Point Die', value: sayText('class.hitDie', { die: name('hitDie', s.hitDie), class: className }) },
    { label: 'Saving Throw Proficiencies', value: toMarkdown(list(s.savingThrows.map((a) => name('ability', a)), 'and')), markdown: true },
    { label: 'Skill Proficiencies', value: skills, markdown: true },
    { label: 'Weapon Proficiencies', value: s.weapons, markdown: true },
    ...(s.tools === undefined ? [] : [{ label: 'Tool Proficiencies', value: s.tools, markdown: true }]),
    { label: 'Armor Training', value: s.armor, markdown: true },
    { label: 'Starting Equipment', value: startingEquipment(s.equipment, names), markdown: true },
  ];
}

/** The class's headings and fixed sentences, each from the phrase book. */
export const classWords = (className: string) => ({
  coreTraits: sayText('class.coreTraits', { class: className }),
  becoming: sayText('class.becoming', { class: withArticle(className) }),
  levelOne: sayText('class.levelOne'),
  levelOneBullets: [sayText('class.levelOneTraits', { class: className }), sayText('class.levelOneFeatures', { class: className })],
  multiclass: sayText('class.multiclass'),
  classFeatures: sayText('class.classFeatures', { class: className }),
  featuresIntro: sayText('class.featuresIntro', { aClass: withArticle(className), class: className }),
  spellList: sayText('class.spellList', { class: className }),
  spellListIntro: sayText('class.spellListIntro', { class: className }),
  subclasses: sayText('class.subclasses', { class: className }),
});

/** The level a feature is described at: its first. */
const featureLevel = (s: ClassFeatureStats): number => {
  const first = s.levels[0]!;
  return typeof first === 'number' ? first : first.level;
};

/** "Level 1: Rage", at the level the feature is described at. */
export const featureHeading = (featureName: string, s: ClassFeatureStats): string =>
  sayText('classFeature.heading', { level: String(featureLevel(s)), name: featureName });

/**
 * A page's features by level, for its structured summary (docs/site.md#accordion-pages): a
 * "Level 1" line per level, in page order, holding a link to each feature's section by name.
 */
export function featuresByLevel(features: { id: string; name: string; stats: ClassFeatureStats }[]): TocItem[] {
  const levels = new Map<number, TocItem[]>();
  for (const f of features) {
    const level = featureLevel(f.stats);
    levels.set(level, [...(levels.get(level) ?? []), { id: f.id, label: f.name }]);
  }
  return [...levels].map(([level, children]) => ({ label: sayText('classFeature.level', { level: String(level) }), children }));
}

/** A markdown pipe table with a title: a bold paragraph above it. */
const table = (title: string, header: string[], rows: string[][]): string =>
  [`**${escapeMarkdown(title)}**`, '', `| ${header.map(escapeMarkdown).join(' | ')} |`, `|${header.map(() => '---').join('|')}|`, ...rows.map((row) => `| ${row.join(' | ')} |`)].join('\n');

const dash = (): string => sayText('class.noFeature');

/**
 * The Features table: Level, Proficiency Bonus, Class Features, the class's own columns, then
 * Cantrips, Prepared Spells, and the slots, as markdown. A feature reads as its name, linked, with
 * its row's note; a later subclass level reads "Subclass feature"; a level with neither, "—". Slot
 * columns run to the highest spell level with a slot, so a half caster prints levels 1–5.
 */
export function featuresTable(className: string, s: ClassStats, derived: DerivedClass & LinkedClass): string {
  const slotLevels = Math.max(0, ...(derived.spellSlots ?? []).map((row) => row.length));
  const header = [
    'Level',
    'Proficiency Bonus',
    'Class Features',
    ...(s.columns ?? []).map((c) => c.name),
    ...(s.spellcasting?.cantrips ? ['Cantrips'] : []),
    ...(s.spellcasting ? ['Prepared Spells'] : []),
    ...Array.from({ length: slotLevels }, (_, i) => sayText('class.slotLevel', { level: String(i + 1) })),
    ...(derived.pactSlots ? ['Spell Slots', 'Slot Level'] : []),
  ];
  const rows = derived.featureRows.map((row, i) => {
    const features: Phrase[] = [...row.features.map((f) => withNote(link(f.ref), f.note)), ...(row.subclass ? [say('class.subclassFeature')] : [])];
    const slots = derived.spellSlots?.[i] ?? [];
    return [
      String(i + 1),
      signed(derived.proficiencyBonus[i]!),
      features.length > 0 ? toMarkdown(joinWith(features, ', ')) : dash(),
      ...(s.columns ?? []).map((c) => escapeMarkdown(c.values[i]!)),
      ...(s.spellcasting?.cantrips ? [String(s.spellcasting.cantrips[i])] : []),
      ...(s.spellcasting ? [String(s.spellcasting.prepared[i])] : []),
      ...Array.from({ length: slotLevels }, (_, level) => (slots[level] ? String(slots[level]) : dash())),
      ...(derived.pactSlots ? [String(derived.pactSlots[i]!.slots), String(derived.pactSlots[i]!.slotLevel)] : []),
    ];
  });
  return table(sayText('class.featuresTable', { class: className }), header, rows);
}

/** The spell list, one titled table per spell level: Spell, School, and Special (C, R, M, or "—"). */
export function spellListTables(className: string, derived: LinkedClass): string[] {
  return derived.spellList.map(({ level, spells }) =>
    table(
      level === 0 ? sayText('class.cantrips', { class: className }) : sayText('class.spellLevel', { level: String(level), class: className }),
      ['Spell', 'School', 'Special'],
      spells.map((spell) => {
        const special = [spell.concentration && 'C', spell.ritual && 'R', spell.material && 'M'].filter((x): x is string => typeof x === 'string');
        return [toMarkdown(link(spell.ref)), name('school', spell.school), special.length > 0 ? special.join(', ') : dash()];
      }),
    ),
  );
}

/** An option's lines under its name: "Prerequisite: …" and "Cost: …", as markdown. */
export function optionLines(s: ClassOptionStats): string[] {
  return [
    ...(s.prerequisite === undefined ? [] : [sayMarkdown('classOption.prerequisite', { prerequisite: markdown(s.prerequisite) })]),
    ...(s.cost === undefined ? [] : [sayMarkdown('classOption.cost', { cost: s.cost })]),
  ];
}

/** The title of an option's closing "Repeatable." paragraph. */
export const OPTION_REPEATABLE = sayText('classOption.repeatable');

/** "Wizard Subclass: Evoker", the subclass page's heading. */
export const subclassHeading = (className: string, subclassName: string): string => sayText('subclass.heading', { class: className, name: subclassName });

export interface ClassGlanceData {
  primaryAbility: { label: string; badges: string[]; text: string };
  savingThrows: { label: string; badges: string[] };
  hitDie: { label: string; die: string; atLevel1: string; perLevel: string };
  training: { label: string; rows: { key: string; html: string }[] };
  skills: { label: string; text: string };
}

/** Data for the 5-column at-a-glance strip in a class detail hero. */
export function classGlanceData(s: ClassStats, derived: DerivedClass, refs: TextRefs): ClassGlanceData {
  const abilities = s.primaryAbility.abilities.map((a) => name('ability', a));
  return {
    primaryAbility: {
      label: sayText('class.glancePrimaryAbility'),
      badges: s.primaryAbility.abilities.map((a) => a.toUpperCase()),
      text: toPlain(s.primaryAbility.join ? list(abilities, s.primaryAbility.join) : abilities[0]!),
    },
    savingThrows: {
      label: sayText('class.glanceSavingThrows'),
      badges: s.savingThrows.map((a) => a.toUpperCase()),
    },
    hitDie: {
      label: sayText('class.glanceHitDie'),
      die: s.hitDie,
      atLevel1: sayText('class.glanceHitPointsAtLevel1', { hp: String(derived.hitPoints.atLevel1) }),
      perLevel: sayText('class.glanceHitPointsPerLevel', { die: String(derived.hitPoints.die), fixed: String(derived.hitPoints.fixedPerLevel) }),
    },
    training: {
      label: sayText('class.glanceTraining'),
      rows: [
        { key: sayText('class.glanceTrainingArmor'), html: renderInlineMarkdown(s.armor, refs) },
        { key: sayText('class.glanceTrainingWeapons'), html: renderInlineMarkdown(s.weapons, refs) },
        ...(s.tools === undefined ? [] : [{ key: sayText('class.glanceTrainingTools'), html: renderInlineMarkdown(s.tools, refs) }]),
      ],
    },
    skills: {
      label: sayText('class.glanceSkillsHeading', { count: String(s.skills.choose) }),
      text: s.skills.from ? s.skills.from.map((skill) => name('skill', skill)).join(', ') : sayText('class.glanceAnySkills', { count: String(s.skills.choose) }),
    },
  };
}

export interface ProgressionFeature {
  id: string;
  name: string;
  href: string;
  summaryHtml: string;
}

export interface ProgressionEarlier {
  id: string;
  name: string;
  href: string;
}

export interface ProgressionLevel {
  level: number;
  levelLabel: string;
  pb: string;
  columns: { name: string; value: string }[];
  cantrips?: number;
  prepared?: number;
  spellSlotsText?: string;
  pactSlotsText?: string;
  features: ProgressionFeature[];
  subclass: boolean;
  earlier: ProgressionEarlier[];
}

export interface ClassProgressionLabels {
  sliderLabel: string;
  rangeLabel: string;
  pb: string;
  cantrips: string;
  prepared: string;
  spellSlots: string;
  pactSlots: string;
  subclassFeature: string;
  empty: string;
  earlier: string;
}

export interface ClassProgressionData {
  id: string;
  levels: ProgressionLevel[];
  labels: ClassProgressionLabels;
  subclassesHref?: string;
}

const ORDINALS = ['1st', '2nd', '3rd'];
const ordinal = (n: number): string => ORDINALS[n - 1] ?? `${n}th`;
const firstParagraph = (text: string): string => text.split(/\n\s*\n/, 1)[0] ?? text;

/** Pre-rendered per-level progression data for the ClassProgression island. */
export function classProgressionData(
  classId: string,
  className: string,
  derived: DerivedClass & LinkedClass,
  featuresByRef: Map<string, { id: string; name: string; text: string }>,
  refs: TextRefs,
  subclassesHref?: string,
): ClassProgressionData {
  const byLevel = levelFeatures(derived.featureRows);
  const levels: ProgressionLevel[] = derived.levels.map((lvl, i) => {
    const row = byLevel[i]!;
    const spellSlotsText =
      lvl.spellSlots === undefined
        ? undefined
        : lvl.spellSlots
            .flatMap((count, slotIdx) => (count > 0 ? [sayText('class.progressionSlotCount', { ordinal: ordinal(slotIdx + 1), count: String(count) })] : []))
            .join(' · ');
    const pactSlotsText =
      lvl.pactSlots === undefined
        ? undefined
        : sayText('class.progressionPactSlotsValue', { slots: String(lvl.pactSlots.slots), level: String(lvl.pactSlots.slotLevel) });
    return {
      level: lvl.level,
      levelLabel: sayText('class.progressionLevel', { level: String(lvl.level) }),
      pb: signed(lvl.proficiencyBonus),
      columns: lvl.columns,
      ...(lvl.cantrips !== undefined && { cantrips: lvl.cantrips }),
      ...(lvl.prepared !== undefined && { prepared: lvl.prepared }),
      ...(spellSlotsText !== undefined && spellSlotsText !== '' && { spellSlotsText }),
      ...(pactSlotsText !== undefined && { pactSlotsText }),
      features: row.features.flatMap((f) => {
        const entry = featuresByRef.get(f.ref);
        if (!entry) return [];
        return [
          {
            id: entry.id,
            name: toPlain(withNote(entry.name, f.note)),
            href: `#${entry.id}`,
            summaryHtml: renderInlineMarkdown(firstParagraph(entry.text), refs),
          },
        ];
      }),
      subclass: row.subclass,
      earlier: row.earlier.flatMap((e) => {
        const entry = featuresByRef.get(e.ref);
        return entry ? [{ id: entry.id, name: entry.name, href: `#${entry.id}` }] : [];
      }),
    };
  });
  return {
    id: `class-progression-${classId}`,
    levels,
    labels: {
      sliderLabel: sayText('class.progressionSlider', { class: className }),
      rangeLabel: sayText('class.progressionRange'),
      pb: sayText('class.progressionPb'),
      cantrips: sayText('class.progressionCantrips'),
      prepared: sayText('class.progressionPrepared'),
      spellSlots: sayText('class.progressionSpellSlots'),
      pactSlots: sayText('class.progressionPactSlots'),
      subclassFeature: sayText('class.subclassFeature'),
      empty: sayText('class.progressionEmpty'),
      earlier: sayText('class.progressionEarlier'),
    },
    ...(subclassesHref !== undefined && { subclassesHref }),
  };
}
