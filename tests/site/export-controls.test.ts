// Export (docs/export.md#controls): the one export control, in the header, and what's left of
// export elsewhere: a detail page's Collection button, and no Print on a rules page.
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import CollectButton from '#site/components/collection/CollectButton.tsx';
import ExportReport, { reportStatus } from '#site/components/export/ExportReport.tsx';
import { configuredChoices, menuChoices, modules } from '#site/exporters/index.ts';
import { isPageType } from '#site/lib/data/library.ts';
import { fixtureLibrary } from '#tests/support/library-fixtures.ts';

const lib = await fixtureLibrary();
const ids = (exporters: { id: string }[]) => exporters.map((e) => e.id);

describe('the Export menu (docs/export.md#controls)', () => {
  it('lists Print first, then the download formats that offer the set scope, in config order', () => {
    expect(ids(configuredChoices())).toEqual(['print', 'png', 'json', 'open5e']);
    expect(configuredChoices().map((e) => e.label)).toEqual(['Print', 'PNG', 'JSON', 'Open5e']);
    expect(ids(menuChoices([modules.json!, modules.print!]))).toEqual(['print', 'json']);
  });

  it('marks every exporter as Print or a download format', () => {
    for (const exporter of Object.values(modules)) expect(['print', 'download']).toContain(exporter.kind);
  });
});

describe('a detail page’s Collection button (docs/site/collection.md#the-collection)', () => {
  it('is the primary "Add to collection" button alone, with no Print or Download', () => {
    const { entry } = lib.byId('cinder-hound');
    const html = renderToString(h(CollectButton, { entry, ready: true }));
    expect(html).toMatch(/^<button type="button" class="button button--primary collect-button" aria-pressed="false"><svg[^]*<\/svg>Add to collection<\/button>$/);
    expect(html).not.toContain('Print');
    expect(html).not.toContain('Download');
  });

  it('renders nothing before it hydrates', () => {
    expect(renderToString(h(CollectButton, { entry: lib.byId('cinder-hound').entry }))).toBe('');
  });
});

describe('page types (docs/content-model.md#components)', () => {
  it('are the types that list components', () => {
    for (const type of ['class', 'subclass', 'species']) expect(isPageType('dnd-5e-2024', type)).toBe(true);
    for (const type of ['spell', 'creature', 'item', 'class-feature']) expect(isPageType('dnd-5e-2024', type)).toBe(false);
  });
});

describe('the export report (docs/export.md#controls)', () => {
  const skipped = [
    { entry: 'creature/cinder-hound', path: 'summary', reason: 'Open5e has no field for a summary.' },
    { entry: 'creature/cinder-hound', path: 'stats.traits[0].text', reason: 'The link to Fire became plain text.' },
    { entry: 'feat/grappler', path: '', reason: 'Open5e doesn\'t cover the feat type, so it isn\'t exported.' },
  ];

  it('says how many things didn\'t carry over, or that nothing downloaded', () => {
    expect(reportStatus('Open5e', { downloaded: true, skipped })).toBe('Downloaded Open5e. 3 things didn\'t carry over.');
    expect(reportStatus('Open5e', { downloaded: true, skipped: skipped.slice(0, 1) })).toBe('Downloaded Open5e. 1 thing didn\'t carry over.');
    expect(reportStatus('Open5e', { downloaded: true, skipped: [] })).toBe('');
    expect(reportStatus('Open5e', { downloaded: false, skipped })).toBe('Nothing here exports as Open5e.');
  });

  it('lists each skip under its entry\'s name, in a disclosure', () => {
    const names = new Map([['creature/cinder-hound', 'Cinder Hound']]);
    const html = renderToString(h(ExportReport, { report: { downloaded: true, skipped }, names }));
    expect(html).toMatch(/^<details class="export-report"><summary class="disclosure"><span class="chevron" aria-hidden="true"><\/span>What didn't carry over<\/summary>/);
    const region = html.match(/<div [^>]*role="region"[^>]*>/)?.[0];
    expect(region).toMatch(/tabindex="0"/i);
    expect(region).toMatch(/aria-label="[^"]+"/);
    expect(html).toContain('<span class="export-report__entry">Cinder Hound</span>');
    expect(html).toContain('<span class="export-report__entry">feat/grappler</span>');
    expect(html).toContain('<code>stats.traits[0].text</code> The link to Fire became plain text.');
    expect(renderToString(h(ExportReport, { report: { downloaded: true, skipped: [] }, names }))).toBe('');
  });
});
