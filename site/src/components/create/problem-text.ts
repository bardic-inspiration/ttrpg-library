// A problem as the create page words it (docs/site/create.md#problems). The validator names a JSON path and a schema rule, which is what a
// pull request's author needs; someone filling in a form reads the field's name and what it still wants. The message itself stays the
// key a problem's link is found by.

import type { Issue } from '#lib/check/index.ts';
import type { DerivedCreature } from '#rulesets/dnd-5e-2024/types.ts';
import { signed } from '#rulesets/dnd-5e-2024/derive.ts';

/** A missing key is reported against what holds it: `stats: missing required key "feat"`. As a problem of the key itself, it has a name and a control. */
export const locate = (message: string): string =>
  message.replace(/(^|: )(stats[^:]*): missing required key "([^"]+)"$/, '$1$2.$3: missing');

const PATH = /^(stats(?:[.[][^:]*)?|name|summary|description|author|id): (.*)$/s;

/** What a problem's words are read from, besides its message. */
export interface Wording {
  /** The draft's stats, whose list items a path names as the sheet does. */
  stats?: unknown;
  /** A creature's derived numbers, which a note about a value set by hand compares with. */
  derived?: DerivedCreature | undefined;
}

/** A list's item as the sheet calls it, by the list's key. */
const ITEM: Readonly<Record<string, string>> = {
  actions: 'Action',
  bonusActions: 'Bonus action',
  reactions: 'Reaction',
  traits: 'Trait',
  sizes: 'Size',
  effects: 'Effect',
  benefits: 'Benefit',
  features: 'Feature',
  spells: 'Spell',
  equipment: 'Equipment option',
  modifiers: 'Modifier',
  variants: 'Variant',
  rarityVariants: 'Variant',
  columns: 'Column',
  optionLists: 'Option list',
  statBlocks: 'Stat block',
};

/** The lists whose items are known by their own names. */
const NAMED = new Set(['actions', 'bonusActions', 'reactions', 'traits', 'effects', 'benefits', 'variants', 'columns', 'optionLists', 'statBlocks']);

/** The path's last words that only say how the value is stored. */
const STORED_AS = new Set(['ref', 'text', 'items', 'abilities']);

/** Keys whose words the sheet doesn't use. */
const KEY_WORDS: Readonly<Record<string, string>> = { costGp: 'cost in GP', dexMax: 'Dexterity maximum', hitDice: 'hit dice', ac: 'armor class', hp: 'hit points', cr: 'challenge rating', m: 'material', v: 'verbal', s: 'somatic' };

const spaced = (key: string): string => KEY_WORDS[key] ?? key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/-/g, ' ').toLowerCase();
const capital = (words: string): string => (words ? words[0]!.toUpperCase() + words.slice(1) : 'Entry');
const article = (words: string): string => (/^[aeiou]/i.test(words) ? 'an' : 'a');

/** A path's parts: each key, with each list item as its list and place. */
function pathParts(path: string, stats: unknown): string[] {
  const segments = path.replace(/^stats\.?/, '').replace(/\[(\d+)\]/g, '.#$1').split('.').filter(Boolean);
  const parts: string[] = [];
  let at = stats;
  for (let i = 0; i < segments.length; i++) {
    const key = segments[i]!;
    const list = at && typeof at === 'object' ? (at as Record<string, unknown>)[key] : undefined;
    const next = segments[i + 1];
    if (next?.startsWith('#')) {
      const index = Number(next.slice(1));
      const item = Array.isArray(list) ? (list[index] as { name?: unknown } | undefined) : undefined;
      const singular = key === 'items' && segments[i - 1] === 'legendaryActions' ? 'Legendary action' : ITEM[key];
      if (key === 'items' && singular) parts.pop();
      // An item's own name stands for it, unless the problem is about that name.
      const name = NAMED.has(key) && segments[i + 2] !== 'name' && typeof item?.name === 'string' ? item.name.trim() : '';
      // The only size is just "Size".
      const only = key === 'sizes' && Array.isArray(list) && list.length === 1;
      parts.push(name || (only ? singular! : `${singular ?? spaced(key)} ${index + 1}`));
      at = item;
      i++;
    } else {
      parts.push(spaced(key));
      at = list;
    }
  }
  while (parts.length > 1 && STORED_AS.has(parts[parts.length - 1]!)) parts.pop();
  return parts;
}

/** `stats.castingTime.trigger` as "Casting time trigger", `stats.actions[0].text` as "Rend". */
export const pathWords = (path: string, stats?: unknown): string => capital(pathParts(path, stats).join(' '));

/** A blank value the sheet asks for in its own words, where the path's are only a property's name. */
const BLANKS: readonly [RegExp, string][] = [[/^stats\.training\.start$/, 'Armor and weapons: choose at least one']];

/** "Name: fill this in", and for a value of a list's item, or a key its object lacks, "Size: add a height". */
function blank(path: string, stats: unknown, missing: boolean): string {
  const own = BLANKS.find(([pattern]) => pattern.test(path));
  if (own) return own[1];
  const parts = pathParts(path, stats);
  const last = path.split('.').pop()!.replace(/\[\d+\]$/, '');
  if (parts.length < 2 || STORED_AS.has(last) || !(missing || /\]\./.test(path))) return `${capital(parts.join(' '))}: fill this in`;
  const leaf = parts.pop()!;
  return `${capital(parts.join(' '))}: add ${article(leaf)} ${leaf}`;
}

type Words = string | ((found: RegExpExecArray, label: string, path: string, wording: Wording) => string);

const LEAVE = 'Leave it if you mean it.';
const above = (by: number): string => `${Math.abs(by)} ${by < 0 ? 'below' : 'above'}`;

/** "Rend: attack bonus is 2 above the rules' +7. Leave it if you mean it." */
const set = (label: string, what: string, by: number, rules?: string): string => `${label}: ${what} is ${above(by)} the rules'${rules === undefined ? ' number' : ` ${rules}`}. ${LEAVE}`;

/** The action `path` is in, with its derived numbers. */
function derivedAction(path: string, derived?: DerivedCreature) {
  const found = /^stats\.(\w+)(?:\.items)?\[(\d+)\]/.exec(path);
  if (!found || !derived) return undefined;
  const list = (derived as unknown as Record<string, unknown>)[found[1]!];
  const items = Array.isArray(list) ? list : (list as { items?: unknown[] } | undefined)?.items;
  return items?.[Number(found[2])] as { attackBonus?: number; saveDc?: number } | undefined;
}

const TOKEN_KIND: Readonly<Record<string, string>> = { '{dc:<ability>}': 'save DC', '{atk:<ability>}': 'attack bonus', '{dmg:<dice>}': 'damage roll' };

/**
 * A check's words as the form says them, by the check's own message after its path. Each says what to do as well as what's
 * wrong; a string keeps the path's words as its lead.
 */
const RULES: readonly [RegExp, Words][] = [
  // Schema rules.
  [/^(?:must NOT have fewer than 1 characters|must NOT have fewer than 1 properties|missing)$/, ([rule], _, path, { stats }) => blank(path, stats, rule === 'missing')],
  [/^must NOT have fewer than (\d+) characters$/, 'write at least $1 characters'],
  [/^must NOT have more than (\d+) characters$/, 'cut it to $1 characters or fewer'],
  [/^must NOT have fewer than 1 items$/, 'add at least one'],
  [/^must NOT have fewer than (\d+) items$/, 'add at least $1'],
  [/^must NOT have more than (\d+) items$/, 'keep $1 at most'],
  [/^must NOT have duplicate items.*$/, 'remove the repeat'],
  [/^must be >= (\S+)$/, 'use $1 or more'],
  [/^must be <= (\S+)$/, 'use $1 or less'],
  [/^must be > (\S+)$/, 'use more than $1'],
  [/^must be integer$/, 'use a whole number'],
  [/^must be number$/, 'type a number'],
  [/^must be multiple of (\S+)$/, 'use a multiple of $1'],
  [/^must be one of .*$/, 'choose one from the list'],
  [/^must match pattern "\[\^\.\]\$"$/, 'leave off the final period'],
  // A ref's pattern: `<type>/<id>`.
  [/^must match pattern ".*\/.*"$/, 'choose one from the library'],
  [/^must match pattern ".*d\(.*"$/, 'write it as dice, such as 2d6'],
  [/^must match pattern ".*"$/, 'type it another way; this box doesn\'t take it'],
  [/^must match exactly one schema in oneOf$/, (_, label) => (label === 'Entry' ? 'Text or benefits: fill in one of them' : `${label}: fill in one kind of it, not a mix`)],
  [/^(?:must NOT be valid|unknown key|not allowed here)$/, 'doesn\'t apply here: clear it'],
  [/^must be equal to constant$/, 'choose its kind again'],
  // Text.
  [/^the "(.*)" slot is still to fill$/, 'fill in the $1 blank'],
  [/^a \{ref:…\} token works only in text fields.*$/, 'links work only in rules text: remove this one'],
  [/^links removed part$/, 'a link leads to a part you removed: take the link out'],
  [/^"(.*)" writes a derived number; use the token (\S+) instead$/, (m, label) => `${label}: "${m[1]}" is typed by hand: insert a ${TOKEN_KIND[m[2]!] ?? 'value'} with / so it follows the creature`],
  [/^bad token .*$/, 'a value in this text can\'t be worked out: remove it and insert it again with /'],
  // Names.
  [/^"(.*)" is an SRD name; .*$/, '"$1" is an SRD name: choose another'],
  [/^"(.*)" is on the blocklist .*$/, '"$1" can\'t be used: write an SRD or original name'],
  [/^"(.*)" is already used by another entry of this type$/, '"$1" is taken: choose another'],
  [/^"(.*)" is close to "(.*)"$/, 'change "$1" if it could be taken for "$2"'],
  // Values set by hand, which are notes and fine to keep.
  [/ adjusted by (-?\d+); confirm the deviation$/, (m, label, path, { derived }) => {
    const by = Number(m[1]);
    if (path === 'stats.initiative.adjust') return set(label.replace(/ adjust$/, ''), 'the bonus', by, derived && signed(derived.initiative.bonus - by));
    const skill = /^stats\.skills\.(.+)\.adjust$/.exec(path)?.[1];
    if (skill) return set(capital(spaced(skill)), 'the bonus', by, derived?.skills[skill] === undefined ? undefined : signed(derived.skills[skill]! - by));
    if (path === 'stats.spellcasting.adjust') return set('Spellcasting', 'the save DC', by, derived?.spellcasting && `DC ${derived.spellcasting.dc - by}`);
    const action = derivedAction(path, derived);
    const name = label.replace(/ adjust$/, '');
    if (action?.saveDc !== undefined && action.attackBonus === undefined) return set(name, 'the save DC', by, `DC ${action.saveDc - by}`);
    return set(name, 'attack bonus', by, action?.attackBonus === undefined ? undefined : signed(action.attackBonus - by));
  }],
  [/^token \{(atk|dc):(\w+)[^}]*\} adjusts the formula by (-?\d+); confirm the deviation$/, (m, label, _, { derived }) => {
    const mod = derived?.abilityMods[m[2] as keyof DerivedCreature['abilityMods']];
    const rules = mod === undefined ? undefined : m[1] === 'dc' ? `DC ${8 + derived!.pb + mod}` : signed(derived!.pb + mod);
    return set(label, m[1] === 'dc' ? 'a save DC' : 'an attack bonus', Number(m[3]), rules);
  }],
  [/^token \{dc=(\d+)\} is an authored DC.*$/, (m, label) => `${label}: DC ${m[1]} is fixed, not worked out from an ability. ${LEAVE}`],
  [/^(.*) damage has a bonus of (-?\d+); confirm the deviation$/, (m) => `${m[1]}: damage has ${signed(Number(m[2]))} on top of its dice and ability. ${LEAVE}`],
  [/^a cantrip is marked ritual; confirm it$/, () => `Ritual: a cantrip is marked as a ritual. ${LEAVE}`],
  [/^(token \S+ renders .*|.* is above (?:\+|DC )\d+)$/, `$1. ${LEAVE}`],
  [/^the coin option is (\d+) GP in every SRD background$/, `the coin option is usually $1 GP. ${LEAVE}`],
  // The ruleset's checks.
  [/^"(.*)" restates \S+\.saveDc; .*$/, '"$1" repeats the spell\'s save DC, which the page prints: take it out'],
  [/^"(.*)" restates \S+\.attackBonus; .*$/, '"$1" repeats the spell\'s attack bonus, which the page prints: take it out'],
  [/^"(.*)" is .* in the library; write it as a ref$/, '"$1" is in the library: pick it from the search to link it'],
  [/^a consumed material component needs a costGp$/, 'the spell uses up the material, so give its cost in GP'],
  [/^higherLevels is for leveled spells.*$/, 'a cantrip has no higher-level slots: move this to Cantrip upgrade'],
  [/^cantripUpgrade is for cantrips.*$/, 'only a cantrip has an upgrade: move this to Higher levels'],
  [/^upTo is for .*$/, '"Up to" is for a timed duration without concentration: turn one of them off'],
  [/^concentration needs a timed duration, not ".*"$/, 'turn concentration off, or make the duration timed'],
  [/^a timed duration needs (an amount|a unit)$/, 'add $1 to the timed duration'],
  [/^a distance range needs feet or miles, not both$/, 'give the distance in feet or in miles'],
  [/^feet and miles are for a distance range$/, 'clear the distance, or choose a distance range'],
  [/^a reaction casting time needs a trigger$/, 'add the trigger for the reaction'],
  [/^a trigger is allowed only on .*$/, 'only a reaction or bonus action has a trigger: clear it'],
  [/^a (\w+) needs a baseItem: .*$/, 'choose the equipment this $1 is made from'],
  [/^rarityVariants are allowed only when .*$/, 'set the rarity to "varies" to keep variants, or remove them'],
  [/^"(.*)" is already another variant's name$/, 'rename "$1": another variant has that name'],
  [/^"(.*)" isn't one of the item's variants.*$/, 'choose one of the item\'s variants in place of "$1"'],
  [/^a requirement is allowed only when .*$/, 'require attunement to give a requirement, or clear it'],
  [/^a chargeCost is allowed only when the item has charges$/, 'give the item charges, or clear the charge cost'],
  [/^a maxChargeCost needs a chargeCost.*$/, 'add the least charges spent before the most'],
  [/^maxChargeCost must be above chargeCost \((\d+)\).*$/, 'raise the most charges above $1, or clear it'],
  [/^equipment\/(.+) is a group; name groups under "any"$/, (m, label) => `${label}: "${capital(spaced(m[1]!))}" is a group, not one item: choose it as a group`],
  [/^(\S+) is one item; "any" names .*$/, 'choose $1 as one item, not as a group'],
  [/^(\S+) isn't in any of the groups "any" names$/, 'remove $1 from the exceptions, or add its group'],
  [/^equipment in (.+) needs an? (\w+) block$/, 'fill in the $2 fields, or change the group'],
  [/^an? (\w+) block is only for equipment in (.+)$/, 'clear the $1 fields, or change the group to $2'],
  [/^equipment with variants has no (cost|weight) of its own.*$/, 'clear it: each variant has its own $1'],
  [/^missing: equipment without variants has a cost$/, 'add a cost'],
  [/^a weightNote needs a weight$/, 'add a weight, or clear the note'],
  [/^a weapon with the Ammunition or Thrown property has a range$/, 'add a range for Ammunition or Thrown'],
  [/^a range is only for a weapon with .*$/, 'add Ammunition or Thrown, or clear the range'],
  [/^the long range must be above the normal range$/, 'raise it above the normal range'],
  [/^a weapon names its ammunition exactly when .*$/, 'give both the ammunition and the Ammunition property, or neither'],
  [/^a weapon has versatile damage exactly when .*$/, 'give both versatile damage and the Versatile property, or neither'],
  [/^a dexMax needs dex$/, 'turn on adding Dexterity, or clear the maximum'],
  [/^speed (\d+) (?:ft\. )?is not a multiple of 5$/, 'change $1 to a multiple of 5'],
  [/^a condition is allowed only on a rider .*$/, 'clear the condition, or put it on extra damage'],
  [/^(.+) is a (\S+) feat; a background grants an origin feat$/, 'choose an origin feat in place of $1, a $2 feat'],
  [/^an origin feat has no prerequisite.*$/, 'clear it: a background grants an origin feat at level 1'],
  [/^(a general feat|an epic boon) has a prerequisite of level (\d+) or more$/, 'set it to $2 or more for $1'],
  [/^the last option is coins only.*$/, 'remove its items: the last option is coins only'],
  [/^(.+) at level (\d+) is listed after (.+) at level (\d+); features are in level order$/, 'move $1 (level $2) before $3 (level $4)'],
  [/^(.+) is at level (.+), not one of (.+)'s subclass levels \((.+)\)$/, 'move $1 from level $2 to one of $3\'s subclass levels ($4)'],
  [/^no feature at subclass level (.+) of (.+)$/, 'add a feature at level $1, a subclass level of $2'],
  [/^no feature is described at level (\d+), the first subclass level.*$/, 'add the subclass feature at level $1'],
  [/^no feature at level 1$/, 'add a feature at level 1'],
  [/^no feature or subclass level at level (.+)$/, 'add a feature at level $1'],
  [/^(.+) is only in your library, so it must be published before this (.+)$/, 'publish $1 before this $2: it is only in your library'],
];

/** `message` with each `<type>/<id>` that `names` knows reading as its name: "Feature 1 is at level 2, not one of Paladin's subclass levels". */
export const nameRefs = (message: string, names: ReadonlyMap<string, string>): string => message.replace(/(?<![:/\w-])[a-z-]+\/[a-z0-9-]+/g, (ref) => names.get(ref) ?? ref);

/** Where the path's words don't name the control, for the checks whose own words need none of ours: a whole line's lead. */
const LEADS: readonly [RegExp, (path: string, stats: unknown) => string][] = [
  [/^stats\.ac\.value$/, () => 'Armor class'],
  [/^stats\.immunities\.damage$/, () => 'Immunities'],
  [/^stats\.legendaryActions\.usesInLair$/, () => 'Legendary actions'],
  [/\]\.(uses|range\.long)$/, (path, stats) => pathWords(path.replace(/\.(uses|range\.long)$/, ''), stats)],
  [/^stats\.range\.area\./, () => 'Area'],
  [/^stats\.range\.kind$/, () => 'Range'],
  [/^stats\.duration\.kind$/, () => 'Duration'],
  [/^stats\.spells\[\d+\]\.(maxC|c)hargeCost$/, (path, stats) => pathWords(path.replace(/\.\w+$/, ''), stats)],
  [/^stats\.charges\.max$/, () => 'Charges'],
  [/^stats\.baseItem\./, () => 'Made from'],
  [/^stats\.weapon\.properties$/, () => 'Properties'],
  [/^stats\.weapon\.mastery$/, () => 'Mastery'],
  [/^stats\.spellcasting\.cantrips\[/, () => 'Cantrips'],
  [/^stats\.spellcasting\.prepared\[/, () => 'Prepared spells'],
  [/^stats\.skills\.choose$/, () => 'Skills'],
];

/** How many problems the hero links to; the count beside them opens the rest. */
const FIRST_PROBLEMS = 5;

/** The first problems by the field each names ("Casting time"), one for each field, for the hero's links. */
export function firstProblems<T extends Issue & { text?: string }>(problems: readonly T[]): { label: string; issue: T }[] {
  const fields = new Map<string, T>();
  for (const issue of problems) {
    const [label, rest] = (issue.text ?? problemText(issue.message)).split(': ', 2);
    if (label && rest !== undefined && !fields.has(label)) fields.set(label, issue);
  }
  return [...fields].slice(0, FIRST_PROBLEMS).map(([label, issue]) => ({ label, issue }));
}

/** `message` as the page shows it; one that names no path, or a component by its name, keeps that lead. */
export function problemText(reported: string, wording: Wording = {}): string {
  const message = locate(reported);
  const own = PATH.exec(message);
  if (!own) {
    const part = /^([^:]+): (stats[.[].*|name: .*|author: .*|summary: .*)$/s.exec(message);
    if (part && PATH.test(part[2]!)) {
      const said = problemText(part[2]!);
      return `${part[1]}, ${said.replace(/^./, (c) => c.toLowerCase())}`;
    }
    // A note in the editor has no path.
    const bare = RULES.find(([pattern]) => pattern.test(message));
    return bare ? say(bare, message, '', '', wording).replace(/^: /, '') : message;
  }
  const [, path, rule] = own;
  const label = pathWords(path!, wording.stats);
  const found = RULES.find(([pattern]) => pattern.test(rule!));
  if (found) return say(found, rule!, label, path!, wording);
  const lead = LEADS.find(([pattern]) => pattern.test(path!));
  return `${lead ? lead[1](path!, wording.stats) : label}: ${rule}`;
}

/** A rule's words: a function gives the whole line, and a string follows the path's words. */
function say([pattern, words]: readonly [RegExp, Words], rule: string, label: string, path: string, wording: Wording): string {
  if (typeof words !== 'string') return words(pattern.exec(rule)!, label, path, wording);
  return `${label}: ${rule.replace(pattern, words)}`;
}
