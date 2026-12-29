// Rules page client interactivity (docs/site/rules.md#rules-pages): Find filtering over sections and
// contents items, Copy link toast confirmation, and current-section highlighting.
import { describe, expect, it, vi } from 'vitest';
import { Window } from 'happy-dom';
import { copyHref, copyLink } from '#site/lib/shared/copy-link.ts';
import { filterRulesSections, initExtensionSearch, markCurrentSection } from '#site/lib/rules/page.ts';

function dom(html: string) {
  const win = new Window();
  win.document.body.innerHTML = html;
  return win.document.body as unknown as HTMLElement;
}

describe('filterRulesSections', () => {
  it('hides sections and contents items whose titles do not match, ignoring case and accents', () => {
    const root = dom(`
      <aside class="rules-toc">
        <ul class="page-contents--rail">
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

describe('copyLink on a section', () => {
  it('copies the section URL and shows "Link to <title> copied" in the toast', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const toast = vi.fn();
    const ok = await copyLink(
      copyHref('condition-grappled', { href: '', origin: 'https://example.test', pathname: '/dnd-5e-2024/rules/conditions/' }),
      'Grappled',
      { writeText },
      toast,
    );
    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledWith('https://example.test/dnd-5e-2024/rules/conditions/#condition-grappled');
    expect(toast).toHaveBeenCalledWith('Link to Grappled copied');
  });
});

describe('markCurrentSection', () => {
  it('sets aria-current="location" on the matching contents link and clears others', () => {
    const root = dom(`
      <ul class="page-contents--rail">
        <li><a href="#condition-blinded" aria-current="location">Blinded</a></li>
        <li><a href="#condition-grappled">Grappled</a></li>
      </ul>
    `);
    markCurrentSection(root, 'condition-grappled');
    expect(root.querySelector('a[href="#condition-blinded"]')!.getAttribute('aria-current')).toBeNull();
    expect(root.querySelector('a[href="#condition-grappled"]')!.getAttribute('aria-current')).toBe('location');
  });
});

describe('extension search', () => {
  it('offers recovery for a failed search and restores focus to the cleared field', () => {
    const root = dom(`
      <input type="search">
      <ul><li data-search="cafe">Café</li><li data-search="tower">Tower</li></ul>
      <div data-empty hidden><p role="status"></p><button>Clear</button></div>
    `);
    initExtensionSearch(root);
    const input = root.querySelector('input')!;
    const empty = root.querySelector<HTMLElement>('[data-empty]')!;
    const visible = () => [...root.querySelectorAll('li:not([hidden])')].map((el) => el.textContent);
    const search = (value: string) => {
      input.value = value;
      input.dispatchEvent(new (root.ownerDocument.defaultView!.Event)('input'));
    };
    search('cÁfe');
    expect(visible()).toEqual(['Café']);
    expect(empty.hidden).toBe(true);
    search('unmatched');
    expect(visible()).toEqual([]);
    expect(empty.hidden).toBe(false);
    expect(empty.querySelector('p')!.textContent).toContain('unmatched');
    empty.querySelector('button')!.click();
    expect(input.value).toBe('');
    expect(root.ownerDocument.activeElement).toBe(input);
    expect(empty.hidden).toBe(true);
    expect(visible()).toEqual(['Café', 'Tower']);
  });
});
