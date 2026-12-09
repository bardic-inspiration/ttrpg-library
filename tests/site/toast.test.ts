// @vitest-environment happy-dom
// The toast (docs/site/components.md#component-reference "Toast"): a message shows in the page's one polite
// status region for 2.6 seconds, and a new message replaces the one showing and restarts the time.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { showToast, TOAST_ID, TOAST_MS, TOAST_SHOWN } from '../../site/src/lib/toast.ts';

const region = () => document.getElementById(TOAST_ID)!;

/** Toast.astro's region, as tests/site/shared-components.test.ts pins it. */
const REGION = `<div id="${TOAST_ID}" class="toast" role="status" aria-live="polite" aria-atomic="true"></div>`;

describe('showToast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = REGION;
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('shows a message for 2.6 seconds, then hides it', () => {
    expect(TOAST_MS).toBe(2600);
    showToast('Link copied');
    expect(region().textContent).toBe('Link copied');
    expect(region().classList.contains(TOAST_SHOWN)).toBe(true);
    vi.advanceTimersByTime(TOAST_MS - 1);
    expect(region().classList.contains(TOAST_SHOWN)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(region().classList.contains(TOAST_SHOWN)).toBe(false);
  });

  it('replaces the message showing, and shows the new one for its full time', () => {
    showToast('Added Aboleth to your collection');
    vi.advanceTimersByTime(2000);
    showToast('Removed Aboleth');
    expect(region().textContent).toBe('Removed Aboleth');
    vi.advanceTimersByTime(TOAST_MS - 1);
    expect(region().classList.contains(TOAST_SHOWN)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(region().classList.contains(TOAST_SHOWN)).toBe(false);
  });

  it('does nothing on a page without a toast region', () => {
    document.body.innerHTML = '';
    expect(() => showToast('Link copied')).not.toThrow();
  });
});
