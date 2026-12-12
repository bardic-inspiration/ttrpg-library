// The exporter interface (docs/export.md#exporter-interface). Each exporter is a module in this
// folder, listed by id in config/export.json; the header's Export menu is built from that list,
// so adding an exporter needs no site code.
import type { Entry } from '../lib/data/library.ts';
import type { Skip } from '#lib/translators/types.ts';

export type ExportScope = 'entry' | 'set';

export interface ExportItem {
  entry: Entry;
  derived: Record<string, unknown>;
  /** The names of the entries and rules it links to, by `<type>/<id>`, for formats that write links as names. */
  names?: Record<string, string>;
}

/** What a download left out (docs/export.md#translators), shown on the site after it. */
export interface ExportReport {
  /** False when nothing in the scope could be exported, so no file downloaded. */
  downloaded: boolean;
  skipped: Skip[];
}

/** A file handed to the browser to save. */
export interface ExportFile {
  name: string;
  type: string;
  data: string | Blob;
}

/** An entry's capture fragment to render as an image (docs/export.md#png). */
export interface CaptureRequest {
  /** Where the entry's capture fragment is served, `capture/<ruleset>/<type>/<id>/` under the site base. */
  url: string;
  /** CSS width in pixels. */
  width: number;
  /** CSS width for a fragment marked wide (`data-wide`). */
  wideWidth: number;
  /** Device pixel ratio of the image. */
  scale: number;
}

/** An export that failed on one entry, so the status can name it (docs/export.md#controls). */
export class EntryError extends Error {
  constructor(
    /** The entry, as `<type>/<id>`. */
    readonly entry: string,
    message: string,
  ) {
    super(message);
    this.name = 'EntryError';
  }
}

/** The browser calls an exporter makes, injectable so tests run without a DOM. */
export interface ExportIO {
  fetch: (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
  download: (file: ExportFile) => void;
  now: () => Date;
  /** Loads an entry's capture fragment, renders it off-screen, and returns it as a PNG. */
  capture: (request: CaptureRequest) => Promise<Blob>;
  /** Opens a page of the site, such as the print view. */
  open: (url: string) => void;
}

export interface ExportOptions {
  scope: ExportScope;
  /** The site base URL, ending in `/` (`url()` in site/src/lib/url.ts). */
  base: string;
  /** Defaults to the browser's fetch, a Blob download, the current time, an html-to-image capture, and a new tab. */
  io?: Partial<ExportIO>;
}

/**
 * `print` is the Print button; each `download` exporter is a format in the
 * Download button's menu (docs/export.md#controls).
 */
export type ExportKind = 'print' | 'download';

/** An entry's key parts: all a keys-only exporter reads of it. */
export type EntryKey = Pick<Entry, 'ruleset' | 'type' | 'id'>;

interface ExporterBase {
  id: string;
  kind: ExportKind;
  /** The Print button's text, or the format's name in the Download menu ("PNG", "JSON"). */
  label: string;
  scopes: ExportScope[];
  /**
   * The entry types it offers, as `<ruleset>/<type>` keys, so a type of another ruleset with the
   * same id isn't offered; every type when absent. It reports what it can't carry itself.
   */
  types?: string[];
  /**
   * It exports card entries only: the Export menu offers it while the Collection holds one, and a
   * page type's entries are skipped and reported before it runs (docs/export.md#png).
   */
  cardsOnly?: boolean;
}

/** An exporter that reads each entry in full, so a set action fetches the entries' export bundles first. */
export interface ItemExporter extends ExporterBase {
  keysOnly?: false;
  /** Resolves with a report when the format can't carry everything (docs/export.md#translators). */
  run(items: ExportItem[], options: ExportOptions): Promise<ExportReport | void>;
}

/** An exporter that reads only each entry's ruleset, type, and id, so a set action fetches nothing first. */
export interface KeyExporter extends ExporterBase {
  keysOnly: true;
  run(items: Array<{ entry: EntryKey }>, options: ExportOptions): Promise<ExportReport | void>;
}

/** An exporter declares with `keysOnly` whether it needs entries' items (docs/export.md#exporter-interface). */
export type Exporter = ItemExporter | KeyExporter;
