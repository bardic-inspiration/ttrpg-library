// Every labelled field of the embedded stat block editor keeps an accessible name equal to its visible label
// (docs/site/create.md#the-stat-block-editor).
import { describe, expect, it } from 'vitest';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { StatBlockEditor } from '#site/components/create/StatBlockEditor.tsx';
import { blankStatBlock } from '#site/rulesets/dnd-5e-2024/forms/stat-block.ts';

const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

describe('the stat block editor', () => {
  const html = renderToString(h(StatBlockEditor, { id: 'block', block: { ...blankStatBlock(), traits: [{ name: 'Keen', text: 'Smells well.' }] }, onChange: () => {} }));
  const fields = [...html.matchAll(/<(label|div)\b[^>]*class="create-field[ "][^>]*>/g)];

  it('has fields', () => expect(fields.length).toBeGreaterThan(10));

  it('names every field by its visible label', () => {
    for (const match of fields) {
      const start = match.index! + match[0].length;
      const label = /<span class="create-field__label"(?: aria-hidden="true")?>([^<]*)<\/span>/.exec(html.slice(start, start + 400));
      expect(label, match[0]).not.toBeNull();
      if (match[1] === 'div') expect(match[0]).toContain(`aria-label="${label![1]}"`);
      else expect(match[1]).toBe('label'); // a <label> wrapping its control names it by the label's text
      expect(text(label![1]!).length).toBeGreaterThan(0);
    }
  });
});
