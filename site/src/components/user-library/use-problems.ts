// The validator's problem counts for Your library's entries (docs/site/user-library.md#the-page): the create page's
// checks (docs/site/create.md#problems), run in the browser with the same `check.json` bundle, on each slot an action
// would send. Also the library's ids per type, which a new entry's id can't take. Undefined until loaded.
import { useEffect, useMemo, useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { contextFromBundle, type CheckBundle } from '#lib/check/bundle.ts';
import type { CheckContext } from '#lib/check/index.ts';
import type { Registry } from '#lib/registry.ts';
import type { RulesetModule } from '#rulesets/module.ts';
import { draftProblems } from '#site/lib/create/problems.ts';
import { fetchFresh } from '#site/lib/data/fetch-fresh.ts';
import { loadLibrary } from '#site/lib/data/library-view.ts';
import type { Slot, UserEntry } from '#site/lib/user-library/types.ts';

const rulesetModules = import.meta.glob<{ ruleset: RulesetModule }>('@library/rulesets/*/index.ts');
const moduleFor = (ruleset: string) => Object.entries(rulesetModules).find(([path]) => path.includes(`/${ruleset}/index.ts`))?.[1];

type LibraryRecord = { ruleset: string; type: string; id: string; name: string };

export interface Problems {
  /** How many problems the validator finds in `slot`, or undefined while the checks load. */
  count: (slot: Slot) => number | undefined;
  /** The ids the library holds for a ruleset's type. */
  libraryIds: (ruleset: string, type: string) => string[];
  /** Whether `library.json` has loaded, so an id it lacks isn't in this build. */
  libraryReady?: boolean;
}

export function useProblems(base: string, records: readonly UserEntry[], enabled = true): Problems {
  const rulesets = enabled ? [...new Set(records.map((r) => r.ruleset))].sort().join(',') : '';
  const [contexts, setContexts] = useState<Record<string, CheckContext>>({});
  const [library, setLibrary] = useState<LibraryRecord[]>([]);
  const [libraryReady, setLibraryReady] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    loadLibrary(base)
      .then((rows) => {
        setLibrary(rows as LibraryRecord[]);
        setLibraryReady(true);
      })
      .catch(() => {});
  }, [base, enabled]);
  useEffect(() => {
    for (const ruleset of rulesets.split(',').filter(Boolean)) {
      if (contexts[ruleset]) continue;
      const load = moduleFor(ruleset);
      if (!load) continue;
      Promise.all([load(), fetchFresh(`${base}data/${ruleset}/check.json`).then((r) => (r.ok ? (r.json() as Promise<CheckBundle>) : Promise.reject(new Error('no bundle'))))])
        .then(([file, bundle]) => {
          const context = contextFromBundle(bundle, file.ruleset, registryJson as unknown as Registry, new Set());
          setContexts((now) => ({ ...now, [ruleset]: context }));
        })
        .catch(() => {});
    }
  }, [base, rulesets]);
  return useMemo(() => {
    const cache = new WeakMap<Slot, number>();
    return {
      count(slot) {
        const context = contexts[slot.entry.ruleset];
        // The name check and a new entry's id both need the library, so nothing counts until it has loaded.
        if (!context || !libraryReady) return undefined;
        const found = cache.get(slot);
        if (found !== undefined) return found;
        const names = new Set(library.filter((r) => r.ruleset === slot.entry.ruleset && r.type === slot.entry.type && r.id !== slot.entry.id).map((r) => r.name));
        let n: number;
        try {
          const found = draftProblems(slot.entry, { ...context, names }, [], slot.components);
          // What the validator finds between a parent and its own parts fails the release too, so those errors count.
          // Refs to other entries (a subclass's class) aren't loaded here.
          const errors = (issues: typeof found) => issues.filter((issue) => issue.level === 'error').length;
          const linked = slot.components.length > 0 ? errors(draftProblems(slot.entry, { ...context, names }, [], slot.components, [])) - errors(found) : 0;
          n = found.length + linked;
        } catch {
          n = 1;
        }
        cache.set(slot, n);
        return n;
      },
      libraryIds: (ruleset, type) => library.filter((r) => r.ruleset === ruleset && r.type === type).map((r) => r.id),
      libraryReady,
    };
  }, [contexts, library, libraryReady]);
}
