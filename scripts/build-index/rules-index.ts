// The rules index builder (docs/site.md#index-build): emits one record per primitive, group, and
// titled prose section on a ruleset's rules pages, with its anchor id, page id, page title,
// display title, and rendered rules text as HTML without its link lists.

import {
  anchorId,
  byName,
  ruleKey,
  rulePaths,
  sortMembers,
  type GroupTree,
  type Primitive,
  type ProseSection,
  type RulesData,
  type RulesGroup,
} from '../../lib/rules.ts';
import { SITE_BASE } from '../../lib/site.ts';
import { titleCase } from '../../lib/wording/grammar.ts';
import type { ConditionStats, EquipmentStats } from '../../rulesets/dnd-5e-2024/types.ts';
import type { RulesetModule } from '../../rulesets/module.ts';
import { sectionId } from '../../site/src/lib/accordion.ts';
import { conditionIntro } from '../../site/src/lib/condition.ts';
import { equipmentLines, variantsTable } from '../../site/src/lib/equipment.ts';
import { genericLines } from '../../site/src/lib/generic.ts';
import { escapeMarkdown, parseRulePath, renderInlineMarkdown, renderMarkdown, type TextRefs } from '../../site/src/lib/markdown.ts';
import type { PropertyLine } from '../../site/src/lib/template.ts';
import type { Registry } from './index.ts';

/** One entry in `data/<ruleset>/rules.json`. */
export interface RulesIndexItem {
  /** The section's anchor id on its rules page (`<type>-<id>` or `section-<slug>`). */
  id: string;
  /** The rules page id (e.g. `glossary`, `conditions`). */
  page: string;
  /** The rules page's title (e.g. `Glossary`, `Conditions`). */
  pageTitle: string;
  /** The section's display title (e.g. `Grappled`, `Attack [Action]`). */
  title: string;
  /** The rules text as HTML markup, without link lists. */
  html: string;
}

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

const textOnly = (primitive: Primitive): boolean =>
  typeof primitive.stats.text === 'string' && Object.keys(primitive.stats).every((k) => k === 'text' || k === 'tag');

const primitiveTitle = (primitive: Primitive): string => {
  const tag = primitive.stats.tag;
  return textOnly(primitive) && typeof tag === 'string' ? `${primitive.name} [${titleCase(tag)}]` : primitive.name;
};

function renderPropertyList(lines: PropertyLine[], refs: TextRefs): string {
  if (lines.length === 0) return '';
  const items = lines
    .map((line) => `<dt>${escapeHtml(line.label)}</dt><dd>${line.markdown ? renderInlineMarkdown(line.value, refs) : escapeHtml(line.value)}</dd>`)
    .join('');
  return `<dl class="property-list">${items}</dl>`;
}

function renderRulesText(text: string, refs: TextRefs, label?: string): string {
  const html = renderMarkdown(label ? `***${escapeMarkdown(label)}.*** ${text}` : text, refs);
  return `<div class="rules-text">${html}</div>`;
}

function renderCondition(primitive: Primitive, refs: TextRefs): string {
  const stats = primitive.stats as unknown as ConditionStats;
  const intro = `<p>${escapeHtml(conditionIntro(primitive.name, stats))}</p>`;
  const effects = stats.effects.map((effect) => renderRulesText(effect.text, refs, effect.name)).join('');
  return `<div class="condition-effects">${intro}${effects}</div>`;
}

function renderEquipment(primitive: Primitive, refs: TextRefs): string {
  const stats = primitive.stats as unknown as EquipmentStats;
  const parts: string[] = [];
  if (stats.text) parts.push(renderRulesText(stats.text, refs));
  const table = variantsTable(stats);
  if (table) {
    const cell = (text: string) => escapeMarkdown(text).replace(/\|/g, '\\|');
    const md = [
      `| ${table.headers.join(' | ')} |`,
      `|${table.headers.map(() => '---').join('|')}|`,
      ...table.rows.map((row) => `| ${row.map(cell).join(' | ')} |`),
    ].join('\n');
    parts.push(`<div>${renderMarkdown(md, refs)}</div>`);
  }
  const lines = renderPropertyList(equipmentLines(stats, stats.group === 'shields'), refs);
  if (lines) parts.push(lines);
  return `<div class="equipment-body">${parts.join('')}</div>`;
}

function renderPrimitive(
  primitive: Primitive,
  data: RulesData,
  template: string | undefined,
  names: Map<string, string>,
  refs: TextRefs,
): string {
  if (template === 'condition-card') return renderCondition(primitive, refs);
  if (template === 'equipment-card') return renderEquipment(primitive, refs);
  if (textOnly(primitive)) return renderRulesText(primitive.stats.text as string, refs);
  const skip = data.groups.has(primitive.type) ? ['group'] : [];
  return renderPropertyList(genericLines(primitive.stats, names, '', skip), refs);
}

function renderGroup(group: RulesGroup, tree: GroupTree, data: RulesData, paths: Map<string, string>, refs: TextRefs, base: string): string {
  const parts: string[] = [];
  if (group.text) parts.push(`<div class="rule-group__text">${renderMarkdown(group.text, refs)}</div>`);
  if (group.union) {
    const primitives = data.primitives.filter((p) => p.type === tree.type);
    const members = tree.allMembers(group.id, primitives);
    if (members.length > 0) {
      const items = members
        .map((p) => {
          const path = paths.get(ruleKey(p)) ?? '';
          const rule = parseRulePath(path);
          const attrs = rule ? ` data-rule-page="${escapeHtml(rule.page)}" data-rule-id="${escapeHtml(rule.id)}"` : '';
          return `<li><a href="${escapeHtml(`${base}${path.replace(/^\//, '')}`)}"${attrs}>${escapeHtml(p.name)}</a></li>`;
        })
        .join('');
      parts.push(`<ul class="rule-group__union">${items}</ul>`);
    }
  }
  return parts.join('');
}

function renderProse(section: Omit<ProseSection, 'title'> & { title?: string }, refs: TextRefs, level: number): string {
  const parts: string[] = [];
  if (section.text) parts.push(`<div>${renderMarkdown(section.text, refs)}</div>`);
  const tag = `h${Math.min(level, 6)}`;
  for (const inner of section.sections ?? []) {
    const innerHtml = renderProse(inner, refs, level + 1);
    parts.push(`<section class="rule-prose"><${tag}>${escapeHtml(inner.title)}</${tag}>${innerHtml}</section>`);
  }
  return parts.join('');
}

/**
 * Builds the rules index for one ruleset: every primitive, group, and titled top-level prose
 * section across its rules pages, in page and section order, without link lists.
 */
export function buildRulesIndex(
  data: RulesData,
  registry: Registry,
  names: Map<string, string>,
  paths: Map<string, string>,
  module?: RulesetModule,
  base: string = SITE_BASE,
): RulesIndexItem[] {
  const items: RulesIndexItem[] = [];
  const refs: TextRefs = { names, ruleset: data.ruleset, paths, base };
  const types = registry[data.ruleset]?.types ?? {};
  const derive = (p: { type: string; stats: unknown }) => module?.derive(p.type, p.stats, data) ?? {};
  const ownPaths = rulePaths(data);

  const pushGroup = (tree: GroupTree, id: string, pageId: string, pageTitle: string) => {
    const group = tree.byId.get(id);
    if (!group) return;
    const key = ruleKey({ type: tree.type, id });
    items.push({
      id: anchorId(key),
      page: pageId,
      pageTitle,
      title: group.name,
      html: renderGroup(group, tree, data, ownPaths, refs, base),
    });
    const primitives = data.primitives.filter((p) => p.type === tree.type);
    if (tree.isLeaf(id)) {
      for (const primitive of sortMembers(group, tree.membersOf(id, primitives), derive)) {
        const pKey = ruleKey(primitive);
        items.push({
          id: anchorId(pKey),
          page: pageId,
          pageTitle,
          title: primitiveTitle(primitive),
          html: renderPrimitive(primitive, data, types[primitive.type]?.template, names, refs),
        });
      }
    }
    for (const child of tree.children(id)) pushGroup(tree, child.id, pageId, pageTitle);
  };

  for (const page of data.pages) {
    for (const block of page.blocks) {
      if (block.kind === 'prose') {
        if (!block.title) continue;
        items.push({
          id: sectionId(block.title),
          page: page.id,
          pageTitle: page.title,
          title: block.title,
          html: renderProse(block, refs, 3),
        });
      } else if (block.kind === 'primitives') {
        const primitives = data.primitives.filter((p) => p.type === block.type).sort(byName);
        for (const primitive of primitives) {
          const key = ruleKey(primitive);
          items.push({
            id: anchorId(key),
            page: page.id,
            pageTitle: page.title,
            title: primitiveTitle(primitive),
            html: renderPrimitive(primitive, data, types[primitive.type]?.template, names, refs),
          });
        }
      } else {
        const slash = block.group.indexOf('/');
        const tree = data.groups.get(block.group.slice(0, slash));
        if (tree) pushGroup(tree, block.group.slice(slash + 1), page.id, page.title);
      }
    }
  }

  return items;
}
