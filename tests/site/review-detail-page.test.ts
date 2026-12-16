// The detail page's reviews markup (docs/site/reviews.md#on-the-detail-page): the static heading, the island's
// slot, and the margin entry exist for homebrew entries only.
import { describe, expect, it } from 'vitest';
import EntryDetail from '#site/components/detail/EntryDetail.astro';
import { entryNames, loadEntries, sampleEntries } from '#site/lib/data/library.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { isReviewable } from '#site/lib/reviews/rules.ts';
import { createContainer } from '#tests/support/container.ts';

describe('detail page markup', () => {
  const rules = loadRules();
  const all = loadEntries(rules);
  const names = entryNames(all, rules);
  const built = sampleEntries(all);
  const render = async (loaded: (typeof built)[number], withSlot: boolean) => {
    const container = await createContainer();
    return container.renderToString(EntryDetail, {
      props: { loaded, names, paths: new Map(), targets: new Map(), similar: [], reviewable: withSlot },
      slots: withSlot ? { reviews: '<div id="reviews-island"></div>' } : {},
    });
  };

  it('has a Reviews heading, section, and margin entry only for reviewable entries', async () => {
    const homebrew = built.find((l) => isReviewable(l.entry) && l.entry.type === 'spell')!;
    const official = built.find((l) => !isReviewable(l.entry) && l.entry.type === 'spell')!;
    const withReviews = await render(homebrew, true);
    expect(withReviews).toContain('id="reviews"');
    expect(withReviews).toContain('reviews-island');
    const inPage = async (loaded: (typeof built)[number], withSlot: boolean) => (await render(loaded, withSlot)).includes('id="on-this-page-heading"');
    let withToc: (typeof built)[number] | undefined;
    for (const l of built.filter((x) => isReviewable(x.entry)).slice(0, 60)) {
      if (await inPage(l, false)) {
        withToc = l;
        break;
      }
    }
    expect(withToc).toBeDefined();
    expect(await render(withToc!, true)).toMatch(/href="#reviews"/);
    expect(await render(withToc!, false)).not.toMatch(/href="#reviews"/);
    const without = await render(official, false);
    expect(without).not.toContain('id="reviews"');
    expect(without).not.toMatch(/href="#reviews"/);
  });
});
