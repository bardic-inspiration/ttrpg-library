// @vitest-environment happy-dom
// The contents drawer (docs/site.md#the-frame): below 56rem, the top bar's menu button opens the
// sidebar over the page; Escape, the scrim, and following a link close it, returning focus to the
// button, and the page behind it is inert while it's open.
import { beforeEach, describe, expect, it } from 'vitest';
import { initDrawer } from '../../site/src/lib/shell/drawer.ts';

const PAGE = `
  <div class="shell">
    <nav id="contents"><a href="/a/">Library home</a><a href="/b/" aria-current="page">Creatures</a></nav>
    <div class="shell__scrim" hidden></div>
    <div class="shell__main">
      <header class="top-bar"><button type="button" class="top-bar__menu" aria-controls="contents" aria-expanded="false" hidden>Contents</button></header>
      <main></main>
    </div>
  </div>`;

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

describe('the contents drawer', () => {
  beforeEach(() => {
    document.body.innerHTML = PAGE;
    delete document.documentElement.dataset.drawer;
  });

  it('shows the menu button and marks the page once it runs; it does nothing on a page without the frame', () => {
    initDrawer(document);
    expect($('.top-bar__menu').hidden).toBe(false);
    expect(document.documentElement.dataset.drawer).toBe('');
    document.body.innerHTML = '<main></main>';
    expect(initDrawer(document)).toBeUndefined();
  });

  it('opens from the menu button, moving focus to the current link and making the page inert', () => {
    initDrawer(document);
    $('.top-bar__menu').click();
    expect($('#contents').hasAttribute('data-open')).toBe(true);
    expect($('.top-bar__menu').getAttribute('aria-expanded')).toBe('true');
    expect($('.shell__scrim').hidden).toBe(false);
    expect($('.shell__main').inert).toBe(true);
    expect(document.activeElement?.textContent).toBe('Creatures');
  });

  it.each([
    ['Escape', () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))],
    ['the scrim', () => $('.shell__scrim').click()],
    ['the menu button', () => $('.top-bar__menu').click()],
    ['following a link', () => $('#contents a').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))],
  ])('closes on %s and returns focus to the menu button', (_, act) => {
    initDrawer(document);
    $('.top-bar__menu').click();
    act();
    expect($('#contents').hasAttribute('data-open')).toBe(false);
    expect($('.top-bar__menu').getAttribute('aria-expanded')).toBe('false');
    expect($('.shell__scrim').hidden).toBe(true);
    expect($('.shell__main').inert).toBe(false);
    expect(document.activeElement).toBe($('.top-bar__menu'));
  });
});
