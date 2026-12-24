// The weapons of the equipment rules, as a creature's attack can be made from one (docs/site/create.md#the-creature-form).

import type { RulesData } from '#lib/rules.ts';
import type { EquipmentStats } from './types.ts';

/** One weapon: its equipment key, name, damage, range, and the properties an attack reads. */
export interface WeaponRow extends Pick<NonNullable<EquipmentStats['weapon']>, 'damage' | 'range' | 'versatile'> {
  key: string;
  name: string;
  ranged?: true;
  finesse?: true;
  reach?: true;
}

export function weaponRows(rules?: RulesData): WeaponRow[] {
  return (rules?.primitives ?? [])
    .filter((e) => e.type === 'equipment')
    .flatMap(({ id, name, stats }): WeaponRow[] => {
      const { weapon, group } = stats as unknown as EquipmentStats;
      if (!weapon) return [];
      const { damage, range, versatile, properties = [] } = weapon;
      const has = (property: string) => properties.some((p) => p.ref === `weapon-property/${property}`);
      return [
        {
          key: `equipment/${id}`,
          name,
          damage,
          ...(range && { range }),
          ...(versatile && { versatile }),
          ...(group.endsWith('-ranged-weapons') && { ranged: true as const }),
          ...(has('finesse') && { finesse: true as const }),
          ...(has('reach') && { reach: true as const }),
        },
      ];
    });
}

/** The weapon an attack is named for. */
export const namedWeapon = (name: string, rows: readonly WeaponRow[]): WeaponRow | undefined => rows.find((row) => row.name.toLowerCase() === name.trim().toLowerCase());
