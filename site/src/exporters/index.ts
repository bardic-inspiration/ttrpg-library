// The exporter registry (docs/export.md#exporter-interface, docs/export.md#export-config): config/export.json lists the
// exporters, in menu order, by id. The header's Export menu lists them (docs/export.md#controls).
import config from '../../../config/export.json' with { type: 'json' };
import { json } from './json.ts';
import { open5e } from './open5e.ts';
import { png } from './png.ts';
import { print } from './print.ts';
import type { ExportScope, Exporter } from './types.ts';

export const modules: Record<string, Exporter> = { json, open5e, png, print };

/** The exporters named by `ids`, in order, optionally only those offering `scope`. An unknown id is a build error. */
export function exportersFor(ids: string[], scope?: ExportScope): Exporter[] {
  return ids
    .map((id) => {
      const exporter = modules[id];
      if (!exporter) throw new Error(`config/export.json lists unknown exporter "${id}"`);
      return exporter;
    })
    .filter((exporter) => !scope || exporter.scopes.includes(scope));
}

/** The configured exporters, optionally only those offering `scope`. */
export const configuredExporters = (scope?: ExportScope): Exporter[] => exportersFor(config.exporters, scope);

/** The Export menu's choices (docs/export.md#controls): Print first, then the download formats, in config order. */
export const menuChoices = (exporters: Exporter[]): Exporter[] => [
  ...exporters.filter((exporter) => exporter.kind === 'print'),
  ...exporters.filter((exporter) => exporter.kind === 'download'),
];

/** The configured Export menu, for the cart's set scope. */
export const configuredChoices = (): Exporter[] => menuChoices(configuredExporters('set'));

export type { CaptureRequest, ExportItem, ExportKind, ExportOptions, ExportReport, ExportScope, Exporter } from './types.ts';
export { EntryError } from './types.ts';
