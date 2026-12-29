// @vitest-environment happy-dom
// The rating input (docs/site/components.md#component-reference "Rating input"): click and arrow keys set the value.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { describe, expect, it } from 'vitest';
import RatingInput from '#site/components/shared/RatingInput.tsx';

async function mount(value: number) {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const seen: number[] = [];
  await act(() => render(h(RatingInput, { value, onChange: (v: number) => seen.push(v), label: 'Your rating' }), root));
  return { root, seen, buttons: () => [...root.querySelectorAll('button')] };
}

describe('the rating input', () => {
  it('previews a pointer choice while preserving the selected star and keyboard position', async () => {
    const { root, seen, buttons } = await mount(2);
    const preview = (i: number) => act(() => {
      buttons()[i]!.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    });
    await preview(3);
    expect(root.querySelectorAll('[data-filled]')).toHaveLength(4);
    expect(buttons().filter((b) => b.tabIndex === 0)).toEqual([buttons()[1]]);
    expect(buttons().filter((b) => b.getAttribute('aria-pressed') === 'true')).toEqual([buttons()[1]]);
    await preview(0);
    expect(root.querySelectorAll('[data-filled]')).toHaveLength(1);
    await act(() => {
      root.querySelector('[role=group]')!.dispatchEvent(new PointerEvent('pointerleave'));
    });
    expect(root.querySelectorAll('[data-filled]')).toHaveLength(2);
    expect(seen).toEqual([]);
  });

  it('sets the value by click', async () => {
    const { seen, buttons } = await mount(0);
    await act(() => buttons()[3]!.click());
    expect(seen).toEqual([4]);
  });

  it('moves the value by arrow keys, within one to five', async () => {
    const { seen, buttons } = await mount(3);
    const press = (key: string, i: number) => act(() => { buttons()[i]!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); });
    await press('ArrowRight', 2);
    await press('ArrowLeft', 2);
    await press('ArrowRight', 4);
    await press('ArrowLeft', 0);
    expect(seen).toEqual([4, 2, 5, 1]);
  });

  it('presses exactly the selected button', async () => {
    const { buttons } = await mount(2);
    expect(buttons().map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false', 'false', 'false']);
  });
});
