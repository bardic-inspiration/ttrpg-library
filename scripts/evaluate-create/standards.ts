// Lens C's results (issue #925), not an npm script: `npx tsx scripts/evaluate-create/standards.ts` checks the census (`census.ts`)
// against the controls the forms' source mounts (`controls.ts`), counts how many places follow their kind's standard, lists the words
// of the forms' buttons and placeholders, and writes it all to RESULTS with the behavior table (`behaviour.ts`) from BEHAVIOUR and the
// census's checks (`census-checks.ts`) from CHECKS.
// The round's judgments in that file (`judged`: scores, contract, findings, goals) stay as they are.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CENSUS, describe, FORMS, NOT_PLACES, STANDARDS, type CensusRow, type Kind } from './census.ts';
import { createFiles, createPlaces, type Place } from './controls.ts';

/** A place as a row's `at` names it: `<file>/<component>|<control>|<label>`. */
export const placeKey = (place: Place): string => `${basename(place.file, '.tsx')}/${place.within}|${place.control}|${place.label}`;

/** A row's prefix with no `|` names a component, whole. */
const covers = (prefix: string, key: string): boolean => key.startsWith(prefix) && (prefix.includes('|') || prefix.endsWith('/') || key[prefix.length] === '|');

/** The controls no census row covers, and the rows' sources that match no control: both empty when the census is whole. */
export function coverage(places: readonly Place[], rows: readonly CensusRow[] = CENSUS): { uncovered: string[]; unmatched: string[] } {
  const keys = places.map(placeKey);
  const prefixes = [...rows.flatMap((r) => r.at), ...NOT_PLACES];
  return {
    uncovered: places.filter((_, i) => !prefixes.some((prefix) => covers(prefix, keys[i]!))).map((place) => `${placeKey(place)} (line ${place.line})`),
    unmatched: [...new Set(prefixes)].filter((prefix) => !keys.some((key) => covers(prefix, key))),
  };
}

const pct = (n: number, d: number): number => (d === 0 ? 100 : Math.round((n / d) * 1000) / 10);

/** Places counted once per row and once per form: the share that follows the standard, and the share that needs no change. */
export function tally(rows: readonly CensusRow[]) {
  const count = (list: readonly CensusRow[], by: (r: CensusRow) => number) => list.reduce((sum, r) => sum + by(r), 0);
  const share = (by: (r: CensusRow) => number) => {
    const total = count(rows, by);
    const [follows, keep, change] = (['follows', 'keep', 'change'] as const).map((verdict) => count(rows.filter((r) => r.verdict === verdict), by)) as [number, number, number];
    // The plan's count: approved exceptions left out, and every other place either follows or doesn't.
    const approved = count(rows.filter((r) => r.approved), by);
    return { places: total, follows, keep, change, approved, followsPct: pct(follows, total), settledPct: pct(follows + keep, total), planPct: pct(follows, total - approved) };
  };
  return { places: share(() => 1), formPlaces: share((r) => r.forms.length) };
}

/**
 * The same share over the source's controls, where a row that holds a dozen numbers counts a dozen times. A control takes the row that
 * names it most closely; one shared by several rows changes if any of them does.
 */
export function controlTally(places: readonly Place[], rows: readonly CensusRow[] = CENSUS) {
  const verdicts = places.flatMap((place) => {
    const key = placeKey(place);
    if (NOT_PLACES.some((prefix) => covers(prefix, key))) return [];
    const matches = rows.flatMap((r) => r.at.filter((prefix) => covers(prefix, key)).map((prefix) => ({ length: prefix.length, verdict: r.verdict })));
    const closest = matches.filter((m) => m.length === Math.max(...matches.map((each) => each.length))).map((m) => m.verdict);
    return closest.length === 0 ? [] : [closest.includes('change') ? 'change' : closest.includes('keep') ? 'keep' : 'follows'];
  });
  const count = (verdict: string) => verdicts.filter((v) => v === verdict).length;
  return { controls: verdicts.length, follows: count('follows'), keep: count('keep'), change: count('change'), followsPct: pct(count('follows'), verdicts.length), settledPct: pct(count('follows') + count('keep'), verdicts.length) };
}

/** The words on the forms' removes, adds, and empty boxes, with how often the source writes each. */
function wordsOf(root: string, places: readonly Place[]) {
  const counts = (list: readonly string[]) => Object.fromEntries([...new Set(list)].sort().map((word) => [word, list.filter((each) => each === word).length]));
  const sources = createFiles(root).map((file) => readFileSync(join(root, 'site/src', file), 'utf8'));
  const button = /<Button\b[^]*?>\s*((?:Remove|Delete|Clear|Done|Close|Cancel|Apply|Insert|Take|Add|Dismiss)[a-z ]*)\s*<\/Button>/g;
  const props = (name: string) => places.flatMap((place) => place.props.filter((p) => p.startsWith(`${name}=`)).map((p) => p.slice(name.length + 1)));
  return {
    buttons: counts(sources.flatMap((text) => [...text.matchAll(button)].map((m) => m[1]!.trim()))),
    adds: counts(places.filter((place) => place.control === 'GhostAdd').map((place) => `+ ${place.label}`)),
    placeholders: counts(props('placeholder')),
  };
}

export function measure(root: string) {
  const places = createPlaces(root);
  const kinds = Object.keys(STANDARDS) as Kind[];
  return {
    sourceControls: places.length,
    coverage: coverage(places),
    totals: { ...tally(CENSUS), controls: controlTally(places) },
    byKind: Object.fromEntries(kinds.map((kind) => [kind, tally(CENSUS.filter((r) => r.kind === kind)).places])),
    byForm: Object.fromEntries(FORMS.map((form) => [form, tally(CENSUS.filter((r) => r.forms.includes(form))).places])),
    words: wordsOf(root, places),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = process.cwd();
  const file = process.env.RESULTS ?? join(root, 'tests/fixtures/create/standards-round-2.json');
  const behaviour = process.env.BEHAVIOUR ?? join(root, 'snapshots/evaluate/behaviour.json');
  const checks = process.env.CHECKS ?? join(root, 'snapshots/evaluate/census-checks.json');
  const kept = (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}) as Record<string, unknown>;
  const measured = measure(root);
  const results = {
    ...kept,
    measured,
    standards: STANDARDS,
    census: CENSUS.map((r) => ({ kind: r.kind, forms: r.forms, place: r.place, control: r.control, ...describe(r), verdict: r.verdict, ...(r.reason && { reason: r.reason }), ...(r.approved && { approved: r.approved }) })),
    ...(existsSync(behaviour) && { behaviour: JSON.parse(readFileSync(behaviour, 'utf8')) as unknown }),
    ...(existsSync(checks) && { checks: JSON.parse(readFileSync(checks, 'utf8')) as unknown }),
  };
  writeFileSync(file, `${JSON.stringify(results, null, 2)}\n`);
  console.log(JSON.stringify(measured, null, 1));
}
