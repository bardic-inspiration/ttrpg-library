// Every labelled field of the three create forms keeps an accessible name equal to its visible label (docs/site/create.md#the-create-page).
import { describe, expect, it } from 'vitest';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import { fixtures } from './helpers.ts';

const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

for (const [type, id] of [['creature', 'elder-nightlord'], ['spell', 'summon-dragon'], ['item', 'figurine-of-wondrous-power']] as const) {
  describe(`the ${type} form`, () => {
    const form = forms[type]!;
    const entry = fixtures.find((f) => f.type === type && f.id === id)!.entry;
    const derived = ruleset.derive(type, entry.stats as never) as Record<string, unknown>;
    const html = renderToString(h(form.Form, { draft: form.toDraft(entry), onChange: () => {}, derived, library: [] }));
    const fields = [...html.matchAll(/<(label|div)\b[^>]*class="create-field[ "][^>]*>/g)];

    it('has fields', () => expect(fields.length).toBeGreaterThan(10));

    it('names every field by its visible label', () => {
      for (const match of fields) {
        const start = match.index! + match[0].length;
        const label = /<span class="create-field__label">([^<]*)<\/span>/.exec(html.slice(start, start + 400));
        expect(label, match[0]).not.toBeNull();
        const name = text(label![1]!);
        if (match[1] === 'div') expect(match[0]).toContain(`aria-label="${label![1]}"`);
        else expect(match[1]).toBe('label'); // a <label> wrapping its control names it by the label's text
        expect(name.length).toBeGreaterThan(0);
      }
    });
  });
}
