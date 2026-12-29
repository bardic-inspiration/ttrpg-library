// @vitest-environment happy-dom
// Interactive behavior for layout primitives (Slider, Tabs) and range/tab helpers.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Slider from '#site/components/shared/Slider.tsx';
import { inRangeInput } from '#site/lib/detail/set.ts';
import { initTabs, nextTabIndex, openTabFromHash } from '#site/lib/shared/tabs.ts';

describe('Slider', () => {
  let root: HTMLElement;

  afterEach(() => {
    if (root) {
      act(() => render(null, root));
      root.remove();
    }
  });

  it('links its label to a native range input and emits numeric values on input and change', () => {
    root = document.createElement('div');
    document.body.appendChild(root);
    const onChange = vi.fn();

    act(() => {
      render(
        h(Slider, {
          id: 'wizard-level',
          label: 'Wizard level',
          min: 1,
          max: 20,
          step: 1,
          value: 3,
          ticks: [1, 5, 10, 15, 20],
          valueText: 'Level 3',
          onChange,
        }),
        root,
      );
    });

    const label = root.querySelector('label')!;
    const input = root.querySelector<HTMLInputElement>('input[type="range"]')!;
    const ticks = root.querySelector('.slider__ticks')!;
    expect(label.getAttribute('for')).toBe('wizard-level');
    expect(input.id).toBe('wizard-level');
    expect(input.min).toBe('1');
    expect(input.max).toBe('20');
    expect(input.step).toBe('1');
    expect(input.value).toBe('3');
    expect(input.getAttribute('aria-valuetext')).toBe('Level 3');
    expect(ticks.getAttribute('aria-hidden')).toBe('true');
    expect([...ticks.querySelectorAll('span')].map((s) => s.textContent)).toEqual(['1', '5', '10', '15', '20']);

    input.value = '9';
    act(() => {
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(onChange).toHaveBeenLastCalledWith(9);

    input.value = '14';
    act(() => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onChange).toHaveBeenLastCalledWith(14);
  });

  it('marks range inputs for detail swipe suppression via inRangeInput', () => {
    const wrap = document.createElement('div');
    wrap.innerHTML = renderToString(h(Slider, { id: 'lvl', label: 'Level', min: 1, max: 20, value: 5 }));
    const range = wrap.querySelector('input[type="range"]')!;
    const textInput = document.createElement('input');
    textInput.type = 'text';
    expect(inRangeInput(range)).toBe(true);
    expect(inRangeInput(textInput)).toBe(false);
    expect(inRangeInput(null)).toBe(false);
  });
});

describe('Tabs and initTabs', () => {
  let root: HTMLElement;

  afterEach(() => {
    if (root) {
      act(() => render(null, root));
      root.remove();
    }
  });

  it('computes wrapped, Home, and End indices in nextTabIndex', () => {
    expect(nextTabIndex(0, 3, 'ArrowRight')).toBe(1);
    expect(nextTabIndex(2, 3, 'ArrowRight')).toBe(0);
    expect(nextTabIndex(0, 3, 'ArrowLeft')).toBe(2);
    expect(nextTabIndex(1, 3, 'ArrowLeft')).toBe(0);
    expect(nextTabIndex(1, 3, 'Home')).toBe(0);
    expect(nextTabIndex(0, 3, 'End')).toBe(2);
    expect(nextTabIndex(0, 3, 'Enter')).toBeUndefined();
    expect(nextTabIndex(0, 0, 'ArrowRight')).toBeUndefined();
  });

  it('progressively enhances Tabs.astro markup via initTabs: reveals tablist, hides fallback labels & inactive panels, and wires click/keys', () => {
    root = document.createElement('div');
    root.innerHTML = `
      <div class="tabs" id="spell-tabs" data-tabs>
        <div class="tabs__list" role="tablist" aria-label="Spell levels" hidden>
          <button type="button" role="tab" class="tabs__tab" id="spell-tabs-tab-c" aria-selected="true" aria-controls="spell-tabs-panel-c" tabindex="0"><span class="tabs__label">Cantrip</span><span class="tabs__count">4</span></button>
          <button type="button" role="tab" class="tabs__tab tabs__tab--stacked" id="spell-tabs-tab-1" aria-selected="false" aria-controls="spell-tabs-panel-1" tabindex="-1"><span class="tabs__sublabel">Level</span><span class="tabs__label">1</span><span class="tabs__count">8</span></button>
        </div>
        <div role="tabpanel" class="tabs__panel" id="spell-tabs-panel-c" aria-labelledby="spell-tabs-tab-c"><p class="tabs__fallback-label">Cantrip</p><p>Acid Splash</p></div>
        <div role="tabpanel" class="tabs__panel" id="spell-tabs-panel-1" aria-labelledby="spell-tabs-tab-1"><p class="tabs__fallback-label">Level · 1</p><p>Magic Missile</p></div>
      </div>
    `;
    document.body.appendChild(root);

    const tablist = root.querySelector<HTMLElement>('[role="tablist"]')!;
    const panels = [...root.querySelectorAll<HTMLElement>('[role="tabpanel"]')];
    const fallbacks = [...root.querySelectorAll<HTMLElement>('.tabs__fallback-label')];
    const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];

    expect(tablist.hidden).toBe(true);
    expect(panels.every((p) => !p.hidden)).toBe(true);
    expect(fallbacks.every((f) => !f.hidden)).toBe(true);

    initTabs(root);
    expect(tablist.hidden).toBe(false);
    expect(fallbacks.every((f) => f.hidden)).toBe(true);
    expect(panels[0]!.hidden).toBe(false);
    expect(panels[1]!.hidden).toBe(true);

    tabs[1]!.click();
    expect(tabs[1]!.getAttribute('aria-selected')).toBe('true');
    expect(panels[0]!.hidden).toBe(true);
    expect(panels[1]!.hidden).toBe(false);

    const keyEvent = new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true });
    tabs[1]!.dispatchEvent(keyEvent);
    expect(keyEvent.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(tabs[0]);
    expect(panels[0]!.hidden).toBe(false);
    expect(panels[1]!.hidden).toBe(true);
  });
});

describe('Tabs with hash links', () => {
  let root: HTMLElement;
  const tab = (prefix: string, id: string, selected: boolean, hidden = false) =>
    `<button type="button" role="tab" class="tabs__tab" id="${prefix}-tab-${id}" data-tab-id="${id}" aria-selected="${selected}" aria-controls="${prefix}-panel-${id}" tabindex="${selected ? 0 : -1}"${hidden ? ' hidden' : ''}>${id}</button>`;
  const panel = (prefix: string, id: string, html: string) =>
    `<div role="tabpanel" class="tabs__panel" id="${prefix}-panel-${id}" aria-labelledby="${prefix}-tab-${id}">${html}</div>`;

  beforeEach(() => {
    history.replaceState(null, '', location.pathname);
    root = document.createElement('div');
    root.innerHTML = `
      <div class="tabs tabs--page" id="campaign" data-tabs data-tabs-hash data-tabs-aliases='{"travel":"hex-crawl"}'>
        <div class="tabs__list" role="tablist" aria-label="Campaign" hidden>${tab('campaign', 'overview', true)}${tab('campaign', 'chapters', false)}${tab('campaign', 'variants', false)}</div>
        ${panel('campaign', 'overview', '<p>Premise</p>')}
        ${panel('campaign', 'chapters', `
          <div class="tabs" id="campaign-chapters" data-tabs data-tabs-hash>
            <div class="tabs__list" role="tablist" aria-label="Chapters" hidden>${tab('campaign-chapters', 'chapters', true, true)}${tab('campaign-chapters', 'chapter-1', false)}${tab('campaign-chapters', 'chapter-2', false)}</div>
            ${panel('campaign-chapters', 'chapters', '<p>All chapters</p>')}${panel('campaign-chapters', 'chapter-1', '<p>One</p>')}${panel('campaign-chapters', 'chapter-2', '<p>Two</p>')}
          </div>`)}
        ${panel('campaign', 'variants', `
          <div class="tabs" id="campaign-variants" data-tabs data-tabs-hash>
            <div class="tabs__list" role="tablist" aria-label="Variants" hidden>${tab('campaign-variants', 'hex-crawl', true)}</div>
            ${panel('campaign-variants', 'hex-crawl', '<p>Travel</p>')}
          </div>`)}
      </div>`;
    document.body.appendChild(root);
  });

  afterEach(() => {
    root.remove();
    history.replaceState(null, '', location.pathname);
  });

  const shownPanels = () => [...root.querySelectorAll<HTMLElement>('[role="tabpanel"]')].filter((p) => !p.hidden).map((p) => p.id);

  it('opens a nested tab and the tab it sits in from the hash', () => {
    history.replaceState(null, '', '#chapter-2');
    initTabs(root);
    expect(shownPanels()).toEqual(['campaign-panel-chapters', 'campaign-chapters-panel-chapter-2', 'campaign-variants-panel-hex-crawl']);
    expect(root.querySelector('#campaign-tab-chapters')!.getAttribute('aria-selected')).toBe('true');
  });

  it('resolves an alias and follows a later hash change', () => {
    initTabs(root);
    expect(openTabFromHash('#travel')).toBe(true);
    expect(root.querySelector('#campaign-tab-variants')!.getAttribute('aria-selected')).toBe('true');
    history.replaceState(null, '', '#chapter-1');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(root.querySelector<HTMLElement>('#campaign-chapters-panel-chapter-1')!.hidden).toBe(false);
  });

  it('writes the chosen tab to the hash without a history entry, and choosing Chapters again shows every chapter', () => {
    initTabs(root);
    const length = history.length;
    root.querySelector<HTMLButtonElement>('#campaign-chapters-tab-chapter-2')!.click();
    expect(location.hash).toBe('#chapter-2');
    expect(history.length).toBe(length);
    root.querySelector<HTMLButtonElement>('#campaign-tab-chapters')!.click();
    expect(location.hash).toBe('#chapters');
    expect(root.querySelector<HTMLElement>('#campaign-chapters-panel-chapters')!.hidden).toBe(false);
    expect(root.querySelector<HTMLElement>('#campaign-chapters-panel-chapter-2')!.hidden).toBe(true);
  });

  it('opens the tab whose id starts an anchor inside its panel, and keeps a kept-out tab out of keys and focus', () => {
    initTabs(root);
    expect(openTabFromHash('#variants-hex-3')).toBe(true);
    expect(root.querySelector('#campaign-tab-variants')!.getAttribute('aria-selected')).toBe('true');
    expect(openTabFromHash('#nothing')).toBe(false);
    openTabFromHash('#chapters');
    const kept = root.querySelector<HTMLButtonElement>('#campaign-chapters-tab-chapters')!;
    const first = root.querySelector<HTMLButtonElement>('#campaign-chapters-tab-chapter-1')!;
    expect(kept.tabIndex).toBe(-1);
    expect(first.tabIndex).toBe(0);
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
    expect(root.querySelector('#campaign-chapters-tab-chapter-2')!.getAttribute('aria-selected')).toBe('true');
  });

  const rect = (top: number, left = 0, width = 100) => ({ top, bottom: top + 40, left, right: left + width, width, height: 40, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
  const arrive = (hash: string) => {
    history.replaceState(null, '', hash);
    window.dispatchEvent(new Event('hashchange'));
  };

  it('scrolls to the opened tab’s bar on a hash change when it is off-screen, and never on a tab click', () => {
    initTabs(root);
    const variants = root.querySelector<HTMLElement>('#campaign-variants')!;
    const top = vi.spyOn(variants, 'getBoundingClientRect').mockReturnValue(rect(-500));
    const scroll = vi.fn();
    variants.scrollIntoView = scroll;
    root.querySelector<HTMLButtonElement>('#campaign-tab-variants')!.click();
    root.querySelector<HTMLButtonElement>('#campaign-variants-tab-hex-crawl')!.click();
    expect(scroll).not.toHaveBeenCalled();
    arrive('#hex-crawl');
    expect(scroll).toHaveBeenCalledWith({ block: 'start' });
    scroll.mockClear();
    top.mockReturnValue(rect(200));
    arrive('#hex-crawl');
    expect(scroll).not.toHaveBeenCalled();
  });

  it('brings a non-sticky chapter selector back into view when choosing its pinned parent', () => {
    const primary = root.querySelector<HTMLElement>('#campaign')!;
    primary.classList.add('tabs--sticky');
    const nested = root.querySelector<HTMLElement>('#campaign-chapters > [role="tablist"]')!;
    nested.style.position = 'static';
    vi.spyOn(primary, 'getBoundingClientRect').mockReturnValue(rect(-500));
    vi.spyOn(nested, 'getBoundingClientRect').mockReturnValue(rect(-400));
    const scroll = vi.fn();
    primary.scrollIntoView = scroll;
    initTabs(root);
    primary.querySelector<HTMLButtonElement>('#campaign-tab-chapters')!.click();
    expect(scroll).toHaveBeenCalledWith({ block: 'start' });
    scroll.mockClear();
    nested.style.position = 'sticky';
    primary.querySelector<HTMLButtonElement>('#campaign-tab-chapters')!.click();
    expect(scroll).not.toHaveBeenCalled();
  });

  it('treats a malformed hash as naming no tab', () => {
    history.replaceState(null, '', '#%');
    expect(() => initTabs(root)).not.toThrow();
    expect(openTabFromHash('#%')).toBe(false);
  });

  it('scrolls the bar sideways, not the page, to the selected tab', () => {
    const list = root.querySelector<HTMLElement>('#campaign > [role="tablist"]')!;
    vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(rect(0, 0, 200));
    vi.spyOn(root.querySelector<HTMLElement>('#campaign-tab-variants')!, 'getBoundingClientRect').mockReturnValue(rect(0, 300));
    history.replaceState(null, '', '#variants');
    initTabs(root);
    expect(list.scrollLeft).toBe(200);
  });

});
