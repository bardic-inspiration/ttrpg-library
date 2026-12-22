// The cases and page selectors the create forms' /evaluate scripts share (capture.ts, measure-items.ts), kept apart from the
// browser so they can be tested: every type whose registry entry has a `form`, blank and opened from one set-1 entry, and the
// lines a page form's sheet prints, which the line-to-control measure reads.
export const RULESET = 'dnd-5e-2024';

/** A printed line of a page form's sheet: the button that opens its editor card. */
export const SHEET_LINE = '.page-form__sheet .page-line > .page-line__trigger';
/** The editor card a line opens, as a popover on a desktop and in a bottom dialog on a phone. */
export const cardOf = (path: string): string => `[data-card-body="${path.replace(/["\\]/g, '\\$&')}"]`;

/** A capture case: a create page, blank (`id` undefined) or opened from a library entry. */
export interface CreateCase {
  type: string;
  id?: string;
}

export interface CaseSet {
  ids: Readonly<Record<string, readonly string[]>>;
}

type Registry = Record<string, { types: Record<string, { form?: unknown }> }>;

/** The types of `ruleset` whose registry entry has a `form`, in the registry's order. */
export function formTypes(registry: Registry, ruleset = RULESET): string[] {
  return Object.entries(registry[ruleset]?.types ?? {})
    .filter(([, config]) => typeof config.form === 'string')
    .map(([type]) => type);
}

/**
 * Every type with a form, blank and from its first entry in the set, then `extra` cases, each case once. A type the set
 * lists no entry for is captured blank only.
 */
export function createCases(types: readonly string[], set: CaseSet, extra: readonly CreateCase[] = []): CreateCase[] {
  const cases: CreateCase[] = types.flatMap((type) => {
    const first = set.ids[type]?.[0];
    return [{ type }, ...(first ? [{ type, id: first }] : [])];
  });
  const key = (c: CreateCase) => `${c.type}/${c.id ?? ''}`;
  const seen = new Set(cases.map(key));
  for (const c of extra) {
    if (seen.has(key(c))) continue;
    seen.add(key(c));
    cases.push(c);
  }
  return cases;
}

/**
 * A case's create page, under the served site's root URL: the path the site's `createPath` builds, written here because
 * scripts don't import the site (a test holds the two equal).
 */
export const caseUrl = (root: string, c: CreateCase, ruleset = RULESET): string =>
  `${root}${ruleset}/create/${c.type}/${c.id === undefined ? '' : `?from=${encodeURIComponent(c.id)}`}`;

/** A case's name in a capture's file name: `spell-blank`, `class-wizard`. */
export const caseName = (c: CreateCase): string => `${c.type}-${c.id ?? 'blank'}`;

/** What one line's measure saw: its card opened, and one Tab from the line put focus on a control inside the card. */
export interface LineVisit {
  path: string;
  opened: boolean;
  reached: boolean;
}

export interface LineReach {
  lines: number;
  opened: number;
  reached: number;
  /** The lines whose card didn't open, or whose control a Tab didn't reach, as `<type>/<id>#<path>`, at most 40. */
  missed: string[];
}

/** Sums the line visits of each case into the line-to-control measure. */
export function lineReach(visits: readonly { case: CreateCase; visits: readonly LineVisit[] }[]): LineReach {
  const all = visits.flatMap((v) => v.visits.map((visit) => ({ name: `${v.case.type}/${v.case.id ?? 'blank'}`, visit })));
  return {
    lines: all.length,
    opened: all.filter((a) => a.visit.opened).length,
    reached: all.filter((a) => a.visit.reached).length,
    missed: all.filter((a) => !a.visit.reached).map((a) => `${a.name}#${a.visit.path}`).slice(0, 40),
  };
}

/** The mean, smallest, and largest of a list of numbers, rounded as the measure prints them; `undefined` for none. */
export function spread(values: readonly number[], digits = 0): { mean: number; min: number; max: number } | undefined {
  if (values.length === 0) return undefined;
  const round = (n: number) => +n.toFixed(digits);
  return { mean: round(values.reduce((a, b) => a + b, 0) / values.length), min: round(Math.min(...values)), max: round(Math.max(...values)) };
}
