// A rules page's table view (docs/site/rules.md#rules-pages): a block's members as one table, a row each.
// Equipment reads as its labeled lines (cost, weight, capacity, vehicle statistics) and a
// description column; any other primitive as its rules text.

import type { Primitive } from '#lib/rules.ts';
import type { EquipmentStats } from '#rulesets/dnd-5e-2024/types.ts';
import { costText, equipmentLines, weightText } from '#site/rulesets/dnd-5e-2024/lib/equipment.ts';

/** What a table's rows are made from: a member, or a delineator naming the members after it. */
export type RulesTableMember = { primitive: Primitive; cross?: boolean; href?: string } | RulesTableDivider;

/** A delineator row: one cell across the table, naming the rows after it. */
export interface RulesTableDivider {
  divider: string;
  key: string;
}

export interface RulesTableRow {
  primitive: Primitive;
  /** A cross-listed primitive: its name links to its own page, and it has no other cells. */
  cross: boolean;
  /** Cell text by header, in markdown; missing where the member has no value. */
  cells: Map<string, string>;
  /** A variant of the primitive above it (an ammunition type, a book): named here, not anchored. */
  variant?: string;
  /** Where its name links, outside its rules page (a character's equipped item); such a row isn't anchored. */
  href?: string;
}

export interface RulesTableData {
  headers: string[];
  rows: (RulesTableRow | RulesTableDivider)[];
}

const NAME = 'Name';
const DESCRIPTION = 'Description';
const RULE = 'Rule';
/** Columns of sentences, which wrap; the rest hold short values. */
const PROSE = ['Utilize', 'Craft', 'Variants', DESCRIPTION, RULE];

/** Column order for equipment: statistics first, then weight and cost, the description last. */
const LABEL_ORDER = ['Carrying Capacity', 'Speed', 'Crew', 'Passengers', 'Cargo', 'AC', 'HP', 'Damage Threshold', 'Weight', 'Cost'];

/** The table of a block's members: the name column, then each label any member has, in order. */
export function rulesTable(members: RulesTableMember[]): RulesTableData {
  const rows = members.flatMap((member): (RulesTableRow | RulesTableDivider)[] => {
    if ('divider' in member) return [member];
    const { primitive, cross = false, href } = member;
    const cells = new Map<string, string>();
    const text = primitive.stats.text;
    if (cross) return [{ primitive, cross, cells }];
    if (primitive.type === 'equipment') {
      for (const line of equipmentLines(primitive.stats as unknown as EquipmentStats)) cells.set(line.label, line.value);
      if (typeof text === 'string') cells.set(DESCRIPTION, text);
    } else if (typeof text === 'string') {
      cells.set(RULE, text);
    }
    const stats = primitive.stats as unknown as EquipmentStats;
    // An item's variants (the SRD's Ammunition table) are rows under it; a tool's are in its Variants column.
    const variants = primitive.type === 'equipment' && !stats.tool ? (stats.variants ?? []) : [];
    return [
      { primitive, cross, cells, ...(href !== undefined && { href }) },
      ...variants.map((variant): RulesTableRow => {
        const detail = [variant.amount !== undefined ? `${variant.amount}` : undefined, variant.storage].filter(Boolean).join(', ');
        return {
          primitive,
          cross,
          variant: variant.name,
          cells: new Map([
            ...(variant.weight !== undefined ? [['Weight', weightText(variant.weight)] as const] : []),
            ...(variant.cost ? [['Cost', costText(variant.cost)] as const] : []),
            ...(detail ? [[DESCRIPTION, detail] as const] : []),
          ]),
        };
      }),
    ];
  });
  const seen = new Set(rows.flatMap((row) => ('divider' in row ? [] : [...row.cells.keys()])));
  const known = LABEL_ORDER.filter((label) => seen.has(label));
  const extra = [...seen].filter((label) => !LABEL_ORDER.includes(label) && !PROSE.includes(label));
  const tail = [...PROSE.filter((label) => label !== DESCRIPTION && label !== RULE && seen.has(label)), DESCRIPTION, RULE].filter((label) => seen.has(label));
  return { headers: [NAME, ...extra, ...known, ...tail], rows };
}

/** A table's member rows, without its delineators. */
export const memberRows = (table: RulesTableData): RulesTableRow[] => table.rows.filter((row): row is RulesTableRow => !('divider' in row));

/** Whether a column holds sentences, which wrap, rather than short values. */
export const isProseColumn = (header: string): boolean => PROSE.includes(header);
