// @vitest-environment happy-dom
// Seeded random edits in the rules-text editor (`tests/support/random-editor.ts`): after every edit it saves and prints what it
// shows, and after each sequence both menus still open and undo then redo is exact.
import { expect, it } from 'vitest';
import { edits } from '#scripts/evaluate-create/random.ts';
import { realError, run } from '../../support/random-editor.ts';

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

it('holds its rules through random edits', async () => {
  const broken: Record<number, unknown> = {};
  for (const seed of SEEDS) {
    const found = await run(edits(seed, 30));
    if (Object.keys(found).length) broken[seed] = found;
  }
  console.error = realError;
  expect(broken).toEqual({});
}, 60_000);
