// The validator's problem counts for Your library's entries (docs/site/user-library.md#the-page): the create page's
// checks (docs/site/create.md#problems), run in the browser with the same `check.json` bundle, on each slot an action
// would send. Also the library's ids per type, which a new entry's id can't take. Undefined until loaded.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { contextFromBundle, type CheckBundle } from '#lib/check/bundle.ts';
import type { CheckContext } from '#lib/check/index.ts';
import type { Registry } from '#lib/registry.ts';
import type { NameLookup, RulesetModule } from '#rulesets/module.ts';
import { loadLinked } from '#site/lib/create/linked.ts';
import { draftProblems, linkedKeys, nameLookup } from '#site/lib/create/problems.ts';
import { currentSlot } from '#site/lib/user-library/types.ts';
import { fetchFresh } from '#site/lib/data/fetch-fresh.ts';
import type { Entry } from '#site/lib/data/library.ts';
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
  // The library entries the slots' link checks read, such as a subclass's class: each loads once, an empty list when it can't.
  const [linked, setLinked] = useState<ReadonlyMap<string, readonly Entry[]>>(new Map());
  const requested = useRef(new Set<string>());
  useEffect(() => {
    for (const slot of records.flatMap((r) => [r.saved, currentSlot(r)])) {
      const context = slot && contexts[slot.entry.ruleset];
      if (!slot || !context) continue;
      const parents = new Set((context.module.definition.components ?? []).flatMap((c) => c.parents));
      for (const key of linkedKeys(slot.entry, context, slot.components)) {
        const at = `${slot.entry.ruleset}/${key}`;
        if (requested.current.has(at)) continue;
        requested.current.add(at);
        void loadLinked(base, slot.entry.ruleset, key, parents).then((entries) => setLinked((now) => new Map(now).set(at, entries)));
      }
    }
  }, [base, contexts, records]);
  return useMemo(() => {
    const cache = new WeakMap<Slot, number>();
    const lookups = new Map<string, NameLookup>();
    const named = (ruleset: string) => lookups.get(ruleset) ?? lookups.set(ruleset, nameLookup(library, ruleset)).get(ruleset)!;
    return {
      count(slot) {
        const context = contexts[slot.entry.ruleset];
        // The name check and a new entry's id both need the library, so nothing counts until it has loaded.
        if (!context || !libraryReady) return undefined;
        const found = cache.get(slot);
        if (found !== undefined) return found;
        const keys = linkedKeys(slot.entry, context, slot.components);
        const targets = keys.map((key) => linked.get(`${slot.entry.ruleset}/${key}`));
        if (targets.some((entries) => entries === undefined)) return undefined;
        const names = new Set(library.filter((r) => r.ruleset === slot.entry.ruleset && r.type === slot.entry.type && r.id !== slot.entry.id).map((r) => r.name));
        let n: number;
        try {
          const found = draftProblems(slot.entry, { ...context, names }, [], slot.components);
          // What the validator finds between an entry, its own parts, and the entries they name fails the release too, so
          // those errors count, and so does a named entry that can't be read. The checks that find a library entry by its
          // name read the library's records.
          const errors = (issues: typeof found) => issues.filter((issue) => issue.level === 'error').length;
          const between = errors(draftProblems(slot.entry, { ...context, names }, [], slot.components, targets.flatMap((entries) => entries!), { named: named(slot.entry.ruleset) })) - errors(found);
          n = found.length + between + targets.filter((entries) => entries!.length === 0).length;
        } catch {
          n = 1;
        }
        cache.set(slot, n);
        return n;
      },
      libraryIds: (ruleset, type) => library.filter((r) => r.ruleset === ruleset && r.type === type).map((r) => r.id),
      libraryReady,
    };
  }, [contexts, library, libraryReady, linked]);
}
