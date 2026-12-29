// @vitest-environment happy-dom
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LandingSearch from '#site/components/landing/LandingSearch.tsx';

describe('the landing search suggestions', () => {
  const root = document.createElement('div');
  const suggestions = ['One', 'Two', 'Three'];
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = false;
  const change = (reduce: boolean) => {
    reduced = reduce;
    act(() => void motion.dispatchEvent(new Event('change')));
  };
  const show = () => root.querySelector('.landing__suggestion')?.textContent?.trim();
  const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
  const mount = () => act(() => render(h(LandingSearch, { base: '/', ruleset: 'dnd-5e-2024', action: '/creature/', suggestions }), root));

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.8);
    vi.spyOn(window, 'matchMedia').mockReturnValue(motion);
    vi.spyOn(motion, 'matches', 'get').mockImplementation(() => reduced);
    reduced = false;
    document.body.append(root);
  });

  afterEach(() => {
    act(() => render(null, root));
    root.remove();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('holds the first suggestion while motion is reduced, including a change during a pending swap', () => {
    reduced = true;
    mount();
    expect(show()).toBe(suggestions[0]);
    advance(6500);
    expect(show()).toBe(suggestions[0]);
    change(false);
    expect(show()).toBe(suggestions[2]);
    advance(3000);
    change(true);
    advance(6500);
    expect(show()).toBe(suggestions[0]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('shows every name in a round, then cancels timers and ignores preference changes after teardown', () => {
    mount();
    const seen = [show()];
    advance(3500);
    seen.push(show());
    advance(3000);
    seen.push(show());
    expect(seen.sort()).toEqual([...suggestions].sort());
    act(() => render(null, root));
    change(true);
    change(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
