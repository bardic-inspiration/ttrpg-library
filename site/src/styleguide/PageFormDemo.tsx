// Sample page form for the style guide (docs/site/create.md#page-forms): demonstrates every
// page-form primitive and the margin in one interactive sheet, with the class and background forms' cards and level track.
import { useState } from 'preact/hooks';
import type { Issue } from '#lib/check/index.ts';
import type { StartingOption } from '#rulesets/dnd-5e-2024/types.ts';
import { firstLevel } from '#site/lib/create/components.ts';
import { levelNumber, type ClassFeatureDraft } from '#site/rulesets/dnd-5e-2024/forms/class-feature.ts';
import type { ClassOptionDraft } from '#site/rulesets/dnd-5e-2024/forms/class-option.ts';
import type { Draft, PageFormModule, PageProps } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { AbilityChips, CycleChip, ToggleChip } from '../components/create/page/Chips.tsx';
import DiceField from '../components/create/page/DiceField.tsx';
import EditableLine from '../components/create/page/EditableLine.tsx';
import EditText from '../components/create/page/EditText.tsx';
import EntryList from '../components/create/page/EntryList.tsx';
import FeatureCard from '../components/create/page/FeatureCard.tsx';
import { Field, Fields, Optional } from '../components/create/page/Field.tsx';
import LevelTrack, { type LevelTrackCell } from '../components/create/page/LevelTrack.tsx';
import OptionCard from '../components/create/page/OptionCard.tsx';
import RangeField from '../components/create/page/RangeField.tsx';
import RefPick from '../components/create/page/RefPick.tsx';
import RefList, { type RefRow } from '../components/create/page/RefList.tsx';
import StartingEquipmentCard from '../components/create/page/StartingEquipmentCard.tsx';
import GhostAdd from '../components/create/page/GhostAdd.tsx';
import ListPick from '../components/create/page/ListPick.tsx';
import PageForm from '../components/create/page/PageForm.tsx';
import RulesDataEditor, { type ModifierRow } from '../components/create/page/RulesDataEditor.tsx';
import Scrub from '../components/create/page/Scrub.tsx';
import SuggestText from '../components/create/page/SuggestText.tsx';

interface SampleStats {
  level: number;
  speed: number;
  school: string;
  ritual: boolean;
  join: 'or' | 'and';
  charges: string | number;
  cost?: [number, number | undefined];
  requirement?: string;
  abilities: string[];
  note?: string;
  effects: { name: string; text: string }[];
  modifiers?: ModifierRow[];
  focus: string;
  gear: RefRow[];
  equipment: StartingOption;
  subclassLevels: number[];
  features: ClassFeatureDraft[];
  options: ClassOptionDraft[];
}

/** Sample library records for the ref pickers. */
const RECORDS = [
  { type: 'equipment', id: 'quarterstaff', name: 'Quarterstaff' },
  { type: 'equipment', id: 'dagger', name: 'Dagger' },
  { type: 'equipment', id: 'wand', name: 'Wand' },
];

const LEVELS = [
  { value: 0, label: 'Cantrip' },
  { value: 1, label: '1st' },
  { value: 2, label: '2nd' },
  { value: 3, label: '3rd' },
] as const;

function SampleSheet({ draft, onChange, focus }: PageProps) {
  const stats = draft.stats as SampleStats;
  const setStats = (patch: Partial<SampleStats>) => onChange({ ...draft, stats: { ...stats, ...patch } });
  const featureAt = (level: number) => stats.features.findIndex((f) => f.stats.levels.some((l) => levelNumber(l) === level));
  const cells: LevelTrackCell[] = Array.from({ length: 20 }, (_, i) => {
    const level = i + 1;
    const at = featureAt(level);
    const subclass = stats.subclassLevels.includes(level);
    return {
      level,
      kind: subclass ? 'subclass' : 'neutral',
      ...(at >= 0 && !subclass && { stray: true }),
      ...(at >= 0 && { onSelect: () => focus(`features.${at}.name`) }),
    };
  });

  return (
    <>
      <div>
        <EditText label="Name" path="name" value={draft.name} placeholder="Entry name" onChange={(name) => onChange({ ...draft, name: name ?? '' })} />
      </div>
      <div>
        <Scrub label="Level" path="level" value={stats.level} steps={LEVELS} onChange={(level) => setStats({ level })} />{' '}
        <ListPick label="School" path="school" value={stats.school} options={['Evocation', 'Abjuration', 'Illusion']} onChange={(school) => setStats({ school })} />{' '}
        <Scrub label="Speed" path="speed" value={stats.speed} min={0} max={120} step={5} format={(n) => `${n} ft.`} onChange={(speed) => setStats({ speed })} />
      </div>
      <div>
        <ToggleChip label="Ritual" path="ritual" value={stats.ritual} onChange={(ritual) => setStats({ ritual })} />{' '}
        <CycleChip label="Which of them" path="join" value={stats.join} options={[{ value: 'or' as const, label: 'any one' }, { value: 'and' as const, label: 'all' }]} onChange={(join) => setStats({ join })} />
      </div>
      <div>
        <AbilityChips label="Abilities" path="abilities" value={stats.abilities} max={3} join="up to three" onChange={(abilities) => setStats({ abilities })} />
      </div>
      {stats.note !== undefined ? (
        <EditableLine
          path="note"
          label="Casting note"
          controls={['note.text']}
          editor={
            <Fields>
              <Field label="Note">
                <EditText label="Note text" wrap path="note.text" value={stats.note} onChange={(note) => setStats({ note: note ?? '' })} />
              </Field>
              <Field label="Charges">
                <DiceField label="Charges" path="note.charges" value={stats.charges} flat bonus onChange={(charges) => setStats({ charges })} />
              </Field>
              <Field label="Per casting">
                <Optional label="Cost" present={stats.cost !== undefined} onAdd={() => setStats({ cost: [1, undefined] })} onRemove={() => setStats({ cost: undefined })}>
                  <RangeField label="Charges per casting" path="note.cost" least={stats.cost?.[0] ?? 1} most={stats.cost?.[1]} min={1} max={9} onChange={(least, most) => setStats({ cost: [least, most] })} />
                </Optional>
              </Field>
              <Field label="Attuned">
                <SuggestText label="Who may attune" path="note.requirement" value={stats.requirement} options={['by a Spellcaster', 'by a Wizard']} placeholder="by whom…" onChange={(requirement) => setStats({ requirement })} />
              </Field>
            </Fields>
          }
        >
          <strong>Note.</strong> {stats.note || 'Add a note…'}
        </EditableLine>
      ) : (
        <GhostAdd label="Casting note" openPath="note" onAdd={() => setStats({ note: '' })} />
      )}
      <div>
        <RefPick label="Arcane focus" path="focus" value={stats.focus} records={RECORDS} placeholder="Choose equipment…" onChange={(focus) => setStats({ focus })} />
      </div>
      <RefList label="Gear" path="gear" rows={stats.gear} records={RECORDS} noted count={999} text={{}} onChange={(gear) => setStats({ gear })} />
      <StartingEquipmentCard index={0} path="equipment.0" option={stats.equipment} library={RECORDS} onChange={(equipment) => setStats({ equipment })} />
      <LevelTrack title="Subclass features" path="subclassLevels" cells={cells} />
      <EntryList
        path="features"
        label="Features"
        noun="feature"
        items={stats.features}
        onChange={(features) => setStats({ features })}
        create={() => ({ name: '', stats: { levels: [1], text: '' }, rest: {} })}
        controls={(i) => [`features.${i}.name`]}
        summary={(item) => <strong>{`Level ${firstLevel(item.stats) ?? 1}: ${item.name || 'Feature'}`}</strong>}
        render={(item, i, update) => <FeatureCard path={`features.${i}`} feature={item} onChange={update} />}
      />
      <EntryList
        path="options"
        label="Options"
        noun="option"
        items={stats.options}
        onChange={(options) => setStats({ options })}
        create={() => ({ name: '', stats: { text: '' }, rest: {} })}
        summary={(item) => <strong>{item.name || 'Option'}</strong>}
        render={(item, i, update) => <OptionCard path={`options.${i}`} option={item} onChange={update} />}
      />
      <EntryList
        path="effects"
        label="Effects"
        noun="effect"
        items={stats.effects}
        onChange={(effects) => setStats({ effects })}
        create={() => ({ name: 'New effect', text: '' })}
        summary={(item) => (
          <span>
            <strong>{item.name}.</strong> {item.text}
          </span>
        )}
        render={(item, i, update) => (
          <>
            <EditText label={`Effect ${i + 1} name`} path={`effects.${i}.name`} value={item.name} onChange={(name) => update({ ...item, name: name ?? '' })} />
            <EditText label={`Effect ${i + 1} text`} path={`effects.${i}.text`} value={item.text} onChange={(text) => update({ ...item, text: text ?? '' })} />
          </>
        )}
      />
    </>
  );
}

function SampleMargin({ draft, onChange }: PageProps) {
  const stats = draft.stats as SampleStats;
  return (
    <RulesDataEditor
      kind="modifiers"
      path="modifiers"
      value={stats.modifiers}
      onChange={(modifiers) => onChange({ ...draft, stats: { ...stats, modifiers } })}
    />
  );
}

const sampleModule: PageFormModule = {
  layout: 'page',
  Sheet: SampleSheet,
  marginPanels: [{ id: 'rules', title: 'Rules data', Panel: SampleMargin }],
  controlOf: (message) => (message.includes('Name') ? 'name' : message.includes('Note') ? 'note.text' : undefined),
  toDraft: (entry) => ({ name: entry.name, summary: entry.summary, stats: entry.stats, rest: {} }),
  toEntry: (draft, meta) => ({ ...meta, name: draft.name, summary: draft.summary, stats: draft.stats }),
};

const SAMPLE_PROBLEMS: Issue[] = [
  { level: 'error', message: 'Name is required' },
  { level: 'warning', message: 'Note should be concise' },
];

export default function PageFormDemo() {
  const [author, setAuthor] = useState('Ada');
  const [draft, setDraft] = useState<Draft>({
    name: 'Ember Bolt',
    summary: 'A quick sample entry for the page-form primitives.',
    stats: {
      level: 1,
      speed: 30,
      school: 'Evocation',
      ritual: false,
      join: 'or',
      charges: '1d6 + 1',
      cost: [1, 3],
      requirement: 'by a Spellcaster',
      abilities: ['int', 'wis'],
      note: 'Requires a clear line of sight.',
      effects: [{ name: 'Ignite', text: 'Flammable objects catch fire.' }],
      modifiers: [{ kind: 'ac-bonus', value: 1 }],
      focus: 'equipment/quarterstaff',
      gear: [{ ref: 'equipment/dagger', count: 2 }, 'a component pouch'],
      equipment: { items: [{ ref: 'equipment/dagger', count: 2 }, 'a component pouch'], gp: 15 },
      subclassLevels: [3, 6, 10, 14],
      features: [
        { name: 'Ember Sight', stats: { levels: [3], text: 'You see through smoke.' }, rest: {} },
        { name: 'Kindled Ward', stats: { levels: [7], text: 'Fire bends around you.' }, rest: {} },
      ],
      options: [{ name: 'Smoulder', stats: { prerequisite: 'Level 5', text: 'Your fire lingers.' }, rest: {} }],
    } satisfies SampleStats,
    rest: {},
  });

  return (
    <PageForm
      form={sampleModule}
      type="spell"
      draft={draft}
      onChange={setDraft}
      author={author}
      onAuthorChange={setAuthor}
      problems={SAMPLE_PROBLEMS}
      phone={false}
    />
  );
}
