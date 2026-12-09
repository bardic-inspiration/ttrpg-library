// The text hierarchy and its standards (docs/styling.md#hierarchy-and-standards): every heading
// level has a size role, the spacing rhythm is a set of tokens, and rendered stat blocks nest
// their heading levels cleanly.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import EntryTemplate from '../../site/src/components/templates/EntryTemplate.astro';
import { readTokens, resolveToken, tokensIn } from '../../site/src/lib/design-tokens.ts';
import { entryNames, loadLibrary } from '../../site/src/lib/library.ts';
import { createContainer } from './container.ts';
import { fixtureLibrary, withoutContents } from './library-fixtures.ts';

const SRC = new URL('../../site/src/', import.meta.url).pathname;
const STYLES = `${SRC}styles/`;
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

// The text roles (docs/styling.md#hierarchy-and-standards): each role is one set of tokens, read by
// every component that shows it.
describe('text roles (docs/styling.md#hierarchy-and-standards)', () => {
  const all = new Map(
    ['primitives', 'semantic'].flatMap((file) => [...tokensIn(readTokens(readFileSync(`${STYLES}tokens/${file}.css`, 'utf8')), 'base')]),
  );
  const value = (name: string) => resolveToken(all, name);

  it('resolves Label to the UI face recipe: three sizes, bold, tracked, muted', () => {
    expect([value('--label-size'), value('--label-size-sm'), value('--label-size-xs')]).toEqual(['0.8rem', '0.75rem', '0.625rem']);
    expect(value('--label-weight')).toBe('700');
    expect(value('--label-tracking')).toBe('0.09em');
    expect(value('--label-color')).toBe(value('--color-text-muted'));
  });

  it('resolves the title tokens and Meta', () => {
    expect([value('--section-title-size'), value('--card-title-size'), value('--card-title-size-compact'), value('--panel-title-size')]).toEqual(['1.35rem', '1.3rem', '1.15rem', '1.65rem']);
    expect(value('--meta-size')).toBe(value('--text-small'));
    expect(value('--meta-color')).toBe(value('--color-text-muted'));
  });

  const utilities = readFileSync(`${STYLES}utilities.css`, 'utf8');
  it.each(['.label', '.label--sm', '.label--xs', '.label--accent', '.meta', '.meta--secondary'])('defines %s', (selector) => {
    expect(utilities).toContain(`${selector}`);
  });

  // Stat block, tag, level badge, and school seal interiors keep their own size until their components
  // are replaced or are listed as intentionally separate.
  const OWN_SIZE = ['.status-tag', '.class-progression__subclass-tag', '.feature-timeline__medal-top', '.spell-preview__seal-label'];

  function stylesheets(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
      const path = join(dir, d.name);
      if (d.isDirectory()) return stylesheets(path);
      return /\.(css|astro)$/.test(d.name) ? [path] : [];
    });
  }

  /** Every rule that sets `text-transform: uppercase` and a font size that is not a label size. */
  function offenders(file: string, text: string): string[] {
    const css = file.endsWith('.astro') ? [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n') : text;
    const found: string[] = [];
    postcss.parse(css).walkRules((rule) => {
      const own = rule.nodes.filter((n) => n.type === 'decl') as postcss.Declaration[];
      const size = own.find((d) => d.prop === 'font-size')?.value;
      const uppercase = own.some((d) => d.prop === 'text-transform' && d.value === 'uppercase');
      if (uppercase && size !== undefined && !/^var\(--label-size(-sm|-xs)?\)$/.test(size) && !OWN_SIZE.some((s) => rule.selector.includes(s))) found.push(`${rule.selector}: ${size}`);
    });
    return found;
  }

  it('sizes every uppercase label with a label size token', () => {
    const found = stylesheets(SRC).flatMap((file) => offenders(file, readFileSync(file, 'utf8')).map((o) => `${file}: ${o}`));
    expect(found).toEqual([]);
  });

  it('fails an uppercase rule with its own size', () => {
    expect(offenders('x.css', '.a { font-size: 0.8rem; text-transform: uppercase; }')).toEqual(['.a: 0.8rem']);
    expect(offenders('x.css', '.a { font-size: var(--label-size-sm); text-transform: uppercase; }')).toEqual([]);
  });
});
