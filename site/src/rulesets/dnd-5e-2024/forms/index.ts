// The create forms of the ruleset, by the registry's `form` key (docs/site/create.md#form-modules).
import background from './background.ts';
import condition from './condition.ts';
import creature from './creature.ts';
import feat from './feat.ts';
import item from './item.ts';
import spell from './spell.ts';
import type { ClassicFormModule, FormModule, PageFormModule } from './types.ts';

export const forms: Record<string, FormModule> & {
  background: PageFormModule;
  condition: PageFormModule;
  creature: ClassicFormModule;
  feat: PageFormModule;
  spell: ClassicFormModule;
  item: ClassicFormModule;
} = { background, condition, creature, feat, spell, item };
