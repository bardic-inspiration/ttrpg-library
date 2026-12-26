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
  const fields = [...html.matchAll(/<div\b[^>]*class="page-field"[^>]*>/g)];

  it('has fields', () => expect(fields.length).toBeGreaterThan(10));

  it('names every field by its visible label', () => {
    fields.forEach((match, i) => {
      const field = html.slice(match.index!, fields[i + 1]?.index);
      const label = /<span class="page-field__label"(?: aria-hidden="true")?>([^<]*)<\/span>/.exec(field);
      expect(label, field).not.toBeNull();
      expect(field).toContain(`aria-label="${label![1]}"`);
      expect(text(label![1]!).length).toBeGreaterThan(0);
    });
  });
});
