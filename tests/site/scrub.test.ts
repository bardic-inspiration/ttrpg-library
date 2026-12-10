// @vitest-environment happy-dom
// Vertical scrubbing of a whole-number field: the helper's steps and the field's pointer handling.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NumberField from '../../site/src/components/shared/NumberField.tsx';
import { pixelsPerStep, startScrub } from '../../site/src/lib/scrub.ts';

/** Drags from `from` by `dy` per event (negative is up), `count` events 16ms apart; returns the value after each. */
const drag = (scrub: ReturnType<typeof startScrub>, from: number, dy: number, count: number, keys = {}) => {
  const seen: number[] = [];
  for (let i = 1; i <= count; i++) seen.push(scrub.move(from + dy * i, i * 16, keys));
  return seen;
};

describe('scrub steps', () => {
  it('scales pixels per step to the range, within limits', () => {
    expect(pixelsPerStep(9)).toBeCloseTo(22.2, 1);
    expect(pixelsPerStep(19)).toBeCloseTo(10.5, 1);
    expect(pixelsPerStep(49)).toBe(10);
  });

  it('raises the value dragging up and lowers it dragging down, held to the range', () => {
    expect(drag(startScrub(1, 20, 5, 500, 0), 500, -12, 10).at(-1)).toBeGreaterThan(5);
    expect(drag(startScrub(1, 20, 5, 500, 0), 500, 12, 10).at(-1)).toBeLessThan(5);
    expect(drag(startScrub(1, 20, 5, 500, 0), 500, -40, 60).at(-1)).toBe(20);
    expect(drag(startScrub(1, 20, 5, 500, 0), 500, 40, 60).at(-1)).toBe(1);
  });

  it('moves at a quarter the rate with fine, and faster with coarse, on a short range', () => {
    const normal = drag(startScrub(1, 50, 25, 500, 0), 500, -10, 3).at(-1)!;
    const fine = drag(startScrub(1, 50, 25, 500, 0), 500, -10, 3, { fine: true }).at(-1)!;
    const coarse = drag(startScrub(1, 50, 25, 500, 0), 500, -10, 3, { coarse: true }).at(-1)!;
    expect(fine - 25).toBeLessThan(normal - 25);
    expect(coarse - 25).toBeGreaterThan(normal - 25);
  });

  it('grows the step with the length of a stroke on a wide range', () => {
    const seen = drag(startScrub(0, 10000, 0, 800, 0), 800, -10, 40);
    const steps = seen.map((v, i) => v - (seen[i - 1] ?? 0)).filter(Boolean);
    expect(steps.slice(0, 3)).toEqual([1, 1, 1]);
    expect(steps).toEqual(expect.arrayContaining([1, 10, 100]));
    expect(Math.max(...steps)).toBe(100);
    expect(steps.indexOf(100)).toBeGreaterThan(steps.indexOf(10));
  });

  it('holds steps of 1 on a wide range with fine', () => {
    const seen = drag(startScrub(0, 10000, 0, 800, 0), 800, -10, 80, { fine: true });
    expect(seen.at(-1)).toBe(80);
  });

  it('slows a fall by the value, reaching 1000 and then stepping by at most 100', () => {
    const seen = drag(startScrub(0, 10000, 6000, 100, 0), 100, 10, 120);
    const at = seen.indexOf(1000);
    expect(at).toBeGreaterThan(0);
    const after = seen.slice(at);
    expect(after.every((v, i) => (after[i - 1] ?? v) - v <= 100)).toBe(true);
    expect(seen.at(-1)).toBeLessThan(1000);
  });

  it('starts the step at 1 again after reversing', () => {
    const scrub = startScrub(0, 10000, 5000, 500, 0);
    const down = drag(scrub, 500, 10, 60).at(-1)!;
    expect(500 + 10 * 60).toBe(1100);
    expect(scrub.move(1100 - 10, 2000)).toBe(down + 1);
    expect(scrub.move(1100 - 20, 2016)).toBe(down + 2);
  });
});

describe('NumberField scrubbing', () => {
  let root: HTMLElement;
  afterEach(() => {
    act(() => render(null, root));
    root.remove();
  });

  const mount = (value: number, max = 20) => {
    root = document.createElement('div');
    document.body.appendChild(root);
    const onChange = vi.fn();
    act(() => render(h(NumberField, { id: 'n', label: 'Level', value, min: 1, max, onChange }), root));
    return { onChange, field: root.querySelector('.number-field') as HTMLElement, input: root.querySelector('input') as HTMLInputElement };
  };
  const pointer = (type: string, y: number, init: Record<string, unknown> = {}) => new MouseEvent(type, { clientY: y, bubbles: true, button: 0, ...init });

  it('reports no change for a press that does not move', () => {
    const { onChange, field } = mount(5);
    act(() => {
      field.dispatchEvent(pointer('pointerdown', 100));
      field.dispatchEvent(pointer('pointermove', 101));
      field.dispatchEvent(pointer('pointerup', 101));
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('reports each new value while dragging, from the label or the box', () => {
    const { onChange, input, field } = mount(5);
    act(() => {
      input.dispatchEvent(pointer('pointerdown', 200));
      for (let y = 190; y >= 100; y -= 10) field.dispatchEvent(pointer('pointermove', y));
      field.dispatchEvent(pointer('pointerup', 100));
    });
    const values = onChange.mock.calls.map(([v]) => v as number);
    expect(values.length).toBeGreaterThan(0);
    expect(values.every((v, i) => v > (values[i - 1] ?? 5))).toBe(true);
    expect(field.hasAttribute('data-scrubbing')).toBe(false);
  });

  it('ignores a drag that begins with a secondary button', () => {
    const { onChange, field } = mount(5);
    act(() => {
      field.dispatchEvent(pointer('pointerdown', 200, { button: 2 }));
      field.dispatchEvent(pointer('pointermove', 100));
    });
    expect(onChange).not.toHaveBeenCalled();
  });
});
