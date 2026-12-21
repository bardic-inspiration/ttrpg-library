// A ruleset's spell rows at `data/<ruleset>/spell-rows.json` (docs/site.md#index-build): one row per library spell, as a class's
// spell list prints it (`spellRow`, the helper the class page's spell list uses), with its id, level, the classes it names, and
// whether it is official. A file of its own, so only the class create page loads it, not every spell file.
import type { APIRoute, GetStaticPaths } from 'astro';
import { rawEntries } from '#site/lib/data/library.ts';
import { spellRowRecords } from '#site/rulesets/dnd-5e-2024/lib/class.ts';

const spellRulesets = (): string[] => [...new Set(rawEntries().filter((e) => e.type === 'spell').map((e) => e.ruleset))].sort();

export const getStaticPaths = (() => spellRulesets().map((ruleset) => ({ params: { ruleset } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) => {
  const rows = spellRowRecords(rawEntries().filter((e) => e.ruleset === params.ruleset), params.ruleset!);
  return new Response(`${JSON.stringify(rows)}\n`, { headers: { 'Content-Type': 'application/json' } });
};
