// The Collection drawer's foot (docs/site/collection.md#the-collection, docs/export.md#controls): export
// and Clear, on the Collection alone. "Export <n> entries" names a group of one button per format:
// Print first, as the primary button, then the configured download formats that offer the set
// scope, in config order, two per row; a card-only format (PNG) shows while the Collection holds a
// card entry. Under them, Clear collection, a link button, empties the Collection. Where the
// Collection holds only keys, `resolve` turns them into the library's entries first. Unless the
// exporter reads only the entries' keys, their export bundles are fetched first; if any fails,
// nothing runs and the status says so. A page type's entries are skipped by a card-only format
// and listed in the report, below the status.
import { useState } from 'preact/hooks';
import { configuredChoices, EntryError, type ExportReport as Report, type Exporter } from '#site/exporters/index.ts';
import { runSetExport } from '#site/exporters/io.ts';
import './set-actions.css';
import { writeCollection } from '#site/lib/collection/store.ts';
import { exportTitle } from '#site/lib/collection/view.ts';
import type { SetTarget, TargetEntry } from '#site/lib/collection/selection.ts';
import { typeKey } from '#site/lib/data/type-key.ts';
import Button from '../shared/Button.tsx';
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
  /** Called once Clear collection has emptied the Collection. */
  onClear?: () => void;
  /** The title's id, unique on the page. */
  id?: string;
}

/** What a card-only format skips: a page type's entry, which has no image. */
const PAGE_SKIP = 'A page type has no image.';

export default function SetActions({ target, base, resolve, pageTypes = [], choices = configuredChoices(), onClear, id = 'collection-export' }: SetActionsProps) {
  const [running, setRunning] = useState<string>();
  const busy = running !== undefined;
  const [status, setStatus] = useState('');
  const [report, setReport] = useState<Report | undefined>();
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const empty = target.records.length === 0;
  const isPage = (r: TargetEntry) => pageTypes.includes(typeKey(r.ruleset, r.type));
  const offered = choices.filter((exporter) => !exporter.cardsOnly || target.records.some((r) => !isPage(r)));
  const titleId = `${id}-title`;

  const run = async (exporter: Exporter) => {
    setRunning(exporter.id);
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
      setRunning(undefined);
    }
  };

  const clear = () => {
    writeCollection([]);
    onClear?.();
  };

  return (
    <div class="set-actions">
      <p class="label set-actions__title" id={titleId}>
        {exportTitle(target.records.length)}
      </p>
      <div class="set-actions__formats" role="group" aria-labelledby={titleId}>
        {offered.map((exporter) => (
          <Button
            key={exporter.id}
            variant={exporter.kind === 'print' ? 'primary' : 'secondary'}
            disabled={empty || busy}
            aria-busy={running === exporter.id || undefined}
            onClick={() => void run(exporter)}
          >
            {exporter.label}
          </Button>
        ))}
      </div>
      <Button variant="link" class="set-actions__clear" disabled={busy} onClick={clear}>
        Clear collection
      </Button>
      <div class="set-actions__feedback">
        <p class="set-actions__status" role="status">
          {status}
        </p>
        {report && <ExportReport report={report} names={names} />}
      </div>
    </div>
  );
}
