import { describe, expect, it } from 'vitest';
import { renderMarkdown, runIn, withDice } from '#site/lib/entries/markdown.ts';

describe('renderMarkdown (docs/content-model.md#text-fields)', () => {
  it('renders the subset: paragraphs, bold, italic, and lists', () => {
    const html = renderMarkdown('One **two** *three*.\n\n- a\n- b\n\n1. c');
    expect(html).toContain('<p>One <strong>two</strong> <em>three</em>.</p>');
    expect(html).toContain('<ul>\n<li>a</li>\n<li>b</li>\n</ul>');
    expect(html).toContain('<ol>');
  });

  it('sanitizes anything outside the subset to plain text', () => {
    const html = renderMarkdown('# Title\n\n<script>alert(1)</script> [link](https://x.test) https://y.test ![art](a.png)');
    expect(html).not.toMatch(/<(h1|script|a|img)\b/);
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('link');
    expect(html).toContain('Title');
  });

  it('renders ref tokens as plain names when plain is set, for print and capture', () => {
    const names = new Map([['spell/fireball', 'Fireball']]);
    expect(renderMarkdown('Casts {ref:spell/fireball}.', { names, ruleset: 'dnd-5e-2024', plain: true })).toBe('<p>Casts Fireball.</p>\n');
  });

  it('draws bullet lists as throughline lists only when asked, leaving numbered lists alone', () => {
    expect(renderMarkdown('- a\n- b')).toContain('<ul>');
    const html = renderMarkdown('- ***Term.*** a\n- b\n\n1. c', undefined, { throughline: true });
    expect(html).toContain('<ul class="throughline">');
    expect(html).toContain('<ol>');
  });

  it('caps withDice at 2 repeated die icons and prefixes 3+ with the count', () => {
    const countIcons = (html: string) => (html.match(/class="die"/g) ?? []).length;
    expect(countIcons(withDice('d6'))).toBe(1);
    expect(countIcons(withDice('1d6'))).toBe(1);
    expect(countIcons(withDice('2d6'))).toBe(2);

    const three = withDice('3d6');
    expect(countIcons(three)).toBe(1);
    expect(three.startsWith('3<span class="die"')).toBe(true);

    const five = withDice('5d6');
    expect(countIcons(five)).toBe(1);
    expect(five.startsWith('5<span class="die"')).toBe(true);
  });

  it('renders dice icons in pipe-table cells and multi-die headers when tableDice is true while keeping body prose plain', () => {
    const md = 'Roll 3d6 on the table.\n\n| 3d6 | Effect |\n|---|---|\n| 1 | Take 2d6 fire |\n| 2 | Gain 5d6 GP or 1d12 SP |';
    const html = renderMarkdown(md, undefined, { tableDice: true });
    const [prose, table] = html.split('<div class="md-table"');
    expect(prose).toContain('<p>Roll 3d6 on the table.</p>');
    expect(prose).not.toContain('class="die"');
    expect(table).toContain('3<span class="die"');
    expect(table).toContain('data-die="d6"');
    expect(table).toContain('data-die="d12"');
    expect(table).toContain('5<span class="die"');
  });
});

describe('a text led by its name', () => {
  it('follows the name on its line', () => {
    expect(renderMarkdown(runIn('Bite', 'It bites.'))).toBe('<p><em><strong>Bite.</strong></em> It bites.</p>\n');
  });

  it.each(['- one\n- two', '1. one\n2. two', '| A |\n|---|\n| 1 |'])('puts %j under the name', (text) => {
    expect(renderMarkdown(runIn('Bite', text))).toBe(`<p><em><strong>Bite.</strong></em></p>\n${renderMarkdown(text)}`);
  });
});
