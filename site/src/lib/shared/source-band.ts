// What the source band says (docs/site/components.md#component-reference "Source band"): whose an entry is,
// from the sidebar's source it counts under (docs/site/shell.md#contents-sidebar), and where that source's
// page is.

import { sourcePath, type SourceItem } from '../shell/sidebar.ts';

export interface SourceBandData {
  official: boolean;
  /** The source's name: "SRD 5.2", or "Uncollected homebrew". */
  name: string;
  /** The publisher for official content, else the author. */
  author: string;
  /** The source's page, a path under the site base. */
  path: string;
}

export const sourceBand = (ruleset: string, source: SourceItem): SourceBandData => ({
  official: source.official,
  name: source.name,
  author: source.author,
  path: sourcePath(ruleset, source.slug),
});
