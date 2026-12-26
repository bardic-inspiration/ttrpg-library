// Lens C's census (issue #925): each kind of value a create form holds, the one control named as its standard, and every place the
// kind appears, with how it's shown, added, edited, cleared, and removed there. A row names the source controls it covers (`at`), so
// `standards.ts` can say which places no row covers. A round edits the rows a change made wrong and runs it again.

export type Form = 'creature' | 'spell' | 'item' | 'equipment' | 'class' | 'subclass' | 'species' | 'background' | 'feat' | 'condition';
export const FORMS: readonly Form[] = ['creature', 'spell', 'item', 'equipment', 'class', 'subclass', 'species', 'background', 'feat', 'condition'];

const PAGE = 'components/create/page';
const SHEETS = 'rulesets/dnd-5e-2024/forms';

/** Each kind's standard: one control, by component and file, and what it still needs before it can take every place. */
export const STANDARDS = {
  'whole number': { control: 'Scrub', file: `${PAGE}/Scrub.tsx`, needs: 'The arrow keys once it has been clicked, as they work before a click' },
  dice: { control: 'DiceField', file: `${PAGE}/DiceField.tsx`, needs: 'Its count and bonus as Scrubs: a drag, Shift for 10, a most, and Escape that keeps the card open' },
  damage: { control: 'DamageFields', file: 'components/create/DamageFields.tsx', needs: 'Nothing' },
  DC: { control: 'SlotForm, the DC fields: an ability, its Adjusted number, or Fixed', file: 'components/create/SlotEditor.tsx, fields in lib/create/slots.ts', needs: 'Nothing' },
  'attack bonus': { control: 'SlotForm, the attack bonus fields: an ability and its Adjusted number', file: 'components/create/SlotEditor.tsx, fields in lib/create/slots.ts', needs: 'Nothing' },
  distance: { control: 'Feet (a Scrub in steps of 5, then "ft.")', file: `${SHEETS}/creature-fields.tsx`, needs: 'A file of its own' },
  area: { control: 'SlotForm, the `area` fields', file: 'components/create/SlotEditor.tsx, fields in lib/create/slots.ts', needs: 'Nothing' },
  duration: { control: 'PickList, the `duration` choices', file: 'components/create/SlotEditor.tsx, choices in lib/create/slots.ts', needs: 'Nothing' },
  ability: { control: 'ListPick for one, AbilityChips for several', file: `${PAGE}/ListPick.tsx, ${PAGE}/Chips.tsx`, needs: 'Nothing' },
  skill: { control: 'ChipSet', file: `${PAGE}/Chips.tsx`, needs: 'Nothing' },
  'damage type': { control: 'ListPick for one, ChipSet for several', file: `${PAGE}/ListPick.tsx, ${PAGE}/Chips.tsx`, needs: 'Nothing' },
  condition: { control: 'PickList, the `condition` choices', file: 'components/create/SlotEditor.tsx, choices in lib/create/slots.ts', needs: 'Nothing' },
  size: { control: 'ListPick', file: `${PAGE}/ListPick.tsx`, needs: 'Nothing' },
  recharge: { control: 'RechargeField', file: `${SHEETS}/creature-fields.tsx`, needs: 'A shared file, and an amount regained (a DiceField, or all) for an item' },
  uses: { control: 'UsesField', file: `${SHEETS}/creature-fields.tsx`, needs: 'Nothing' },
  charges: { control: 'DiceField with `flat` and `bonus`', file: `${PAGE}/DiceField.tsx`, needs: 'As for dice' },
  cost: { control: 'CostField (an amount and a coin)', file: `${SHEETS}/equipment-sheet.tsx`, needs: 'A shared file' },
  'one link': { control: 'RefPick', file: `${PAGE}/RefPick.tsx`, needs: 'The author\'s own library, for a subclass\'s class' },
  'a list of links': { control: 'RefList (a RefPick or plain words, a count, a note, and × per row, over a RefSearch)', file: `${PAGE}/RefList.tsx`, needs: 'Nothing' },
  name: { control: 'EditText', file: `${PAGE}/EditText.tsx`, needs: 'Nothing' },
  prose: { control: 'EditText with `prose` (RulesField, RulesTextEditor)', file: `${PAGE}/EditText.tsx`, needs: 'Nothing' },
  'an optional value': { control: 'Optional (a faint + add, then the value and ×)', file: `${PAGE}/Field.tsx`, needs: 'Nothing' },
  'an ordered list': { control: 'EntryList', file: `${PAGE}/EntryList.tsx`, needs: 'Nothing' },
  // Not in the issue's list of kinds; without them these controls would be counted nowhere.
  'a choice from a list': { control: 'ListPick', file: `${PAGE}/ListPick.tsx`, needs: 'Nothing' },
  'yes or no': { control: 'ToggleChip', file: `${PAGE}/Chips.tsx`, needs: 'Nothing' },
  'words with usual wordings': { control: 'SuggestText', file: `${PAGE}/SuggestText.tsx`, needs: 'Nothing' },
  'a short note': { control: 'EditText', file: `${PAGE}/EditText.tsx`, needs: 'Nothing' },
} as const;
export type Kind = keyof typeof STANDARDS;

/** What an author sees and does with each control. */
const CONTROL = {
  Scrub: { shown: 'An underlined number', edited: 'Drag, arrow keys (Shift for 10), or click and type', cleared: 'Emptied, the old number comes back' },
  'Scrub over steps': { shown: 'An underlined word or number', edited: 'Drag, arrow keys, or click and type', cleared: 'Emptied, the old value comes back' },
  Adjusted: { shown: 'The derived number, underlined; colored once adjusted', edited: 'Drag, arrow keys, or click and type, which stores the difference', cleared: 'Set back to the derived number' },
  DiceField: { shown: 'A box, a drawn die, and a box', edited: 'Type or arrow up and down in a box; a menu of dice', cleared: 'Emptied, the old number comes back' },
  DiePick: { shown: 'A drawn die', edited: 'A menu of dice', cleared: 'Can\'t be' },
  SlotForm: { shown: 'Labeled fields in a popover, with the words they make', edited: 'Fields, then Insert or Enter', cleared: 'Can\'t be' },
  'number box': { shown: 'A plain number box', edited: 'Type or the browser\'s arrows; no drag', cleared: 'Emptied, Insert does nothing' },
  ListPick: { shown: 'The word in force, underlined, with an arrow', edited: 'The browser\'s own list', cleared: 'Only where the list has a "none"' },
  PickList: { shown: 'A search box over its choices, in a popover', edited: 'Type, arrow, Enter', cleared: '×' },
  chips: { shown: 'A chip per choice, filled when on', edited: 'Press a chip', cleared: 'Press it again' },
  CycleChip: { shown: 'One chip with the state in force', edited: 'Press it for the next state', cleared: 'Press on round to the first state' },
  EditText: { shown: 'Underlined words', edited: 'Type', cleared: 'Empty it' },
  EditList: { shown: 'Underlined words with commas', edited: 'Type, with a comma between', cleared: 'Empty it' },
  SuggestText: { shown: 'Underlined words with an arrow', edited: 'Type, or pick a usual wording', cleared: 'Empty it' },
  RefPick: { shown: 'The entry\'s name, with an arrow', edited: 'Type a name and pick', cleared: 'Empty it' },
  RefList: { shown: 'A row per entry: its picker, a count, a note, ×', edited: 'The row\'s picker, count, and note', cleared: 'Remove every row' },
  prose: { shown: 'A box with the text as it prints', edited: 'The rules-text editor', cleared: 'Empty it' },
  EntryList: { shown: 'A paragraph per item', edited: 'Click it for its card; ↑ and ↓ in the card', cleared: 'Remove every item' },
  rows: { shown: 'A row per item', edited: 'In the row; no reordering', cleared: 'Remove every row' },
  DamageFields: { shown: 'Dice, die, what\'s added, and type, under labels in a popover or as a row in a card', edited: 'The fields; in a popover, then Insert or Update. Pressing the value opens them again', cleared: 'Can\'t be' },
  'plain words': { shown: 'Plain words', edited: 'Typed over as text', cleared: 'Backspace' },
  'button strip': { shown: 'A row of drawn dice', edited: 'Press one', cleared: 'Type over the header' },
} as const;
export type ControlName = keyof typeof CONTROL;

/** How a value comes and goes. */
const PRESENCE = {
  always: { added: 'Always there', removed: 'Can\'t be' },
  optional: { added: 'A faint "+ Part"', removed: '×' },
  zero: { added: 'Raise the "—" above 0', removed: 'Lower it to 0' },
  chip: { added: 'Press its chip', removed: 'Press the chip again' },
  none: { added: 'Pick from "none"', removed: 'Pick "none"' },
  empty: { added: 'Type in the empty box', removed: 'Empty it' },
  row: { added: 'The From Library search, or "+ Part"', removed: '×' },
  card: { added: 'A faint "+ Part"', removed: 'Remove, in the card' },
  vanish: { added: 'A faint "+ Part"', removed: 'Empty the text, and the box goes with it' },
  slash: { added: '/ in the text', removed: '× on the chip' },
  words: { added: '/ in the text, then its picker', removed: 'Backspace, as text' },
  typed: { added: 'Typed', removed: 'Typed' },
} as const;
export type Presence = keyof typeof PRESENCE;

export type Verdict = 'follows' | 'change' | 'keep';

export interface CensusRow {
  kind: Kind;
  forms: readonly Form[];
  place: string;
  control: ControlName;
  presence: Presence;
  verdict: Verdict;
  /** Why it stays different, or what changes. */
  reason: string;
  /** Source controls, as `<file>/<component>|<control>|<label>` prefixes. */
  at: readonly string[];
  /** Where the spec or the owner approved a `keep`. A `keep` without it counts as not following. */
  approved?: string;
}

const row = (kind: Kind, forms: string, place: string, control: ControlName, presence: Presence, verdict: Verdict, reason: string, ...at: string[]): CensusRow => ({
  kind,
  forms: forms === 'all' ? FORMS : forms === 'all but creature' ? FORMS.filter((form) => form !== 'creature') : (forms.split(' ') as Form[]),
  place, control, presence, verdict, reason, at,
});

const RULES = 'class subclass species feat';
const FEATURE = 'class subclass';
const BLOCK = 'spell item';

const approved = (where: string, r: CensusRow): CensusRow => ({ ...r, approved: where });
/** The nine controls kept as they are by the owner's decision (docs/evaluation.md#approved-controls). */
const OWNER = 'decision 3 of #1015, accepted by the owner: docs/evaluation.md, Approved controls';

export const CENSUS: readonly CensusRow[] = [
  // --- Whole numbers
  row('whole number', 'creature', 'Armor Class, hit dice, ability scores, challenge rating', 'Scrub', 'always', 'follows', '', 'creature-sheet/CreatureSheet|Scrub|Armor', 'creature-sheet/CreatureSheet|Scrub|Hit dice', 'creature-sheet/CreatureSheet|Scrub|row.ability', 'creature-sheet/CreatureSheet|Scrub|Challenge'),
  row('whole number', 'creature', 'Initiative and skill bonuses', 'Adjusted', 'always', 'follows', 'A Scrub that stores a difference', 'creature-sheet/CreatureSheet|Adjusted|Initiative', 'creature-sheet/CreatureSheet|Adjusted|`${label} bonus`', 'Adjusted/Adjusted|Scrub'),
  row('whole number', 'creature', 'A modifier in text', 'SlotForm', 'slash', 'follows', 'Pick the ability from a list; the proficiency bonus has nothing to edit', 'SlotEditor/Field|ListPick'),
  row('whole number', 'spell', 'Level and casting time amount', 'Scrub over steps', 'always', 'follows', '', 'spell-sheet/SpellSheet|Scrub|Level', 'spell-sheet/SpellSheet|Scrub|Casting'),
  row('whole number', 'item', 'A modifier\'s value, and one per variant', 'Scrub', 'always', 'follows', '', 'item-sheet/ModifierEditor|Scrub'),
  row('whole number', 'equipment', 'Amounts, weights, armor, mount, and vehicle numbers', 'Scrub', 'always', 'follows', '', 'equipment-sheet/EquipmentSheet|Scrub|`Variant', 'equipment-sheet/EquipmentSheet|Scrub|Armor', 'equipment-sheet/EquipmentSheet|Scrub|Most', 'equipment-sheet/EquipmentSheet|Scrub|Strength', 'equipment-sheet/EquipmentSheet|Scrub|Carrying', 'equipment-sheet/EquipmentSheet|Scrub|Speed', 'equipment-sheet/EquipmentSheet|Scrub|Crew', 'equipment-sheet/EquipmentSheet|Scrub|Passengers', 'equipment-sheet/EquipmentSheet|Scrub|Cargo', 'equipment-sheet/EquipmentSheet|Scrub|Vehicle', 'equipment-sheet/EquipmentSheet|Scrub|Damage', 'equipment-sheet/EquipmentSheet|Scrub|Weight'),
  row('whole number', 'class', 'Skills and tools to choose, cantrips and prepared spells by level', 'Scrub', 'always', 'follows', '', 'class-sheet/ClassSheet|Scrub', 'class-training-sheet/TrainingLines|Scrub'),
  approved(OWNER, row('whole number', 'class', 'A table column\'s values by level', 'EditText', 'empty', 'keep', 'A column holds any words: a count, "1d6", or "+2"', 'class-sheet/ClassSheet|EditText|`${column.name')),
  approved(OWNER, row('whole number', 'class subclass', 'The subclass levels', 'chips', 'always', 'keep', 'A set of levels out of 20, on the track the class page prints', 'class-sheet/ClassSheet|LevelTrack', 'subclass-sheet/SubclassSheet|LevelTrack')),
  row('whole number', FEATURE, 'A feature\'s level, and each repeat', 'Scrub over steps', 'always', 'follows', '', 'FeatureCard/FeatureCard|Scrub'),
  row('whole number', 'feat', 'Least level and ability score', 'Scrub', 'always', 'follows', '', 'feat-sheet/FeatSheet|Scrub'),
  row('whole number', RULES, 'Every number of a modifier or grant, and the levels of its rows', 'Scrub', 'always', 'follows', '', 'RulesDataEditor/FieldControl|Scrub', 'RulesDataEditor/ModifierValue|Scrub', 'RulesDataEditor/LevelRows|Scrub', 'RulesDataEditor/FieldControl|LevelRows', 'RulesDataEditor/FieldControl|ModifierValue'),
  row('whole number', 'creature class background', 'How many of an item: gear, starting equipment', 'Scrub', 'always', 'follows', '', 'RefList/RefList|Scrub'),
  row('whole number', BLOCK, 'An embedded stat block\'s ability scores', 'Scrub', 'always', 'follows', '', 'StatBlockEditor/StatBlockEditor|Scrub'),
  row('whole number', 'all', 'A number a phrase asks for: a count, a spell level', 'Scrub', 'words', 'follows', 'Scrubbed in the slot form', 'SlotEditor/Field|Scrub'),
  approved('spec, Intentionally separate: DiceField’s box', row('whole number', 'all', 'How many dice, and what is added', 'DiceField', 'always', 'keep', 'A box takes “8d6 + 2” typed in one go, which a scrubbed number can\'t', 'DiceField/DiceField|input')),

  // --- Dice
  row('dice', 'equipment', 'A weapon\'s two-handed die', 'DiceField', 'chip', 'follows', '', 'equipment-sheet/EquipmentSheet|DiceField|Versatile'),
  row('dice', RULES, 'A damage die, once or by level', 'DiceField', 'always', 'follows', '', 'RulesDataEditor/FieldControl|DiceField'),
  row('dice', 'all but creature', 'A roll in text', 'DiceField', 'words', 'follows', '', 'SlotEditor/Field|DiceField'),
  row('dice', 'creature', 'A roll in text from a phrase', 'DiceField', 'slash', 'follows', '', 'SlotEditor/Field|DiceField'),
  approved(OWNER, row('dice', 'class', 'The hit die', 'DiePick', 'always', 'keep', 'One die, never a count: DiceField with `one` is the same picker', 'class-sheet/ClassSheet|DiePick')),
  approved(OWNER, row('dice', 'creature', 'Hit dice', 'Scrub', 'always', 'keep', 'The size sets the die and Constitution the bonus, so only the count is the author\'s', 'creature-sheet/CreatureSheet|Scrub|Hit dice')),
  row('dice', 'all', 'The die a table rolls', 'button strip', 'chip', 'change', 'DiePick in the table strip'),

  // --- Damage
  row('damage', 'creature', 'An action\'s damage', 'DamageFields', 'row', 'follows', '', 'creature-action/ActionDamage|DamageFields', 'creature-action/ActionDamage|RemoveButton'),
  row('damage', 'creature', 'Damage in text from a phrase', 'DamageFields', 'slash', 'follows', '', 'SlotEditor/SlotForm|DamageFields'),
  row('damage', 'creature', 'Damage in text from /, "Damage roll", or typed', 'DamageFields', 'slash', 'follows', '', 'SlotEditor/SlotForm|DamageFields'),
  row('damage', 'all but creature', 'Damage in text', 'DamageFields', 'words', 'follows', '', 'SlotEditor/SlotForm|DamageFields'),
  row('damage', 'equipment', 'A weapon\'s damage', 'DamageFields', 'always', 'follows', '', 'equipment-sheet/EquipmentSheet|DamageFields'),
  row('damage', BLOCK, 'Damage in an embedded stat block', 'DamageFields', 'words', 'follows', '', 'StatBlockEditor/StatBlockEditor|EditText|Text'),

  // --- DC and attack bonus
  row('DC', 'creature', 'An action\'s save, and Spellcasting\'s', 'Adjusted', 'always', 'follows', '', 'creature-action/ActionFields|Adjusted|Save DC', 'creature-sheet/CreatureSheet|Adjusted|Spell save'),
  row('DC', 'creature', 'A DC in text, derived or fixed', 'SlotForm', 'slash', 'follows', '', 'SlotEditor/Field|Adjusted'),
  approved('Object contract, decision 5 of the combined list, accepted by the owner: Scrub in an Optional', row('DC', 'item', 'A spell\'s save DC', 'Scrub', 'optional', 'keep', 'No ability gives an item\'s DC, so it is a plain number; print it "DC 13", as a creature\'s', 'item-sheet/ItemSpellCasting|Scrub|Save DC')),
  row('attack bonus', 'creature', 'An action\'s attack', 'Adjusted', 'always', 'follows', '', 'creature-action/ActionFields|Adjusted|Attack'),
  row('attack bonus', 'creature', 'An attack bonus in text', 'SlotForm', 'slash', 'follows', '', 'SlotEditor/Field|Adjusted'),
  approved('Object contract, decision 5 of the combined list, accepted by the owner: Scrub in an Optional', row('attack bonus', 'item', 'A spell\'s attack bonus', 'Scrub', 'optional', 'keep', 'No ability gives it; a plain signed number', 'item-sheet/ItemSpellCasting|Scrub|Spell attack')),

  // --- Distance
  row('distance', 'creature', 'Walking speed, reach, range', 'Scrub', 'always', 'follows', 'The same steps and "ft."', 'creature-sheet/CreatureSheet|Scrub|Walk', 'creature-action/ActionFields|Scrub'),
  row('distance', 'creature', 'Other speeds, senses, telepathy, long range', 'Scrub', 'zero', 'follows', 'How it is left out counts under "an optional value"', 'creature-sheet/CreatureSheet|Feet', 'creature-action/ActionFields|Optional|Long', 'creature-action/ActionFields|Scrub|Long', 'creature-fields/Feet', 'creature-fields/DashNumber'),
  row('distance', 'equipment', 'A weapon\'s range', 'Scrub', 'chip', 'follows', '', 'equipment-sheet/EquipmentSheet|Scrub|Normal', 'equipment-sheet/EquipmentSheet|Scrub|Long'),
  row('distance', 'spell', 'Range', 'Scrub', 'none', 'follows', 'Steps of 5 in feet, 1 in miles', 'spell-sheet/SpellSheet|Scrub|Range', 'spell-sheet/SpellSheet|ListPick|Range'),
  row('distance', 'species', 'Speed', 'Scrub', 'always', 'follows', 'Prints "30 feet", as the species page does', 'species-sheet/SpeciesSheet|Scrub'),
  approved(OWNER, row('distance', 'species', 'Height', 'Scrub', 'optional', 'keep', 'A least and a most in whole feet, stored as the words they print', 'species-sheet/HeightField|', 'species-sheet/SpeciesSheet|HeightField', 'RangeField/RangeField')),
  row('distance', 'all', 'A distance a phrase asks for', 'Scrub', 'words', 'follows', 'In steps of 5, then "ft."', 'SlotEditor/Field|Scrub'),

  // --- Area and duration
  row('area', 'spell', 'The Range line\'s area', 'ListPick', 'chip', 'follows', 'The area form\'s fields, on the line', 'spell-sheet/SpellSheet|Scrub|Area', 'spell-sheet/SpellSheet|ListPick|Area', 'spell-sheet/SpellSheet|Optional', 'spell-sheet/SpellSheet|Scrub|`Area'),
  row('area', 'all', 'An area in text', 'SlotForm', 'words', 'follows', '', 'SlotEditor/Field|ListPick'),
  row('area', 'creature', 'Whom a save targets', 'SlotForm', 'typed', 'follows', 'A one-line text with the area form beside it', 'creature-action/ActionFields|EditText|Targets'),
  row('duration', 'all', 'How long something lasts, in text', 'PickList', 'words', 'follows', 'Text by the contract, so nothing reopens it'),
  approved(OWNER, row('duration', 'spell', 'The Duration and Casting Time lines', 'ListPick', 'always', 'keep', 'Stored as an amount and a unit, which filters and checks read; a list of phrases can\'t give them', 'spell-sheet/SpellSheet|Scrub|Duration', 'spell-sheet/SpellSheet|ListPick|Duration', 'spell-sheet/SpellSheet|ListPick|Casting', 'spell-sheet/SpellSheet|ToggleChip|Up to')),

  // --- Ability and skill
  row('ability', 'creature item equipment class', 'The one ability a value uses', 'ListPick', 'always', 'follows', 'Reads "STR" on two forms and "Strength" on two: see the words table', 'creature-action/ActionFields|ListPick|label', 'creature-action/ActionFields|ListPick|Save', 'creature-sheet/CreatureSheet|ListPick|Spellcasting', 'item-sheet/ModifierEditor|ListPick|Ability', 'equipment-sheet/EquipmentSheet|ListPick|Tool', 'class-sheet/ClassSheet|ListPick|Spellcasting'),
  row('ability', `${RULES} background`, 'Several abilities', 'chips', 'chip', 'follows', '', 'feat-sheet/FeatSheet|AbilityChips', 'feat-sheet/FeatSheet|AbilityJoin', 'class-sheet/ClassSheet|AbilityChips', 'class-sheet/ClassSheet|AbilityJoin', 'background-sheet/BackgroundSheet|AbilityChips', 'RulesDataEditor/FieldControl|AbilityChips', 'RulesDataEditor/FieldControl|ToggleChip|All', 'Chips/AbilityChips', 'Chips/AbilityJoin'),
  approved('spec for #957: ChipSet leaves a chip that does more than turn on and off', row('ability', 'creature', 'Saving throw proficiencies', 'chips', 'chip', 'keep', 'A chip under each score, carrying the save it changes', 'creature-sheet/CreatureSheet|Chip')),
  approved('Object contract, decision 5 of the combined list, accepted by the owner: a pick list on insert, then typed', row('ability', 'all', 'An ability in text', 'PickList', 'words', 'keep', 'A word, not a value (contract); typing narrows it, which a browser list in a text can\'t', 'RulesDataEditor/ModifierValue|ListPick')),
  row('skill', `${RULES} background`, 'Several skills', 'chips', 'chip', 'follows', '', 'class-sheet/ClassSheet|ChipSet|Skills', 'background-sheet/BackgroundSheet|ChipSet|Skill', 'RulesDataEditor/FieldControl|ChipSet', 'RulesDataEditor/FieldControl|ToggleChip|Expertise', 'Chips/ChipSet'),
  approved('spec for #957: ChipSet leaves a chip that does more than turn on and off', row('skill', 'creature', 'Skills', 'CycleChip', 'chip', 'keep', 'Three states and a bonus each, where a chip holds two', 'creature-sheet/CreatureSheet|CycleChip', 'Chips/CycleChip')),

  // --- Damage type, condition, size
  row('damage type', 'creature', 'Resistances, vulnerabilities, damage immunities', 'chips', 'chip', 'follows', '', 'creature-sheet/CreatureSheet|ChipSet'),
  approved('Object contract, decision 5 of the combined list, accepted by the owner: a pick list on insert, then typed', row('damage type', 'all', 'A damage type in text', 'PickList', 'words', 'keep', 'A word (contract)')),
  row('condition', 'all', 'A condition in text', 'PickList', 'slash', 'follows', '', 'SlotEditor/SlotEditor'),
  approved('spec for #952: condition immunities become chips', row('condition', 'creature', 'Condition immunities', 'chips', 'chip', 'keep', 'A chip each, as the damage immunities above them, where text picks one from a list', 'creature-fields/ConditionChips')),
  row('size', 'creature species', 'Size', 'ListPick', 'always', 'follows', '', 'creature-sheet/CreatureSheet|ListPick|Size', 'species-sheet/SpeciesSheet|ListPick|sizes'),
  row('size', 'creature', 'A second size, a swarm\'s size', 'ListPick', 'none', 'follows', 'In its card: "+ Second size" with ×, and a list with "not a swarm"', 'creature-sheet/CreatureSheet|ListPick|Or size', 'creature-sheet/CreatureSheet|ListPick|Swarm'),
  approved('Object contract, decision 5 of the combined list, accepted by the owner: a pick list on insert, then typed', row('size', 'all', 'A creature size in text', 'PickList', 'words', 'keep', 'A word (contract)')),

  // --- Recharge, uses, charges
  row('recharge', 'creature', 'An action\'s recharge', 'ListPick', 'none', 'follows', '', 'creature-action/ActionFields|RechargeField', 'creature-fields/RechargeField'),
  approved('spec, Intentionally separate: the two recharges', row('recharge', 'item', 'How charges come back', 'DiceField', 'optional', 'keep', 'An amount and a time, where a creature\'s is a roll; both read when first', 'item-sheet/ChargesRecharge|ListPick', 'item-sheet/ChargesRecharge|DiceField', 'item-sheet/ChargesRecharge|EditText')),
  row('uses', 'creature', 'An action\'s daily uses, legendary uses', 'Scrub', 'zero', 'follows', '', 'creature-action/ActionFields|UsesField', 'creature-fields/UsesField', 'creature-sheet/CreatureSheet|Scrub|Uses', 'creature-sheet/CreatureSheet|DashNumber|Uses'),
  row('uses', 'creature', 'How often a spell is cast', 'Scrub', 'zero', 'follows', '0 reads "at will", which is what it means', 'creature-fields/SpellRows|Scrub'),
  row('charges', 'item', 'Charges held', 'DiceField', 'card', 'follows', '', 'item-sheet/ItemSheet|DiceField'),
  approved(OWNER, row('charges', 'item', 'Charges a casting costs', 'Scrub', 'optional', 'keep', 'A least and a most, never dice', 'item-sheet/ItemSpellCasting|RangeField')),

  // --- Cost
  row('cost', 'equipment', 'A price, and a variant\'s', 'Scrub', 'always', 'follows', '', 'equipment-sheet/EquipmentSheet|CostField', 'equipment-sheet/CostField'),
  approved('Object contract, decision 5 of the combined list, accepted by the owner: a GP Scrub where only GP is stored', row('cost', 'spell', 'A material\'s cost', 'Scrub', 'chip', 'keep', 'Stored in GP alone, for filters; the material\'s words print the coin', 'spell-sheet/SpellSheet|Scrub|Cost', 'spell-sheet/SpellSheet|ToggleChip|Costs')),
  approved('Object contract, decision 5 of the combined list, accepted by the owner: a GP Scrub where only GP is stored', row('cost', 'class background', 'Starting gold', 'Scrub', 'optional', 'keep', 'Stored in GP alone', 'StartingEquipmentCard/StartingEquipmentCard|Scrub|`Option', 'StartingEquipmentCard/StartingEquipmentCard|Optional')),
  approved('spec, Intentionally separate: the two CostFields', row('cost', 'class', 'What a class option costs', 'Scrub', 'optional', 'keep', 'A number of what the class counts, not of coins', 'OptionCard/OptionCard|OptionCostField', 'OptionCostField/OptionCostField')),

  // --- Links
  row('one link', 'background', 'The feat and the tool', 'RefPick', 'always', 'follows', '', 'background-sheet/BackgroundSheet|RefPick'),
  row('one link', 'subclass', 'The class', 'ListPick', 'always', 'change', 'RefPick, with "Your library" as a heading', 'subclass-sheet/SubclassSheet|ListPick'),
  approved(OWNER, row('one link', 'equipment', 'A weapon\'s mastery', 'ListPick', 'always', 'keep', 'Eight rules primitives, chosen by eye', 'equipment-sheet/EquipmentSheet|ListPick|Mastery')),
  approved('Object contract, decision 5 of the combined list, accepted by the owner: PickList for a link', row('one link', 'all', 'A library link in text', 'PickList', 'slash', 'keep', 'A chip in a text opens a popover; @ and the chip search the same library', 'RulesTextEditor/RulesTextEditor|PickList')),
  row('a list of links', RULES, 'Tools, classes, and spells of a modifier or grant', 'RefList', 'row', 'follows', '', 'RulesDataEditor/Links|RefList'),
  row('a list of links', 'item', 'Base items and exceptions', 'RefList', 'row', 'follows', '', 'item-sheet/BaseItemEditor|RefList'),
  row('a list of links', 'item', 'An item\'s spells', 'RefList', 'row', 'follows', 'With a cost, a DC, and a bonus under each', 'item-sheet/ItemSheet|RefList|Spells'),
  row('a list of links', 'class background', 'Starting equipment', 'RefList', 'row', 'follows', 'With a count', 'StartingEquipmentCard/StartingEquipmentCard|RefList'),
  row('a list of links', 'creature', 'Gear', 'RefList', 'row', 'follows', '', 'creature-sheet/CreatureSheet|RefList|Gear', 'RefList/RefList|Row', 'RefList/RefList|RefPick', 'RefList/RefList|RefSearch', 'RefList/RefList|EditText|`${name} note'),
  row('a list of links', 'creature', 'Spells and their daily uses', 'RefList', 'row', 'follows', 'With casts per day', 'creature-sheet/CreatureSheet|SpellRows', 'creature-fields/SpellRows|RefList'),
  row('a list of links', 'class', 'Tools the class trains', 'RefList', 'row', 'follows', '', 'class-training-sheet/TrainingLines|RefList'),
  approved('spec for #952, Kept as they are', row('a list of links', 'class', 'The spell list', 'rows', 'row', 'keep', 'A table by level, most of it read from the spells themselves', 'class-sheet/SpellList')),
  approved('spec for #952, Kept as they are', row('a list of links', 'spell', 'Classes', 'chips', 'chip', 'keep', 'A dozen classes, on or off, with no notes', 'spell-sheet/SpellSheet|ChipSet|Classes')),
  approved('spec for #952, Kept as they are: short fixed sets as chips', row('a list of links', `equipment ${RULES}`, 'Weapon properties, armor and weapon groups, kinds of tool', 'chips', 'chip', 'keep', 'Short fixed sets with no notes', 'equipment-sheet/EquipmentSheet|ChipSet|Weapon properties', 'TrainingFields/ArmorField|ChipSet', 'TrainingFields/WeaponFields|ChipSet', 'class-training-sheet/TrainingLines|ChipSet')),

  // --- Names and prose
  row('name', 'all', 'The entry\'s name', 'EditText', 'always', 'follows', '', 'creature-sheet/CreatureSheet|EditText|Name', 'spell-sheet/SpellSheet|EditText|Name', 'item-sheet/ItemSheet|EditText|Name', 'equipment-sheet/EquipmentSheet|EditText|Name', 'class-sheet/ClassSheet|EditText|Name', 'subclass-sheet/SubclassSheet|EditText|Name', 'species-sheet/SpeciesSheet|EditText|Name', 'background-sheet/BackgroundSheet|EditText|Name', 'feat-sheet/FeatSheet|EditText|Name', 'condition-sheet/ConditionSheet|EditText|Name'),
  row('name', 'creature item equipment class subclass species feat condition', 'A part\'s name: an action, a feature, a variant, a column', 'EditText', 'always', 'follows', '', 'creature-action/ActionFields|EditText|Name', 'item-sheet/ItemSheet|EditText|`Variant', 'item-sheet/ModifierEditor|EditText', 'equipment-sheet/EquipmentSheet|EditText|`Variant', 'class-sheet/ClassSheet|EditText|Column', 'class-sheet/ClassSheet|EditText|`Option', 'FeatureCard/FeatureCard|EditText|Feature', 'OptionCard/OptionCard|EditText|Option', 'species-sheet/SpeciesSheet|EditText|Trait name', 'feat-sheet/FeatSheet|EditText|`Benefit', 'condition-sheet/ConditionSheet|EditText|`Effect', 'RulesDataEditor/OptionEditor|EditText', 'creature-sheet/CreatureEntryFields'),
  row('name', BLOCK, 'An embedded stat block\'s name, type line, and printed lines', 'EditText', 'empty', 'follows', '', 'StatBlockEditor/StatBlockEditor|EditText|Name', 'StatBlockEditor/StatBlockEditor|EditText|Type', 'StatBlockEditor/StatBlockEditor|EditText|LINE'),
  row('name', 'creature', 'Tags and languages, several names on one line', 'EditList', 'empty', 'change', 'Languages have rows with suggestions in a species or feat; use those. Tags stay a line', 'creature-sheet/CreatureSheet|EditList', 'EditText/EditList'),
  row('prose', 'all', 'The main rules text', 'prose', 'always', 'follows', '', 'creature-action/ActionFields|EditText|Text', 'spell-sheet/SpellSheet|EditText|Effect', 'item-sheet/ItemSheet|EditText|Effect', 'equipment-sheet/EquipmentSheet|EditText|Rules', 'class-sheet/ClassSheet|EditText|words', 'class-sheet/ClassSheet|EditText|Intro', 'subclass-sheet/SubclassSheet|EditText|Intro', 'FeatureCard/FeatureCard|EditText|Text', 'OptionCard/OptionCard|EditText|Text', 'species-sheet/SpeciesSheet|EditText|Text', 'background-sheet/BackgroundSheet|EditText|Description', 'feat-sheet/FeatSheet|EditText|Benefit', 'feat-sheet/FeatSheet|EditText|Text', 'condition-sheet/ConditionSheet|EditText|Text', 'equipment-sheet/EquipmentSheet|EditText|Utilize', 'class-training-sheet/PrintedAs', 'class-training-sheet/TrainingLines|PrintedAs', 'creature-sheet/CreatureSheet|EditText|Intro', 'item-sheet/ItemSheet|EditText|When', 'spell-sheet/SpellSheet|EditText|label', 'spell-sheet/SpellSheet|RemoveButton|`Remove ${label}', 'creature-action/ActionFields|RemovableText|PROSE_LABELS', 'OptionCard/OptionCard|EditText|Prerequisite', 'OptionCard/OptionCard|EditText|OPTION', 'feat-sheet/FeatSheet|EditText|FEAT'),
  row('prose', 'all', 'The description', 'prose', 'always', 'follows', '', 'Margin/Margin|EditText|Description', 'creature-sheet/CreatureSheet|EditText|Description'),
  row('prose', BLOCK, 'An embedded stat block\'s traits and actions', 'prose', 'always', 'follows', '', 'StatBlockEditor/StatBlockEditor|EditText|Text'),
  row('prose', 'spell class background', 'A short text that holds links: a casting trigger, a starting equipment line', 'prose', 'empty', 'follows', 'The editor\'s one-line form', 'spell-sheet/SpellSheet|EditText|Trigger', 'RefList/RefList|EditText|name'),

  // --- Optional values
  row('an optional value', 'item equipment class background feat', 'Weight, cost, DC, gold, level, recharge', 'Scrub', 'optional', 'follows', '', 'item-sheet/ItemSpellCasting|Optional', 'item-sheet/ItemSheet|Optional', 'equipment-sheet/EquipmentSheet|Optional', 'feat-sheet/FeatSheet|Optional', 'OptionCostField/OptionCostField|Optional', 'creature-sheet/CreatureSheet|Optional|Second size', 'species-sheet/SpeciesSheet|Optional', 'Field/Optional'),
  row('an optional value', RULES, 'A modifier\'s or grant\'s optional parts', 'Scrub', 'optional', 'follows', 'The same add and ×', 'RulesDataEditor/RowFields'),
  row('an optional value', 'item class', 'A part with a card or a section: charges, spells, spellcasting', 'rows', 'card', 'follows', 'The same add; Remove is a word in a card\'s foot and × on a line', 'item-sheet/ItemSheet|GhostAdd|Charges', 'item-sheet/ItemSheet|GhostAdd|Spells', 'class-sheet/ClassSheet|GhostAdd|sayText', 'class-sheet/ClassSheet|RemoveButton|Remove spellcasting'),
  row('an optional value', 'creature', 'Skills, resistances, gear, spellcasting, a section', 'rows', 'card', 'follows', '', 'creature-sheet/CreatureSheet|GhostAdd|label', 'creature-sheet/CreatureSheet|GhostAdd|Spellcasting', 'creature-sheet/CreatureSheet|GhostAdd|Legendary'),
  approved('spec, Intentionally separate: a dash for none', row('an optional value', 'creature', 'Speeds, senses, daily uses', 'Scrub', 'zero', 'keep', 'A dash for none: typing over it is quicker than adding each one')),
  row('an optional value', 'creature', 'Telepathy', 'Scrub', 'zero', 'change', 'Shows "— ft." for none, and no decision names it with the speeds, senses, and uses'),
  row('an optional value', 'creature', 'A text of an action, or a spellcasting note', 'prose', 'optional', 'follows', '', 'creature-action/ActionFields|GhostAdd|PROSE', 'EditText/RemovableText', 'EditText/OptionalText', 'creature-sheet/CreatureSheet|OptionalText|Note'),
  row('an optional value', 'equipment', 'A tool\'s Craft', 'prose', 'optional', 'follows', '', 'equipment-sheet/EquipmentSheet|OptionalText'),
  row('an optional value', 'class feat', 'Repeatable', 'prose', 'optional', 'follows', '', 'feat-sheet/FeatSheet|Optional|FEAT_REPEATABLE', 'OptionCard/OptionCard|Optional'),
  row('an optional value', 'spell', 'Area, material, cost', 'Scrub', 'chip', 'change', 'The V, S, M chips stay; Costs GP is still a chip', 'spell-sheet/SpellSheet|ToggleChip|M'),
  row('an optional value', 'equipment', 'The most Dexterity adds', 'Scrub', 'optional', 'follows', '', 'equipment-sheet/EquipmentSheet|Optional|Max'),
  row('an optional value', 'equipment', 'Variants', 'rows', 'card', 'follows', 'The same add, and × on their heading', 'equipment-sheet/EquipmentSheet|GhostAdd|Variant', 'equipment-sheet/EquipmentSheet|RemoveButton|Remove variants'),
  approved('spec for #957, Kept: empty notes', row('an optional value', 'all', 'Notes left empty', 'EditText', 'empty', 'keep', 'A one-word box costs less room than an add', 'background-sheet/BackgroundSheet|EditText|Feat note', 'background-sheet/BackgroundSheet|EditText|Tool note')),

  // --- Ordered lists
  row('an ordered list', 'creature class subclass species feat condition', 'Actions, features, options, traits, benefits, effects', 'EntryList', 'card', 'follows', '', 'creature-sheet/CreatureSheet|EntryList', 'creature-sheet/CreatureSheet|GhostAdd|capitalize', 'class-sheet/ClassSheet|EntryList', 'FeatureList/FeatureList|EntryList', 'species-sheet/SpeciesSheet|EntryList', 'feat-sheet/FeatSheet|EntryList', 'feat-sheet/FeatSheet|GhostAdd', 'condition-sheet/ConditionSheet|EntryList', 'EntryList/EntryList'),
  row('an ordered list', BLOCK, 'An embedded stat block\'s traits and actions', 'EntryList', 'card', 'follows', '', 'StatBlockEditor/StatBlockEditor|EntryList'),
  row('an ordered list', 'creature', 'An action\'s damage rolls', 'rows', 'row', 'follows', '', 'creature-action/ActionFields|GhostAdd|Damage', 'creature-action/ActionFields|MoveButtons'),
  row('an ordered list', 'item equipment class background', 'Rows whose order prints: variants, equipment options, columns', 'rows', 'row', 'follows', '', 'item-sheet/ItemSheet|GhostAdd|Variant', 'item-sheet/ItemSheet|Row', 'item-sheet/ItemSheet|MoveButtons', 'equipment-sheet/EquipmentSheet|GhostAdd|Variant', 'equipment-sheet/EquipmentSheet|RemoveButton', 'equipment-sheet/EquipmentSheet|MoveButtons', 'class-sheet/ClassSheet|GhostAdd|', 'class-sheet/ClassSheet|MoveButtons', 'background-sheet/BackgroundSheet|GhostAdd', 'StartingEquipmentCard/StartingEquipmentCard|MoveButtons'),
  approved('spec for #957 and Left out: reordering only where order prints', row('an ordered list', `item equipment ${RULES}`, 'Rows whose order doesn\'t print: modifiers, grants, stat blocks, option lists', 'rows', 'row', 'keep', 'Nothing printed follows their order', 'item-sheet/ModifierEditor|Row', 'item-sheet/ModifierEditor|GhostAdd', 'item-sheet/ItemModifiersMargin', 'RulesDataEditor/Rows|', 'RulesDataEditor/OptionEditor|Row', 'RulesDataEditor/LevelRows|', 'RulesDataEditor/FieldControl|Row', 'RulesDataEditor/FieldControl|GhostAdd', 'StatBlocksPanel/StatBlocksPanel', 'class-sheet/ClassSheet|RemoveButton|`Remove ${list', 'FeatureCard/FeatureCard|GhostAdd', 'FeatureCard/FeatureCard|RemoveButton')),

  // --- The kinds the issue doesn't list
  row('a choice from a list', 'creature spell item equipment class species feat subclass', 'Type, school, rarity, group, kind, category, progression', 'ListPick', 'always', 'follows', '', 'creature-sheet/CreatureSheet|ListPick|Type', 'creature-sheet/CreatureSheet|ListPick|Alignment', 'creature-sheet/CreatureSheet|ListPick|Components', 'creature-action/ActionFields|ListPick|Kind', 'spell-sheet/SpellSheet|ListPick|School', 'item-sheet/ItemSheet|ListPick', 'item-sheet/BaseItemEditor|ListPick', 'item-sheet/ModifierEditor|ListPick', 'equipment-sheet/EquipmentSheet|ListPick|Group', 'class-sheet/ClassSheet|ListPick|Progression', 'species-sheet/SpeciesSheet|ListPick|Creature', 'feat-sheet/FeatSheet|ListPick', 'RulesDataEditor/RowFields|ListPick', 'RulesDataEditor/Rows|ListPick', 'RulesDataEditor/FieldControl|ListPick'),
  row('a choice from a list', 'creature', 'Armor', 'ListPick', 'none', 'follows', 'With "other…" for words of one\'s own', 'creature-sheet/CreatureSheet|ArmorPick', 'creature-fields/ArmorPick'),
  approved(OWNER, row('a choice from a list', 'creature', 'Initiative proficiency', 'CycleChip', 'always', 'keep', 'Reads as the skills\' proficiency does', 'creature-sheet/CreatureSheet|CycleChip|Initiative')),
  row('yes or no', 'creature spell item equipment class background', 'Lair, Ritual, Concentration, Cursed, Attunement, Consumed, Hover', 'chips', 'chip', 'follows', '', 'creature-sheet/CreatureSheet|ToggleChip', 'spell-sheet/SpellSheet|ToggleChip', 'item-sheet/ItemSheet|ToggleChip', 'item-sheet/ModifierEditor|ChipSet', 'item-sheet/ChargesRecharge|ToggleChip', 'equipment-sheet/EquipmentSheet|ToggleChip', 'class-sheet/ClassSheet|ToggleChip', 'background-sheet/BackgroundSheet|ToggleChip', 'Chips/ToggleChip', 'RulesDataEditor/FieldControl|ToggleChip|Same total'),
  row('words with usual wordings', `item equipment ${RULES}`, 'Who may attune, ammunition, storage, a prerequisite, a language', 'SuggestText', 'empty', 'follows', '', 'item-sheet/ItemSheet|SuggestText', 'equipment-sheet/EquipmentSheet|SuggestText', 'feat-sheet/FeatSheet|SuggestText', 'RulesDataEditor/FieldControl|SuggestText', 'RulesDataEditor/OwnName', 'RulesDataEditor/FieldControl|OwnName', 'OptionCostField/OptionCostField|SuggestText'),
  row('a short note', 'creature spell equipment class subclass species background item', 'Notes, a tagline, a material, a line in other words', 'EditText', 'empty', 'follows', '', 'creature-sheet/CreatureSheet|EditText', 'creature-action/ActionFields|RemovableText|PROSE_LABELS.attackNote', 'creature-fields/', 'spell-sheet/SpellSheet|EditText', 'equipment-sheet/EquipmentSheet|EditText|Weight', 'FeatureCard/FeatureCard|EditText', 'subclass-sheet/SubclassSheet|EditText|Tagline', 'species-sheet/SpeciesSheet|EditText|Traits', 'species-sheet/HeightField|EditText', 'Margin/Margin|EditText|Summary', 'AuthorField/AuthorField'),
];

/** Controls that hold no value of the entry: a primitive's own insides, and the tools' dialogs. */
export const NOT_PLACES: readonly string[] = ['DamageFields/', 'Scrub/Scrub', 'EditText/EditText', 'ListPick/ListPick', 'Field/Row', 'DiceField/DiceField', 'CompareDialog/', 'ArchetypeDialog/', 'PartsBin/', 'RescaleDialog/', 'Suggest/'];

export const describe = (r: CensusRow) => ({ ...CONTROL[r.control], ...PRESENCE[r.presence] });
