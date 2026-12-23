// The class sheet's training lines (docs/site/create.md#the-class-form): armor, weapons, and tools, each printed as the class page prints
// it over a card that builds it from its parts, with the words themselves to edit for anything the parts don't cover.
import { useContext } from 'preact/hooks';
import type { ClassStats } from '#rulesets/dnd-5e-2024/types.ts';
import { EditorEnvContext } from '#site/components/create/editor-env.ts';
import { ToggleChip } from '#site/components/create/page/Chips.tsx';
import EditableLine from '#site/components/create/page/EditableLine.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import { Field, Fields, Row } from '#site/components/create/page/Field.tsx';
import { PrintedInline } from '#site/components/create/page/PrintedText.tsx';
import RefSearch from '#site/components/create/page/RefSearch.tsx';
import { ARMOR_GROUPS, WEAPON_GROUPS } from '#site/components/create/page/rules-fields.ts';
import Scrub from '#site/components/create/page/Scrub.tsx';
import { sayText } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { armorOf, ARMOR_ORDER, readTools, TOOL_KINDS, toggled, toolsText, weaponsOf, WEAPON_ORDER, withTraining, type ToolTraining, type WeaponTraining } from './class-training.ts';
import { isTool, type EquipmentRecord } from './equipment-groups.ts';

const PROPERTY = 'weapon-property/';

/** Names a rules ref, such as a weapon property's, from the page's names. */
export function useRefName(): (ref: string) => string {
  const names = useContext(EditorEnvContext)?.textRefs.names;
  return (ref) => names?.get(ref) ?? ref.slice(ref.indexOf('/') + 1).replace(/-/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/** The weapon properties the rules data names, by ref. */
function useProperties(): string[] {
  const names = useContext(EditorEnvContext)?.textRefs.names;
  return [...(names?.keys() ?? [])].filter((key) => key.startsWith(PROPERTY));
}

/** A set of training to one `Printed as` field, for what its parts can't say. */
const PrintedAs = ({ path, value, onChange }: { path: string; value: string | undefined; onChange: (value: string | undefined) => void }) => (
  <EditText label="Printed as" path={path} value={value} prose onChange={onChange} />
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
              <div class="page-chip-group" role="group" aria-label="Armor training">
                {ARMOR_GROUPS.map(({ id, label }) => (
                  <ToggleChip key={id} label={label} value={armor.includes(id)} onChange={(on) => onChange(withTraining(stats, { armor: toggled(armor, id, on, ARMOR_ORDER), weapons }, nameOf))} />
                ))}
              </div>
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
              <div class="page-chip-group" role="group" aria-label="Weapon proficiencies">
                {WEAPON_GROUPS.map(({ value: group, label }) => (
                  <ToggleChip
                    key={group}
                    label={label}
                    value={weapons.some((weapon) => weapon.group === group)}
                    onChange={(on) =>
                      setWeapons(WEAPON_ORDER.flatMap((each) => (each === group ? (on ? [{ group }] : []) : weapons.filter((weapon) => weapon.group === each))))
                    }
                  />
                ))}
              </div>
            </Field>
            {weapons.map((weapon) => {
              const chosen = (weapon.properties ?? []).map(({ ref }) => ref);
              const label = WEAPON_GROUPS.find((group) => group.value === weapon.group)!.label;
              return (
                <Field key={weapon.group} label={`${label.split(' ')[0]}, only with`}>
                  <div class="page-chip-group" role="group" aria-label={`${label}, only with`}>
                    {[...properties, ...chosen.filter((ref) => !properties.includes(ref))].map((ref) => (
                      <ToggleChip
                        key={ref}
                        label={nameOf(ref)}
                        value={chosen.includes(ref)}
                        onChange={(on) => {
                          const next = on ? [...chosen, ref] : chosen.filter((each) => each !== ref);
                          setWeapons(weapons.map((each) => (each === weapon ? { group: weapon.group, ...(next.length > 0 && { properties: next.map((each) => ({ ref: each })) }) } : each)));
                        }}
                      />
                    ))}
                  </div>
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
              {tools.named.map((ref) => (
                <Row key={ref} remove={`Remove ${nameOf(ref)}`} onRemove={() => setTools({ named: tools.named.filter((each) => each !== ref) })}>
                  <span>{nameOf(ref)}</span>
                </Row>
              ))}
              <RefSearch label="Add a tool" path="tools.add" records={toolRecords.filter((record) => !tools.named.includes(`equipment/${record.id}`))} onRef={(ref) => setTools({ named: [...tools.named, ref] })} />
            </Field>
            <Field label="Choose">
              <Scrub label="Tools to choose" path="tools.choose" value={tools.choose} min={1} max={9} onChange={(choose) => setTools({ choose })} />
              <div class="page-chip-group" role="group" aria-label="Kinds of tool to choose from">
                {TOOL_KINDS.map(({ ref, name }) => (
                  <ToggleChip key={ref} label={name} value={tools.kinds.includes(ref)} onChange={(on) => setTools({ kinds: toggled(tools.kinds, ref, on, TOOL_KINDS.map((kind) => kind.ref)) })} />
                ))}
              </div>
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
