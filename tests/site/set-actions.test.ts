// @vitest-environment happy-dom
// Collection actions stay mutually exclusive while an exporter is waiting, including Clear.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SetActions from '#site/components/export/SetActions.tsx';
import { modules } from '#site/exporters/index.ts';
import { collectionTarget } from '#site/lib/collection/selection.ts';

const target = collectionTarget(['dnd-5e-2024/creature/lich']);
const root = document.createElement('div');

afterEach(() => render(null, root));

describe('export feedback', () => {
  it('identifies the running format, disables all actions, and stays quiet on success', async () => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    const choices = [{ ...modules.print!, run: () => pending }, modules.json!];
    await act(() => render(h(SetActions, { target, choices, base: '/' }), root));
    const controls = [...root.querySelectorAll('button')];
    expect(controls).toHaveLength(choices.length + 1);
    await act(async () => controls[0]!.click());
    expect(controls.every((button) => button.disabled)).toBe(true);
    expect(controls.filter((button) => button.getAttribute('aria-busy') === 'true')).toEqual([controls[0]]);
    await act(async () => finish());
    await vi.waitFor(() => expect(controls.every((button) => !button.disabled && !button.hasAttribute('aria-busy'))).toBe(true));
    expect(root.querySelector('[role="status"]')?.textContent).toBe('');
  });
});
