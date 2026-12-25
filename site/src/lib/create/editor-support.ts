// What the rules-text editor reads from the library and the ruleset in the create forms (docs/site/create.md#the-editor-in-the-forms):
// the `@` search, rule mentions, literal numbers and their conversion to tokens, and the originality messages. Pure, so the tests run
// every one without a browser.
import { SLOT_VALUES } from './slots.ts';
import { blocklistMessage } from '#lib/check/text.ts';
import { SRD_NAME_MESSAGE, takesSrdName } from '#lib/check/names.ts';
import type { TermMatcher } from '#lib/text.ts';
import { fold } from '#lib/text.ts';
import { titleCase } from '#lib/wording/grammar.ts';
import { LITERALS, literalMessage } from '#rulesets/dnd-5e-2024/checks.ts';
import { attackBonus, deriveDamage, saveDc } from '#rulesets/dnd-5e-2024/derive.ts';
import { findTokens } from '#rulesets/dnd-5e-2024/tokens.ts';
import type { Ability, DerivedCreature, Tables } from '#rulesets/dnd-5e-2024/types.ts';
import type { TextRefs } from '#site/lib/entries/markdown.ts';
import type { LookupEntry } from '#site/lib/rules/lookups.ts';
import { matchRank } from '#site/lib/search/search.ts';
import type { RefHit, TokenItem } from '#site/components/shared/RulesTextEditor.tsx';

export interface LibraryName {
  type: string;
  id: string;
  name: string;
}

const MAX_HITS = 6;

/** A library entry as the `@` search lists it: its ref, its name, and its type's name. */
export const refHit = (r: LibraryName, label?: string): RefHit => ({ body: `ref:${r.type}/${r.id}`, label: r.name, kind: label ?? titleCase(r.type) });

/** The `@` search: library entries and rules primitives by name, best match first, then shorter names. */
export function refChoices(query: string, records: LibraryName[], rules: LookupEntry[], labels: Record<string, string> = {}): RefHit[] {
  const q = fold(query.trim());
  if (!q) return [];
  const scored: { hit: RefHit; rank: number; length: number }[] = [];
  const add = (key: string, name: string, kind: string, boost: number) => {
    const rank = matchRank(name, q);
    if (rank !== -1) scored.push({ hit: { body: `ref:${key}`, label: name, kind }, rank: rank * 2 + boost, length: name.length });
  };
  for (const r of records) add(`${r.type}/${r.id}`, r.name, labels[r.type] ?? titleCase(r.type), r.type === 'condition' ? 0 : 1);
  for (const r of rules) add(r.key, r.name, titleCase(r.key.split('/')[0] ?? ''), 0);
  return scored.sort((a, b) => a.rank - b.rank || a.length - b.length).slice(0, MAX_HITS).map((s) => s.hit);
}

/** Whether `@` can insert the ref `body` (`ref:<type>/<id>`, without a zone). */
export function refInsertable(body: string, records: LibraryName[], rules: LookupEntry[]): boolean {
  const key = body.replace(/^ref:/, '').replace(/\s+.*$/, '').replace(/#.*$/, '');
  return records.some((r) => `${r.type}/${r.id}` === key) || rules.some((r) => r.key === key);
}

/** The entries a page form's pickers offer: the library's, and the rules data's primitives and groups it has no entry for (the SRD's equipment). */
export function pickRecords<T extends LibraryName>(records: readonly T[], rules: readonly LookupEntry[]): (T | LibraryName)[] {
  const held = new Set(records.map((r) => `${r.type}/${r.id}`));
  return [
    ...records,
    ...rules.filter((r) => !held.has(r.key)).map((r) => ({ type: r.key.split('/')[0]!, id: r.key.slice(r.key.indexOf('/') + 1), name: r.name, ...(r.root && { root: r.root }) })),
  ];
}

/** Every ref target's name by `<type>/<id>`: the rules primitives and the library's entries. */
export function refTargetNames(records: readonly LibraryName[], rules: readonly LookupEntry[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const r of rules) names.set(r.key, r.name);
  for (const r of records) names.set(`${r.type}/${r.id}`, r.name);
  return names;
}

/** The name a ref chip shows: the ref's own display text (`{ref:<key> <text>}`), else the entry's or rule's name. */
export function refNames(records: LibraryName[], rules: LookupEntry[]): (body: string) => string | undefined {
  const names = refTargetNames(records, rules);
  return (body) => {
    const [, key, text] = /^(?:ref:)?(\S*)(?:\s+(.*))?$/.exec(body) ?? [];
    return text || names.get((key ?? '').replace(/#.*$/, ''));
  };
}

/**
 * The refs a page form's printed lines read: each links to its target, as on the detail page. `parts` are the draft's own, named but
 * without a page until they're published; a rule with no known path is the same.
 */
export function textRefs(records: LibraryName[], rules: LookupEntry[], ruleset: string, parts: readonly LibraryName[] = []): TextRefs {
  const own = parts.map((r) => `${r.type}/${r.id}`);
  const held = new Set(records.map((r) => `${r.type}/${r.id}`));
  return {
    names: refTargetNames([...records, ...parts], rules),
    ruleset,
    paths: new Map(rules.flatMap((r) => (r.path === undefined || held.has(r.key) ? [] : [[r.key, r.path] as const]))),
    unlinked: new Set([...own, ...rules.filter((r) => r.path === undefined && !held.has(r.key)).map((r) => r.key)]),
  };
}

// --- Tokens ------------------------------------------------------------------------------------------------------------------

/** The `/` menu's tokens for creature prose, the only prose that renders them (docs/rulesets.md#text-tokens). */
export const CREATURE_TOKENS: TokenItem[] = [
  { id: 'atk', keywords: ['hit', 'attack'], label: 'Attack bonus', body: 'atk:str', hint: 'From an ability', opens: { kind: 'attack-bonus', label: 'Attack bonus' } },
  { id: 'dc', keywords: ['save', 'difficulty'], label: 'Save DC', body: 'dc:con', hint: 'From an ability, or fixed', opens: { kind: 'save-dc', label: 'Save DC' } },
  { id: 'dmg', label: 'Damage roll', lead: true, body: 'dmg:2d6+str:slashing', hint: 'Dice and type', keywords: SLOT_VALUES.find((value) => value.kind === 'damage')!.keywords, opens: { kind: 'damage', label: 'Damage' } },
  { id: 'mod', keywords: SLOT_VALUES.find((value) => value.kind === 'ability')!.keywords, label: 'Ability modifier', body: 'mod:str', hint: 'From an ability', opens: { kind: 'modifier', label: 'Ability modifier' } },
  { id: 'pb', label: 'Proficiency bonus', body: 'pb' },
];

// --- Rule mentions -----------------------------------------------------------------------------------------------------------

/** A rules name an author can link in place (docs/content-model.md#references "Mentions of rules"). */
export interface MentionTerm {
  name: string;
  /** The ref token's inside, `ref:condition/poisoned`. */
  body: string;
  /** Links at its first mention only. */
  once: boolean;
}

export interface Mention {
  /** Offsets into the text searched. */
  from: number;
  to: number;
  term: MentionTerm;
}

const MENTION_TYPES = new Set(['condition', 'equipment', 'glossary']);
/** Names that also mean a damage type or a weapon property, so they stay plain. */
const NOT_A_MENTION = new Set(['Acid', 'Ammunition']);

export function mentionTerms(rules: LookupEntry[]): MentionTerm[] {
  return rules
    .filter((r) => MENTION_TYPES.has(r.key.split('/')[0] ?? '') && r.name.length > 2 && !NOT_A_MENTION.has(r.name))
    .map((r) => ({ name: r.name, body: `ref:${r.key}`, once: r.key.startsWith('glossary/') }));
}

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A finder of the mentions in one block of text. `linked` holds the bodies already linked in the field, which a first-mention term
 * counts as seen. The block's offsets are returned; the caller maps them to positions. Exact names, exact case, as the rule says.
 */
export function mentionFinder(terms: MentionTerm[]): (text: string, seen: Set<string>) => Mention[] {
  const byName = new Map(terms.map((t) => [t.name, t]));
  const pattern = terms.length
    ? new RegExp(`(?<![A-Za-z0-9'’-])(${[...byName.keys()].sort((a, b) => b.length - a.length).map(escapeRegex).join('|')})(?![A-Za-z0-9'’-])`, 'g')
    : null;
  return (text, seen) => {
    if (!pattern) return [];
    const found: Mention[] = [];
    for (const m of text.matchAll(pattern)) {
      const from = m.index;
      const to = from + m[0].length;
      const term = byName.get(m[0])!;
      const before = text.slice(0, from);
      const after = text.slice(to);
      // A capitalized word that starts a sentence or a cell stays plain, as does a name inside a longer capitalized name.
      if (from === 0 || /[.!?:|]\s*$/.test(before) || /\*\s*$/.test(before)) continue;
      if (/[A-Z][A-Za-z']*\s+$/.test(before) || /^\s+[A-Z]/.test(after)) continue;
      if (term.once && seen.has(term.body)) continue;
      if (term.once) seen.add(term.body);
      found.push({ from, to, term });
    }
    return found;
  };
}

// --- Literal numbers ---------------------------------------------------------------------------------------------------------

export interface Literal {
  /** The text as written, and where. */
  match: string;
  index: number;
  /** The validator's message. */
  message: string;
  /** The token that says the same, or undefined when none does. */
  token?: string;
}

const ABILITIES = (tables: Tables): Ability[] => tables.abilities as Ability[];

/** The token that reads as `match` for this creature, or undefined. */
function tokenFor(match: string, derived: DerivedCreature, tables: Tables): string | undefined {
  const abilities = ABILITIES(tables);
  const dc = /^DC\s*(\d+)$/i.exec(match);
  if (dc) {
    const value = Number(dc[1]);
    const ability = abilities.find((a) => saveDc(derived.pb, derived.abilityMods[a]) === value);
    return ability ? `{dc:${ability}}` : `{dc=${value}}`;
  }
  const atk = /^\+\s*(\d+)\s+to\s+hit$/i.exec(match);
  if (atk) {
    const value = Number(atk[1]);
    const ability = abilities.find((a) => attackBonus(derived.pb, derived.abilityMods[a]) === value);
    return ability ? `{atk:${ability}}` : undefined;
  }
  const dmg = /^\d+\s*\(\s*(\d+d\d+)/i.exec(match);
  if (dmg) {
    const dice = dmg[1]!.toLowerCase();
    const flat = (text: string) => text.replace(/\s+/g, '').replace(/[−–]/g, '-');
    const same = (ability: Ability | undefined) => flat(deriveDamage(dice, ability, 0, derived.abilityMods).display) === flat(match);
    if (same(undefined)) return `{dmg:${dice}}`;
    const ability = abilities.find(same);
    return ability ? `{dmg:${dice}+${ability}}` : undefined;
  }
  return undefined;
}

/** The token body a damage phrase typed in full stands for, "7 (2d6) Fire damage"; undefined where no ability gives its numbers. */
export function typedDamage(phrase: string, derived: DerivedCreature, tables: Tables): string | undefined {
  const match = /^(\d+ \([^)]+\)) ([A-Z][a-z]+) damage$/.exec(phrase);
  const type = match?.[2]!.toLowerCase();
  if (!match || !tables.damageTypes.includes(type!)) return undefined;
  const token = tokenFor(match[1]!, derived, tables);
  return token && `${token.slice(1, -1)}:${type}`;
}

/** The literal numbers in creature prose that the validator rejects, outside any token, with the token that replaces each. */
export function literalsIn(text: string, derived: DerivedCreature | undefined, tables: Tables): Literal[] {
  // Token bodies are blanked in place, so the offsets stay the text's own.
  const prose = text.replace(/\{[^{}]*\}/g, (m) => ' '.repeat(m.length));
  const out: Literal[] = [];
  for (const { pattern, token } of LITERALS) {
    const found = new RegExp(pattern.source, pattern.flags.replace('g', '')).exec(prose);
    if (!found) continue;
    const replacement = derived ? tokenFor(found[0], derived, tables) : undefined;
    out.push({ match: found[0], index: found.index, message: literalMessage(found[0], token), ...(replacement && { token: replacement }) });
  }
  return out;
}

/** `text` with the literal replaced by its token. */
export const convertLiteral = (text: string, literal: Literal): string =>
  literal.token === undefined ? text : text.slice(0, literal.index) + literal.token + text.slice(literal.index + literal.match.length);

// --- Originality -------------------------------------------------------------------------------------------------------------

/** The blocklist's messages for one text, as the validator words them. */
export const blocklistMessages = (text: string, matcher: TermMatcher | undefined): string[] => (matcher ? matcher(text).map(blocklistMessage) : []);

/** The SRD-name rule's message for an entry's name, or none. */
export const srdNameMessages = (name: string, srdNames: ReadonlySet<string> | undefined): string[] =>
  srdNames && name.trim() !== '' && takesSrdName(name.trim(), srdNames) ? [SRD_NAME_MESSAGE(name.trim())] : [];

/** Token errors the validator would report for a creature text, for the field's message line. */
export const tokenErrors = (text: string, tables: Tables): string[] => findTokens(text, tables).flatMap((m) => (m.error ? [`${m.raw}: ${m.error}`] : []));
