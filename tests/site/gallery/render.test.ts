// The gallery island's markup (docs/site.md#gallery, docs/styling.md#accessibility), rendered to a string.
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { beforeAll, describe, expect, it } from 'vitest';
import Gallery from '../../../site/src/components/gallery/Gallery.tsx';
import { NO_FACET_DATA, type LibraryRecord } from '../../../site/src/lib/gallery/config.ts';
import { chipFacets, loadSchemas } from '../../../site/src/lib/gallery/facet-data.ts';
import registry from '../../../config/types.json' with { type: 'json' };
import { fixtureRecords, record, whole } from './helpers.ts';

let records: LibraryRecord[];
beforeAll(async () => {
  records = await fixtureRecords();
});

/** The gallery, with the whole ruleset in the ruleset set unless the query sets it, since the fixtures are homebrew. */
const render = (props: Record<string, unknown>) =>
  renderToString(
    h(Gallery, { indexUrl: '/library.json', base: '/ttrpg-library/', records, ...props, initialQuery: whole((props.initialQuery as string | undefined) ?? '') }),
  );

describe('Gallery', () => {
  it('shows a loading message until the index arrives', () => {
    expect(render({ records: undefined })).toContain('Loading the library');
  });

  it('lists the ruleset’s rules pages under a Rules heading after the filter menu (docs/site.md#gallery "Layout")', () => {
    const rules = [
      { title: 'Glossary', href: '/ttrpg-library/dnd-5e-2024/rules/glossary/' },
      { title: 'Extensions', href: '/ttrpg-library/dnd-5e-2024/rules/extensions/' },
    ];
    const html = render({ rules });
    const menu = html.slice(html.indexOf('<div class="gallery__menu"'), html.indexOf('<section class="gallery__results"'));
    expect(menu.indexOf('id="gallery-filters"')).toBeLessThan(menu.indexOf('class="gallery__rules"'));
    expect(menu).toMatch(/<nav class="gallery__rules" aria-labelledby="gallery-rules"><h2 id="gallery-rules" class="gallery__rules-heading">Rules<\/h2>/);
    const links = [...menu.matchAll(/<li><a href="([^"]*)">([^<]*)<\/a><\/li>/g)].map((m) => [m[2], m[1]]);
    expect(links).toEqual(rules.map((r) => [r.title, r.href]));
    expect(render({})).not.toContain('gallery__rules');
  });

  it('renders a card per result, with the type badge and card fields, and no art when there is none', () => {
    const html = render({});
    // The one example creature, the default type.
    expect(html.match(/<article class="card linked-card"/g)).toHaveLength(1);
    expect(html).toContain('data-type="creature"');
    expect(html).toContain('<dt>CR</dt><dd>2</dd>');
    expect(render({ initialQuery: '?f.type=spell' })).toContain('<dt>Level</dt><dd>1</dd>');
    expect(html).not.toContain('art-placeholder');
    expect(html).not.toContain('Art placeholder');
    expect(html).not.toContain('card__art');
    expect(render({ initialQuery: '?f.type=item' })).toContain('data-rarity="uncommon"');
  });

  it('shows art on a card only when the entry has it', () => {
    const withArt = records.map((r) =>
      r.id === 'cinder-hound' ? { ...r, image: 'assets/images/dnd-5e-2024/creature/cinder-hound.webp' } : r,
    );
    const html = render({ records: withArt });
    expect(html.match(/<img class="card__art"/g)).toHaveLength(1);
    expect(html).toMatch(/<img class="card__art" src="[^"]*cinder-hound\.webp" alt="Cinder Hound"/);
    expect(html).not.toContain('art-placeholder');
    expect(html).not.toContain('Art placeholder');
  });

  it("shows a map's diagram as its card's thumbnail, with its scale", () => {
    const diagram = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" class="diagram card__diagram" aria-hidden="true" focusable="false"><rect class="zone" x="0" y="0" width="5" height="5" /></svg>';
    const cistern = record({ id: 'sunken-cistern', type: 'map', name: 'Sunken Cistern', diagram, facets: { 'stats.scale': 'dungeon' } });
    const html = render({ records: [...records, cistern], initialQuery: '?f.type=map' });
    expect(html.match(/<article class="card linked-card"/g)).toHaveLength(1);
    expect(html).toContain(`<div class="card__thumbnail">${diagram}</div>`);
    expect(html).toContain('<dt>Scale</dt><dd>Dungeon</dd>');
    expect(html).not.toContain('card__art');
  });

  it('reads the repo’s chip fields from its schemas (docs/content-model.md#display)', () => {
    expect(chipFacets(registry as never, loadSchemas())).toEqual({
      'dnd-5e-2024/class': ['stats.hitDie'],
      'dnd-5e-2024/creature': ['stats.cr'],
      'dnd-5e-2024/feat': ['stats.category'],
      'dnd-5e-2024/item': ['stats.category'],
      'dnd-5e-2024/spell': ['stats.level', 'stats.school'],
    });
  });

  it('shows a chip field on a card as its label and value, a badge, and its filter values as chips', () => {
    const facetData = { ...NO_FACET_DATA, chips: { 'dnd-5e-2024/spell': ['stats.level', 'stats.school'] } };
    const html = render({ initialQuery: '?f.type=spell', facetData });
    expect(html).toContain('<li class="badge">Level: 1</li>');
    expect(html).not.toContain('Level: Level');
    expect(html).not.toContain('<dt>Level</dt>');
    expect(html).not.toContain('<dt>School</dt>');
    // School renders in a two-column grid of color-coded chips.
    expect(html).toMatch(/<fieldset class="menu__filter menu__filter--chips"><legend class="menu__label">School<\/legend><ul class="menu__chips menu__chips--cols-2"><li><button type="button" class="chip" aria-pressed="false" data-school="evocation">/);
    expect(html).not.toContain('<input type="checkbox" id="filter-stats-school-');
  });

  it('reads CR as a chip with its label, and keeps its range slider', () => {
    const facetData = { ...NO_FACET_DATA, chips: { 'dnd-5e-2024/creature': ['stats.cr'] } };
    const html = render({ initialQuery: '?f.type=creature', facetData });
    expect(html).toContain('<li class="badge">CR: 2</li>');
    expect(html).not.toContain('<dt>CR</dt>');
    expect(html).toContain('range-slider');
  });

  it('announces the result count in a polite live region', () => {
    expect(render({ initialQuery: '?f.type=class' })).toContain('<p role="status" class="gallery__count">2 entries</p>');
    expect(render({ initialQuery: '?f.type=spell' })).toContain('>1 entry</p>');
    expect(render({ initialQuery: '?q=zzzzqqq' })).toContain('>No entries match.</p>');
  });

  it('renders the menu flat: the Type dropdown, Sources, then the type’s filters, each labeled', () => {
    const html = render({ initialQuery: '?f.type=creature' });
    const menu = html.slice(html.indexOf('<div class="gallery__menu"'), html.indexOf('<section class="gallery__results"'));
    expect(menu).toContain('data-type="creature"');
    expect(menu).toMatch(/<div class="menu__type"><label for="gallery-type">Type<\/label><select id="gallery-type"><option value="dnd-5e-2024\/class">Classes \(2\)<\/option><option selected value="dnd-5e-2024\/creature">Creatures \(1\)<\/option>/);
    expect(menu.indexOf('gallery-type')).toBeLessThan(menu.indexOf('menu__sources'));
    expect(menu).toMatch(/<h2 id="menu-sources" class="menu__heading">Sources<\/h2>/);
    expect(menu).toContain('<fieldset class="menu__filter menu__filter--chips"><legend class="menu__label">Creature type</legend>');
    const legends = [...menu.matchAll(/<(?:legend|label) class="menu__label"[^>]*>([^<]+)</g)].map((m) => m[1]);
    expect(legends).toEqual(['CR', 'Creature type', 'Size', 'Damage immunities']);
    expect(menu).not.toContain('chevron" aria-hidden="true"></span>Creature');
  });

  it('heads the menu with search, the Type dropdown, then a toggle that opens the filters on phones and tablets', () => {
    const html = render({ initialQuery: '?q=frost' });
    expect(html).toMatch(/class="gallery__menu" data-type="creature"><div class="gallery__search" role="search"><label for="gallery-q">.*Search<\/label><input id="gallery-q" type="search" placeholder="Name" value="frost"\/><\/div><div class="menu__type">.*<\/div><button type="button" class="disclosure gallery__filters-toggle" aria-expanded="false" aria-controls="gallery-filters"><span class="chevron" aria-hidden="true"><\/span>.*<section id="gallery-filters" class="gallery__filters" aria-label="Filters">/);
    expect(html).not.toContain('data-open');
  });

  it('labels every control', () => {
    const html = render({ initialQuery: '?f.stats.cr=1..' });
    for (const id of ['gallery-q', 'gallery-type', 'gallery-sort', 'gallery-dir', 'filter-stats-immunities-damage-trigger']) {
      expect(html).toContain(`for="${id}"`);
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).toContain('aria-label="Minimum CR"');
    expect(html).toContain('aria-label="Maximum CR"');
    expect(html).toContain('In cart<span class="visually-hidden">: Cinder Hound</span>');
  });

  it('renders die icons for Hit Point Die chips and rarity accents for Rarity chips', () => {
    const cls = render({ initialQuery: '?f.type=class' });
    expect(cls).toContain('chip--die');
    expect(cls).toContain('icon--die');
    const item = render({ initialQuery: '?f.type=item' });
    expect(item).toContain('data-rarity="uncommon"');
  });

  it('leaves the set export to the page header (docs/site.md#page-header)', () => {
    const html = render({ initialQuery: '?f.type=spell' });
    expect(html).toContain('class="gallery__summary"');
    expect(html).not.toContain('set-actions');
  });

  it('links each card to its detail page', () => {
    expect(render({})).toContain('href="/ttrpg-library/dnd-5e-2024/creature/cinder-hound/"');
  });

  it('puts Official and Homebrew in Sources, showing Author/Source dropdowns only when Homebrew is checked, with no Ruleset filter', () => {
    const html = render({});
    const sources = html.slice(html.indexOf('<section class="menu__sources"'), html.indexOf('</section>', html.indexOf('<section class="menu__sources"')));
    expect(sources).toMatch(/Sources.*Official.*Homebrew/);
    expect(sources).not.toContain('menu__source-dropdowns');
    const withHb = render({ initialQuery: '?f.author=publisher,homebrew' });
    const hbSources = withHb.slice(withHb.indexOf('<section class="menu__sources"'), withHb.indexOf('</section>', withHb.indexOf('<section class="menu__sources"')));
    expect(hbSources).toContain('menu__source-dropdowns');
    expect(hbSources).toContain('Author');
    expect(html).not.toContain('Ruleset');
  });

  it('shows only its own ruleset’s entries, and offers only its types', () => {
    const stranger = { ...records[0]!, ruleset: 'other', id: 'stranger', name: 'Stranger Card', author: 'publisher' };
    const html = renderToString(h(Gallery, { indexUrl: '/library.json', base: '/ttrpg-library/', records: [...records, stranger], initialQuery: '?f.type=class', ruleset: 'dnd-5e-2024' }));
    expect(html).not.toContain('Stranger Card');
    expect(html.match(/<article class="card linked-card"/g)).toHaveLength(2);
  });

  it('starts a fresh Library on the official content alone: the two SRD classes, not the homebrew fixtures', () => {
    const html = renderToString(h(Gallery, { indexUrl: '/library.json', base: '/ttrpg-library/', records, initialQuery: '?f.type=class' }));
    expect(html.match(/<article class="card linked-card"/g)).toHaveLength(2);
    expect(html).not.toContain('Cinder Hound');
    expect(html).not.toContain('gallery__clear');
  });

  describe('SRD equipment and conditions as cards (docs/site.md#gallery "Cards")', () => {
    let all: LibraryRecord[];
    beforeAll(async () => {
      all = await fixtureRecords({ primitives: true });
    });
    const card = (html: string, name: string) => html.split('<article').find((part) => part.includes(`>${name}</a>`)) ?? '';
    const fresh = (initialQuery = '') => renderToString(h(Gallery, { indexUrl: '/library.json', base: '/ttrpg-library/', records: all, initialQuery }));

    it('shows on a fresh Library as official content, under its type', () => {
      const count = (type: string) => all.filter((r) => r.createdAt === null && r.type === type).length;
      expect(fresh('?f.type=condition').match(/<article class="card linked-card"/g)).toHaveLength(count('condition'));
      expect(fresh('?f.type=condition')).toContain('>Blinded</a>');
      expect(fresh('?f.type=equipment')).toContain('>Longsword</a>');
    });

    it('opens its section on the rules page, with the official star, no summary, and no source line', () => {
      const blinded = card(fresh('?f.type=condition'), 'Blinded');
      expect(blinded).toContain('href="/ttrpg-library/dnd-5e-2024/rules/conditions/#condition-blinded"');
      expect(blinded).toContain('aria-label="Official"');
      expect(blinded).not.toContain('card__summary');
      expect(blinded).not.toContain('card__source');
      expect(blinded).toContain('In cart');
    });

    it('sits under its type beside its custom entries, sorted with them', () => {
      const fading = record({ id: 'fading', type: 'condition', name: 'Fading', author: 'bardic-inspiration' });
      const html = renderToString(
        h(Gallery, { indexUrl: '/library.json', base: '/ttrpg-library/', records: [...all, fading], initialQuery: whole('?f.type=condition') }),
      );
      const names = [...html.matchAll(/<a class="card-link" href="[^"]*">([^<]+)<\/a>/g)].map((m) => m[1]);
      expect(names).toHaveLength(16);
      expect(names.indexOf('Fading')).toBe(names.indexOf('Exhaustion') + 1);
      expect(card(html, 'Fading')).toContain('card__summary');
    });

    it('takes its type\'s card fields from its stats and derived values', () => {
      const longsword = card(fresh('?f.type=equipment'), 'Longsword');
      expect(longsword).toContain('<dt>Cost (GP)</dt><dd>15</dd>');
    });
  });

  describe('where an entry comes from (#379)', () => {
    const official = (r: LibraryRecord): LibraryRecord => ({ ...r, source: 'SRD 5.2', author: 'publisher' });
    const card = (html: string, name: string) => html.split('<article').find((part) => part.includes(`>${name}</a>`)) ?? '';

    it('shows the source on its own line below the summary, not as a badge, and no line for an entry with none', () => {
      const withSource = records.map((r) => (r.id === 'frost-lance' ? { ...r, source: "Bardic's Compendium of Test Fixtures" } : r));
      const html = render({ records: withSource, initialQuery: '?f.type=spell' });
      const lance = card(html, 'Frost Lance');
      expect(lance).toMatch(/<ul class="card__badges"><li class="badge">Spell<\/li>/);
      expect(lance).toMatch(/<p class="card__summary">[^<]*<\/p><p class="card__source">Bardic(&#39;|')s Compendium of Test Fixtures<\/p>/);
      expect(html).not.toContain('badge--source');
      const bare = render({ records: records.map((r) => ({ ...r, source: null })), initialQuery: '?f.type=spell' });
      expect(bare).not.toContain('card__source');
    });

    it('stars official cards with an accessible name, and reserves the same slot on every other card', () => {
      const html = render({ records: records.map((r) => (r.id === 'cinder-hound' ? official(r) : r.id === 'frost-lance' ? { ...r, type: 'creature' } : r)) });
      const hound = card(html, 'Cinder Hound');
      const lance = card(html, 'Frost Lance');
      expect(hound).toMatch(/<span class="card__official"><span role="img" aria-label="Official" title="Official"><svg class="icon"/);
      expect(lance).toContain('<span class="card__official"></span>');
      // The name and the slot share one head on both cards, so the name's width never depends on the star.
      for (const part of [hound, lance]) expect(part).toMatch(/<div class="card__head"><h2 class="card__name"[^>]*>.*<\/h2><span class="card__official">/);
    });
  });
});
