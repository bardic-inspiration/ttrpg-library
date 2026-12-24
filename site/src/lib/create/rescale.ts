// Rescale (docs/site/create.md#rescale): moves a creature's inputs toward another challenge rating's row of `balance.json`, so
// the author starts from numbers that fit. It changes inputs only (ability scores, Armor Class, hit dice, damage dice, the
// challenge rating), never a derived value, and leaves every locked field and item as it is. The result is a preview: nothing
// is applied until the author says so.
import { armorAc, type ArmorRow } from '#rulesets/dnd-5e-2024/armor.ts';
import { creatureDpr, estimateCr, type Balance, type CreatureTarget, type CrEstimate } from '#rulesets/dnd-5e-2024/balance.ts';
import { deriveCreature, PLAIN_DICE } from '#rulesets/dnd-5e-2024/derive.ts';
import type { Ability, Action, Damage, CreatureStats, DerivedAction, Tables } from '#rulesets/dnd-5e-2024/types.ts';

export interface RescaleChange {
  /** "Armor Class", "Bite: damage". */
  label: string;
  from: string;
  to: string;
}

export interface Rescaled {
  stats: CreatureStats;
  changes: RescaleChange[];
  /** An AC it left alone because armor makes it, and what that armor gives the result. */
  kept?: { ac: number; gives: number; armor: string[] };
  /** The composite estimate of the result, which confirms it landed near the target. */
  estimate: CrEstimate;
}

type List = 'actions' | 'bonusActions';
const LISTS: List[] = ['actions', 'bonusActions'];

const clamp = (n: number, [min, max]: [number, number]): number => Math.min(max, Math.max(min, n));
const middle = ([min, max]: [number, number]): number => Math.round((min + max) / 2);
const within = (n: number, [min, max]: [number, number]): boolean => n >= min && n <= max;

interface Located {
  list: List;
  index: number;
  action: Action;
  derived: DerivedAction;
  damage: number;
}

/** The damaging attacks and saves of the creature, with their derived numbers. */
function located(stats: CreatureStats, tables: Tables): Located[] {
  const derived = deriveCreature(stats, tables);
  return LISTS.flatMap((list) =>
    (stats[list] ?? []).flatMap((action, index): Located[] => {
      const d = derived[list][index]!;
      const damage = d.damage.reduce((sum, x, i) => sum + (action.damage?.[i]?.condition ? 0 : x.average), 0);
      return action.kind !== 'other' && damage > 0 ? [{ list, index, action, derived: d, damage }] : [];
    }),
  );
}

const best = (found: Located[]): Located | undefined => found.reduce<Located | undefined>((a, b) => (a && a.damage >= b.damage ? a : b), undefined);

const SIZES = [4, 6, 8, 10, 12];

/** Moves `stats` toward the target challenge rating. `locked` says which fields and items are off limits. */
export function rescale(stats: CreatureStats, target: number, balance: Balance, tables: Tables, locked: (path: string) => boolean = () => false, armor: readonly ArmorRow[] = []): Rescaled {
  const row: CreatureTarget | undefined = balance.creature.find((r) => r.cr === target);
  const next = structuredClone(stats);
  const changes: RescaleChange[] = [];
  let kept: Rescaled['kept'];
  if (!row) return { stats: next, changes, estimate: estimateCr(next, balance, tables) };
  const note = (label: string, from: unknown, to: unknown) => {
    if (String(from) !== String(to)) changes.push({ label, from: String(from), to: String(to) });
  };

  next.cr = target;

  // Ability scores that drive the main attack and the main save, so each lands in its row.
  if (!locked('abilities')) {
    const steer = (pick: (found: Located[]) => Located | undefined, column: 'attackBonus' | 'saveDc', roll: (d: DerivedAction) => number | undefined) => {
      const found = pick(located(next, tables));
      const ability: Ability | undefined = found?.action.ability;
      const now = found && roll(found.derived);
      if (!found || !ability || now === undefined) return;
      const delta = clamp(now, row[column]) - now;
      if (delta === 0) return;
      const was = next.abilities[ability];
      next.abilities[ability] = Math.min(30, Math.max(1, was + delta * 2));
      note(`${ability.toUpperCase()} score`, was, next.abilities[ability]);
    };
    steer((found) => best(found.filter((f) => f.action.kind !== 'save')), 'attackBonus', (d) => d.attackBonus);
    steer((found) => best(found.filter((f) => f.action.kind === 'save')), 'saveDc', (d) => d.saveDc);
  }

  if (!locked('ac')) {
    const ac = clamp(next.ac.value, row.ac);
    const worn = armorAc(stats, armor);
    if (!worn) {
      note('Armor Class', next.ac.value, ac);
      next.ac = { ...next.ac, value: ac };
    }
  }

  if (!locked('hitDice')) {
    const average = (hitDice: number) => deriveCreature({ ...next, hitDice }, tables).hp.average;
    const now = next.hitDice;
    if (!within(average(now), row.hp)) {
      const fits = Array.from({ length: 99 }, (_, i) => i + 1).filter((n) => within(average(n), row.hp));
      const pick = fits.length ? fits.reduce((a, b) => (Math.abs(b - now) < Math.abs(a - now) ? b : a)) : average(99) < row.hp[0] ? 99 : 1;
      note('Hit dice', `${now} (${average(now)} HP)`, `${pick} (${average(pick)} HP)`);
      next.hitDice = pick;
    }
  }

  // Damage dice of the routine attacks: each roll that always applies is a slot, stepped a die more or fewer or one size up
  // or down, whichever lands damage per round nearest the middle of the row.
  interface Slot {
    key: string;
    damage: Damage;
  }
  const slots = (): Slot[] =>
    LISTS.flatMap((list) =>
      (next[list] ?? []).flatMap((action, index) =>
        locked(`${list}.${index}`) || action.recharge || action.uses || action.kind === 'other'
          ? []
          : (action.damage ?? []).flatMap((damage, at) => (damage.dice && !damage.condition && PLAIN_DICE.test(damage.dice) ? [{ key: `${list}.${index}.${at}`, damage }] : [])),
      ),
    );
  const dprNow = () => creatureDpr(next, tables).dpr;
  const before = dprNow();
  if (before > 0 && !within(before, row.dpr) && slots().length > 0) {
    const was = new Map(slots().map((slot) => [slot.key, slot.damage.dice!]));
    const middleOf = middle(row.dpr);
    const factor = middleOf / before;
    for (const { damage } of slots()) {
      const [, count, die] = PLAIN_DICE.exec(damage.dice!)!;
      damage.dice = `${Math.min(99, Math.max(1, Math.round(Number(count) * factor)))}d${die}`;
    }
    for (let step = 0; step < 120 && !within(dprNow(), row.dpr); step++) {
      let choice: { damage: Damage; dice: string; gap: number } | undefined;
      const gapNow = Math.abs(dprNow() - middleOf);
      for (const { damage } of slots()) {
        const original = damage.dice!;
        const [, count, die] = PLAIN_DICE.exec(original)!;
        const at = SIZES.indexOf(Number(die));
        const variants = [
          `${Number(count) + 1}d${die}`,
          ...(Number(count) > 1 ? [`${Number(count) - 1}d${die}`] : []),
          ...(at >= 0 && at < SIZES.length - 1 ? [`${count}d${SIZES[at + 1]}`] : []),
          ...(at > 0 ? [`${count}d${SIZES[at - 1]}`] : []),
        ];
        for (const dice of variants) {
          damage.dice = dice;
          const gap = Math.abs(dprNow() - middleOf);
          if (gap < (choice?.gap ?? gapNow)) choice = { damage, dice, gap };
        }
        damage.dice = original;
      }
      if (!choice) break;
      choice.damage.dice = choice.dice;
    }
    for (const slot of slots()) {
      const [list, index, at] = slot.key.split('.') as [List, string, string];
      note(`${next[list]![Number(index)]!.name || list}: damage${Number(at) > 0 ? ` (${Number(at) + 1})` : ''}`, was.get(slot.key), slot.damage.dice);
    }
  }

  // Armor's AC is left alone. It is worth a line when the row wanted another, or the armor now gives another.
  const worn = locked('ac') ? undefined : armorAc(next, armor);
  if (worn && (worn.ac !== next.ac.value || clamp(next.ac.value, row.ac) !== next.ac.value)) {
    kept = { ac: next.ac.value, gives: worn.ac, armor: [worn.armor, worn.shield].flatMap((piece) => (piece ? [piece.name.toLowerCase()] : [])) };
  }

  note('Challenge rating', stats.cr, next.cr);
  changes.sort((a, b) => Number(b.label === 'Challenge rating') - Number(a.label === 'Challenge rating'));
  return { stats: next, changes, ...(kept && { kept }), estimate: estimateCr(next, balance, tables) };
}
