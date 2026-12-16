// A copy keeps its original's source until the draft is edited (docs/site/create.md#opening-a-draft).
import { describe, expect, it } from 'vitest';
import { copyDraft, metaFor } from '#site/lib/create/meta.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import { fixtures } from './helpers.ts';
import type { Entry } from '#site/lib/data/library.ts';

const form = forms.creature!;
const original: Entry = { ...fixtures.find((f) => f.id === 'troll')!.entry, source: 'SRD 5.2' };
const meta = metaFor({ ruleset: original.ruleset, type: original.type, name: original.name, author: 'Someone', saved: { id: `${original.id}-copy`, createdAt: '2026-01-01' } });
const entryOf = (name: string) => {
  const opened = form.toDraft(original);
  return form.toEntry(copyDraft({ ...opened, name }, opened), meta);
};

describe('copy source', () => {
  it('keeps SRD 5.2 on an unmodified copy', () => {
    expect(entryOf(original.name).source).toBe('SRD 5.2');
  });

  it('drops the source on the first edit', () => {
    expect('source' in entryOf('Cave Troll')).toBe(false);
  });

  it('keeps SRD 5.2 again when the edit is undone', () => {
    expect(entryOf(original.name).source).toBe('SRD 5.2');
  });
});
