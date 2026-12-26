// Classes and subclasses for dnd-5e-2024 (docs/rulesets/dnd-5e-2024.md#classes, docs/rulesets/dnd-5e-2024.md#subclasses):
// what a class derives from its own stats and from the library, and the checks on both types and
// their class-feature components.

import { isOfficial, type Issue, type LinkedEntry, type LinkedLibrary, type LinkTarget } from '../module.ts';
import type { ClassFeatureStats, ClassLevel, ClassSpell, ClassStats, ClassSubclassFeature, ClassSubclassSummary, DerivedClass, FeatureLevel, LinkedClass, LinkedSubclass, LinkedSubclassParent, LinkedSubclassSibling, SpellStats, SubclassStats, Tables } from './types.ts';

const LEVELS = Array.from({ length: 20 }, (_, i) => i + 1);

/** A feature level's number, with or without a note. */
export const levelOf = (level: FeatureLevel): number => (typeof level === 'number' ? level : level.level);

/** The die size of a hit die string (`"d8"` -> `8`). */
export const dieSize = (die: ClassStats['hitDie']): number => Number(die.slice(1));

/** The fixed Hit Points per level after the first: half the die, plus 1 (SRD 5.2 "Character Creation"). */
export const fixedHp = (die: number): number => die / 2 + 1;

/** The slots a caster of `progression` has at each level 1–20: the Multiclass Spellcaster table's, or Pact Magic's. */
function slotsByLevel(progression: NonNullable<ClassStats['spellcasting']>['progression'] | undefined, tables: Tables): Pick<DerivedClass, 'spellSlots' | 'pactSlots'> {
  if (progression === 'full') return { spellSlots: LEVELS.map((level) => [...tables.multiclassSpellSlots[level - 1]!]) };
  if (progression === 'half') return { spellSlots: LEVELS.map((level) => [...tables.multiclassSpellSlots[Math.ceil(level / 2) - 1]!]) };
  if (progression === 'pact') return { pactSlots: tables.pactMagic.map((row) => ({ ...row })) };
  return {};
}

/**
 * The proficiency bonus, hit points, and per-level progression (levels 1–20) from `stats` and
 * `tables`: a full caster reads the Multiclass Spellcaster table at its level, a half caster at
 * half its level rounded up, and a pact caster the Pact Magic table.
 */
export function deriveClass(stats: ClassStats, tables: Tables): DerivedClass {
  const progression = stats.spellcasting?.progression;
  const { spellSlots, pactSlots } = slotsByLevel(progression, tables);
  const die = dieSize(stats.hitDie);
  const levels: ClassLevel[] = LEVELS.map((level, i) => ({
    level,
    proficiencyBonus: tables.proficiencyBonusByLevel[i]!,
    columns: (stats.columns ?? []).map((c) => ({ name: c.name, value: c.values[i]! })),
    ...(stats.spellcasting?.cantrips !== undefined && { cantrips: stats.spellcasting.cantrips[i]! }),
    ...(stats.spellcasting !== undefined && { prepared: stats.spellcasting.prepared[i]! }),
    ...(spellSlots !== undefined && { spellSlots: [...spellSlots[i]!] }),
    ...(pactSlots !== undefined && { pactSlots: { ...pactSlots[i]! } }),
    subclass: stats.subclassLevels.includes(level),
  }));
  return {
    proficiencyBonus: [...tables.proficiencyBonusByLevel],
    casterType: progression ?? 'none',
    ...(spellSlots !== undefined && { spellSlots }),
    ...(pactSlots !== undefined && { pactSlots }),
    hitPoints: { die, atLevel1: die, fixedPerLevel: fixedHp(die) },
    levels,
  };
}

/** Per-level features gained at `level` and deduplicated features from earlier levels (`1 .. level - 1`). */
export interface LevelFeatures {
  level: number;
  features: { ref: string; note?: string }[];
  earlier: { ref: string }[];
  subclass: boolean;
}

/**
 * Features gained at each level 1–20 and the deduplicated earlier features (`levels < n`), in
 * first-seen order across repeated features.
 */
export function levelFeatures(featureRows: LinkedClass['featureRows']): LevelFeatures[] {
  const seen = new Set<string>();
  return featureRows.map((row, i) => {
    const earlier = [...seen].map((ref) => ({ ref }));
    for (const f of row.features) seen.add(f.ref);
    return { level: i + 1, features: row.features, earlier, subclass: row.subclass };
  });
}

/** A spell as a spell list's row reads it: its school, casting time, range, and tags. */
export const classSpell = (ref: string, s: SpellStats): ClassSpell => ({
  ref,
  school: s.school,
  concentration: s.duration.concentration,
  ritual: s.ritual,
  material: s.components.m?.costGp !== undefined,
  castingTime: s.castingTime,
  range: s.range,
});

/** Whether one of the class's features is its "<Class> Subclass" feature, gained at the first subclass level. */
export const subclassFeatureNamed = (stats: ClassStats, find: (ref: string) => { name: string; stats?: unknown } | undefined): boolean =>
  stats.features.some(({ ref }) => {
    const feature = find(ref);
    return /\bsubclass\b/i.test(feature?.name ?? '') && ((feature!.stats as ClassFeatureStats | undefined)?.levels ?? []).some((level) => levelOf(level) === stats.subclassLevels[0]);
  });

/**
 * What a class derives from the library: its Features table's Class Features column, from its
 * features' levels and its subclass levels (the first only while no feature there is named for the subclass); its spell list, every spell whose `classes`
 * names it plus its own `spells`; and its subclasses. An official class's spell list and subclasses
 * are official entries only; homebrew that names it shows in its page's Homebrew links (docs/site/detail.md#detail-page).
 */
export function deriveClassLinked(id: string, stats: ClassStats, library: LinkedLibrary): LinkedClass {
  const { entries, resolve } = library;
  const self = resolve(`class/${id}`);
  const listed = self && isOfficial(self) ? (e: LinkedEntry) => isOfficial(e) : () => true;
  const named = subclassFeatureNamed(stats, (ref) => resolve(ref));
  const featureRows = LEVELS.map((level) => ({
    features: stats.features.flatMap(({ ref }) => {
      const feature = resolve(ref)?.stats as ClassFeatureStats | undefined;
      const at = feature?.levels.find((l) => levelOf(l) === level);
      if (at === undefined) return [];
      return [typeof at === 'number' ? { ref } : { ref, note: at.note }];
    }),
    subclass: stats.subclassLevels.slice(named ? 1 : 0).includes(level),
  }));

  const own = new Set((stats.spells ?? []).map((s) => s.ref));
  const spells = entries.filter((e) => e.type === 'spell' && listed(e) && ((e.stats as SpellStats).classes.some((c) => c.ref === `class/${id}`) || own.has(`spell/${e.id}`)));
  const levels = [...new Set(spells.map((e) => (e.stats as SpellStats).level))].sort((a, b) => a - b);
  const spellList = levels.map((level) => ({
    level,
    spells: spells
      .filter((e) => (e.stats as SpellStats).level === level)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((e) => classSpell(`spell/${e.id}`, e.stats as SpellStats)),
  }));

  const subclasses = entries
    .filter((e) => e.type === 'subclass' && listed(e) && (e.stats as SubclassStats).class.ref === `class/${id}`)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((e) => `subclass/${e.id}`);
  const subclassCards: ClassSubclassSummary[] = entries
    .filter((e) => e.type === 'subclass' && (e.stats as SubclassStats).class.ref === `class/${id}`)
    .sort((a, b) => {
      const diff = Number(isOfficial(b)) - Number(isOfficial(a));
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    })
    .map((sub) => {
      const subStats = sub.stats as SubclassStats;
      const byLevel = new Map<number, ClassSubclassFeature[]>();
      for (const { ref } of subStats.features) {
        const feat = resolve(ref);
        if (!feat) continue;
        const featStats = feat.stats as ClassFeatureStats;
        for (const fl of featStats.levels) {
          const level = levelOf(fl);
          const note = typeof fl === 'number' ? undefined : fl.note;
          const item: ClassSubclassFeature = { ref, name: feat.name, ...(note !== undefined && { note }) };
          byLevel.set(level, [...(byLevel.get(level) ?? []), item]);
        }
      }
      const featuresByLevel = [...byLevel.entries()]
        .sort(([a], [b]) => a - b)
        .map(([level, features]) => ({ level, features }));
      return {
        ref: `subclass/${sub.id}`,
        id: sub.id,
        name: sub.name,
        tagline: subStats.tagline,
        official: isOfficial(sub),
        ...(sub.source !== undefined && { source: sub.source }),
        featuresByLevel,
      };
    });

  return { featureRows, spellList, subclasses, subclassCards, subclassCount: subclasses.length };
}

/**
 * What a subclass derives from the library (docs/rulesets/dnd-5e-2024.md#subclasses): its parent class's
 * traits and level distribution (when resolved), and its sibling subclasses of the same parent
 * class (excluding self), official first then alphabetical.
 */
export function deriveSubclassLinked(id: string, stats: SubclassStats, library: LinkedLibrary): LinkedSubclass {
  const { entries, resolve } = library;
  const parentEntry = resolve(stats.class.ref);
  let parent: LinkedSubclassParent | undefined;
  if (parentEntry?.type === 'class') {
    const parentStats = parentEntry.stats as ClassStats;
    const classFeatureLevels = [
      ...new Set(
        parentStats.features.flatMap(({ ref }) => {
          const feature = resolve(ref)?.stats as ClassFeatureStats | undefined;
          return feature ? feature.levels.map(levelOf) : [];
        }),
      ),
    ]
      .filter((level) => !parentStats.subclassLevels.includes(level))
      .sort((a, b) => a - b);
    parent = {
      ref: stats.class.ref,
      name: parentEntry.name,
      primaryAbility: parentStats.primaryAbility,
      savingThrows: [...parentStats.savingThrows],
      hitDie: parentStats.hitDie,
      subclassLevels: [...parentStats.subclassLevels],
      classFeatureLevels,
    };
  }
  const siblings: LinkedSubclassSibling[] = entries
    .filter((e) => e.type === 'subclass' && e.id !== id && (e.stats as SubclassStats).class.ref === stats.class.ref)
    .sort((a, b) => Number(isOfficial(b)) - Number(isOfficial(a)) || a.name.localeCompare(b.name))
    .map((e) => ({
      ref: `subclass/${e.id}`,
      id: e.id,
      name: e.name,
      tagline: (e.stats as SubclassStats).tagline,
      official: isOfficial(e),
      ...(e.source !== undefined && { source: e.source }),
    }));
  return { ...(parent !== undefined && { parent }), siblings };
}

/** The saves more creatures and spells ask for; a class has one of these and one of the others (SRD 5.2 "Classes"). */
const COMMON_SAVES: readonly string[] = ['dex', 'con', 'wis'];

/** A class's subclass levels ascend, and only a homebrew class lists `spells`; counts that contradict each other warn. */
export function checkClass(stats: ClassStats, official: boolean): Issue[] {
  const issues: Issue[] = [];
  const levels = stats.subclassLevels;
  if (levels.some((level, i) => i > 0 && level <= levels[i - 1]!)) {
    issues.push({ level: 'error', path: 'stats.subclassLevels', message: `subclass levels ${levels.join(', ')} must ascend` });
  }
  if (official && stats.spells) {
    issues.push({ level: 'error', path: 'stats.spells', message: "an official class's spell list is derived from its spells' classes; only a homebrew class lists spells" });
  }
  const warning = (path: string, message: string) => issues.push({ level: 'warning', path, message });
  const saves = stats.savingThrows ?? [];
  if (saves.length === 2 && saves.filter((a) => COMMON_SAVES.includes(a)).length !== 1) {
    warning('stats.savingThrows', 'a class saves with one of DEX, CON, or WIS and one of STR, INT, or CHA: change one');
  }
  for (const [key, noun] of [['cantrips', 'cantrips'], ['prepared', 'prepared spells']] as const) {
    const counts = stats.spellcasting?.[key] ?? [];
    const at = counts.findIndex((n, i) => i > 0 && n < counts[i - 1]!);
    if (at > 0) warning(`stats.spellcasting.${key}[${at}]`, `level ${at + 1} has fewer ${noun} than level ${at}: raise it`);
  }
  const { choose, from } = stats.skills ?? {};
  if (from && choose > from.length) warning('stats.skills.choose', `a player chooses ${choose} skills, but ${from.length} are listed: list more, or lower the number`);
  return issues;
}

/** A feature's levels ascend. */
export function checkClassFeature(stats: ClassFeatureStats): Issue[] {
  const levels = stats.levels.map(levelOf);
  return levels.some((level, i) => i > 0 && level <= levels[i - 1]!)
    ? [{ level: 'error', path: 'stats.levels', message: `levels ${levels.join(', ')} must ascend` }]
    : [];
}

/** The first level of each listed feature whose stats are known, in list order. */
const featureLevels = (features: { ref: string }[], target: LinkTarget): { ref: string; index: number; levels: number[] }[] =>
  features.flatMap(({ ref }, index) => {
    const found = target(ref);
    return found?.type === 'class-feature' ? [{ ref, index, levels: (found.stats as ClassFeatureStats).levels.map(levelOf) }] : [];
  });

/** Features listed in level order, by each feature's first level. */
const levelOrder = (features: ReturnType<typeof featureLevels>): Issue[] =>
  features.flatMap((f, i): Issue[] => {
    const before = features[i - 1];
    return before && f.levels[0]! < before.levels[0]!
      ? [{ level: 'error', path: `stats.features[${f.index}]`, message: `${f.ref} at level ${f.levels[0]} is listed after ${before.ref} at level ${before.levels[0]}; features are in level order` }]
      : [];
  });

/**
 * The levels at which the class's table shows something new: more or higher spell slots, another cantrip, or a column's new
 * value. The SRD's own classes give some levels nothing else.
 */
function tableGains(stats: ClassStats, tables: Tables): Set<number> {
  const { spellSlots, pactSlots } = slotsByLevel(stats.spellcasting?.progression, tables);
  const cantrips = stats.spellcasting?.cantrips;
  const row = (i: number) => JSON.stringify([spellSlots?.[i], pactSlots?.[i], cantrips?.[i]]);
  const column = (i: number) => (stats.columns ?? []).some(({ values }) => !!values?.[i]?.trim() && values[i] !== values[i - 1]);
  return new Set(LEVELS.filter((_, i) => i > 0 && (row(i) !== row(i - 1) || column(i))));
}

/**
 * A class's features are in level order, its first subclass level is a feature's level, and
 * (warnings) it has a level 1 feature and no level that gains nothing: no feature, no subclass level, and nothing new in its table.
 */
export function checkClassLinks(stats: ClassStats, target: LinkTarget, tables: Tables): Issue[] {
  // A class with no features has that one mistake, which its schema names.
  if (stats.features.length === 0) return [];
  const features = featureLevels(stats.features, target);
  const issues = levelOrder(features);
  const first = stats.subclassLevels[0]!;
  if (!features.some((f) => f.levels[0] === first)) {
    issues.push({ level: 'error', path: 'stats.subclassLevels[0]', message: `no feature is described at level ${first}, the first subclass level; it is the level of the class's subclass feature` });
  }
  const filled = new Set([...features.flatMap((f) => f.levels), ...stats.subclassLevels, ...tableGains(stats, tables)]);
  if (!features.some((f) => f.levels.includes(1))) issues.push({ level: 'warning', path: 'stats.features', message: 'no feature at level 1' });
  const empty = LEVELS.filter((level) => level > 1 && !filled.has(level));
  if (empty.length > 0) issues.push({ level: 'warning', path: 'stats.features', message: `no feature or subclass level at level ${empty.join(', ')}` });
  return issues;
}

/**
 * A subclass's features are in level order, each of their levels is one of its class's subclass
 * levels, and each subclass level has a feature.
 */
export function checkSubclassLinks(stats: SubclassStats, target: LinkTarget): Issue[] {
  const features = featureLevels(stats.features, target);
  const issues = levelOrder(features);
  const parent = target(stats.class.ref);
  if (parent?.type !== 'class') return issues;
  const allowed = (parent.stats as ClassStats).subclassLevels;
  for (const f of features) {
    const outside = f.levels.filter((level) => !allowed.includes(level));
    if (outside.length > 0) {
      issues.push({ level: 'error', path: `stats.features[${f.index}]`, message: `${f.ref} is at level ${outside.join(', ')}, not one of ${stats.class.ref}'s subclass levels (${allowed.join(', ')})` });
    }
  }
  if (features.length === stats.features.length) {
    const missing = allowed.filter((level) => !features.some((f) => f.levels.includes(level)));
    if (missing.length > 0) issues.push({ level: 'error', path: 'stats.features', message: `no feature at subclass level ${missing.join(', ')} of ${stats.class.ref}` });
  }
  return issues;
}
