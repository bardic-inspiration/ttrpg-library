// A page form's list of refs or plain names (docs/site/create.md#page-forms), such as a creature's gear or condition immunities: a row
// per item with its note and count, and under them a search that adds one from the library.
import type { ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';
import Button from '#site/components/shared/Button.tsx';
import CloseIcon from '#site/icons/Close.tsx';
import { renderInlineMarkdown } from '#site/lib/entries/markdown.ts';
import { EditorEnvContext } from '../editor-env.ts';
import EditText from './EditText.tsx';
import type { RefRecord } from './RefPick.tsx';
import RefSearch from './RefSearch.tsx';
import Scrub from './Scrub.tsx';
import { openBeside } from './link.ts';

export type RefRow = string | { ref: string; note?: string; count?: number };

/** One item: its name (a ref's as a link to its entry, plain text editable in place), its own controls, a ref's note, and Remove. */
export function RefRowItem({ name, item, onChange, onRemove, children }: { name: string; item: RefRow; onChange: (next: RefRow) => void; onRemove: () => void; children?: ComponentChildren }) {
  const refs = useContext(EditorEnvContext)?.textRefs;
  return (
    <div class="page-ref-rows__row">
      <span class="page-ref-rows__name">
        {typeof item === 'string' ? (
          <EditText label={name} value={item} placeholder="Name" onChange={(next) => onChange(next ?? '')} />
        ) : refs?.names.has(item.ref) ? (
          <span onClick={openBeside} dangerouslySetInnerHTML={{ __html: renderInlineMarkdown(`{ref:${item.ref}}`, refs) }} />
        ) : (
          item.ref
        )}
      </span>
      {children && <span class="page-ref-rows__extra">{children}</span>}
      {typeof item !== 'string' && <EditText label={`${name} note`} class="page-ref-rows__note" value={item.note} placeholder="note" onChange={(note) => onChange({ ...item, note })} />}
      <Button variant="ghost" class="page-row-remove" label={`Remove ${name}`} onClick={onRemove}>
        <CloseIcon />
      </Button>
    </div>
  );
}

export interface RefRowsProps {
  /** The list's printed name. */
  label: string;
  path: string;
  items: readonly RefRow[];
  records: readonly RefRecord[];
  onChange: (items: RefRow[]) => void;
  /** An item may be plain text instead of a ref. */
  text?: boolean;
  /** A ref may carry a count. */
  count?: boolean;
}

export default function RefRows({ label, path, items, records, onChange, text, count }: RefRowsProps) {
  return (
    <div class="page-ref-rows page-ref-rows--items" role="group" aria-label={label} data-control-path={path}>
      {items.map((item, i) => {
        const name = `${label} ${i + 1}`;
        const set = (next: RefRow) => onChange(items.map((it, at) => (at === i ? next : it)));
        return (
          <RefRowItem key={i} name={name} item={item} onChange={set} onRemove={() => onChange(items.filter((_, at) => at !== i))}>
            {count && typeof item !== 'string' && (
              <>
                × <Scrub label={`${name} count`} value={item.count ?? 1} min={1} max={99} onChange={(next) => set({ ...item, count: next === 1 ? undefined : next })} />
              </>
            )}
          </RefRowItem>
        );
      })}
      <RefSearch label={`Add to ${label} from the library`} records={records} onRef={(ref) => onChange([...items, { ref }])} {...(text && { onText: (typed: string) => onChange([...items, typed]) })} />
    </div>
  );
}
