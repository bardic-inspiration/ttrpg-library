import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '../../site/src/lib/markdown.ts';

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
});
