import { expect, it } from 'vitest';
import { pruneFixtureLibrary } from './helpers.ts';

it('prunes prose links and indirect dependents while preserving replacements and existing validation errors', () => {
  const entries = [
    { type: 'character', id: 'guide' },
    { type: 'character', id: 'keeper' },
    { type: 'item', id: 'seal', description: 'Carved by {ref:character/guide}.' },
    { type: 'module', id: 'gate', stats: { parts: [{ text: 'Offer the {ref:item/seal}.' }] } },
    { type: 'campaign', id: 'road', stats: { modules: [{ ref: 'module/gate' }] } },
    { type: 'item', id: 'key', description: 'Held by {ref:character/keeper}.' },
    { type: 'item', id: 'letter', description: 'Signed by {ref:character/unknown}.' },
  ];
  const kept = pruneFixtureLibrary(entries, ['character', 'item', 'module', 'campaign'], ['character'], [
    { type: 'character', id: 'keeper' },
  ]);
  expect(kept.map((entry) => entry.id)).toEqual(['key', 'letter']);
});
