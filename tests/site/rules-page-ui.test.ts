// Rules page client interactivity (docs/site.md#rules-pages): Find filtering over sections and
// contents items, Copy link toast confirmation, and current-section highlighting.
import { describe, expect, it, vi } from 'vitest';
import { Window } from 'happy-dom';
import { copySectionLink, filterRulesSections, markCurrentSection } from '../../site/src/lib/rules-page.ts';

function dom(html: string) {
  const win = new Window();
  win.document.body.innerHTML = html;
  return win.document.body as unknown as HTMLElement;
}

describe('filterRulesSections', () => {
  it('hides sections and contents items whose titles do not match, ignoring case and accents', () => {
    const root = dom(`
      <aside class="rules-toc">
        <ul class="rules-toc__list">
          <li data-rules-toc-item data-rules-title="Grappled"><a href="#condition-grappled">Grappled</a></li>
          <li data-rules-toc-item data-rules-title="Blinded"><a href="#condition-blinded">Blinded</a></li>
          <li data-rules-toc-item data-rules-title="Naïve Term"><a href="#glossary-naive">Naïve Term</a></li>
        </ul>
      </aside>
      <article class="rules-page">
        <section id="condition-grappled" data-rules-section data-rules-title="Grappled"></section>
        <section id="condition-blinded" data-rules-section data-rules-title="Blinded"></section>
        <section id="glossary-naive" data-rules-section data-rules-title="Naïve Term"></section>
      </article>
    `);

    filterRulesSections(root, 'grap');
    expect(root.querySelector<HTMLElement>('[data-rules-toc-item][data-rules-title="Grappled"]')!.hidden).toBe(false);
    expect(root.querySelector<HTMLElement>('[data-rules-toc-item][data-rules-title="Blinded"]')!.hidden).toBe(true);
    expect(root.querySelector<HTMLElement>('#condition-grappled')!.hidden).toBe(false);
    expect(root.querySelector<HTMLElement>('#condition-blinded')!.hidden).toBe(true);

    filterRulesSections(root, 'NAIVE');
    expect(root.querySelector<HTMLElement>('#glossary-naive')!.hidden).toBe(false);
    expect(root.querySelector<HTMLElement>('#condition-grappled')!.hidden).toBe(true);

    filterRulesSections(root, '');
    expect(root.querySelector<HTMLElement>('#condition-blinded')!.hidden).toBe(false);
  });
});

describe('copySectionLink', () => {
  it('copies the section URL and shows "Link to <title> copied" in the toast', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const toast = vi.fn();
    const ok = await copySectionLink('condition-grappled', 'Grappled', 'https://example.test/dnd-5e-2024/rules/conditions/', { writeText }, toast);
    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledWith('https://example.test/dnd-5e-2024/rules/conditions/#condition-grappled');
    expect(toast).toHaveBeenCalledWith('Link to Grappled copied');
  });
});

describe('markCurrentSection', () => {
  it('sets aria-current="location" on the matching contents link and clears others', () => {
    const root = dom(`
      <ul class="rules-toc__list">
        <li><a href="#condition-blinded" aria-current="location">Blinded</a></li>
        <li><a href="#condition-grappled">Grappled</a></li>
      </ul>
    `);
    markCurrentSection(root, 'condition-grappled');
    expect(root.querySelector('a[href="#condition-blinded"]')!.getAttribute('aria-current')).toBeNull();
    expect(root.querySelector('a[href="#condition-grappled"]')!.getAttribute('aria-current')).toBe('location');
  });
});
