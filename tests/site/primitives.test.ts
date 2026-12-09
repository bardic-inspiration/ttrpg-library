// @vitest-environment happy-dom
// Interactive behavior for layout primitives (Slider, Tabs) and range/tab helpers.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Slider from '../../site/src/components/shared/Slider.tsx';
import { inRangeInput } from '../../site/src/lib/detail-set.ts';
import { initTabs, nextTabIndex } from '../../site/src/lib/tabs.ts';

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