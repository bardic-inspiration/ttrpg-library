// What each kind of slot takes (docs/site/create.md#slots): the list to pick from or the few fields that word it, and the stored text
// a choice writes. What a slot writes follows where it is: a creature's damage is a token the sheet derives, a spell's is plain text.
// Pure, so the tests fill every kind without a browser.
import type { SlotKind } from '#lib/slots.ts';
import { balance, type Balance } from '#rulesets/dnd-5e-2024/balance.ts';
import { attackBonus, saveDc, signed } from '#rulesets/dnd-5e-2024/derive.ts';
import { areasIn } from '#rulesets/dnd-5e-2024/checks.ts';
import { findRolls, type Roll } from '#rulesets/dnd-5e-2024/hints.ts';
import { parseToken } from '#rulesets/dnd-5e-2024/tokens.ts';
import type { Ability, DerivedCreature, SpellStats, Tables } from '#rulesets/dnd-5e-2024/types.ts';
import type { LookupEntry } from '#site/lib/rules/lookups.ts';
import { markdown, name as wordFor, optionsOf, sayMarkdown, sayText, toMarkdown, withArticle } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';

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
  /** A number the ruleset gives from the other values; typed over, the field holds the difference. */
  | { control: 'adjusted'; derived: (values: SlotValues) => number; format: (total: number) => string }
);

/** What a place that takes damage allows beyond dice and a type (`components/create/DamageFields.tsx`). */
export interface DamageAllows {
  /** An ability whose modifier is added. */
  ability?: boolean;
  /** A number written after the dice. */
  plain?: boolean;
  /** A change to the ability's modifier. */
  adjust?: boolean;
  /** An amount with no roll. */
  fixed?: boolean;
  /** A type said in words. */
  words?: boolean;
  /** When it applies. */
  condition?: boolean;
  /** No type. */
  untyped?: boolean;
}

export type SlotSpec =
  /** A list, narrowed by what's typed; text the list doesn't hold can be used as typed. */
  | { control: 'pick'; options: readonly SlotOption[] }
  /** A few fields, and the text they make. */
  | {
      control: 'form';
      fields: readonly SlotField[];
      start: SlotValues;
      text: (values: SlotValues) => string;
      /** The values a written text holds, so the form opens on them again: the inverse of `text`. */
      read?: (text: string) => SlotValues | undefined;
      /** The fields are the damage form's, over `dice`, `ability`, and `type`. */
      damage?: DamageAllows;
    }
  /** Words only the author has: the slot is typed over in place. */
  | { control: 'text' };

export interface SlotContext {
  /** The entry type whose prose holds the slot. */
  type: string;
  /** The rules data's entries, for the conditions and shapes a slot links. */
  rules: readonly LookupEntry[];
  /** The library's entries, whose conditions a slot links beside the rules' own. */
  library?: readonly { type: string; id: string; name: string }[];
  /** The text a creature token shows, for the value beside a choice. */
  tokenText?: (body: string) => string | undefined;
  /** The creature's derived values, which a DC, an attack bonus, and a modifier are worked out from. */
  derived?: DerivedCreature;
  /** A spell's level, which its damage and “above level” start from. */
  level?: number;
  /** A spell's effect, whose die what scales it starts from. */
  effect?: string;
  /** Whether the spell hits an area, which its damage starts from. */
  area?: boolean;
}

const labels = (group: string): string[] => optionsOf(group).map((word) => word.label);
const plain = (options: readonly string[]): SlotOption[] => options.map((label) => ({ label, text: label }));

const SHAPES = optionsOf('areaShape');
const DAMAGE_TYPES = optionsOf('damageType');
const ABILITIES = optionsOf('ability');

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

/** The area form's fields, in the order it reads: the Range line of a spell shows the same ones. */
export const AREA_FIELDS = [
  { key: 'size', label: 'Size', control: 'number', min: 5, max: 5280, step: 5, unit: 'ft.' },
  { key: 'shape', label: 'Shape', control: 'options', options: SHAPES },
  { key: 'width', label: 'Width', control: 'number', min: 5, max: 5280, step: 5, unit: 'ft.', when: (v: SlotValues) => v.shape === 'line' },
  { key: 'height', label: 'Height', control: 'number', min: 5, max: 5280, step: 5, unit: 'ft.', when: (v: SlotValues) => v.shape === 'cylinder' },
] as const satisfies readonly SlotField[];

const SHAPE_VALUES: ReadonlyMap<string, string> = new Map(SHAPES.flatMap((s) => [[s.value, s.value], [s.label, s.value]]));
/** A shape as written: a link to its rules, or its word. */
const WRITTEN_SHAPE = `(\\{ref:glossary/(?:${SHAPES.map((s) => s.value).join('|')})(?: [^{}]*)?\\}|(?:${SHAPES.map((s) => s.label).join('|')})\\b)`;
const AREA_WORDS = `(?:\\b([Aa])n? )?\\b(\\d+)-foot(?:-radius(?:, (\\d+)-foot-high)?|-long, (\\d+)-foot-wide)? ${WRITTEN_SHAPE}`;
const AREAS = new RegExp(AREA_WORDS, 'g');
const AREA = new RegExp(`^${AREA_WORDS}$`);
const shapeOf = (written: string): string | undefined => SHAPE_VALUES.get(/^\{ref:glossary\/([a-z]+)/.exec(written)?.[1] ?? written);

/**
 * The area form. It reads back its own words, keeping the article and the way the shape was written, linked or not. `linked` is how
 * a shape chosen anew is written.
 */
export function areaSpec(start: { size: number; shape: string }, linked: (shape: string) => string): Extract<SlotSpec, { control: 'form' }> {
  const other = { width: 5, height: 40 };
  const text = (v: SlotValues): string => {
    const shape = String(v.shape);
    const kept = v.as !== undefined && shapeOf(String(v.as)) === shape ? String(v.as) : linked(shape);
    const words = areaText(shape, Number(v.size), Number(shape === 'line' ? v.width : v.height), kept);
    if (v.article === '') return words.replace(/^an? /i, '');
    return v.article === 'A' ? `A${words.slice(1)}` : words;
  };
  return {
    control: 'form',
    fields: AREA_FIELDS,
    start: { ...start, ...other },
    text,
    read: (written) => {
      const [, article = '', size, height, width, as = ''] = AREA.exec(written) ?? [];
      const shape = shapeOf(as);
      if (size === undefined || shape === undefined) return undefined;
      const values = { size: Number(size), shape, width: Number(width ?? other.width), height: Number(height ?? other.height), article, as };
      // Words of another shape's, such as a Cube with a radius, are left as they are.
      return text(values) === written ? values : undefined;
    },
  };
}

/** The areas in one block of stored text that the area form opens on. */
export function editableAreas(text: string): { from: number; to: number; kind: 'area' }[] {
  const { read } = areaSpec({ size: 20, shape: 'sphere' }, (shape) => wordFor('areaShape', shape));
  return [...text.matchAll(AREAS)].flatMap((m) => (read!(m[0]) ? [{ from: m.index, to: m.index + m[0].length, kind: 'area' as const }] : []));
}

/**
 * The area in the plain words of whom a save targets: what the area form opens on, and what the targets become with its words. With
 * no area there yet, one is added.
 */
export function targetsArea(targets: string): { spec: Extract<SlotSpec, { control: 'form' }>; values?: SlotValues; put: (area: string) => string } {
  const spec = areaSpec({ size: 15, shape: 'cone' }, (shape) => wordFor('areaShape', shape));
  const found = editableAreas(targets)[0];
  if (found) {
    return { spec, values: spec.read!(targets.slice(found.from, found.to))!, put: (area) => targets.slice(0, found.from) + area + targets.slice(found.to) };
  }
  return { spec, put: (area) => (targets.trim() === '' ? sayText('slot.targets', { area }) : sayText('slot.targetsIn', { targets: targets.trim(), area })) };
}

/** "1d10 when you reach levels 5 (2d10), 11 (3d10), and 17 (4d10)". */
export const cantripText = (die: string): string => {
  const faces = die.slice(die.indexOf('d'));
  return sayText('slot.cantripScaling', { one: `1${faces}`, two: `2${faces}`, three: `3${faces}`, four: `4${faces}` });
};

const compact = (dice: string): string => dice.replace(/\s+/g, '');

/** Whether a spell hits an area: its Range line gives one, or its effect names one. */
export const spellHasArea = (stats: Partial<SpellStats> | undefined): boolean => stats?.range?.area !== undefined || areasIn(stats?.effect ?? '').length > 0;

/**
 * The damage a spell starts with: its level's dice from `balance.json`, for an area or for one target. Any other text takes a level
 * 3 area's.
 */
const spellDice = (level: number | undefined, area = false): string => (balance.spell as Balance['spell']).find((row) => row.level === level)?.[area ? 'area' : 'oneTarget'].dice ?? '8d6';

const DAMAGE_WORDS = new Map(DAMAGE_TYPES.map((t) => [t.label, t.value]));

/** The roll that is the whole of `text`. */
const wholeRoll = (text: string): Roll | undefined => findRolls(text).find((roll) => roll.from === 0 && roll.to === text.length);

/** A roll in words as the dice box writes it, "2d6 + 3". A number taken away has no box, so it isn't read. */
const wordDice = ({ dice, bonus }: Roll): string | undefined => (bonus === undefined ? dice : bonus > 0 ? `${dice} + ${bonus}` : undefined);

/** The DC form's choice of no ability: the number as typed. */
const FIXED = 'fixed';

/** The parser asks only which abilities there are of a DC, an attack bonus, and a modifier. */
const TOKEN_TABLES = { abilities: ABILITIES.map((a) => a.value), damageTypes: DAMAGE_TYPES.map((t) => t.value) } as unknown as Tables;

function readCheck(kind: 'dc' | 'atk' | 'mod', text: string): SlotValues | undefined {
  const body = /^\{([^{}]*)\}$/.exec(text)?.[1];
  const token = body === undefined ? undefined : parseToken(body, TOKEN_TABLES).token;
  if (!token) return undefined;
  if (token.kind === 'authored-dc') return kind === 'dc' ? { ability: FIXED, adjust: 0, value: token.value } : undefined;
  if (token.kind !== kind) return undefined;
  if (token.kind === 'mod') return { ability: token.ability };
  if (token.kind === 'dc') return { ability: token.ability, adjust: token.adjust, value: 15 };
  return token.kind === 'atk' ? { ability: token.ability, adjust: token.adjust } : undefined;
}

function readDamage(text: string, creature: boolean): SlotValues | undefined {
  const roll = wholeRoll(text);
  if (!roll || roll.token !== (creature || undefined)) return undefined;
  if (creature) return { dice: roll.dice, ability: roll.ability ?? '', type: roll.types[0] ?? '' };
  const dice = wordDice(roll);
  const type = roll.types.length === 1 ? DAMAGE_WORDS.get(roll.types[0]!) : undefined;
  return dice !== undefined && type !== undefined ? { dice, ability: '', type } : undefined;
}

/**
 * The rolls in one block of words that a form opens on: damage of one type whole, and otherwise the dice, so the words after them
 * stay. Each names the slot kind whose form it is.
 */
export function editableRolls(text: string): { from: number; to: number; kind: 'damage' | 'dice' }[] {
  return findRolls(text).flatMap((roll): { from: number; to: number; kind: 'damage' | 'dice' }[] => {
    if (roll.token || wordDice(roll) === undefined) return [];
    if (roll.types.length === 1 && DAMAGE_WORDS.has(roll.types[0]!)) return [{ from: roll.from, to: roll.to, kind: 'damage' as const }];
    const written = /^\d+d\d+(?: ?\+ ?\d+)?/.exec(text.slice(roll.from))![0];
    return [{ from: roll.from, to: roll.from + written.length, kind: 'dice' as const }];
  });
}

/** One die of the first roll an effect makes, "1d6" of "8d6 Fire damage". */
const effectDie = (effect: string | undefined): string | undefined => {
  const faces = /d\d+/.exec(findRolls(effect ?? '')[0]?.dice ?? '')?.[0];
  return faces && `1${faces}`;
};

/** The control each kind of slot opens, for the prose of one entry type. */
export function slotSpecs({ type, rules, library = [], tokenText, derived, level, effect, area }: SlotContext): Record<SlotKind, SlotSpec> {
  const creature = type === 'creature';
  const die = effectDie(effect);
  const names = new Map(rules.map((rule) => [rule.key, rule.name]));
  const linked = (key: string, word: string) => (names.has(key) ? `{ref:${key}}` : word);
  /** A creature's DC, attack bonus, or modifier: the ability, each with the number it gives now, and for two of them the adjustment. */
  const check = (kind: 'dc' | 'atk' | 'mod', ability: string): SlotSpec => {
    const fixed = (v: SlotValues) => v.ability === FIXED;
    const gives = (a: string) => tokenText?.(`${kind}:${a}`);
    const options = ABILITIES.map((a) => ({ value: a.value, label: gives(a.value) === undefined ? a.label : `${a.label} (${gives(a.value)})` }));
    const modOf = (v: SlotValues) => derived?.abilityMods[v.ability as Ability] ?? 0;
    const adjusted: SlotField[] =
      kind === 'mod' || !derived
        ? []
        : [
            {
              key: 'adjust',
              label: kind === 'dc' ? 'DC' : 'Bonus',
              control: 'adjusted',
              derived: (v) => (kind === 'dc' ? saveDc(derived.pb, modOf(v)) : attackBonus(derived.pb, modOf(v))),
              format: kind === 'dc' ? (n) => `DC ${n}` : signed,
              when: (v) => !fixed(v),
            },
          ];
    return {
      control: 'form',
      fields: [
        { key: 'ability', label: 'Ability', control: 'options', options: kind === 'dc' ? [...options, { value: FIXED, label: 'Fixed' }] : options },
        ...adjusted,
        ...(kind === 'dc' ? [{ key: 'value', label: 'DC', control: 'number', min: 1, max: 40, when: fixed } as const] : []),
      ],
      start: { ability, ...(kind !== 'mod' && { adjust: 0 }), ...(kind === 'dc' && { value: 15 }) },
      text: (v) => {
        if (kind === 'dc' && fixed(v)) return `{dc=${v.value}}`;
        const adjust = kind !== 'mod' && v.adjust ? `:${v.adjust}` : '';
        return `{${kind}:${v.ability}${adjust}}`;
      },
      read: (text) => readCheck(kind, text),
    };
  };
  const number = (label: string, start: number, field: { min: number; max: number; step?: number; unit?: string }, text = (n: number) => String(n)): SlotSpec => ({
    control: 'form',
    fields: [{ key: 'n', label, control: 'number', ...field }],
    start: { n: start },
    text: ({ n }) => text(Number(n)),
  });

  return {
    ability: { control: 'pick', options: plain(ABILITIES.map((a) => a.label)) },
    area: areaSpec(creature ? { size: 30, shape: 'cone' } : { size: 20, shape: 'sphere' }, (shape) => linked(`glossary/${shape}`, wordFor('areaShape', shape))),
    attack: { control: 'pick', options: plain(labels('slotAttack')) },
    'attack-bonus': creature ? check('atk', 'str') : number('Bonus', 5, { min: -5, max: 20 }, signed),
    'cantrip-scaling': {
      control: 'form',
      fields: [{ key: 'die', label: 'Die', control: 'dice', one: true }],
      start: { die: die ?? '1d8' },
      text: ({ die }) => cantripText(String(die)),
    },
    condition: {
      control: 'pick',
      options: [
        ...new Map(
          [
            ...rules.filter((rule) => !rule.group).map((rule) => [rule.key, rule.name] as const),
            ...library.map((entry) => [`${entry.type}/${entry.id}`, entry.name] as const),
          ].filter(([key]) => key.startsWith('condition/')),
        ),
      ]
        .map(([key, name]) => ({ label: name, text: `{ref:${key}}` }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    },
    count: number('Number', 3, { min: 1, max: 999 }),
    'creature-size': { control: 'pick', options: plain(labels('size')) },
    damage: {
      control: 'form',
      fields: [],
      // A creature's roll adds an ability, which its sheet works out; a spell's or item's is as written.
      damage: creature ? { ability: true, untyped: true } : { plain: true },
      start: { dice: creature ? '2d6' : spellDice(level, area), type: 'fire', ability: '' },
      text: ({ dice, ability, type: damage }) =>
        creature
          ? `{dmg:${compact(String(dice))}${ability ? `+${ability}` : ''}${damage ? `:${damage}` : ''}}`
          : sayText('slot.damage', { dice: String(dice), type: wordFor('damageType', String(damage)) }),
      read: (text) => readDamage(text, creature),
    },
    'damage-type': { control: 'pick', options: plain(DAMAGE_TYPES.map((t) => t.label)) },
    dice: {
      control: 'form',
      fields: [{ key: 'dice', label: 'Dice', control: 'dice', ...(!creature && { bonus: true }) }],
      start: { dice: die ?? (type === 'item' ? '1d6 + 1' : '1d8') },
      text: ({ dice }) => (creature ? `{dmg:${compact(String(dice))}}` : String(dice)),
      read: (text) => {
        const roll = wholeRoll(text);
        if (!roll || roll.token !== (creature || undefined) || roll.ability || roll.types.length > 0) return undefined;
        const dice = creature ? roll.dice : wordDice(roll);
        return dice === undefined ? undefined : { dice };
      },
    },
    duration: {
      control: 'pick',
      // Only a spell has an end of its own to last until.
      options: plain(optionsOf('slotDuration').filter((d) => d.value !== 'spell' || type === 'spell').map((d) => d.label)),
    },
    feet: number('Distance', 5, { min: 5, max: 5280, step: 5, unit: 'ft.' }),
    modifier: creature ? check('mod', 'str') : number('Modifier', 3, { min: -5, max: 10 }, signed),
    'save-dc': creature ? check('dc', 'con') : number('DC', 15, { min: 1, max: 40 }, (n) => `DC ${n}`),
    'spell-level': number('Spell level', level || 1, { min: 1, max: 9 }),
    text: { control: 'text' },
    'time-of-day': { control: 'pick', options: plain(labels('timeOfDay')) },
  };
}

const words = (...groups: string[][]): string[] => groups.flat().map((word) => word.toLowerCase());
const TYPE_WORDS = words(DAMAGE_TYPES.map((t) => t.label));

/** The values `/` offers on their own in any type's prose, each put in as a slot to fill, and the other words that find each. */
export const SLOT_VALUES: readonly { kind: SlotKind; label: string; hint: string; keywords: string[] }[] = [
  { kind: 'damage', label: 'Damage', hint: 'Dice and type', keywords: ['hurt', 'harm', ...TYPE_WORDS] },
  { kind: 'dice', label: 'Dice', hint: 'A roll', keywords: ['roll'] },
  { kind: 'area', label: 'Area', hint: 'Size and shape', keywords: words(SHAPES.map((s) => s.label)) },
  { kind: 'ability', label: 'Ability', hint: 'Save or check', keywords: words(ABILITIES.map((a) => a.value), ABILITIES.map((a) => a.label)) },
  { kind: 'condition', label: 'Condition', hint: 'Linked', keywords: [] },
  { kind: 'damage-type', label: 'Damage type', hint: 'A word', keywords: TYPE_WORDS },
  { kind: 'duration', label: 'Duration', hint: 'How long it lasts', keywords: ['time'] },
];
