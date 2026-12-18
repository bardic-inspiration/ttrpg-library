// The site base and the next build (docs/workflow.md#deploy): the base follows SITE_BASE and defaults to
// production's, and the next build's pages carry the notice and noindex while production's don't.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isNext, NEXT_BASE, PRODUCTION_BASE, productionPath, siteBase } from '#lib/site.ts';
import { checkNextLink } from '#site/lib/shell/next-notice.ts';
import { createContainer } from '#tests/support/container.ts';

describe('siteBase', () => {
  it('is / when SITE_BASE is unset or empty', () => {
    expect(siteBase({})).toBe('/');
    expect(siteBase({ SITE_BASE: '' })).toBe('/');
    expect(PRODUCTION_BASE).toBe('/');
  });

  it('follows SITE_BASE', () => {
    expect(siteBase({ SITE_BASE: '/next/' })).toBe('/next/');
    expect(NEXT_BASE).toBe('/next/');
  });

  it('rejects a base without its leading and trailing slashes', () => {
    expect(() => siteBase({ SITE_BASE: 'next/' })).toThrow('SITE_BASE');
    expect(() => siteBase({ SITE_BASE: '/next' })).toThrow('SITE_BASE');
  });
});

describe('isNext and productionPath', () => {
  it('a build at any base but production’s is the next build', () => {
    expect(isNext(PRODUCTION_BASE)).toBe(false);
    expect(isNext(NEXT_BASE)).toBe(true);
  });

  it('maps a next-build path to the same path on production, and anything else to its Library', () => {
    expect(productionPath('/next/dnd-5e-2024/creature/lich/', NEXT_BASE)).toBe('/dnd-5e-2024/creature/lich/');
    expect(productionPath('/next/', NEXT_BASE)).toBe('/');
    expect(productionPath('/elsewhere/', NEXT_BASE)).toBe('/');
  });
});

describe('checkNextLink', () => {
  /** Checks a stand-in link, with production answering `ok`, or failing to answer when undefined. */
  async function check(ok: boolean | undefined) {
    const link = {
      href: 'https://library5e.com/new/',
      textContent: 'See this page on the released site',
      dataset: { fallbackHref: '/', fallbackText: 'Go to the released site’s Library' },
    };
    const fetch = vi.fn(async () => (ok === undefined ? Promise.reject(new Error('offline')) : ({ ok } as Response)));
    await checkNextLink(link as unknown as HTMLAnchorElement, fetch);
    expect(fetch).toHaveBeenCalledWith('https://library5e.com/new/');
    return { href: link.href, text: link.textContent };
  }

  it('points the link at production’s Library when production lacks the page', async () => {
    expect(await check(false)).toEqual({ href: '/', text: 'Go to the released site’s Library' });
  });

  it('keeps the link when production has the page, or doesn’t answer', async () => {
    const kept = { href: 'https://library5e.com/new/', text: 'See this page on the released site' };
    expect(await check(true)).toEqual(kept);
    expect(await check(undefined)).toEqual(kept);
  });
});

/** Renders the Base layout at `path`, from a fresh module graph built with SITE_BASE as given. */
async function renderBase(base: string | undefined, path: string): Promise<string> {
  vi.resetModules();
  if (base === undefined) vi.stubEnv('SITE_BASE', '');
  else vi.stubEnv('SITE_BASE', base);
  const { default: Base } = await import('#site/layouts/Base.astro');
  const container = await createContainer();
  return container.renderToString(Base, { props: { title: 'Test' }, request: new Request(`https://library5e.com${path}`) });
}

describe('Base layout in each build', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('a next-build page carries the notice, linking to the same path on production, and noindex', async () => {
    const html = await renderBase(NEXT_BASE, '/next/about/');
    expect(html).toContain('<meta name="robots" content="noindex">');
    const notice = html.slice(html.indexOf('<aside class="next-notice'), html.indexOf('</aside>'));
    expect(notice).toContain('preview of the next version');
    expect(notice).toMatch(/<a href="\/about\/"[^>]*data-next-link/);
    expect(notice).toContain('data-fallback-href="/"');
    expect(html.indexOf('next-notice')).toBeLessThan(html.indexOf('<header'));
  });

  it('a production page has neither', async () => {
    const html = await renderBase(undefined, '/about/');
    expect(html).not.toContain('next-notice');
    expect(html).not.toContain('noindex');
  });
});
