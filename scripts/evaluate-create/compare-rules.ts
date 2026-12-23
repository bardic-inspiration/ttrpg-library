// A test aid for the create forms' /evaluate rounds, lens B: the comparison itself, kept apart from the browser. Given what one
// changed value moved, it says which rule explains each thing that moved, and which rule should have moved something and didn't.
import type { Change } from './perturb.ts';
import type { Rule } from './rules.ts';

const escape = (s: string): string => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
/** Whether `text` matches `pattern`, whose stars stand for anything. */
export const matches = (pattern: string, text: string): boolean => new RegExp(`^${pattern.split('*').map(escape).join('.*')}$`, 's').test(text);

/** Whether a rule reads the changed value. */
export const reads = (rule: Rule, type: string, change: Pick<Change, 'path' | 'input'>): boolean =>
  (rule.form === type || rule.form === 'any prose' || rule.form === 'stat block') && rule.inputs.some((p) => p !== '*' && (matches(p, change.path) || matches(p, change.input)));

/** Where a value prints as itself, by its path: a line, a fact, or a panel, which moving says nothing about a rule. */
const PRINTS: Readonly<Record<string, readonly [path: string, key: string][]>> = {
  creature: [
    ['ac*', 'fact AC'], ['initiative*', 'fact Initiative'], ['hitDice', 'fact HP'], ['speed*', 'fact Speed'], ['speed*', 'line speed'], ['saveProficiencies*', 'ability *'], ['abilities.str', 'ability STR'],
    ['size*', 'header'], ['size*', 'line type'], ['swarm', 'header'], ['swarm', 'line type'], ['descriptors*', 'header'], ['alignment', 'header'], ['creatureType', 'header'], ['lair', 'fact CR'], ['shortName', 'margin Entry'],
    ['legendaryActions*', 'line legendary*'], ['legendaryActions*', 'section Legendary Actions'], ['traits*', 'section Traits'], ['actions*', 'section Actions'], ['bonusActions*', 'section Bonus Actions'], ['reactions*', 'section Reactions'], ['spellcasting', 'section Actions'],
  ],
  spell: [
    ['level', 'header'], ['classes*', 'line classes'], ['classes*', 'header'], ['castingTime*', 'fact Casting Time'], ['ritual', 'fact Casting Time'], ['range*', 'fact Range'], ['components*', 'fact Components'], ['duration*', 'fact Duration'],
    ['effect', 'sheet'], ['higherLevels', 'section *'], ['cantripUpgrade', 'section *'], ['statBlocks*', 'line statBlocks.*'], ['statBlocks*', 'margin Stat blocks'],
  ],
  item: [
    ['rarity*', 'header'], ['rarity*', 'fact By variant'], ['attunement*', 'header'], ['cursed', 'header'], ['category', 'header'], ['charges*', 'fact Charges'], ['spells*', 'fact Spells'], ['effect', 'sheet'], ['modifiers*', 'margin Rules data'], ['modifiers*', 'line modifiers.*'],
    ['statBlocks*', 'line statBlocks.*'], ['statBlocks*', 'margin Stat blocks'], ['baseItem*', 'header'],
  ],
  equipment: [
    ['group', 'header'], ['text', 'sheet'], ['text', 'section *'], ['weapon.damage*', 'fact Damage'], ['weapon.mastery*', 'fact Mastery'], ['weapon.range*', 'line weapon.properties'], ['weapon.versatile', 'line weapon.properties'], ['weapon.ammunition', 'line weapon.properties'], ['weapon', 'fact *'], ['weapon', 'line *'],
    ['armor.strength', 'fact Strength'], ['armor.stealth*', 'fact Stealth'], ['armor*', 'fact Armor Class'], ['armor', 'fact *'], ['tool*', 'fact *'], ['mount*', 'fact *'], ['vehicle*', 'fact *'], ['cost*', 'fact Cost'], ['weight*', 'fact Weight'], ['variants*', 'row *'], ['variants*', 'section Variants'],
  ],
  class: [
    ['primaryAbility*', 'fact Primary ability'], ['savingThrows*', 'fact Saving throws'], ['hitDie', 'fact Hit die'], ['skills*', 'fact Skills'], ['weapons', 'line weapons'], ['armor', 'line armor'], ['tools', 'line tools'], ['equipment*', 'line equipment.*'], ['equipment*', 'section *'],
    ['multiclass', 'section *'], ['features*', 'line features.*'], ['features*', 'section Features'], ['columns*', 'row *'], ['columns*', 'section *'], ['columns*', 'line columns.*'], ['spellcasting*', 'row *'], ['spellcasting*', 'section *'], ['optionLists*', 'section *'], ['optionLists*', 'line optionLists.*'],
    ['class-option*', 'line optionLists.*'], ['class-feature*', 'line features.*'], ['class-feature*', 'section Features'], ['training*', 'margin Rules data'], ['training*', 'line training*'], ['grants*', 'margin Rules data'], ['grants*', 'line grants*'], ['spells*', 'section *'], ['spells*', 'row *'],
    ['features*', 'row *'], ['features*', 'track'], ['optionLists.*.name', 'section *'],
  ],
  subclass: [['class.ref', 'header'], ['tagline', 'sheet'], ['text', 'sheet'], ['features*', 'line features.*'], ['features*', 'section *'], ['features*', 'track'], ['class-feature*', 'line features.*'], ['class-feature*', 'track']],
  species: [['creatureType', 'fact Creature Type'], ['sizes*', 'fact Size'], ['speed', 'fact Speed'], ['intro', 'sheet'], ['traits*', 'line traits.*'], ['traits*', 'sheet'], ['species-trait*', 'line traits.*']],
  background: [['abilities*', 'fact Ability Scores'], ['feat*', 'line feat'], ['skills*', 'line skills'], ['tool*', 'line tool'], ['equipment*', 'line equipment.*'], ['equipment*', 'fact Equipment']],
  feat: [['category', 'header'], ['level', 'line prerequisites'], ['prerequisite', 'line prerequisites'], ['requires*', 'line prerequisites'], ['*', 'header'], ['benefits*', 'line benefits.*'], ['benefits*', 'sheet'], ['text', 'sheet'], ['repeatable', 'sheet'], ['modifiers*', 'margin Rules data'], ['modifiers*', 'line modifiers.*'], ['grants*', 'margin Rules data'], ['grants*', 'line grants.*']],
  condition: [['effects*', 'line effects.*'], ['effects*', 'sheet']],
};

/** Whether `key` is where the value at `path` prints. A line opens its own value's card, and a label comes and goes with its line. */
export function printsItself(type: string, path: string, key: string): boolean {
  if ((PRINTS[type] ?? []).some(([p, k]) => matches(p, path) && matches(k, key))) return true;
  if (!key.startsWith('line ')) return key === 'sheet' && !['name'].includes(path);
  const line = key.slice('line '.length);
  return path === line || path.startsWith(`${line}.`) || line.startsWith(`${path}.`) || line.replace(/\.\d+$/, '') === path.replace(/\.\d+$/, '');
}

export interface Moves {
  key: string;
  /** The rules that explain it; `itself` where the value prints; empty when nothing does. */
  by: string[];
}

/** What one change moved, each thing with the rules that explain it. */
export function explain(rules: readonly Rule[], type: string, change: Pick<Change, 'path' | 'input' | 'to'>, moved: readonly string[]): Moves[] {
  const reading = rules.filter((r) => reads(r, type, change));
  return moved.map((key) => {
    const by = reading.filter((r) => (r.moves ?? []).some((p) => matches(p, key))).map((r) => r.id);
    if (by.length > 0) return { key, by };
    if (printsItself(type, change.path, key)) return { key, by: ['itself'] };
    // Taking a value out, or a word no list holds, is what the schema answers for.
    if (key.startsWith('problem ') || (change.to === undefined && moved.some((m) => m.startsWith('problem + ')))) return { key, by: ['schema'] };
    return { key, by: [] };
  });
}

export interface RuleMoves {
  rule: string;
  /** How many changes to its inputs the run made, and how many moved what it says. */
  changed: number;
  moved: number;
  /** The changes that moved nothing it says. */
  still: string[];
}

/** For each rule with `moves`, how often a change to one of its inputs moved them. */
export function ruleMoves(rules: readonly Rule[], changes: readonly { type: string; id: string; change: Pick<Change, 'path' | 'input' | 'to'>; moved: readonly string[] }[]): RuleMoves[] {
  return rules.filter((r) => r.moves).map((rule) => {
    const read = changes.filter((c) => reads(rule, c.type, c.change));
    const hit = read.filter((c) => c.moved.some((key) => rule.moves!.some((p) => matches(p, key))));
    return { rule: rule.id, changed: read.length, moved: hit.length, still: read.filter((c) => !hit.includes(c)).map((c) => `${c.id} ${c.change.path}${c.change.to === undefined ? ' out' : ''}`) };
  });
}

/** Whether a rule's test saw what it expects: each thing by name or beginning, and nothing at all when it expects nothing. */
export function testHolds(rule: Rule, moved: readonly string[]): { holds: boolean; missing: string[]; extra: string[] } {
  const expect = rule.test?.expect ?? [];
  const missing = expect.filter((e) => !moved.some((m) => m.startsWith(e)));
  const paths = rule.test!.set.map(([path]) => path);
  const type = rule.test!.from.split('/')[0]!;
  // A rule the form doesn't know brings no problem and no chip. What prints the changed value itself is no answer, and
  // neither is a percentile, which only places a number.
  const extra = moved.filter((m) => !m.startsWith('percentile ') && !expect.some((e) => m.startsWith(e)) && !paths.some((p) => printsItself(type, p, m)));
  return { holds: missing.length === 0 && (rule.status === 'absent' || expect.length === 0 ? extra.length === 0 : true), missing, extra };
}
