// What the create page's preview needs to reach a form control (docs/site/create.md#editing-from-the-preview): a path on each
// part and line, which names the control that edits it. The detail page passes none, so its HTML carries no path.
import type { PartName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';

/** A part's path, and the path of each line or item inside it, by the label or index the part prints. */
export interface PartTarget {
  field?: string;
  item?: (key: string | number) => string | undefined;
}

export interface PreviewTarget {
  /** The path the name and type line edit. */
  header: string;
  /** The path the draft's focused control belongs to; its lines are marked. */
  active?: string;
  part: (part: PartName, props: object, index: number) => PartTarget | undefined;
}

/** The attributes that make a preview line a target: its path, a tab stop, and whether it is the one being edited. */
export const fieldAttrs = (target: PreviewTarget | undefined, path: string | undefined) =>
  target && path ? { 'data-field': path, tabIndex: 0, ...(target.active === path && { 'data-active': 'true' }) } : {};
