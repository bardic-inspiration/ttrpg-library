// The Export button (docs/site/gallery.md#gallery "Collection and set actions", docs/export.md#exporter-interface): which entries an
// export receives, its menu, and the export bundles it loads for them.
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import SetActions from '#site/components/export/SetActions.tsx';
import { configuredChoices, modules } from '#site/exporters/index.ts';
import { bundleUrl, loadExportItems, rawFileUrl, runSetExport } from '#site/exporters/io.ts';
import { collectionKey } from '#site/lib/collection/store.ts';
import type { LibraryRecord } from '#site/lib/gallery/config.ts';
import { setTarget } from '#site/lib/collection/selection.ts';
import { fixtureLibrary } from '#tests/support/library-fixtures.ts';
import { record } from './helpers.ts';

const BASE = '/ttrpg-library/';
const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((id) => record({ id }));
const all = [a!, b!, c!, d!];
const keys = (...records: LibraryRecord[]) => records.map(collectionKey);
const ids = (records: { id: string }[]) => records.map((r) => r.id);

describe('setTarget', () => {
  it('targets the Collection, in the order entries were added', () => {
    expect(ids(setTarget(all, keys(c!, a!)).records)).toEqual(['c', 'a']);
  });

  it('leaves out collection keys the library doesn’t have', () => {
    expect(ids(setTarget(all, ['dnd-5e-2024/creature/gone', collectionKey(b!)]).records)).toEqual(['b']);
  });

  it('targets nothing while the Collection is empty', () => {
    expect(setTarget(all, []).records).toEqual([]);
  });
});

const lib = await fixtureLibrary();

describe('loadExportItems', () => {
  const entries = ['frost-lance', 'cinder-hound'].map((id) => lib.byId(id));
  const served = Object.fromEntries(
    entries.map(({ entry, derived }) => [bundleUrl(BASE, entry), JSON.stringify({ entry, derived })]),
  );
  const fetchFrom = (files: Record<string, string>) => async (url: string) => ({
    ok: url in files,
    status: url in files ? 200 : 404,
    text: async () => files[url] ?? '',
  });

  it('builds bundle URLs beside the raw files', () => {
    expect(bundleUrl(BASE, { ruleset: 'dnd-5e-2024', type: 'spell', id: 'frost-lance' })).toBe(
      '/ttrpg-library/data/dnd-5e-2024/spell/frost-lance.export.json',
    );
  });

  it('returns each entry with its derived values, in order', async () => {
    const items = await loadExportItems(BASE, entries.map(({ entry }) => entry), fetchFrom(served));
    expect(items).toEqual(entries.map(({ entry, derived }) => ({ entry, derived })));
  });

  it('rejects when any bundle fails to load', async () => {
    const [first] = Object.keys(served);
    const partial = Object.fromEntries(Object.entries(served).filter(([url]) => url !== first));
    await expect(loadExportItems(BASE, entries.map(({ entry }) => entry), fetchFrom(partial))).rejects.toThrow(/404/);
  });
});

describe('runSetExport (docs/export.md#exporter-interface)', () => {
  const entries = ['frost-lance', 'cinder-hound'].map((id) => lib.byId(id).entry);
  /** The gallery's records carry each entry's key, not the entry. */
  const records = entries.map((entry) => record({ id: entry.id, type: entry.type, name: entry.name }));
  const bundles = Object.fromEntries(
    ['frost-lance', 'cinder-hound'].map((id) => lib.byId(id)).map(({ entry, derived }) => [bundleUrl(BASE, entry), JSON.stringify({ entry, derived })]),
  );
  const raws = Object.fromEntries(entries.map((entry) => [rawFileUrl(BASE, entry), JSON.stringify(entry)]));
  const io = (files: Record<string, string>) => {
    const fetched: string[] = [];
    const opened: string[] = [];
    return {
      fetched,
      opened,
      io: {
        fetch: async (url: string) => {
          fetched.push(url);
          return { ok: url in files, status: url in files ? 200 : 404, text: async () => files[url] ?? '' };
        },
        open: (url: string) => void opened.push(url),
        download: () => {},
        now: () => new Date(2026, 10, 2),
      },
    };
  };

  it('marks Print, JSON, and PNG as reading only entries’ keys, and Open5e as reading them in full', () => {
    const keysOnly = Object.values(modules).filter((exporter) => exporter.keysOnly).map((exporter) => exporter.id);
    expect(keysOnly.sort()).toEqual(['json', 'png', 'print']);
  });

  it('runs Print on the records’ keys, fetching no bundle', async () => {
    const fake = io(bundles);
    await runSetExport(modules.print!, records, { scope: 'set', base: BASE, io: fake.io });
    expect(fake.fetched).toEqual([]);
    expect(fake.opened).toEqual(['/ttrpg-library/print/?ids=spell/frost-lance,creature/cinder-hound']);
  });

  it('runs JSON on the records’ keys, fetching only the raw files', async () => {
    const fake = io(raws);
    await runSetExport(modules.json!, records, { scope: 'set', base: BASE, io: fake.io });
    expect(fake.fetched).toEqual(Object.keys(raws));
  });

  it('fetches the bundles first for an exporter that reads entries in full', async () => {
    const fake = io(bundles);
    const report = await runSetExport(modules.open5e!, records, { scope: 'set', base: BASE, io: fake.io });
    expect(fake.fetched).toEqual(Object.keys(bundles));
    expect(report).toMatchObject({ downloaded: true });
  });

  it('runs nothing when a bundle fails to load', async () => {
    const fake = io({});
    await expect(runSetExport(modules.open5e!, records, { scope: 'set', base: BASE, io: fake.io })).rejects.toThrow(/404/);
  });
});

describe('the Collection’s export (docs/export.md#controls)', () => {
  const render = (target: ReturnType<typeof setTarget>, props: Record<string, unknown> = {}) => renderToString(h(SetActions, { target, base: BASE, ...props }));
  const formats = (html: string) => [...html.matchAll(/<button type="button" class="button button--(?:primary|secondary)"[^>]*>([^<]+)</g)].map((m) => m[1]);

  it('is titled for the Collection’s count, naming a group of one button per format, then Clear', () => {
    const html = render(setTarget(all, keys(a!, b!, c!)));
    expect(html).toContain('<p class="label set-actions__title" id="collection-export-title">Export 3 entries</p>');
    expect(html).toContain('<div class="set-actions__formats" role="group" aria-labelledby="collection-export-title">');
    expect(html.match(/<button/g)).toHaveLength(configuredChoices().length + 1);
    expect(html).toContain('<button type="button" class="button button--link set-actions__clear">Clear collection</button>');
    expect(render(setTarget(all, keys(a!)))).toContain('>Export 1 entry<');
  });

  it('lists Print first, then the download formats in config order, PNG while the Collection holds a card entry', () => {
    expect(formats(render(setTarget(all, keys(a!, b!))))).toEqual(['Print', 'PNG', 'JSON', 'Open5e']);
    const classes = [record({ id: 'wizard', type: 'class' }), record({ id: 'bard', type: 'class' })];
    const pagesOnly = render(setTarget(classes, keys(...classes)), { pageTypes: ['dnd-5e-2024/class'] });
    expect(formats(pagesOnly)).toEqual(['Print', 'JSON', 'Open5e']);
    const mixed = render(setTarget([...classes, a!], keys(classes[0]!, a!)), { pageTypes: ['dnd-5e-2024/class'] });
    expect(formats(mixed)).toContain('PNG');
  });

  it('has no page size selector: the reader picks the paper in the print dialog (docs/export.md#print-layout)', () => {
    const html = render(setTarget(all, keys(a!)));
    expect(html).not.toContain('<select');
    expect(html).not.toContain('Page size');
  });

  it('disables the formats while the Collection is empty, offering no card-only format', () => {
    expect(render(setTarget(all, [])).match(/<button[^>]*button--(?:primary|secondary)[^>]*disabled/g)).toHaveLength(configuredChoices().filter((e) => !e.cardsOnly).length);
    expect(render(setTarget(all, keys(a!)))).not.toMatch(/<button[^>]*disabled/);
  });

  it('reports failures in a polite status region', () => {
    expect(render(setTarget(all, []))).toContain('role="status"');
  });
});
