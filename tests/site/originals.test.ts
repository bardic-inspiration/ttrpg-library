// Ruleset-generic behavior, run against the original-ruleset fixtures (docs/rulesets.md#fixture-rulesets):
// validation, the index build, the gallery's filters and sorts, and the site's loading and rendering
// take two rulesets that share nothing with dnd-5e-2024 through the same paths.
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { afterEach, describe, expect, it } from 'vitest';
import { placeRules, ruleKey } from '#lib/rules.ts';
import RulesPage from '#site/components/rules/RulesPage.astro';
import EntryTemplate from '#site/components/templates/EntryTemplate.astro';
import { NO_FACET_DATA, galleryConfig, recordDef, type GalleryConfig, type LibraryRecord } from '#site/lib/gallery/config.ts';
import { homeRuleset, rulesetRegistry } from '#site/lib/gallery/library-url.ts';
import { facetData } from '#site/lib/gallery/facet-data.ts';
import { parseQuery } from '#site/lib/gallery/state.ts';
import { libraryMenu } from '#site/lib/gallery/menu.ts';
import { displayValue } from '#site/lib/gallery/values.ts';
import { computeView } from '#site/lib/gallery/view.ts';
import { entryNames, refPaths } from '#site/lib/data/library.ts';
import { rulesContext } from '#site/lib/rules/data.ts';
import { brokenOriginals, buildOriginals, originalPhrases, originalSchemas, originalsJson, originalsRegistry, originalsSite, RULESETS, validateOriginals } from '#tests/originals/fixture.ts';
import { textOf, withoutContents } from '#tests/support/library-fixtures.ts';
import { renderPreact } from '#tests/support/container.ts';

const BOTH = `f.ruleset=${RULESETS.join(',')}`;

const temps: string[] = [];
afterEach(async () => {
  await Promise.all(temps.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('validation', () => {
  it('passes both rulesets, every entry and rules file, with no warnings', async () => {
    const { files, errors, warnings, entries, rules } = await validateOriginals();
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
    expect(entries).toHaveLength(files.length);
    expect(new Set(entries.map((e) => e.entry.ruleset))).toEqual(new Set(RULESETS));
    expect(rules.map((r) => [r.ruleset, r.primitives.length])).toEqual([
      ['starships-and-galaxies', 5],
      ['elementals', 10],
    ]);
  });

  it('fails a ruleset whose schema misplaces display, naming the schema file (docs/content-model.md#display)', async () => {
    const ship = await originalsJson('rulesets/starships-and-galaxies/schemas/ship.schema.json');
    ship.properties.size.display = 'pill';
    ship.properties.systems.display = 'chip';
    const root = await brokenOriginals({ 'rulesets/starships-and-galaxies/schemas/ship.schema.json': ship });
    temps.push(root);
    const errors = (await validateOriginals(root)).errors.map((e) => `${e.file}: ${e.message}`);
    expect(errors).toEqual([
      'rulesets/starships-and-galaxies/schemas/ship.schema.json: /properties/size: display must be "chip"',
      'rulesets/starships-and-galaxies/schemas/ship.schema.json: /properties/systems: display "chip" is only for a string, number, boolean, or string-array field',
    ]);
  });

  it('places every primitive on exactly one rules page', async () => {
    for (const data of (await validateOriginals()).rules) {
      const { twice, unplaced } = placeRules(data);
      expect(twice).toEqual([]);
      expect(unplaced).toEqual([]);
    }
  });
});

describe('the index build', () => {
  const records = async () => {
    const { errors, records } = await buildOriginals();
    expect(errors).toEqual([]);
    return records;
  };
  const byId = async (id: string) => (await records()).find((r) => r.id === id)!;

  it('writes one record per entry, with its ruleset, source, and author', async () => {
    const all = await records();
    expect(all).toHaveLength((await validateOriginals()).entries.length);
    expect(await byId('wren')).toMatchObject({ ruleset: 'starships-and-galaxies', type: 'ship', source: 'Core Rules', author: 'publisher' });
    expect(await byId('dust-devil')).toMatchObject({ ruleset: 'elementals', type: 'creature', source: null, author: 'bardic-inspiration' });
  });

  it('lifts facets from stats and from derived values, as the registry lists them', async () => {
    expect((await byId('longhaul')).facets).toEqual({ 'stats.size': 'frigate', 'derived.crew': 4, 'derived.hull': 50, 'stats.price': 2800 });
    expect((await byId('steam-wraith')).facets).toMatchObject({ 'derived.element': 'steam', 'derived.totalCost': 2, 'stats.keywords': ['drain'] });
  });

  it('lifts a ref facet as its key, and leaves out a facet whose value is missing', async () => {
    const shard = await byId('shard');
    expect(shard.facets['stats.orbits']).toBe('celestial-body/veil');
    expect(shard.facets).not.toHaveProperty('derived.danger');
  });

  it('carries refs into rules primitives and between entries', async () => {
    expect((await byId('grinder')).refs).toEqual([
      { key: 'celestial-body/pale-sun', path: 'stats.orbits' },
      { key: 'station/helm', path: 'stats.hazards[0].station' },
      { key: 'ship/reaver', path: 'stats.hazards[1].ship' },
    ]);
    expect((await byId('reaver')).refBy.map((l) => l.key)).toEqual(['celestial-body/grinder']);
  });
});

describe('the gallery', () => {
  const setup = async (): Promise<{ config: GalleryConfig; records: LibraryRecord[] }> => {
    const registry = await originalsRegistry();
    const { all, rules, modules } = await originalsSite();
    const publishers = Object.fromEntries([...modules].map(([id, m]) => [id, m.definition.publisher]));
    const data = facetData(registry, all, entryNames(all, rules), rules, publishers, await originalSchemas());
    return { config: galleryConfig(registry, data, originalPhrases(modules)), records: (await buildOriginals()).records };
  };
  const view = async (query: string) => {
    const { config, records } = await setup();
    return computeView(records, config, parseQuery(query, config)).results.map((r) => r.id);
  };

  it('offers each ruleset and its types', async () => {
    const { config } = await setup();
    expect(config.filters.find((f) => f.path === 'ruleset')!.labels).toEqual({ 'starships-and-galaxies': 'Starships & Galaxies', elementals: 'Elementals' });
    expect([...config.types.keys()]).toEqual([
      'starships-and-galaxies/creature',
      'starships-and-galaxies/ship',
      'starships-and-galaxies/item',
      'starships-and-galaxies/celestial-body',
      'elementals/creature',
      'elementals/invocation',
      'elementals/ward',
    ]);
    expect(config.publishers).toEqual({ 'starships-and-galaxies': 'Fixture Press', elementals: 'Fixture Games' });
  });

  it('reads a field as a chip where its schema says so, and as text elsewhere (docs/content-model.md#display)', async () => {
    const { config } = await setup();
    const chips = [...config.types].flatMap(([key, t]) => t.facets.filter((f) => f.display === 'chip').map((f) => `${key} ${f.path}`));
    expect(chips).toEqual([
      'starships-and-galaxies/ship stats.size',
      'starships-and-galaxies/celestial-body stats.kind',
      'elementals/creature stats.keywords',
    ]);
  });

  it('reads a facet’s values by its ruleset’s vocabulary, and a ref facet’s by target name', async () => {
    const { config } = await setup();
    const facet = (key: string, path: string) => config.types.get(key)!.facets.find((f) => f.path === path)!;
    expect(facet('elementals/creature', 'derived.element').labels).toMatchObject({ steam: 'Steam', mud: 'Mud' });
    expect(facet('starships-and-galaxies/ship', 'stats.size').labels).toMatchObject({ scout: 'Scout' });
    expect(facet('starships-and-galaxies/celestial-body', 'stats.orbits').labels).toMatchObject({ 'celestial-body/pale-sun': 'Pale Sun' });
  });

  it('opens on every entry, homebrew included, and on official content alone with Official only', async () => {
    expect(await view('?f.type=ward')).toEqual(['bedrock', 'hot-spring', 'kiln', 'tailwind']);
    expect(await view('?f.author=publisher&f.type=ward')).toEqual(['bedrock', 'kiln', 'tailwind']);
    expect(await view('?f.ruleset=elementals&f.type=ward')).toEqual(['bedrock', 'hot-spring', 'kiln', 'tailwind']);
  });

  it('filters by an enum facet, a derived range, and a ref facet', async () => {
    expect(await view(`?${BOTH}&f.type=elementals/creature&f.derived.element=steam`)).toEqual(['steam-wraith']);
    expect(await view(`?${BOTH}&f.type=elementals/ward&f.derived.element=steam`)).toEqual(['hot-spring']);
    expect(await view(`?${BOTH}&f.type=elementals/creature&f.derived.totalCost=4..`)).toEqual(['magma-wyrm']);
    expect(await view(`?f.ruleset=starships-and-galaxies&f.type=celestial-body&f.stats.orbits=celestial-body/pale-sun`)).toEqual(['harrow', 'grinder', 'veil']);
  });

  it('lifts a span as its minimum and maximum, filters a span by overlap, and sorts it by its minimum', async () => {
    expect((await setup()).records.find((r) => r.id === 'grinder')!.facets['derived.damage']).toEqual({ min: 1, max: 4 });
    const bodies = 'f.ruleset=starships-and-galaxies&f.type=starships-and-galaxies/celestial-body';
    // Grinder's hazards deal 1 to 4, so it overlaps 3..3 and 4..; Pale Sun deals 2 and Veil 3.
    expect(await view(`?${bodies}&f.derived.damage=3..3`)).toEqual(['grinder', 'veil']);
    expect(await view(`?${bodies}&f.derived.damage=4..`)).toEqual(['grinder']);
    expect(await view(`?${bodies}&f.derived.damage=..1`)).toEqual(['grinder']);
    // Harrow's hazard and Shard deal no damage, so they have no span and sort last either way.
    expect(await view(`?${bodies}&sort=derived.damage:asc`)).toEqual(['grinder', 'pale-sun', 'veil', 'harrow', 'shard']);
    expect(await view(`?${bodies}&sort=derived.damage:desc`)).toEqual(['veil', 'pale-sun', 'grinder', 'harrow', 'shard']);
  });

  it('sorts by a derived number and by an ordered enum', async () => {
    expect(await view('?f.ruleset=elementals&f.type=creature&sort=derived.totalCost:desc')).toEqual([
      'magma-wyrm',
      'mud-golem',
      'stone-warden',
      'dust-devil',
      'gale-hawk',
      'steam-wraith',
      'tide-caller',
      'ember-sprite',
    ]);
    expect(await view('?f.ruleset=starships-and-galaxies&f.type=ship&sort=stats.size:asc')).toEqual(['wren', 'longhaul', 'reaver', 'bastion']);
  });

  it('gives each ruleset a Library of its own, offering only its own types (docs/site/gallery.md#gallery "Filters")', async () => {
    const registry = await originalsRegistry();
    const { config: whole, records } = await setup();
    const menu = (ruleset: string) => {
      const config = galleryConfig(rulesetRegistry(registry, ruleset), { ...NO_FACET_DATA, publishers: whole.publishers }, () => undefined);
      return libraryMenu(config, parseQuery('', config), records.filter((r) => r.ruleset === ruleset));
    };
    // Each ruleset's creature sits in its own Library, though both rulesets have one; with no
    // defaultType, each opens on its first type.
    expect(menu('starships-and-galaxies').types.map((t) => [t.key, t.selected])).toEqual([
      ['starships-and-galaxies/creature', true],
      ['starships-and-galaxies/ship', false],
      ['starships-and-galaxies/item', false],
      ['starships-and-galaxies/celestial-body', false],
    ]);
    expect(menu('elementals').types.map((t) => t.key)).toEqual(['elementals/creature', 'elementals/invocation', 'elementals/ward']);
    expect(menu('elementals').sources.homebrew).toBeDefined();
    expect(homeRuleset(registry)).toBe('starships-and-galaxies');
  });

  it('keeps a type filter value and its label per ruleset, and a shared facet path per type (#388)', async () => {
    const { config, records } = await setup();
    // Both rulesets have a `creature`; each is its own value of the type filter, with its own label.
    expect(config.filters.find((f) => f.path === 'type')!.labels).toMatchObject({
      'starships-and-galaxies/creature': 'Crew member',
      'elementals/creature': 'Creature',
    });
    const creatures = (await view(`?${BOTH}&f.type=elementals/creature`)).sort();
    expect(creatures).toEqual(records.filter((r) => r.ruleset === 'elementals' && r.type === 'creature').map((r) => r.id).sort());
    // A bare type id reads as the first ruleset's type of that id, so older links keep working.
    expect((await view(`?${BOTH}&f.type=creature`)).sort()).toEqual(records.filter((r) => r.ruleset === 'starships-and-galaxies' && r.type === 'creature').map((r) => r.id).sort());
    // Items and celestial bodies share `stats.kind`; each reads and sorts by its own vocabulary.
    const body = records.find((r) => r.id === 'pale-sun')!;
    expect(displayValue(recordDef(config, body, 'stats.kind')!, body.facets['stats.kind'])).toBe('Star');
    expect(await view('?f.ruleset=starships-and-galaxies&f.type=starships-and-galaxies/celestial-body&sort=stats.kind:asc')).toEqual([
      'pale-sun',
      'harrow',
      'veil',
      'shard',
      'grinder',
    ]);
  });
});

describe('the site', () => {
  let cached: Promise<Awaited<ReturnType<typeof AstroContainer.create>>> | undefined;
  const getContainer = () =>
    (cached ??= AstroContainer.create().then((c) => {
      c.addServerRenderer({
        name: '@astrojs/preact',
        renderer: {
          name: '@astrojs/preact',
          check: async (Component) => typeof Component === 'function' && !('isAstroComponentFactory' in Component),
          renderToStaticMarkup: renderPreact as never,
        },
      });
      return c;
    }));
  const render = async (component: any, props: Record<string, unknown>) =>
    (await (await getContainer()).renderToString(component, { props })).replace(/ data-astro-cid-\w+/g, '');

  it('links each entry to what it references, entries and primitives alike, and back', async () => {
    const { all } = await originalsSite();
    const loaded = (id: string) => all.find(({ entry }) => entry.id === id)!;
    expect(loaded('veil').refs.map((l) => l.key)).toEqual(['celestial-body/pale-sun', 'station/helm', 'celestial-body/shard']);
    expect(loaded('veil').refBy.map((l) => l.key)).toEqual(['celestial-body/shard']);
    expect(loaded('flash-fire').refs.map((l) => l.key)).toEqual(['element/wind']);
  });

  it('renders every entry with its name, summary, and stats', async () => {
    const { all, rules, modules } = await originalsSite();
    const names = entryNames(all, rules);
    const paths = refPaths(rules, all);
    for (const { entry, derived } of all) {
      const text = textOf(await render(EntryTemplate, { entry, derived, names, paths, module: modules.get(entry.ruleset) }));
      expect(text).toContain(entry.name);
      expect(text).toContain(entry.summary);
    }
  });

  it('shows an entry\'s derived values on its page, labeled', async () => {
    const { all, rules, modules } = await originalsSite();
    const names = entryNames(all, rules);
    const page = async (id: string) => {
      const { entry, derived } = all.find(({ entry }) => entry.id === id)!;
      return textOf(await render(EntryTemplate, { entry, derived, names, paths: refPaths(rules, all), module: modules.get(entry.ruleset) }));
    };
    const ship = await page('longhaul');
    for (const line of ['Crew 4', 'Hull 50']) expect(ship).toContain(line);
    expect(await page('steam-wraith')).toContain('Element steam');
  });

  it('renders a ruleset\'s own text tokens on its generic pages', async () => {
    const { all, rules, modules } = await originalsSite();
    const { entry, derived } = all.find(({ entry }) => entry.id === 'smoke-signal')!;
    const html = await render(EntryTemplate, { entry, derived, names: entryNames(all, rules), paths: refPaths(rules, all), module: modules.get('elementals') });
    expect(textOf(html)).toContain('Text Draw 2 chips from the pool, then draw a card.');
  });

  it('renders each rules page with every primitive at its anchor', async () => {
    const { all, rules, modules } = await originalsSite();
    for (const data of rules) {
      const ctx = rulesContext(data, all, rules, modules.get(data.ruleset));
      const html = (await Promise.all(data.pages.map((page) => render(RulesPage, { ctx, page })))).join('');
      for (const primitive of data.primitives) {
        expect(html).toContain(`id="${ruleKey(primitive).replace('/', '-')}"`);
        expect(textOf(withoutContents(html))).toContain(primitive.name);
      }
    }
  });
});

describe('the library root', () => {
  it('has every config file the site imports, so its site builds', () => {
    const source = readdirSync('site/src', { recursive: true, encoding: 'utf8' }).filter((file) => /\.(ts|tsx|astro)$/.test(file));
    const imported = new Set(source.flatMap((file) => [...readFileSync(join('site/src', file), 'utf8').matchAll(/from '@library\/(config\/[^']+)'/g)].map((match) => match[1]!)));
    expect(imported.size).toBeGreaterThan(0);
    expect([...imported].filter((file) => !existsSync(join('tests/fixtures/originals', file)))).toEqual([]);
  });
});
