// What the background form reads of a piece of equipment: an SRD one from the rules data the page holds, a library one from
// its facets in the library's index. Neither loads anything more.
import { costInGp } from '#rulesets/dnd-5e-2024/equipment.ts';
import type { EquipmentStats, StartingItem, StartingOption } from '#rulesets/dnd-5e-2024/types.ts';
import { refName } from '#site/lib/create/ref-name.ts';
import { list, markdown, say, toMarkdown, withArticle, type PhraseLike } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { isGroup, type EquipmentRecord } from './equipment-groups.ts';
import type { PageProps } from './types.ts';

interface Sources {
  rules: PageProps['rules'];
  records: readonly EquipmentRecord[];
}

const ruleStats = (ref: string, rules: Sources['rules']) => rules?.find((rule) => `${rule.type}/${rule.id}` === ref)?.stats as EquipmentStats | undefined;

/** Whether `ref` is a tool of several kinds, such as a Gaming Set, or a whole group of them. */
export const comesInKinds = (ref: string, rules: Sources['rules']): boolean => ruleStats(ref, rules)?.variants !== undefined || isGroup(ref.slice('equipment/'.length));

function priceOf(ref: string, { rules, records }: Sources): number | undefined {
  const cost = ruleStats(ref, rules)?.cost;
  if (cost) return costInGp(cost);
  const listed = records.find((record) => `equipment/${record.id}` === ref)?.facets?.['derived.costGp'];
  return typeof listed === 'number' ? listed : undefined;
}

/** A text line that is one link and nothing else, which has that entry's price. */
const LINK_LINE = /^\{ref:(equipment\/[a-z0-9-]+)(?:\s+([^{}]+))?\}$/;

/** A quantity written as a note: the SRD's "Parchment (10 sheets)". */
const SHEETS = /^(\d+) sheets$/;

/**
 * A starting-equipment option's worth, its coins included: "62.5 GP", then each item that has no price by name,
 * "44 GP and a Prayer Book", as markdown, since an item may be a text line. Nothing for an option of coins alone, or one with no price to add up.
 */
export function packageWorth(option: StartingOption, sources: Sources): string | undefined {
  const items: readonly StartingItem[] = option.items ?? [];
  if (items.length === 0) return undefined;
  const names = new Map(sources.records.map((record) => [`equipment/${record.id}`, record.name]));
  let total = option.gp ?? 0;
  let priced = option.gp !== undefined;
  const unpriced: PhraseLike[] = [];
  for (const item of items) {
    const link = typeof item === 'string' ? LINK_LINE.exec(item) : null;
    const ref = typeof item === 'string' ? link?.[1] : item.ref;
    const price = ref === undefined ? undefined : priceOf(ref, sources);
    const count = typeof item === 'string' ? 1 : (item.count ?? Number(SHEETS.exec(item.note ?? '')?.[1] ?? 1));
    if (price !== undefined) {
      total += price * count;
      priced = true;
    } else if (ref !== undefined) {
      const called = link?.[2] ?? refName(ref, names);
      unpriced.push(count > 1 ? `${count} ${called}` : withArticle(called));
    } else unpriced.push(markdown(item as string));
  }
  if (!priced) return undefined;
  const coins = say('coins.gp', { amount: String(Math.round(total * 100) / 100) });
  return toMarkdown(list([coins, ...unpriced], 'and'));
}
