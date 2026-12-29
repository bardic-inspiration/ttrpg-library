// @vitest-environment happy-dom
// The rule and entry preview island (docs/site/search.md#rule-and-entry-previews): a click on a rule link
// that can't be previewed still follows the link; a hover that the pointer leaves before the rules
// index loads opens nothing; a click outside the dialog returns focus to its link; and the dialog
// follows its link as the page scrolls.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import registryJson from '@library/config/types.json' with { type: 'json' };
import HoverPreview from '#site/components/shell/HoverPreview.tsx';
import { NO_FACET_DATA, type Registry } from '#site/lib/gallery/config.ts';
import { resetRulesIndexLoader } from '#site/lib/search/search.ts';
import { ENTRY_HOVER_MS, LEAVE_CLOSE_MS, PREVIEW_GAP, RULE_HOVER_MS } from '#site/lib/shell/hover-preview.ts';

const BASE = '/ttrpg-library/';
const HREF = `${BASE}dnd-5e-2024/rules/glossary/#glossary-disadvantage`;
const RULES = [{ id: 'glossary-disadvantage', page: 'glossary', pageTitle: 'Glossary', title: 'Disadvantage', html: '<p>Roll twice.</p>' }];

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const flush = () => act(() => wait(20));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let root: HTMLElement;
let link: HTMLAnchorElement;
let outside: HTMLButtonElement;
let assign: ReturnType<typeof vi.fn>;

beforeEach(() => {
  resetRulesIndexLoader();
  document.body.innerHTML = `<p><a class="ref-link" href="${HREF}">Disadvantage</a></p><button type="button">Elsewhere</button>`;
  link = document.querySelector('a')!;
  outside = document.querySelector('button')!;
  root = document.createElement('div');
  document.body.append(root);
  window.matchMedia = ((query: string) => ({ matches: true, media: query })) as unknown as typeof window.matchMedia;
  assign = vi.fn();
  vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, assign } as unknown as Location);
  act(() => render(h(HoverPreview, { base: BASE, ruleset: 'dnd-5e-2024', registry: registryJson as unknown as Registry, facetData: NO_FACET_DATA, loadRecords: async () => [] }), root));
});
afterEach(() => {
  render(null, root);
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const panel = () => document.querySelector<HTMLElement>('.hover-preview');
const click = async (el: HTMLElement) => {
  await act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })));
  await flush();
};
const pointer = (type: string, el: Element, init: MouseEventInit = {}) => el.dispatchEvent(new MouseEvent(type, { bubbles: true, ...init }));

describe('clicking a rule link', () => {
  it('keeps keyboard control through a nested rule, Back and Escape', async () => {
    const nested = { ...RULES[0]!, id: 'glossary-roll', title: 'Roll' };
    const first = { ...RULES[0]!, html: `<a href="${HREF.replace('glossary-disadvantage', nested.id)}">Roll</a>` };
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json([first, nested]));
    await click(link);
    const inner = panel()!.querySelector('a')!;
    inner.focus();
    await click(inner);
    expect(document.activeElement).toBe(panel());
    const back = panel()!.querySelector<HTMLButtonElement>('.hover-preview__back')!;
    back.focus();
    await click(back);
    expect(document.activeElement).toBe(panel());
    await act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(link);
  });

  it('lets the reader dismiss a pinned rule with its own button', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(RULES));
    await click(link);
    await click(panel()!.querySelector<HTMLElement>('button[aria-label]')!);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(link);
  });

  it('keeps a click ahead of a later hover while the rules index loads', async () => {
    const other = document.createElement('a');
    other.className = 'ref-link';
    other.href = HREF.replace('disadvantage', 'advantage');
    document.body.append(other);
    let respond!: (response: Response) => void;
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise<Response>((resolve) => (respond = resolve)));
    await click(link);
    pointer('pointerout', link, { relatedTarget: other });
    pointer('pointerover', other);
    await act(() => wait(RULE_HOVER_MS + 30));
    respond(json([...RULES, { ...RULES[0]!, id: 'glossary-advantage', title: 'Advantage', html: '<p>A different rule.</p>' }]));
    await flush();
    expect(panel()?.textContent).toContain('Roll twice.');
    expect(document.activeElement).toBe(panel());
    expect(assign).not.toHaveBeenCalled();
  });

  it('does not open or navigate after a pending click was dismissed', async () => {
    let respond!: (response: Response) => void;
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise<Response>((resolve) => (respond = resolve)));
    await click(link);
    pointer('pointerdown', outside);
    respond(json(RULES));
    await flush();
    expect(panel()).toBeNull();
    expect(assign).not.toHaveBeenCalled();
  });

  it('follows the link when the rules index fails to load', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
    await click(link);
    expect(panel()).toBeNull();
    expect(assign).toHaveBeenCalledWith(link.href);
  });

  it('follows the link when the rule is not in the rules index', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json([]));
    await click(link);
    expect(panel()).toBeNull();
    expect(assign).toHaveBeenCalledWith(link.href);
  });

  it('opens the preview instead of following the link when the rule is found', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(RULES));
    await click(link);
    expect(panel()?.textContent).toContain('Roll twice.');
    expect(assign).not.toHaveBeenCalled();
  });
});

describe('hovering a rule link', () => {
  it('opens nothing when the pointer leaves before the rules index loads', async () => {
    let respond!: (response: Response) => void;
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise<Response>((resolve) => (respond = resolve)));
    pointer('pointerover', link);
    await act(() => wait(RULE_HOVER_MS + 30));
    pointer('pointerout', link, { relatedTarget: outside });
    respond(json(RULES));
    await flush();
    await flush();
    expect(panel()).toBeNull();
  });

  it('opens the preview while the pointer stays on the link', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(RULES));
    pointer('pointerover', link);
    await act(() => wait(RULE_HOVER_MS + 30));
    await flush();
    expect(panel()?.textContent).toContain('Disadvantage');
  });
});

describe('moving between rule links', () => {
  const OTHER = { ...RULES[0]!, id: 'glossary-advantage', title: 'Advantage', html: '<p>Keep the higher.</p>' };
  let other: HTMLAnchorElement;

  beforeEach(async () => {
    document.body.insertAdjacentHTML('beforeend', `<p><a class="ref-link" id="other" href="${BASE}dnd-5e-2024/rules/glossary/#glossary-advantage">Advantage</a></p>`);
    other = document.querySelector<HTMLAnchorElement>('#other')!;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json([...RULES, OTHER]));
    pointer('pointerover', link);
    await act(() => wait(RULE_HOVER_MS + 30));
    await flush();
  });

  /** The pointer leaves the first link, then crosses other elements on its way. */
  const wander = () => {
    pointer('pointerout', link, { relatedTarget: link.parentElement });
    pointer('pointerout', link.parentElement!, { relatedTarget: document.body });
  };

  it("keeps the second link's preview after the first one's close delay has run", async () => {
    wander();
    pointer('pointerover', other);
    await act(() => wait(Math.max(RULE_HOVER_MS, LEAVE_CLOSE_MS) + 60));
    await flush();
    expect(panel()?.textContent).toContain('Keep the higher.');
  });

  it('closes on time while the pointer keeps moving elsewhere', async () => {
    wander();
    await act(() => wait(LEAVE_CLOSE_MS - 60));
    pointer('pointerout', outside, { relatedTarget: document.body });
    await act(() => wait(100));
    expect(panel()).toBeNull();
  });

  it('stays on the first preview when the pointer passes over another link into it', async () => {
    pointer('pointerout', link, { relatedTarget: other });
    pointer('pointerover', other);
    pointer('pointerout', other, { relatedTarget: panel() });
    pointer('pointerover', panel()!);
    await act(() => wait(RULE_HOVER_MS + 60));
    await flush();
    expect(panel()?.textContent).toContain('Roll twice.');
  });
});

describe('the click dialog', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(RULES));
  });

  it('returns focus to its link when the reader clicks outside it', async () => {
    await click(link);
    expect(document.activeElement).toBe(panel());
    await act(() => void pointer('pointerdown', outside));
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(link);
  });

  it('reveals the original link on Escape if resizing has moved it out of sight', async () => {
    const reveal = vi.fn();
    link.scrollIntoView = reveal;
    await click(link);
    vi.spyOn(link, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, window.innerHeight + 300, 100, 20));
    await act(() => void window.dispatchEvent(new Event('resize')));
    await act(() => void panel()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(document.activeElement).toBe(link);
    expect(reveal).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
  });

  it('moves with its link when the page scrolls', async () => {
    const rect = (bottom: number) => ({ top: bottom - 20, bottom, left: 40, right: 140, width: 100, height: 20, x: 40, y: bottom - 20, toJSON() {} }) as DOMRect;
    const spy = vi.spyOn(link, 'getBoundingClientRect').mockReturnValue(rect(100));
    await click(link);
    expect(panel()!.style.top).toBe(`${100 + PREVIEW_GAP}px`);
    spy.mockReturnValue(rect(50));
    await act(() => void window.dispatchEvent(new Event('scroll')));
    expect(panel()).not.toBeNull();
    expect(panel()!.style.top).toBe(`${50 + PREVIEW_GAP}px`);
  });
});

describe('a preview card', () => {
  const GEAR_HREF = `${BASE}dnd-5e-2024/rules/weapons/#equipment-quarterstaff`;
  const STAFF = {
    id: 'equipment-quarterstaff',
    page: 'weapons',
    pageTitle: 'Weapons',
    title: 'Quarterstaff',
    html: '<p>Facts.</p>',
    card: { keyLine: 'Weapon', subtitle: 'Simple Melee Weapons', summaryHtml: '1d6 Bludgeoning', meta: ['4 lb.', '2 SP'], source: 'SRD 5.2' },
  };

  beforeEach(() => {
    document.body.insertAdjacentHTML('afterbegin', `<p><a class="ref-link" id="gear" href="${GEAR_HREF}">Quarterstaff</a></p>`);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json([STAFF]));
  });

  it('shows equipment as a library card, whose name opens its page rather than another preview', async () => {
    const gear = document.querySelector<HTMLAnchorElement>('#gear')!;
    pointer('pointerover', gear);
    await act(() => wait(RULE_HOVER_MS + 30));
    await flush();
    const card = panel()!.querySelector('.card')!;
    expect(card.querySelector('.card__key')?.textContent).toBe('Weapon');
    expect(card.querySelector('.card__subtitle')?.textContent).toBe('Simple Melee Weapons');
    expect(card.querySelector('.card__summary')?.textContent).toBe('1d6 Bludgeoning');
    expect(card.querySelector('.card__foot')?.textContent).toBe('SRD 5.2');
    expect(card.querySelector<HTMLAnchorElement>('.card-link')?.getAttribute('href')).toBe(GEAR_HREF);

    const name = card.querySelector<HTMLElement>('.card-link')!;
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    await act(() => void name.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(false);
  });

  it('is shown in the top layer, so no ancestor offsets it', async () => {
    const gear = document.querySelector<HTMLAnchorElement>('#gear')!;
    pointer('pointerover', gear);
    await act(() => wait(RULE_HOVER_MS + 30));
    await flush();
    expect(panel()!.getAttribute('popover')).toBe('manual');
  });
});

describe('an entry preview', () => {
  const record = {
    id: 'magic-missile',
    ruleset: 'dnd-5e-2024',
    source: 'SRD 5.2',
    author: 'publisher',
    type: 'spell',
    name: 'Magic Missile',
    summary: 'Three darts of magical force.',
    url: `${BASE}dnd-5e-2024/spell/magic-missile/`,
    image: null,
    diagram: null,
    facets: {},
    createdAt: null,
    refs: [],
    refBy: [],
  };

  it("is the type's library card: its label, its name, its summary, and its source", async () => {
    document.body.insertAdjacentHTML('afterbegin', `<p><a class="ref-link" id="spell" href="${record.url}">Magic Missile</a></p>`);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('<p>Fragment.</p>'));
    render(null, root);
    act(() =>
      render(
        h(HoverPreview, { base: BASE, ruleset: 'dnd-5e-2024', registry: registryJson as unknown as Registry, facetData: NO_FACET_DATA, loadRecords: async () => [record] }),
        root,
      ),
    );
    pointer('pointerover', document.querySelector('#spell')!);
    await act(() => wait(ENTRY_HOVER_MS + 30));
    await flush();
    const card = panel()!.querySelector('.card')!;
    expect(card.querySelector('.card__key')?.textContent).toBe('Spell');
    expect(card.querySelector('.card-link')?.textContent).toBe('Magic Missile');
    expect(card.querySelector('.card__summary')?.textContent).toBe('Three darts of magical force.');
    expect(card.querySelector('.card__foot')?.textContent).toBe('SRD 5.2');
    expect(card.querySelector('.bookmark')).toBeNull();
  });
});
