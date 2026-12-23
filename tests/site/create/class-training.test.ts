// The words a class's training prints, built from its parts (docs/site/create.md#the-class-form).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ClassStats } from '#rulesets/dnd-5e-2024/types.ts';
import { armorText, readTools, toolsText, weaponsText } from '#site/rulesets/dnd-5e-2024/forms/class-training.ts';

const DIR = join(process.cwd(), 'content', 'dnd-5e-2024', 'class');
const classes = readdirSync(DIR).map((file) => JSON.parse(readFileSync(join(DIR, file), 'utf8')) as { name: string; stats: ClassStats });
const nameOf = (ref: string) => ref.split('/')[1]!.replace(/^./, (c) => c.toUpperCase());

describe('training words', () => {
  it.each(classes.map((c) => [c.name, c.stats] as const))('reads the %s’s armor and weapons as printed', (_, { armor, weapons, training: { start } }) => {
    expect(armorText(start.armor ?? [])).toBe(armor);
    expect(weaponsText(start.weapons ?? [], nameOf)).toBe(weapons);
  });

  it('words a mix no SRD class has', () => {
    expect(armorText(['heavy-armor', 'shields'])).toBe('Heavy armor and Shields');
    expect(armorText(['shields'])).toBe('Shields');
    expect(armorText([])).toBe('None');
    expect(weaponsText([{ group: 'martial-weapons', properties: [{ ref: 'weapon-property/reach' }] }], nameOf)).toBe('Martial weapons that have the Reach property');
  });

  it('reads the library classes’ tools back, and leaves other words alone', () => {
    const tools = classes.flatMap((c) => (c.stats.tools ? [[c.name, readTools(c.stats.tools)] as const] : []));
    expect(Object.fromEntries(tools)).toEqual({
      Bard: { named: [], choose: 3, kinds: ['equipment/musical-instrument'] },
      Druid: { named: ['equipment/herbalism-kit'], choose: 1, kinds: [] },
      Monk: { named: [], choose: 1, kinds: ['equipment/artisans-tools', 'equipment/musical-instrument'] },
      Rogue: { named: ['equipment/thieves-tools'], choose: 1, kinds: [] },
    });
    expect(readTools('A loom of your own')).toBeUndefined();
    expect(readTools(undefined)).toEqual({ named: [], choose: 1, kinds: [] });
  });

  it('reads back what it writes, for named tools with a choice', () => {
    const both = { named: ['equipment/thieves-tools', 'equipment/herbalism-kit'], choose: 2, kinds: ['equipment/artisans-tools', 'equipment/gaming-set'] };
    expect(toolsText(both)).toBe('{ref:equipment/thieves-tools} and {ref:equipment/herbalism-kit}, and choose 2 types of {ref:equipment/artisans-tools} or {ref:equipment/gaming-set}');
    expect(readTools(toolsText(both))).toEqual(both);
  });
});
