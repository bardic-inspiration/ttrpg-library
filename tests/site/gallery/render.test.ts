// A type's list island's markup (docs/site/gallery.md#gallery, docs/styling.md#accessibility), rendered to a string.
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { beforeAll, describe, expect, it } from 'vitest';
import Gallery from '#site/components/gallery/Gallery.tsx';
import { FilterControl } from '#site/components/gallery/Filters.tsx';
import DataTable from '#site/components/shared/DataTable.tsx';
import { galleryConfig, type FacetData, type LibraryRecord, type Registry } from '#site/lib/gallery/config.ts';
import { chipFacets, loadSchemas } from '#site/lib/gallery/facet-data.ts';
import { createPath } from '#site/lib/gallery/library-url.ts';
import { libraryMenu } from '#site/lib/gallery/menu.ts';
import { parseQuery } from '#site/lib/gallery/state.ts';
import registry from '#config/types.json' with { type: 'json' };
import { fixtureRecords, record, whole } from './helpers.ts';

let records: LibraryRecord[];
beforeAll(async () => {
  records = await fixtureRecords();
});

const facetData: FacetData = { names: { 'class/wizard': 'Wizard', 'class/sorcerer': 'Sorcerer' }, groups: {}, publishers: {}, chips: {} };

/** The list, with the whole ruleset in the ruleset set unless the query sets it, since the fixtures are homebrew. */
const render = (props: Record<string, unknown>) =>
  renderToString(
    h(Gallery, { indexUrl: '/library.json', base: '/', records, facetData, ...props, initialQuery: whole((props.initialQuery as string | undefined) ?? '') }),
  );
describe('Create button', () => {
  it('shows in the hero only when the type has a create page', () => {
    const href = createPath('dnd-5e-2024', 'creature');
    const page = { ruleset: 'dnd-5e-2024', type: 'creature' };
    const hero = (html: string) => html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    expect(hero(render({ ...page, createHref: href }))).toContain(`href="${href}"`);
    expect(render(page)).not.toContain('type-list__create');
  });

  it('is offered for exactly the types whose registry entry has a form', () => {
    const forms = Object.entries(registry['dnd-5e-2024'].types as Record<string, { form?: string }>)
      .filter(([, config]) => typeof config.form === 'string')
      .map(([type]) => type)
      .sort();
    expect(forms).toEqual(['background', 'class', 'condition', 'creature', 'equipment', 'feat', 'item', 'species', 'spell', 'subclass']);
  });
});

const rows = (html: string) => html.match(/<tr data-type=/g)?.length ?? 0;
const cards = (html: string) => html.match(/<article class="card"/g)?.length ?? 0;
/** One row of a rendered table, by the entry's name. */
const row = (html: string, name: string) => html.split('<tr').find((part) => part.includes(`>${name}</a>`)) ?? '';
const card = (html: string, name: string) => html.split('<article').find((part) => part.includes(`>${name}</a>`)) ?? '';

describe('the list', () => {
  it('shows a loading message until the index arrives', () => {
    expect(render({ records: undefined })).toContain('Loading the library');
  });

  it('reserves the active bar for a filtered loading state and collapses it on a fresh phone list', () => {
    const loading = (initialQuery: string) => renderToString(h(Gallery, { indexUrl: '/library.json', base: '/', ruleset: 'dnd-5e-2024', type: 'spell', initialQuery }));
    expect(loading('')).toContain('<div class="active-filters" data-empty aria-hidden="true">');
    expect(loading('?f.stats.level=3')).toContain('<div class="active-filters" aria-hidden="true">');
    expect(loading('?q=fire')).toContain('role="status">Loading the library');
  });

  it('opens in its registry view: the creature table, the class cards', () => {
    const creatures = render({});
    expect(rows(creatures)).toBe(1);
    expect(cards(creatures)).toBe(0);
    expect(creatures).toContain('class="type-list__sheet" data-view="table"');
    const classes = render({ initialQuery: '?f.type=class' });
    expect(cards(classes)).toBe(2);
    expect(classes).toContain('data-view="cards"');
  });

  it('switches between Table and Cards with two pressed buttons', () => {
    const html = render({});
    expect(html).toMatch(/<div class="segmented type-list__layout--wide" role="group" aria-label="Layout"><button type="button" class="segmented__option" aria-pressed="true">.*Table<\/button><button type="button" class="segmented__option" aria-pressed="false">.*Cards<\/button><\/div>/);
  });

  it('announces its count line in a polite live region', () => {
    expect(render({ initialQuery: '?f.type=class' })).toContain('<span role="status" class="type-list__count">2 classes from 1 source</span>');
    expect(render({ initialQuery: '?f.type=spell' })).toContain('>1 spell from 1 source</span>');
    expect(render({ initialQuery: '?q=zzzzqqq' })).toContain('>0 of 1 creature</span>');
  });

  it('on a type’s page, shows that type alone, whatever the query names, with no Type dropdown', () => {
    const html = render({ ruleset: 'dnd-5e-2024', type: 'spell', initialQuery: '?f.type=creature' });
    expect(html).not.toContain('gallery-type');
    expect(html).toContain('>Frost Lance</a>');
    expect(html).not.toContain('Cinder Hound');
  });

  it('opens a type’s page with its hero, before the library loads too', () => {
    const page = { ruleset: 'dnd-5e-2024', type: 'spell', chapter: 'Bestiary & magic' };
    for (const html of [render(page), render({ ...page, records: undefined })]) {
      expect(html).toContain('Bestiary &amp; magic</p>');
      expect(html.match(/<h1\b[^>]*>Spells<\/h1>/g)).toHaveLength(1);
    }
  });

  it('has no menu sidebar, Filters panel, or Rules button (docs/site/gallery.md#gallery "The page")', () => {
    const html = render({ ruleset: 'dnd-5e-2024', type: 'creature' });
    for (const gone of ['gallery__menu', 'gallery__filters', 'gallery__rules', 'menu__sources']) expect(html).not.toContain(gone);
  });

  it('labels every control', () => {
    const html = render({ initialQuery: '?f.stats.cr=1..' });
    for (const id of ['gallery-q']) {
      expect(html).toContain(`for="${id}"`);
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).toContain('aria-controls="gallery-sort-popover"');
    expect(html).toContain('aria-controls="gallery-type-popover"');
    expect(html).toContain('<label for="gallery-q" class="visually-hidden">Filter creatures by name</label>');
    expect(html).toContain('aria-label="Sorted ascending; sort descending"');
    expect(html).toContain('aria-label="Add Cinder Hound to collection" aria-pressed="false"');
  });

  it('leaves the export to the Collection’s drawer (docs/site/collection.md#the-collection)', () => {
    expect(render({ initialQuery: '?f.type=spell' })).not.toContain('set-actions');
  });

  it('shows only its own ruleset’s entries, and offers only its types', () => {
    const stranger = { ...records[0]!, ruleset: 'other', id: 'stranger', name: 'Stranger Card', author: 'publisher' };
    const html = renderToString(h(Gallery, { indexUrl: '/library.json', base: '/', records: [...records, stranger], initialQuery: '?f.type=class', ruleset: 'dnd-5e-2024' }));
    expect(html).not.toContain('Stranger Card');
    expect(cards(html)).toBe(2);
  });

  it('starts a fresh list on the official content alone, with an empty active filters bar', () => {
    const html = renderToString(h(Gallery, { indexUrl: '/library.json', base: '/', records, initialQuery: '?f.type=class' }));
    expect(cards(html)).toBe(2);
    expect(html).not.toContain('Cinder Hound');
    expect(html).toContain('<div class="active-filters" data-empty></div>');
  });

  it('names the query for a name alone, with one reset action for either empty state', () => {
    const name = render({ initialQuery: '?q=zzzzqqq&f.author=publisher,homebrew' });
    const filtered = render({ initialQuery: '?q=zzzzqqq&f.stats.cr=1..2' });
    expect(name).toContain('<p class="no-results__title">No creatures match “zzzzqqq”</p>');
    expect(filtered).toContain('<p class="no-results__title">No creatures match</p>');
    for (const html of [name, filtered]) {
      expect(html.match(/>Clear all<\/button>/g)).toHaveLength(2);
      expect(rows(html)).toBe(0);
    }
  });

  it('reads the repo’s chip fields from its schemas (docs/content-model.md#display)', () => {
    expect(chipFacets(registry as never, loadSchemas())).toEqual({
      'dnd-5e-2024/class': ['stats.hitDie'],
      'dnd-5e-2024/creature': ['stats.cr'],
      'dnd-5e-2024/feat': ['stats.category'],
      'dnd-5e-2024/item': ['stats.category'],
      'dnd-5e-2024/spell': ['stats.level', 'stats.school'],
      'dnd-5e-2024/variant-rule': ['stats.mode', 'stats.domain', 'stats.complexity'],
    });
  });
});

describe('the table (docs/site/gallery.md#gallery "The table")', () => {
  it('has a bookmark, Name, the registry’s columns, then Source, each sortable but the bookmark', () => {
    const html = render({ ruleset: 'dnd-5e-2024', type: 'creature' });
    const heads = [...html.matchAll(/<th scope="col" class="list-table__head[^"]*"[^>]*>(.*?)<\/th>/g)].map((m) =>
      m[1]!
        .replace(/<span class="list-table__narrow-head">.*<\/span>$/, '')
        .replace(/<[^>]+>/g, '')
        .replace(/ [↑↓]$/, ''),
    );
    expect(heads).toEqual(['Collection', 'Name', 'CR', 'Type', 'Size', 'AC', 'HP', 'Source']);
    expect(html).toContain('aria-sort="ascending" data-sorted="true"><span class="list-table__wide-head"><button type="button" class="list-table__sort">CR<span aria-hidden="true"> ↑</span></button>');
  });

  it('reads a row’s cells: the name linking to its page with its subtitle, numbers right-aligned, the first column bold, the HB tag', () => {
    const html = render({ subtitles: { '/dnd-5e-2024/creature/cinder-hound/': 'Medium Monstrosity, Unaligned' } });
    const hound = row(html, 'Cinder Hound');
    expect(hound).toContain('<th scope="row" class="list-table__name"><a href="/dnd-5e-2024/creature/cinder-hound/">Cinder Hound</a><span class="list-table__subtitle" title="Medium Monstrosity, Unaligned">Medium Monstrosity, Unaligned</span></th>');
    expect(hound).toContain('<td class="list-table__cell list-table__col--shown list-table__first list-table__number">2</td>');
    expect(hound).toContain('<td class="list-table__cell list-table__col--rest">Monstrosity</td>');
    expect(hound).toContain('<span class="tag tag--short tag--homebrew list-table__hb" title="Homebrew"><span aria-hidden="true">HB</span><span class="visually-hidden">Homebrew</span></span>');
  });

  it('marks priority columns, so they hide as the table narrows', () => {
    const html = render({ initialQuery: '?f.type=item' });
    expect(html).toContain('list-table__head list-table__col--p2 list-table__col--rest"><button type="button" class="list-table__sort">Category');
    expect(html).toContain('list-table__head list-table__col--p1 list-table__col--rest"><button type="button" class="list-table__sort">Attunement');
  });

  it('reads a rarity as a dot and its label, and a spell’s flags as lettered squares', () => {
    const wand = row(render({ initialQuery: '?f.type=item' }), 'Wand of Frost Lances');
    expect(wand).toMatch(/<span class="list-table__rarity" data-rarity="uncommon">Uncommon<\/span>/);
    const flagged = records.map((r) => (r.id === 'frost-lance' ? { ...r, facets: { ...r.facets, 'stats.duration.concentration': true, 'stats.ritual': true } } : r));
    const lance = row(render({ records: flagged, initialQuery: '?f.type=spell' }), 'Frost Lance');
    expect(lance).toContain('<span class="list-table__flag" data-flag="c" title="Concentration"><span aria-hidden="true">C</span><span class="visually-hidden">Concentration</span></span>');
    expect(lance).toContain('data-flag="r" title="Ritual"><span aria-hidden="true">R</span>');
    expect(render({ initialQuery: '?f.type=spell' })).toContain('<th scope="col" class="list-table__head list-table__col--p1 list-table__col--rest">C · R</th>');
  });

  it('draws a class’s hit die as its die, named for assistive technology', () => {
    const config = galleryConfig({ 'dnd-5e-2024': (registry as unknown as Registry)['dnd-5e-2024']! });
    const info = config.types.get('dnd-5e-2024/class')!;
    const html = renderToString(h(DataTable, { layout: 'list', records: records.filter((r) => r.type === 'class'), columns: info.columns, subtitles: {}, sources: new Map(), sort: info.defaultSort }));
    expect(html).toMatch(/<span class="die list-table__die" data-die="d\d+" title="D\d+"><svg class="die__art"[^>]*aria-hidden="true"/);
    expect(html).toMatch(/<span class="visually-hidden">D\d+<\/span>/);
  });

  it('reads the spell’s school glyph, cast pill, and class abbreviation pills with accessible names, and a missing value as a dash', () => {
    const lance = row(render({ initialQuery: '?f.type=spell' }), 'Frost Lance');
    expect(lance).toContain('<span class="school-glyph" data-school="evocation" title="Evocation"><span aria-hidden="true">Ev</span><span class="visually-hidden">Evocation</span></span>');
    expect(lance).toContain('<span class="chip chip--neutral" data-cast="action">Action</span>');
    expect(lance).toContain('<span class="chip chip--neutral chip--abbr" title="Sorcerer"><span aria-hidden="true">So</span><span class="visually-hidden">Sorcerer</span></span>');
    expect(lance).toContain('<span class="chip chip--neutral chip--abbr" title="Wizard"><span aria-hidden="true">Wz</span><span class="visually-hidden">Wizard</span></span>');
    expect(lance).toContain('<span class="list-table__missing">—</span>');
  });

  it('groups spell rows into tbody sections by level (asc and desc), and renders flat rows for other sorts', () => {
    const spells: LibraryRecord[] = [
      record({ id: 'acid-splash', type: 'spell', name: 'Acid Splash', facets: { 'stats.level': 0, 'stats.school': 'evocation', 'stats.castingTime.unit': 'action' } }),
      record({ id: 'fire-bolt', type: 'spell', name: 'Fire Bolt', facets: { 'stats.level': 0, 'stats.school': 'evocation', 'stats.castingTime.unit': 'action' } }),
      record({ id: 'fireball', type: 'spell', name: 'Fireball', facets: { 'stats.level': 3, 'stats.school': 'evocation', 'stats.castingTime.unit': 'action' } }),
    ];
    const asc = render({ records: spells, initialQuery: '?f.type=spell&sort=stats.level:asc' });
    expect(asc.match(/<tbody>/g)).toHaveLength(2);
    expect(asc).toContain('<span class="list-table__group-title">Cantrips</span>');
    expect(asc).toContain('<span class="count count--plain">2 spells</span>');
    expect(asc).toContain('<span class="list-table__group-title">Level 3</span>');
    expect(asc).toContain('<span class="count count--plain">1 spell</span>');
    expect(asc.indexOf('Cantrips')).toBeLessThan(asc.indexOf('Level 3'));

    const desc = render({ records: spells, initialQuery: '?f.type=spell&sort=stats.level:desc' });
    expect(desc.indexOf('Level 3')).toBeLessThan(desc.indexOf('Cantrips'));

    for (const sort of ['name:asc', 'stats.school:asc', 'stats.castingTime.unit:asc', 'source:asc']) {
      const flat = render({ records: spells, initialQuery: `?f.type=spell&sort=${sort}` });
      expect(flat.match(/<tbody>/g)).toHaveLength(1);
      expect(flat).not.toContain('list-table__group-row');
    }
  });

  it('renders school glyphs inside school filter chips', () => {
    const config = galleryConfig({ 'dnd-5e-2024': (registry as unknown as Registry)['dnd-5e-2024']! });
    const state = parseQuery(whole('?f.type=spell'), config);
    const school = libraryMenu(config, state, records).filters.find((n) => n.def.path === 'stats.school')!;
    const html = renderToString(h(FilterControl, { node: school, filters: state.filters, onEnum: () => {}, onRange: () => {} }));
    expect(html).toContain('class="school-glyph school-glyph--chip" data-school="evocation" aria-hidden="true">Ev</span>Evocation');
  });

  it('renders statically without sort buttons or bookmarks, as the page does without JavaScript', () => {
    const config = galleryConfig({ 'dnd-5e-2024': (registry as unknown as Registry)['dnd-5e-2024']! });
    const info = config.types.get('dnd-5e-2024/creature')!;
    const html = renderToString(h(DataTable, { layout: 'list', records: records.filter((r) => r.type === 'creature'), columns: info.columns, subtitles: {}, sources: new Map(), sort: info.defaultSort }));
    expect(html).not.toContain('<button');
    expect(html).toContain('>Cinder Hound</a>');
    expect(html).toContain('aria-sort="ascending"');
  });

  it('shows the first column on a narrow screen without JavaScript, and no column menu', () => {
    const config = galleryConfig({ 'dnd-5e-2024': (registry as unknown as Registry)['dnd-5e-2024']! });
    const info = config.types.get('dnd-5e-2024/creature')!;
    const html = renderToString(h(DataTable, { layout: 'list', records: records.filter((r) => r.type === 'creature'), columns: info.columns, subtitles: {}, sources: new Map(), sort: { path: 'name', dir: 'asc' } }));
    expect(html).toContain(`list-table__col--shown list-table__first`);
    expect(html).not.toContain('list-table__picker');
  });
});

describe('the narrow table (docs/site/gallery.md#gallery "The table")', () => {
  const table = (sort: { path: string; dir: 'asc' | 'desc' }) => {
    const config = galleryConfig({ 'dnd-5e-2024': (registry as unknown as Registry)['dnd-5e-2024']! });
    const info = config.types.get('dnd-5e-2024/creature')!;
    return renderToString(
      h(DataTable, { layout: 'list', records: records.filter((r) => r.type === 'creature'), columns: info.columns, subtitles: {}, sources: new Map(), sort, onSort: () => {} }),
    );
  };
  const shownHeads = (html: string) => [...html.matchAll(/<th scope="col" class="list-table__head[^"]*list-table__col--shown[^"]*"/g)].length;

  it('marks one column shown and the rest hidden, with a column menu in the shown column’s header', () => {
    const html = table({ path: 'stats.cr', dir: 'asc' });
    expect(shownHeads(html)).toBe(1);
    expect(html).toMatch(/list-table__col--shown[^>]*>[^]*?<span class="list-table__narrow-head"><div class="list-table__picker">/);
    expect(html).toContain('list-table__col--rest');
    expect(html.match(/class="list-table__picker"/g)).toHaveLength(1);
  });

  it('keeps the sort button for wide screens beside the menu', () => {
    const html = table({ path: 'stats.cr', dir: 'asc' });
    expect(html).toContain('<span class="list-table__wide-head"><button type="button" class="list-table__sort">');
  });
});

describe('cards (docs/site/gallery.md#gallery "Cards")', () => {
  it('show the key line beside the bookmark, the name, the summary, and the source in the footer, with no type badge or star', () => {
    const html = render({ initialQuery: '?f.type=class' });
    expect(html).not.toContain('class="badge"');
    expect(html).not.toContain('Official');
    expect(html).toMatch(/<div class="card__top"><p class="card__key">[^<]+<\/p><button type="button" class="button button--ghost button--icon bookmark"/);
    expect(html).toContain('class="card__foot"');
  });

  it('show a homebrew card’s Homebrew tag and author', () => {
    const html = render({ initialQuery: '?f.type=spell' });
    // Spells open as a table; switch the fixture's type to cards by rendering classes' view.
    expect(html).toContain('tag--short');
    const wizardry = records.map((r) => (r.type === 'class' ? { ...r, author: 'bardic-inspiration', source: null } : r));
    const cardHtml = card(render({ records: wizardry, initialQuery: '?f.type=class' }), records.find((r) => r.type === 'class')!.name);
    expect(cardHtml).toMatch(/<p class="card__foot"><span class="tag tag--status tag--homebrew card__tag">Homebrew<\/span><span class="card__source">Uncollected homebrew · by bardic-inspiration<\/span><\/p>/);
  });

  it('show art only when the entry has it, and a map’s diagram as its thumbnail', () => {
    const withArt = records.map((r) => (r.type === 'class' ? { ...r, image: 'assets/images/x.webp' } : r));
    expect(render({ records: withArt, initialQuery: '?f.type=class' })).toMatch(/<img class="media media--art" src="\/assets\/images\/x\.webp"/);
    const diagram = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" class="diagram card__diagram" aria-hidden="true" focusable="false"><rect class="zone" x="0" y="0" width="5" height="5" /></svg>';
    const cistern = record({ id: 'sunken-cistern', type: 'map', name: 'Sunken Cistern', diagram, facets: { 'stats.scale': 'dungeon' } });
    const html = render({ records: [...records, cistern], initialQuery: '?f.type=map', subtitles: { [cistern.url]: 'Dungeon map' } });
    expect(cards(html)).toBe(1);
    expect(html).toContain(`<span class="media media--thumbnail media--diagram">${diagram}</span>`);
    expect(html).toContain('<p class="card__subtitle">Dungeon map</p>');
    expect(html).not.toContain('media--art');
  });

  it('name the type in the eyebrow and read a subtitle that only names the type as the card line', () => {
    const html = render({ initialQuery: '?f.type=class', subtitles: Object.fromEntries(records.filter((r) => r.type === 'class').map((r) => [r.url, 'Class'])) });
    expect(html).toContain('<p class="card__key">Class</p>');
    expect(html).toMatch(/<p class="card__subtitle">Hit Die: <span class="die" data-die="d\d+".*?<\/span><\/p>/);
  });

  it('put the card line before a subtitle that says more than the type', () => {
    const html = render({ initialQuery: '?f.type=class', subtitles: Object.fromEntries(records.filter((r) => r.type === 'class').map((r) => [r.url, 'A martial class'])) });
    expect(html).toMatch(/<p class="card__subtitle">Hit Die: <span class="die" data-die="d\d+".*?<\/span> · A martial class<\/p>/);
  });
});
