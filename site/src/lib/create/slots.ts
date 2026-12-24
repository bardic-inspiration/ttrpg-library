// What each kind of slot takes (docs/site/create.md#slots): the list to pick from or the few fields that word it, and the stored text
// a choice writes. What a slot writes follows where it is: a creature's damage is a token the sheet derives, a spell's is plain text.
// Pure, so the tests fill every kind without a browser.
import type { SlotKind } from '#lib/slots.ts';
import { balance, type Balance } from '#rulesets/dnd-5e-2024/balance.ts';
import type { LookupEntry } from '#site/lib/rules/lookups.ts';
import { markdown, name as wordFor, phrases, sayMarkdown, sayText, toMarkdown, withArticle } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';

/** One choice of a list: what it reads as, and the stored text it writes. */
export interface SlotOption {
  label: string;
  hint?: string;
  text: string;
}

export type SlotValues = Record<string, string | number>;

/** One field of a slot worded from more than one value. */
export type SlotField = { key: string; label: string; when?: (values: SlotValues) => boolean } & (
  | { control: 'number'; min: number; max: number; step?: number; unit?: string }
  | { control: 'dice'; bonus?: boolean; one?: boolean }
  | { control: 'options'; options: readonly { value: string; label: string }[] }
);

export type SlotSpec =
  /** A list, narrowed by what's typed; text the list doesn't hold can be used as typed. */
  | { control: 'pick'; options: readonly SlotOption[] }
  /** A few fields, and the text they make. */
  | { control: 'form'; fields: readonly SlotField[]; start: SlotValues; text: (values: SlotValues) => string }
  /** Words only the author has: the slot is typed over in place. */
  | { control: 'text' };

export interface SlotContext {
  /** The entry type whose prose holds the slot. */
  type: string;
  /** The rules data's entries, for the conditions and shapes a slot links. */
  rules: readonly LookupEntry[];
  /** The text a creature token shows, for the value beside a choice. */
  tokenText?: (body: string) => string | undefined;
  /** A spell's level, which its damage starts from. */
  level?: number;
}

const vocabulary = phrases.vocabulary as Record<string, Record<string, string>>;
const words = (group: string) => Object.entries(vocabulary[group] ?? {}).map(([value, label]) => ({ value, label }));
const labels = (group: string): string[] => words(group).map((word) => word.label);
const plain = (options: readonly string[]): SlotOption[] => options.map((label) => ({ label, text: label }));

const SHAPES = words('areaShape');
const DAMAGE_TYPES = words('damageType');
const ABILITIES = words('ability');

/** An area as the rules word its shape: "a 20-foot-radius Sphere", "a 60-foot-long, 5-foot-wide Line". `shapeText` is the shape's word or link, as stored text. */
export function areaText(shape: string, size: number, second: number, shapeText: string): string {
  const slots = { size: String(size), shape: markdown(shapeText) };
  const area =
    shape === 'sphere'
      ? sayMarkdown('slot.areaSphere', slots)
      : shape === 'cylinder'
        ? sayMarkdown('slot.areaCylinder', { ...slots, height: String(second) })
        : shape === 'line'
          ? sayMarkdown('slot.areaLine', { ...slots, width: String(second) })
          : sayMarkdown('slot.area', slots);
  return toMarkdown(withArticle(area));
}

/** "1d10 when you reach levels 5 (2d10), 11 (3d10), and 17 (4d10)". */
export const cantripText = (die: string): string => {
  const faces = die.slice(die.indexOf('d'));
  return sayText('slot.cantripScaling', { one: `1${faces}`, two: `2${faces}`, three: `3${faces}`, four: `4${faces}` });
};

const compact = (dice: string): string => dice.replace(/\s+/g, '');

/** The damage a spell starts with: one target's at its own level, from `balance.json`. Any other text takes a level 3 area's. */
const spellDice = (level: number | undefined): string => (balance.spell as Balance['spell']).find((row) => row.level === level)?.oneTarget.dice ?? '8d6';

/** The control each kind of slot opens, for the prose of one entry type. */
export function slotSpecs({ type, rules, tokenText, level }: SlotContext): Record<SlotKind, SlotSpec> {
  const creature = type === 'creature';
  const names = new Map(rules.map((rule) => [rule.key, rule.name]));
  const linked = (key: string, word: string) => (names.has(key) ? `{ref:${key}}` : word);
  const hint = (body: string) => {
    const text = tokenText?.(body);
    return text === undefined ? {} : { hint: text };
  };
  const number = (label: string, start: number, field: { min: number; max: number; step?: number; unit?: string }, text = (n: number) => String(n)): SlotSpec => ({
    control: 'form',
    fields: [{ key: 'n', label, control: 'number', ...field }],
    start: { n: start },
    text: ({ n }) => text(Number(n)),
  });

  return {
    ability: { control: 'pick', options: plain(ABILITIES.map((a) => a.label)) },
    area: {
      control: 'form',
      fields: [
        { key: 'size', label: 'Size', control: 'number', min: 5, max: 5280, step: 5, unit: 'ft.' },
        { key: 'shape', label: 'Shape', control: 'options', options: SHAPES },
        { key: 'width', label: 'Width', control: 'number', min: 5, max: 5280, step: 5, unit: 'ft.', when: (v) => v.shape === 'line' },
        { key: 'height', label: 'Height', control: 'number', min: 5, max: 5280, step: 5, unit: 'ft.', when: (v) => v.shape === 'cylinder' },
      ],
      start: creature ? { size: 30, shape: 'cone', width: 5, height: 40 } : { size: 20, shape: 'sphere', width: 5, height: 40 },
      text: (v) => areaText(String(v.shape), Number(v.size), Number(v.shape === 'line' ? v.width : v.height), linked(`glossary/${v.shape}`, wordFor('areaShape', String(v.shape)))),
    },
    attack: { control: 'pick', options: plain(labels('slotAttack')) },
    'attack-bonus': creature
      ? { control: 'pick', options: ABILITIES.map((a) => ({ label: a.label, text: `{atk:${a.value}}`, ...hint(`atk:${a.value}`) })) }
      : number('Bonus', 5, { min: -5, max: 20 }, (n) => (n < 0 ? String(n) : `+${n}`)),
    'cantrip-scaling': {
      control: 'form',
      fields: [{ key: 'die', label: 'Die', control: 'dice', one: true }],
      start: { die: '1d8' },
      text: ({ die }) => cantripText(String(die)),
    },
    condition: {
      control: 'pick',
      options: rules
        .filter((rule) => rule.key.startsWith('condition/') && !rule.group)
        .map((rule) => ({ label: rule.name, text: `{ref:${rule.key}}` }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    },
    count: number('Number', 3, { min: 1, max: 999 }),
    'creature-size': { control: 'pick', options: plain(labels('size')) },
    damage: {
      control: 'form',
      fields: [
        // A creature's roll adds an ability, which its sheet works out; a spell's or item's is as written.
        { key: 'dice', label: 'Dice', control: 'dice', ...(!creature && { bonus: true }) },
        ...(creature
          ? [{ key: 'ability', label: 'Ability', control: 'options' as const, options: [{ value: '', label: 'none' }, ...ABILITIES] }]
          : []),
        { key: 'type', label: 'Type', control: 'options', options: DAMAGE_TYPES },
      ],
      start: { dice: creature ? '2d6' : spellDice(level), type: 'fire', ability: '' },
      text: ({ dice, ability, type: damage }) =>
        creature
          ? `{dmg:${compact(String(dice))}${ability ? `+${ability}` : ''}:${damage}}`
          : sayText('slot.damage', { dice: String(dice), type: wordFor('damageType', String(damage)) }),
    },
    'damage-type': { control: 'pick', options: plain(DAMAGE_TYPES.map((t) => t.label)) },
    dice: {
      control: 'form',
      fields: [{ key: 'dice', label: 'Dice', control: 'dice', ...(!creature && { bonus: true }) }],
      start: { dice: type === 'item' ? '1d6 + 1' : '1d8' },
      text: ({ dice }) => (creature ? `{dmg:${compact(String(dice))}}` : String(dice)),
    },
    duration: {
      control: 'pick',
      // Only a spell has an end of its own to last until.
      options: plain(words('slotDuration').filter((d) => d.value !== 'spell' || type === 'spell').map((d) => d.label)),
    },
    feet: number('Distance', 5, { min: 5, max: 5280, step: 5, unit: 'ft.' }),
    'spell-level': number('Spell level', 1, { min: 1, max: 9 }),
    text: { control: 'text' },
    'time-of-day': { control: 'pick', options: plain(labels('timeOfDay')) },
  };
}

/** The values `/` offers on their own in any type's prose, each put in as a slot to fill. */
export const SLOT_VALUES: readonly { kind: SlotKind; label: string; hint: string }[] = [
  { kind: 'damage', label: 'Damage', hint: 'Dice and type' },
  { kind: 'dice', label: 'Dice', hint: 'A roll' },
  { kind: 'area', label: 'Area', hint: 'Size and shape' },
  { kind: 'ability', label: 'Ability', hint: 'Save or check' },
  { kind: 'condition', label: 'Condition', hint: 'Linked' },
  { kind: 'damage-type', label: 'Damage type', hint: 'A word' },
  { kind: 'duration', label: 'Duration', hint: 'How long it lasts' },
];
