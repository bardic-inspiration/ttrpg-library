// Renaming a class's option list or table column renames it wherever the draft names it (docs/site/create.md#the-class-form):
// a `options` grant names a list and may count from a column, and an option's cost may be counted in a column.
import type { ClassStats } from '#rulesets/dnd-5e-2024/types.ts';
import { costText } from '#site/components/create/page/OptionCostField.tsx';
import type { ClassFeatureDraft } from './class-feature.ts';
import type { ClassOptionDraft } from './class-option.ts';
import type { Draft } from './types.ts';

export type NamedKind = 'list' | 'column';

type Obj = Record<string, unknown>;

/** `now` with `to` in every `options` grant where `was` names `from`. The two have the same shape. */
function renameGrants<T>(now: T, was: unknown, kind: NamedKind, from: string, to: string): T {
  if (Array.isArray(now)) return now.map((item, i) => renameGrants(item, (was as unknown[] | undefined)?.[i], kind, from, to)) as unknown as T;
  if (typeof now !== 'object' || now === null) return now;
  const before = (was ?? {}) as Obj;
  const out = Object.fromEntries(Object.entries(now).map(([key, value]) => [key, renameGrants(value, before[key], kind, from, to)])) as Obj;
  if (out.kind === 'options' && before[kind] === from) out[kind] = to;
  return out as T;
}

/** A cost counted in column `from`, counted in `to`. A column left unnamed can't be counted in, so its cost stays. */
function renameCost(option: ClassOptionDraft, was: ClassOptionDraft | undefined, from: string, to: string): ClassOptionDraft {
  const cost = was?.stats.cost;
  const count = Number(/^\d+/.exec(cost ?? '')?.[0]);
  if (!from || !to || cost !== costText(count, from)) return option;
  return { ...option, stats: { ...option.stats, cost: costText(count, to) } };
}

/**
 * `draft` with every mention of the list or column `from` renamed to `to`. `was` is the draft as it stood when `from` was its
 * name, so a name typed letter by letter renames only what named it then, not what another name it passes through does.
 */
export function renameNamed(draft: Draft, was: Draft, kind: NamedKind, from: string, to: string): Draft {
  const stats = draft.stats as ClassStats;
  const components = draft.components ?? {};
  const before = was.components ?? {};
  const features = (components['class-feature'] ?? []) as ClassFeatureDraft[];
  const options = (components['class-option'] ?? []) as ClassOptionDraft[];
  return {
    ...draft,
    stats: stats.grants ? { ...stats, grants: renameGrants(stats.grants, (was.stats as ClassStats).grants, kind, from, to) } : stats,
    components: {
      ...components,
      'class-feature': renameGrants(features, before['class-feature'], kind, from, to),
      'class-option': kind === 'column' ? options.map((option, i) => renameCost(option, before['class-option']?.[i] as ClassOptionDraft, from, to)) : options,
    },
  };
}
