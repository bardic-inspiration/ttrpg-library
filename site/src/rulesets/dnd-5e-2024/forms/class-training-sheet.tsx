// The class sheet's training lines (docs/site/create.md#the-class-form): armor, weapons, and tools, each printed as the class page prints
// it over a card that builds it from its parts, with the words themselves to edit for anything the parts don't cover.
import { useContext } from 'preact/hooks';
import type { ClassStats } from '#rulesets/dnd-5e-2024/types.ts';
import { EditorEnvContext } from '#site/components/create/editor-env.ts';
import { ChipSet } from '#site/components/create/page/Chips.tsx';
import EditableLine from '#site/components/create/page/EditableLine.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import { Field, Fields } from '#site/components/create/page/Field.tsx';
import { PrintedInline } from '#site/components/create/page/PrintedText.tsx';
import RefList from '#site/components/create/page/RefList.tsx';
import { ARMOR_GROUPS, WEAPON_GROUPS } from '#site/components/create/page/rules-fields.ts';
import Scrub from '#site/components/create/page/Scrub.tsx';
import { sayText } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { armorOf, readTools, TOOL_KINDS, toolsText, weaponsOf, withTraining, type ToolTraining, type WeaponTraining } from './class-training.ts';
import { isTool, type EquipmentRecord } from './equipment-groups.ts';
import { refName } from '#site/lib/create/ref-name.ts';

const PROPERTY = 'weapon-property/';

/** Names a rules ref, such as a weapon property's, from the page's names. */
export function useRefName(): (ref: string) => string {
  const names = useContext(EditorEnvContext)?.textRefs.names;
  return (ref) => refName(ref, names);
}

/** The weapon properties the rules data names, by ref. */
function useProperties(): string[] {
  const names = useContext(EditorEnvContext)?.textRefs.names;
  return [...(names?.keys() ?? [])].filter((key) => key.startsWith(PROPERTY));
}

/** A set of training to one `Printed as` field, for what its parts can't say. */
const PrintedAs = ({ path, value, onChange }: { path: string; value: string | undefined; onChange: (value: string | undefined) => void }) => (
  <EditText label="Printed as" path={path} value={value} prose="note" onChange={onChange} />
);

export default function TrainingLines({ stats, library, onChange }: { stats: ClassStats; library: readonly EquipmentRecord[]; onChange: (stats: ClassStats) => void }) {
  const nameOf = useRefName();
  const properties = useProperties();
  const armor = armorOf(stats);
  const weapons = weaponsOf(stats);
  const tools: ToolTraining = readTools(stats.tools) ?? { named: [], choose: 1, kinds: [] };
  const toolRecords = library.filter((record) => record.type === 'equipment' && isTool(record));

  const setWeapons = (next: WeaponTraining[]) => onChange(withTraining(stats, { armor, weapons: next }, nameOf));
  const setToolWords = (words: string | undefined) => {
    const { tools: _tools, ...rest } = stats;
    onChange(words ? { ...rest, tools: words } : rest);
  };
  const setTools = (next: Partial<ToolTraining>) => setToolWords(toolsText({ ...tools, ...next }));

  const printed = (text: string | undefined, empty: string) => (text ? <PrintedInline text={text} /> : <span class="page-placeholder">{empty}</span>);

  return (
    <div class="class-sheet__training">
      <span>{sayText('class.glanceTrainingArmor')}</span>
      <EditableLine
        path="armor"
        label="Armor training"
        editor={
          <Fields>
            <Field label="Armor">
              <ChipSet
                label="Armor training"
                options={ARMOR_GROUPS.map(({ id, label }) => ({ value: id, label }))}
                value={armor}
                onChange={(next) => onChange(withTraining(stats, { armor: next as typeof armor, weapons }, nameOf))}
              />
            </Field>
            <PrintedAs path="armor.text" value={stats.armor} onChange={(text) => onChange({ ...stats, armor: text ?? '' })} />
          </Fields>
        }
      >
        {printed(stats.armor, 'Choose armor')}
      </EditableLine>

      <span>{sayText('class.glanceTrainingWeapons')}</span>
      <EditableLine
        path="weapons"
        label="Weapon proficiencies"
        editor={
          <Fields>
            <Field label="Weapons">
              <ChipSet
                label="Weapon proficiencies"
                options={WEAPON_GROUPS}
                value={weapons.map((weapon) => weapon.group)}
                onChange={(next) => setWeapons((next as WeaponTraining['group'][]).map((group) => weapons.find((weapon) => weapon.group === group) ?? { group }))}
              />
            </Field>
            {weapons.map((weapon) => {
              const chosen = (weapon.properties ?? []).map(({ ref }) => ref);
              const label = WEAPON_GROUPS.find((group) => group.value === weapon.group)!.label;
              return (
                <Field key={weapon.group} label={`${label.split(' ')[0]}, only with`}>
                  <ChipSet
                    label={`${label}, only with`}
                    options={[...properties, ...chosen.filter((ref) => !properties.includes(ref))].map((ref) => ({ value: ref, label: nameOf(ref) }))}
                    value={chosen}
                    onChange={(next) => setWeapons(weapons.map((each) => (each === weapon ? { group: weapon.group, ...(next.length > 0 && { properties: next.map((ref) => ({ ref })) }) } : each)))}
                  />
                </Field>
              );
            })}
            <PrintedAs path="weapons.text" value={stats.weapons} onChange={(text) => onChange({ ...stats, weapons: text ?? '' })} />
          </Fields>
        }
      >
        {printed(stats.weapons, 'Choose weapons')}
      </EditableLine>

      <span>{sayText('class.glanceTrainingTools')}</span>
      <EditableLine
        path="tools"
        label="Tool proficiencies"
        editor={
          <Fields>
            <Field label="Tools" stacked>
              <RefList
                label="Tools the class trains"
                row="Tool"
                path="tools.add"
                add="Add a tool"
                rows={tools.named}
                read={(ref) => ({ ref })}
                write={(_ref, item) => (item as { ref: string }).ref}
                make={(item) => (item as { ref: string }).ref}
                onChange={(named) => setTools({ named: [...new Set(named)] })}
                records={toolRecords}
              />
            </Field>
            <Field label="Choose">
              <Scrub label="Tools to choose" path="tools.choose" value={tools.choose} min={1} max={9} onChange={(choose) => setTools({ choose })} />
              <ChipSet label="Kinds of tool to choose from" options={TOOL_KINDS.map(({ ref, name }) => ({ value: ref, label: name }))} value={tools.kinds} onChange={(kinds) => setTools({ kinds })} />
            </Field>
            <PrintedAs path="tools.text" value={stats.tools} onChange={setToolWords} />
          </Fields>
        }
      >
        {printed(stats.tools, 'None')}
      </EditableLine>
    </div>
  );
}
