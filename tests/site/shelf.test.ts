// The landing page's shelf (docs/site/landing.md#the-shelf): how words break into a spine's lines,
// the books the shelf holds, and how a row makes room for a book to tip, and a stack for a book to lift.
import { describe, expect, it } from 'vitest';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import Shelf from '#site/components/landing/Shelf.astro';
import registryJson from '#config/types.json' with { type: 'json' };
import type { Registry } from '#site/lib/gallery/config.ts';
import { SERIES_LINE, TITLE_LINE, spineLine, spineLines } from '#site/lib/shared/volume.ts';
import { shelfGroups } from '#site/lib/landing/shelf.ts';
import { stackShifts, tipReach, tipShifts, type RowBook } from '#site/lib/landing/shelf-motion.ts';
import { MORE, type ChapterGroup } from '#site/lib/shell/sidebar.ts';

const registry = registryJson as unknown as Registry;
const texts = (lines: { text: string; sup?: string; rest?: string }[]) => lines.map((l) => l.text + (l.sup ?? '') + (l.rest ?? ''));

describe('a spine’s lines', () => {
  it('breaks a title of more than one word, joining words while a line holds', () => {
    expect(texts(spineLines('Creatures', TITLE_LINE))).toEqual(['Creatures']);
    expect(texts(spineLines('Magic Items', TITLE_LINE))).toEqual(['Magic', 'Items']);
    expect(texts(spineLines('Variant Rules', SERIES_LINE))).toEqual(['Variant Rules']);
    expect(texts(spineLines('SRD 5.2', SERIES_LINE))).toEqual(['SRD 5.2']);
  });

  it('capitalizes each word, sets "and" as "&", and starts a line with "&" and the word after it', () => {
    expect(texts(spineLines('Bestiary & magic', SERIES_LINE))).toEqual(['Bestiary', '& Magic']);
    expect(texts(spineLines('Character options', SERIES_LINE))).toEqual(['Character', 'Options']);
    expect(texts(spineLines('Mounts and Vehicles', TITLE_LINE))).toEqual(['Mounts', '& Vehicles']);
  });

  it('raises an ordinal’s suffix', () => {
    expect(spineLine('5th Edition')).toEqual({ text: '5', sup: 'th', rest: ' Edition' });
    expect(spineLine('VOL. 2')).toEqual({ text: 'VOL. 2' });
  });
});

describe('the shelf’s books', () => {
  const groups: ChapterGroup[] = [
    { label: 'Bestiary & magic', chapters: [{ type: 'creature', plural: 'Creatures', count: 2 }, { type: 'equipment', plural: 'Equipment', count: 1 }] },
    { label: MORE, chapters: [{ type: 'condition', plural: 'Conditions', count: 3 }] },
  ];
  const rules = [{ title: 'Glossary', href: '/r/rules/glossary/', sections: 1 }, { title: 'Adventuring Gear', href: '/r/rules/gear/', sections: 4 }];
  const shelf = shelfGroups(registry, 'dnd-5e-2024', groups, rules, (type) => `/r/${type}/`, 'SRD 5.2');

  it('numbers a group’s types from VOL. 1 under its label, taking the registry’s spine width and words', () => {
    const [creature, equipment] = shelf[0]!.volumes;
    expect(creature).toMatchObject({ href: '/r/creature/', type: 'creature', tone: 'type', width: 'xl', label: 'Creatures, 2 entries' });
    expect(texts(creature!.series)).toEqual(['Bestiary', '& Magic']);
    expect(texts(creature!.number)).toEqual(['VOL. 1']);
    expect(texts(equipment!.series)).toEqual(['Extended']);
    expect(equipment!.number).toEqual([{ text: '5', sup: 'th', rest: ' Edition' }]);
  });

  it('binds the Variant Rules group in the binding, and puts the rules pages last as chapters of the source, in brown', () => {
    expect(shelf[1]!.volumes[0]).toMatchObject({ tone: 'binding', label: 'Conditions, 3 entries' });
    expect(texts(shelf[1]!.volumes[0]!.series)).toEqual(['Variant Rules']);
    const pages = shelf[2]!;
    expect(pages).toMatchObject({ label: 'Rules', id: 'rules' });
    expect(pages.volumes.map((v) => [v.tone, v.width, texts(v.number)[0], v.label])).toEqual([
      ['rule', 'xs', 'Chapter 1', 'Glossary, 1 section'],
      ['rule', 's', 'Chapter 2', 'Adventuring Gear, 4 sections'],
    ]);
    expect(texts(pages.volumes[0]!.series)).toEqual(['SRD 5.2']);
  });

  it('puts the Rules heading at the existing anchor when a chapter and a rules book share a title', async () => {
    const same = [{ title: 'Conditions', href: '/r/rules/conditions/', sections: 4 }];
    const books = shelfGroups(registry, 'dnd-5e-2024', groups, same, (type) => `/r/${type}/`, 'SRD 5.2');
    const container = await AstroContainer.create();
    const html = await container.renderToString(Shelf, { props: { groups: books } });
    const [chapters, rules] = html.split('<li id="rules">');
    expect(chapters).toContain('Conditions, 3 entries');
    expect(rules).toMatch(/^\s*<h3[^>]*>Rules<\/h3>/);
    expect(rules).toContain('Conditions, 4 sections');
    expect(rules).toContain('href="/r/rules/conditions/"');
  });

  it('leaves out the rules group when there are no rules pages', () => {
    expect(shelfGroups(registry, 'dnd-5e-2024', groups, [], (t) => t, 'S').map((g) => g.label)).toEqual(['Bestiary & magic', MORE]);
  });

  it('fails on a spine width the shelf doesn’t have', () => {
    const bad = structuredClone(registry);
    bad['dnd-5e-2024']!.types.creature!.spine = { width: 'xxl' };
    expect(() => shelfGroups(bad, 'dnd-5e-2024', groups, [], (t) => t, 'S')).toThrow(/creature spine width "xxl"/);
  });

  it('gives every registered type a spine width the shelf has', () => {
    for (const [ruleset, config] of Object.entries(registry)) {
      for (const [type, info] of Object.entries(config.types)) {
        if (info.spine) expect(['xs', 's', 'm', 'l', 'xl'], `${ruleset}/${type}`).toContain(info.spine.width);
      }
    }
  });
});

describe('making room on a row for a book to tip', () => {
  // Two groups of three 40px books, 4px apart inside a group and 80px between: 0..128, 208..336.
  const row: RowBook[] = [0, 44, 88, 208, 252, 296].map((left, j) => ({ left, width: 40, group: j < 3 ? 0 : 1 }));
  const room = { reach: 30, spread: 10, minGap: 8 };
  const edges = (shifts: number[]) => row.map((b, j) => b.left + shifts[j]!);

  it('widens the gap on its left by the spread and opens the gap on its right to the reach, keeping the row’s ends', () => {
    const shifts = tipShifts(row, 1, room);
    const after = edges(shifts);
    expect(after[1]! - (after[0]! + 40)).toBe(14);
    expect(after[2]! - (after[1]! + 40)).toBe(30);
    expect(shifts[0]).toBe(0);
    expect(shifts[5]).toBeCloseTo(0);
    expect(after[3]! - (after[2]! + 40)).toBeCloseTo(80 - 10 - 26);
  });

  it('closes the gaps between groups no further than the least gap', () => {
    const shifts = tipShifts(row, 1, { ...room, reach: 200 });
    const after = edges(shifts);
    expect(after[3]! - (after[2]! + 40)).toBe(8);
  });

  it('makes room at the end of the row for its last book', () => {
    const shifts = tipShifts(row, 5, room);
    expect(shifts[5]).toBeCloseTo(-30);
    expect(edges(shifts)[5]! + 40 + 30).toBeCloseTo(336);
  });

  it('moves nothing for a book not on the row', () => {
    expect(tipShifts(row, -1, room)).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('needs a book’s height × sin(angle) to tip', () => {
    expect(tipReach(100, 30)).toBeCloseTo(50);
  });
});

describe('making room in a stack for a book to lift', () => {
  it('leaves the books under it, lifts it a spread and those over it two, opening a spread either side', () => {
    expect(stackShifts(5, 2, 10)).toEqual([-20, -20, -10, 0, 0]);
  });

  it('lifts the top book alone, and every book over the bottom one', () => {
    expect(stackShifts(3, 0, 10)).toEqual([-10, 0, 0]);
    expect(stackShifts(3, 2, 10)).toEqual([-20, -20, -10]);
  });

  it('moves nothing for a book not in the stack', () => {
    expect(stackShifts(3, 3, 10)).toEqual([0, 0, 0]);
  });
});
