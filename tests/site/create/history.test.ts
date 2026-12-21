// The draft's history undoes and redoes (docs/site/create.md#the-create-page).
import { describe, expect, it } from 'vitest';
import { emptyHistory, HISTORY_LIMIT, record, redo, undo } from '#site/lib/create/history.ts';

describe('the draft history', () => {
  it('undoes to the previous draft and redoes it', () => {
    let history = record(emptyHistory<string>(), 'a', 0);
    history = record(history, 'b', 10_000);
    const back = undo(history, 'c')!;
    expect(back.value).toBe('b');
    const again = undo(back.history, 'b')!;
    expect(again.value).toBe('a');
    expect(redo(again.history, 'a')!.value).toBe('b');
    expect(undo(emptyHistory<string>(), 'x')).toBeUndefined();
  });

  it('joins edits that follow one another closely, and keeps the last 50 steps', () => {
    let history = record(emptyHistory<number>(), 0, 0);
    history = record(history, 1, 100);
    expect(history.past).toEqual([0]);
    for (let i = 0; i < HISTORY_LIMIT + 10; i++) history = record(history, i, 10_000 * (i + 1));
    expect(history.past).toHaveLength(HISTORY_LIMIT);
  });

  it('drops what could be redone once a new edit is made', () => {
    const history = record(record(emptyHistory<string>(), 'a', 0), 'b', 10_000);
    const back = undo(history, 'c')!;
    expect(record(back.history, 'b', 20_000).future).toEqual([]);
  });
});
