// A list's rating (docs/site/reviews.md#lists): the column, the filter, the sorts, and the URL.
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { beforeAll, describe, expect, it } from 'vitest';
import DataTable from '#site/components/shared/DataTable.tsx';
import { RATING, REVIEWS, galleryConfig, sortChoices, type FacetData, type GalleryConfig, type LibraryRecord, type Registry } from '#site/lib/gallery/config.ts';
import { headerSort } from '#site/lib/gallery/list.ts';
import { libraryMenu } from '#site/lib/gallery/menu.ts';
import { ratingsFor, withRatings } from '#site/lib/gallery/ratings.ts';
import { parseQuery, toQuery } from '#site/lib/gallery/state.ts';
import { computeView } from '#site/lib/gallery/view.ts';
import type { Review } from '#site/lib/reviews/types.ts';
import { record, registry, whole } from './helpers.ts';

let reg: Registry;
beforeAll(async () => {
  reg = await registry();
});

const data: FacetData = { names: {}, groups: {}, publishers: {}, chips: {}, reviewable: ['dnd-5e-2024/creature'] };
const config = (): GalleryConfig => galleryConfig(reg, data);

let next = 0;
const reviews = (id: string, ratings: number[], type = 'creature'): Review[] =>
  ratings.map((rating) => ({
    id: `rev-${next++}`,
    entryKey: `dnd-5e-2024/${type}/${id}`,
    authorId: `p-${next}`,
    authorName: 'Reader',
    rating: rating as Review['rating'],
    text: 'A comment long enough to be a valid review.',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: null,
    state: 'live',
    reports: [],
  }));

const records = (): LibraryRecord[] => [
  record({ id: 'steady' }),
  record({ id: 'beloved' }),
  record({ id: 'newcomer' }),
  record({ id: 'unrated' }),
  record({ id: 'srd-wolf', author: 'publisher' }),
];
const stored = (): Review[] => [
  ...reviews('steady', Array<number>(20).fill(5).map((_, i) => (i < 8 ? 4 : 5))), // mean 4.6
  ...reviews('newcomer', [5, 5]), // mean 5.0, few reviews
  ...reviews('beloved', [3, 3, 4, ...Array<number>(10).fill(3)]), // mean 3.08, which pulls the shared mean down
];

const ids = (query: string, list = withRatings(records(), stored())) => computeView(list, config(), parseQuery(whole(query), config())).results.map((r) => r.id);

describe('the join', () => {
  it('joins the mean, count, and score onto reviewed homebrew records only, leaving library.json alone', () => {
    const original = records();
    const joined = withRatings(original, stored());
    const steady = joined.find((r) => r.id === 'steady')!;
    expect(steady.facets[RATING]).toBeCloseTo(4.6);
    expect(steady.facets[REVIEWS]).toBe(20);
    expect(joined.find((r) => r.id === 'unrated')!.facets[RATING]).toBeUndefined();
    expect(original.find((r) => r.id === 'steady')!.facets[RATING]).toBeUndefined();
  });

  it('ignores removed reviews and never rates an official entry', () => {
    const removed = reviews('unrated', [5, 5, 5]).map((r) => ({ ...r, state: 'removed' as const }));
    const official = reviews('srd-wolf', [5, 5, 5]);
    expect([...ratingsFor(records(), [...removed, ...official]).keys()]).toEqual([]);
  });
});

describe('the Rating filter', () => {
  it('round-trips f.rating through the URL and ignores an unknown value or a type without the filter', () => {
    const state = parseQuery(whole('?f.type=creature&f.rating=4'), config());
    expect(state.filters.get(RATING)).toEqual({ kind: 'enum', values: ['4'] });
    expect(toQuery(state, config())).toContain('f.rating=4');
    expect(parseQuery(whole('?f.type=creature&f.rating=5'), config()).filters.get(RATING)).toBeUndefined();
    expect(parseQuery(whole('?f.type=spell&f.rating=4'), config()).filters.get(RATING)).toBeUndefined();
  });

  it('keeps entries whose raw mean reaches the minimum, and drops official and unrated ones', () => {
    expect(ids('?f.type=creature&f.rating=4').sort()).toEqual(['newcomer', 'steady']);
    expect(ids('?f.type=creature&f.rating=3').sort()).toEqual(['beloved', 'newcomer', 'steady']);
  });

  it('is one segmented control with a chip, offered only to a type with a homebrew entry', () => {
    const state = parseQuery(whole('?f.type=creature&f.rating=3'), config());
    const node = libraryMenu(config(), state, withRatings(records(), stored())).filters.find((n) => n.def.path === RATING);
    expect(node).toMatchObject({ kind: 'segmented' });
    expect(node?.kind === 'segmented' && node.values.map((v) => [v.label, v.count, v.selected])).toEqual([
      ['3★+', 3, true],
      ['4★+', 2, false],
    ]);
    expect(galleryConfig(reg, data).types.get('dnd-5e-2024/spell')?.filters.some((f) => f.path === RATING)).toBe(false);
  });
});

describe('the Rating and Reviews sorts', () => {
  it('rank by the weighted score, so 20 reviews at 4.6 beat 2 at 5.0, with unrated last in either direction', () => {
    expect(ids('?f.type=creature&sort=rating:desc')).toEqual(['steady', 'newcomer', 'beloved', 'srd-wolf', 'unrated']);
    expect(ids('?f.type=creature&sort=rating:asc')).toEqual(['beloved', 'newcomer', 'steady', 'srd-wolf', 'unrated']);
  });

  it('order by review count', () => {
    expect(ids('?f.type=creature&sort=reviews:desc').slice(0, 3)).toEqual(['steady', 'beloved', 'newcomer']);
    expect(ids('?f.type=creature&sort=reviews:asc').slice(0, 3)).toEqual(['newcomer', 'beloved', 'steady']);
  });

  it('are offered only to a type with a homebrew entry, and a header opens them descending', () => {
    const paths = (type: string) => sortChoices(config(), parseQuery(whole(`?f.type=${type}`), config()).filters).map((c) => c.path);
    expect(paths('creature')).toEqual(expect.arrayContaining([RATING, REVIEWS]));
    expect(paths('spell')).not.toContain(RATING);
    expect(headerSort({ path: 'name', dir: 'asc' }, RATING)).toEqual({ path: RATING, dir: 'desc' });
    expect(headerSort({ path: RATING, dir: 'desc' }, RATING)).toEqual({ path: RATING, dir: 'asc' });
    expect(headerSort({ path: RATING, dir: 'asc' }, RATING)).toEqual({ path: RATING, dir: 'desc' });
  });
});

describe('the Rating column', () => {
  const info = () => config().types.get('dnd-5e-2024/creature')!;
  const table = (list: LibraryRecord[]) =>
    renderToString(h(DataTable as never, { layout: 'list', records: list, columns: info().columns, subtitles: {}, sources: new Map(), sort: { path: 'name', dir: 'asc' }, onSort: () => {} } as never));

  it('follows the type’s columns, only for a type with a homebrew entry, and is never hidden by priority', () => {
    const columns = info().columns;
    expect(columns.at(-1)).toMatchObject({ path: RATING, label: 'Rating' });
    expect(columns.at(-1)?.priority).toBeUndefined();
    expect(config().types.get('dnd-5e-2024/spell')?.columns.some((c) => c.path === RATING)).toBe(false);
  });

  it('shows the mean and count of a reviewed entry and a titled dash for the rest', () => {
    const html = table(withRatings(records(), stored()));
    expect(html).toContain('4.6 out of 5, 20 reviews');
    expect(html).toContain('title="No reviews yet"');
    expect(html).toContain("title=\"Official entries aren't reviewed\"");
  });

  it('carries no priority class, so the narrow-table rules never hide it', () => {
    const html = table(withRatings(records(), stored()));
    const head = html.match(/<th[^>]*>(?:(?!<\/th>).)*Rating(?:(?!<\/th>).)*<\/th>/)![0];
    expect(head).not.toContain('list-table__col--p');
    expect(html.match(/<td[^>]*list-table__number[^>]*>(?:(?!<\/td>).)*out of 5/)![0]).not.toContain('list-table__col--p');
  });

  it('changes with a new review, with no reload', () => {
    const before = table(withRatings(records(), []));
    const after = table(withRatings(records(), reviews('unrated', [2])));
    expect(before).not.toContain('2.0 out of 5');
    expect(after).toContain('2.0 out of 5, 1 review');
  });
});
