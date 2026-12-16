// The registry's `form` key (docs/site.md#type-registry): it names a form module of the ruleset, and only those types get a create page.
import { describe, expect, it } from 'vitest';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';

const registry = registryJson as unknown as Record<string, { types: Record<string, { form?: string }> }>;

describe('the registry’s form key', () => {
  it('is on creature, spell, and item', () => {
    const types = registry['dnd-5e-2024']!.types;
    expect(Object.entries(types).filter(([, t]) => t.form !== undefined).map(([type, t]) => [type, t.form])).toEqual(
      expect.arrayContaining([['creature', 'creature'], ['spell', 'spell'], ['item', 'item']]),
    );
  });

  it('names a form module that exists, and an unknown name fails', () => {
    const named = Object.values(registry).flatMap(({ types }) => Object.values(types).flatMap((t) => (t.form === undefined ? [] : [t.form])));
    for (const name of named) expect(Object.keys(forms), `form "${name}"`).toContain(name);
    expect(Object.keys(forms)).not.toContain('nonexistent');
  });
});
