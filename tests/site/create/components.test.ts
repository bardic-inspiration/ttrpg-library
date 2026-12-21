// Component id helpers and zip export (docs/content-model.md#components, docs/site/create.md#drafts).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { objectRefs } from '#lib/refs.ts';
import { assignIds, componentId, draftFiles, draftZip } from '#site/lib/create/components.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { read, RULESET } from './helpers.ts';

const CONTENT = join(process.cwd(), 'content', RULESET);
const COMPONENT_TYPES = new Set(['class-feature', 'class-option', 'species-trait']);

function loadAllComponents(): Map<string, Entry> {
  const map = new Map<string, Entry>();
  for (const type of COMPONENT_TYPES) {
    const dir = join(CONTENT, type);
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const entry = JSON.parse(readFileSync(join(dir, file), 'utf8')) as Entry;
      map.set(`${type}/${entry.id}`, entry);
    }
  }
  return map;
}

describe('componentId and assignIds', () => {
  it('builds <parentId>-<slug> and adds -<level> when a level is given', () => {
    expect(componentId('barbarian', 'Rage')).toBe('barbarian-rage');
    expect(componentId('barbarian', 'Improved Brutal Strike', 17)).toBe('barbarian-improved-brutal-strike-17');
  });

  it('reproduces every component id across all 50 library classes, subclasses, and species', () => {
    const allComponents = loadAllComponents();
    let parents = 0;
    let total = 0;

    for (const type of ['class', 'subclass', 'species'] as const) {
      const dir = join(CONTENT, type);
      for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
        parents++;
        const parent = JSON.parse(readFileSync(join(dir, file), 'utf8')) as Entry;
        const owned = objectRefs(parent.stats)
          .map((ref) => allComponents.get(ref.ref))
          .filter((c): c is Entry => c !== undefined);
        const assigned = assignIds(parent, owned);
        expect(assigned.components.map((c) => c.id)).toEqual(owned.map((c) => c.id));
        expect(assigned.entry).toEqual(parent);
        total += owned.length;
      }
    }

    expect(parents).toBe(50);
    expect(total).toBeGreaterThan(300);
  });

  it('moves the refs in its parts’ text to its own parts when the parent id changes, and leaves other refs', () => {
    const warlock = read('content', RULESET, 'class', 'warlock.json') as Entry;
    const parts = objectRefs(warlock.stats).map((ref) => loadAllComponents().get(ref.ref)).filter((c): c is Entry => c !== undefined);
    const { components } = assignIds({ ...warlock, id: 'hexer' }, parts);
    const text = JSON.stringify(components);
    expect(text).toContain('{ref:class-option/hexer-pact-of-the-blade}');
    expect(text).not.toContain('{ref:class-option/warlock-');
    const others = (all: string) => (all.match(/\{ref:(spell|condition)\/[a-z0-9-]+/g) ?? []).sort();
    expect(others(text)).toEqual(others(JSON.stringify(parts)));
  });

  it('renames every component and every parent ref in one save when the parent id changes', () => {
    const dwarf = read('content', RULESET, 'species', 'dwarf.json') as Entry;
    const traits = (['dwarf-darkvision', 'dwarf-dwarven-resilience', 'dwarf-dwarven-toughness', 'dwarf-stonecunning'] as const).map(
      (id) => read('content', RULESET, 'species-trait', `${id}.json`) as Entry,
    );
    const { source: _source, ...withoutSource } = dwarf;
    const renamed: Entry = { ...withoutSource, id: 'hill-dwarf', name: 'Hill Dwarf', author: 'Someone' };

    const result = assignIds(renamed, traits);
    expect(result.components.map((c) => c.id)).toEqual([
      'hill-dwarf-darkvision',
      'hill-dwarf-dwarven-resilience',
      'hill-dwarf-dwarven-toughness',
      'hill-dwarf-stonecunning',
    ]);
    expect(result.components.every((c) => c.author === 'Someone')).toBe(true);
    expect(result.components.every((c) => c.source === undefined)).toBe(true);
    const refs = (result.entry.stats as { traits: { ref: string }[] }).traits.map((t) => t.ref);
    expect(refs).toEqual([
      'species-trait/hill-dwarf-darkvision',
      'species-trait/hill-dwarf-dwarven-resilience',
      'species-trait/hill-dwarf-dwarven-toughness',
      'species-trait/hill-dwarf-stonecunning',
    ]);
  });

  it('gives each ref its own component when two components carry the same old id', () => {
    // A trait renamed from Darkvision, then a new trait named Darkvision: both still carry the id `dwarf-darkvision`.
    const dwarf = read('content', RULESET, 'species', 'dwarf.json') as Entry;
    const darkvision = read('content', RULESET, 'species-trait', 'dwarf-darkvision.json') as Entry;
    const renamed: Entry = { ...darkvision, name: 'Night Sight' };
    const added: Entry = { ...darkvision, name: 'Darkvision', stats: { text: 'New.' } };
    const parent: Entry = { ...dwarf, stats: { ...(dwarf.stats as object), traits: [{ ref: 'species-trait/dwarf-darkvision' }, { ref: 'species-trait/dwarf-darkvision' }] } };

    const result = assignIds(parent, [renamed, added]);
    expect(result.components.map((c) => c.id)).toEqual(['dwarf-night-sight', 'dwarf-darkvision']);
    expect((result.entry.stats as { traits: { ref: string }[] }).traits.map((t) => t.ref)).toEqual([
      'species-trait/dwarf-night-sight',
      'species-trait/dwarf-darkvision',
    ]);
  });

  it('adds the level of a noted first level to a repeated name', () => {
    const warlock = read('content', RULESET, 'class', 'warlock.json') as Entry;
    const feature = (name: string, levels: unknown[]): Entry =>
      ({ ruleset: RULESET, type: 'class-feature', id: 'x', name, author: warlock.author, meta: warlock.meta, stats: { levels, text: '' } }) as unknown as Entry;
    const result = assignIds(warlock, [feature('Arcanum', [11]), feature('Arcanum', [{ level: 13, note: 'level 7 spell' }])]);
    expect(result.components.map((c) => c.id)).toEqual(['warlock-arcanum', 'warlock-arcanum-13']);
  });

  it('lays out draftFiles and draftZip under content/<ruleset>/<type>/<id>.json', () => {
    const dwarf = read('content', RULESET, 'species', 'dwarf.json') as Entry;
    const darkvision = read('content', RULESET, 'species-trait', 'dwarf-darkvision.json') as Entry;
    const files = draftFiles(dwarf, [darkvision]);
    expect(files.map((f) => f.name)).toEqual([
      'content/dnd-5e-2024/species/dwarf.json',
      'content/dnd-5e-2024/species-trait/dwarf-darkvision.json',
    ]);
    const archive = draftZip(dwarf, [darkvision], new Date('2026-01-01T00:00:00Z'));
    // ZIP local file header signature PK\x03\x04
    expect(archive[0]).toBe(0x50);
    expect(archive[1]).toBe(0x4b);
    expect(archive[2]).toBe(0x03);
    expect(archive[3]).toBe(0x04);
  });
});
