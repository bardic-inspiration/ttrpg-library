// Text for a dnd-5e-2024 class and subclass (docs/rulesets/dnd-5e-2024.md#classes, docs/rulesets/dnd-5e-2024.md#subclasses):
// the Core Traits lines, the "Becoming a <Class> as a Level 1 or Multiclass Character" bullets, the
// Features table, feature and option headings, the summary's features by level, and the spell
// list, worded through the phrase book. Tables are markdown pipe tables, with each feature and
// spell a `{ref:…}` token, so they render with the site's table style.

import { anchorId } from '#lib/rules.ts';
import { classSpell, levelFeatures, levelOf } from '#rulesets/dnd-5e-2024/classes.ts';
import { isOfficial } from '#rulesets/module.ts';
import { signed } from '#rulesets/dnd-5e-2024/derive.ts';
import type { ClassFeatureStats, ClassOptionStats, ClassSpell, ClassStats, DerivedClass, LinkedClass, LinkedSubclassParent, SpellStats, StartingOption } from '#rulesets/dnd-5e-2024/types.ts';
import type { TocItem } from '#site/lib/entries/accordion.ts';
import { present } from '#site/lib/entries/display.ts';
import { renderInlineMarkdown, type TextRefs } from '#site/lib/entries/markdown.ts';
import { castingTimeBase, formatRange } from './spell.ts';
import { startingEquipment, startingItem } from './starting-equipment.ts';
import type { PropertyLine } from '#site/lib/entries/template.ts';
import { url } from '#site/lib/url.ts';
import { countOf, escapeMarkdown, joinWith, link, list, markdown, name, say, sayMarkdown, sayText, toMarkdown, toPlain, withArticle, withNote, type Phrase } from './wording.ts';

export { levelFeatures };

/** The Core Traits table as labeled lines, in the SRD's order; Tool Proficiencies only when present, and Primary Ability once a draft has one. */
export function classLines(className: string, s: ClassStats, names: Map<string, string> = new Map()): PropertyLine[] {
  const abilities = s.primaryAbility.abilities.map((a) => name('ability', a));
  const skills = s.skills.from
    ? sayMarkdown('class.chooseSkills', { count: String(s.skills.choose), skills: list(s.skills.from.map((skill) => name('skill', skill)), 'or') })
    : sayMarkdown('class.chooseAnySkills', { count: countOf(s.skills.choose, 'skill') });
  return [
    ...(abilities.length === 0 ? [] : [{ label: 'Primary Ability', value: toMarkdown(s.primaryAbility.join ? list(abilities, s.primaryAbility.join) : abilities[0]!), markdown: true }]),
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
  spellListAll: sayText('class.spellListAll', { class: className }),
  subclasses: sayText('class.subclasses', { class: className }),
  subclassesHeading: sayText('class.subclassesHeading'),
  subclassShowOnTimeline: sayText('class.subclassShowOnTimeline'),
  subclassShownOnTimeline: sayText('class.subclassShownOnTimeline'),
  startingEquipment: sayText('class.startingEquipment'),
  equipmentOr: sayText('class.equipmentOr'),
  multiclassSection: sayText('class.multiclassSection'),
  allFeatures: sayText('class.allFeatures', { class: className }),
});

/** "Features at 3 · 6 · 10 · 14" for the Subclasses section header. */
export const subclassLevelsNote = (levels: number[]): string =>
  sayText('class.subclassLevelsNote', { levels: levels.join(' · ') });

/** The level a feature is described at: its first. */
export const featureLevel = (s: ClassFeatureStats): number => {
  const first = s.levels[0]!;
  return typeof first === 'number' ? first : first.level;
};

/** "Level 1: Rage", or "Levels 4, 8, 12: Ability Score Improvement" for a feature gained again. */
export const featureHeading = (featureName: string, s: ClassFeatureStats): string =>
  s.levels.length > 1
    ? sayText('classFeature.headingLevels', { levels: s.levels.map(levelOf).join(', '), name: featureName })
    : sayText('classFeature.heading', { level: String(featureLevel(s)), name: featureName });

/**
 * A page's features by level, for its structured summary (docs/site/rules.md#accordion-pages): a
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
  return featuresTableData(className, s, derived).full;
}

/** Print can divide a wide table at the casting columns. Both halves repeat the level. */
export function featuresTableData(className: string, s: ClassStats, derived: DerivedClass & LinkedClass) {
  const slotLevels = Math.max(0, ...(derived.spellSlots ?? []).map((row) => row.length));
  const core = [
    'Level',
    'Proficiency Bonus',
    'Class Features',
    ...(s.columns ?? []).map((c) => c.name),
  ];
  const header = [
    ...core,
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
  const title = sayText('class.featuresTable', { class: className });
  return {
    full: table(title, header, rows),
    split(): string[] {
      if (core.length === header.length) return [];
      const casting = (cells: string[]) => [cells[0]!, ...cells.slice(core.length)];
      const slots = derived.pactSlots ? sayText('class.progressionPactSlots') : sayText('class.progressionSpellSlots');
      return [
        table(title, core, rows.map((row) => row.slice(0, core.length))),
        table(`${className} · ${slots}`, casting(header), rows.map(casting)),
      ];
    },
  };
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
  hitDie: { label: string; die: string; dieName: string };
  training: { label: string; rows: { key: string; html: string }[] };
  skills: { label: string; text: string };
}

/** Data for the 5-column at-a-glance strip in a class detail hero. */
export function classGlanceData(s: ClassStats, refs: TextRefs): ClassGlanceData {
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
      dieName: name('hitDie', s.hitDie),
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
      text: s.skills.from ? s.skills.from.map((skill) => name('skill', skill)).join(', ') : sayText('class.glanceAnySkills', { count: countOf(s.skills.choose, 'skill') }),
    },
  };
}

/**
 * The class preview's trait tiles, from the same `classGlanceData` the hero strip reads, so a
 * trait's label and value are the same in both. Training lines carry the markdown the hero renders.
 */
export function classTraitLines(s: ClassStats, casterType: string, glance: ClassGlanceData): PropertyLine[] {
  const training = [
    { label: glance.training.rows[0]!.key, value: s.armor },
    { label: glance.training.rows[1]!.key, value: s.weapons },
    ...(s.tools === undefined ? [] : [{ label: glance.training.rows[2]!.key, value: s.tools }]),
  ].map((row) => ({ label: row.label.replace(/:$/, ''), value: row.value, markdown: true }));
  return [
    { label: glance.primaryAbility.label, value: glance.primaryAbility.text },
    { label: glance.savingThrows.label, value: glance.savingThrows.badges.join(' · ') },
    { label: sayText('class.glanceHpAtLevel1'), value: sayText('class.hpAtLevel1', { die: s.hitDie.slice(1) }) },
    { label: sayText('class.glanceSpellcasting'), value: sayText(`class.casterLabel.${casterType}`) },
    ...training,
    { label: glance.skills.label, value: glance.skills.text },
  ];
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

export interface ProgressionSubclassFeature {
  id: string;
  name: string;
  href: string;
}

export interface ProgressionSubclass {
  id: string;
  name: string;
  official: boolean;
  featuresByLevel: { level: number; features: ProgressionSubclassFeature[] }[];
}

export interface ClassProgressionData {
  id: string;
  classId: string;
  levels: ProgressionLevel[];
  labels: ClassProgressionLabels;
  subclasses?: ProgressionSubclass[];
  subclassesHref?: string;
}

const ORDINALS = ['1st', '2nd', '3rd'];
const ordinal = (n: number): string => ORDINALS[n - 1] ?? `${n}th`;
const firstParagraph = (text: string): string => text.split(/\n\s*\n/, 1)[0] ?? text;
const hrefFor = (refs: TextRefs, path: string): string =>
  refs.base !== undefined ? `${refs.base}${path.startsWith('/') ? path.slice(1) : path}` : url(path);

/**
 * Pre-rendered per-level progression data for the ClassProgression island. Features link to their
 * sections at `featuresHref` (the class page's path), on the page itself by default.
 */
export function classProgressionData(
  classId: string,
  className: string,
  derived: DerivedClass & LinkedClass,
  featuresByRef: Map<string, { id: string; name: string; text: string }>,
  refs: TextRefs,
  subclassesHref?: string,
  featuresHref = '',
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
            href: `${featuresHref}#${entry.id}`,
            summaryHtml: renderInlineMarkdown(firstParagraph(entry.text), refs),
          },
        ];
      }),
      subclass: row.subclass,
      earlier: row.earlier.flatMap((e) => {
        const entry = featuresByRef.get(e.ref);
        return entry ? [{ id: entry.id, name: entry.name, href: `${featuresHref}#${entry.id}` }] : [];
      }),
    };
  });
  const subclasses: ProgressionSubclass[] = (derived.subclassCards ?? []).map((sub) => ({
    id: sub.id,
    name: sub.name,
    official: sub.official,
    featuresByLevel: sub.featuresByLevel.map((group) => ({
      level: group.level,
      features: group.features.map((f) => ({
        id: anchorId(f.ref),
        name: toPlain(withNote(f.name, f.note)),
        href: hrefFor(refs, `${refs.ruleset}/${sub.ref}/#${anchorId(f.ref)}`),
      })),
    })),
  }));
  return {
    id: `class-progression-${classId}`,
    classId,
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
    ...(subclasses.length > 0 && { subclasses }),
    ...(subclassesHref !== undefined && { subclassesHref }),
  };
}

export interface EquipmentPill {
  kind: 'ref' | 'text';
  html: string;
}

export interface EquipmentOptionData {
  letter: string;
  label: string;
  pills: EquipmentPill[];
  gp?: string;
  gpOnly: boolean;
}

/** Structured starting equipment options (Option A, B, C…) for the screen card grid. */
export function equipmentOptionsData(options: StartingOption[], names: Map<string, string>, refs: TextRefs): EquipmentOptionData[] {
  return options.map((option, i) => {
    const letter = String.fromCharCode(65 + i);
    const items = option.items ?? [];
    const pills: EquipmentPill[] = items.map((item) =>
      typeof item === 'string'
        ? { kind: 'text', html: renderInlineMarkdown(item, refs) }
        : { kind: 'ref', html: renderInlineMarkdown(toMarkdown(startingItem(item, names)), refs) },
    );
    const gp = option.gp === undefined ? undefined : sayText('coins.gp', { amount: String(option.gp) });
    return {
      letter,
      label: sayText('class.equipmentOption', { letter }),
      pills,
      ...(gp !== undefined && { gp }),
      gpOnly: items.length === 0 && gp !== undefined,
    };
  });
}

export interface SpellListRow {
  name: string;
  href: string;
  schoolKey: string;
  school: string;
  castingTime: string;
  range: string;
  tags: { letter: string; label: string }[];
}

export interface SpellListTab {
  id: string;
  label: string;
  sublabel: string;
  count: number;
  tableLabel: string;
  spells: SpellListRow[];
}

/** One spell as a spell list's table prints it: its name and page, school, casting time, range, and tags (C, R, M). */
export function spellRow(spell: ClassSpell, refs: TextRefs): SpellListRow {
  return {
    name: refs.names.get(spell.ref) ?? spell.ref,
    href: hrefFor(refs, `${refs.ruleset}/${spell.ref}/`),
    schoolKey: spell.school,
    school: name('school', spell.school),
    castingTime: spell.castingTime
      ? present(spell.castingTime.note)
        ? `${castingTimeBase(spell.castingTime)} ${spell.castingTime.note}`
        : castingTimeBase(spell.castingTime)
      : dash(),
    range: spell.range ? formatRange(spell.range) : dash(),
    tags: [
      ...(spell.concentration ? [{ letter: 'C', label: sayText('class.spellTagConcentration') }] : []),
      ...(spell.ritual ? [{ letter: 'R', label: sayText('class.spellTagRitual') }] : []),
      ...(spell.material ? [{ letter: 'M', label: sayText('class.spellTagMaterial') }] : []),
    ],
  };
}

/**
 * One library spell's row for a class create page's spell list (`data/<ruleset>/spell-rows.json`, docs/site.md#index-build):
 * its printed row, plus what the list picks it by: its id, level, the classes it names, and whether it is official.
 */
export interface SpellRowRecord extends SpellListRow {
  id: string;
  level: number;
  classes: string[];
  official: boolean;
}

/** Each spell among `entries` as its spell-rows record, sorted by name: the class create page's whole library of spells. */
export function spellRowRecords(entries: readonly { type: string; id: string; name: string; author?: unknown; stats: unknown }[], ruleset: string): SpellRowRecord[] {
  const spells = entries.filter((e) => e.type === 'spell');
  const refs: TextRefs = { names: new Map(spells.map((e) => [`spell/${e.id}`, e.name])), ruleset };
  return spells
    .map((e) => {
      const stats = e.stats as SpellStats;
      return {
        id: e.id,
        level: stats.level,
        classes: stats.classes.map((c) => c.ref),
        official: isOfficial(e),
        ...spellRow(classSpell(`spell/${e.id}`, stats), refs),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/** Per-level spell tabs and rows for the progressive-enhanced screen spell list. */
export function spellListTabsData(derived: LinkedClass, refs: TextRefs): SpellListTab[] {
  return derived.spellList.map(({ level, spells }) => ({
    id: String(level),
    label: level === 0 ? sayText('class.spellTabCantripLabel') : String(level),
    sublabel: level === 0 ? sayText('class.spellTabCantripSublabel') : sayText('class.spellTabLevelSublabel'),
    count: spells.length,
    tableLabel: level === 0 ? sayText('class.spellTabCantripSublabel') : sayText('classFeature.level', { level: String(level) }),
    spells: spells.map((spell) => spellRow(spell, refs)),
  }));
}

/**
 * Wires `[data-subclass-picker]` card toggle buttons to update `aria-pressed` and `[data-selected]`,
 * and dispatches `class-subclass-change` on `window` for `ClassProgression`.
 */
export function initSubclassCards(root: ParentNode = document): void {
  const sections: HTMLElement[] = [];
  if (root instanceof HTMLElement && root.matches('[data-subclass-picker]')) sections.push(root);
  for (const el of root.querySelectorAll<HTMLElement>('[data-subclass-picker]')) sections.push(el);

  for (const section of sections) {
    if (section.hasAttribute('data-subclass-ready')) continue;
    section.setAttribute('data-subclass-ready', '');
    const buttons = [...section.querySelectorAll<HTMLButtonElement>('[data-subclass-toggle]')];
    for (const button of buttons) {
      button.addEventListener('click', () => {
        const targetId = button.dataset.subclassToggle ?? null;
        const classId = button.dataset.classId;
        const nextPressed = button.getAttribute('aria-pressed') !== 'true';
        for (const other of buttons) {
          const active = other === button && nextPressed;
          other.setAttribute('aria-pressed', String(active));
          const label = active ? other.dataset.labelOn : other.dataset.labelOff;
          if (label) other.textContent = label;
          const card = other.closest<HTMLElement>('[data-subclass-id]');
          if (card) card.dataset.selected = String(active);
        }
        window.dispatchEvent(
          new CustomEvent('class-subclass-change', {
            detail: { classId, subclassId: nextPressed ? targetId : null },
          }),
        );
      });
    }
  }
}

/** Labels and text traits for a subclass's parent-class header band. */
export function subclassParentBandData(parent: LinkedSubclassParent): { label: string; traits: string; backLabel: string } {
  const primary = parent.primaryAbility.abilities
    .map((a) => a.toUpperCase())
    .join(parent.primaryAbility.join === 'or' ? ' / ' : ', ');
  const saves = parent.savingThrows.map((a) => a.toUpperCase()).join(', ');
  return {
    label: sayText('subclass.parentBandLabel', { class: parent.name }),
    traits: sayText('subclass.parentTraits', { primary, saves, hitDie: parent.hitDie }),
    backLabel: sayText('subclass.backToParent', { class: parent.name }),
  };
}

/** Fixed headings and labels for a subclass page's hero and timeline. */
export const subclassWords = (className: string) => ({
  otherSubclasses: sayText('subclass.otherSubclasses', { class: className }),
  trackTitle: sayText('subclass.trackTitle'),
});

export interface SubclassTrackCell {
  level: number;
  kind: 'subclass' | 'class' | 'neutral';
  href?: string;
  label?: string;
}

export interface SubclassTrackLabel {
  level: number;
  text: string;
  /** 1-based CSS grid column start (inclusive, >= 1). */
  start: number;
  /** 1-based CSS grid column end (exclusive, <= 21). */
  end: number;
  /** True when shifted left to sit flush right under a late level (e.g. level 20). */
  alignEnd?: boolean;
}

export interface SubclassTrackData {
  title: string;
  cells: SubclassTrackCell[];
  labels: SubclassTrackLabel[];
}

/**
 * 20-cell level track and non-overlapping under-track labels bounded to column 21
 * for a subclass's hero footer.
 */
export function subclassTrackData(
  parent: LinkedSubclassParent,
  features: { id: string; name: string; stats: ClassFeatureStats }[],
  ruleset: string,
): SubclassTrackData {
  const byLevel = new Map<number, { id: string; name: string }[]>();
  for (const f of features) {
    for (const level of f.stats.levels.map(levelOf)) {
      byLevel.set(level, [...(byLevel.get(level) ?? []), { id: f.id, name: f.name }]);
    }
  }
  const subclassSet = new Set(parent.subclassLevels);
  const classSet = new Set(parent.classFeatureLevels);
  const parentHref = url(`${ruleset}/${parent.ref}/`);

  const cells: SubclassTrackCell[] = Array.from({ length: 20 }, (_, i) => {
    const level = i + 1;
    if (subclassSet.has(level)) {
      const atLevel = byLevel.get(level) ?? [];
      const first = atLevel[0];
      return {
        level,
        kind: 'subclass',
        ...(first && { href: `#${first.id}` }),
        label: sayText('subclass.trackSubclassLevel', {
          level: String(level),
          features: atLevel.map((f) => f.name).join(', '),
        }),
      };
    }
    if (classSet.has(level)) {
      return {
        level,
        kind: 'class',
        href: parentHref,
        label: sayText('subclass.trackClassLevel', { level: String(level), class: parent.name }),
      };
    }
    return { level, kind: 'neutral' };
  });

  const sortedLevels = [...new Set(parent.subclassLevels)].sort((a, b) => a - b).filter((lvl) => byLevel.has(lvl));
  const labels: SubclassTrackLabel[] = sortedLevels.map((lvl, i) => ({
    level: lvl,
    text: byLevel.get(lvl)!.map((f) => f.name).join(' · '),
    start: lvl,
    end: i + 1 < sortedLevels.length ? sortedLevels[i + 1]! : 21,
  }));

  // Keep late-level labels (e.g. Paladin level 20) readable by borrowing unused trailing columns
  // from the preceding interval without overlapping it or exceeding column 21.
  if (labels.length >= 2) {
    const last = labels[labels.length - 1]!;
    const prev = labels[labels.length - 2]!;
    const span = last.end - last.start;
    if (span < 3) {
      const minPrevEnd = Math.min(prev.end, prev.start + 3);
      const borrow = Math.min(3 - span, prev.end - minPrevEnd);
      if (borrow > 0) {
        prev.end -= borrow;
        last.start -= borrow;
        last.alignEnd = true;
      }
    }
  }

  return { title: sayText('subclass.trackTitle'), cells, labels };
}
