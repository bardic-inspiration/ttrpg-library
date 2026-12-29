// @vitest-environment happy-dom
// Selectable list and preview pane for rules pages (docs/site/rules.md#rules-pages "List view"), on
// conditions, weapon masteries, and glossary terms:
// search folding, selection, keyboard navigation, Includes chip switching, hash sync on load and
// hashchange, the pane beside a list with room for it vs the modal dialog over one without, Caused by
// disclosures, and Escape/Close focus restoration.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PreviewList, { PANE_MIN_REM } from '#site/components/rules/PreviewList.tsx';
import { PANE_QUERY } from '#site/components/shared/PreviewShell.tsx';
import { previewListConfig, tableListItems, type PreviewListItem } from '#site/lib/rules/list.ts';

const legacy = [
  {
    id: 'blinded',
    name: 'Blinded',
    intro: 'While you have the Blinded condition, you experience the following effects.',
    effectCount: '2 effects',
    effectSummary: 'Can’t See · Attacks Affected',
    effects: [
      { name: 'Can’t See', html: '<p><em><strong>Can’t See.</strong></em> You can’t see.</p>' },
      { name: 'Attacks Affected', html: '<p><em><strong>Attacks Affected.</strong></em> Attack rolls have Advantage.</p>' },
    ],
    includes: [],
    causedBy: {
      buckets: [
        {
          label: 'Creatures',
          type: 'creature',
          entries: [
            { key: 'creature/grimlock', name: 'Grimlock', path: 'dnd-5e-2024/creature/grimlock/', type: 'creature', official: true, keyLine: 'CR 1/4 · Aberration' },
          ],
        },
        {
          label: 'Spells',
          type: 'spell',
          entries: [
            { key: 'spell/blindness-deafness', name: 'Blindness/Deafness', path: 'dnd-5e-2024/spell/blindness-deafness/', type: 'spell', official: true, keyLine: 'Level 2 Transmutation' },
          ],
        },
      ],
      total: 2,
      totalLabel: '2 entries',
      immuneCreatureCount: 4,
      immuneUrl: 'dnd-5e-2024/creature/?f.stats.immunities.conditions=condition/blinded',
      immuneLabel: 'Browse 4 immune creatures',
    },
  },
  {
    id: 'incapacitated',
    name: 'Incapacitated',
    intro: 'While you have the Incapacitated condition, you experience the following effects.',
    effectCount: '4 effects',
    effectSummary: 'Inactive · No Concentration · Speechless · Surprised',
    effects: [
      { name: 'Inactive', html: '<p><em><strong>Inactive.</strong></em> You can’t take actions.</p>' },
    ],
    includes: [],
    causedBy: {
      buckets: [],
      total: 0,
      totalLabel: '0 entries',
      immuneCreatureCount: 0,
    },
  },
  {
    id: 'petrified',
    name: 'Petrified',
    intro: 'While you have the Petrified condition, you experience the following effects.',
    effectCount: '2 effects',
    effectSummary: 'Incapacitated · Poison Immunity',
    effects: [
      { name: 'Incapacitated', html: '<p><em><strong>Incapacitated.</strong></em> You have the Incapacitated condition.</p>' },
      { name: 'Poison Immunity', html: '<p><em><strong>Poison Immunity.</strong></em> You have Immunity to Poisoned.</p>' },
    ],
    includes: [{ id: 'incapacitated', name: 'Incapacitated' }],
    causedBy: {
      buckets: [
        {
          label: 'Creatures',
          type: 'creature',
          entries: [
            { key: 'creature/medusa', name: 'Medusa', path: 'dnd-5e-2024/creature/medusa/', type: 'creature', official: true, keyLine: 'CR 6 · Monstrosity' },
          ],
        },
      ],
      total: 1,
      totalLabel: '1 entry',
      immuneCreatureCount: 2,
      immuneUrl: 'dnd-5e-2024/creature/?f.stats.immunities.conditions=condition/petrified',
      immuneLabel: 'Browse 2 immune creatures',
    },
  },
  {
    id: 'stunned',
    name: 'Stunned',
    intro: 'While you have the Stunned condition, you experience the following effects.',
    effectCount: '1 effect',
    effectSummary: 'Naïve Defense',
    effects: [
      { name: 'Naïve Defense', html: '<p><em><strong>Naïve Defense.</strong></em> Attacks have Advantage.</p>' },
    ],
    includes: [{ id: 'incapacitated', name: 'Incapacitated' }],
    causedBy: {
      buckets: [],
      total: 0,
      totalLabel: '0 entries',
      immuneCreatureCount: 0,
    },
  },
];

const conditions: PreviewListItem[] = legacy.map((c) => ({
  id: c.id,
  name: c.name,
  count: c.effectCount,
  summary: c.effectSummary,
  includes: c.includes,
  intro: c.intro,
  bodyHtml: c.effects.map((e) => e.html),
  related: {
    title: 'Caused by',
    totalLabel: c.causedBy.totalLabel,
    emptyLabel: 'No entries cause this condition.',
    buckets: c.causedBy.buckets,
    ...(c.causedBy.immuneUrl && { link: { url: c.causedBy.immuneUrl, label: c.causedBy.immuneLabel! } }),
  },
}));
const config = previewListConfig('condition', false);

let root: HTMLElement;
beforeEach(() => {
  window.history.replaceState(null, '', '/dnd-5e-2024/rules/conditions/');
  root = document.body.appendChild(document.createElement('div'));
});

afterEach(() => {
  act(() => render(null, root));
  root.remove();
  vi.restoreAllMocks();
});

const mount = async (modal = false, list: PreviewListItem[] = conditions) => {
  await act(() => {
    render(h(PreviewList, { items: list, config, base: '/ttrpg-library/', sourceLabel: 'SRD 5.2', modal }), root);
  });
};

const rows = () => [...root.querySelectorAll<HTMLLIElement>('.preview-list__row')];
const row = (id: string) => root.querySelector<HTMLLIElement>(`#condition-${id}`)!;
const rowBtn = (id: string) => row(id).querySelector<HTMLButtonElement>('.preview-list__pick')!;
const pane = () => root.querySelector<HTMLElement>('.preview-pane');
const paneName = () => pane()?.querySelector('.panel-head__title')?.textContent;
const searchInput = () => root.querySelector<HTMLInputElement>('#condition-find')!;

const key = (target: HTMLElement, k: string) =>
  act(() => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  });

const click = (target: HTMLElement) =>
  act(() => {
    target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

const input = (el: HTMLInputElement, value: string) =>
  act(() => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });

describe('PreviewList', () => {
  it('in accordion mode closes the list under its heading and opens again', async () => {
    await act(() => {
      render(
        h(PreviewList, { items: conditions, config: { ...config, heading: { title: 'Conditions', html: '<p>Intro</p>' } }, base: '/ttrpg-library/', sourceLabel: 'SRD 5.2', modal: false, accordion: true }),
        root,
      );
    });
    const toggle = () => root.querySelector<HTMLButtonElement>('.preview-list__heading button[aria-expanded]')!;
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(rows()).toHaveLength(4);
    await click(toggle());
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector<HTMLElement>('.preview-list__toolbar')!.hidden).toBe(true);
    expect(root.querySelector<HTMLElement>('.preview-list__body')!.hidden).toBe(true);
    expect(root.querySelector('.preview-list__heading .rules-text')).toBeNull();
    await click(toggle());
    expect(root.querySelector<HTMLElement>('.preview-list__toolbar')!.hidden).toBe(false);
  });

  it('filters by condition name and effect headings using accent/case folding', async () => {
    await mount(false);
    expect(rows()).toHaveLength(4);

    // Match by effect heading ("Poison Immunity")
    await input(searchInput(), 'poison immunity');
    expect(rows().map((r) => r.id.replace('condition-', ''))).toEqual(['petrified']);

    // Accent folding ("Naïve Defense" matches "NAIVE")
    await input(searchInput(), 'NAIVE');
    expect(rows().map((r) => r.id.replace('condition-', ''))).toEqual(['stunned']);

    // Empty state + clear button
    await input(searchInput(), 'nonexistent');
    expect(rows()).toHaveLength(0);
    expect(root.querySelector('.preview-list__empty-text')?.textContent).toContain('No conditions match');
    await click(root.querySelector<HTMLButtonElement>('.preview-list__empty button')!);
    expect(rows()).toHaveLength(4);
  });

  it('selects rows on click, updates preview pane, and syncs hash with history.replaceState', async () => {
    const replaceSpy = vi.spyOn(window.history, 'replaceState');
    await mount(false);
    expect(pane()!.tagName).toBe('SECTION');
    expect(paneName()).toBe('Blinded');

    await click(rowBtn('petrified'));
    expect(paneName()).toBe('Petrified');
    expect(row('petrified').getAttribute('data-selected')).toBe('true');
    expect(rowBtn('petrified').getAttribute('aria-pressed')).toBe('true');
    expect(replaceSpy).toHaveBeenLastCalledWith(null, '', '/dnd-5e-2024/rules/conditions/#condition-petrified');
    expect(window.location.hash).toBe('#condition-petrified');
  });

  it('supports roving tabIndex and keyboard navigation (ArrowDown, ArrowUp, Enter, Space, Escape)', async () => {
    await mount(false);
    expect(rows().map((r) => r.querySelector<HTMLButtonElement>('.preview-list__pick')!.tabIndex)).toEqual([0, -1, -1, -1]);

    rowBtn('blinded').focus();
    await key(rowBtn('blinded'), 'ArrowDown');
    expect(document.activeElement).toBe(rowBtn('incapacitated'));
    expect(paneName()).toBe('Incapacitated');
    expect(rowBtn('incapacitated').tabIndex).toBe(0);

    await key(rowBtn('incapacitated'), 'ArrowDown');
    expect(document.activeElement).toBe(rowBtn('petrified'));
    expect(paneName()).toBe('Petrified');

    await key(rowBtn('petrified'), 'ArrowUp');
    expect(document.activeElement).toBe(rowBtn('incapacitated'));
    expect(paneName()).toBe('Incapacitated');

    // The pane stays: nothing closes it, so the list beside it keeps its size.
    await key(rowBtn('incapacitated'), 'Escape');
    expect(paneName()).toBe('Incapacitated');
    expect(document.activeElement).toBe(rowBtn('incapacitated'));
  });

  it('keeps a preview open beside the list, with no Close button', async () => {
    await mount(false);
    const list = root.querySelector<HTMLElement>('.preview-list')!;
    expect(list.getAttribute('data-preview')).toBe('pane');
    expect(pane()!.querySelector('.panel-head__close')).toBeNull();
    expect(pane()!.querySelector('.preview-pane__foot')!.textContent).toBe('SRD 5.2');
    await key(pane()!, 'Escape');
    expect(paneName()).toBe('Blinded');

    // Preserve the list's column through filtering, without showing an unrelated preview.
    await input(searchInput(), 'zzz');
    expect(rows()).toHaveLength(0);
    expect(list.getAttribute('data-preview')).toBe('pane');
    expect(pane()).toBeNull();
    await input(searchInput(), '');
    expect(list.getAttribute('data-preview')).toBe('pane');
    expect(paneName()).toBe('Blinded');
  });

  it('in accordion mode puts the pane away with the list', async () => {
    await act(() => {
      render(
        h(PreviewList, { items: conditions, config: { ...config, heading: { title: 'Conditions', html: '' } }, base: '/ttrpg-library/', sourceLabel: 'SRD 5.2', modal: false, accordion: true }),
        root,
      );
    });
    const list = root.querySelector<HTMLElement>('.preview-list')!;
    await click(root.querySelector<HTMLButtonElement>('.preview-list__heading button[aria-expanded]')!);
    expect(pane()).toBeNull();
    expect(list.getAttribute('data-preview')).toBeNull();
  });

  it('switches selection and updates hash when clicking Includes chips in rows or preview pane', async () => {
    await mount(false);
    await input(searchInput(), 'petri');
    expect(rows().map((r) => r.id.replace('condition-', ''))).toEqual(['petrified']);

    // Clicking the Includes chip in Petrified's row clears search so Incapacitated is visible and selected
    const rowChip = row('petrified').querySelector<HTMLButtonElement>('.preview-list__chip')!;
    await click(rowChip);
    expect(searchInput().value).toBe('');
    expect(paneName()).toBe('Incapacitated');
    expect(window.location.hash).toBe('#condition-incapacitated');

    // Clicking Includes chip inside the preview pane switches selection too
    await click(rowBtn('stunned'));
    expect(paneName()).toBe('Stunned');
    const paneChip = pane()!.querySelector<HTMLButtonElement>('.preview-list__chip')!;
    await click(paneChip);
    expect(paneName()).toBe('Incapacitated');
    expect(window.location.hash).toBe('#condition-incapacitated');
  });

  it('renders Caused by disclosures with EntryRow links, immune creatures filter link, and Copy link', async () => {
    const toast = document.body.appendChild(document.createElement('div'));
    toast.id = 'toast';
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    await mount(false);
    expect(paneName()).toBe('Blinded');
    const buckets = [...pane()!.querySelectorAll<HTMLDetailsElement>('.rules-preview__bucket')];
    expect(buckets).toHaveLength(2);
    expect(buckets.map((b) => b.querySelector('.rules-preview__bucket-label')?.textContent)).toEqual(['Creatures', 'Spells']);
    expect(pane()!.querySelector('.entry-row a')?.getAttribute('href')).toBe('/ttrpg-library/dnd-5e-2024/creature/grimlock/');

    // Zero dead "#" links
    const hrefs = [...pane()!.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs.every((h) => h && h !== '#')).toBe(true);

    // Immune creatures filter link
    const immune = pane()!.querySelector<HTMLAnchorElement>('.rules-preview__immune a')!;
    expect(immune.getAttribute('href')).toBe('/ttrpg-library/dnd-5e-2024/creature/?f.stats.immunities.conditions=condition/blinded');
    expect(immune.textContent).toContain('Browse 4 immune creatures');

    // Copy link
    await click(pane()!.querySelector<HTMLButtonElement>('.rules-preview__copy')!);
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/dnd-5e-2024/rules/conditions/#condition-blinded`);
    expect(toast.textContent).toBe('Link to Blinded copied');

    toast.remove();
    vi.unstubAllGlobals();
  });

  it('selects #condition-<id> on initial load, scrolls row into view, and responds to hashchange', async () => {
    const scrollSpy = vi.fn();
    Element.prototype.scrollIntoView = scrollSpy;
    window.history.replaceState(null, '', '/dnd-5e-2024/rules/conditions/#condition-petrified');

    await mount(false);
    expect(paneName()).toBe('Petrified');
    expect(row('petrified').getAttribute('data-selected')).toBe('true');
    expect(scrollSpy).toHaveBeenCalled();

    // Filter out Stunned, then trigger hashchange to #condition-stunned
    await input(searchInput(), 'blind');
    expect(rows().map((r) => r.id.replace('condition-', ''))).toEqual(['blinded']);

    scrollSpy.mockClear();
    await act(() => {
      window.history.replaceState(null, '', '/dnd-5e-2024/rules/conditions/#condition-stunned');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(searchInput().value).toBe('');
    expect(paneName()).toBe('Stunned');
    expect(row('stunned').getAttribute('data-selected')).toBe('true');
    expect(scrollSpy).toHaveBeenCalled();
  });

  it('resolves encoded embedded-list nouns on arrival and later hashes, ignoring malformed escapes', async () => {
    const type = 'called shot';
    const items = [{ ...conditions[0]!, id: 'disarm', name: 'Disarm' }, { ...conditions[1]!, id: 'blind', name: 'Blind' }];
    history.replaceState(null, '', '#called%20shot-disarm');
    await act(() => {
      render(h(PreviewList, { items, config: { ...config, type }, base: '/', sourceLabel: '', modal: true }), root);
    });
    expect(paneName()).toBe('Disarm');
    await key(pane()!, 'Escape');
    const arrive = (hash: string) => act(() => {
      history.replaceState(null, '', hash);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    await arrive('#called%shot-blind');
    expect(pane()).toBeNull();
    await arrive('#called%20shot-blind');
    expect(paneName()).toBe('Blind');
  });

  it('does not open a sheet when clearing a pane filter after narrowing the list', async () => {
    await mount(false);
    await click(rowBtn('blinded'));
    searchInput().focus();
    await input(searchInput(), 'zzz');
    await mount(true);
    await input(searchInput(), '');
    expect(pane()).toBeNull();
    expect(document.activeElement).toBe(searchInput());
    expect(window.location.hash).toBe('#condition-blinded');
    await click(rowBtn('blinded'));
    expect(pane()?.tagName).toBe('DIALOG');
  });

  it('opens a modal dialog over a list with no room for a pane, on hash or click, and restores focus on Escape and Close', async () => {
    await mount(true);
    // Closed at first, with no hash
    expect(pane()).toBeNull();

    // Click opens modal bottom Drawer
    rowBtn('blinded').focus();
    await click(rowBtn('blinded'));
    const dialog = pane();
    expect(dialog).not.toBeNull();
    expect(dialog!.tagName).toBe('DIALOG');
    expect(dialog!.classList.contains('dialog--bottom')).toBe(true);
    expect(paneName()).toBe('Blinded');

    // Escape closes Drawer and restores focus to row button
    await key(dialog!, 'Escape');
    expect(pane()).toBeNull();
    expect(document.activeElement).toBe(rowBtn('blinded'));

    // Close button closes Drawer and restores focus to row button
    await click(rowBtn('petrified'));
    expect(paneName()).toBe('Petrified');
    await click(pane()!.querySelector<HTMLButtonElement>('.panel-head__close')!);
    expect(pane()).toBeNull();
    expect(document.activeElement).toBe(rowBtn('petrified'));

    // hashchange opens the dialog
    await act(() => {
      window.history.replaceState(null, '', '/dnd-5e-2024/rules/conditions/#condition-stunned');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(pane()!.tagName).toBe('DIALOG');
    expect(paneName()).toBe('Stunned');
  });
});

describe('PreviewList in a narrow column of a wide page', () => {
  it('opens the preview as a drawer from the right, not a sheet across the page', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({ matches: query === PANE_QUERY, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
    await mount(true);
    await click(rowBtn('blinded'));
    expect(pane()!.tagName).toBe('DIALOG');
    expect(pane()!.classList.contains('dialog--right')).toBe(true);
  });
});

describe('PreviewList by its own width', () => {
  const sized = async (width: number) => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width, height: 0, top: 0, left: 0, right: width, bottom: 0, x: 0, y: 0, toJSON: () => ({}) });
    await act(() => {
      render(h(PreviewList, { items: conditions, config, base: '/ttrpg-library/', sourceLabel: 'SRD 5.2' }), root);
    });
  };
  afterEach(() => vi.unstubAllGlobals());

  it('sets the preview beside a list wide enough for both', async () => {
    await sized(PANE_MIN_REM * 16);
    expect(pane()!.tagName).toBe('SECTION');
    expect(paneName()).toBe('Blinded');
  });

  it('leaves a narrower list its full width, and opens the preview over it on a click', async () => {
    await sized(PANE_MIN_REM * 16 - 1);
    expect(pane()).toBeNull();
    expect(root.querySelector('.preview-list')!.getAttribute('data-preview')).toBeNull();
    await click(rowBtn('petrified'));
    expect(pane()!.tagName).toBe('DIALOG');
    expect(paneName()).toBe('Petrified');
  });
});

const terms: PreviewListItem[] = [
  { id: 'action', name: 'Action', tag: 'Action', summary: 'Something you do.', includes: [], bodyHtml: ['<p>An action.</p>'] },
  { id: 'advantage', name: 'Advantage', summary: 'Roll two d20s.', includes: [], bodyHtml: ['<p>Advantage.</p>'] },
  { id: 'cross-condition-blinded', name: 'Blinded', tag: 'Condition', includes: [], bodyHtml: [], href: 'dnd-5e-2024/rules/conditions/#condition-blinded' },
  { id: 'cone', name: 'Cone', tag: 'Area Of Effect', summary: 'A shape.', includes: [], bodyHtml: ['<p>A cone.</p>'] },
];

describe('PreviewList for terms', () => {
  const mountTerms = async (rail: boolean) => {
    await act(() => {
      render(h(PreviewList, { items: terms, config: previewListConfig('glossary', rail), base: '/ttrpg-library/', sourceLabel: 'SRD 5.2', modal: false }), root);
    });
  };

  it('prints a term’s tag in brackets and opens its text in the preview, with no related group', async () => {
    await mountTerms(false);
    expect(root.querySelector('#glossary-action .preview-list__name')?.textContent).toBe('Action [Action]');
    expect(pane()?.textContent).toContain('An action.');
    expect(pane()?.querySelector('.rules-preview__caused-by')).toBeNull();
    expect(root.querySelector<HTMLInputElement>('input[type=search]')!.placeholder).toBe('Find a term…');
  });

  it('searches tags and previews only visible, selectable terms without changing the hash', async () => {
    await mountTerms(false);
    const find = root.querySelector<HTMLInputElement>('input[type=search]')!;
    const hash = location.hash;
    await input(find, 'effect');
    expect(paneName()).toContain('Cone');
    await input(find, 'condition');
    expect(rows().map((r) => r.id)).toEqual(['glossary-cross-condition-blinded']);
    expect(pane()).toBeNull();
    await input(find, 'unmatched');
    expect(pane()).toBeNull();
    await input(find, '');
    expect(paneName()).toContain('Action');
    expect(location.hash).toBe(hash);
  });

  it('shows a cross-listed primitive as a link row to its own page, with no preview', async () => {
    await mountTerms(false);
    const link = root.querySelector<HTMLAnchorElement>('#glossary-cross-condition-blinded a')!;
    expect(link.getAttribute('href')).toBe('/ttrpg-library/dnd-5e-2024/rules/conditions/#condition-blinded');
    expect(link.textContent).toContain('Blinded [Condition]');
  });

  it('has no rail unless the page asks for one', async () => {
    await mountTerms(false);
    expect(root.querySelector('.preview-list__rail')).toBeNull();
  });
});

describe('the A–Z rail', () => {
  const mountRail = async () => {
    await act(() => {
      render(h(PreviewList, { items: terms, config: previewListConfig('glossary', true), base: '/ttrpg-library/', sourceLabel: 'SRD 5.2', modal: false }), root);
    });
  };

  it('is a nav on the list, with a medal only for letters that have a term', async () => {
    await mountRail();
    expect(root.querySelector('nav.preview-list__rail')?.getAttribute('aria-label')).toBe('Jump to letter');
    // happy-dom lays out nothing, so no medal has a position yet; the letters are what the list holds.
    expect(rows().map((r) => r.getAttribute('data-letter'))).toEqual(['A', 'A', 'B', 'C']);
  });

  it('leaves the page where it is on a press, and glides it once the pointer drags', async () => {
    await mountRail();
    const rail = root.querySelector<HTMLElement>('nav.preview-list__rail')!;
    const page = (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
    Object.defineProperty(page, 'scrollHeight', { configurable: true, value: window.innerHeight * 11 });
    const point = (type: string, clientY: number) => act(() => void rail.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: 20, clientY })));
    try {
      page.scrollTop = 300;
      await point('pointerdown', window.innerHeight / 2);
      await point('pointermove', window.innerHeight / 2 + 1);
      await point('pointerup', window.innerHeight / 2 + 1);
      expect(page.scrollTop).toBe(300);

      await point('pointerdown', window.innerHeight / 2);
      await point('pointermove', window.innerHeight * 0.8);
      expect(page.scrollTop).toBeCloseTo(window.innerHeight * 8);
      await point('pointerup', window.innerHeight * 0.8);
      await point('pointermove', window.innerHeight * 0.2);
      expect(page.scrollTop).toBeCloseTo(window.innerHeight * 8);
    } finally {
      delete (page as { scrollHeight?: number }).scrollHeight;
      page.scrollTop = 0;
    }
  });
});

describe('PreviewList heading and a flat related group', () => {
  const entry = (name: string) => ({ key: `equipment/${name.toLowerCase()}`, name, path: `dnd-5e-2024/equipment/${name.toLowerCase()}/`, type: 'equipment', official: true });
  const masteries: PreviewListItem[] = [
    {
      id: 'cleave',
      name: 'Cleave',
      includes: [],
      bodyHtml: ['<p>Hit a second creature.</p>'],
      related: { title: 'Used by', totalLabel: '2 weapons', emptyLabel: 'No weapons.', buckets: [{ label: '', type: 'equipment', entries: [entry('Greataxe'), entry('Halberd')] }], flat: true },
    },
  ];

  it('opens the list sheet with its own heading and sentence, above the search field', async () => {
    const heading = { title: 'Rules Definitions', html: '<p>Here are definitions.</p>' };
    await act(() => {
      render(h(PreviewList, { items: masteries, config: previewListConfig('mastery-property', false, heading), base: '/ttrpg-library/', sourceLabel: 'SRD 5.2', modal: false }), root);
    });
    const sheet = root.querySelector('.preview-list__sheet')!;
    expect(sheet.querySelector('.preview-list__title')?.textContent).toBe('Rules Definitions');
    expect(sheet.querySelector('.preview-list__heading')?.nextElementSibling?.classList.contains('preview-list__toolbar')).toBe(true);
  });

  it('lists a flat group’s entries with no category rows or bars', async () => {
    await act(() => {
      render(h(PreviewList, { items: masteries, config: previewListConfig('mastery-property', false), base: '/ttrpg-library/', sourceLabel: 'SRD 5.2', modal: false }), root);
    });
    const related = pane()!.querySelector('.rules-preview__caused-by')!;
    expect(related.querySelectorAll('details')).toHaveLength(0);
    expect([...related.querySelectorAll('.entry-row__name')].map((n) => n.textContent)).toEqual(['Greataxe', 'Halberd']);
  });
});

describe('PreviewList rows with markup and rarity-colored entries', () => {
  const weapons: PreviewListItem[] = [
    {
      id: 'greatsword',
      name: 'Greatsword',
      summary: 'Martial · Melee · Two-Handed · 2d6 Slashing',
      summaryHtml: 'Martial · Melee · Two-Handed · <span class="die"></span><span class="die"></span> Slashing',
      includes: [],
      bodyHtml: ['<p>Damage.</p>'],
      related: {
        title: 'Magic Greatswords:',
        totalLabel: '1 item',
        emptyLabel: '',
        buckets: [{ label: '', type: 'item', entries: [{ key: 'item/vorpal-sword', name: 'Vorpal Sword', path: 'dnd-5e-2024/item/vorpal-sword/', type: 'item', official: true, rarity: 'legendary' }] }],
        flat: true,
      },
    },
  ];

  it('draws a row’s summary as markup', async () => {
    await act(() => {
      render(h(PreviewList, { items: weapons, config: previewListConfig('equipment', false, undefined, 'weapon'), base: '/ttrpg-library/', sourceLabel: 'SRD 5.2', modal: false }), root);
    });
    expect(root.querySelectorAll('.preview-list__row .die')).toHaveLength(2);
  });

  it('marks a magic item’s row with its rarity and titles the group as configured', async () => {
    await act(() => {
      render(h(PreviewList, { items: weapons, config: previewListConfig('equipment', false, undefined, 'weapon'), base: '/ttrpg-library/', sourceLabel: 'SRD 5.2', modal: false }), root);
    });
    const related = pane()!.querySelector('.rules-preview__caused-by')!;
    expect(related.querySelector('.rules-preview__caused-title')?.textContent).toBe('Magic Greatswords:');
    expect(related.querySelector('.entry-row')?.getAttribute('data-rarity')).toBe('legendary');
  });
});

describe('tableListItems', () => {
  const refs = { names: new Map(), ruleset: 'dnd-5e-2024' };
  const body = '| Anomaly | Symptom | Fix |\n|---|---|---|\n| The Dash | A dash prints short. More. | Re-thread it. |\n| The Dash | Another. | Leave it. |';

  it('makes one item per row: the first cell its name, the second its summary, the rest its preview', () => {
    const [first] = tableListItems(body, refs);
    expect(first).toMatchObject({ id: 'the-dash', name: 'The Dash', summary: 'A dash prints short.' });
    expect(first!.bodyHtml.join('')).toContain('Symptom');
    expect(first!.bodyHtml.join('')).toContain('Re-thread it.');
  });

  it('keeps ids unique when names repeat', () => {
    expect(tableListItems(body, refs).map((i) => i.id)).toEqual(['the-dash', 'the-dash-2']);
  });

  it('reads a name with an apostrophe or ampersand as plain text', () => {
    const [item] = tableListItems("| Name | Effect |\n|---|---|\n| Thieves' Tools & Kits | Opens locks. |", refs);
    expect(item).toMatchObject({ id: 'thieves-tools-kits', name: "Thieves' Tools & Kits" });
  });
});
