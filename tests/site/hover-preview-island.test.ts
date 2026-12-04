// @vitest-environment happy-dom
// The rule and entry preview island (docs/site.md#rule-and-entry-previews): a click on a rule link
// that can't be previewed still follows the link; a hover that the pointer leaves before the rules
// index loads opens nothing; a click outside the dialog returns focus to its link; and the dialog
// follows its link as the page scrolls.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import registryJson from '@library/config/types.json' with { type: 'json' };
import HoverPreview from '../../site/src/components/header/HoverPreview.tsx';
import { NO_FACET_DATA, type Registry } from '../../site/src/lib/gallery/config.ts';
import { resetRulesIndexLoader } from '../../site/src/lib/palette.ts';
import { PREVIEW_GAP, RULE_HOVER_MS } from '../../site/src/lib/preview-popover.ts';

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
