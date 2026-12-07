// Which pages `npm run snapshots` captures (docs/styling.md#refinement-workflow), read from the built
// library.json: the home page (the first entry's ruleset's Library), the style guide, key type list
// pages (class and spell), list-layout rules pages (such as Conditions), and the first detail page
// of each type that has an entry, each at the phone, tablet, and desktop widths a UI PR shows
// (docs/workflow.md#ui-screenshots). Also the rules for the output folder's label.

import { detailPath, firstOfEachType, type IndexRecord } from '../a11y/index.ts';

export interface SnapshotPage {
  /** File name stem; `.png` is appended. */
  file: string;
  /** Path under the site base. */
  path: string;
}

export interface SnapshotRulesPage {
  ruleset: string;
  id: string;
  layout?: 'sections' | 'list';
}

const LIST_TYPES = ['class', 'spell'] as const;

/** Viewport widths in CSS px: phone, tablet, desktop. */
export const SNAPSHOT_WIDTHS = [390, 820, 1440] as const;

/** The PNG file name for one page at one width, such as `home-390.png`. */
export function snapshotFile(page: SnapshotPage, width: number): string {
  return `${page.file}-${width}.png`;
}

export function snapshotPages(records: IndexRecord[], rulesPages?: SnapshotRulesPage[]): SnapshotPage[] {
  const rulesets = [...new Set(records.map((r) => r.ruleset))];
  const listPages: SnapshotPage[] = [];
  for (const ruleset of rulesets) {
    for (const type of LIST_TYPES) {
      if (records.some((r) => r.ruleset === ruleset && r.type === type)) {
        listPages.push({ file: `${ruleset}-${type}-list`, path: `${ruleset}/${type}/` });
      }
    }
  }
  const rulesListPages: SnapshotPage[] = [];
  if (rulesPages !== undefined) {
    for (const page of rulesPages) {
      if (rulesets.includes(page.ruleset) && (page.layout === 'list' || page.id === 'conditions')) {
        rulesListPages.push({ file: `${page.ruleset}-${page.id}`, path: `${page.ruleset}/rules/${page.id}/` });
      }
    }
  } else if (rulesets.includes('dnd-5e-2024')) {
    rulesListPages.push({ file: 'dnd-5e-2024-conditions', path: 'dnd-5e-2024/rules/conditions/' });
  }
  return [
    { file: 'home', path: records[0] ? `${records[0].ruleset}/` : '' },
    { file: 'styleguide', path: 'styleguide/' },
    ...listPages,
    ...rulesListPages,
    ...firstOfEachType(records).map((r) => ({ file: `${r.ruleset}-${r.type}`, path: detailPath(r) })),
  ];
}

/** A label is one plain folder name under `snapshots/`: no separators, not hidden. */
export function isValidLabel(label: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(label);
}

/** The label used when none is given: the UTC time, such as `2026-11-01T09-05-03Z`. */
export function defaultLabel(now: Date = new Date()): string {
  return now.toISOString().replace(/\.\d+Z$/, 'Z').replaceAll(':', '-');
}
