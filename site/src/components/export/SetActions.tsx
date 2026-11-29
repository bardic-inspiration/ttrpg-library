// The Export button (docs/site.md#page-header, docs/export.md#controls): the shared menu button,
// on the cart alone, on every page. Its menu lists Print first, then the configured download
// formats that offer the set scope, in config order; a card-only format (PNG) shows while the cart
// holds a card entry. Where the cart holds only keys, `resolve` turns them into the library's
// entries first. Unless the exporter reads only the entries' keys, their export bundles are
// fetched first; if any fails, nothing runs and the status says so. A page type's entries are
// skipped by a card-only format and listed in the report, below the status.
import { useState } from 'preact/hooks';
import { configuredChoices, EntryError, type ExportReport as Report, type Exporter } from '../../exporters/index.ts';
import { runSetExport } from '../../exporters/io.ts';
import { targetText, type SetTarget, type TargetEntry } from '../../lib/gallery/selection.ts';
import { typeKey } from '../../lib/type-key.ts';
import DownloadIcon from '../../icons/Download.tsx';
import { MenuButton } from '../shared/Button.tsx';
import ExportReport, { reportStatus } from './ExportReport.tsx';

export interface SetActionsProps {
  target: SetTarget;
  /** The site base URL, ending in `/`. */
  base: string;
  /** Turns the target's entries into the library's, with their names, before an action runs. */
  resolve?: (records: TargetEntry[]) => Promise<TargetEntry[]>;
  /** The page types, as `<ruleset>/<type>`, which have no capture fragment (docs/export.md#png). */
  pageTypes?: readonly string[];
  /** The exporters to offer; the configured ones by default. */
  choices?: Exporter[];
  /** The menu's id, unique on the page. */
  menuId?: string;
  /** Starts with the menu open; for tests and the style guide. */
  open?: boolean;
}

/** What a card-only format skips: a page type's entry, which has no image. */
const PAGE_SKIP = 'A page type has no image.';

export default function SetActions({ target, base, resolve, pageTypes = [], choices = configuredChoices(), menuId = 'export-menu', open }: SetActionsProps) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [report, setReport] = useState<Report | undefined>();
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const empty = target.records.length === 0;
  const isPage = (r: TargetEntry) => pageTypes.includes(typeKey(r.ruleset, r.type));
  const offered = choices.filter((exporter) => !exporter.cardsOnly || target.records.some((r) => !isPage(r)));

  const run = async (exporter: Exporter) => {
    setBusy(true);
    setStatus('');
    setReport(undefined);
    let known = names;
    try {
      const records = resolve ? await resolve(target.records) : target.records;
      if (records.length === 0) return;
      known = new Map(records.flatMap((r) => (r.name === undefined ? [] : [[`${r.type}/${r.id}`, r.name] as const])));
      setNames(known);
      const skipped = exporter.cardsOnly ? records.filter(isPage).map((r) => ({ entry: `${r.type}/${r.id}`, path: '', reason: PAGE_SKIP })) : [];
      const runOn = exporter.cardsOnly ? records.filter((r) => !isPage(r)) : records;
      const result = runOn.length > 0 ? await runSetExport(exporter, runOn, { scope: 'set', base }) : { downloaded: false, skipped: [] };
      const merged = result || skipped.length > 0 ? { downloaded: result ? result.downloaded : true, skipped: [...skipped, ...(result?.skipped ?? [])] } : undefined;
      if (merged) {
        setReport(merged);
        setStatus(reportStatus(exporter.label, merged));
      }
    } catch (error) {
      setStatus(
        error instanceof EntryError
          ? `${exporter.label} failed on ${known.get(error.entry) ?? error.entry}. Nothing downloaded.`
          : `${exporter.label} failed. Try again.`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="set-actions">
      <MenuButton
        id={menuId}
        menuLabel="Export formats"
        disabled={empty || busy}
        open={open}
        items={offered.map((exporter) => ({ key: exporter.id, label: exporter.label, onSelect: () => void run(exporter) }))}
      >
        <DownloadIcon />
        Export
        <span class="visually-hidden"> {targetText(target)}</span>
      </MenuButton>
      <div class="set-actions__feedback">
        <p class="set-actions__status" role="status">
          {status}
        </p>
        {report && <ExportReport report={report} names={names} />}
      </div>
    </div>
  );
}
