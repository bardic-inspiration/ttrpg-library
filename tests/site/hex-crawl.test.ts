// @vitest-environment happy-dom
// The campaign's 3D6 Hex Crawl tab: the tool's journey, pace, exhaustion, combinations and meters.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HexCrawl, { type HexMap } from '#site/rulesets/dnd-5e-2024/templates/parts/HexCrawl.tsx';
import { combinationTiers } from '#site/rulesets/dnd-5e-2024/lib/hex-crawl.ts';

const scenery = (prefix: string) => [1, 2, 3, 4, 5, 6].map((n) => `${prefix} scenery ${n}`);
const maps: HexMap[] = [
  { ref: 'map/coast', name: 'Coast', href: '/coast/', diagram: '<svg></svg>', scenery: scenery('coast') },
  { ref: 'map/hills', name: 'Hills', href: '/hills/', diagram: '<svg></svg>', scenery: scenery('hills') },
];
const tiers = combinationTiers({ sections: [{ id: 'combinations', text: '| Tier | Odds | Encounter & Rewards | Combat CR |\n|---|---|---|---|\n| Normal | — | Standard. | Easy |\n| Uncommon | 1/6 | A curious encounter. | Hard CR |' }] });

describe('the 3D6 Hex Crawl tool', () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement('div');
    document.body.appendChild(root);
    act(() => render(h(HexCrawl, { maps, guide: '<p>Notes.</p>', tiers }), root));
  });
  afterEach(() => {
    act(() => render(null, root));
    root.remove();
    vi.restoreAllMocks();
  });

  const button = (text: string) => [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
  const die = (axis: string) => root.querySelector<HTMLButtonElement>(`[aria-label^="${axis} die"]`)!;
  const setDie = (axis: string, face: number) => {
    while (!die(axis).getAttribute('aria-label')!.endsWith(`, ${face}`)) act(() => { die(axis).click(); });
  };
  const enter = () => act(() => button('Enter hex').click());
  const journey = () => [...root.querySelectorAll('.hex-crawl__journey-row')];

  it('reads the parsed combinations from the variant table', () => {
    expect(tiers).toEqual([
      { tier: 'Normal', odds: '—', encounter: 'Standard.', combat: 'Easy' },
      { tier: 'Uncommon', odds: '1/6', encounter: 'A curious encounter.', combat: 'Hard CR' },
    ]);
  });

  it('reads the five tiers from a table inside its `:::preview-list` directive, without the closing fence', () => {
    const rows = ['Normal', 'Uncommon', 'Rare', 'Very Rare', 'Legendary'].map((tier) => `| ${tier} | — | Found. | Easy |`);
    const text = [':::preview-list noun="combination"', '| Tier | Odds | Encounter & Rewards | Combat CR |', '|---|---|---|---|', ...rows, ':::'].join('\n');
    expect(combinationTiers({ sections: [{ id: 'combinations', text }] }).map((t) => t.tier)).toEqual(['Normal', 'Uncommon', 'Rare', 'Very Rare', 'Legendary']);
  });

  it('enters a hex into the journey with its relationship and scenery, and steps a die both ways', () => {
    setDie('Terrain', 3);
    act(() => { die('Terrain').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); });
    expect(die('Terrain').getAttribute('aria-label')).toBe('Terrain die, 2');
    act(() => { die('Terrain').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true })); });
    expect(die('Terrain').getAttribute('aria-label')).toBe('Terrain die, 1');
    act(() => { die('Terrain').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true })); });
    expect(die('Terrain').getAttribute('aria-label')).toBe('Terrain die, 6');
    setDie('Terrain', 3);
    enter();
    expect(journey()).toHaveLength(1);
    const card = root.querySelector('.hex-crawl__hex')!.textContent!;
    expect(card).toContain('Hex 1 · Coast');
    expect(card).toContain('Divided.');
    expect(card).toContain('coast scenery 3');
  });

  it('reads Slow as Risk −1, and shows a Risk total of 0 at level 1 on the meter', () => {
    act(() => button('Slow').click());
    expect(root.querySelector('.hex-crawl__pace-line')!.textContent).toBe('2 watches per hex · Risk −1');
    enter();
    expect(root.querySelector('.hex-crawl__hex')!.textContent).toContain('Risk 1 → 0');
    const meter = root.querySelector('[role="meter"]')!;
    expect(meter.getAttribute('aria-valuenow')).toBe('1');
    expect(meter.querySelectorAll('[data-on]')).toHaveLength(1);
  });

  it('disables Mounted while exhausted and adds the exhaustion to Chaos', () => {
    const exhaustion = root.querySelector<HTMLInputElement>('input[id$="-exhaustion"]')!;
    act(() => {
      exhaustion.value = '2';
      exhaustion.dispatchEvent(new Event('input', { bubbles: true }));
      exhaustion.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(root.querySelector<HTMLButtonElement>('[role="switch"]')!.disabled).toBe(true);
    expect(root.querySelector('.hex-crawl__pace-line')!.textContent).toContain('Chaos +2');
    setDie('Chaos', 2);
    enter();
    expect(root.querySelector('.hex-crawl__band[data-on]')!.textContent).toBe('No luck');
  });

  it('shows the Uncommon line for a repeated face, and reopens an earlier hex from the journey', () => {
    setDie('Risk', 4);
    enter();
    setDie('Terrain', 5);
    enter();
    expect(root.querySelector('.hex-crawl__combination')!.textContent).toBe('Uncommon · Risk 4 ×2. A curious encounter. Hard CR');
    act(() => (journey()[0] as HTMLButtonElement).click());
    expect(root.querySelector('.hex-crawl__hex')!.textContent).toContain('Hex 1 · Coast');
    expect(root.querySelector('.hex-crawl__combination')).toBeNull();
  });

  it('selects maps by keyboard and retains the active one on an empty blur', () => {
    const box = root.querySelector<HTMLInputElement>('[role="combobox"]')!;
    const type = (words: string) => act(() => {
      box.value = words;
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => box.focus());
    type('hil');
    act(() => { box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    expect(root.querySelector('.hex-crawl__map')!.textContent).toBe('Hills');
    type('');
    act(() => box.blur());
    expect(box.value).toBe('Hills');
    expect(root.querySelector('caption')!.textContent).toContain('Hills');
  });

  it('keeps the recorded pace when the next hex uses different settings', () => {
    const normal = root.querySelector('.hex-crawl__pace-line')!.textContent!;
    enter();
    const head = () => root.querySelector('.hex-crawl__hex-head')!.textContent!;
    expect(head()).not.toContain(normal);
    act(() => button('Slow').click());
    expect(head()).toContain(normal);
    enter();
    act(() => (journey()[0] as HTMLButtonElement).click());
    expect(head()).toContain(normal);
  });

  it('selects the map a chapter travels on', () => {
    act(() => {
      document.dispatchEvent(new CustomEvent('campaign:travel', { detail: { map: 'map/hills' } }));
    });
    expect(root.querySelector('.hex-crawl__map')!.textContent).toBe('Hills');
    enter();
    expect(root.querySelector('.hex-crawl__hex')!.textContent).toContain('Hex 1 · Hills');
  });
});
