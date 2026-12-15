// The form every type starts with (docs/site/create.md#form-modules): name and summary editable, everything else passed
// through unchanged, so any entry opens and saves without loss. Each type's form takes fields over from here.
import type { Entry } from '#site/lib/data/library.ts';
import type { Draft, DraftMeta, FormModule, FormProps } from './types.ts';

const OWN = new Set(['ruleset', 'type', 'id', 'author', 'meta', 'name', 'summary', 'description', 'stats']);

export function toDraft(entry: Entry): Draft {
  return {
    name: entry.name,
    summary: entry.summary,
    ...(entry.description !== undefined && { description: entry.description }),
    stats: entry.stats,
    rest: Object.fromEntries(Object.entries(entry).filter(([key]) => !OWN.has(key))),
  };
}

export function toEntry(draft: Draft, meta: DraftMeta): Entry {
  return {
    ...draft.rest,
    ruleset: meta.ruleset,
    author: meta.author,
    type: meta.type,
    id: meta.id,
    name: draft.name,
    summary: draft.summary,
    ...(draft.description !== undefined && { description: draft.description }),
    stats: draft.stats,
    meta: meta.meta,
  };
}

function StubForm({ draft, onChange }: FormProps) {
  return (
    <div class="create-fields">
      <label class="create-field">
        <span class="create-field__label">Name</span>
        <input type="text" value={draft.name} maxLength={80} onInput={(event) => onChange({ ...draft, name: event.currentTarget.value })} />
      </label>
      <label class="create-field">
        <span class="create-field__label">Summary</span>
        <input type="text" maxLength={160} value={draft.summary} onInput={(event) => onChange({ ...draft, summary: event.currentTarget.value })} />
      </label>
    </div>
  );
}

export const stubForm = (): FormModule => ({ sections: [{ id: 'basics', label: 'Basics' }], toDraft, toEntry, Form: StubForm });
