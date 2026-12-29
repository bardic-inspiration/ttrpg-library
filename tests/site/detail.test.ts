import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it, vi } from 'vitest';
import registryJson from '#config/types.json' with { type: 'json' };
import { validateLibrary } from '#scripts/validate/index.ts';
import { PROJECT_ROOT } from '#scripts/validate/schema.ts';
import { createPath } from '#site/lib/gallery/library-url.ts';
import EntryActions from '#site/components/detail/EntryActions.tsx';
import EntryDetail from '#site/components/detail/EntryDetail.astro';
import EntryMargin from '#site/components/detail/EntryMargin.astro';
import EntryTemplate from '#site/components/templates/EntryTemplate.astro';
import { copyLink } from '#site/lib/shared/copy-link.ts';
import { heroEyebrow, heroSubtitle, provenance, splitNameHeader } from '#site/lib/detail/detail.ts';
import type { Registry } from '#site/lib/gallery/config.ts';
import { entryNames, loadLibrary, refPaths, type Entry } from '#site/lib/data/library.ts';
import { buildMarginIndex } from '#site/lib/detail/margin.ts';
import { createContainer } from '#tests/support/container.ts';
import { fixtureLibrary, textOf } from '#tests/support/library-fixtures.ts';

const registry = registryJson as unknown as Registry;
const lib = await fixtureLibrary();
const fixtureMargin = buildMarginIndex(lib.all, [], registry);

async function render(id: string): Promise<string> {
  const loaded = lib.byId(id);
  const container = await createContainer();
  return container.renderToString(EntryDetail, {
    props: { loaded, names: lib.names, targets: fixtureMargin.targets, similar: fixtureMargin.similarFor(loaded) },
  });
}

describe('detail page (docs/site/detail.md#detail-page)', () => {
  it('links Frost Lance to the wand that casts it, and the wand to Frost Lance', async () => {
    const spell = await render('frost-lance');
    expect(textOf(spell)).toContain('Cast by · 1 Wand of Frost Lances');
    expect(spell).toMatch(/<a href="[^"]*\/dnd-5e-2024\/item\/wand-of-frost-lances\/"[^>]*><span class="entry-row__name">Wand of Frost Lances<\/span>/);
    const wand = await render('wand-of-frost-lances');
    expect(textOf(wand)).toContain('Casts · 1 Frost Lance');
    expect(wand).toMatch(/<a href="[^"]*\/dnd-5e-2024\/spell\/frost-lance\/"[^>]*><span class="entry-row__name">Frost Lance<\/span>/);
  });

  it('links each spell in an item card’s Spells list', async () => {
    const wand = await render('wand-of-frost-lances');
    expect(wand).toMatch(/<li[^>]*><a class="ref-link" href="[^"]*\/dnd-5e-2024\/spell\/frost-lance\/">Frost Lance<\/a> \(1 charge; \+5 to hit\)<\/li>/);
  });

  it('keeps one list per label with the page’s source first and different sources colored and tagged (no separate Homebrew section)', async () => {
    const html = await render('sorcerer');
    expect(html).not.toContain('homebrew-heading');
    const margin = html.slice(html.indexOf('<aside class="entry-margin"'));
    expect(textOf(margin)).toContain('Spells · 1');
    expect(margin).toMatch(/<li class="entry-row entry-row--homebrew" data-type="spell"><a href="[^"]*\/dnd-5e-2024\/spell\/frost-lance\/"><span class="entry-row__name">Frost Lance<\/span>/);
    expect(margin).toContain('<span class="tag tag--status tag--homebrew">Homebrew</span><span>Uncollected homebrew</span>');

    // On a homebrew page, official targets read in green with Official tags, while same-source targets carry no tag.
    const spell = await render('frost-lance');
    const spellMargin = spell.slice(spell.indexOf('<aside class="entry-margin"'));
    expect(textOf(spellMargin)).toContain('Classes · 2');
    expect(spellMargin).toMatch(/<li class="entry-row entry-row--official" data-type="class"><a href="[^"]*\/dnd-5e-2024\/class\/sorcerer\/"><span class="entry-row__name">Sorcerer<\/span>/);
    expect(spellMargin).toContain('<span class="tag tag--status tag--official">Official</span><span>SRD 5.2</span>');
    expect(spellMargin).toMatch(/<li class="entry-row" data-type="item"><a href="[^"]*\/dnd-5e-2024\/item\/wand-of-frost-lances\/">/);
  });

  it('shows the hero, template without repeated name, ability strip, and lore, with no art frame when there is no art', async () => {
    const html = await render('cinder-hound');
    const text = textOf(html);
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>Cinder Hound<\/h1>/);
    expect(html).not.toMatch(/<h[2-6][^>]*>Cinder Hound<\/h[2-6]>/);
    expect(html).not.toContain('statblock-header');
    // The creature type is in the subtitle, so the eyebrow leaves it out.
    expect(html).toContain('>Creature · CR 2<');
    expect(html).toContain('Medium Monstrosity, Unaligned');
    expect(text).toContain('A soot-black hunting hound');
    expect(html).not.toContain('media--art');
    expect(html).not.toContain('page-hero__art');
    expect(text).not.toContain('Art placeholder');
    expect(text).toContain('HP 32 (5d8 + 10)');
    expect(html).toContain('ability-strip');
    expect(html).not.toContain('ability-table');
    expect(html).toMatch(/class="lore[^"]*"[^>]*>\s*<p>Bred in the forges/);
  });

  it('shows the art frame when the entry has art', async () => {
    const loaded = lib.byId('cinder-hound');
    const container = await createContainer();
    const html = await container.renderToString(EntryDetail, {
      props: {
        loaded: { ...loaded, entry: { ...loaded.entry, image: 'assets/images/dnd-5e-2024/creature/cinder-hound.webp' } },
        names: lib.names,
        targets: fixtureMargin.targets,
      },
    });
    expect(html).toContain('page-hero__art');
    expect(html).toMatch(/<img class="media media--art" src="[^"]*cinder-hound\.webp" alt="Cinder Hound"/);
  });

  it('orders the hero in the sheet: eyebrow, h1 name, subtitle, summary, actions, then the source and rating, with no tag links', async () => {
    const container = await createContainer();
    const html = await container.renderToString(EntryDetail, {
      props: { loaded: lib.byId('cinder-hound'), names: lib.names, targets: fixtureMargin.targets },
      slots: { actions: '<div class="actions-slot-probe"></div>', rating: '<div class="rating-slot-probe"></div>' },
    });
    expect(html).not.toContain('f.tags.');
    expect(html).not.toMatch(/>Tags</);
    expect(html).not.toContain('entry-detail__type');
    expect(html.indexOf('page-hero')).toBeGreaterThan(html.indexOf('class="sheet entry-sheet"'));
    const hero = html.slice(html.indexOf('page-hero'), html.indexOf('</header>'));
    const positions = ['page-hero__eyebrow', '<h1', 'page-hero__subtitle', 'page-hero__summary', 'actions-slot-probe', 'source-credit', 'rating-slot-probe'].map((s) =>
      hero.indexOf(s),
    );
    expect(positions.every((p) => p >= 0)).toBe(true);
    for (let i = 1; i < positions.length; i++) expect(positions[i]).toBeGreaterThan(positions[i - 1]!);
  });

  it('names the source in the hero (docs/site/detail.md#detail-page, docs/site/components.md#component-reference)', async () => {
    const band = (html: string) => {
      const m = html.match(/<a class="(source-credit)" href="([^"]*)">([\s\S]*?)<\/a>/);
      return m && { class: m[1], href: m[2], text: textOf(m[3] ?? '').replace(/\s+/g, ' ').trim() };
    };
    // An SRD page: the author "publisher" reads as the ruleset's publisher.
    expect(band(await render('sorcerer'))).toEqual({
      class: 'source-credit',
      href: '/dnd-5e-2024/sources/srd-5-2/',
      text: 'Official SRD 5.2 by Wizards of the Coast',
    });
    // Homebrew without a source reads as its author's Uncollected homebrew.
    expect(band(await render('cinder-hound'))).toEqual({
      class: 'source-credit',
      href: '/dnd-5e-2024/sources/uncollected-bardic-inspiration/',
      text: 'Homebrew Uncollected homebrew by bardic-inspiration',
    });
    // A homebrew entry in a source names it.
    const loaded = lib.byId('cinder-hound');
    const container = await createContainer();
    const sourced = await container.renderToString(EntryDetail, {
      props: { loaded: { ...loaded, entry: { ...loaded.entry, source: "Bardic's Compendium of Test Fixtures" } }, names: lib.names, targets: fixtureMargin.targets },
    });
    expect(band(sourced)).toMatchObject({
      href: '/dnd-5e-2024/sources/bardic-s-compendium-of-test-fixtures/',
      text: "Homebrew Bardic's Compendium of Test Fixtures by bardic-inspiration",
    });
  });

  it('places the provenance line at the foot of the sheet, without source issues or GitHub links', async () => {
    const { meta } = lib.byId('cinder-hound').entry;
    expect(meta.source.issues!.length).toBeGreaterThan(0);
    const html = await render('cinder-hound');
    expect(textOf(html)).toContain(`Added ${meta.createdAt}.`);
    expect(textOf(html)).not.toMatch(/From #\d/);
    expect(html).not.toContain('github.com');
    const sheetEnd = html.indexOf('</article>');
    const provAt = html.indexOf('entry-detail__provenance');
    expect(provAt).toBeGreaterThan(html.indexOf('entry-body'));
    expect(provAt).toBeLessThan(sheetEnd);
  });

  it('renders each label’s links in the margin under a small uppercase label with its count and entry rows (no disclosures)', async () => {
    const html = await render('frost-lance');
    const margin = html.slice(html.indexOf('<aside class="entry-margin"'));
    expect(margin).not.toContain('<details');
    expect(margin).not.toContain('role="tablist"');
    expect(margin).toMatch(/<h2 class="section-heading section-heading--margin[^"]*" id="margin-cast-by">Cast by · <span class="count count--plain"[^>]*>1<\/span><\/h2>/);
    expect(margin).toContain('class="entry-rows entry-margin__rows');
  });

  it('credits an imported entry\'s author, source, and license (docs/content-model.md#meta)', async () => {
    const loaded = lib.byId('cinder-hound');
    const license = { id: 'CC-BY-4.0', author: 'A. Author', url: 'https://example.com/hounds' };
    const entry = { ...loaded.entry, meta: { createdAt: '2026-11-17', source: { kind: 'import', issues: [7], license } } };
    expect(provenance(entry).credit).toEqual({
      author: 'A. Author',
      source: 'https://example.com/hounds',
      license: 'Creative Commons Attribution 4.0 International',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/legalcode',
    });
    const container = await createContainer();
    const html = await container.renderToString(EntryDetail, { props: { loaded: { ...loaded, entry }, names: lib.names, targets: lib.targets } });
    expect(textOf(html)).toContain('Adapted from a work by A. Author, licensed under Creative Commons Attribution 4.0 International.');
    expect(html).toContain('href="https://example.com/hounds"');
    expect(html).toContain('href="https://creativecommons.org/licenses/by/4.0/legalcode"');
    expect(provenance(loaded.entry).credit).toBeUndefined();
  });

  // #295: an implicit grid track is sized `auto`, so it grew to a wide table's min-content
  // width and the whole page scrolled sideways. A `minmax(0, 1fr)` track keeps every child
  // to the page's width, and a wide table scrolls inside its own box (docs/site/templates.md#templates).
  it.each([
    ['detail/EntrySheet.astro', 'entry-body'],
    ['templates/parts/Accordion.astro', 'accordion__body'],
    ['templates/parts/PageComponents.astro', 'page-components'],
  ])('%s sizes .%s to its container, never to a wide table', (file, name) => {
    const source = readFileSync(new URL(`../../site/src/components/${file}`, import.meta.url), 'utf8');
    const rule = source.match(new RegExp(`\\.${name} \\{([^}]*)\\}`))?.[1] ?? '';
    expect(rule).toContain('display: grid;');
    expect(rule).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\);/);
  });

  // #299: a property line's label column took its widest label ("Saving Throw Proficiencies"),
  // so at 320px the values column couldn't fit its longest word. The label column now starts at
  // its min-content width and grows to max-content only while the values still fit.
  it('lets property-line labels wrap before the values overflow', () => {
    const source = readFileSync(new URL('../../site/src/components/shared/styles/facts.css', import.meta.url), 'utf8');
    const rule = source.match(/\.facts\[data-layout='lines'\] \{([^}]*)/)?.[1] ?? '';
    expect(rule).toMatch(/grid-template-columns:\s*minmax\(min-content,\s*max-content\)\s+minmax\(min-content,\s*1fr\);/);
  });

  // #299: "Antipathy/Sympathy" has no break point, so its heading set the page's width at 320px.
  it('lets the name break after a slash', async () => {
    const loaded = lib.byId('cinder-hound');
    const container = await createContainer();
    const html = await container.renderToString(EntryDetail, {
      props: { loaded: { ...loaded, entry: { ...loaded.entry, name: 'Cinder/Ash Hound' } }, names: lib.names, targets: lib.targets },
    });
    expect(html).toMatch(/<h1[^>]*>Cinder\/<wbr[^>]*>Ash Hound<\/h1>/);
  });

  it('keeps the ability table in print and capture modes, and renders the ability strip on screen', async () => {
    const loaded = lib.byId('cinder-hound');
    const container = await createContainer();
    const screen = await container.renderToString(EntryTemplate, { props: { ...loaded, names: lib.names, mode: 'screen' } });
    const print = await container.renderToString(EntryTemplate, { props: { ...loaded, names: lib.names, mode: 'print' } });
    const capture = await container.renderToString(EntryTemplate, { props: { ...loaded, names: lib.names, mode: 'capture' } });
    expect(screen).toContain('ability-strip');
    expect(screen).not.toContain('ability-table');
    expect(print).toContain('ability-table');
    expect(print).not.toContain('ability-strip');
    expect(capture).toContain('ability-table');
    expect(capture).not.toContain('ability-strip');
  });
});

describe('detail page cases and invariants (docs/site/detail.md#detail-page)', async () => {
  const library = await validateLibrary(join(PROJECT_ROOT, 'content'));
  const entries = [...library.entries, ...library.components].map(({ entry }) => entry as unknown as Entry);
  const all = loadLibrary(entries, library.rules);
  const names = entryNames(all, library.rules);
  const paths = refPaths(library.rules, all);
  const margin = buildMarginIndex(all, library.rules, registry);
  const byKey = (key: string) => all.find(({ entry }) => `${entry.type}/${entry.id}` === key)!;
  const renderReal = async (key: string) => {
    const loaded = byKey(key);
    const container = await createContainer();
    return container.renderToString(EntryDetail, {
      props: { loaded, names, paths, targets: margin.targets, similar: margin.similarFor(loaded) },
    });
  };

  it('omits the current entry from both lists while retaining its target for other pages', async () => {
    const key = 'character/boronias';
    const self = margin.targets.get(key)!;
    const html = await renderReal(key);
    const aside = html.slice(html.indexOf('<aside class="entry-margin"'));
    expect(aside).not.toContain(`href="/${self.path}"`);
    expect(margin.targets.get(key)).toBe(self);
  });

  it('puts structured destinations before the body and in the rail, once in each navigation', async () => {
    for (const [key, target] of [
      ['class/wizard', 'class-feature-wizard-spellcasting'],
      ['module/library-anomalies', 'section-hook-2'],
      ['species/elf', 'species-trait-elf-elven-lineage'],
      ['creature/lich', 'section-actions'],
    ] as const) {
      const html = await renderReal(key);
      const atBody = html.indexOf('class="entry-body"');
      const atMargin = html.indexOf('<aside class="entry-margin"');
      const navs = [html.slice(0, atBody), html.slice(atMargin)];
      expect(navs[0], key).toMatch(/<details[^>]*>\s*<summary[\s\S]*?<nav class="page-contents/);
      for (const nav of navs) {
        const links = [...nav.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
        expect(links.filter((id) => id === target), key).toHaveLength(1);
      }
      expect(html.slice(atBody, atMargin), key).not.toContain('page-contents--box');
      expect(html.slice(atBody, atMargin), key).toContain(`id="${target}"`);
    }
  });

  it('counts entry rows separately from rule chips and leaves out fixed parent counts', async () => {
    const mixed = await renderReal('module/library-anomalies');
    const includes = mixed.slice(mixed.indexOf('id="margin-includes"')).split('</section>')[0]!;
    const rows = includes.match(/<li class="entry-row[ "]/g) ?? [];
    expect(rows.length).toBeGreaterThan(8);
    expect(includes).toContain('chip--rule');
    expect(includes).toContain(`>${rows.length}</span>`);
    expect(includes).toContain(`Show all ${rows.length}`);
    const subclass = await renderReal('subclass/evoker');
    const parent = subclass.slice(subclass.indexOf('id="margin-subclass-of"')).split('</h2>')[0]!;
    expect(parent).toContain('margin-subclass-of');
    expect(parent).not.toContain('count--plain');
  });

  it('renders a character’s wide hero with its six combat lines, its summary ending in a link to its Lore, and that Lore', async () => {
    const html = await renderReal('character/seren-lampwright');
    const hero = html.slice(html.indexOf('class="entry-detail__hero"'), html.indexOf('class="sheet entry-sheet"'));
    const glance = hero.slice(hero.indexOf('character-glance'));
    expect(glance.match(/class="facts__cell/g)).toHaveLength(6);
    expect(textOf(glance)).toContain('Armor Class 19');
    const link = hero.match(/<a class="page-hero__summary-link" href="#([^"]+)"/);
    expect(link).not.toBeNull();
    expect(html).toContain(`id="${link![1]}"`);
    expect(hero).not.toContain('statblock-header__subtitle');
  });

  it('renders no Lore link on a hero whose type asks for none', async () => {
    expect(await renderReal('class/paladin')).not.toContain('page-hero__summary-link');
  });

  it('renders creature/adult-black-dragon with a two-column stat block, ability strip, and full margin (On this page, Rules referenced, Casts · 5, Similar creatures)', async () => {
    const html = await renderReal('creature/adult-black-dragon');
    expect(html).toContain('>Creature · CR 14<');
    expect(html).toContain('Huge Dragon (Chromatic), Chaotic Evil');
    expect(html).toMatch(/<h1[^>]*>Adult Black Dragon<\/h1>/);
    expect(html).not.toMatch(/<h[2-6][^>]*>Adult Black Dragon<\/h[2-6]>/);
    expect(html).toContain('class="ability-strip"');
    const boxes = [...html.matchAll(/<div class="ability-strip__box"[^>]*>([\s\S]*?)<\/div>/g)].map((m) => m[1]!);
    expect(boxes).toHaveLength(6);
    const proficient = boxes
      .filter((b) => b.includes('data-proficient'))
      .map((b) => b.match(/ability-strip__ability"[^>]*>([^<]+)</)?.[1]);
    expect(proficient).toEqual(['DEX', 'WIS']);
    expect(textOf(boxes[1]!)).toContain('DEX 14 +2 Save +7');
    expect(textOf(boxes[4]!)).toContain('WIS 13 +1 Save +6');
    expect(textOf(boxes[0]!)).toContain('STR 23 +6 Save +6');

    const aside = html.slice(html.indexOf('<aside class="entry-margin"'));
    const headings = [...aside.matchAll(/<h2[^>]*class="section-heading section-heading--margin[^"]*"[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => textOf(m[1]!).trim());
    expect(headings).toEqual(['On this page', 'Rules referenced', 'Casts · 5', 'Similar creatures']);

    // On this page links to Traits, Actions, and Legendary Actions, with matching ids in the body.
    const toc = aside.slice(aside.indexOf('page-contents__list'), aside.indexOf('</ul>', aside.indexOf('page-contents__list')));
    expect([...toc.matchAll(/<a href="#([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2]])).toEqual([
      ['section-traits', 'Traits'],
      ['section-actions', 'Actions'],
      ['section-legendary-actions', 'Legendary Actions'],
    ]);
    for (const id of ['section-traits', 'section-actions', 'section-legendary-actions']) expect(html).toContain(`id="${id}"`);

    // Rules referenced as term chips.
    const chips = [...aside.matchAll(/<a class="chip chip--rule"[^>]*>([^<]+)<\/a>/g)].map((m) => m[1]);
    expect(chips).toEqual(['Disadvantage', 'Concentration', 'Speed']);

    // Casts · 5 lists the five spells with key lines.
    const casts = aside.slice(aside.indexOf('id="margin-casts"'), aside.indexOf('id="margin-similar"'));
    expect([...casts.matchAll(/<span class="entry-row__name">([^<]+)<\/span>/g)].map((m) => m[1])).toEqual([
      'Acid Arrow',
      'Detect Magic',
      'Fear',
      'Speak with Dead',
      'Vitriolic Sphere',
    ]);

    // Similar creatures lists six dragons nearest CR 14.
    const similar = aside.slice(aside.indexOf('id="margin-similar"'));
    expect([...similar.matchAll(/<span class="entry-row__name">([^<]+)<\/span>/g)].map((m) => m[1])).toEqual([
      'Adult Copper Dragon',
      'Adult Brass Dragon',
      'Adult Bronze Dragon',
      'Adult Green Dragon',
      'Adult White Dragon',
      'Adult Blue Dragon',
    ]);
  });

  it('lists homebrew armors in brown with Homebrew tags in item/adamantine-armor’s Similar items', async () => {
    const html = await renderReal('item/adamantine-armor');
    const aside = html.slice(html.indexOf('<aside class="entry-margin"'));
    const similar = aside.slice(aside.indexOf('id="margin-similar"'));
    expect(textOf(similar)).toContain('Similar magic items');
    expect(similar).toContain('class="entry-row entry-row--homebrew"');
    expect(similar).toContain('<span class="tag tag--status tag--homebrew">Homebrew</span>');
    // Mithral Armor is from the same source (SRD 5.2), so it stays untagged.
    expect(similar).toMatch(/<li class="entry-row" data-type="item"><a href="[^"]*\/dnd-5e-2024\/item\/mithral-armor\/"><span class="entry-row__name">Mithral Armor<\/span>/);
  });

  it('renders module/library-anomalies with a hero of its own whose glance strip holds its lines, which its sheet leaves out', async () => {
    const html = await renderReal('module/library-anomalies');
    const sheetAt = html.indexOf('class="sheet entry-sheet"');
    const hero = html.slice(html.indexOf('entry-detail__hero'), sheetAt);
    const glance = hero.slice(hero.indexOf('module-glance'));
    expect([...glance.matchAll(/<div class="facts__cell"[\s\S]*?<\/dd>/g)].map((m) => textOf(m[0]).replace(/\s+/g, ' ').trim())).toEqual([
      'Length Multi-session',
      'Levels 5–7',
      'Encounters 12',
      'Maps 2',
    ]);
    expect(html.slice(sheetAt)).not.toContain('<dt>Length</dt>');
    expect(html.slice(sheetAt)).toContain('module-timeline');
  });

  it('renders class/wizard with wide hero, 5-column glance strip, Progression section, On this page, and Spells with source-first order and Show all', async () => {
    const html = await renderReal('class/wizard');
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>Wizard<\/h1>/);
    expect(html).not.toMatch(/<h[2-6][^>]*>Wizard<\/h[2-6]>/);
    expect(html).not.toContain('page-hero__subtitle');
    // The strip gives the hit die, so the eyebrow is the type alone.
    expect(html).toMatch(/page-hero__eyebrow">Class</);

    // Wide hero spans above both the sheet and the margin, holding the 5-column at-a-glance strip, its hit die drawn as the die.
    const heroAt = html.indexOf('entry-detail__hero');
    const sheetAt = html.indexOf('class="sheet entry-sheet"');
    const marginAt = html.indexOf('<aside class="entry-margin"');
    expect(heroAt).toBeGreaterThan(-1);
    expect(heroAt).toBeLessThan(sheetAt);
    expect(sheetAt).toBeLessThan(marginAt);
    const hero = html.slice(heroAt, sheetAt);
    const glance = hero.slice(hero.indexOf('class-glance'));
    expect(textOf(glance)).toContain('Primary ability INT Intelligence');
    expect(textOf(glance)).toContain('Saving throws INT WIS');
    expect(glance).toMatch(/<span class="die" data-die="d6" title="D6"><svg[^>]*aria-hidden="true"/);
    expect(glance).toContain('<span class="visually-hidden">D6</span>');
    expect(textOf(glance)).not.toContain('CON');
    expect(textOf(glance)).toContain('Training Armor: None Weapons: Simple weapons');
    expect(textOf(glance)).toContain('Skills · choose 2 Arcana, History, Insight, Investigation, Medicine, Nature, Religion');

    expect(html).toContain('<nav class="page-contents page-contents--box"');
    expect(html).toMatch(/<section class="class-card class-progression[^"]*" id="section-progression"/);
    expect(html).toContain('data-progression-fallback');
    expect(html).toMatch(/<section class="class-section class-subclasses[^"]*" id="section-subclasses"/);
    expect(html.indexOf('data-subclass-id="evoker"')).toBeLessThan(html.indexOf('data-subclass-id="chronicler"'));
    expect(html).toMatch(/<section class="class-section class-equipment[^"]*" id="section-starting-equipment"/);
    expect(html).toMatch(/<section class="class-section class-spells[^"]*" id="section-spell-list"/);
    expect(html).toMatch(/<div class="callout[^"]*"[^>]*><div class="callout__body"[^>]*><section class="class-section[^"]*" id="section-multiclassing"/);
    expect(html).toMatch(/<details class="accordion class-section class-all-features"[^>]*id="section-all-features"/);
    expect(html).toMatch(/<h2 class="statblock-heading"[^>]*>All Wizard features<\/h2>/);
    expect(html).toMatch(/<h3 id="class-feature-wizard-spellcasting" class="feature-timeline__title"[^>]*>Spellcasting<\/h3>/);

    // No duplicate section-* ids anywhere in the page body.
    const sectionIds = [...html.matchAll(/\bid="(section-[^"]+)"/g)].map((m) => m[1]!);
    expect(new Set(sectionIds).size).toBe(sectionIds.length);

    const aside = html.slice(marginAt);
    const toc = aside.slice(aside.indexOf('page-contents__list'), aside.indexOf('</ul>', aside.indexOf('page-contents__list')));
    const tocLinks = [...toc.matchAll(/<a href="#([^"]+)"[^>]*>([^<]+)<\/a>/g)].filter((m) => m[1]?.startsWith('section-')).map((m) => [m[1], m[2]]);
    expect(tocLinks).toEqual([
      ['section-progression', 'Progression'],
      ['section-subclasses', 'Subclasses'],
      ['section-starting-equipment', 'Starting equipment'],
      ['section-spell-list', 'Wizard Spell List'],
      ['section-multiclassing', 'Multiclassing'],
      ['section-all-features', 'All Wizard features'],
    ]);

    // EntryMargin keeps Rules referenced chips on class pages.
    expect(aside).toContain('id="margin-rules-referenced"');
    expect(aside).toContain('class="chip chip--rule"');

    // Spells lists SRD spells first, then homebrew spells tagged in brown, marks rows past 8 as overflow, and includes Show all.
    const spells = aside.slice(aside.indexOf('id="margin-spells"'), aside.indexOf('</section>', aside.indexOf('id="margin-spells"')));
    const rows = [...spells.matchAll(/<li class="([^"]+)"[^>]*>/g)].map((m) => m[1]!);
    const firstHomebrew = rows.findIndex((cls) => cls.includes('entry-row--homebrew'));
    const lastOfficial = rows.findLastIndex((cls) => !cls.includes('entry-row--homebrew'));
    expect(firstHomebrew).toBeGreaterThan(0);
    expect(lastOfficial).toBeLessThan(firstHomebrew);
    expect(spells).toContain('data-overflow');
    expect(spells).toMatch(/data-margin-more[^>]*>\s*Show all \d+/);
  });

  it('renders tool links in ClassGlanceStrip for Druid/Monk/Rogue, Any N skills for Bard, and joined primary abilities for Fighter', async () => {
    const druid = await renderReal('class/druid');
    const druidGlance = druid.slice(druid.indexOf('class-glance'), druid.indexOf('class="sheet entry-sheet"'));
    expect(druidGlance).toContain('Tools:');
    expect(druidGlance).toContain('<a class="ref-link" href="/dnd-5e-2024/rules/tools/#equipment-herbalism-kit">Herbalism Kit</a>');

    const bard = await renderReal('class/bard');
    const bardGlance = textOf(bard.slice(bard.indexOf('class-glance'), bard.indexOf('class="sheet entry-sheet"')));
    expect(bardGlance).toContain('Skills · choose 3 Any 3 skills');

    const fighter = await renderReal('class/fighter');
    const fighterGlance = textOf(fighter.slice(fighter.indexOf('class-glance'), fighter.indexOf('class="sheet entry-sheet"')));
    expect(fighterGlance).toContain('Primary ability STR DEX Strength or Dexterity');
  });

  it('renders subclass/evoker with parent band, sibling Chronicler, 20-cell track, hero intro once, and solid/repeat medals without prototype extras', async () => {
    const html = await renderReal('subclass/evoker');
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>Evoker<\/h1>/);

    const heroAt = html.indexOf('entry-detail__hero');
    const sheetAt = html.indexOf('class="sheet entry-sheet"');
    const marginAt = html.indexOf('<aside class="entry-margin"');
    expect(heroAt).toBeGreaterThan(-1);
    expect(heroAt).toBeLessThan(sheetAt);
    expect(sheetAt).toBeLessThan(marginAt);

    const hero = html.slice(heroAt, sheetAt);
    const band = hero.slice(hero.indexOf('subclass-parent-band'), hero.indexOf('</a>', hero.indexOf('subclass-parent-band')) + 4);
    expect(band).toContain('href="/dnd-5e-2024/class/wizard/"');
    expect(band).not.toContain('<svg');
    expect(textOf(band)).toContain('Wizard subclass');
    expect(textOf(band)).toContain('Primary INT · Saves INT, WIS · d6');
    expect(textOf(band)).toContain('Back to Wizard');

    // Sibling Chronicler in the hero's corner with its status.
    const siblings = hero.slice(hero.indexOf('subclass-siblings'));
    expect(textOf(siblings)).toContain('Other Wizard subclasses');
    expect(siblings).toContain('href="/dnd-5e-2024/subclass/chronicler/"');
    expect(siblings).toContain('<span class="tag tag--status tag--homebrew">Homebrew</span>');
    expect(textOf(siblings)).toContain('Chronicler');

    // Intro renders in the hero and is not duplicated inside .entry-body.
    const introNeedle = 'Your studies focus on magic that creates powerful elemental effects';
    expect(textOf(hero)).toContain(introNeedle);
    expect(textOf(html.slice(sheetAt, marginAt))).not.toContain(introNeedle);

    // 20-cell track: subclass cells jump to first feature at level; class cells link to parent class; neutral cells are spans.
    const track = hero.slice(hero.indexOf('subclass-track'));
    expect(track.match(/class="level-badge level-badge--cell\b/g)).toHaveLength(20);
    expect(track).toContain('href="#class-feature-evoker-evocation-savant"');
    expect(track).toContain('href="#class-feature-evoker-sculpt-spells"');
    expect(track).toContain('href="#class-feature-evoker-empowered-evocation"');
    expect(track).toContain('href="#class-feature-evoker-overchannel"');
    expect(track).toContain('href="/dnd-5e-2024/class/wizard/"');

    // Open level-medal timeline cards in .entry-body: level 3 has 1 solid + 1 repeat medal, and no collapsed accordion.
    const body = html.slice(html.indexOf('class="entry-body"'), marginAt);
    expect(html.slice(sheetAt, html.indexOf('class="entry-body"'))).toContain('<details');
    expect(body).not.toContain('<details');
    expect(body.match(/level-badge--repeat/g)).toHaveLength(1);
    expect(body).toMatch(/<h2 id="class-feature-evoker-evocation-savant"[^>]*>Evocation Savant<\/h2>/);
    expect(body).toMatch(/<h2 id="class-feature-evoker-overchannel"[^>]*>Overchannel<\/h2>/);
    expect(body).not.toContain('section-evocation-savant');

    // Margin On this page reuses #class-feature-<id> anchors without duplicate section-* ids.
    const aside = html.slice(marginAt);
    const toc = aside.slice(aside.indexOf('page-contents__list'), aside.indexOf('</ul>', aside.indexOf('page-contents__list')));
    expect([...toc.matchAll(/<a href="#([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2]])).toEqual([
      ['class-feature-evoker-evocation-savant', 'Evocation Savant'],
      ['class-feature-evoker-potent-cantrip', 'Potent Cantrip'],
      ['class-feature-evoker-sculpt-spells', 'Sculpt Spells'],
      ['class-feature-evoker-empowered-evocation', 'Empowered Evocation'],
      ['class-feature-evoker-overchannel', 'Overchannel'],
    ]);

    // Out-of-scope prototype widgets stay absent.
    expect(html).not.toContain('Uses since Long Rest');
    expect(html).not.toContain('Wizard evocation spells');
    expect(html).not.toContain('Backlash');
  });

  it('handles Paladin level-20 track bounds, Cleric Life Domain 3 features at level 3, Fighter level-18 track, and no-sibling omission', async () => {
    const devotion = await renderReal('subclass/oath-of-devotion');
    const devotionTrack = devotion.slice(devotion.indexOf('subclass-track'), devotion.indexOf('class="sheet entry-sheet"'));
    expect(devotionTrack).toContain('href="#class-feature-oath-of-devotion-holy-nimbus"');
    const spans = [...devotionTrack.matchAll(/grid-column:\s*(\d+)\s*\/\s*(\d+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
    expect(spans).toEqual([[3, 7], [7, 15], [15, 18], [18, 21]]);
    expect(spans.every(([s, e]) => s >= 1 && e <= 21 && s < e)).toBe(true);

    const life = await renderReal('subclass/life-domain');
    const lifeBody = life.slice(life.indexOf('class="sheet entry-sheet"'), life.indexOf('<aside class="entry-margin"'));
    // Level 3 has 3 features (1 solid + 2 repeat), followed by levels 6 and 17 (solid).
    expect(lifeBody.match(/level-badge--repeat/g)).toHaveLength(2);
    expect(lifeBody).toContain('aria-label="Table: Life Domain Spells"');
    expect(lifeBody).toContain('<caption class="visually-hidden">Life Domain Spells</caption>');

    const champion = await renderReal('subclass/champion');
    expect(champion).toContain('href="#class-feature-champion-survivor"');
    expect(champion).toContain('id="class-feature-champion-improved-critical"');

    // When a subclass has no siblings, they're omitted.
    const evoker = byKey('subclass/evoker');
    const container = await createContainer();
    const lone = await container.renderToString(EntryDetail, {
      props: {
        loaded: { ...evoker, derived: { ...evoker.derived, siblings: [] } },
        names,
        paths,
        targets: margin.targets,
        similar: margin.similarFor(evoker),
      },
    });
    expect(lone).not.toContain('subclass-siblings');
  });

  it('keeps non-class detail pages inline unless wide-hero slots are provided', async () => {
    const standard = await renderReal('spell/fireball');
    expect(standard).not.toContain('entry-detail__hero');

    const loaded = byKey('spell/fireball');
    const container = await createContainer();
    const withSlots = await container.renderToString(EntryDetail, {
      props: { loaded, names, paths, targets: margin.targets, similar: margin.similarFor(loaded) },
      slots: {
        'hero-top': '<div class="probe-top">Top</div>',
        'hero-corner': '<div class="probe-corner">Corner</div>',
        'hero-footer': '<div class="probe-footer">Footer</div>',
      },
    });
    expect(withSlots).toContain('entry-detail__hero');
    expect(withSlots.indexOf('entry-detail__hero')).toBeLessThan(withSlots.indexOf('class="sheet entry-sheet"'));
    expect(withSlots).toContain('probe-top');
    expect(withSlots).toContain('probe-corner');
    expect(withSlots).toContain('probe-footer');
  });

  it('gives every type\'s detail page exactly one h1 and no repeated entry name heading on screen', async () => {
    const firstByType = new Map<string, (typeof all)[number]>();
    for (const loaded of all) {
      if (!firstByType.has(loaded.entry.type)) firstByType.set(loaded.entry.type, loaded);
    }
    expect(firstByType.size).toBeGreaterThanOrEqual(10);
    const container = await createContainer();
    for (const [type, loaded] of firstByType) {
      const html = await container.renderToString(EntryDetail, {
        props: { loaded, names, paths, targets: margin.targets, similar: margin.similarFor(loaded) },
      });
      expect(html.match(/<h1\b/g), type).toHaveLength(1);
      const headings = [...html.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) => ({
        level: Number(m[1]),
        text: textOf(m[2]!).trim(),
      }));
      expect(headings[0], type).toEqual({ level: 1, text: loaded.entry.name });
      // No body heading repeats the entry name on screen (embedded stat blocks/cards name other entries).
      const repeated = headings.slice(1).filter((h) => h.text === loaded.entry.name);
      expect(repeated, type).toEqual([]);
      // Every top-level section under h1 starts at h2 (no skipped h2 before an h3).
      if (headings.length > 1) expect(headings[1]!.level, type).toBe(2);
    }
  });

  it('gives component margin rows their parent type accent (subclass / class) and renders rules as TermChips', async () => {
    const fireball = await renderReal('spell/fireball');
    const fireballMargin = fireball.slice(fireball.indexOf('<aside class="entry-margin"'));
    expect(fireballMargin).toContain('<a class="chip chip--rule" href="/dnd-5e-2024/rules/glossary/#glossary-sphere">Sphere</a>');
    expect(fireballMargin).toMatch(/<li class="entry-row" data-type="subclass"><a href="[^"]*\/dnd-5e-2024\/subclass\/circle-of-the-land\/#class-feature-circle-of-the-land-circle-of-the-land-spells"><span class="entry-row__name">Circle of the Land › Circle of the Land Spells<\/span>/);
    expect(fireballMargin).toMatch(/<li class="entry-row" data-type="subclass"><a href="[^"]*\/dnd-5e-2024\/subclass\/fiend-patron\/#class-feature-fiend-patron-fiend-spells"><span class="entry-row__name">Fiend Patron › Fiend Spells<\/span>/);
    expect(fireballMargin).not.toContain('data-type="class-feature"');

    const eldritch = await renderReal('spell/eldritch-blast');
    const eldritchMargin = eldritch.slice(eldritch.indexOf('<aside class="entry-margin"'));
    expect(eldritchMargin).toMatch(/<li class="entry-row" data-type="class"><a href="[^"]*\/dnd-5e-2024\/class\/warlock\/#class-feature-warlock-pact-magic"><span class="entry-row__name">Warlock › Pact Magic<\/span>/);
    expect(eldritchMargin).not.toContain('data-type="class-feature"');

    const mageArmor = await renderReal('spell/mage-armor');
    const mageArmorMargin = mageArmor.slice(mageArmor.indexOf('<aside class="entry-margin"'));
    expect(mageArmorMargin).toMatch(/<li class="entry-row" data-type="class"><a href="[^"]*\/dnd-5e-2024\/class\/warlock\/#class-option-warlock-armor-of-shadows"><span class="entry-row__name">Warlock › Armor of Shadows<\/span>/);
    expect(mageArmorMargin).not.toContain('data-type="class-option"');
  });

  it('renders EntryMargin sections with unified EntryRows (including homebrew status) and rules TermChips via Container API', async () => {
    const container = await createContainer();
    const html = await container.renderToString(EntryMargin, {
      props: {
        headings: [],
        typePlural: 'Spells',
        pageSource: { sourceKey: 'srd', official: true },
        sections: [
          {
            id: 'margin-rules-referenced',
            label: 'Rules referenced',
            rules: [{ type: 'glossary', name: 'Sphere', path: 'dnd-5e-2024/rules/glossary/#glossary-sphere', official: true, rule: true }],
            entries: [],
          },
          {
            id: 'margin-referenced-by',
            label: 'Referenced by',
            rules: [],
            entries: [
              {
                type: 'subclass',
                name: 'Circle of the Land › Circle Spells',
                path: 'dnd-5e-2024/subclass/circle-of-the-land/#class-feature-circle-spells',
                official: true,
                sourceKey: 'srd',
                sourceName: 'SRD 5.2',
              },
              {
                type: 'creature',
                name: 'Scaleblood Sorcerer',
                path: 'dnd-5e-2024/creature/scaleblood-sorcerer/',
                official: false,
                keyLine: 'CR 7 · Humanoid',
                sourceKey: 'hb-uncollected',
                sourceName: 'Uncollected homebrew',
              },
            ],
          },
        ],
        similar: [
          {
            type: 'spell',
            name: 'Lightning Bolt',
            path: 'dnd-5e-2024/spell/lightning-bolt/',
            official: true,
            keyLine: 'Level 3 · Evocation',
            sourceKey: 'srd',
            sourceName: 'SRD 5.2',
          },
        ],
      },
    });
    expect(html).toContain('<a class="chip chip--rule" href="/dnd-5e-2024/rules/glossary/#glossary-sphere">Sphere</a>');
    expect(html).toContain('<li class="entry-row" data-type="subclass"><a href="/dnd-5e-2024/subclass/circle-of-the-land/#class-feature-circle-spells"><span class="entry-row__name">Circle of the Land › Circle Spells</span></a></li>');
    expect(html).toContain('<li class="entry-row entry-row--homebrew" data-type="creature"><a href="/dnd-5e-2024/creature/scaleblood-sorcerer/"><span class="entry-row__name">Scaleblood Sorcerer</span><span class="entry-row__key">CR 7 · Humanoid</span><span class="entry-row__line entry-row__source"><span class="tag tag--status tag--homebrew">Homebrew</span><span>Uncollected homebrew</span></span></a></li>');
    expect(html).toContain('<li class="entry-row" data-type="spell"><a href="/dnd-5e-2024/spell/lightning-bolt/"><span class="entry-row__name">Lightning Bolt</span><span class="entry-row__key">Level 3 · Evocation</span></a></li>');
  });

  it('renders spell/fireball with Classes · n and a tabbed Referenced by section (Creatures, Items, Character)', async () => {
    const html = await renderReal('spell/fireball');
    const aside = html.slice(html.indexOf('<aside class="entry-margin"'));
    const headings = [...aside.matchAll(/<h2[^>]*class="section-heading section-heading--margin[^"]*"[^>]*>([\s\S]*?)<\/h2>/g)].map((m) =>
      textOf(m[1]!).trim(),
    );
    expect(headings).toContain('Classes · 2');
    expect(headings).toContain('Referenced by');
    expect(headings.some((h) => h.startsWith('Referenced by ·'))).toBe(false);

    const refSection = aside.slice(aside.indexOf('id="margin-referenced-by"'));
    expect(refSection).toContain('role="tablist" aria-label="Referenced by"');
    const tabLabels = [...refSection.matchAll(/<span class="tabs__label">([^<]+)<\/span>/g)].map((m) => m[1]);
    expect(tabLabels).toEqual(['Creatures', 'Magic Items', registry['dnd-5e-2024']!.chapters!.find((group) => group.types.includes('class'))!.label]);
    const characterPanel = refSection.slice(refSection.indexOf('id="margin-referenced-by-tabs-panel-character"'));
    expect(characterPanel).toContain('Circle of the Land › Circle of the Land Spells');
    expect(characterPanel).toContain('Fiend Patron › Fiend Spells');
    expect(characterPanel).toContain('data-type="subclass"');
  });

  it('renders EntryMargin tabbed section with per-tab Show all only on tabs exceeding MARGIN_VISIBLE', async () => {
    const container = await createContainer();
    const makeEntries = (n: number, type: string) =>
      Array.from({ length: n }, (_, i) => ({
        type,
        name: `${type} ${i + 1}`,
        path: `dnd-5e-2024/${type}/entry-${i + 1}/`,
        official: true,
        sourceKey: 'srd',
        sourceName: 'SRD 5.2',
      }));
    const html = await container.renderToString(EntryMargin, {
      props: {
        headings: [],
        typePlural: 'Spells',
        pageSource: { sourceKey: 'srd', official: true },
        sections: [
          {
            id: 'margin-referenced-by',
            label: 'Referenced by',
            rules: [],
            entries: [],
            tabs: [
              { id: 'creatures', label: 'Creatures', entries: makeEntries(10, 'creature') },
              { id: 'items', label: 'Items', entries: makeEntries(2, 'item') },
            ],
          },
        ],
        similar: [],
      },
    });
    const creaturesPanel = html.slice(
      html.indexOf('id="margin-referenced-by-tabs-panel-creatures"'),
      html.indexOf('id="margin-referenced-by-tabs-panel-items"'),
    );
    const itemsPanel = html.slice(html.indexOf('id="margin-referenced-by-tabs-panel-items"'));
    expect(creaturesPanel.match(/data-overflow/g)).toHaveLength(2);
    expect(creaturesPanel).toMatch(/data-margin-more[^>]*>\s*Show all 10/);
    expect(itemsPanel).not.toContain('data-overflow');
    expect(itemsPanel).not.toContain('data-margin-more');
  });
});

describe('detail helpers and actions (docs/site/detail.md#detail-page)', () => {
  it('includes the revision date only when there is one', () => {
    const { entry } = lib.byId('cinder-hound');
    expect(provenance(entry).updatedAt).toBeUndefined();
    expect(provenance({ ...entry, meta: { ...entry.meta, updatedAt: '2026-12-01' } }).updatedAt).toBe('2026-12-01');
  });

  it('builds the hero eyebrow from the type label and the parts of the key line the hero doesn’t say elsewhere', () => {
    expect(heroEyebrow('Creature', 'CR 14 · Dragon')).toBe('Creature · CR 14 · Dragon');
    expect(heroEyebrow('Creature', 'CR 14 · Dragon', ['Huge <a href="/d">Dragon</a> (Chromatic), Chaotic Evil'])).toBe('Creature · CR 14');
    expect(heroEyebrow('Magic Item', 'Uncommon wondrous item', ['Wondrous Item, Uncommon (Requires Attunement)'])).toBe('Magic Item');
    // A word in the subtitle that is only part of what the key line says doesn't drop it.
    expect(heroEyebrow('Equipment', 'Martial Melee Weapons · 20 gp', ['Martial Melee Weapons'])).toBe('Equipment · 20 gp');
    // A strip's label and value are said together, whatever the label's number.
    expect(heroEyebrow('Module', 'Levels 7', ['', '<dt>Level</dt><dd>7</dd>'])).toBe('Module');
    expect(heroEyebrow('Module', 'Levels 7', ['', '<dt>Level</dt><dd>8</dd>'])).toBe('Module · Levels 7');
    expect(heroEyebrow('Species', 'Species')).toBe('Species');
    expect(heroEyebrow('Background', '')).toBe('Background');
  });

  it('extracts the first stat-block header subtitle and drops the header without touching later ones', () => {
    const html =
      '<section class="statblock"><header class="statblock-header"><h1>A</h1><p class="statblock-header__subtitle">Sub <a href="/x">Link</a></p></header><p>Body</p><header class="statblock-header"><h2>Embedded</h2><p class="statblock-header__subtitle">Inner</p></header></section>';
    expect(splitNameHeader(html)).toEqual({
      subtitle: 'Sub <a href="/x">Link</a>',
      body: '<section class="statblock"><p>Body</p><header class="statblock-header"><h2>Embedded</h2><p class="statblock-header__subtitle">Inner</p></header></section>',
    });
    expect(heroSubtitle('Class', 'Class', 'A scholar.')).toBeUndefined();
    expect(heroSubtitle('A scholar.', 'Encounter', 'A scholar.')).toBeUndefined();
    expect(heroSubtitle('Level 1 Evocation (<a href="/w">Wizard</a>)', 'Spell', 'A lance of ice.')).toBe(
      'Level 1 Evocation (<a href="/w">Wizard</a>)',
    );
  });

  it('copies the URL and reports success or refusal in the toast', async () => {
    const toast = vi.fn();
    const writeText = vi.fn().mockResolvedValue(undefined);
    expect(await copyLink('https://example.com/entry/', undefined, { writeText }, toast)).toBe(true);
    expect(writeText).toHaveBeenCalledWith('https://example.com/entry/');
    expect(toast).toHaveBeenCalledWith('Link copied');

    toast.mockClear();
    const refused = vi.fn().mockRejectedValue(new Error('denied'));
    expect(await copyLink('https://example.com/entry/', undefined, { writeText: refused }, toast)).toBe(false);
    expect(toast).toHaveBeenCalledWith("Copying isn't allowed here");

    toast.mockClear();
    expect(await copyLink('https://example.com/entry/', undefined, undefined, toast)).toBe(false);
    expect(toast).toHaveBeenCalledWith("Copying isn't allowed here");
  });

  it('renders Collection and Copy link in EntryActions once hydrated, and nothing before', () => {
    const entry = { ruleset: 'dnd-5e-2024', type: 'creature', id: 'cinder-hound', name: 'Cinder Hound' };
    expect(renderToString(h(EntryActions, { entry }))).toBe('');
    const html = renderToString(h(EntryActions, { entry, ready: true }));
    expect(html).toContain('entry-detail__actions');
    expect(html).toContain('Add to collection');
    expect(html).toContain('button--ghost');
    expect(html).toContain('Copy link');
  });

  it('links Make a copy to the create page with the entry, when the type has a form', () => {
    const entry = { ruleset: 'dnd-5e-2024', type: 'creature', id: 'cinder-hound', name: 'Cinder Hound' };
    const copyHref = createPath('dnd-5e-2024', 'creature', 'cinder-hound');
    expect(copyHref).toBe('dnd-5e-2024/create/creature/?from=cinder-hound');
    expect(renderToString(h(EntryActions, { entry, copyHref, ready: true }))).toContain(`href="${copyHref}"`);
    expect(renderToString(h(EntryActions, { entry, ready: true }))).not.toContain('Make a copy');
  });

  it('passes type-scoped facetData to detail pages instead of the full library facetData', async () => {
    const route = (await import('#site/pages/[ruleset]/[type]/[id].astro')) as unknown as {
      getStaticPaths: () => { params: { ruleset: string; type: string; id: string }; props: { facetData?: { names: Record<string, string>; groups: Record<string, unknown> } } }[];
    };
    const creaturePage = route.getStaticPaths().find((p) => p.params.type === 'creature' && p.props.facetData !== undefined);
    expect(creaturePage?.props.facetData).toBeDefined();
    expect(Object.keys(creaturePage?.props.facetData?.names ?? {}).every((k) => k.startsWith('condition/'))).toBe(true);
    expect(creaturePage?.props.facetData?.groups).toEqual({});
  });
});

