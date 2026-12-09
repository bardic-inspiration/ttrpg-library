// @vitest-environment happy-dom
// Copy link (docs/site/components.md#component-reference "CopyLinkButton"): a button in static markup and a
// button in an island reach the one helper, so they copy the same URL and show the same toast.
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CopyLinkButton from '../../site/src/components/shared/CopyLinkButton.tsx';
import { copyHref, initCopyLinks } from '../../site/src/lib/copy-link.ts';

const toast = vi.hoisted(() => vi.fn());
vi.mock('../../site/src/lib/toast.ts', () => ({ showToast: toast }));

const writeText = vi.fn().mockResolvedValue(undefined);
vi.stubGlobal('navigator', { clipboard: { writeText } });

afterEach(() => {
  toast.mockClear();
  writeText.mockClear();
});

const here = { href: 'https://example.test/rules/conditions/', origin: 'https://example.test', pathname: '/rules/conditions/' };

describe('copyHref', () => {
  it('reads a section id as a link into this page, an href as itself, and no target as this page', () => {
    expect(copyHref('condition-grappled', here)).toBe('https://example.test/rules/conditions/#condition-grappled');
    expect(copyHref('https://example.test/a/#b', here)).toBe('https://example.test/a/#b');
    expect(copyHref('/a/', here)).toBe('/a/');
    expect(copyHref(undefined, here)).toBe('https://example.test/rules/conditions/');
  });
});

describe('the copy-link entry points', () => {
  it('copy through the one helper: a delegated static button and an island button show the same toast', async () => {
    document.body.innerHTML = renderToString(h(CopyLinkButton, { target: 'condition-grappled', title: 'Grappled' }));
    const button = document.body.querySelector<HTMLButtonElement>('[data-copy-id="condition-grappled"]')!;
    expect(button.getAttribute('data-copy-title')).toBe('Grappled');

    initCopyLinks(document.body);
    button.click();
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith('Link to Grappled copied'));
    const delegated = writeText.mock.calls[0]![0] as string;
    expect(delegated.endsWith('#condition-grappled')).toBe(true);

    toast.mockClear();
    writeText.mockClear();
    const island = CopyLinkButton({ target: 'condition-grappled', title: 'Grappled' });
    const onClick = (island as { props: { onClick: (event: Event) => void } }).props.onClick;
    const event = new Event('click', { cancelable: true });
    onClick(event);
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith('Link to Grappled copied'));
    expect(writeText.mock.calls[0]![0]).toBe(delegated);
    // The island has handled the click, so the delegated listener leaves it alone.
    expect(event.defaultPrevented).toBe(true);
  });

  it('confirms a page link with "Link copied"', async () => {
    const island = CopyLinkButton({ variant: 'labeled' });
    (island as { props: { onClick: (event: Event) => void } }).props.onClick(new Event('click'));
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith('Link copied'));
  });
});
