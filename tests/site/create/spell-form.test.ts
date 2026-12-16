// The spell form (docs/site/create.md#the-spell-form): a blank spell is valid once written, and every section renders.
import { describe, expect, it } from 'vitest';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#lib/registry.ts';
import { checkEntry } from '#lib/check/index.ts';
import { contextFromBundle } from '#lib/check/bundle.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import SpellForm from '#site/rulesets/dnd-5e-2024/forms/spell-form.tsx';
import { checkBundle, fixtures } from './helpers.ts';

const form = forms.spell!;
const fire = fixtures.find((f) => f.type === 'spell' && f.id === 'fire-bolt')!.entry;
const meta = { ruleset: fire.ruleset, type: fire.type, id: 'test-spell', author: fire.author, meta: fire.meta };

describe('the spell form', () => {
  it('opens a blank spell that is valid once named and given an effect', () => {
    const blank = form.blank!();
    const draft = { ...blank, name: 'Test Spark', summary: 'A test spell, for the form.', stats: { ...(blank.stats as object), effect: 'A spark leaps out.' } };
    const context = contextFromBundle(checkBundle(), ruleset, registryJson as unknown as Registry, new Set());
    expect(checkEntry(form.toEntry(draft, meta), context).filter((issue) => issue.level === 'error')).toEqual([]);
  });

  it('renders every section on an opened spell', () => {
    const html = renderToString(h(SpellForm, { draft: form.toDraft(fire), onChange: () => {}, library: [] }));
    for (const section of form.sections) expect(html, section.id).toContain(`id="create-${section.id}"`);
  });
});
