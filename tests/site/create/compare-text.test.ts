// What Compare prints for an entry (docs/site/create.md#fork-and-compare): names and tables, never an id or raw markdown.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { Window } from 'happy-dom';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#lib/registry.ts';
import EntryWithParts from '#site/components/templates/EntryWithParts.tsx';
import { metaFor } from '#site/lib/create/meta.ts';
import { changesBetween } from '#site/lib/create/changes.ts';
import { refTargetNames } from '#site/lib/create/editor-support.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { templateFor } from '#site/lib/entries/template.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries, lookupsFrom } from '#site/lib/rules/lookups.ts';
import { fixtures, loadComponentsFor, read, RULESET, set1 } from './helpers.ts';

const rules = JSON.parse(JSON.stringify(lookupEntries(loadRules().filter((r) => r.ruleset === RULESET))));
const content = join(process.cwd(), 'content', RULESET);
const records = readdirSync(content).flatMap((type) =>
  readdirSync(join(content, type))
    .filter((file) => file.endsWith('.json') && !file.endsWith('.components.json'))
    .map((file) => read('content', RULESET, type, file) as Entry)
    .map((e) => ({ type: e.type, id: e.id, name: e.name })),
);
const names = refTargetNames(records, rules);
const types = (registryJson as unknown as Registry)[RULESET]!.types;

function derive(type: string, stats: unknown): Record<string, unknown> {
  // As the page does: stats too unfinished to derive give nothing.
  try {
    return ruleset.derive(type, stats) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function drawn(type: string, entry: Entry, components: Entry[] = loadComponentsFor(entry)): Document {
  const html = renderToString(
    h(EntryWithParts, {
      template: templateFor(types[type]!.template)!,
      entry,
      components,
      derived: derive(type, entry.stats),
      refs: { names, ruleset: RULESET, plain: true },
      lookups: lookupsFrom(rules),
      module: ruleset,
    }),
  );
  const window = new Window();
  window.document.body.innerHTML = html;
  return window.document as unknown as Document;
}

const RAW = /\{|\*\*|\||\b(creature|item|spell|feat|background|species|species-trait|class|subclass|class-feature|class-option|condition|equipment|weapon-property|mastery-property|glossary|variant-rule)\/[a-z0-9-]+/;

describe('the compared text', () => {
  it('covers every create type', () => {
    expect(Object.keys(set1.ids).sort()).toEqual(Object.entries(types).filter(([, t]) => t.form).map(([type]) => type).sort());
  });

  it.each(fixtures.map((f) => [f.type, f.id, f.entry] as const))('holds no token, markdown, or id: %s %s', (type, _id, entry) => {
    const text = drawn(type, entry).body.textContent!;
    expect(RAW.exec(text)?.[0], text.slice(Math.max(0, (RAW.exec(text)?.index ?? 0) - 60), (RAW.exec(text)?.index ?? 0) + 60)).toBeUndefined();
  });

  it('draws a class’s Features table, and every part’s text', () => {
    const warlock = fixtures.find((f) => f.id === 'warlock')!.entry;
    const components = loadComponentsFor(warlock);
    const page = drawn('class', warlock, components);
    expect(page.querySelector('table')).not.toBeNull();
    for (const part of components) expect(page.body.textContent).toContain(part.name);
    expect(page.body.textContent).toContain('Hit Point Die');
  });

  it.each(['class', 'subclass', 'species'])('draws what it can of a %s with no stats', (type) => {
    const entry = { ...fixtures.find((f) => f.type === type)!.entry, stats: {} } as Entry;
    expect(drawn(type, entry, []).body.textContent).toContain(entry.name);
  });

  it('draws a part no list names yet', () => {
    const elf = fixtures.find((f) => f.id === 'elf')!.entry;
    const extra = { ...loadComponentsFor(elf)[0]!, id: 'elf-new', name: 'Fresh Trait' };
    expect(drawn('species', elf, [...loadComponentsFor(elf), extra]).body.textContent).toContain('Fresh Trait');
  });

  it.each(['class', 'subclass', 'species'])('draws a blank %s', async (type) => {
    const form = (await import(`#site/rulesets/dnd-5e-2024/forms/${type}.ts`)).default;
    const meta = metaFor({ ruleset: RULESET, type, name: '', author: '' });
    const entry = form.toEntry(form.blank?.() ?? { name: '', summary: '', stats: {}, rest: {} }, meta) as Entry;
    const page = drawn(type, entry, []);
    expect(page.querySelector('.statblock')).not.toBeNull();
    expect(RAW.exec(page.body.textContent!)?.[0]).toBeUndefined();
  });

  it('names a changed field as a name', () => {
    const troll = fixtures.find((f) => f.id === 'troll')!.entry;
    const changed = { ...troll, stats: { ...(troll.stats as object), legendaryActions: { uses: 1, items: [] } } };
    expect(changesBetween({ entry: troll, components: [] }, { entry: changed, components: [] })).toEqual(['Legendary actions']);
  });
});
