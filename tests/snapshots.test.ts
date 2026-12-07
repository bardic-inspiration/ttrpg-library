import { describe, expect, it } from 'vitest';
import { SNAPSHOT_WIDTHS, defaultLabel, isValidLabel, snapshotFile, snapshotPages } from '../scripts/snapshots/index.ts';

const record = (ruleset: string, type: string, id: string) => ({
  id,
  ruleset,
  type,
  name: id,
  url: `/ttrpg-library/${ruleset}/${type}/${id}/`,
  facets: {},
});

describe('snapshotPages (docs/styling.md#refinement-workflow)', () => {
  it('captures home (the first entry’s ruleset’s Library), the style guide, key type list pages, Conditions, and the first detail page of each type', () => {
    const pages = snapshotPages([
      record('dnd-5e-2024', 'creature', 'cinder-hound'),
      record('dnd-5e-2024', 'creature', 'ash-wolf'),
      record('dnd-5e-2024', 'class', 'wizard'),
      record('dnd-5e-2024', 'spell', 'frost-lance'),
    ]);
    expect(pages).toEqual([
      { file: 'home', path: 'dnd-5e-2024/' },
      { file: 'styleguide', path: 'styleguide/' },
      { file: 'dnd-5e-2024-class-list', path: 'dnd-5e-2024/class/' },
      { file: 'dnd-5e-2024-spell-list', path: 'dnd-5e-2024/spell/' },
      { file: 'dnd-5e-2024-conditions', path: 'dnd-5e-2024/rules/conditions/' },
      { file: 'dnd-5e-2024-creature', path: 'dnd-5e-2024/creature/cinder-hound/' },
      { file: 'dnd-5e-2024-class', path: 'dnd-5e-2024/class/wizard/' },
      { file: 'dnd-5e-2024-spell', path: 'dnd-5e-2024/spell/frost-lance/' },
    ]);
  });

  it('includes list-layout rules pages from loaded rulesPages only for rulesets present in records', () => {
    const pages = snapshotPages(
      [record('custom', 'spell', 'zap')],
      [
        { ruleset: 'custom', id: 'glossary', layout: 'sections' },
        { ruleset: 'custom', id: 'conditions', layout: 'list' },
        { ruleset: 'other', id: 'conditions', layout: 'list' },
      ],
    );
    expect(pages).toEqual([
      { file: 'home', path: 'custom/' },
      { file: 'styleguide', path: 'styleguide/' },
      { file: 'custom-spell-list', path: 'custom/spell/' },
      { file: 'custom-conditions', path: 'custom/rules/conditions/' },
      { file: 'custom-spell', path: 'custom/spell/zap/' },
    ]);
  });

  it('keeps the same type in two rulesets apart', () => {
    const files = snapshotPages([record('a', 'spell', 'x'), record('b', 'spell', 'y')]).map((p) => p.file);
    expect(files).toEqual(['home', 'styleguide', 'a-spell-list', 'b-spell-list', 'a-spell', 'b-spell']);
  });

  it('captures only home and the style guide for an empty library', () => {
    expect(snapshotPages([]).map((p) => p.file)).toEqual(['home', 'styleguide']);
    expect(snapshotPages([], [{ ruleset: 'dnd-5e-2024', id: 'conditions', layout: 'list' }]).map((p) => p.file)).toEqual([
      'home',
      'styleguide',
    ]);
  });
});

describe('snapshot widths (docs/styling.md#refinement-workflow)', () => {
  it('captures phone, tablet, and desktop widths', () => {
    expect(SNAPSHOT_WIDTHS).toEqual([390, 820, 1440]);
  });

  it('names each capture by its page and width', () => {
    expect(snapshotFile({ file: 'home', path: '' }, 390)).toBe('home-390.png');
    expect(snapshotFile({ file: 'dnd-5e-2024-spell', path: 'dnd-5e-2024/spell/x/' }, 1440)).toBe('dnd-5e-2024-spell-1440.png');
  });
});

describe('snapshot labels', () => {
  it('accepts a plain folder name', () => {
    for (const label of ['before', 'after-2', 'tweak.2_b']) expect(isValidLabel(label)).toBe(true);
  });

  it('refuses anything that could leave snapshots/', () => {
    for (const label of ['', '.', '..', 'a/b', 'a\\b', '../x', '.hidden']) expect(isValidLabel(label)).toBe(false);
  });

  it('defaults to a UTC timestamp that is itself a valid label', () => {
    const label = defaultLabel(new Date('2026-11-01T09:05:03.250Z'));
    expect(label).toBe('2026-11-01T09-05-03Z');
    expect(isValidLabel(label)).toBe(true);
  });
});
