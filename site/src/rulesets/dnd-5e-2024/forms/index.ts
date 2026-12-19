// The create forms of the ruleset, by the registry's `form` key (docs/site/create.md#form-modules).
import creature from './creature.ts';
import item from './item.ts';
import spell from './spell.ts';
import type { ClassicFormModule } from './types.ts';

export const forms: Record<string, ClassicFormModule> = { creature, spell, item };
