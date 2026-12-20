// The create forms of the ruleset, by the registry's `form` key (docs/site/create.md#form-modules).
import background from './background.ts';
import classForm from './class.ts';
import condition from './condition.ts';
import creature from './creature.ts';
import equipment from './equipment.ts';
import feat from './feat.ts';
import item from './item.ts';
import species from './species.ts';
import spell from './spell.ts';
import subclass from './subclass.ts';
import type { ClassicFormModule, FormModule, PageFormModule } from './types.ts';

export const forms: Record<string, FormModule> & {
  background: PageFormModule;
  class: PageFormModule;
  condition: PageFormModule;
  creature: ClassicFormModule;
  equipment: PageFormModule;
  feat: PageFormModule;
  item: PageFormModule;
  species: PageFormModule;
  spell: PageFormModule;
  subclass: PageFormModule;
} = { background, class: classForm, condition, creature, equipment, feat, item, species, spell, subclass };
