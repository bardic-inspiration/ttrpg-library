// @vitest-environment happy-dom
// The contents drawer below the frame's breakpoint (docs/site/shell.md#the-frame): the menu button opens
// the sidebar over the page with a scrim, moving focus into it; Escape, the scrim, and following a
// link close it, Escape and the scrim returning focus to the button. The main column is inert
// while it's open. Without the script, the button stays hidden.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initDrawer } from '#site/lib/shell/drawer.ts';

let undo: () => void;
const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const button = () => $<HTMLButtonElement>('.site-header__menu');
const contents = () => $('#contents');
const scrim = () => $('.shell__scrim');
const main = () => $('.shell__main');
const open = () => contents().hasAttribute('data-open');
const closing = () => contents().hasAttribute('data-closing');

beforeEach(() => {
  document.body.innerHTML = `
    <a class="skip-link" href="#main">Skip to content</a>
    <div class="shell">
      <nav id="contents" class="contents"><a href="/dnd-5e-2024/">Library home</a><a href="/dnd-5e-2024/spell/">Spells</a></nav>
      <div class="shell__scrim" hidden></div>
      <div class="shell__main">
        <header class="site-header"><button class="site-header__menu" type="button" aria-controls="contents" aria-expanded="false" hidden>Contents</button></header>
        <main>Page</main>
      </div>
    </div>`;
  button().getClientRects = () => ({ length: 1 }) as DOMRectList;
  undo = initDrawer({ shell: $('.shell'), button: button(), contents: contents(), scrim: scrim(), main: main() });
});
afterEach(() => {
  undo();
  document.body.innerHTML = '';
});

describe('the contents drawer', () => {
  it('shows the menu button and makes the sidebar a closed drawer once the script runs', () => {
    expect(button().hidden).toBe(false);
    expect($('.shell').hasAttribute('data-drawer')).toBe(true);
    expect(open()).toBe(false);
    expect(closing()).toBe(false);
    expect(scrim().hidden).toBe(true);
  });

  it('takes the skip link out of the tab order while its destination is inert', () => {
    button().click();
    expect($('.skip-link').inert).toBe(true);
    scrim().click();
    expect($('.skip-link').inert).toBe(false);
  });

  it('opens on the button, with the scrim, moving focus into it and making the main column inert', () => {
    button().click();
    expect(open()).toBe(true);
    expect(closing()).toBe(false);
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(scrim().hidden).toBe(false);
    expect(main().inert).toBe(true);
    expect(document.activeElement?.textContent).toBe('Library home');
  });

  it('closes from inside the drawer and returns focus to its trigger', () => {
    const close = document.createElement('button');
    close.className = 'contents__close';
    contents().append(close);
    button().click();
    close.focus();
    close.click();
    expect(open()).toBe(false);
    expect(main().inert).toBe(false);
    expect(document.activeElement).toBe(button());
  });

  it('reveals the current page in the desktop sidebar without moving the article', () => {
    undo();
    const active = contents().querySelectorAll('a')[1]!;
    active.setAttribute('aria-current', 'page');
    button().getClientRects = () => ({ length: 0 }) as DOMRectList;
    contents().getBoundingClientRect = () => new DOMRect(0, 0, 264, 800);
    active.getBoundingClientRect = () => new DOMRect(0, 950, 220, 50);
    undo = initDrawer({ shell: $('.shell'), button: button(), contents: contents(), scrim: scrim(), main: main() });
    expect(contents().scrollTop).toBe(200);
    expect(window.scrollY).toBe(0);
  });

  it('hands focus to the menu when narrowing hides the focused sidebar link', () => {
    button().getClientRects = () => ({ length: 0 }) as DOMRectList;
    window.dispatchEvent(new Event('resize'));
    contents().querySelector('a')!.focus();
    button().getClientRects = () => ({ length: 1 }) as DOMRectList;
    window.dispatchEvent(new Event('resize'));
    expect(document.activeElement).toBe(button());
  });

  it('closes on Escape and returns focus to the button', () => {
    button().click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(open()).toBe(false);
    expect(closing()).toBe(true);
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(scrim().hidden).toBe(true);
    expect(main().inert).toBe(false);
    expect(document.activeElement).toBe(button());
  });

  it('closes on the scrim and returns focus to the button', () => {
    button().click();
    scrim().click();
    expect(open()).toBe(false);
    expect(document.activeElement).toBe(button());
  });

  it('closes when a link in it is followed', () => {
    button().click();
    const link = [...contents().querySelectorAll('a')].find((a) => a.textContent === 'Spells')!;
    link.addEventListener('click', (event) => event.preventDefault());
    link.click();
    expect(open()).toBe(false);
    expect(main().inert).toBe(false);
  });

  it('closes on the button again, and leaves Escape alone while closed', () => {
    button().click();
    button().click();
    expect(open()).toBe(false);
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(false);
  });

  // #599: the drawer must not flash open and slide shut when a page loads or widens past the breakpoint.
  it('animates closing only after being opened, clears data-closing on transitionend or reopen, and skips it when widening past the breakpoint', () => {
    button().click();
    expect(closing()).toBe(false);
    button().click();
    expect(closing()).toBe(true);
    // A transition ending on a link inside the drawer bubbles up but doesn't end the slide.
    contents().querySelector('a')!.dispatchEvent(new Event('transitionend', { bubbles: true }));
    expect(closing()).toBe(true);
    contents().dispatchEvent(new Event('transitionend'));
    expect(closing()).toBe(false);

    // Reopening mid-close cancels the closing state.
    button().click();
    button().click();
    expect(closing()).toBe(true);
    button().click();
    expect(open()).toBe(true);
    expect(closing()).toBe(false);

    // Widening past the breakpoint closes without triggering the slide-out transition.
    button().getClientRects = () => ({ length: 0 }) as DOMRectList;
    window.dispatchEvent(new Event('resize'));
    expect(open()).toBe(false);
    expect(closing()).toBe(false);
  });

  it('places the sidebar after the main column before JS runs, and applies the closing transition only while closing', () => {
    const components = readFileSync(join(import.meta.dirname, '../../site/src/styles/tokens/components.css'), 'utf8');
    const layout = readFileSync(join(import.meta.dirname, '../../site/src/styles/layout.css'), 'utf8');
    const mainOrder = Number(layout.match(/\.shell__main\s*\{[^}]*order:\s*(\d+)/)?.[1]);
    const contentsOrder = Number(components.match(/--contents-order:\s*(\d+);/)?.[1]);
    expect(contentsOrder).toBeGreaterThan(mainOrder);

    const drawerBlock = layout.match(/\.shell\[data-drawer\] \.contents\s*\{([\s\S]*?)\n {2}\}/)?.[1] ?? '';
    const basePart = drawerBlock.split('&[')[0] ?? '';
    expect(basePart).not.toContain('transition:');
    expect(drawerBlock).toMatch(/&\[data-closing\]\s*\{[^}]*transition:/);
  });
});
