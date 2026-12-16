// The stat block's leaf parts (docs/site/templates.md#templates) are Preact components that
// render with no Astro runtime, so the create page can render a draft with the detail page's code.
import { readdirSync, readFileSync } from 'node:fs';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import ActionList from '#site/components/templates/parts/ActionList.tsx';
import CalloutText from '#site/components/templates/parts/CalloutText.tsx';
import Paragraph from '#site/components/templates/parts/Paragraph.tsx';
import RefList from '#site/components/templates/parts/RefList.tsx';
import RulesTextBody from '#site/components/templates/parts/RulesTextBody.tsx';
import Facts from '#site/components/shared/Facts.tsx';
import FactsCell from '#site/components/shared/FactsCell.tsx';

describe('stat block parts render without Astro', () => {
  it('renders a paragraph', () => {
    expect(renderToString(h(Paragraph, { text: 'You gain <benefits>.' }))).toBe('<p>You gain &lt;benefits>.</p>');
  });

  it('renders rules text with a run-in label and a table', () => {
    const html = renderToString(h(RulesTextBody, { label: 'Slam', text: 'Hit.\n\n| d6 | Result |\n|---|---|\n| 1 | A |' }));
    expect(html).toContain('<div class="rules-text">');
    expect(html).toContain('<em><strong>Slam.</strong></em> Hit.');
    expect(html).toContain('<table>');
  });

  it('renders action blocks under a heading at the given level', () => {
    const html = renderToString(h(ActionList, { title: 'Actions', level: 3, items: [{ name: 'Bite', body: 'It bites.' }], intro: 'Intro.' }));
    expect(html).toContain('<h3 class="statblock-heading action-list__heading">Actions</h3>');
    expect(html).toContain('Intro.');
    expect(html).toContain('<em><strong>Bite.</strong></em> It bites.');
    expect(renderToString(h(ActionList, { title: 'T', level: 4, nested: true, items: [] }))).toContain('statblock-heading--nested');
  });

  it('renders a reference list with notes', () => {
    const html = renderToString(h(RefList, { title: 'Spells', level: 3, items: [{ markdown: '*Fireball*', notes: '3 charges' }] }));
    expect(html).toContain('<li><em>Fireball</em> (3 charges)</li>');
  });

  it('renders a callout with its title', () => {
    const html = renderToString(h(CalloutText, { title: 'At higher levels', text: 'More damage.' }));
    expect(html).toContain('<p class="callout__title">At higher levels</p>');
    expect(html).toContain('More damage.');
  });

  it('renders facts as lines and as tiles', () => {
    const lines = [{ label: 'Range', value: '60 feet' }];
    expect(renderToString(h(Facts, { lines }))).toBe('<dl class="facts" data-layout="lines"><dt>Range</dt><dd>60 feet</dd></dl>');
    const tiles = renderToString(h(Facts, { lines, layout: 'tiles', type: 'spell' }, h(FactsCell, { label: 'Own', value: 'x' })));
    expect(tiles).toContain('data-layout="tiles" data-type="spell"');
    expect(tiles).toContain('<dt class="label label--sm">Own</dt><dd class="facts__value">x</dd>');
    expect(renderToString(h(Facts, {}))).toBe('');
  });

  it('keeps one Facts: no Astro copy', () => {
    const shared = readdirSync(new URL('../../site/src/components/shared/', import.meta.url));
    expect(shared.filter((f) => /^Facts(Cell)?\.astro$/.test(f))).toEqual([]);
    for (const name of ['AbilityTable', 'ActionList', 'CalloutText', 'Paragraph', 'RefList']) {
      expect(readFileSync(new URL(`../../site/src/components/templates/parts/${name}.tsx`, import.meta.url), 'utf8')).not.toContain('Astro.');
    }
  });
});
