// The preview pane's logic and fragments (docs/site.md#gallery "The preview pane", "Keyboard",
// "Opening an entry"): one fragment for every library.json record, rendered without its name header;
// ↑ and ↓, Enter twice, and the set and query a list hands to a detail page.
import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { buildIndex } from '../../../scripts/build-index/index.ts';
import { cartKey } from '../../../site/src/lib/cart.ts';
import {
  SET_STORAGE_KEY,
  activation,
  footSource,
  listSet,
  previewUrl,
  queryStorageKey,
  saveQuery,
  saveSet,
  step,
  withoutNameHeader,
} from '../../../site/src/lib/gallery/preview.ts';
import { fragmentEntries, loadRules } from '../../../site/src/lib/rules.ts';
import { FIXTURES } from '../../helpers.ts';
import { fixtureLibrary } from '../library-fixtures.ts';
import { record } from './helpers.ts';

const BASE = '/ttrpg-library/';
const lib = await fixtureLibrary();

describe('preview fragments', () => {
  it('are emitted for every record library.json holds: each entry and each primitive with a card', async () => {
    const { records } = await buildIndex(join(FIXTURES, 'library/valid'));
    const fragments = fragmentEntries(lib.all, loadRules()).map(({ entry }) => cartKey(entry));
    expect(new Set(fragments).size).toBe(fragments.length);
    expect([...fragments].sort()).toEqual(records.map(cartKey).sort());
    expect(records.some((r) => r.type === 'condition' && r.createdAt === null)).toBe(true);
  });

  it('are served beside the print fragments', () => {
    expect(previewUrl(BASE, record({ id: 'cinder-hound' }))).toBe('/ttrpg-library/preview/dnd-5e-2024/creature/cinder-hound/');
  });

  it('render the template on screen, without its name header, the sections under the pane’s h2', async () => {
    const { createContainer } = await import('../container.ts');
    const { default: PreviewEntry } = await import('../../../site/src/components/gallery/PreviewEntry.astro');
    const container = await createContainer();
    const html = await container.renderToString(PreviewEntry, { props: { loaded: lib.byId('cinder-hound'), names: lib.names } });
    expect(html).toMatch(/^\s*<div class="preview-entry[^"]*" data-id="cinder-hound" data-type="creature"/);
    expect(html).toContain('data-mode="screen"');
    expect(html).not.toContain('statblock-header');
    expect(html).not.toMatch(/<h2[^>]*>Cinder Hound<\/h2>/);
    expect(html).toMatch(/<h3[^>]*>/);
    expect(html).not.toContain('<html');
  });

  it('keeps embedded ClassPage lean without mounting the ClassProgression island', async () => {
    const { createContainer } = await import('../container.ts');
    const { default: ClassPage } = await import('../../../site/src/components/templates/ClassPage.astro');
    const wizard = lib.byId('wizard');
    const container = await createContainer();
    const html = await container.renderToString(ClassPage, {
      props: { ...wizard, names: lib.names, embedded: true },
    });
    expect(html).toContain('data-progression-fallback');
    expect(html).toContain('<caption>Wizard Features</caption>');
    expect(html).not.toContain('<astro-island');
    expect(html).not.toContain('class-progression__mount');
  });

  it('drop only the first stat-block header, so an embedded card keeps its own', () => {
    const html = '<section><header class="statblock-header" data-x><h2>A</h2><p>sub</p></header><p>body</p><header class="statblock-header"><h3>B</h3></header></section>';
    expect(withoutNameHeader(html)).toBe('<section><p>body</p><header class="statblock-header"><h3>B</h3></header></section>');
  });

  it('renders a dedicated class preview with trait tiles, 20-row features table, and subclass links', async () => {
    const { createContainer } = await import('../container.ts');
    const { default: PreviewEntry } = await import('../../../site/src/components/gallery/PreviewEntry.astro');
    const { entryNames, loadEntries, refPaths } = await import('../../../site/src/lib/library.ts');
    const { url } = await import('../../../site/src/lib/url.ts');
    const rules = loadRules();
    const all = loadEntries(rules);
    const names = entryNames(all, rules);
    const paths = refPaths(rules, all);
    const container = await createContainer();

    const wizard = all.find(({ entry }) => entry.type === 'class' && entry.id === 'wizard')!;
    const wizardHtml = (await container.renderToString(PreviewEntry, { props: { loaded: wizard, names, paths } })).replace(/ data-astro-cid-\w+/g, '');
    expect(wizardHtml).not.toContain('<astro-island');
    expect(wizardHtml).not.toContain('class-progression__mount');
    expect(wizardHtml).not.toContain('statblock-header');
    expect(wizardHtml).not.toContain('source-band');
    expect(wizardHtml.match(/<div class="facts__cell"/g)).toHaveLength(7);
    expect(wizardHtml).toContain('Primary ability');
    expect(wizardHtml).toContain('INT');
    expect(wizardHtml).toContain('INT · WIS');
    expect(wizardHtml).toContain('6 + CON');
    expect(wizardHtml).toContain('Full caster');
    expect(wizardHtml).toContain('Skills · choose 2');
    expect(wizardHtml).toContain('Arcana, History, Insight, Investigation, Medicine, Nature, Religion');
    const rows = wizardHtml.match(/<tr(?:\s[^>]*)?>/g) ?? [];
    // 1 header row + 20 level rows
    expect(rows).toHaveLength(21);
    expect(wizardHtml).toContain('data-subclass="true"');
    expect(wizardHtml).toContain(`href="${url('dnd-5e-2024/class/wizard/#class-feature-wizard-spellcasting')}"`);
    expect(wizardHtml).toContain(`href="${url('dnd-5e-2024/subclass/evoker/')}"`);
    expect(wizardHtml).toContain('Create Explosive Elemental Effects');
    expect(wizardHtml).toContain('tag--official');

    const bard = all.find(({ entry }) => entry.type === 'class' && entry.id === 'bard')!;
    const bardHtml = (await container.renderToString(PreviewEntry, { props: { loaded: bard, names, paths } })).replace(/ data-astro-cid-\w+/g, '');
    // Bard trains tools, which the hero strip shows and so does the preview: one source.
    expect(bardHtml.match(/<div class="facts__cell"/g)).toHaveLength(8);
    expect(bardHtml).toContain('Skills · choose 3');
    expect(bardHtml).toContain('Any 3 skills');
  });

  it('renders a dedicated spell preview for leveled spells and cantrips with seal, 4 tiles, Callout, class chips, and embedded stat blocks', async () => {
    const { experimental_AstroContainer: AstroContainer } = await import('astro/container');
    const { default: PreviewEntry } = await import('../../../site/src/components/gallery/PreviewEntry.astro');
    const { entryNames, loadEntries, refPaths } = await import('../../../site/src/lib/library.ts');
    const { url } = await import('../../../site/src/lib/url.ts');
    const rules = loadRules();
    const all = loadEntries(rules);
    const names = entryNames(all, rules);
    const paths = refPaths(rules, all);
    const { createContainer } = await import('../container.ts');
    const container = await createContainer();

    const fireball = all.find(({ entry }) => entry.type === 'spell' && entry.id === 'fireball')!;
    const fireballHtml = (await container.renderToString(PreviewEntry, { props: { loaded: fireball, names, paths } })).replace(/ data-astro-cid-\w+/g, '');
    expect(fireballHtml).not.toContain('statblock-header');
    expect(fireballHtml).not.toContain('source-band');
    expect(fireballHtml).not.toMatch(/<h2[^>]*>Fireball<\/h2>/);
    expect(fireballHtml).toContain('<div class="spell-preview__seal" data-school="evocation" aria-hidden="true">');
    expect(fireballHtml).toContain('<span class="spell-preview__seal-label">Level</span><span class="spell-preview__seal-value">3</span>');
    expect(fireballHtml).toContain('<p class="spell-preview__meta">Level 3 Evocation</p>');
    expect(fireballHtml.match(/<div class="facts__cell"/g)).toHaveLength(4);
    expect(fireballHtml).toMatch(/<dt class="label label--sm"[^>]*>Casting Time<\/dt>\s*<dd class="facts__value"[^>]*>Action<\/dd>/);
    expect(fireballHtml).toMatch(/<dt class="label label--sm"[^>]*>Range<\/dt>\s*<dd class="facts__value"[^>]*>150\ feet<\/dd>/);
    expect(fireballHtml).toMatch(/<dt class="label label--sm"[^>]*>Components<\/dt>\s*<dd class="facts__value"[^>]*>V,\ S,\ M\ \(a\ ball\ of\ bat\ guano\ and\ sulfur\)<\/dd>/);
    expect(fireballHtml).toMatch(/<dt class="label label--sm"[^>]*>Duration<\/dt>\s*<dd class="facts__value"[^>]*>Instantaneous<\/dd>/);
    expect(fireballHtml).toContain('<div class="callout"><p class="callout__title">Using a Higher-Level Spell Slot</p>');
    expect(fireballHtml).toContain(`href="${url('dnd-5e-2024/class/sorcerer/')}"`);
    expect(fireballHtml).toContain(`href="${url('dnd-5e-2024/class/wizard/')}"`);

    const acidSplash = all.find(({ entry }) => entry.type === 'spell' && entry.id === 'acid-splash')!;
    const cantripHtml = (await container.renderToString(PreviewEntry, { props: { loaded: acidSplash, names, paths } })).replace(/ data-astro-cid-\w+/g, '');
    expect(cantripHtml).toContain('<div class="spell-preview__seal" data-school="evocation" aria-hidden="true"><span class="spell-preview__seal-value">C</span></div>');
    expect(cantripHtml).toContain('<p class="spell-preview__meta">Evocation Cantrip</p>');
    expect(cantripHtml).toContain('<div class="callout"><p class="callout__title">Cantrip Upgrade</p>');

    const detectMagic = all.find(({ entry }) => entry.type === 'spell' && entry.id === 'detect-magic')!;
    const detectHtml = (await container.renderToString(PreviewEntry, { props: { loaded: detectMagic, names, paths } })).replace(/ data-astro-cid-\w+/g, '');
    expect(detectHtml).toContain('<p class="spell-preview__meta">Level 1 Divination · Concentration · Ritual</p>');

    const summonDragon = all.find(({ entry }) => entry.type === 'spell' && entry.id === 'summon-dragon')!;
    const summonHtml = (await container.renderToString(PreviewEntry, { props: { loaded: summonDragon, names, paths } })).replace(/ data-astro-cid-\w+/g, '');
    expect(summonHtml).toContain('embedded-statblock');
    expect(summonHtml).toContain('Draconic Spirit');
  });
});

describe('the list’s keyboard', () => {
  it('moves down and up one row with ↑ and ↓, stopping at either end', () => {
    expect(step(0, 'ArrowDown', 3)).toBe(1);
    expect(step(2, 'ArrowDown', 3)).toBe(2);
    expect(step(1, 'ArrowUp', 3)).toBe(0);
    expect(step(0, 'ArrowUp', 3)).toBe(0);
  });

  it('ignores other keys and an empty list', () => {
    expect(step(0, 'ArrowRight', 3)).toBeUndefined();
    expect(step(0, 'ArrowDown', 0)).toBeUndefined();
  });

  it('previews a row on Enter, and opens its page on Enter again', () => {
    const url = '/ttrpg-library/dnd-5e-2024/creature/ogre/';
    expect(activation(url, undefined, true)).toBe('preview');
    expect(activation(url, '/ttrpg-library/dnd-5e-2024/creature/troll/', true)).toBe('preview');
    expect(activation(url, url, true)).toBe('page');
  });

  it('opens the page at once where the screen is too narrow for a preview', () => {
    expect(activation('/a/', undefined, false)).toBe('page');
  });
});

describe('opening an entry', () => {
  const store = () => {
    const items = new Map<string, string>();
    return { items, setItem: (key: string, value: string) => void items.set(key, value) };
  };

  it('hands the list’s results, its URL, and its label to the detail page', () => {
    const s = store();
    const records = [record({ id: 'ogre' }), record({ id: 'troll' })];
    saveSet(listSet(records, '/ttrpg-library/dnd-5e-2024/creature/?q=o', 'Creatures'), s);
    expect(JSON.parse(s.items.get(SET_STORAGE_KEY)!)).toEqual({
      keys: ['dnd-5e-2024/creature/ogre', 'dnd-5e-2024/creature/troll'],
      href: '/ttrpg-library/dnd-5e-2024/creature/?q=o',
      label: 'Creatures',
    });
  });

  it('saves each type’s query under its own key', () => {
    const s = store();
    saveQuery('dnd-5e-2024', 'creature', '?f.stats.cr=2..8', s);
    saveQuery('dnd-5e-2024', 'spell', '', s);
    expect(s.items.get(queryStorageKey('dnd-5e-2024', 'creature'))).toBe('?f.stats.cr=2..8');
    expect(s.items.get('ttrpg-library:query:dnd-5e-2024/spell')).toBe('');
  });

  it('keeps nothing, and throws nothing, with storage blocked', () => {
    const blocked = {
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(() => saveSet(listSet([], '/', 'Creatures'), blocked)).not.toThrow();
    expect(() => saveQuery('dnd-5e-2024', 'creature', '', blocked)).not.toThrow();
  });
});

describe('the foot line', () => {
  it('names the source, and the author for homebrew', () => {
    expect(footSource(record({ id: 'ogre', author: 'publisher' }), 'SRD 5.2')).toBe('SRD 5.2');
    expect(footSource(record({ id: 'pika', author: 'bardic-inspiration' }), 'Uncollected homebrew')).toBe('Uncollected homebrew · by bardic-inspiration');
  });
});
