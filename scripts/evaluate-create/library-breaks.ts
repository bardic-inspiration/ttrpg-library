// A test aid for the create forms' /evaluate rounds, lens B: how often each rule a script can test is broken by the library's own
// entries, SRD and homebrew apart (`npx tsx scripts/evaluate-create/library-breaks.ts [rule …]` prints them). An SRD equipment or
// condition is a rules primitive, so those count as the SRD's entries of their type.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIBRARY_BREAKS, type Library, type LibraryEntry } from './rule-breaks.ts';

const RULESET = 'dnd-5e-2024';
const readAll = (dir: string): LibraryEntry[] =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((d) =>
        readdirSync(join(dir, d.name)).filter((f) => f.endsWith('.json')).map((f): LibraryEntry => {
          const e = JSON.parse(readFileSync(join(dir, d.name, f), 'utf8')) as LibraryEntry;
          return { ...e, type: d.name, id: e.id ?? f.replace(/\.json$/, '') };
        }),
      )
    : [];

export interface LoadedLibrary extends Library {
  entries: LibraryEntry[];
}
export function loadLibraryFiles(root = process.cwd()): LoadedLibrary {
  const entries = readAll(join(root, 'content', RULESET));
  const primitives = readAll(join(root, 'rulesets', RULESET, 'rules')).map((e) => ({ ...e, author: 'publisher' }));
  const all = [...primitives, ...entries];
  const map = new Map(all.map((e) => [`${e.type}/${e.id}`, e]));
  const parents = new Map((JSON.parse(readFileSync(join(root, 'rulesets', RULESET, 'rules/equipment-groups.json'), 'utf8')) as { id: string; parent?: string }[]).map((g) => [g.id, g.parent]));
  const groupsOf = (group: string): string[] => {
    const out: string[] = [];
    for (let at: string | undefined = parents.has(group) ? group : undefined; at !== undefined; at = parents.get(at)) out.push(at);
    return out;
  };
  return { entries: all, get: (key) => map.get(key), groupsOf };
}

export interface BreakCount {
  /** The type's entries, those the rule applies to, and those that break it. */
  total: number;
  applies: number;
  breaks: number;
  /** The breaks as a share of the type's entries. */
  pct: number;
  /** The breaks as a share of the entries the rule applies to. */
  pctOfApplies: number;
  examples: string[];
}
const pct = (n: number, d: number) => (d === 0 ? 0 : Math.round((n / d) * 1000) / 10);

export function countBreaks(rule: string, library: LoadedLibrary, srd: boolean): BreakCount {
  const { type, breaks } = LIBRARY_BREAKS[rule]!;
  const entries = library.entries.filter((e) => e.type === type && (e.author === 'publisher') === srd);
  const verdicts = entries.map((e) => ({ e, v: breaks(e, library) }));
  const applying = verdicts.filter(({ v }) => v !== undefined);
  const broken = applying.filter(({ v }) => v !== false);
  return {
    total: entries.length,
    applies: applying.length,
    breaks: broken.length,
    pct: pct(broken.length, entries.length),
    pctOfApplies: pct(broken.length, applying.length),
    examples: broken.slice(0, 8).map(({ e, v }) => `${e.id}: ${v}`),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const library = loadLibraryFiles();
  const wanted = process.argv.slice(2);
  for (const rule of wanted.length ? wanted : Object.keys(LIBRARY_BREAKS)) {
    const [srd, own] = [countBreaks(rule, library, true), countBreaks(rule, library, false)];
    console.log(`${rule} | SRD ${srd.breaks}/${srd.applies} of ${srd.total} (${srd.pct}%) | homebrew ${own.breaks}/${own.applies} of ${own.total}`);
    if (wanted.length) for (const x of [...srd.examples, ...own.examples.map((o) => `(homebrew) ${o}`)]) console.log(`    ${x}`);
    else if (srd.examples.length) console.log(`    ${srd.examples.slice(0, 3).join(' | ').slice(0, 330)}`);
  }
}
