// The Your library page (docs/site/user-library.md#the-page): the active profile's drafts and saved entries. Drafts are
// plain links; entries are a ledger with a status, one primary action, and a ⋯ menu. It never edits an entry: Edit opens
// the create page. The provider enforces every gate.
import { useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#site/lib/gallery/config.ts';
import { openAuthDialog } from '#site/lib/auth/dialog-event.ts';
import { useAuth } from '#site/lib/auth/use-auth.ts';
import { createPath, typePath } from '#site/lib/gallery/library-url.ts';
import { showToast } from '#site/lib/shared/toast.ts';
import { entryStatus } from '#site/lib/submissions/status.ts';
import { getUserLibraryProvider } from '#site/lib/user-library/provider.ts';
import type { UserEntry } from '#site/lib/user-library/types.ts';
import { useUserLibrary } from '#site/lib/user-library/use-user-library.ts';
import {
  ago,
  countLine,
  displayName,
  draftRows,
  FILTER_LABELS,
  filterCounts,
  inFilter,
  LEDGER_FILTERS,
  ledgerRows,
  libraryCounts,
  mostPublished,
  type LedgerFilter,
} from '#site/lib/user-library/view.ts';
import Button, { LinkButton } from '../shared/Button.tsx';
import { Segmented } from '../shared/Controls.tsx';
import Count from '../shared/Count.tsx';
import EntryRow from '../shared/EntryRow.tsx';
import Menu, { type MenuItem } from '../shared/Menu.tsx';
import Tag from '../shared/Tag.tsx';
import './user-library.css';

export interface UserLibraryPageProps {
  /** Site base URL ending in `/`. */
  base: string;
  /** The registry; the built one when not given (tests). */
  registry?: Registry;
  /** The time "autosaved 4 min ago" counts from; now when not given (tests). */
  now?: Date;
}

/** Every type with a create form, as the New menu lists them. */
export function creatableTypes(registry: Registry): { ruleset: string; type: string; label: string }[] {
  return Object.entries(registry).flatMap(([ruleset, config]) =>
    Object.entries(config.types)
      .filter(([, t]) => typeof t.form === 'string')
      .map(([type, t]) => ({ ruleset, type, label: t.label })),
  );
}

export default function UserLibraryPage({ base, registry = registryJson as unknown as Registry, now }: UserLibraryPageProps) {
  const { user, ready } = useAuth();
  const records = useUserLibrary();
  const [filter, setFilter] = useState<LedgerFilter>('all');
  const [type, setType] = useState('');

  if (!ready) return <p class="meta">Loading…</p>;

  const provider = getUserLibraryProvider();
  const label = (r: { ruleset: string; type: string }) => registry[r.ruleset]?.types[r.type]?.label ?? r.type;
  const formHref = (r: UserEntry) => `${base}${createPath(r.ruleset, r.type)}?draft=${encodeURIComponent(r.id)}`;
  const at = (iso: string) => ago(iso, now);

  /** Runs a removal and offers to put the record back, unchanged, for 5 seconds. */
  const removeWithUndo = (record: UserEntry, message: string, run: () => Promise<{ ok: boolean }>) =>
    void run().then((res) => {
      if (!res.ok) return showToast('That could not be done.');
      showToast(message, { action: { label: 'Undo', run: () => void putBack(record) } });
    });
  /** Undo: the record as it was, whether it was removed or only changed. */
  const putBack = async (record: UserEntry) => {
    await provider.remove(record.id);
    await provider.restore(record);
  };

  const drafts = draftRows(records);
  const entries = ledgerRows(records);
  const types = [...new Map(entries.map((r) => [`${r.ruleset}/${r.type}`, r])).values()];
  const counts = filterCounts(entries, type);
  const shown = entries.filter((r) => (type === '' || r.type === type) && inFilter(entryStatus(r).status, filter));
  const published = mostPublished(records);

  const draftList = (
    <>
      <h2 class="user-library__heading">
        Drafts <small>autosaved, only you can see them</small>
      </h2>
      {drafts.length === 0 ? (
        <p class="user-library__empty">No drafts. Anything you start in a create form appears here.</p>
      ) : (
        <ul class="user-library__drafts">
          {drafts.map(({ record, fork }) => (
            <li key={record.id} data-type={record.type} data-fork={fork ? '' : undefined}>
              <span class="entry-row__swatch" aria-hidden="true" />
              <a href={formHref(record)}>{displayName(record)}</a>
              <span class="meta">
                {label(record)} · autosaved {at(record.workingAt ?? '')}
              </span>
              <Button
                variant="ghost"
                class="user-library__delete"
                label={`Delete draft ${displayName(record)}`}
                onClick={() => removeWithUndo(record, `Deleted ${displayName(record)}`, () => provider.remove(record.id))}
              >
                <span aria-hidden="true">×</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  );

  if (!user) {
    return (
      <div class="user-library">
        <header class="user-library__head">
          <h1>Your library</h1>
        </header>
        <div class="user-library__notice" role="status">
          <p>Sign in to keep a library.</p>
          <Button variant="primary" onClick={(e) => openAuthDialog({ mode: 'signin', trigger: e.currentTarget as HTMLElement })}>
            Sign in
          </Button>
        </div>
        {drafts.length > 0 && (
          <>
            {draftList}
            <p class="meta">Signing in moves these into your account.</p>
          </>
        )}
      </div>
    );
  }

  const newItems: MenuItem[] = creatableTypes(registry).map((t) => ({ label: t.label, onSelect: () => window.location.assign(`${base}${createPath(t.ruleset, t.type)}`) }));

  const row = (record: UserEntry) => {
    const { unsaved } = entryStatus(record);
    const name = displayName(record);
    const changed = record.workingAt && unsaved ? record.workingAt : (record.savedAt ?? '');
    const items: MenuItem[] = unsaved
      ? [{ label: 'Discard changes', onSelect: () => removeWithUndo(record, `Discarded changes to ${name}`, () => provider.discard(record.id)) }]
      : [
          { label: 'Edit', onSelect: () => window.location.assign(formHref(record)) },
          {
            label: 'Make a copy',
            onSelect: () => void provider.fork(record.id).then((res) => showToast(res.ok ? `Made a copy of ${name}` : 'That could not be done.')),
          },
          { label: 'Delete', onSelect: () => removeWithUndo(record, `Deleted ${name}`, () => provider.remove(record.id)) },
        ];
    return (
      <EntryRow
        key={record.id}
        variant="ledger"
        href={formHref(record)}
        name={name}
        type={record.type}
        line={
          <>
            <span>{label(record)}</span>
            {unsaved ? <span class="user-library__warn">Unsaved changes</span> : <span>saved {at(changed)}</span>}
          </>
        }
        status={
          <Tag variant="badge" class="status-tag" data-status="saved">
            Saved
          </Tag>
        }
        actions={
          <>
            {unsaved ? (
              <LinkButton href={formHref(record)}>Edit</LinkButton>
            ) : (
              <Button disabled title="Coming soon">
                Submit
              </Button>
            )}
            <Menu id={`more-${record.id.replaceAll('/', '-')}`} label={`More for ${name}`} class="menu user-library__more" trigger={<span aria-hidden="true">⋯</span>} items={items} />
          </>
        }
      />
    );
  };

  return (
    <div class="user-library">
      <header class="user-library__head">
        <div>
          <h1>Your library</h1>
          <p class="meta">{countLine(libraryCounts(records))}</p>
        </div>
        <div class="user-library__links">
          <Menu id="user-library-new" label="New" items={newItems} />
          {published && (
            <a href={`${base}${typePath(published.ruleset, published.type)}?f.author=${encodeURIComponent(user.username)}`}>Your published entries in the Library →</a>
          )}
        </div>
      </header>
      {draftList}
      <div class="user-library__heading-row">
        <h2 class="user-library__heading">
          Entries <small>saved by you</small>
        </h2>
        <div class="user-library__filters">
          <Segmented
            label="Show"
            class="user-library__filter-wide"
            value={filter}
            onChange={setFilter}
            options={LEDGER_FILTERS.map((f) => ({ value: f, children: <>{FILTER_LABELS[f]} <Count value={counts[f]} variant="plain" hint="entries" /></> }))}
          />
          <select class="user-library__filter-narrow" aria-label="Show" value={filter} onChange={(e) => setFilter(e.currentTarget.value as LedgerFilter)}>
            {LEDGER_FILTERS.map((f) => (
              <option key={f} value={f}>
                {FILTER_LABELS[f]} ({counts[f]})
              </option>
            ))}
          </select>
          <select aria-label="Type" value={type} onChange={(e) => setType(e.currentTarget.value)}>
            <option value="">All types</option>
            {types.map((r) => (
              <option key={r.type} value={r.type}>
                {label(r)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {shown.length === 0 ? <p class="user-library__empty">Nothing here with these filters.</p> : <ul class="user-library__ledger">{shown.map(row)}</ul>}
    </div>
  );
}
