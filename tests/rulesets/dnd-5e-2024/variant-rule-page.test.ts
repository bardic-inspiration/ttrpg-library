import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import EntryTemplate from '#site/components/templates/EntryTemplate.astro';
import VariantRuleGlanceStrip from '#site/rulesets/dnd-5e-2024/templates/parts/VariantRuleGlanceStrip.astro';
import type { Entry } from '#site/lib/data/library.ts';
import { createContainer } from '#tests/support/container.ts';
import { FIXTURES } from '#tests/support/helpers.ts';
import { textOf } from '#tests/support/library-fixtures.ts';

const fixture = JSON.parse(await readFile(join(FIXTURES, 'variant-rule/3d6-hex-crawl.json'), 'utf8')) as Entry;
const names = new Map<string, string>([
  ['glossary/long-rest', 'Long Rest'],
  ['variant-rule/3d6-hex-crawl', '3D6 Hex Crawl'],
]);
const paths = new Map<string, string>([['glossary/long-rest', 'dnd-5e-2024/rules/glossary/#long-rest']]);

async function renderTemplate(entry: Entry, mode: 'screen' | 'print' | 'capture', embedded = false) {
  const container = await createContainer();
  return container.renderToString(EntryTemplate, {
    props: { entry, derived: {}, names, paths, mode, level: 1, embedded },
  });
}

describe('VariantRulePage and VariantRuleGlanceStrip', () => {
  it('renders 3d6-hex-crawl in screen, print, and capture modes with section anchors', async () => {
    const screenHtml = await renderTemplate(fixture, 'screen');
    expect(screenHtml).toContain('data-type="variant-rule"');
    expect(screenHtml).toContain('id="section-watch-procedure"');
    expect(screenHtml).toContain('id="section-watch-outcomes"');
    expect(screenHtml).toContain('id="section-terrain-dcs"');
    expect(screenHtml).toContain('class="feature-timeline');
    expect(screenHtml).toContain('class="callout"');

    const printHtml = await renderTemplate(fixture, 'print');
    expect(printHtml).toContain('data-mode="print"');
    expect(printHtml).not.toContain('id="section-watch-procedure"');
    expect(textOf(printHtml)).toContain('Lore Built for frontier regions');

    const captureHtml = await renderTemplate(fixture, 'capture');
    expect(captureHtml).toContain('data-mode="capture"');
    expect(textOf(captureHtml)).toContain('Why 3d6?');
  });

  it('shows a preview-list as a list on its page and as its table when embedded, as in a preview', async () => {
    const table = ':::preview-list noun="watch"\n| Watch | Pace |\n|---|---|\n| Dawn | Slow |\n| Dusk | Fast |\n:::';
    const stats = fixture.stats as { sections: { text: string }[] };
    const entry = { ...fixture, stats: { ...stats, sections: [{ ...stats.sections[0], text: table }, ...stats.sections.slice(1)] } } as Entry;
    expect(await renderTemplate(entry, 'screen')).toContain('<astro-island');
    const embedded = await renderTemplate(entry, 'screen', true);
    expect(embedded).not.toContain('<astro-island');
    expect(textOf(embedded)).toContain('Dusk');
  });

  it('keeps a table named when the heading already gives its title, including in print and capture', async () => {
    const stats = fixture.stats as { sections: { text: string }[] };
    const rows = '\n\n| Roll | Pace |\n|---|---|\n| 1 | Slow |\n| 2 | Fast |';
    const text = '**Outcomes**' + rows + '\n\n**Other outcomes**' + rows;
    const entry = { ...fixture, stats: { ...stats, sections: [{ ...stats.sections[0], title: 'Outcomes', text }] } };
    const screen = await renderTemplate(entry, 'screen');
    expect(screen).toContain('aria-label="Table: Outcomes"');
    expect(screen).toContain('<caption class="visually-hidden">Outcomes</caption>');
    expect(screen).toContain('<caption>Other outcomes</caption>');
    for (const mode of ['print', 'capture'] as const) {
      const page = await renderTemplate(entry, mode);
      expect(page).toContain('<caption>Outcomes</caption>');
      expect(page).toContain('<caption>Other outcomes</caption>');
    }
  });

  it('draws capped dice icons in table headers and cells while keeping body prose plain', async () => {
    const html = await renderTemplate(fixture, 'screen');
    const outcomesSection = html.slice(html.indexOf('id="section-watch-outcomes"'), html.indexOf('id="section-terrain-dcs"'));
    const [proseBeforeTable, tableAndAfter] = outcomesSection.split('<div class="md-table"');
    expect(proseBeforeTable).toContain('When rolling 3d6 for a travel watch');
    expect(proseBeforeTable).not.toContain('class="die"');
    expect(tableAndAfter).toContain('3<span class="die"');
    expect(tableAndAfter).toContain('5<span class="die"');
    expect(tableAndAfter).toContain('data-die="d6"');
  });

  it('renders VariantRuleGlanceStrip with Relationship, Domain, Complexity, Affects Core Rules, and Requires', async () => {
    const container = await createContainer();
    const withRequires: Entry = {
      ...fixture,
      requires: [{ ref: 'variant-rule/3d6-hex-crawl', note: 'base crawl' }],
    };
    const html = await container.renderToString(VariantRuleGlanceStrip, {
      props: { entry: withRequires, names, paths },
    });
    const text = textOf(html);
    expect(text).toContain('Relationship Expands');
    expect(text).toContain('Domain Exploration');
    expect(text).toContain('Complexity Moderate');
    expect(text).toContain('Affects Core Rules Wilderness travel pace and navigation, Long Rest (only in safe havens)');
    expect(text).toContain('Requires 3D6 Hex Crawl (base crawl)');
  });

  it('renders all three contrasting mini-library variant rules including companion cards and optional-field omissions', async () => {
    const miniRoot = join(FIXTURES, 'variant-rule-library/content/dnd-5e-2024');
    const loadJson = async (rel: string) => JSON.parse(await readFile(join(miniRoot, rel), 'utf8')) as Entry;
    const hexCrawl = await loadJson('variant-rule/3d6-hex-crawl.json');
    const extremeWeather = await loadJson('variant-rule/extreme-weather-rules.json');
    const herbalism = await loadJson('variant-rule/advanced-herbalism-and-alchemy.json');
    const stormCloak = await loadJson('equipment/storm-cloak.json');

    const miniNames = new Map<string, string>([
      ['glossary/long-rest', 'Long Rest'],
      ['condition/exhaustion', 'Exhaustion'],
      ['condition/frostbitten', 'Frostbitten'],
      ['equipment/storm-cloak', 'Storm Cloak'],
      ['equipment/herbalism-kit', "Herbalist's Kit"],
      ['equipment/alchemists-supplies', "Alchemist's Supplies"],
      ['feat/field-botanist', 'Field Botanist'],
      ['item/aetherial-tincture', 'Aetherial Tincture'],
      ['variant-rule/3d6-hex-crawl', '3D6 Hex Crawl'],
      ['variant-rule/extreme-weather-rules', 'Extreme Weather Rules'],
      ['variant-rule/advanced-herbalism-and-alchemy', 'Advanced Herbalism and Alchemy'],
    ]);

    const container = await createContainer();
    for (const entry of [hexCrawl, extremeWeather, herbalism]) {
      const html = await container.renderToString(EntryTemplate, {
        props: {
          entry,
          derived: {},
          names: miniNames,
          paths,
          shown: entry.id === 'extreme-weather-rules' ? [{ entry: stormCloak, derived: {}, refs: [], refBy: [] }] : [],
          mode: 'screen',
          level: 1,
        },
      });
      expect(html).toContain('data-type="variant-rule"');
      expect(textOf(html)).toContain(entry.name);
      if (entry.id === 'extreme-weather-rules') {
        expect(html).toContain('class="part-card"');
        expect(textOf(html)).toContain('Storm Cloak');
      }

      const stripHtml = await container.renderToString(VariantRuleGlanceStrip, {
        props: { entry, names: miniNames, paths },
      });
      expect(textOf(stripHtml)).toContain('Relationship');
    }

    // Minimal entry omitting complexity, affects, entries, description, requires, and section.kind
    const minimal: Entry = {
      ruleset: 'dnd-5e-2024',
      author: 'bardic-inspiration',
      type: 'variant-rule',
      id: 'minimal-rule',
      name: 'Minimal Rule',
      summary: 'A minimal expansion rule omitting every optional field.',
      stats: {
        mode: 'expands',
        domain: 'social',
        sections: [{ id: 'core', title: 'Core Rule', text: 'Roll a Persuasion check.' }],
      },
      meta: { createdAt: '2026-12-15', source: { kind: 'manual' } },
    };
    const minimalHtml = await container.renderToString(EntryTemplate, {
      props: { entry: minimal, derived: {}, names: miniNames, paths, mode: 'print', level: 1 },
    });
    expect(minimalHtml).toContain('data-type="variant-rule"');
    expect(textOf(minimalHtml)).toContain('Minimal Rule');
    expect(textOf(minimalHtml)).not.toContain('Complexity');
    expect(textOf(minimalHtml)).not.toContain('Affects Core Rules');
    expect(textOf(minimalHtml)).not.toContain('Requires');
  });
});

