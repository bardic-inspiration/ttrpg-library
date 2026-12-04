// PNG export (docs/export.md#png, docs/export.md#export-config). Captures each card entry's
// capture fragment (the art when present, the type template in `capture` mode, and the short SRD
// attribution) at a fixed CSS width from config/export.json, or the wide width for a fragment
// marked wide, at the configured scale. One entry downloads as `<id>.png`; several as one zip,
// `library-<YYYYMMDD>.png.zip`, holding `<type>-<id>.png` per entry in order. If any capture
// fails, nothing downloads. A page type has no capture fragment, so it's skipped before this runs.
import config from '../../../config/export.json' with { type: 'json' };
import type { Entry } from '../lib/library.ts';
import { zip } from '../lib/zip.ts';
import { resolveIO } from './io.ts';
import { dateStamp } from './json.ts';
import { EntryError, type EntryKey, type ExportIO, type KeyExporter } from './types.ts';

/** A creature with legendary actions or more than six actions captures at the wide width. */
export function isWide(entry: Entry): boolean {
  if (entry.type !== 'creature') return false;
  const stats = (entry.stats ?? {}) as { actions?: unknown[]; legendaryActions?: unknown };
  return stats.legendaryActions != null || (stats.actions?.length ?? 0) > 6;
}

/** The URL of an entry's capture fragment, written by the build (docs/export.md#png). */
export const captureUrl = (base: string, entry: EntryKey): string => `${base}capture/${entry.ruleset}/${entry.type}/${entry.id}/`;

async function capture(io: ExportIO, base: string, entry: EntryKey): Promise<Blob> {
  try {
    return await io.capture({ url: captureUrl(base, entry), width: config.png.width, wideWidth: config.png.wideWidth, scale: config.png.scale });
  } catch (error) {
    throw new EntryError(`${entry.type}/${entry.id}`, `Capturing ${entry.type}/${entry.id} failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export const png: KeyExporter = {
  id: 'png',
  kind: 'download',
  label: 'PNG',
  scopes: ['entry', 'set'],
  keysOnly: true,
  cardsOnly: true,
  async run(items, options) {
    if (items.length === 0) throw new Error('PNG export takes at least one entry');
    if (options.scope === 'entry' && items.length !== 1) throw new Error('Entry export takes exactly one entry');
    const io = resolveIO(options);
    // Each in turn, so one capture host is on the page at a time.
    const images: Blob[] = [];
    for (const { entry } of items) images.push(await capture(io, options.base, entry));
    if (items.length === 1) {
      io.download({ name: `${items[0]!.entry.id}.png`, type: 'image/png', data: images[0]! });
      return;
    }
    const files = await Promise.all(items.map(async ({ entry }, i) => ({ name: `${entry.type}-${entry.id}.png`, data: new Uint8Array(await images[i]!.arrayBuffer()) })));
    const now = io.now();
    io.download({ name: `library-${dateStamp(now)}.png.zip`, type: 'application/zip', data: new Blob([zip(files, now)], { type: 'application/zip' }) });
  },
};
