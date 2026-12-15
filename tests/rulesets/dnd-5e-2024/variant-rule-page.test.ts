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

async function renderTemplate(entry: Entry, mode: 'screen' | 'print' | 'capture') {
  const container = await createContainer();
  return container.renderToString(EntryTemplate, {
    props: { entry, derived: {}, names, paths, mode, level: 1 },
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
});
