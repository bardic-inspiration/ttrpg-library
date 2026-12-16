// Display lines for a variant-rule's hero glance strip and print/capture summary (P3: one source per fact).

import type { VariantRuleStats } from '#rulesets/dnd-5e-2024/types.ts';
import type { PropertyLine } from '#site/lib/entries/template.ts';
import { escapeMarkdown, link, name, toMarkdown, withNote } from './wording.ts';

export function variantRuleLines(
  stats: VariantRuleStats,
  requires?: { ref: string; note?: string }[],
): PropertyLine[] {
  const lines: PropertyLine[] = [
    { label: 'Relationship', value: name('variantRuleMode', stats.mode) },
    { label: 'Domain', value: name('variantRuleDomain', stats.domain) },
  ];
  if (stats.complexity !== undefined) {
    lines.push({ label: 'Complexity', value: name('variantRuleComplexity', stats.complexity) });
  }
  if (stats.affects?.length) {
    const value = stats.affects
      .map((item) => (typeof item === 'string' ? escapeMarkdown(item) : toMarkdown(withNote(link(item.ref), item.note))))
      .join(', ');
    lines.push({ label: 'Affects Core Rules', value, markdown: true });
  }
  if (requires?.length) {
    const value = requires.map((req) => toMarkdown(withNote(link(req.ref), req.note))).join(', ');
    lines.push({ label: 'Requires', value, markdown: true });
  }
  return lines;
}
