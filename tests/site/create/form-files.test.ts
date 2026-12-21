// A create page loads only its own type's form module (docs/site/create.md#the-create-page): the registry's `form` key names
// the file `forms/<key>.ts`, whose default export is the module the folder's index collects under that key.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import { RULESET } from './helpers.ts';

const registry = JSON.parse(readFileSync(join(process.cwd(), 'config/types.json'), 'utf8')) as Record<string, { types: Record<string, { form?: string }> }>;
const keys = Object.values(registry[RULESET]!.types).flatMap((type) => (type.form ? [type.form] : []));

describe('form files', () => {
  it('collects every registry form key', () => {
    expect(keys.length).toBeGreaterThanOrEqual(10);
    expect(Object.keys(forms).sort()).toEqual([...keys].sort());
  });

  it.each(keys)('forms/%s.ts default-exports the index module for its key', async (key) => {
    const file = (await import(`../../../site/src/rulesets/${RULESET}/forms/${key}.ts`)) as { default: unknown };
    expect(file.default).toBe(forms[key]);
  });
});
