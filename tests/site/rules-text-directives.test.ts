import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import RulesText from '#site/components/templates/parts/RulesText.astro';
import { loadRegistry } from '#lib/directives/registry.ts';
import { createContainer } from '#tests/support/container.ts';

const screen = { names: new Map(), ruleset: 'dnd-5e-2024' };
const print = { ...screen, plain: true };
const render = async (text: string, props: Record<string, unknown>) =>
  (await (await createContainer()).renderToString(RulesText, { props: { text, ...props } })).replace(/ data-astro-cid-\w+/g, '');

const guide = 'Intro line.\n\n- First\n- Second\n\nOutro line.';

describe('RulesText directives and the list default (docs/content-model.md#directives)', () => {
  it('shows a two-item list on a dot timeline on screen, keeping the text around it', async () => {
    const html = await render(guide, { refs: screen, directives: true, lists: true });
    expect(html).toContain('feature-timeline');
    expect(html).not.toContain('<ul>');
    expect(html).toContain('Intro line.');
    expect(html).toContain('Outro line.');
    expect(html.match(/class="feature-timeline__item[ "]/g)).toHaveLength(2);
  });

  it('keeps the list as a list in print and capture', async () => {
    const html = await render(guide, { refs: print, directives: true, lists: true });
    expect(html).toContain('<ul>');
    expect(html).not.toContain('feature-timeline');
  });

  it('leaves a one-item list, a list-free guide, and a part without the list default as they are', async () => {
    const one = 'Intro.\n\n- Only';
    expect(await render(one, { refs: screen, directives: true, lists: true })).toContain('<ul>');
    expect(await render('Plain.', { refs: screen, directives: true, lists: true })).not.toContain('feature-timeline');
    const prose = await render(guide, { refs: screen, directives: true });
    expect(prose).toContain('<ul>');
    expect(prose).not.toContain('feature-timeline');
  });

  it('renders text unchanged without directives or lists', async () => {
    const html = await render(`${guide}\n\n:::callout title="X"\nBody\n:::`, { refs: screen });
    expect(html).toContain('<ul>');
    expect(html).not.toContain('feature-timeline');
  });

  it('renders :::timeline numbers as medals on screen and an ordered list in print', async () => {
    const text = ':::timeline numbers\n- Bell rings.\n- Everyone bids.\n:::';
    const on = await render(text, { refs: screen, directives: true });
    expect(on).toContain('feature-timeline');
    expect(on).toContain('Bell rings.');
    expect(on).toContain('>1<');
    expect(on).toContain('>2<');
    const off = await render(text, { refs: print, directives: true });
    expect(off).toContain('<ol>');
    expect(off).not.toContain('feature-timeline');
  });

  it('prints a timeline without numbers as a bulleted list, even when written numbered', async () => {
    const html = await render(':::timeline\n1. One\n2. Two\n:::', { refs: print, directives: true });
    expect(html).toContain('<ul>');
    expect(html).not.toContain('<ol>');
  });

  it('keeps nested lists inside their item when a bulleted timeline prints numbered', async () => {
    const html = await render(':::timeline numbers\n- One\n  - inner\n- Two\n:::', { refs: print, directives: true });
    expect(html.match(/<ol>/g)).toHaveLength(1);
    expect(html).toMatch(/<li>One\s*<ul>\s*<li>inner<\/li>\s*<\/ul>\s*<\/li>\s*<li>Two<\/li>/);
  });

  it('keeps nested lists inside their timeline item', async () => {
    const html = await render(':::timeline\n1. One\n   - inner\n2. Two\n:::', { refs: screen, directives: true });
    expect(html.match(/class="feature-timeline__item[ "]/g)).toHaveLength(2);
    expect(html).toContain('inner');
  });

  it('renders :::callout as a note on screen, and a bold title then the body in print', async () => {
    const text = ':::callout title="Careful"\nThe floor is trapped.\n:::';
    const on = await render(text, { refs: screen, directives: true });
    expect(on).toContain('callout__title');
    expect(on).toContain('Careful');
    expect(on).toContain('The floor is trapped.');
    const off = await render(text, { refs: print, directives: true });
    expect(off).toContain('<strong>Careful</strong>');
    expect(off).toContain('The floor is trapped.');
    expect(off).not.toContain('callout');
  });

  it('has a renderer for every directive in the registry', () => {
    const source = readFileSync(new URL('../../site/src/components/templates/parts/RulesText.astro', import.meta.url), 'utf8');
    for (const name of Object.keys(loadRegistry())) expect(source, name).toContain(`segment.name === '${name}'`);
  });

  it('renders :::preview-list as a list on screen and the table in print', async () => {
    const text = ':::preview-list noun="anomaly"\n| Anomaly | Symptom | Fix |\n|---|---|---|\n| The Short Dash | A dash prints short. | Re-thread it. |\n| The Black Plate | A plate prints black. | Ink it. |\n:::';
    const on = await render(text, { refs: screen, directives: true });
    expect(on).toContain('astro-island');
    expect(on).toContain('<table>');
    const off = await render(text, { refs: print, directives: true });
    expect(off).toContain('<table>');
    expect(off).not.toContain('astro-island');
  });

  it('keeps each of two adjacent preview lists with its own fallback', async () => {
    const list = (item: string) => `:::preview-list noun="anomaly"\n| Anomaly | Symptom |\n|---|---|\n| ${item} | A short line. |\n:::`;
    const html = await render([list('Rain'), list('Wind')].join('\n\n'), { refs: screen, directives: true });
    const groups = [...html.matchAll(/<div class="rules-text__preview"[^>]*>([\s\S]*?)<noscript>([\s\S]*?)<\/noscript>\s*<\/div>/g)];
    expect(groups.map((group) => group[1]!.includes('<astro-island'))).toEqual([true, true]);
    expect(groups[0]![2]).toContain('Rain');
    expect(groups[1]![2]).toContain('Wind');
  });

  it('renders :::preview-list as its table in an embedded template, which opens no preview of its own', async () => {
    const text = ':::preview-list noun="anomaly"\n| Anomaly | Symptom |\n|---|---|\n| The Short Dash | A dash prints short. |\n:::';
    const html = await render(text, { refs: screen, directives: true, embedded: true });
    expect(html).toContain('<table>');
    expect(html).not.toContain('<astro-island');
    expect(html).not.toContain('<noscript>');
  });
});
