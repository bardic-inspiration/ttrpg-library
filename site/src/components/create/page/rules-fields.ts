// What each modifier and grant kind holds (docs/site/create.md#page-forms): one table, which `RulesDataEditor` renders from and
// a test compares with `Modifier` and `Grant` in `common.schema.json`, so a new kind or field has no control only as a failure.

/** How a field is edited. */
export type RuleControl =
  | 'integer'
  | 'count'
  | 'modifier-value'
  | 'by-level'
  | 'die'
  | 'dice-by-level'
  | 'abilities'
  | 'abilities-or-all'
  | 'skills'
  | 'expertise'
  | 'with-tools'
  | 'proficiency'
  | 'modes'
  | 'while'
  | 'weapon'
  | 'per'
  | 'categories'
  | 'languages'
  | 'equipment-refs'
  | 'class-refs'
  | 'spells-by-level'
  | 'levels'
  | 'pick-by-level'
  | 'line'
  | 'option'
  | 'options';

export interface RuleField {
  name: string;
  label: string;
  control: RuleControl;
  optional?: boolean;
  /** Set where another kind's field of this name and control means something else, so a change of kind doesn't carry it. */
  means?: string;
  min?: number;
  max?: number;
}

/** One side of an "A or B" kind: its fields, and what a switch to it starts with. */
export interface RuleSide {
  label: string;
  fields: readonly string[];
  blank: Record<string, unknown>;
}

export interface RuleKind {
  kind: string;
  label: string;
  fields: readonly RuleField[];
  /** What a new row holds besides its kind and its first side's blank. */
  blank: Record<string, unknown>;
  sides?: readonly [RuleSide, RuleSide];
  /** Fields of which a row needs at least one, when its side holds them. */
  anyOf?: readonly string[];
}

export type RuleRow = Record<string, unknown> & { kind: string };

export const ARMOR_GROUPS = [
  { id: 'light-armor', label: 'Light armor' },
  { id: 'medium-armor', label: 'Medium armor' },
  { id: 'heavy-armor', label: 'Heavy armor' },
  { id: 'shields', label: 'Shields' },
] as const;

export const WEAPON_GROUPS = [
  { value: 'simple-weapons', label: 'Simple weapons' },
  { value: 'martial-weapons', label: 'Martial weapons' },
] as const;

/** The words for the values the phrase book has none for. */
export const WHILE_WORDS: Record<string, string> = {
  unarmored: 'Unarmored',
  armored: 'Wearing armor',
  'no-heavy-armor': 'No Heavy armor',
  'no-shield': 'No shield',
};
export const WEAPON_WORDS: Record<string, string> = {
  ranged: 'Ranged weapons',
  melee: 'Melee weapons',
  'one-handed-melee': 'One-handed melee weapon',
  monk: 'Monk weapons',
};
/** The languages the SRD lists, standard then rare; a rule may name any other. */
export const LANGUAGES: readonly string[] = [
  'Common', 'Common Sign Language', 'Draconic', 'Dwarvish', 'Elvish', 'Giant', 'Gnomish', 'Goblin', 'Halfling', 'Orc',
  'Abyssal', 'Celestial', 'Deep Speech', 'Druidic', 'Infernal', 'Primordial', 'Sylvan', "Thieves' Cant", 'Undercommon',
];
export const PER_WORDS: Record<string, string> = { character: 'Character level', class: 'Class level' };
export const SPEED_MODES = ['climb', 'swim', 'fly'] as const;

const f = (name: string, label: string, control: RuleControl, more: Partial<RuleField> = {}): RuleField => ({ name, label, control, ...more });
const opt = { optional: true };

const WHILE = f('while', 'While', 'while', opt);
const WEAPON = f('weapon', 'Weapons', 'weapon');
const MIN = f('min', 'At least', 'integer', opt);

const VALUE_OR_LEVEL: readonly [RuleSide, RuleSide] = [
  { label: 'One value', fields: ['value'], blank: { value: 1 } },
  { label: 'By level', fields: ['byLevel'], blank: { byLevel: { '1': 1 } } },
];
const valued = (kind: string, label: string, extra: readonly RuleField[] = [], blank: Record<string, unknown> = {}): RuleKind => ({
  kind,
  label,
  fields: [...extra, f('value', 'Value', 'modifier-value'), f('byLevel', 'Value by level', 'by-level'), MIN, WHILE],
  blank,
  sides: VALUE_OR_LEVEL,
});
const weapons = { weapon: 'melee' };

export const MODIFIER_TABLE: readonly RuleKind[] = [
  valued('ac-bonus', 'Armor Class bonus'),
  {
    kind: 'ac-formula',
    label: 'Armor Class formula',
    fields: [f('base', 'Base', 'integer', { min: 0 }), f('abilities', 'Add the modifiers of', 'abilities', { ...opt, means: 'added' }), WHILE],
    blank: { base: 10 },
  },
  {
    kind: 'ability-bonus',
    label: 'Ability score increase',
    fields: [
      f('abilities', 'Abilities', 'abilities', { means: 'raised' }),
      f('value', 'Each rises by', 'count'),
      f('total', 'Points to place', 'count'),
      f('from', 'Places among', 'abilities', opt),
      f('max', 'Maximum score', 'count', { max: 30 }),
    ],
    blank: { max: 20 },
    sides: [
      { label: 'Points to place', fields: ['total', 'from'], blank: { total: 2 } },
      { label: 'Named abilities', fields: ['abilities', 'value'], blank: { abilities: ['str'], value: 1 } },
    ],
  },
  { kind: 'save-proficiency', label: 'Saving throw proficiency', fields: [f('abilities', 'Saving throws', 'abilities-or-all')], blank: { abilities: ['str'] } },
  valued('save-bonus', 'Saving throw bonus'),
  {
    kind: 'skill-proficiency',
    label: 'Skill proficiency',
    fields: [f('skills', 'Skills', 'skills'), f('expertise', 'Expertise', 'expertise', opt)],
    blank: { skills: ['arcana'] },
  },
  { kind: 'tool-proficiency', label: 'Tool proficiency', fields: [f('tools', 'Tools', 'equipment-refs')], blank: { tools: [{ ref: 'equipment/thieves-tools' }] } },
  { kind: 'language', label: 'Languages known', fields: [f('languages', 'Languages', 'languages')], blank: { languages: ['Common'] } },
  { kind: 'skill-floor', label: 'Half proficiency in other skills', fields: [f('proficiency', 'Proficiency', 'proficiency')], blank: { proficiency: 'half' } },
  valued('initiative-bonus', 'Initiative bonus'),
  valued('speed-bonus', 'Speed bonus'),
  { kind: 'speed-mode', label: 'Speed modes', fields: [f('modes', 'Speeds equal to Speed', 'modes'), WHILE], blank: { modes: ['climb'] } },
  {
    kind: 'hp-per-level',
    label: 'Hit Points per level',
    fields: [f('value', 'Value', 'modifier-value'), f('per', 'Per', 'per', opt), MIN, WHILE],
    blank: { value: 1 },
  },
  {
    kind: 'attack-ability',
    label: 'Attack ability',
    fields: [f('abilities', 'Abilities', 'abilities', { means: 'attacks' }), WEAPON, WHILE],
    blank: { abilities: ['dex'], ...weapons },
  },
  valued('attack-bonus', 'Attack roll bonus', [WEAPON], weapons),
  valued('damage-bonus', 'Damage bonus', [WEAPON], weapons),
  {
    kind: 'damage-die',
    label: 'Damage die',
    fields: [WEAPON, f('die', 'Die', 'die'), f('byLevel', 'Die by level', 'dice-by-level'), WHILE],
    blank: { weapon: 'monk' },
    sides: [
      { label: 'One die', fields: ['die'], blank: { die: '1d6' } },
      { label: 'By level', fields: ['byLevel'], blank: { byLevel: { '1': '1d6' } } },
    ],
  },
];

const count = f('count', 'Picks', 'count');
const skillsFrom = f('from', 'From', 'skills', opt);

export const GRANT_TABLE: readonly RuleKind[] = [
  {
    kind: 'feat',
    label: 'Feat',
    fields: [f('categories', 'Categories', 'categories'), f('or', 'Or this option', 'option', opt)],
    blank: { categories: ['origin'] },
  },
  { kind: 'skills', label: 'Skill picks', fields: [count, skillsFrom, f('withTools', 'Tools count too', 'with-tools', opt)], blank: { count: 1 } },
  { kind: 'expertise', label: 'Expertise picks', fields: [count, skillsFrom], blank: { count: 1 } },
  { kind: 'tools', label: 'Tool picks', fields: [count, f('from', 'From', 'equipment-refs', opt)], blank: { count: 1 } },
  { kind: 'languages', label: 'Language picks', fields: [count], blank: { count: 1 } },
  {
    kind: 'options',
    label: 'Class options',
    fields: [f('list', 'Option list', 'line'), f('column', 'Count from column', 'line'), f('byLevel', 'Count by level', 'by-level')],
    blank: { list: 'Options' },
    sides: [
      { label: 'By level', fields: ['byLevel'], blank: { byLevel: { '1': 1 } } },
      { label: 'From a table column', fields: ['column'], blank: { column: 'Options' } },
    ],
  },
  {
    kind: 'spells',
    label: 'Spells',
    fields: [
      f('cantrips', 'Cantrip picks', 'count', opt),
      f('level1', 'Level 1 picks', 'count', opt),
      f('count', 'Cantrip or slot-level picks', 'count', { ...opt, means: 'spells' }),
      f('levels', 'Picks by spell level', 'levels', opt),
      f('pickByLevel', 'One pick per class level', 'pick-by-level', opt),
      f('from', 'From class lists', 'class-refs', { ...opt, means: 'picked from' }),
      f('byLevel', 'Spells by level', 'spells-by-level'),
    ],
    blank: {},
    anyOf: ['cantrips', 'level1', 'count', 'levels', 'pickByLevel'],
    sides: [
      { label: 'Picks', fields: ['cantrips', 'level1', 'count', 'levels', 'pickByLevel', 'from'], blank: { cantrips: 1 } },
      { label: 'Always prepared', fields: ['byLevel'], blank: { byLevel: { '1': [{ ref: 'spell/guidance' }] } } },
    ],
  },
  { kind: 'spell-lists', label: 'More spell lists', fields: [f('from', 'Class lists', 'class-refs')], blank: { from: [{ ref: 'class/wizard' }] } },
  {
    kind: 'choice',
    label: 'Choice of one',
    fields: [f('options', 'Options', 'options')],
    blank: { options: [1, 2].map((n) => ({ name: `Option ${n}`, modifiers: [{ kind: 'ac-bonus', value: 1 }] })) },
  },
];

const specOf = (table: readonly RuleKind[], kind: string) => table.find((spec) => spec.kind === kind);

/** A new valid row of `kind`. */
export function blankRow(table: readonly RuleKind[], kind: string): RuleRow {
  const spec = specOf(table, kind)!;
  return { kind, ...structuredClone({ ...spec.blank, ...spec.sides?.[0].blank }) };
}

/** `row` as a new row of `kind`, keeping only the fields both kinds share. */
export function changeKind(table: readonly RuleKind[], row: RuleRow, kind: string): RuleRow {
  const next = specOf(table, kind);
  if (!next) return { ...row, kind };
  const prev = specOf(table, row.kind);
  const kept = Object.fromEntries(
    next.fields
      .filter((field) => row[field.name] !== undefined && prev?.fields.some((p) => p.name === field.name && p.control === field.control && p.means === field.means))
      .map((field) => [field.name, row[field.name]]),
  );
  const side = next.sides?.find((s) => s.fields.some((name) => name in kept)) ?? next.sides?.[0];
  // A kept field of the other side goes, so only one side's fields remain.
  for (const other of next.sides ?? []) if (other !== side) for (const name of other.fields) if (!side?.fields.includes(name)) delete kept[name];
  const satisfied = next.anyOf?.some((name) => name in kept);
  return { kind, ...structuredClone({ ...next.blank, ...(satisfied ? {} : side?.blank), ...kept }) };
}

/** The side of `spec` a row is on, by the fields it holds. */
export const sideOf = (spec: RuleKind, row: RuleRow): RuleSide | undefined =>
  spec.sides?.find((side) => side.fields.some((name) => row[name] !== undefined)) ?? spec.sides?.[0];

/** `row` switched to `side`: the other side's fields go, and the new side starts from its blank. */
export function switchSide(spec: RuleKind, row: RuleRow, side: RuleSide): RuleRow {
  const out: RuleRow = { ...row };
  for (const other of spec.sides ?? []) if (other !== side) for (const name of other.fields) if (!side.fields.includes(name)) delete out[name];
  return side.fields.some((name) => out[name] !== undefined) ? out : { ...out, ...structuredClone(side.blank) };
}
