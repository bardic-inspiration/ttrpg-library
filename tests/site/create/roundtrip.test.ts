// The create forms' round trip (docs/site/create.md#round-trip): an entry opened and written back keeps every content field.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { objectRefs } from '#lib/refs.ts';
import { assignIds } from '#site/lib/create/components.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { FormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { roundTripLoss } from '#site/lib/create/problems.ts';
import { fixtures, set1 } from './helpers.ts';

const CONTENT = join(process.cwd(), 'content', 'dnd-5e-2024');
const COMPONENT_TYPES = new Set(['class-feature', 'class-option', 'species-trait']);

/** Loads a parent entry's listed component files in the order its stats list them. */
export function loadComponentsFor(parent: Entry): Entry[] {
  return objectRefs(parent.stats)
    .filter((ref) => COMPONENT_TYPES.has(ref.ref.split('/')[0]!))
    .map((ref) => {
      const [type, id] = ref.ref.split('/') as [string, string];
      return JSON.parse(readFileSync(join(CONTENT, type, `${id}.json`), 'utf8')) as Entry;
    });
}

/** Opens `parent` and its listed components through `form`, writes them back, and returns any diffs or losses. */
export function roundTripWithComponents(
  parent: Entry,
  form: Pick<FormModule, 'toDraft' | 'toEntry' | 'components'>,
): { entry: Entry; components: Entry[]; originals: Entry[]; loss: ReturnType<typeof roundTripLoss> } {
  const originals = loadComponentsFor(parent);
  const meta = { ruleset: parent.ruleset, type: parent.type, id: parent.id, author: parent.author, meta: parent.meta };
  const draft = form.toDraft(parent);
  const componentDrafts = Object.fromEntries(
    (form.components ?? []).map((spec) => [spec.type, spec.toDraft(originals.filter((c) => c.type === spec.type))]),
  );
  const rawParent = form.toEntry({ ...draft, components: componentDrafts }, meta);
  const rawComponents = (form.components ?? []).flatMap((spec) => spec.toEntries(componentDrafts[spec.type] ?? [], meta));
  const assigned = assignIds(rawParent, rawComponents);
  const loss = roundTripLoss(parent, form, originals);
  return { ...assigned, originals, loss };
}

describe('set 1 round-trips through the forms', () => {
  it('lists 64 entries', () => {
    expect(fixtures).toHaveLength(64);
    expect(Object.keys(set1.ids)).toEqual(['creature', 'spell', 'item', 'condition', 'feat', 'background', 'equipment', 'species', 'subclass', 'class']);
  });

  it.each(fixtures.map((f) => [f.type, f.id, f] as const))('%s %s', (type, _id, { entry }) => {
    const form = forms[type]!;
    if (form.components && form.components.length > 0) {
      const result = roundTripWithComponents(entry, form);
      for (const field of ['name', 'summary', 'description', 'stats'] as const) expect(result.entry[field]).toEqual(entry[field]);
      expect(result.components).toHaveLength(result.originals.length);
      for (let i = 0; i < result.originals.length; i++) {
        for (const field of ['id', 'type', 'name', 'stats'] as const) {
          expect(result.components[i]![field]).toEqual(result.originals[i]![field]);
        }
      }
      expect(result.loss).toEqual([]);
      return;
    }
    const meta = { ruleset: entry.ruleset, type: entry.type, id: entry.id, author: entry.author, meta: entry.meta };
    const back = form.toEntry(form.toDraft(entry), meta);
    for (const field of ['name', 'summary', 'description', 'stats'] as const) expect(back[field]).toEqual(entry[field]);
    expect(roundTripLoss(entry, form)).toEqual([]);
  });
});

describe.each([
  ['creature', 500],
  ['spell', 400],
  ['item', 400],
  ['condition', 2],
  ['feat', 10],
  ['background', 4],
  ['equipment', 10],
] as const)('every library %s round-trips through its form', (type, floor) => {
  const dir = join(CONTENT, type);
  const entries = readdirSync(dir).filter((file) => file.endsWith('.json')).map((file) => JSON.parse(readFileSync(join(dir, file), 'utf8')) as Entry);

  it('covers the whole library', () => {
    expect(entries.length).toBeGreaterThan(floor);
  });

  it('loses nothing in any of them', () => {
    const form = forms[type]!;
    const lost = entries.flatMap((entry) => {
      const meta = { ruleset: entry.ruleset, type: entry.type, id: entry.id, author: entry.author, meta: entry.meta };
      const back = form.toEntry(form.toDraft(entry), meta);
      return [...roundTripLoss(entry, form).map((issue) => `${entry.id}: ${issue.message}`), ...(JSON.stringify(Object.keys(back.stats as object).sort()) === JSON.stringify(Object.keys(entry.stats as object).sort()) ? [] : [`${entry.id}: stat keys differ`])];
    });
    expect(lost).toEqual([]);
  });
});

/** What a parent's round trip through its form loses, in it or in any component, as lines. */
function parentLoss(entry: Entry, form: FormModule): string[] {
  const result = roundTripWithComponents(entry, form);
  const issues = result.loss.map((issue) => `${entry.id}: ${issue.message}`);
  if (JSON.stringify(Object.keys(result.entry.stats as object).sort()) !== JSON.stringify(Object.keys(entry.stats as object).sort())) {
    issues.push(`${entry.id}: parent stat keys differ`);
  }
  if (JSON.stringify(result.entry.stats) !== JSON.stringify(entry.stats)) issues.push(`${entry.id}: parent stats differ`);
  if (result.components.length !== result.originals.length) {
    issues.push(`${entry.id}: component count differs`);
  } else {
    for (let i = 0; i < result.originals.length; i++) {
      const orig = result.originals[i]!;
      const back = result.components[i]!;
      if (back.id !== orig.id) issues.push(`${entry.id}/${orig.id}: id became ${back.id}`);
      if (JSON.stringify(Object.keys(back.stats as object).sort()) !== JSON.stringify(Object.keys(orig.stats as object).sort())) {
        issues.push(`${entry.id}/${orig.id}: stat keys differ`);
      }
    }
  }
  return issues;
}

describe.each([
  { type: 'species', parents: 9, components: 33, noun: 'traits' },
  { type: 'subclass', parents: 29, components: 142, noun: 'features' },
  { type: 'class', parents: 12, components: 212, noun: 'features and options' },
])('every library $type round-trips through its form with its $noun', ({ type, parents, components }) => {
  const dir = join(CONTENT, type);
  const entries = readdirSync(dir).filter((file) => file.endsWith('.json')).map((file) => JSON.parse(readFileSync(join(dir, file), 'utf8')) as Entry);

  it(`covers all ${parents} entries and ${components} components`, () => {
    expect(entries).toHaveLength(parents);
    expect(entries.reduce((sum, entry) => sum + loadComponentsFor(entry).length, 0)).toBe(components);
  });

  it('loses nothing in any parent or component', () => {
    const form = forms[type]!;
    expect(entries.flatMap((entry) => parentLoss(entry, form))).toEqual([]);
  });
});
