// The problems a parent draft counts for its components (docs/site/create.md#drafts).
import { describe, expect, it } from 'vitest';
import { contextFromBundle } from '#lib/check/bundle.ts';
import type { Registry } from '#lib/registry.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import { draftProblems } from '#site/lib/create/problems.ts';
import { assignIds } from '#site/lib/create/components.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { DraftMeta } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { checkBundle, loadComponentsFor, read, RULESET } from './helpers.ts';
import type { Entry } from '#site/lib/data/library.ts';

const context = () => contextFromBundle(checkBundle(), ruleset, read('config/types.json') as Registry, new Set());

describe.each([
  ['class', 'warlock'],
  ['species', 'elf'],
])('a %s copy with no author', (type, id) => {
  it('reports the missing author once, on the parent', () => {
    const form = forms[type]!;
    const original = read('content', RULESET, type, `${id}.json`) as Entry;
    const parts = loadComponentsFor(original);
    const meta: DraftMeta = { ruleset: RULESET, type, id: `${id}-copy`, author: '', meta: original.meta };
    const draft = form.toDraft(original);
    const components = form.components!.flatMap((spec) => spec.toEntries(spec.toDraft(parts.filter((c) => c.type === spec.type)), meta));
    const set = assignIds(form.toEntry(draft, meta), components);
    expect(set.components.length).toBeGreaterThan(1);
    const author = draftProblems(set.entry, context(), [], set.components).filter((p) => /author/i.test(p.message));
    expect(author.map((p) => p.message)).toEqual([expect.stringMatching(/^author/)]);
  });
});
