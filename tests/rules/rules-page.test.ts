// Rules pages and links to rules on the site (docs/site.md#rules-pages, docs/content-model.md#references),
// rendered from the fixture ruleset.
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { anchorId, extensionPage, placeRules, rulePath } from '../../lib/rules.ts';
import SearchableList from '../../site/src/components/rules/SearchableList.astro';
import ExtensionsPage from '../../site/src/components/rules/ExtensionsPage.astro';
import RulesPage from '../../site/src/components/rules/RulesPage.astro';
import EntryTemplate from '../../site/src/components/templates/EntryTemplate.astro';
import { entryNames, refPaths, refTargets } from '../../site/src/lib/library.ts';
import { renderMarkdown } from '../../site/src/lib/markdown.ts';
import { textOf, withoutContents } from '../site/library-fixtures.ts';
import { openAround, sectionId } from '../../site/src/lib/accordion.ts';
import { pageContents } from '../../site/src/lib/rules.ts';
import { fixtureSite } from './fixture.ts';
import { renderPreact } from '../site/container.ts';

const { data, all, ctx, module } = await fixtureSite();
const page = (id: string) => data.pages.find((p) => p.id === id)!;
const container = await AstroContainer.create();
container.addServerRenderer({
  name: '@astrojs/preact',
  renderer: {
    name: '@astrojs/preact',
    check: async (Component) => typeof Component === 'function' && !('isAstroComponentFactory' in Component),
    renderToStaticMarkup: renderPreact as never,
  },
});
/** Renders a component, without Astro's scoped-style attributes. */
const render = async (component: any, props: Record<string, unknown>) =>
  (await container.renderToString(component, { props })).replace(/ data-astro-cid-\w+/g, '');

describe('placement', () => {
  it('puts each primitive and group on one page, at an anchor', () => {
    const { pages, twice, unplaced } = placeRules(data);
    expect(twice).toEqual([]);
    expect(unplaced).toEqual([]);
    expect(Object.fromEntries(pages)).toEqual({
      'term/advantage': 'glossary',
      'term/disadvantage': 'glossary',
      'gear/tools': 'tools',
      'gear/hand-tools': 'tools',
      'gear/big-tools': 'tools',
      'gear/any-tools': 'tools',
      'gear/hammer': 'tools',
      'gear/ladder': 'tools',
    });
    expect(anchorId('gear/hand-tools')).toBe('gear-hand-tools');
    expect(rulePath('fixture-rules', 'tools', 'gear/hammer')).toBe('fixture-rules/rules/tools/#gear-hammer');
  });

  it('lists an extension on the page that shows its type or its group', () => {
    const mallet = all.find(({ entry }) => entry.id === 'mallet')!.entry;
    expect(extensionPage(data, mallet)).toBe('tools');
  });
});

describe('links to rules', () => {
  it('name primitives and groups, and point to their anchors', () => {
    const names = entryNames(all, [data]);
    expect(names.get('gear/hand-tools')).toBe('Hand Tools');
    expect(names.get('term/advantage')).toBe('Advantage');
    expect(refPaths([data]).get('term/advantage')).toBe('fixture-rules/rules/glossary/#term-advantage');
    expect(refTargets(all, [data]).get('gear/mallet')).toEqual({ type: 'gear', name: 'Mallet', path: 'fixture-rules/gear/mallet/', official: false });
  });

  it('render a {ref:…} token as the name linked to the anchor, and an extension to its card', () => {
    const html = renderMarkdown('A {ref:gear/hammer}, the {ref:gear/hand-tools}, a {ref:gear/mallet}.', {
      names: ctx.names,
      ruleset: 'fixture-rules',
      paths: ctx.paths,
    });
    expect(html).toContain('<a class="ref-link" href="/fixture-rules/rules/tools/#gear-hammer">Hammer</a>');
    expect(html).toContain('<a class="ref-link" href="/fixture-rules/rules/tools/#gear-hand-tools">Hand Tools</a>');
    expect(html).toContain('<a class="ref-link" href="/fixture-rules/gear/mallet/">Mallet</a>');
  });

  it('render a ref object in the generic template as the name linked to the anchor', async () => {
    const note = all.find(({ entry }) => entry.id === 'field-notes')!;
    const html = await render(EntryTemplate, { entry: note.entry, derived: note.derived, names: ctx.names, paths: ctx.paths, module });
    expect(html).toContain('<a class="ref-link" href="/fixture-rules/rules/tools/#gear-ladder">Ladder</a>');
    expect(html).toContain('href="/fixture-rules/rules/glossary/#term-advantage">Advantage</a>');
  });
});

describe('a rules page', () => {
  it('renders its hero, prose, and every primitive in an anchored section with its collapsed Links disclosure', async () => {
    const html = await render(RulesPage, { ctx, page: page('glossary') });
    const text = textOf(html.replace(/<aside class="rules-toc"[\s\S]*?<\/aside>/, ''));
    expect(text.trim()).toMatch(/^Rules Glossary 3 sections Conventions Terms are listed alphabetically\. Tags Some terms have tags\. Advantage/);
    expect(html).toContain('id="term-advantage"');
    expect(html).toContain('id="term-disadvantage"');
    // Advantage links Disadvantage, is linked by Tools, and Field Notes (homebrew) links Advantage.
    // All links collapse into one closed disclosure ("Links · 3"), with homebrew labels prefixed "Homebrew: ".
    expect(html).toMatch(/id="term-advantage"[\s\S]*<details class="rule-links-disclosure"><summary class="disclosure">[\s\S]*Links · 3<\/summary><dl class="rule-links"><dt>References<\/dt>[\s\S]*Disadvantage[\s\S]*<dt>Homebrew: Referenced by<\/dt>[\s\S]*Field Notes/);
    expect(html).toMatch(/id="term-disadvantage"[\s\S]*Links · 1[\s\S]*Referenced by[\s\S]*href="\/fixture-rules\/rules\/glossary\/#term-advantage">Advantage/);
    expect(text).not.toContain('Extensions');
  });

  it('lists a cross-listed type’s primitives among its own by name, as links to their own page, without anchors', async () => {
    const html = await render(RulesPage, { ctx, page: page('glossary') });
    expect(html).toMatch(
      /id="term-disadvantage"[\s\S]*<a href="\/fixture-rules\/rules\/tools\/#gear-hammer">Hammer \[Gear\]<\/a>[\s\S]*<a href="\/fixture-rules\/rules\/tools\/#gear-ladder">Ladder \[Gear\]<\/a>/,
    );
    expect(html).not.toContain('id="gear-hammer"');
  });

  it('renders a group tree: anchored groups with notes and text, members under their leaf, a union’s members as links', async () => {
    const html = await render(RulesPage, { ctx, page: page('tools') });
    for (const id of ['gear-tools', 'gear-hand-tools', 'gear-big-tools', 'gear-any-tools', 'gear-hammer', 'gear-ladder']) expect(html).toContain(`id="${id}"`);
    expect(textOf(html)).toContain('Hand Tools (1 Hand)');
    expect(html).toMatch(/id="gear-hand-tools"[\s\S]*id="gear-hammer"[\s\S]*id="gear-big-tools"[\s\S]*id="gear-ladder"[\s\S]*id="gear-any-tools"/);
    // The Tools group's text links Advantage.
    expect(html).toMatch(/id="gear-tools"[\s\S]*href="\/fixture-rules\/rules\/glossary\/#term-advantage"[^>]*>Advantage/);
    // The union lists its members as links.
    expect(html).toMatch(/id="gear-any-tools"[\s\S]*href="\/fixture-rules\/rules\/tools\/#gear-hammer">Hammer[\s\S]*#gear-ladder">Ladder/);
    // Back-references: the note links the Hammer, the Hand Tools group, and the Ladder.
    expect(html).toMatch(/id="gear-hand-tools"[\s\S]*Homebrew: Referenced by[\s\S]*Field Notes/);
    expect(html).toMatch(/id="gear-ladder"[\s\S]*Homebrew: Used by[\s\S]*Field Notes/);
  });

  it('has no export of its own: no Print and no Download (docs/export.md#controls)', async () => {
    const html = await render(RulesPage, { ctx, page: page('tools') });
    expect(html).not.toContain('export-buttons');
    expect(html).not.toContain('Print');
    expect(html).not.toContain('Download');
  });

  it('lists its extensions at the bottom, searchable, linked to their cards', async () => {
    const html = await render(RulesPage, { ctx, page: page('tools') });
    expect(html).toMatch(/<section class="text-section rules-section rules-page__extensions" id="section-extensions"[^>]*>[\s\S]*<h2[^>]*>Extensions<\/h2>[\s\S]*type="search"[\s\S]*href="\/fixture-rules\/gear\/mallet\/">Mallet<\/a>/);
  });
});

describe('a rules page as a reference chapter', () => {
  it('lists its titled prose, its primitives, and its groups in its contents, but not a cross-listed primitive', () => {
    expect(pageContents(ctx, page('glossary'))).toEqual([
      { id: 'section-conventions', label: 'Conventions' },
      { id: 'term-advantage', label: 'Advantage' },
      { id: 'term-disadvantage', label: 'Disadvantage' },
    ]);
    expect(pageContents(ctx, page('tools'))).toEqual([
      {
        id: 'gear-tools',
        label: 'Tools',
        children: [
          { id: 'gear-hand-tools', label: 'Hand Tools' },
          { id: 'gear-big-tools', label: 'Big Tools' },
          { id: 'gear-any-tools', label: 'Any Tools' },
        ],
      },
      { id: 'section-extensions', label: 'Extensions' },
    ]);
  });

  it('renders a contents sidebar, hero, copy-link buttons, and prose/primitive sections as text', async () => {
    const html = await render(RulesPage, { ctx, page: page('glossary') });
    expect(html).toMatch(/<aside class="rules-toc" aria-label="On this page">[\s\S]*<nav class="page-contents page-contents--rail" aria-label="Contents">[\s\S]*<a href="#term-advantage">Advantage<\/a>/);
    // 3 sections <= 12, so no Find field.
    expect(html).not.toContain('data-rules-find');
    expect(html).toMatch(/<section class="rule-prose rules-section" id="section-conventions"[^>]*>[\s\S]*<h2[^>]*>Conventions<\/h2>[\s\S]*data-copy-id="section-conventions"[\s\S]*<h3[^>]*>Tags<\/h3>/);
    expect(html).toMatch(/<section class="text-section rules-section rule" id="term-advantage" data-type="term"[^>]*>[\s\S]*<h2[^>]*>Advantage<\/h2>[\s\S]*data-copy-id="term-advantage"[\s\S]*<div class="text-section__body">/);
  });

  it('renders a group over its members, each a section a level below it', async () => {
    const html = await render(RulesPage, { ctx, page: page('tools') });
    expect(html).toMatch(/<section class="rule-group" id="gear-hand-tools" data-type="gear">[\s\S]*<h3[^>]*>Hand Tools/);
    expect(html).toMatch(/<section class="text-section rule" id="gear-hammer" data-type="gear">[\s\S]*<h4[^>]*>Hammer<\/h4>/);
  });

  it('nests a group’s subgroups in the contents sidebar', async () => {
    const html = await render(RulesPage, { ctx, page: page('tools') });
    const toc = html.match(/<nav class="page-contents page-contents--rail"[\s\S]*?<\/nav>/)![0];
    expect(toc).toContain('<a href="#gear-tools">Tools</a>');
    expect(toc).toContain('<a href="#gear-hand-tools">Hand Tools</a>');
    expect(toc).toContain('<a href="#gear-big-tools">Big Tools</a>');
    expect(toc).toContain('<a href="#gear-any-tools">Any Tools</a>');
  });
});

describe('the anchors of accordion pages', () => {
  it('give a titled section a slug that keeps clear of `<type>-<id>` anchors', () => {
    expect(sectionId('Food, Drink, and Lodging')).toBe('section-food-drink-and-lodging');
    expect(sectionId('Becoming a Sorcerer …')).toBe('section-becoming-a-sorcerer');
    expect(sectionId('Café')).toBe('section-cafe');
  });

  it('open the target and every accordion around it, and nothing else', () => {
    const node = (tagName: string, parentElement: any = null) => ({ tagName, open: false, parentElement });
    const outer = node('DETAILS');
    const sibling = node('DETAILS');
    const inner = node('DETAILS', node('DIV', outer));
    const target = node('H4', inner);
    openAround(target);
    expect([outer.open, inner.open, sibling.open, target.open]).toEqual([true, true, false, false]);
    const section = node('DETAILS');
    openAround(section);
    expect(section.open).toBe(true);
    expect(() => openAround(null)).not.toThrow();
  });
});

describe('the Extensions page', () => {
  it('lists each rules type that takes extensions, with its extensions linked to their cards', async () => {
    const html = await render(ExtensionsPage, { ctx, plurals: { gear: 'Gear' } });
    const text = textOf(html);
    expect(text).toContain('Extensions Gear');
    expect(text).not.toContain('term');
    expect(html).toContain('href="/fixture-rules/gear/mallet/">Mallet</a>');
  });

  it('folds accents in the search text, as the rules list does', async () => {
    const html = await render(SearchableList, { label: 'Search extensions', items: [{ name: 'Café Mallet', path: 'gear/cafe/' }] });
    expect(html).toContain('data-search="cafe mallet "');
  });
});
