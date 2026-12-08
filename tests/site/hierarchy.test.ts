// The text hierarchy and its standards (docs/styling.md#hierarchy-and-standards): every heading
// level has a size role, the spacing rhythm is a set of tokens, and rendered stat blocks nest
// their heading levels cleanly.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import EntryTemplate from '../../site/src/components/templates/EntryTemplate.astro';
import { readTokens } from '../../site/src/lib/design-tokens.ts';
import { entryNames, loadLibrary } from '../../site/src/lib/library.ts';
import { createContainer } from './container.ts';
import { fixtureLibrary, withoutContents } from './library-fixtures.ts';

const STYLES = new URL('../../site/src/styles/', import.meta.url).pathname;
const base = readFileSync(`${STYLES}base.css`, 'utf8');
const semantic = readTokens(readFileSync(`${STYLES}tokens/semantic.css`, 'utf8'));
const declared = new Set(semantic.map((d) => d.name));

/** The class attribute of each heading in rendered markup, as `h<level> <classes>`. */
const headings = (html: string) =>
  [...html.replace(/ data-astro-cid-\w+/g, '').matchAll(/<h([1-6])(?: id="[^"]*")?(?: class="([^"]*)")?>([\s\S]*?)<\/h\1>/g)].map(([, level, cls = '', text = '']) => ({
    level: Number(level),
    classes: cls.split(' ').filter(Boolean),
    text: text.replace(/<[^>]+>/g, '').trim(),
  }));

describe('text hierarchy (docs/styling.md#hierarchy-and-standards)', () => {
  it.each([1, 2, 3, 4, 5, 6])('h%i takes its size from --text-h%i', (level) => {
    expect(declared.has(`--text-h${level}`)).toBe(true);
    expect(base).toMatch(new RegExp(`\\bh${level}\\s*\\{\\s*font-size:\\s*var\\(--text-h${level}\\);`));
  });

  it.each(['--flow-line', '--flow-text', '--flow-block', '--flow-section'])('declares the rhythm token %s', (name) => {
    expect(declared.has(name)).toBe(true);
  });
});

describe('stat block section headings (docs/styling.md#hierarchy-and-standards)', async () => {
  const lib = await fixtureLibrary();

  it.each(['screen', 'print'])("gives a class page's sections the section heading and its features a nested heading in %s mode", async (mode) => {
    const wizard = lib.byId('wizard');
    const html = await (await createContainer()).renderToString(EntryTemplate, { props: { ...wizard, names: lib.names, components: wizard.components, mode } });
    const all = headings(withoutContents(html));
    const [name, ...rest] = all;
    expect(name).toMatchObject({ level: 2, text: 'Wizard', classes: ['statblock-header__name'] });
    const sections = rest.filter((h) => h.level === 3);
    const nested = rest.filter((h) => h.level === 4);
    expect(sections.map((h) => h.text)).toEqual(
      mode === 'screen'
        ? ['Progression', 'Starting equipment', 'Multiclassing', 'All Wizard features']
        : ['Core Wizard Traits', 'Becoming a Wizard as a Level 1 or Multiclass Character', 'Progression', 'Wizard Class Features'],
    );
    // On screen the features are cards on the compact feature timeline, titled by name alone.
    expect(nested.map((h) => h.text)).toContain(mode === 'screen' ? 'Spellcasting' : 'Level 1: Spellcasting');
    for (const h of sections) expect(h.classes).toEqual(['statblock-heading']);
    for (const h of nested) expect(h.classes).toEqual(mode === 'screen' ? ['feature-timeline__title'] : ['statblock-heading', 'statblock-heading--nested']);
  });

  it("sizes an embedded stat block's name as a section heading, and its sections a step smaller", async () => {
    const spell = structuredClone(lib.byId('frost-lance').entry) as { stats: Record<string, unknown> };
    spell.stats.statBlocks = [
      {
        name: 'Frost Sprite',
        typeLine: 'Tiny Elemental, Neutral',
        abilities: { str: 3, dex: 16, con: 10, int: 6, wis: 12, cha: 8 },
        actions: [{ name: 'Chill', text: 'It chills.' }],
      },
    ];
    const all = loadLibrary([spell as never]);
    const html = await (await createContainer()).renderToString(EntryTemplate, { props: { ...all[0]!, names: entryNames(all) } });
    const hs = headings(html);
    expect(hs.find((h) => h.text === 'Frost Lance')!.classes).toEqual(['statblock-header__name']);
    expect(hs.find((h) => h.text === 'Frost Sprite')!.classes).toEqual(['statblock-heading']);
    expect(hs.find((h) => h.text === 'Actions')!.classes).toEqual(['statblock-heading', 'statblock-heading--nested', 'action-list__heading']);
  });
});
