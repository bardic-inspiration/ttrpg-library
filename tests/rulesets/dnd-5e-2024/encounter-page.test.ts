// An encounter's page (docs/site/templates.md#templates "encounter-page", docs/site/templates.md#parts): the spec's
// boss fight and bandit attack render each part in order by its shared component, each ref as
// its `show` says, on screen and in print.
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import EntryTemplate from '#site/components/templates/EntryTemplate.astro';
import { entryNames, loadLibrary, refPaths, shownKeys, type Entry, type LoadedEntry } from '#site/lib/data/library.ts';
import { byDifficulty, coinsText, creaturePartLabels, partHeading, rangeText, refView } from '#site/rulesets/dnd-5e-2024/lib/arrangement.ts';
import { rulesData } from '#site/lib/rules/data.ts';
import definition from '#rulesets/dnd-5e-2024/ruleset.json' with { type: 'json' };
import type { Part } from '#rulesets/dnd-5e-2024/types.ts';
import { textOf } from '#tests/support/library-fixtures.ts';
import { FIXTURES } from '#tests/support/helpers.ts';
import { renderPreact } from '#tests/support/container.ts';

const ROOT = join(import.meta.dirname, '../../..');
const CONTENT = join(ROOT, 'content/dnd-5e-2024');
const ENCOUNTERS = join(FIXTURES, 'encounter');
const MAPS = join(FIXTURES, 'map');
const readJson = async (path: string) => JSON.parse(await readFile(path, 'utf8'));
const jsonIn = async (path: string) =>
  Promise.all((await readdir(path)).filter((f) => f.endsWith('.json')).sort().map((f) => readJson(join(path, f)) as Promise<Entry>));

const files: Record<string, unknown> = {};
const rulesDir = join(ROOT, 'rulesets/dnd-5e-2024/rules');
for (const file of (await readdir(rulesDir, { recursive: true })).filter((f) => f.endsWith('.json'))) files[file] = await readJson(join(rulesDir, file));
const rules = rulesData(definition, files);

/** The encounter fixtures, the good map fixtures, and the library, which has no encounters or maps of its own. */
const encounters = await jsonIn(ENCOUNTERS);
const maps = (await jsonIn(MAPS)).filter((m) => m.id !== 'broken-weir');
const diagrams = new Map(await Promise.all(maps.map(async (m) => [`map/${m.id}`, await readFile(join(MAPS, `${m.id}.svg`), 'utf8')] as const)));
const content = (await Promise.all((await readdir(CONTENT)).filter((t) => t !== 'encounter' && t !== 'map').map((t) => jsonIn(join(CONTENT, t))))).flat();
const library = (extra: Entry[] = []) => {
  const all = loadLibrary([...encounters, ...extra, ...maps, ...content], [rules]);
  return { all, names: entryNames(all, [rules]), paths: refPaths([rules], all) };
};

const { all, names, paths } = library();

const strip = (html: string) => html.replace(/ data-astro-cid-\w+/g, '');
const find = (lib: LoadedEntry[], type: string, id: string) => lib.find(({ entry }) => entry.type === type && entry.id === id)!;
const render = async (loaded: LoadedEntry, mode: 'screen' | 'print' = 'screen', lib = { names, paths }, embedded = false) => {
  const container = await AstroContainer.create();
  container.addServerRenderer({
    name: '@astrojs/preact',
    renderer: {
      name: '@astrojs/preact',
      check: async (Component) => typeof Component === 'function' && !('isAstroComponentFactory' in Component),
      renderToStaticMarkup: renderPreact as never,
    },
  });
  return strip(await container.renderToString(EntryTemplate, { props: { ...loaded, ...lib, mode, diagrams, embedded } }));
};
/** The text of one part's section. */
const section = (html: string, part: string) => {
  const start = html.indexOf(`<section class="part flow" data-part="${part}">`);
  expect(start).toBeGreaterThan(-1);
  const next = html.indexOf('<section class="part flow"', start + 1);
  return html.slice(start, next === -1 ? undefined : next);
};

describe('a preview list in an encounter', () => {
  it('is a list on the page and its table when embedded, as in a preview, which opens no preview of its own', async () => {
    const court = find(all, 'encounter', 'warren-kings-court');
    const stats = court.entry.stats as { parts: Part[] };
    const parts = stats.parts.map((part) => (part.part === 'prose' ? { ...part, text: `:::preview-list noun="treasure"\n${part.text}\n:::` } : part));
    const listed = { ...court, entry: { ...court.entry, stats: { ...stats, parts } } } as LoadedEntry;
    expect(section(await render(listed), 'prose')).toContain('<astro-island');
    const embedded = section(await render(listed, 'screen', { names, paths }, true), 'prose');
    expect(embedded).not.toContain('<astro-island');
    expect(embedded).toContain('<table>');
  });
});

describe('the boss fight, a fixed roster in a zone of a dungeon map', async () => {
  const court = find(all, 'encounter', 'warren-kings-court');
  const html = await render(court);
  const text = textOf(html);

  it('loads the entries its parts show as cards or thumbnails, not those shown as links', () => {
    expect(shownKeys(court.entry.stats)).toEqual(['map/sunken-cistern', 'creature/goblin-warren-king', 'creature/goblin-hexer']);
    expect(court.shown?.map(({ entry }) => `${entry.type}/${entry.id}`)).toEqual(['map/sunken-cistern', 'creature/goblin-warren-king', 'creature/goblin-hexer']);
  });

  it('renders its parts in order, each under its heading', () => {
    expect([...html.matchAll(/<section class="part flow" data-part="([a-z-]+)">/g)].map((m) => m[1])).toEqual(['map', 'description', 'roster', 'sequence', 'prose']);
    expect(html).toContain('<h3 class="statblock-heading">Map</h3>');
    expect(html).toContain('<h3 class="statblock-heading">Creatures</h3>');
    expect(html).toContain('<h3 class="statblock-heading">Sequence</h3>');
  });

  it("shows the map part as the map's Library card, with no line the card already says", () => {
    const map = section(html, 'map');
    expect(map).toContain('class="card linked-card" data-type="map"');
    expect(map).not.toContain('id="zone-');
  });

  it('sets the description off as read-aloud text', () => {
    expect(section(html, 'description')).toContain('callout callout--read-aloud');
  });

  it("lists the roster's lines with their counts, then the cards it shows, once each", () => {
    const roster = section(html, 'roster');
    expect(textOf(roster)).toContain('1 × Goblin Warren-King');
    expect(roster).toContain('1 × <a class="ref-link" href="/dnd-5e-2024/creature/goblin-boss/">Goblin Boss</a>');
    // The cards are the Library's, not the stat blocks, and a card's name sits one level below the part's heading.
    expect(roster).not.toContain('class="statblock"');
    const cards = [...roster.matchAll(/<h4 class="card__name"[^>]*><a [^>]*>([^<]+)<\/a><\/h4>/g)].map((m) => m[1]);
    expect(cards).toEqual(['Goblin Warren-King', 'Goblin Hexer']);
  });

  it('keeps every repeated count with the matching card and link-only creatures in the list', async () => {
    const changed = structuredClone(court);
    const { parts } = changed.entry.stats as { parts: Part[] };
    const roster = parts.find((part) => part.part === 'roster')!;
    roster.creatures.push({ ref: 'creature/goblin-warren-king', count: 2, show: 'card' });
    const body = section(await render(changed), 'roster');
    const [list, row] = body.split('<ul class="carousel__track">');
    expect(list).toContain('1 × <a class="ref-link" href="/dnd-5e-2024/creature/goblin-boss/">Goblin Boss</a>');
    const groups = row!.split('</article>');
    expect(groups).toHaveLength(3);
    expect(textOf(groups[0]!)).toContain('1 × Goblin Warren-King 2 × Goblin Warren-King');
    expect(textOf(groups[0]!)).not.toContain('Goblin Hexer');
    expect(textOf(groups[1]!)).toContain('1 × Goblin Hexer');
    expect(textOf(section(await render(changed, 'print'), 'roster'))).toContain('2 × Goblin Warren-King');
  });

  it('points repeated roster cards to distinct headings while keeping the first anchor stable', async () => {
    const changed = structuredClone(court);
    const { parts } = changed.entry.stats as { parts: Part[] };
    parts.push(structuredClone(parts.find((part) => part.part === 'roster')!));
    const body = await render(changed);
    const names = [...body.matchAll(/<article class="card linked-card" data-type="creature" aria-labelledby="([^"]+)"/g)].map((m) => m[1]);
    expect(names).toHaveLength(4);
    expect(new Set(names).size).toBe(4);
    expect(names[0]).toBe('card-creature-goblin-warren-king-name');
    for (const name of names) expect(body.split(`id="${name}"`)).toHaveLength(2);
  });

  it('omits a matching stage number only alongside its marker and keeps titles intact on paper', async () => {
    const changed = structuredClone(court);
    const { parts } = changed.entry.stats as { parts: Part[] };
    const stages = parts.find((part) => part.part === 'sequence')!.stages!;
    stages[0]!.name = '1. The Audience';
    stages[1]!.name = '3. The Brawl';
    stages[2]!.name = '3.5 miles';
    const body = section(await render(changed), 'sequence');
    expect(body).toContain('>The Audience</h4>');
    expect(body).toContain('>3. The Brawl</h4>');
    expect(body).toContain('>3.5 miles</h4>');
    expect(section(await render(changed, 'print'), 'sequence')).toContain('>1. The Audience</h4>');
  });

  it('runs the structured sequence: the trigger, each stage with its loop and transition, then victory', () => {
    const sequence = textOf(section(html, 'sequence'));
    const order = ['Trigger. The party steps', 'The Audience', 'The king demands tribute', 'Transition. Steel is drawn', 'The Brawl', 'The Flight', 'Victory. The king is caught'];
    const at = order.map((s) => sequence.indexOf(s));
    expect(at.every((i) => i > -1)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    // The last stage leaves out its transition.
    expect(sequence.slice(sequence.indexOf('The Flight'))).not.toContain('Transition.');
  });

  it('renders a titled prose part with a pipe table under its heading, its refs linked', () => {
    const table = section(html, 'prose');
    expect(table).toContain('<h3 class="statblock-heading">The King&#39;s Hoard</h3>');
    expect(table).toContain('<table');
    expect(table).toContain('href="/dnd-5e-2024/item/potion-of-climbing/"');
    expect(text).toContain('The King');
  });

  it('prints the cards as cards, and keeps the description for the detail page on screen', async () => {
    expect(text).not.toContain('Lore');
    const printed = await render(court, 'print');
    expect(printed).toContain('<section class="statblock" data-type="creature" data-mode="print" aria-label="Goblin Warren-King stat block"');
    expect(printed).not.toContain('class="card linked-card"');
    expect(printed).toContain('data-type="encounter" data-mode="print"');
  });
});

describe('the bandit attack, a spawn table with a roll', async () => {
  const ambush = find(all, 'encounter', 'bandit-ambush');
  const html = await render(ambush);

  it("tabulates its rows low to high, each with its range on the roll and its creatures' counts", () => {
    const table = section(html, 'spawn-table').split('</table>')[0]!;
    expect(table).toContain('<th scope="col"><span class="die" data-die="d6" title="D6">');
    expect([...table.matchAll(/<th scope="col">([^<]+)<\/th>/g)].map((m) => m[1])).toEqual(['Difficulty', 'Creatures']);
    const rows = [...table.matchAll(/<tr><td>([^<]*)<\/td><td>([^<]+)<\/td>/g)].map((m) => `${m[1]} ${m[2]}`);
    expect(rows).toEqual(['1–2 Low', '3–5 Moderate', '6 High']);
    expect(table).toContain('1d4+1 × <a class="ref-link" href="/dnd-5e-2024/creature/bandit/">Bandit</a>');
  });

  it("shows the captain's card once, after the table", () => {
    const table = section(html, 'spawn-table');
    expect(table.match(/class="card linked-card" data-type="creature"/g)).toHaveLength(1);
    expect(table.indexOf('>Bandit Captain</a></h4>')).toBeGreaterThan(table.indexOf('</table>'));
  });

  it('plays its example sequence as one prose text', () => {
    const sequence = section(html, 'sequence');
    expect(textOf(sequence)).toContain('The lookout whistles');
    expect(sequence).not.toContain('feature-timeline');
  });

  it('lists loot by difficulty, with coins and counted items, then its card', () => {
    const loot = section(html, 'loot');
    expect(textOf(loot)).toContain('Low 3d6 SP');
    expect(textOf(loot)).toContain('Moderate 4d6 × 10 SP, Manacles');
    expect(textOf(loot)).toContain('High 4d6 × 10 GP, 2 × Dagger, Potion of Climbing');
    expect(loot).toContain('class="card linked-card" data-type="item"');
  });
});

describe('a map part shown as a card', async () => {
  const court = (await readJson(join(ENCOUNTERS, 'warren-kings-court.json'))) as Entry;
  const stats = court.stats as { parts: Part[] };
  const variant = { ...court, id: 'court-card', stats: { ...stats, parts: stats.parts.map((p) => (p.part === 'map' ? { ...p, map: { ...p.map, show: 'card' } } : p)) } } as Entry;
  const lib = library([variant]);
  const html = await render(find(lib.all, 'encounter', 'court-card'), 'screen', lib);

  it("shows the map's own Library card after the zone's line", () => {
    const map = section(html, 'map');
    expect(map).toContain('class="card linked-card" data-type="map"');
    expect(map).not.toContain('class="statblock"');
  });
});

describe('the part helpers', () => {
  it('compose lines, ranges, and coins through the wording layer', () => {
    expect(refView({ ref: 'creature/bandit', count: '2d4' }).line).toBe('2d4 × {ref:creature/bandit}');
    expect(refView({ ref: 'item/potion-of-climbing', show: 'card' })).toMatchObject({ line: '{ref:item/potion-of-climbing}', show: 'card' });
    expect(refView({ ref: 'map/sunken-cistern', zone: 'overflow' })).toMatchObject({ key: 'map/sunken-cistern#overflow', entry: 'map/sunken-cistern', show: 'link' });
    expect(rangeText({ min: 1, max: 2 })).toBe('1–2');
    expect(rangeText({ min: 6, max: 6 })).toBe('6');
    expect(coinsText({ dice: '4d6', times: 10, unit: 'gp' })).toBe('4d6 × 10 GP');
    expect(coinsText({ dice: '3d6', unit: 'sp' })).toBe('3d6 SP');
  });

  it('orders keyed rows low to high, and heads parts', () => {
    expect(byDifficulty({ high: 3, low: 1 }).map((r) => r.difficulty)).toEqual(['low', 'high']);
    expect(partHeading({ part: 'prose', text: 'x' })).toBeUndefined();
    expect(partHeading({ part: 'prose', title: 'Aftermath', text: 'x' })).toBe('Aftermath');
    expect(partHeading({ part: 'dm-guide', text: 'x' })).toBe('Running the Encounter');
  });
});

describe('creature part labels', () => {
  const roster = (title?: string) => ({ part: 'roster' as const, ...(title ? { title } : {}), creatures: [{ ref: 'creature/x', count: 1 }] });
  const table = (title?: string) => ({ part: 'spawn-table' as const, ...(title ? { title } : {}), rows: {} });

  it('reads a single untitled part as "Creatures", and its title when it has one', () => {
    expect([...creaturePartLabels([{ part: 'prose', text: 'x' }, roster()])]).toEqual([[1, 'Creatures']]);
    expect([...creaturePartLabels([roster('The court')])]).toEqual([[0, 'The court']]);
  });

  it('numbers untitled parts in page order when there are several, counting titled ones', () => {
    const parts = [roster(), { part: 'prose' as const, text: 'x' }, table('Reinforcements'), table(), roster()];
    expect([...creaturePartLabels(parts)]).toEqual([
      [0, 'Creatures 1'],
      [2, 'Reinforcements'],
      [3, 'Creatures 3'],
      [4, 'Creatures 4'],
    ]);
  });

  it('heads a creature part with its label', () => {
    expect(partHeading(roster('Wave one'), 'encounter', 'Wave one')).toBe('Wave one');
    expect(partHeading(table(), 'encounter')).toBe('Creatures');
  });
});
