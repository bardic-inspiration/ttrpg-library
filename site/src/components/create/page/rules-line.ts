// One modifier's, grant's, or training's printed line (docs/site/create.md#page-forms), for the margin's Rules data: its kind, then what
// it holds, in the words its card uses. Runs of numbers by level read as a range, "+1 to +4 by level".
import { name as vocabularyName } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { ARMOR_GROUPS, PER_WORDS, sideOf, WEAPON_GROUPS, WEAPON_WORDS, WHILE_WORDS, type RuleField, type RuleKind, type RuleRow } from './rules-fields.ts';
import type { TrainingData } from './RulesDataEditor.tsx';

type Names = ReadonlyMap<string, string>;

const signed = (n: number): string => (n < 0 ? String(n) : `+${n}`);
const joined = (list: readonly string[]): string => list.join(', ');
const refName = (ref: string, names?: Names): string => names?.get(ref) ?? ref.slice(ref.indexOf('/') + 1);

/** The values of a map by level as the first and last of them. */
function span(value: Record<string, unknown>, say: (item: unknown) => string): string {
  const items = Object.keys(value).map(Number).sort((a, b) => a - b).map((level) => say(value[level]));
  const first = items[0] ?? '';
  const last = items.at(-1) ?? '';
  return first === last ? first : `${first} to ${last} by level`;
}

function say(field: RuleField, value: unknown, names?: Names): string {
  const list = (Array.isArray(value) ? value : []) as string[];
  switch (field.control) {
    case 'modifier-value':
      return typeof value === 'number' ? signed(value) : value === 'proficiency' ? 'the Proficiency Bonus' : `the ${vocabularyName('ability', String(value))} modifier`;
    case 'by-level':
      return span(value as Record<string, unknown>, (item) => (field.name === 'byLevel' && field.label.startsWith('Value') ? signed(Number(item)) : String(item)));
    case 'dice-by-level':
      return span(value as Record<string, unknown>, String);
    case 'abilities':
    case 'abilities-or-all':
      return value === 'all' ? 'all' : joined(list.map((id) => id.toUpperCase()));
    case 'skills':
      return joined(list.map((id) => vocabularyName('skill', id)));
    case 'categories':
      return joined(list.map((id) => vocabularyName('featCategory', id)));
    case 'modes':
      return joined(list.map((id) => vocabularyName('speedMode', id)));
    case 'while':
      return `while ${joined(list.map((id) => (WHILE_WORDS[id] ?? id).toLowerCase()))}`;
    case 'weapon':
      return (WEAPON_WORDS[String(value)] ?? String(value)).toLowerCase();
    case 'per':
      return `per ${(PER_WORDS[String(value)] ?? String(value)).toLowerCase()}`;
    case 'languages':
      return joined(list);
    case 'equipment-refs':
    case 'class-refs':
      return joined((value as { ref: string }[]).map((item) => refName(item.ref, names)));
    case 'spells-by-level':
      return joined(Object.values(value as Record<string, { ref: string }[]>).flat().map((item) => refName(item.ref, names)));
    case 'levels':
    case 'pick-by-level':
      return span(value as Record<string, unknown>, String);
    case 'expertise':
      return 'with Expertise';
    case 'with-tools':
      return 'tools count too';
    case 'proficiency':
      return 'half the Proficiency Bonus';
    case 'option':
      return (value as { name?: string }).name ?? 'an option';
    case 'options':
      return joined((value as { name?: string }[]).map((item) => item.name || 'an option'));
    case 'count':
    case 'integer':
      return `${field.label.toLowerCase()} ${String(value)}`;
    case 'die':
    case 'line':
      return String(value);
  }
}

/** "Attack roll bonus: melee weapons, +2". */
export function ruleLine(spec: RuleKind, row: RuleRow, names?: Names): string {
  const side = sideOf(spec, row);
  const other = new Set(spec.sides?.flatMap((s) => (s === side ? [] : s.fields)) ?? []);
  const parts = spec.fields
    .filter((field) => row[field.name] !== undefined && (!other.has(field.name) || side?.fields.includes(field.name)))
    .map((field) => say(field, row[field.name], names))
    .filter(Boolean);
  return parts.length ? `${spec.label}: ${parts.join(', ')}` : spec.label;
}

/** "Light armor, Shields; Martial weapons with Finesse or Light", or undefined for none. */
export function trainingLine(training: TrainingData, propertyName: (id: string) => string): string | undefined {
  const armor = (training.armor ?? []).map((id) => ARMOR_GROUPS.find((group) => group.id === id)?.label ?? id);
  const weapons = (training.weapons ?? []).map((weapon) => {
    const group = WEAPON_GROUPS.find((g) => g.value === weapon.group)?.label ?? weapon.group;
    const only = (weapon.properties ?? []).map((p) => propertyName(p.ref.slice(p.ref.indexOf('/') + 1)));
    return only.length ? `${group} with ${only.join(' or ')}` : group;
  });
  const parts = [joined(armor), joined(weapons)].filter(Boolean);
  return parts.length ? parts.join('; ') : undefined;
}
