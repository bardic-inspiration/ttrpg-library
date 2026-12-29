// @vitest-environment happy-dom
// A type's list with its preview pane, as a reader uses it (docs/site/gallery.md#gallery "The preview pane",
// "Keyboard", "Opening an entry"): a click on a row previews it, ↑ and ↓ move and the preview
// follows, Enter previews and Enter again opens the page, Escape closes the pane and returns focus,
// and opening an entry hands the results to its page.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Gallery, { type Media } from '#site/components/gallery/Gallery.tsx';
import type { FacetData, LibraryRecord } from '#site/lib/gallery/config.ts';
import { resetPageCollection } from '#site/lib/collection/store.ts';
import { SET_STORAGE_KEY, onControl, queryStorageKey } from '#site/lib/gallery/preview.ts';
import { record } from './helpers.ts';

const records: LibraryRecord[] = [
  record({ id: 'goblin', name: 'Goblin', author: 'publisher', source: 'SRD 5.2', facets: { 'stats.cr': 0.25, 'stats.creatureType': 'humanoid' } }),
  record({ id: 'ogre', name: 'Ogre', author: 'publisher', source: 'SRD 5.2', summary: 'A hungry giant.', facets: { 'stats.cr': 2, 'stats.creatureType': 'giant' } }),
  record({ id: 'troll', name: 'Troll', author: 'publisher', source: 'SRD 5.2', facets: { 'stats.cr': 5, 'stats.creatureType': 'giant' } }),
];
const facetData: FacetData = { names: {}, groups: {}, publishers: {}, chips: {} };
const WIDE: Media = { preview: true, pane: true };

let root: HTMLElement;
let assign: ReturnType<typeof vi.fn<(url: string | URL) => void>>;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetPageCollection();
  root = document.body.appendChild(document.createElement('div'));
  vi.stubGlobal('fetch', async (url: string) => ({ ok: true, status: 200, text: async () => `<div class="preview-entry" data-url="${url}">stat block</div>` }));
  assign = vi.fn<(url: string | URL) => void>();
  vi.spyOn(window.location, 'assign').mockImplementation(assign);
});
afterEach(() => {
  act(() => render(null, root));
  root.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const mount = async (media: Media = WIDE, initialQuery: string | null = '', view?: string) => {
  await act(() =>
    render(h(Gallery, { indexUrl: '/library.json', base: '/ttrpg-library/', records, facetData, initialQuery: initialQuery ?? undefined, ruleset: 'dnd-5e-2024', type: 'creature', media }), root),
  );
  if (view === 'cards') await act(() => [...root.querySelectorAll<HTMLButtonElement>('.segmented__option')][1]!.click());
};
const rows = () => [...root.querySelectorAll<HTMLElement>('[data-key]')];
const row = (name: string) => rows().find((r) => r.textContent?.includes(name))!;
const pane = () => root.querySelector<HTMLElement>('.preview-pane');
const paneName = () => pane()?.querySelector('.panel-head__title')?.textContent;
const key = (target: HTMLElement, k: string) =>
  act(() => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  });
const click = (target: HTMLElement) =>
  act(() => {
    target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
const settle = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
});

describe('the rows', () => {
  it('are focusable, the first taking Tab focus, none selected while nothing is previewed', async () => {
    await mount();
    expect(rows().map((r) => r.tabIndex)).toEqual([0, -1, -1]);
    expect(rows().some((r) => r.hasAttribute('aria-selected'))).toBe(false);
    expect(pane()).toBeNull();
  });

  it('preview an entry on a click outside their links, marking the row selected', async () => {
    await mount();
    await click(row('Ogre').querySelector('td:last-child')!);
    await settle();
    expect(paneName()).toBe('Ogre');
    expect(row('Ogre').getAttribute('aria-selected')).toBe('true');
    expect(root.querySelector('.type-list__body')!.getAttribute('data-preview')).toBe('pane');
    // Only the results share a row with the pane, so opening it doesn't narrow the hero or toolbar.
    expect(root.querySelector('.type-list__body')!.querySelector('.page-hero, .toolbar, .active-filters')).toBeNull();
    expect(pane()!.tagName).toBe('SECTION');
    expect(pane()!.querySelector('.preview-pane__summary')?.textContent).toBe('A hungry giant.');
    expect(pane()!.querySelector('.preview-pane__fragment')?.innerHTML).toContain('data-url="/ttrpg-library/preview/dnd-5e-2024/creature/ogre/"');
    expect(pane()!.querySelector('.preview-pane__foot')?.textContent).toBe('SRD 5.2');
  });

  it('names the source once when a band links to it and drops a preview filtered out of the list', async () => {
    const band = { official: true, name: 'SRD 5.2', author: 'Publisher', path: 'sources/srd/' };
    const bands = { [records[1]!.url]: band };
    await act(() => render(h(Gallery, { indexUrl: '/library.json', base: '/', records, facetData, bands, initialQuery: '', ruleset: 'dnd-5e-2024', type: 'creature', media: WIDE }), root));
    await click(row('Ogre'));
    expect(pane()!.querySelector('a[href="/sources/srd/"]')?.textContent).toContain('SRD 5.2');
    expect(pane()!.querySelector('.preview-pane__foot')).toBeNull();
    const field = root.querySelector<HTMLInputElement>('#gallery-q')!;
    await act(() => {
      field.value = 'Goblin';
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(pane()).toBeNull();
    expect(row('Goblin').tabIndex).toBe(0);
  });

  it('leave their own controls alone: the name link and the bookmark don’t preview', async () => {
    await mount();
    expect(onControl(row('Ogre').querySelector('a'))).toBe(true);
    expect(onControl(row('Ogre').querySelector('.bookmark'))).toBe(true);
    expect(onControl(row('Ogre').querySelector('td:last-child'))).toBe(false);
    await click(row('Ogre').querySelector<HTMLElement>('.bookmark')!);
    expect(pane()).toBeNull();
  });
});

describe('the keyboard', () => {
  it('moves between rows with ↑ and ↓, and the open preview follows', async () => {
    await mount();
    row('Goblin').focus();
    await key(row('Goblin'), 'ArrowDown');
    expect(document.activeElement).toBe(row('Ogre'));
    expect(pane()).toBeNull();
    await key(row('Ogre'), 'Enter');
    expect(paneName()).toBe('Ogre');
    await key(row('Ogre'), 'ArrowDown');
    expect(document.activeElement).toBe(row('Troll'));
    expect(paneName()).toBe('Troll');
    expect(row('Troll').getAttribute('aria-selected')).toBe('true');
    expect(row('Troll').tabIndex).toBe(0);
    await key(row('Troll'), 'ArrowDown');
    expect(document.activeElement).toBe(row('Troll'));
    await key(row('Troll'), 'ArrowUp');
    await key(row('Ogre'), 'ArrowUp');
    expect(paneName()).toBe('Goblin');
  });

  it('previews on Enter, and opens the page on Enter again, handing the results over as the set', async () => {
    await mount();
    await key(row('Ogre'), 'Enter');
    expect(paneName()).toBe('Ogre');
    expect(assign).not.toHaveBeenCalled();
    await key(row('Ogre'), 'Enter');
    expect(assign).toHaveBeenCalledWith('/ttrpg-library/dnd-5e-2024/creature/ogre/');
    const set = JSON.parse(sessionStorage.getItem(SET_STORAGE_KEY)!);
    expect(set.keys).toEqual(['dnd-5e-2024/creature/goblin', 'dnd-5e-2024/creature/ogre', 'dnd-5e-2024/creature/troll']);
    expect(set.label).toBe('Creatures');
  });

  it('does the same with Space', async () => {
    await mount();
    await key(row('Troll'), ' ');
    expect(paneName()).toBe('Troll');
    await key(row('Troll'), ' ');
    expect(assign).toHaveBeenCalledWith('/ttrpg-library/dnd-5e-2024/creature/troll/');
  });

  it('opens the page on a double click', async () => {
    await mount();
    await act(() => {
      row('Goblin').querySelector('td:last-child')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    });
    expect(assign).toHaveBeenCalledWith('/ttrpg-library/dnd-5e-2024/creature/goblin/');
  });

  it('closes the preview on Escape, from the row or the pane, returning focus to the row', async () => {
    await mount();
    await key(row('Ogre'), 'Enter');
    await key(row('Ogre'), 'Escape');
    expect(pane()).toBeNull();
    expect(document.activeElement).toBe(row('Ogre'));
    await key(row('Ogre'), 'Enter');
    await key(pane()!.querySelector<HTMLElement>('.preview-pane__open')!, 'Escape');
    expect(pane()).toBeNull();
    expect(document.activeElement).toBe(row('Ogre'));
  });

  it('closes on Close, returning focus to the row', async () => {
    await mount();
    await key(row('Troll'), 'Enter');
    await act(() => pane()!.querySelector<HTMLButtonElement>('.panel-head__close')!.click());
    expect(pane()).toBeNull();
    expect(document.activeElement).toBe(row('Troll'));
  });

  it('moves between cards the same way in the cards view, marking the previewed card current', async () => {
    await mount(WIDE, '', 'cards');
    expect(root.querySelectorAll('article.card[data-key]')).toHaveLength(3);
    await key(row('Goblin'), 'Enter');
    await key(row('Goblin'), 'ArrowDown');
    expect(document.activeElement).toBe(row('Ogre'));
    expect(paneName()).toBe('Ogre');
    expect(row('Ogre').getAttribute('aria-current')).toBe('true');
    expect(row('Ogre').hasAttribute('aria-selected')).toBe(false);
  });

  it('keeps the focused card in view when the preview pane changes the number of columns', async () => {
    await mount(WIDE, '', 'cards');
    const card = row('Ogre');
    card.focus();
    const scroll = vi.spyOn(card, 'scrollIntoView');
    await key(card, 'Enter');
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
    scroll.mockClear();
    await key(card, 'Escape');
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
  });
});

describe('below the pane breakpoint', () => {
  const sheet = { preview: true, pane: false };
  const phone = { preview: false, pane: false };

  it('restores keyboard navigation when resizing the modal preview into a side pane', async () => {
    await mount();
    row('Ogre').focus();
    await key(row('Ogre'), 'Enter');
    await mount(sheet);
    pane()!.querySelector<HTMLButtonElement>('.panel-head__close')!.focus();
    await mount(WIDE);
    expect(document.activeElement).toBe(row('Ogre'));
    await key(row('Ogre'), 'ArrowUp');
    expect(paneName()).toBe('Goblin');
    await key(row('Goblin'), 'Escape');
    expect(pane()).toBeNull();
    expect(document.activeElement).toBe(row('Goblin'));
  });

  it.each([sheet, WIDE])('returns focus from a preview removed at phone width (pane=$pane)', async (media) => {
    await mount(media);
    await key(row('Ogre'), 'Enter');
    pane()!.querySelector<HTMLButtonElement>('.panel-head__close')!.focus();
    await mount(phone);
    expect(pane()).toBeNull();
    expect(document.activeElement).toBe(row('Ogre'));
    await key(row('Ogre'), 'ArrowDown');
    expect(document.activeElement).toBe(row('Troll'));
  });

  it('leaves focus in the name filter when resizing closes a side pane', async () => {
    await mount();
    await key(row('Ogre'), 'Enter');
    const field = root.querySelector<HTMLInputElement>('#gallery-q')!;
    field.focus();
    await mount(phone);
    expect(pane()).toBeNull();
    expect(document.activeElement).toBe(field);
  });

  it('shows the preview as a modal sheet that Escape closes', async () => {
    await mount({ preview: true, pane: false });
    await key(row('Ogre'), 'Enter');
    expect(pane()!.tagName).toBe('DIALOG');
    expect(root.querySelector('.type-list__body')!.hasAttribute('data-preview')).toBe(false);
    await key(pane()!, 'Escape');
    expect(pane()).toBeNull();
    expect(document.activeElement).toBe(row('Ogre'));
  });

  it('below the phone breakpoint, opens the entry’s page from a row instead', async () => {
    await mount({ preview: false, pane: false });
    await click(row('Ogre').querySelector('td:last-child')!);
    expect(pane()).toBeNull();
    expect(assign).toHaveBeenCalledWith('/ttrpg-library/dnd-5e-2024/creature/ogre/');
  });
});

describe('opening an entry', () => {
  it('following a name hands the results to the page as its set', async () => {
    await mount(WIDE, '?q=r');
    const link = row('Ogre').querySelector('a')!;
    link.addEventListener('click', (event) => event.preventDefault());
    await click(link);
    expect(JSON.parse(sessionStorage.getItem(SET_STORAGE_KEY)!).keys).toEqual(['dnd-5e-2024/creature/ogre', 'dnd-5e-2024/creature/troll']);
    expect(pane()).toBeNull();
  });

  it('saves the list’s query for its type as the filters change', async () => {
    window.history.replaceState(null, '', '/ttrpg-library/dnd-5e-2024/creature/?q=tro');
    await mount(WIDE, null);
    expect(sessionStorage.getItem(queryStorageKey('dnd-5e-2024', 'creature'))).toBe('?q=tro');
    window.history.replaceState(null, '', '/');
  });
});
