// The create page's links to its first problems (docs/site/create.md#the-create-page).
import { describe, expect, it } from 'vitest';
import type { Issue } from '#lib/check/index.ts';
import { firstProblems } from '#site/components/create/problem-text.ts';

const issue = (message: string) => ({ level: 'error', message }) as Issue;

describe('firstProblems', () => {
  it('names each field once, by its first problem, and leaves out a problem of no field', () => {
    const name = issue('name: must NOT have fewer than 1 characters');
    const time = issue('stats.castingTime.trigger: must NOT have fewer than 1 characters');
    expect(firstProblems([name, issue('name: must NOT have fewer than 3 characters'), issue('Something is wrong'), time])).toEqual([
      { label: 'Name', issue: name },
      { label: 'Casting time trigger', issue: time },
    ]);
  });

  it('stops at five', () => {
    expect(firstProblems(Array.from({ length: 9 }, (_, i) => issue(`stats.field${'abcdefghi'[i]}: must NOT have fewer than 1 characters`)))).toHaveLength(5);
  });
});
