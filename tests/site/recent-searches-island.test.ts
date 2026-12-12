// @vitest-environment happy-dom
// The Recent Searches modal's markup (docs/site/search.md#recent-searches): its listbox holds only the
// recently viewed entries, its loading and empty messages sit outside the listbox as a status, and
// its preview is a labeled region.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import registryJson from '@library/config/types.json' with { type: 'json' };
import RecentSearches from '#site/components/search/RecentSearches.tsx';
import { NO_FACET_DATA, type LibraryRecord, type Registry } from '#site/lib/gallery/config.ts';
import { collectionKey } from '#site/lib/collection/store.ts';
import { RECENT_STORAGE_KEY } from '#site/lib/search/search.ts';
import { fixtureRecords } from './gallery/helpers.ts';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const records = await fixtureRecords();
let root: HTMLElement;

beforeEach(() => {
  window.localStorage.clear();
  root = document.createElement('div');
  document.body.append(root);
  vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise<Response>(() => undefined));
});
afterEach(() => {
  render(null, root);
  root.remove();
  vi.restoreAllMocks();
});

const mount = async (loadRecords: () => Promise<LibraryRecord[]>) => {
  await act(() =>
    render(
      h(RecentSearches, {
        open: true,
        onClose: () => undefined,
        base: '/ttrpg-library/',
        ruleset: 'dnd-5e-2024',
        registry: registryJson as unknown as Registry,
        facetData: NO_FACET_DATA,
        loadRecords,
      }),
      root,
    ),
  );
  await act(() => wait(20));
};

const listbox = () => root.querySelector('[role="listbox"]')!;
const status = () => root.querySelector('[role="status"]');
const options = () => [...root.querySelectorAll('[role="option"]')].map((o) => o.querySelector('.entry-row__name')?.textContent);

describe('the Recent Searches modal', () => {
  it('shows Loading as a status outside the listbox', async () => {
    await mount(() => new Promise<never[]>(() => undefined));
    expect(status()?.textContent).toBe('Loading…');
    expect(listbox().contains(status())).toBe(false);
  });

  it('lists only the recently viewed entries, with no other group', async () => {
    const [first, second] = records.filter((r) => r.ruleset === 'dnd-5e-2024' && r.type !== 'condition');
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify([collectionKey(second!), collectionKey(first!)]));
    await mount(async () => records);
    expect(options()).toEqual([second!.name, first!.name]);
    expect(root.querySelector('[role="group"]')).toBeNull();
  });

  it('says so as a status outside the listbox when there are no recent searches', async () => {
    await mount(async () => records);
    expect(status()?.textContent).toBe('No recent searches yet. Entries you open show up here.');
    expect(listbox().contains(status())).toBe(false);
    expect(listbox().children).toHaveLength(0);
  });

  it('labels its preview as a region', async () => {
    await mount(async () => []);
    const preview = root.querySelector('.search-dialog__preview')!;
    expect(preview.getAttribute('role')).toBe('region');
    expect(preview.getAttribute('aria-label')).toBe('Preview');
  });
});
