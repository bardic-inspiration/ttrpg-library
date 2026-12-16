// Equipment's rules (docs/rulesets/dnd-5e-2024.md#equipment): its description, its variants as a table, then
// its stats as labeled lines in SRD 5.2 form. Shared by equipment's section on its
// category page and the card of custom equipment.
import type { EquipmentStats } from '#rulesets/dnd-5e-2024/types.ts';
import { equipmentLines, variantsTable } from '#site/rulesets/dnd-5e-2024/lib/equipment.ts';
import { escapeMarkdown, renderMarkdown, type TextRefs } from '#site/lib/entries/markdown.ts';
import Facts from '#site/components/shared/Facts.tsx';
import RulesTextBody from '#site/components/templates/parts/RulesTextBody.tsx';

interface Props {
  stats: EquipmentStats;
  refs?: TextRefs;
}

// The variants table renders as a pipe table, so it takes the site's one table style.
const cell = (text: string) => escapeMarkdown(text).replace(/\|/g, '\\|');

export default function EquipmentBody({ stats, refs }: Props) {
  const table = variantsTable(stats);
  const tableMarkdown =
    table &&
    [
      `| ${table.headers.join(' | ')} |`,
      `|${table.headers.map(() => '---').join('|')}|`,
      ...table.rows.map((row) => `| ${row.map(cell).join(' | ')} |`),
    ].join('\n');
  return (
    <div class="equipment-body flow">
      {stats.text && <RulesTextBody text={stats.text} refs={refs} />}
      {tableMarkdown && <div dangerouslySetInnerHTML={{ __html: renderMarkdown(tableMarkdown, refs) }} />}
      <Facts lines={equipmentLines(stats, stats.group === 'shields')} refs={refs} dice />
    </div>
  );
}
