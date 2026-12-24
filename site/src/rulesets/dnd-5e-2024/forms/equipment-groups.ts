// Which equipment is a tool, for the forms' picks of one. An SRD record carries the top group it sits in; a library entry, its leaf group.
import groups from '#rulesets/dnd-5e-2024/rules/equipment-groups.json' with { type: 'json' };

export interface EquipmentRecord {
  type: string;
  id: string;
  name: string;
  /** The rules data's top group: `tools`. */
  root?: string;
  /** A library entry's facets by path (`stats.group`), as the library's index keeps them. */
  facets?: Record<string, unknown>;
}

const parents = new Map((groups as { id: string; parent?: string }[]).map((group) => [group.id, group.parent]));

/** Whether an equipment id names a group, such as `artisans-tools`, rather than one piece. */
export const isGroup = (id: string): boolean => parents.has(id);

/** The top group a group sits in. */
function rootOf(id: string): string {
  let at = id;
  for (let up = parents.get(at); up !== undefined; up = parents.get(at)) at = up;
  return at;
}

export const isTool = (record: EquipmentRecord): boolean =>
  record.root === 'tools' || (typeof record.facets?.['stats.group'] === 'string' && rootOf(record.facets['stats.group']) === 'tools');
