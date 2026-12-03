// Former type keys (docs/site.md#redirects): old URLs, print keys, and type filters keep working.
import { describe, expect, it } from 'vitest';
import { NO_FACET_DATA, galleryConfig } from '../../site/src/lib/gallery/config.ts';
import { parseQuery, toQuery, typeConfig, withoutType } from '../../site/src/lib/gallery/state.ts';
import { selectEntries } from '../../site/src/lib/print-run.ts';
import { parsePrintQuery } from '../../site/src/lib/print.ts';
import { defaultType, homeRuleset, homeScript, landingScript, pageRuleset, pageType, rulesetRegistry } from '../../site/src/lib/gallery/library-url.ts';
import { currentKey, formerTypes, redirectScript, typeAliases } from '../../site/src/lib/redirects.ts';
import { fixtureRecords, registry, whole } from './gallery/helpers.ts';

const reg = await registry();
const records = await fixtureRecords();

describe('former type keys', () => {
  it('come from the registry: magic-item is now item', () => {
    expect(formerTypes(reg)).toEqual([{ ruleset: 'dnd-5e-2024', from: 'magic-item', to: 'item' }]);
    expect(typeAliases(reg, 'dnd-5e-2024')).toEqual({ 'magic-item': 'item' });
    expect(typeAliases(reg, 'another-ruleset')).toEqual({});
  });

  it('map an old entry key to the current one and leave others alone', () => {
    const aliases = typeAliases(reg);
    expect(currentKey('magic-item/wand-of-frost-lances', aliases)).toBe('item/wand-of-frost-lances');
    expect(currentKey('spell/frost-lance', aliases)).toBe('spell/frost-lance');
    expect(currentKey('no-slash', aliases)).toBe('no-slash');
  });

  it('let an old print key print the entry', () => {
    const selection = selectEntries(parsePrintQuery('?ids=magic-item/wand-of-frost-lances'), records, reg, NO_FACET_DATA);
    expect(selection.records.map((r) => `${r.type}/${r.id}`)).toEqual(['item/wand-of-frost-lances']);
    expect(selection.missing).toEqual([]);
  });

  it('let an old type filter select the renamed type', () => {
    const home = galleryConfig(reg);
    expect(parseQuery('?f.type=magic-item', home).filters.get('type')).toEqual({ kind: 'enum', values: ['dnd-5e-2024/item'] });
    expect(selectEntries(parsePrintQuery(whole('?f.type=magic-item')), records, reg, NO_FACET_DATA).records.map((r) => r.id)).toEqual([
      'wand-of-frost-lances',
    ]);
  });
});

describe('redirect pages', () => {
  type Page = { getStaticPaths: (options: never) => Promise<unknown> | unknown };
  type Paths = { params: Record<string, string>; props: { moved?: string | { to: string } } }[];
  const paths = async (page: Promise<unknown>) => ((await ((await page) as Page).getStaticPaths({} as never)) as Paths);

  it('cover every old detail URL of a renamed type', async () => {
    const detailPaths = await paths(import('../../site/src/pages/[ruleset]/[type]/[id].astro'));
    const items = detailPaths.filter((p) => p.params.type === 'item');
    const moved = detailPaths.filter((p) => p.params.type === 'magic-item');
    expect(items.length).toBeGreaterThan(0);
    expect(moved.map((p) => p.params.id).sort()).toEqual(items.map((p) => p.params.id).sort());
    const wand = moved.find((p) => p.params.id === 'wand-of-wonder')!;
    expect((wand.props.moved as { to: string }).to).toMatch(/\/dnd-5e-2024\/item\/wand-of-wonder\/$/);
  }, 30_000);

  it('give each ruleset its landing page, each type its page, and send a former type’s page to the current type’s', async () => {
    const rulesetPaths = await paths(import('../../site/src/pages/[ruleset]/index.astro'));
    expect(rulesetPaths.map((p) => p.params.ruleset)).toEqual(['dnd-5e-2024']);
    const typePaths = await paths(import('../../site/src/pages/[ruleset]/[type]/index.astro'));
    const moved = (type: string) => typePaths.find((p) => p.params.type === type)?.props.moved;
    for (const type of Object.keys(reg['dnd-5e-2024']!.types)) {
      expect(typePaths.map((p) => p.params.type), type).toContain(type);
      expect(moved(type), type).toBeUndefined();
    }
    expect(moved('magic-item')).toBe('/dnd-5e-2024/item/');
  });
});

describe('a type’s page (docs/site.md#gallery)', () => {
  const home = galleryConfig(rulesetRegistry(reg, 'dnd-5e-2024'));
  const spells = typeConfig(home, 'dnd-5e-2024/spell');
  const creatures = typeConfig(home, 'dnd-5e-2024/creature');

  it('opens on its type in its registry defaultSort, ignoring a type the query names', () => {
    expect(parseQuery(withoutType('?f.type=dnd-5e-2024/creature&f.stats.level=3'), spells).filters.get('type')).toEqual({
      kind: 'enum',
      values: ['dnd-5e-2024/spell'],
    });
    expect(parseQuery('', creatures).sort).toEqual({ path: 'stats.cr', dir: 'asc' });
  });

  it('writes its query without the type or its default sort', () => {
    const state = parseQuery('?f.stats.level=3', spells);
    expect(withoutType(toQuery(state, spells))).toBe('?f.stats.level=3');
    expect(withoutType(toQuery(parseQuery('', creatures), creatures))).toBe('');
    expect(withoutType(toQuery(parseQuery('?sort=name:asc', creatures), creatures))).toBe('?sort=name:asc');
  });

  it('drops every type parameter, written or encoded, and keeps the rest in order', () => {
    expect(withoutType('?q=frost&f.type=spell&f%2Etype=x&sort=name:desc')).toBe('?q=frost&sort=name:desc');
    expect(withoutType('?f.type=spell')).toBe('');
    expect(withoutType('')).toBe('');
  });

  it('is the page a path names when its type is registered', () => {
    expect(pageType(reg, 'dnd-5e-2024/spell/')).toBe('spell');
    expect(pageType(reg, 'dnd-5e-2024/magic-item/')).toBeUndefined();
    expect(pageType(reg, 'dnd-5e-2024/spell/fireball/')).toBeUndefined();
    expect(pageType(reg, 'dnd-5e-2024/rules/')).toBeUndefined();
    expect(pageType(reg, 'dnd-5e-2024/')).toBeUndefined();
  });
});

describe('an old Library link (docs/site.md#redirects)', () => {
  const BASE = '/ttrpg-library/';
  const run = (script: string, search: string, hash = '') => {
    let went: string | undefined;
    new Function('location', script)({ search, hash, replace: (next: string) => (went = next) });
    return went;
  };
  const landing = (search: string, hash = '') => run(landingScript(BASE, reg, 'dnd-5e-2024'), search, hash);

  it('opens the type its f.type names, with the rest of the query and the fragment', () => {
    expect(landing('?f.type=dnd-5e-2024/spell&f.stats.level=3')).toBe('/ttrpg-library/dnd-5e-2024/spell/?f.stats.level=3');
    expect(landing('?sort=stats.cr:desc&f.ruleset=dnd-5e-2024&f.type=dnd-5e-2024/creature', '#x')).toBe(
      '/ttrpg-library/dnd-5e-2024/creature/?sort=stats.cr:desc&f.ruleset=dnd-5e-2024#x',
    );
  });

  it('reads a bare, encoded, upper-case, or former type, and the first value it knows', () => {
    expect(landing('?f.type=spell')).toBe('/ttrpg-library/dnd-5e-2024/spell/');
    expect(landing('?f.type=dnd-5e-2024%2FSpell')).toBe('/ttrpg-library/dnd-5e-2024/spell/');
    expect(landing('?f.type=magic-item')).toBe('/ttrpg-library/dnd-5e-2024/item/');
    expect(landing('?f.type=gone,feat&f.type=spell')).toBe('/ttrpg-library/dnd-5e-2024/feat/');
    expect(landing('?f.type=other-ruleset/spell')).toBe('/ttrpg-library/dnd-5e-2024/creature/');
  });

  it('opens the defaultType page with a search, a sort, or a filter and no type it knows', () => {
    expect(defaultType(reg, 'dnd-5e-2024')).toBe('creature');
    expect(landing('?q=frost')).toBe('/ttrpg-library/dnd-5e-2024/creature/?q=frost');
    expect(landing('?f.stats.cr=2..8&sort=name:desc')).toBe('/ttrpg-library/dnd-5e-2024/creature/?f.stats.cr=2..8&sort=name:desc');
    expect(landing('?f.ruleset=')).toBe('/ttrpg-library/dnd-5e-2024/creature/?f.ruleset=');
  });

  it('leaves a bare landing URL, or one with no Library parameter, where it is', () => {
    expect(landing('')).toBeUndefined();
    expect(landing('', '#rules')).toBeUndefined();
    expect(landing('?utm_source=x')).toBeUndefined();
  });

  it('reaches the spell page on level 3 from /, by way of the landing page', () => {
    const home = run(homeScript(BASE, reg), '?f.ruleset=dnd-5e-2024&f.type=dnd-5e-2024/spell&f.stats.level=3')!;
    expect(home).toBe('/ttrpg-library/dnd-5e-2024/?f.ruleset=dnd-5e-2024&f.type=dnd-5e-2024/spell&f.stats.level=3');
    const query = home.slice(home.indexOf('?'));
    const to = landing(query)!;
    expect(to).toBe('/ttrpg-library/dnd-5e-2024/spell/?f.ruleset=dnd-5e-2024&f.stats.level=3');
    const spells = typeConfig(galleryConfig(rulesetRegistry(reg, 'dnd-5e-2024')), 'dnd-5e-2024/spell');
    expect(parseQuery(withoutType(to.slice(to.indexOf('?'))), spells).filters.get('stats.level')).toEqual({ kind: 'enum', values: ['3'] });
  });
});

describe('the home URL (docs/site.md#redirects)', () => {
  const two = { ...reg, other: { ...reg['dnd-5e-2024']!, label: 'Other' } } as typeof reg;
  const run = (search: string, hash = '') => {
    let went = '';
    new Function('location', homeScript('/ttrpg-library/', two))({ search, hash, replace: (next: string) => (went = next) });
    return went;
  };

  it('opens the home ruleset’s landing page, the registry’s first, with the query and fragment', () => {
    expect(homeRuleset(reg)).toBe('dnd-5e-2024');
    expect(run('')).toBe('/ttrpg-library/dnd-5e-2024/');
    expect(run('?q=frost', '#x')).toBe('/ttrpg-library/dnd-5e-2024/?q=frost#x');
  });

  it('opens the landing page of the ruleset an old link’s f.ruleset names first, when it is registered', () => {
    expect(run('?f.ruleset=other&f.type=other/spell')).toBe('/ttrpg-library/other/?f.ruleset=other&f.type=other/spell');
    expect(run('?f.ruleset=Other,dnd-5e-2024')).toBe('/ttrpg-library/other/?f.ruleset=Other,dnd-5e-2024');
    expect(run('?f.ruleset=gone')).toBe('/ttrpg-library/dnd-5e-2024/?f.ruleset=gone');
    expect(run('?f.ruleset=')).toBe('/ttrpg-library/dnd-5e-2024/?f.ruleset=');
  });

  it('knows a page’s ruleset by its first path segment', () => {
    expect(pageRuleset(reg, 'dnd-5e-2024/spell/fireball/')).toBe('dnd-5e-2024');
    expect(pageRuleset(reg, 'dnd-5e-2024/')).toBe('dnd-5e-2024');
    expect(pageRuleset(reg, 'about/')).toBeUndefined();
    expect(pageRuleset(reg, '')).toBeUndefined();
  });
});

describe('the redirect script', () => {
  const run = (to: string, search: string, hash = '') => {
    let went = '';
    new Function('location', redirectScript(to))({ search, hash, replace: (next: string) => (went = next) });
    return went;
  };

  it('adds the old URL’s query after the new one’s, so the reader’s parameters win, and keeps the fragment', () => {
    expect(run('/ttrpg-library/dnd-5e-2024/item/wand/', '?x=1', '#a')).toBe('/ttrpg-library/dnd-5e-2024/item/wand/?x=1#a');
    expect(run('/ttrpg-library/?f.type=creature', '?f.stats.cr=2..8&sort=name:desc')).toBe(
      '/ttrpg-library/?f.type=creature&f.stats.cr=2..8&sort=name:desc',
    );
    expect(run('/ttrpg-library/?f.type=creature', '')).toBe('/ttrpg-library/?f.type=creature');
    const state = parseQuery('?sort=stats.cr:asc&f.type=creature&sort=name:desc', galleryConfig(reg));
    expect(state.sort).toEqual({ path: 'name', dir: 'desc' });
  });
});
