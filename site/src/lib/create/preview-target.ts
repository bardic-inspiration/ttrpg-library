// The paths a stat block's lines carry so two versions can be matched line by line (docs/site/create.md#fork-and-compare). The
// detail page passes none, so its HTML carries no path.
import type { PartName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';

/** A part's path, and the path of each line or item inside it, by the label or index the part prints. */
export interface PartTarget {
  field?: string;
  item?: (key: string | number) => string | undefined;
}

export interface PreviewTarget {
  /** The path of the name and type line. */
  header: string;
  part: (part: PartName, props: object, index: number) => PartTarget | undefined;
}

/** The attribute that marks a line with its path. */
export const fieldAttrs = (target: PreviewTarget | undefined, path: string | undefined) => (target && path ? { 'data-field': path } : {});
