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
  // --- Nothing a reader sees changes.
  merge('M-1', 1, 'low', 'Reading an entry into a draft and writing it back', 'toDraft, toEntry, and OWN in all 10 form modules; the same three for a feature, an option, and a trait', 'One pair for the entry’s own fields, from condition.ts, and one for a component, from class-option.ts. Each form passes only its stats',
    ['exact:forms .ts', 'near:toDraft', 'near:toEntry', 'near:featureToDraft', 'near:featureToEntry', 'name:OWN', 'name:toDraft', 'name:toEntry']),
  merge('M-2', 2, 'low', 'Copying named properties', 'pick in class, creature, item, and stat-block; pickObject in background and equipment; pickRequires, pickEffects, pickBenefits, pickSizes, pickTraitRefs, and two pickRefs', 'item.ts’s pick and each, in a file of their own. The copies differ on a value that isn’t an object: {} in three files, nothing in the others',
    ['exact:forms/item.ts+forms/stat-block.ts', 'near:pick', 'near:pickObject', 'near:pickEffects', 'name:pick', 'name:pickObject', 'name:pickRef', 'name:REF_FIELDS']),
  merge('M-3', 3, 'low', 'Lists the ruleset holds, typed again', '29 lists the scan finds and 5 it can’t (Range, Duration, spell levels, challenge ratings, an item modifier’s effects)', 'phrases.json’s vocabulary through wording.ts, as RulesDataEditor reads it; tables.json for the ratings; the rules entries’ names for weapon properties and masteries; SPEED_ORDER and SENSE_ORDER in lib/creature.ts; rules-fields.ts for the words only it has',
    ['name:ABILITIES', 'name:ABILITY_OPTIONS', 'name:ABILITY_IDS', 'name:SKILLS', 'name:SIZES', 'name:DAMAGE_TYPES', 'name:CREATURE_TYPES', 'name:vocabulary',
      'list:create/StatBlockEditor.tsx ABILITIES', 'list:create/page/Chips.tsx ABILITIES', 'list:forms/creature-options.ts SIZES', 'list:forms/creature-options.ts CREATURE_TYPES', 'list:forms/creature-options.ts ABILITY_IDS',
      'list:forms/creature-options.ts DAMAGE_TYPES', 'list:forms/creature-options.ts SKILLS', 'list:forms/creature-sheet.tsx CreatureSheet', 'list:forms/class-training.ts ARMOR_ORDER', 'list:forms/class-sheet.tsx HIT_DICE',
      'list:forms/class-sheet.tsx PROGRESSIONS', 'list:forms/equipment-sheet.tsx COST_UNITS', 'list:forms/equipment-sheet.tsx DAMAGE_TYPES', 'list:forms/equipment-sheet.tsx WEAPON_PROPERTIES', 'list:forms/equipment-sheet.tsx MASTERY_OPTIONS',
      'list:forms/feat-sheet.tsx CATEGORIES', 'list:forms/item-sheet.tsx CATEGORIES', 'list:forms/item-sheet.tsx RARITIES', 'list:forms/item-sheet.tsx ABILITIES', 'list:forms/item-sheet.tsx WEAPONS', 'list:forms/item-sheet.tsx WHILES',
      'list:forms/species-sheet.tsx CREATURE_TYPES', 'list:forms/species-sheet.tsx SIZES', 'list:forms/spell-sheet.tsx SCHOOLS', 'list:forms/spell-sheet.tsx CASTING_UNITS', 'list:forms/spell-sheet.tsx AREA_SHAPES',
      'list:forms/spell-sheet.tsx DURATION_UNITS', 'list:forms/spell-sheet.tsx counted']),
  merge('M-4', 4, 'low', 'Small helpers written again', 'A challenge rating as text (3), a level’s number (2), a component’s first level (2), a pattern’s escape (3), capitals (6), dice patterns (4), a sum of dice (2), a group’s top group (3), a ref’s name when none is known (11), the last level (3), and a creature’s four lists (7)', 'formatCr, levelOf, titleCase and capitalize, diceAverage’s reader and tokens.ts’s DICE, categoryOf, and class-training-sheet’s useRefName; ACTION_LISTS for the four lists',
    ['name:firstLevel', 'name:DICE', 'name:MAX_LEVEL', 'name:LEVELS', 'name:CREATURE_LISTS', 'name:clamp', 'name:toggled', 'name:RULESET', 'near:stepBack']),
  merge('M-5', 5, 'low', 'Two ways to give the margin its panels', 'margin with marginTitle (class, feat, spell); marginPanels (creature, item). SpellMargin and ItemStatBlocksMargin are one component', 'marginPanels', ['near:ItemStatBlocksMargin']),
  merge('M-6', 6, 'low', 'A class’s and a subclass’s features, and what a component carries', 'The Features list and setFeatures in both sheets; componentAt ×3; links ×2; setting modifiers or grants ×5; a species trait’s fields beside FeatureCard’s', 'subclass-sheet.tsx’s list and FeatureCard’s setRules, each a shared part; one componentAt by list path and type',
    ['exact:forms/class-sheet.tsx+forms/subclass-sheet.tsx', 'near:setFeatures', 'near:componentAt', 'near:links', 'near:setModifiers', 'name:componentAt', 'name:links']),
  // --- What a reader sees gets more alike.
  merge('M-7', 7, 'low', 'Lines the detail page already words', 'formatStartingOption beside startingEquipment; itemSpellLine beside spellLine; signed ×5 beside derive.ts’s', 'The page’s own: lib/starting-equipment.ts, lib/item.ts, and derive.ts’s signed. slots.ts keeps a plain hyphen in the text it stores', ['name:signed', 'name:signedText']),
  merge('M-8', 8, 'low', 'A card’s labeled row', 'Field in creature-fields.tsx beside Field and Fields in page/Field.tsx, with their own classes and width', 'page/Field.tsx: it hides the label from a screen reader, whose control already says it', ['name:Field']),
  merge('M-9', 9, 'low', 'A group of chips over a list', 'ChipSet twice, and 10 groups built by hand (skills ×2, classes, weapon properties ×3, While, armor, weapon groups, kinds of tool)', 'Chips.tsx’s ChipSet (C’s standard), with a most, and picks kept in the list’s order as RulesDataEditor’s does', ['name:ChipSet']),
  merge('M-10', 10, 'low', 'A class’s armor and weapon training', 'The sheet’s Armor and Weapons cards, and the margin’s Training as the starting class', 'The sheet’s chips. The margin keeps the multiclass’s, built from the same part', ['name:WEAPON_WORDS'], { after: 'M-9; the owner, since create.md describes both' }),
  // --- A control changes.
  merge('M-11', 11, 'medium', 'A list of links', 'RefList, EquipmentRefs, the rows of StartingEquipmentCard, RefRows with SpellRows, and a class’s tools', 'RefList (C’s standard) in a file of its own, with an optional count and plain-text rows', []),
  merge('M-12', 12, 'medium', 'An optional value', 'Optional in page/Field.tsx; Optional and Feet in creature-fields.tsx; the other ways lens C lists (C-10)', 'page/Field.tsx’s (C’s standard), with a stacked form for prose', ['name:Optional'], { after: 'M-8' }),
  merge('M-13', 13, 'medium', 'Comparing, and taking a part', 'CompareDialog and the Compare in Neighbours; Parts and Borrow; three ways to pick a challenge rating', 'CompareDialog opened with the neighbor as its other side; the parts list of PartsBin for both; a ListPick for the rating', []),
  merge('M-14', 14, 'medium', 'The older fields', 'fields.tsx, RepeatList, and NumberField in StatBlockEditor; SelectField in ArchetypeDialog; the select in CompareDialog', 'EditText, EntryList, Scrub, and ListPick. TextField’s check for an SRD name moves to EditText', ['name:optionOf'], { after: 'A way to edit a list inside a card: EntryList opens a card of its own, and only one can be open' }),
  merge('M-15', 15, 'medium', 'Leading a problem to its control', 'controlOf in all 10 modules, with the entry’s own fields ×10, starting equipment ×2, stat blocks ×2, and a component’s ×3', 'creature.ts’s, which turns a path into a control path, with each form’s exceptions as a table', ['name:controlOf', 'exact:forms/item.ts:142+forms/spell.ts:88', 'exact:forms/equipment.ts:210+forms/spell.ts:88', 'exact:forms/feat.ts:107+forms/spell.ts:88', 'exact:forms/background.ts:128+forms/spell.ts:88']),
  merge('M-16', 16, 'medium', 'A search with a list under it', 'RefSearch’s keys and rows beside Combobox’s and OptionList’s', 'Combobox’s list and keys; RefSearch keeps what it adds and offers', []),
  merge('M-17', 17, 'medium', 'Whole numbers', 'Scrub, DiceField’s box, the slot form’s number box, NumberField', 'Scrub (C’s standard, C-3). The calculator keeps NumberField', [], { after: 'M-14' }),
  merge('M-18', 18, 'medium', 'How a thing recharges', 'RechargeField in creature-fields.tsx and in item-sheet.tsx', 'The creature’s order, with an item’s amount (C’s standard, C-4)', ['name:RechargeField'], { contract: true }),
  // --- The largest, and the contract decides them.
  merge('M-19', 19, 'high', 'Damage', 'DamageRow, the slot form’s damage fields, a weapon’s two fields, the box of code', 'The slot form’s damage fields (C’s standard, C-1), reading and writing each place’s own data', [], { contract: true, after: 'M-17' }),
  merge('M-20', 20, 'high', 'A DC, an attack bonus, an area, and a condition', 'Adjusted with a ListPick, the box of code, and the slot lists; SlotForm’s area and the Range line’s; the condition list and RefRows', 'C’s standard for each (C-6, C-14, C-19)', [], { contract: true, after: 'M-19' }),

  // --- Kept as they are.
  separate('K-1', 'CostField, twice', 'page/CostField.tsx; equipment-sheet.tsx', 'One is a price in coins, the other a number of what the class counts. Rename the class’s (C’s census says the same)', ['name:CostField']),
  separate('K-2', 'An item’s modifiers and the Rules data editor', 'ModifierEditor in item-sheet.tsx; RulesDataEditor.tsx', 'Two shapes in the schema: ItemModifier has a value for each variant and no value by level. They should share their words (M-3) and their chips (M-9)', []),
  separate('K-3', 'Each form’s list of the properties it copies', '28 lists in the scan, such as SPELL_FIELDS', 'Naming each property is how the round trip finds one the form drops. But only creature, item, spell, and the stat block are compared with the schema (D-9)',
    ['props', 'name:ITEM_FIELDS', 'name:VARIANT_FIELDS']),
  separate('K-4', 'Lists that hold the form’s own words or order', 'WHILE_WORDS, WEAPON_WORDS, ARMOR_GROUPS, and SPEED_MODES in rules-fields.ts; ARMOR_WORDS; KIND_LABELS, LIST_KINDS, and OTHER_KINDS of an action; HEIGHTS', 'The phrase book has no such words, or the order is the point. A test holds the rules-fields.ts ones to the schema',
    ['list:create/page/rules-fields.ts WHILE_WORDS', 'list:create/page/rules-fields.ts WEAPON_WORDS', 'list:create/page/rules-fields.ts ARMOR_GROUPS', 'list:create/page/rules-fields.ts SPEED_MODES', 'list:forms/class-training.ts ARMOR_WORDS',
      'list:forms/creature-action.tsx KIND_LABELS', 'list:forms/creature-action.tsx LIST_KINDS', 'list:forms/creature-action.tsx OTHER_KINDS', 'list:forms/species-sheet.tsx HEIGHTS']),
  separate('K-5', 'ARMOR in creature-options.ts', 'The rules’ armor names, in lower case', 'A test compares it with the rules data, and lens B’s options for AC (B-1) decide what it becomes', []),
  separate('K-6', 'LevelTrack, and the class page’s tracks', 'page/LevelTrack.tsx; ClassProgression, SubclassLevelTrack', 'components.md lists the page’s two as separate on purpose; the form’s holds buttons', []),
  separate('K-7', 'FeatureCard and OptionCard', 'page/FeatureCard.tsx; page/OptionCard.tsx', 'A feature has levels and rules data, an option a cost and a prerequisite; they share their parts already', []),
  separate('K-8', 'DiceField and DiePick; ListPick and RefPick; Combobox and SuggestText', 'page/', 'Each pair is one built on the other, or a short fixed list beside a search of the library', []),
  separate('K-9', 'The same name for different things', 'Row, words, plain, span, middle, Variant, OTHER, ROLL, EditorProps, KIND_LABELS, CATEGORIES, withKind, module', 'Private to their files. Only Row and KIND_LABELS are worth a clearer name',
    ['name:Row', 'name:words', 'name:plain', 'name:span', 'name:middle', 'name:Variant', 'name:OTHER', 'name:ROLL', 'name:EditorProps', 'name:KIND_LABELS', 'name:CATEGORIES', 'name:withKind', 'name:module']),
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
