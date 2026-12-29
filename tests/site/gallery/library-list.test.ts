// The repo's own type lists (docs/site/gallery.md#gallery): the library's entries in their tables and cards,
// with their subtitles from the build, as the cases in the type list's design read them.
import { join } from 'node:path';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { beforeAll, describe, expect, it } from 'vitest';
import Gallery from '#site/components/gallery/Gallery.tsx';
import type { FacetData, LibraryRecord, Registry } from '#site/lib/gallery/config.ts';
import { libraryFacetData } from '#site/lib/gallery/facet-data.ts';
import { entryNames, entryPath, loadEntries } from '#site/lib/data/library.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { entrySubtitle } from '#site/rulesets/dnd-5e-2024/lib/subtitle.ts';
import { buildIndex } from '#scripts/build-index/index.ts';
import registryJson from '#config/types.json' with { type: 'json' };
import { textOf } from '#tests/support/library-fixtures.ts';

const registry = registryJson as unknown as Registry;
const ROOT = join(import.meta.dirname, '../../..');

let records: LibraryRecord[];
let facetData: FacetData;
let tableSubtitles: Record<string, string>;
let subtitles: Record<string, string>;
beforeAll(async () => {
  const built = await buildIndex(join(ROOT, 'content'));
  expect(built.errors).toEqual([]);
  records = built.records;
  const rules = loadRules();
  const all = loadEntries(rules);
  facetData = libraryFacetData(rules, all);
  const names = entryNames(all, rules);
  tableSubtitles = Object.fromEntries(
    all.filter(({ entry }) => entry.type === 'equipment').map(({ entry }) => [
      `/${entryPath(entry)}`,
      entrySubtitle(entry, registry[entry.ruleset]?.types[entry.type]?.template, names, rules, ['stats.group']),
    ]),
  );
  subtitles = Object.fromEntries(
    all.map(({ entry }) => [`/${entryPath(entry)}`, entrySubtitle(entry, registry[entry.ruleset]?.types[entry.type]?.template, names, rules)]),
  );
}, 60_000);

const list = (type: string, initialQuery = '') =>
  renderToString(h(Gallery, { indexUrl: '/library.json', base: '/', records, facetData, subtitles, tableSubtitles: type === 'equipment' ? tableSubtitles : subtitles, ruleset: 'dnd-5e-2024', type, initialQuery }));
/** A row's cells as text, by the entry's name. */
const cells = (html: string, name: string): string[] => {
  const row = html.split('<tr').find((part) => part.includes(`>${name}</a>`)) ?? '';
  return [...row.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/g)].map((m) => textOf(m[1]!).trim());
};

/** An official entry's Rating cell: a dash, named for assistive technology. */
const NOT_REVIEWED = "— Official entries aren't reviewed";

describe('the library’s type lists (spec cases)', () => {
  it('creature/aboleth reads CR 10, Aberration, Large, AC 17, HP 150, SRD 5.2, under its subtitle', () => {
    const [, name, ...rest] = cells(list('creature'), 'Aboleth');
    expect(name).toBe('Aboleth Large Aberration, Lawful Evil');
    expect(rest).toEqual(['10', 'Aberration', 'Large', '17', '150', NOT_REVIEWED, 'SRD 5.2']);
  });

  it('spell/acid-arrow reads Level 2, Evocation glyph, Action pill, no flags, Wz Wizard pill', () => {
    const html = list('spell');
    const row = html.split('<tr').find((part) => part.includes('>Acid Arrow</a>'))!;
    expect(row).toContain('data-school="evocation"');
    expect(row).toContain('data-cast="action"');
    expect(row).toContain('title="Wizard"');
    const [, name, ...rest] = cells(html, 'Acid Arrow');
    expect(name).toMatch(/^Acid Arrow Level 2 Evocation \(Wizard\)$/);
    expect(rest).toEqual(['2', 'Ev Evocation', 'Action', '—', 'Wz Wizard', NOT_REVIEWED, 'SRD 5.2']);
  });

  it('keeps the full equipment group once on each row, and resolves extension names in Magic Items', () => {
    const record = records.find((r) => r.type === 'equipment' && r.id === 'wooden-stake')!;
    const equipment = list('equipment');
    const [, name, group] = cells(equipment, record.name);
    for (const item of records.filter((r) => r.type === 'equipment')) {
      expect(cells(equipment, item.name)[2], item.name).toBe(subtitles[item.url]);
    }
    expect(name).toBe(record.name);
    expect(group).toBe('Simple Melee Weapons');
    expect(subtitles[record.url]).toBe(group);
    const [, stake] = cells(list('item'), 'Ashwood Stake');
    expect(stake).toContain(`Weapon (${record.name})`);
    expect(stake).not.toContain('wooden-stake');
  });

  it('item/flame-tongue shows its rarity as text', () => {
    const html = list('item');
    const row = html.split('<tr').find((part) => part.includes('>Flame Tongue</a>'))!;
    expect(row).toMatch(/<span class="list-table__rarity" data-rarity="rare">Rare<\/span>/);
  });

  it('map/greencheck-tavern opens as cards with its diagram', () => {
    const html = list('map', '?f.ruleset=dnd-5e-2024');
    expect(html).toContain('data-view="cards"');
    const card = html.split('<article').find((part) => part.includes('>Greencheck Tavern</a>'))!;
    expect(card).toContain('<span class="media media--thumbnail media--diagram"><svg');
  });

  it('creature/scree-pika shows on a fresh list, with the HB tag, and is hidden on Official alone', () => {
    expect(list('creature', '?f.author=publisher')).not.toContain('>Scree Pika</a>');
    const shown = list('creature');
    const row = shown.split('<tr').find((part) => part.includes('>Scree Pika</a>'))!;
    expect(row).toContain('class="tag tag--short tag--homebrew');
  });

  it('creature CR 5–10 shows the creatures from CR 5 to 10', () => {
    const html = list('creature', '?f.stats.cr=5..10');
    const crs = [...html.matchAll(/<td class="list-table__cell[^"]* list-table__first list-table__number">([^<]+)<\/td>/g)].map((m) => Number(m[1]));
    expect(crs.length).toBeGreaterThan(0);
    for (const cr of crs) expect(cr >= 5 && cr <= 10).toBe(true);
  });

  it('gives every entry a subtitle', () => {
    const missing = Object.entries(subtitles).filter(([, text]) => text.trim() === '');
    expect(missing).toEqual([]);
  });
});
