// The fields of a set of armor and weapon training (docs/site/create.md#the-class-form): each group is a chip, so it is there once,
// and a weapon group chosen offers the weapon properties it may be held to. The class sheet's cards and the margin's multiclass
// training both use them.
import { useContext } from 'preact/hooks';
import { EditorEnvContext } from '#site/components/create/editor-env.ts';
import { refName } from '#site/lib/create/ref-name.ts';
import { ChipSet } from './Chips.tsx';
import { Field } from './Field.tsx';
import type { TrainingData } from './RulesDataEditor.tsx';
import { ARMOR_GROUPS, WEAPON_GROUPS } from './rules-fields.ts';

type Armor = NonNullable<TrainingData['armor']>;
type Weapons = NonNullable<TrainingData['weapons']>;

const PROPERTY = 'weapon-property/';

export function ArmorField({ value, onChange }: { value: Armor; onChange: (next: Armor) => void }) {
  return (
    <Field label="Armor">
      <ChipSet label="Armor training" options={ARMOR_GROUPS.map(({ id, label }) => ({ value: id, label }))} value={value} onChange={(next) => onChange(next as Armor)} />
    </Field>
  );
}

export function WeaponFields({ value, onChange }: { value: Weapons; onChange: (next: Weapons) => void }) {
  const names = useContext(EditorEnvContext)?.textRefs.names;
  const properties = [...(names?.keys() ?? [])].filter((key) => key.startsWith(PROPERTY));
  return (
    <>
      <Field label="Weapons">
        <ChipSet
          label="Weapon proficiencies"
          options={WEAPON_GROUPS}
          value={value.map((weapon) => weapon.group)}
          onChange={(next) => onChange((next as Weapons[number]['group'][]).map((group) => value.find((weapon) => weapon.group === group) ?? { group }))}
        />
      </Field>
      {value.map((weapon) => {
        const chosen = weapon.properties ?? [];
        const refs = chosen.map(({ ref }) => ref);
        const label = WEAPON_GROUPS.find((group) => group.value === weapon.group)!.label;
        return (
          <Field key={weapon.group} label={`${label.split(' ')[0]}, only with`}>
            <ChipSet
              label={`${label}, only with`}
              options={[...properties, ...refs.filter((ref) => !properties.includes(ref))].map((ref) => ({ value: ref, label: refName(ref, names) }))}
              value={refs}
              onChange={(next) => {
                const { properties: _properties, ...rest } = weapon;
                const only = next.map((ref) => chosen.find((each) => each.ref === ref) ?? { ref });
                onChange(value.map((each) => (each === weapon ? { ...rest, ...(only.length > 0 && { properties: only }) } : each)));
              }}
            />
          </Field>
        );
      })}
    </>
  );
}
