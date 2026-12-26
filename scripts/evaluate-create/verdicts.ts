// Lens D's verdicts (issue #925): each thing the create forms hold twice, with the version to keep, or why both stay. `covers` names the
// measured pairs a verdict answers for, by the keys `keysOf` gives them, so `duplicates.ts` can say which have none. The control a merge
// keeps is lens C's standard (`census.ts`). A round edits the rows a change made wrong and runs it again.

export interface Verdict {
  id: string;
  what: string;
  places: string;
  verdict: 'merge' | 'keep';
  /** The version a merge keeps, or the reason to keep both. */
  keep: string;
  /** A merge's risk, and its place in the order. */
  risk?: 'low' | 'medium' | 'high';
  order?: number;
  /** What the merge waits for: another merge, or lens C's object contract, which the owner hasn't approved. */
  after?: string;
  contract?: true;
  covers: string[];
}

const merge = (id: string, order: number, risk: Verdict['risk'] & string, what: string, places: string, keep: string, covers: string[], more: Partial<Verdict> = {}): Verdict => ({ id, what, places, verdict: 'merge', keep, risk, order, covers, ...more });
const separate = (id: string, what: string, places: string, keep: string, covers: string[]): Verdict => ({ id, what, places, verdict: 'keep', keep, covers });

export const VERDICTS: readonly Verdict[] = [
  // --- Still to merge. None changes a control.
  merge('M-4', 1, 'low', 'Small helpers written again', 'A pattern’s escape (editor-support.ts, tools.ts), the last level (FeatureCard, RulesDataEditor, class.ts), a creature’s action lists (STAT_BLOCK_LISTS beside ACTION_LISTS; CREATURE_LISTS in tools.ts and targets.ts), a value as words (item-sheet.tsx, ArchetypeDialog.tsx), and a feature’s first level', 'escapeRegex, class.ts’s LEVELS, and ACTION_LISTS, each from one place; refName’s neighbour for a value as words',
    ['name:firstLevel', 'name:MAX_LEVEL', 'name:LEVELS', 'name:CREATURE_LISTS']),
  merge('M-6', 2, 'low', 'A class’s and a subclass’s features, and the library entries they link', 'setFeatures in both sheets; links in background.ts and subclass.ts', 'One setFeatures beside featureRefs, and one reader of a single link',
    ['exact:forms/class-sheet.tsx+forms/subclass-sheet.tsx', 'near:setFeatures', 'near:links', 'name:links']),
  merge('M-21', 3, 'low', 'A stat block’s line and list labels', 'LINE_LABELS and LIST_LABELS in StatBlockEditor.tsx; coreLines, detailLines, and itemSections in lib/stat-block.ts', 'The page’s own, exported from lib/stat-block.ts, which writes “Bonus Actions” where the editor writes “Bonus actions”', []),

  // --- Kept as they are.
  separate('K-1', 'A price and a class’s count', 'CostField in equipment-sheet.tsx; page/OptionCostField.tsx', 'One is a price in coins, the other a number of what the class counts', []),
  separate('K-2', 'An item’s modifiers and the Rules data editor', 'ModifierEditor in item-sheet.tsx; RulesDataEditor.tsx', 'Two shapes in the schema: ItemModifier has a value for each variant and no value by level', []),
  separate('K-3', 'Each form’s list of the properties it copies', 'the *_FIELDS lists, such as SPELL_FIELDS', 'Naming each property is how the round trip finds one the form drops',
    ['props', 'name:REF_FIELDS', 'name:VARIANT_FIELDS']),
  separate('K-4', 'Lists that hold the form’s own words or order', 'WHILE_WORDS, WEAPON_WORDS, ARMOR_GROUPS, and SPEED_MODES in rules-fields.ts; ARMOR_WORDS; KIND_LABELS, LIST_KINDS, and OTHER_KINDS of an action; HEIGHTS', 'The phrase book has no such words, or the order is the point. A test holds the rules-fields.ts ones to the schema',
    ['list:create/page/rules-fields.ts WHILE_WORDS', 'list:create/page/rules-fields.ts WEAPON_WORDS', 'list:create/page/rules-fields.ts ARMOR_GROUPS', 'list:create/page/rules-fields.ts SPEED_MODES', 'list:forms/class-training.ts ARMOR_WORDS',
      'list:forms/creature-action.tsx KIND_LABELS', 'list:forms/creature-action.tsx LIST_KINDS', 'list:forms/creature-action.tsx OTHER_KINDS', 'list:forms/species-sheet.tsx HEIGHTS']),
  separate('K-6', 'LevelTrack, and the class page’s tracks', 'page/LevelTrack.tsx; ClassProgression, SubclassLevelTrack', 'components.md lists the page’s two as separate on purpose; the form’s holds buttons', []),
  separate('K-7', 'FeatureCard and OptionCard', 'page/FeatureCard.tsx; page/OptionCard.tsx', 'A feature has levels and rules data, an option a cost and a prerequisite; they share their parts already', []),
  separate('K-8', 'DiceField and DiePick; ListPick and RefPick; Combobox and SuggestText', 'page/', 'Each pair is one built on the other, or a short fixed list beside a search of the library', []),
  separate('K-9', 'The same name for different things', 'Row, words, plain, span, middle, Variant, OTHER, ROLL, EditorProps, KIND_LABELS, CATEGORIES, module, and the like', 'Private to their files, each a different job',
    ['name:Row', 'name:words', 'name:plain', 'name:span', 'name:middle', 'name:Variant', 'name:OTHER', 'name:ROLL', 'name:EditorProps', 'name:KIND_LABELS', 'name:CATEGORIES', 'name:module', 'name:Field', 'name:optionOf', 'name:clamp', 'name:DICE',
      'name:Armor', 'name:Weapon', 'name:blank', 'name:CONTROL', 'name:isGroup', 'name:NAMED', 'name:Obj', 'name:PATH', 'name:RULES', 'name:say', 'name:settled', 'name:WEAPON_WORDS', 'name:withKind']),
  separate('K-10', 'One list of the ruleset’s values, read in several files', 'ABILITIES, SKILLS, SIZES, DAMAGE_TYPES, CREATURE_TYPES, ABILITY_IDS, ABILITY_OPTIONS', 'Each reads the phrase book’s vocabulary; none types a value',
    ['name:ABILITIES', 'name:SKILLS', 'name:SIZES', 'name:DAMAGE_TYPES', 'name:CREATURE_TYPES', 'name:ABILITY_IDS', 'name:ABILITY_OPTIONS', 'name:RULESET']),
  separate('K-11', 'A form module’s own functions', 'toDraft, toEntry, controlOf, and OWN across the form modules', 'Each reads and writes its own stats around envelope.ts, which holds what every entry shares. M-15, one table for every form’s problem links, is left out by the spec',
    ['name:toDraft', 'name:toEntry', 'name:controlOf', 'near:toDraft', 'name:componentAt']),
  separate('K-12', 'Two short functions of one shape', 'renameList and renameColumn; pickOptionLists and pickVariants; stepBack and stepForward; setModifiers and setGrants', 'Each pair is a few lines on different data, and a shared one would need a flag or a callback longer than either',
    ['near:renameList', 'near:pickOptionLists', 'near:stepBack', 'near:setModifiers']),
];

const file = (at: string) => at.replace(/:[\d-]+$/, '');

/** The key of each measured pair, by which a verdict covers it. */
export function keysOf(measured: {
  exact: { pairs: readonly { a: string; b: string }[] };
  near: readonly (readonly { name: string }[])[];
  sameNames: Readonly<Record<string, unknown>>;
  lists: readonly { at: string; name: string; repeats: string }[];
}): string[][] {
  const listKey = (l: { at: string; name: string; repeats: string }) => (l.repeats.endsWith('properties') ? ['props'] : [`list:${file(l.at)} ${l.name}`]);
  return [
    ...measured.exact.pairs.map(({ a, b }) => {
      const both = [file(a), file(b)].sort();
      const from = [a, b].map((at) => at.replace(/-\d+$/, '')).sort();
      return [`exact:${both.join('+')}`, `exact:${from.join('+')}`, ...(both.every((f) => /^forms\/.*\.ts$/.test(f)) ? ['exact:forms .ts'] : [])];
    }),
    ...measured.near.map((group) => [...new Set(group.map((unit) => `near:${unit.name}`))]),
    ...Object.keys(measured.sameNames).map((name) => [`name:${name}`]),
    ...measured.lists.map(listKey),
  ];
}

/** The measured pairs no verdict covers, and the verdicts' keys that match no pair: both empty when the round is whole. */
export function unjudged(measured: Parameters<typeof keysOf>[0], verdicts: readonly Verdict[] = VERDICTS): { pairs: number; without: string[]; unmatched: string[] } {
  const pairs = keysOf(measured);
  const covered = new Set(verdicts.flatMap((v) => v.covers));
  const found = new Set(pairs.flat());
  return { pairs: pairs.length, without: [...new Set(pairs.filter((keys) => !keys.some((key) => covered.has(key))).map((keys) => keys[0]!))], unmatched: [...covered].filter((key) => !found.has(key)) };
}
