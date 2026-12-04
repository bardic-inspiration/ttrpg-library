// @vitest-environment happy-dom
// The search palette's markup (docs/site.md#search-palette): its listbox holds only result groups
// and options, its loading and no-results messages sit outside the listbox as a status, and its
// preview is a labeled region.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import registryJson from '@library/config/types.json' with { type: 'json' };
import SearchPalette from '../../site/src/components/header/SearchPalette.tsx';
import { NO_FACET_DATA, type Registry } from '../../site/src/lib/gallery/config.ts';
import { resetRulesIndexLoader } from '../../site/src/lib/palette.ts';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
let root: HTMLElement;

beforeEach(() => {
  resetRulesIndexLoader();
  root = document.createElement('div');
  document.body.append(root);
});
afterEach(() => {
  render(null, root);
  root.remove();
  vi.restoreAllMocks();
});

const mount = async (loadRecords: () => Promise<never[]>) => {
  await act(() =>
    render(
      h(SearchPalette, {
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

describe('the search palette markup', () => {
  it('shows Loading as a status outside the listbox', async () => {
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise<Response>(() => undefined));
    await mount(() => new Promise<never[]>(() => undefined));
    expect(status()?.textContent).toBe('Loading…');
    expect(listbox().contains(status())).toBe(false);
    expect([...listbox().children].every((child) => child.getAttribute('role') === 'group')).toBe(true);
  });

  it('shows no results as a status outside the listbox', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('[]', { headers: { 'Content-Type': 'application/json' } }));
    await mount(async () => []);
    const input = root.querySelector<HTMLInputElement>('input')!;
    input.value = 'zzz';
    await act(() => void input.dispatchEvent(new Event('input', { bubbles: true })));
    expect(status()?.textContent).toBe('Nothing matches “zzz”. Try a shorter word.');
    expect(listbox().contains(status())).toBe(false);
    expect(listbox().children).toHaveLength(0);
  });

  it('labels its preview as a region', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('[]', { headers: { 'Content-Type': 'application/json' } }));
    await mount(async () => []);
    const preview = root.querySelector('.palette__preview')!;
    expect(preview.getAttribute('role')).toBe('region');
    expect(preview.getAttribute('aria-label')).toBe('Preview');
  });
});
