// PNG export (docs/export.md#png, docs/export.md#export-config): which entries capture wide, the
// files one or several entries download as, and a failed capture.
import { describe, expect, it } from 'vitest';
import config from '../../config/export.json' with { type: 'json' };
import { captureUrl, isWide, png } from '../../site/src/exporters/png.ts';
import { DIAGRAM_STYLES, inlineDiagramStyles } from '../../site/src/lib/capture.ts';
import { crc32, zip } from '../../site/src/lib/zip.ts';
import { EntryError, type CaptureRequest, type EntryKey, type ExportFile } from '../../site/src/exporters/types.ts';
import type { Entry } from '../../site/src/lib/library.ts';
import { fixtureLibrary } from './library-fixtures.ts';

const lib = await fixtureLibrary();
const hound = lib.byId('cinder-hound').entry;
const key = (id: string): { entry: EntryKey } => {
  const { ruleset, type } = lib.byId(id).entry;
  return { entry: { ruleset, type, id } };
};
const withStats = (entry: Entry, stats: Record<string, unknown>): Entry => ({
  ...entry,
  stats: { ...(entry.stats as Record<string, unknown>), ...stats },
});
const actions = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `Action ${i + 1}`, text: 'It acts.' }));

function fakeIO() {
  const downloads: ExportFile[] = [];
  const captures: CaptureRequest[] = [];
  return {
    downloads,
    captures,
    io: {
      capture: async (request: CaptureRequest) => {
        captures.push(request);
        return new Blob([`png of ${request.url}`], { type: 'image/png' });
      },
      download: (file: ExportFile) => void downloads.push(file),
      now: () => new Date(2026, 10, 29, 12, 0, 0),
    },
  };
}

const BASE = '/ttrpg-library/';
const request = (id: string): CaptureRequest => ({ url: captureUrl(BASE, key(id).entry), width: config.png.width, wideWidth: config.png.wideWidth, scale: config.png.scale });

/** The files a stored zip holds, by name, read back from its central directory. */
function unzip(bytes: Uint8Array): Map<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const files = new Map<string, string>();
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    expect(crc32(data)).toBe(crc);
    files.set(name, new TextDecoder().decode(data));
    at += 46 + nameLength;
  }
  return files;
}

describe('which entries capture wide (docs/export.md#export-config)', () => {
  it('a creature with more than six actions, or with legendary actions', () => {
    expect(isWide(hound)).toBe(false);
    expect(isWide(withStats(hound, { actions: actions(6) }))).toBe(false);
    expect(isWide(withStats(hound, { actions: actions(7) }))).toBe(true);
    expect(isWide(withStats(hound, { legendaryActions: { uses: 3, items: actions(1) } }))).toBe(true);
  });

  it('no other type', () => {
    expect(isWide(lib.byId('frost-lance').entry)).toBe(false);
    expect(isWide(withStats(lib.byId('wand-of-frost-lances').entry, { actions: actions(9) }))).toBe(false);
  });
});

describe('PNG export (docs/export.md#png)', () => {
  it('captures one entry’s fragment at the configured widths and scale and downloads <id>.png', async () => {
    const fake = fakeIO();
    await png.run([key('cinder-hound')], { scope: 'set', base: BASE, io: fake.io });
    expect(fake.captures).toEqual([request('cinder-hound')]);
    expect(fake.captures[0]!.url).toBe('/ttrpg-library/capture/dnd-5e-2024/creature/cinder-hound/');
    expect(fake.downloads.map((f) => [f.name, f.type])).toEqual([['cinder-hound.png', 'image/png']]);
  });

  it('downloads several entries as one zip of <type>-<id>.png, in cart order', async () => {
    const fake = fakeIO();
    await png.run([key('frost-lance'), key('cinder-hound')], { scope: 'set', base: BASE, io: fake.io });
    expect(fake.captures).toEqual([request('frost-lance'), request('cinder-hound')]);
    const [file] = fake.downloads;
    expect([file?.name, file?.type]).toEqual(['library-20261129.png.zip', 'application/zip']);
    const files = unzip(new Uint8Array(await (file!.data as Blob).arrayBuffer()));
    expect([...files.keys()]).toEqual(['spell-frost-lance.png', 'creature-cinder-hound.png']);
    expect(files.get('creature-cinder-hound.png')).toBe('png of /ttrpg-library/capture/dnd-5e-2024/creature/cinder-hound/');
  });

  it('downloads nothing when a capture fails, naming the entry', async () => {
    const fake = fakeIO();
    const io = { ...fake.io, capture: async (r: CaptureRequest) => (r.url.includes('cinder-hound') ? Promise.reject(new Error('404')) : fake.io.capture(r)) };
    const failed = png.run([key('frost-lance'), key('cinder-hound')], { scope: 'set', base: BASE, io });
    await expect(failed).rejects.toBeInstanceOf(EntryError);
    await expect(failed).rejects.toMatchObject({ entry: 'creature/cinder-hound' });
    expect(fake.downloads).toEqual([]);
  });

  it('exports card entries only, reading only their keys', () => {
    expect(png).toMatchObject({ cardsOnly: true, keysOnly: true });
    expect(png.scopes).toContain('set');
  });
});

describe('the zip (site/src/lib/zip.ts)', () => {
  it('stores each file with its CRC-32, readable by unzip', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    const bytes = zip([
      { name: 'a.png', data: new TextEncoder().encode('first') },
      { name: 'b.png', data: new TextEncoder().encode('second') },
    ]);
    expect([...unzip(bytes)]).toEqual([
      ['a.png', 'first'],
      ['b.png', 'second'],
    ]);
  });
});

describe('PNG capture source (docs/export.md#png, docs/styling.md#styling-system)', () => {
  async function render(loaded: ReturnType<typeof lib.byId>): Promise<string> {
    const { experimental_AstroContainer: AstroContainer } = await import('astro/container');
    const { default: CaptureSource } = await import('../../site/src/components/detail/CaptureSource.astro');
    const { createContainer } = await import('./container.ts');
    const container = await createContainer();
    return container.renderToString(CaptureSource, { props: { loaded, names: lib.names } });
  }

  it('renders the template in capture mode as bare markup, a capture fragment', async () => {
    const html = await render(lib.byId('cinder-hound'));
    expect(html).toMatch(/^\s*<div class="capture[^"]*"/);
    expect(html).not.toContain('<template');
    expect(html).toContain('data-mode="capture"');
    expect(html).toContain('Includes adapted SRD 5.2 material, CC-BY-4.0');
    expect(html).not.toContain('data-wide');
  });

  it('omits the art placeholder and includes art when present', async () => {
    const loaded = lib.byId('cinder-hound');
    expect(await render(loaded)).not.toContain('media--art');
    const withArt = await render({ ...loaded, entry: { ...loaded.entry, image: 'assets/images/dnd-5e-2024/creature/cinder-hound.webp' } });
    expect(withArt).toMatch(/<img class="media media--art" src="[^"]*cinder-hound\.webp" alt="Cinder Hound"/);
  });

  it('marks a wide creature for the two-column capture', async () => {
    const loaded = lib.byId('cinder-hound');
    const html = await render({ ...loaded, entry: withStats(loaded.entry, { actions: actions(7) }) });
    expect(html).toContain('data-wide');
  });
});

describe('PNG capture of a map diagram (docs/export.md#png)', () => {
  it("writes each diagram shape's computed colors and label font onto it, since html-to-image copies only the svg's own", () => {
    const set: Record<string, Record<string, string>> = {};
    const shape = (id: string) => ({ id, style: { setProperty: (name: string, value: string) => ((set[id] ??= {})[name] = value) } });
    const shapes = [shape('wall'), shape('label')];
    let selector = '';
    const root = { querySelectorAll: (s: string) => ((selector = s), shapes) } as unknown as ParentNode;
    inlineDiagramStyles(root, (element) => ({ getPropertyValue: (name: string) => `${(element as unknown as { id: string }).id}:${name}` }));
    expect(selector).toBe('svg.diagram *');
    expect(DIAGRAM_STYLES).toEqual(expect.arrayContaining(['fill', 'stroke', 'font-family']));
    for (const id of ['wall', 'label']) expect(set[id]).toEqual(Object.fromEntries(DIAGRAM_STYLES.map((name) => [name, `${id}:${name}`])));
  });
});
