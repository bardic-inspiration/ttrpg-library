// Text for dnd-5e-2024 tools and adventuring gear on their rules pages (docs/site/rules.md#rules-pages "List
// view"): a row's facts line (a tool's ability, then weight and cost) and a preview's description,
// variants, and labeled lines.

import type { Primitive } from '#lib/rules.ts';
import type { EquipmentStats } from '#rulesets/dnd-5e-2024/types.ts';
import { equipmentLines, variantsTable } from './equipment.ts';
import { escapeHtml, escapeMarkdown, renderMarkdown, type TextRefs } from '#site/lib/entries/markdown.ts';
import type { RulesContext } from '#site/lib/rules/data.ts';
import type { PreviewListItem } from '#site/lib/rules/list.ts';

/** The labels a row's summary draws from an equipment's lines, in order. */
const ROW_LABELS = ['Ability', 'Weight', 'Cost'];

/** The list items for equipment that isn't a weapon. */
export function gearListItems(ctx: RulesContext, primitives: Primitive[]): PreviewListItem[] {
  const refs: TextRefs = { names: ctx.names, ruleset: ctx.data.ruleset, paths: ctx.paths };
  return primitives.map((primitive) => {
    const stats = primitive.stats as unknown as EquipmentStats;
    const lines = equipmentLines(stats, stats.group === 'shields');
    const summary = ROW_LABELS.flatMap((label) => lines.find((line) => line.label === label)?.value ?? []).join(' · ');
    const table = variantsTable(stats);
    const cell = (text: string) => escapeMarkdown(text).replace(/\|/g, '\\|');
    const tableMarkdown =
      table &&
      [`| ${table.headers.join(' | ')} |`, `|${table.headers.map(() => '---').join('|')}|`, ...table.rows.map((row) => `| ${row.map(cell).join(' | ')} |`)].join('\n');
    const facts = lines.map((line) => `***${line.label}.*** ${line.markdown ? line.value : escapeMarkdown(line.value)}`).join('  \n');
    return {
      id: primitive.id,
      name: primitive.name,
      summary,
      summaryHtml: escapeHtml(summary),
      includes: [],
      bodyHtml: [stats.text, tableMarkdown, facts].filter((text): text is string => Boolean(text)).map((text) => renderMarkdown(text, refs)),
    };
  });
}
