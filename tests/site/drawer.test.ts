// @vitest-environment happy-dom
// The contents drawer below the frame's breakpoint (docs/site.md#the-frame): the menu button opens
// the sidebar over the page with a scrim, moving focus into it; Escape, the scrim, and following a
// link close it, Escape and the scrim returning focus to the button. The main column is inert
// while it's open. Without the script, the button stays hidden.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initDrawer } from '../../site/src/lib/drawer.ts';

let undo: () => void;
const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const button = () => $<HTMLButtonElement>('.site-header__menu');
const contents = () => $('#contents');
const scrim = () => $('.shell__scrim');
const main = () => $('.shell__main');
const open = () => contents().hasAttribute('data-open');

beforeEach(() => {
  document.body.innerHTML = `
    <div class="shell">
      <nav id="contents" class="contents"><a href="/dnd-5e-2024/">Library home</a><a href="/dnd-5e-2024/spell/">Spells</a></nav>
      <div class="shell__scrim" hidden></div>
      <div class="shell__main">
        <header class="site-header"><button class="site-header__menu" type="button" aria-controls="contents" aria-expanded="false" hidden>Contents</button></header>
        <main>Page</main>
      </div>
    </div>`;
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
    expect(scrim().hidden).toBe(true);
  });

  it('opens on the button, with the scrim, moving focus into it and making the main column inert', () => {
    button().click();
    expect(open()).toBe(true);
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(scrim().hidden).toBe(false);
    expect(main().inert).toBe(true);
    expect(document.activeElement?.textContent).toBe('Library home');
  });

  it('closes on Escape and returns focus to the button', () => {
    button().click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(open()).toBe(false);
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
});
