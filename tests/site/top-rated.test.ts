// @vitest-environment happy-dom
// The landing page's Top rated (docs/site/landing.md#landing-page): its order, type menu, kept choice, and live updates.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import registryJson from '@library/config/types.json' with { type: 'json' };
import TopRated, { TOP_RATED_TYPE_KEY } from '#site/components/landing/TopRated.tsx';
import type { Registry } from '#site/lib/gallery/config.ts';
import { loadLanding } from '#site/lib/landing/load.ts';
import { ratedCandidates, TOP_RATED } from '#site/lib/landing/landing.ts';
import { getAuthProvider, resetAuthProvider } from '#site/lib/auth/provider.ts';
import { getReviewsProvider, resetReviewsProvider } from '#site/lib/reviews/provider.ts';
import { MIN_REVIEWS_RANKED, rankedEntries } from '#site/lib/reviews/summary.ts';

const landing = loadLanding(registryJson as unknown as Registry, 'dnd-5e-2024');
let root: HTMLDivElement;
const flush = () => act(async () => {});
const mount = async (props: Record<string, unknown> = {}) => {
  await act(async () => render(h(TopRated, { base: '/', candidates: landing.rated, types: landing.ratedTypes, ...props }), root));
  await flush();
};
const names = () => [...root.querySelectorAll('.entry-row__name')].map((el) => el.textContent);
const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => (el as HTMLElement).click());
  await flush();
};
const expected = (type?: string) => {
  const byKey = new Map(landing.rated.map((c) => [c.key, c]));
  const own = getReviewsProvider().getSnapshot().filter((r) => byKey.has(r.entryKey));
  return rankedEntries(own, { type, nameOf: (k) => byKey.get(k)!.name }).map((e) => ({ name: byKey.get(e.entryKey)!.name, count: e.count }));
};

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  resetAuthProvider();
  resetReviewsProvider();
  root = document.createElement('div');
  document.body.append(root);
});
afterEach(() => {
  render(null, root);
  root.remove();
});

describe('Top rated', () => {
  it('lists the highest weighted entries first, only ranked homebrew ones', async () => {
    await mount();
    const want = expected().slice(0, TOP_RATED);
    expect(want.length).toBeGreaterThan(0);
    expect(names()).toEqual(want.map((e) => e.name));
    expect([...root.querySelectorAll('.entry-row__rank')].map((n) => Number(n.textContent))).toEqual(want.map((_, i) => i + 1));
    expect(want.every((e) => e.count >= MIN_REVIEWS_RANKED)).toBe(true);
    expect(landing.rated.every((c) => !c.path.includes('/rules/'))).toBe(true);
    expect(landing.rated.some((c) => c.line.includes('publisher'))).toBe(false);
    expect(root.querySelector('.entry-row__rating')).not.toBeNull();
  });

  it('names the types with ranked entries and their counts, and a choice narrows the list', async () => {
    await mount();
    const all = expected();
    const spells = expected('spell');
    expect(spells.length).toBeGreaterThan(0);
    await click(root.querySelector('.top-rated__type button'));
    const labels = [...root.querySelectorAll('.menu__value')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    expect(labels[0]).toMatch(new RegExp(`^All types ${all.length}`));
    expect(labels.some((l) => l.startsWith(`${landing.ratedTypes.spell} ${spells.length}`))).toBe(true);
    expect(labels.some((l) => l.startsWith(`${landing.ratedTypes.module ?? 'Modules'} `))).toBe(false);
    await click(root.querySelector('#top-rated-type-spell'));
    expect(names()).toEqual(spells.slice(0, TOP_RATED).map((e) => e.name));
    expect(root.querySelector('.top-rated__type button')!.textContent).toContain(landing.ratedTypes.spell);
  });

  it('keeps the choice for the session, and falls back to All types when it has no ranked entries', async () => {
    window.sessionStorage.setItem(TOP_RATED_TYPE_KEY, 'spell');
    await mount();
    expect(names()).toEqual(expected('spell').map((e) => e.name));
    render(null, root);
    window.sessionStorage.setItem(TOP_RATED_TYPE_KEY, 'no-such-type');
    await mount();
    expect(names()).toEqual(expected().slice(0, TOP_RATED).map((e) => e.name));
  });

  it('reorders live when a review is added elsewhere', async () => {
    await mount();
    const before = names();
    await getAuthProvider().signIn({ username: 'pip', password: 'demo' });
    const target = landing.rated.find((c) => c.key === 'dnd-5e-2024/spell/doorway-between')!;
    expect(before).not.toContain(target.name);
    await act(async () => {
      await getReviewsProvider().add({ entryKey: target.key, author: 'someone-else' }, { rating: 5, text: 'A comment that is comfortably long enough.' });
    });
    await flush();
    expect(expected().map((e) => e.name)).toContain(target.name);
    expect(names()).toEqual(expected().slice(0, TOP_RATED).map((e) => e.name));
    expect(names()).not.toEqual(before);
  });

  it('keeps the chosen type through an update to another type', async () => {
    await mount();
    await click(root.querySelector('.top-rated__type button'));
    await click(root.querySelector('#top-rated-type-spell'));
    const before = names();
    await getAuthProvider().signIn({ username: 'pip', password: 'demo' });
    const target = landing.rated.find((c) => c.type === 'creature')!;
    await act(async () => {
      await getReviewsProvider().add({ entryKey: target.key, author: 'someone-else' }, { rating: 5, text: 'This creature worked well at the table.' });
    });
    await flush();
    expect(names()).toEqual(before);
    expect(root.querySelector<HTMLInputElement>('#top-rated-type-spell')?.checked).toBe(true);
  });

  it('says so when nothing has enough reviews', async () => {
    await mount({ candidates: [], types: {} });
    expect(root.textContent).toContain('No entries have enough reviews yet.');
  });

  it('has no candidates in a ruleset without homebrew entries, so the page omits the section', () => {
    expect(ratedCandidates('no-such-ruleset', [])).toEqual([]);
    expect(landing.rated.every((c) => c.key.startsWith('dnd-5e-2024/'))).toBe(true);
  });
});
