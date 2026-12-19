// Sample page form for the style guide (docs/site/components.md#page-forms): demonstrates every
// page-form primitive and the margin in one interactive sheet.
import { useState } from 'preact/hooks';
import type { Issue } from '#lib/check/index.ts';
import type { Draft, PageFormModule, PageProps } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { AbilityChips, CycleChip, ToggleChip } from '../components/create/page/Chips.tsx';
import EditableLine from '../components/create/page/EditableLine.tsx';
import EditText from '../components/create/page/EditText.tsx';
import EntryList from '../components/create/page/EntryList.tsx';
import GhostAdd from '../components/create/page/GhostAdd.tsx';
import ListPick from '../components/create/page/ListPick.tsx';
import PageForm from '../components/create/page/PageForm.tsx';
import RulesDataEditor, { type ModifierRow } from '../components/create/page/RulesDataEditor.tsx';
import Scrub from '../components/create/page/Scrub.tsx';

interface SampleStats {
  level: number;
  speed: number;
  school: string;
  ritual: boolean;
  hitDie: string;
  abilities: string[];
  note?: string;
  effects: { name: string; text: string }[];
  modifiers?: ModifierRow[];
}

const LEVELS = [
  { value: 0, label: 'Cantrip' },
  { value: 1, label: '1st' },
  { value: 2, label: '2nd' },
  { value: 3, label: '3rd' },
] as const;

function SampleSheet({ draft, onChange }: PageProps) {
  const stats = draft.stats as SampleStats;
  const setStats = (patch: Partial<SampleStats>) => onChange({ ...draft, stats: { ...stats, ...patch } });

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
        <CycleChip label="Hit die" path="hitDie" value={stats.hitDie} options={['d6', 'd8', 'd10', 'd12']} onChange={(hitDie) => setStats({ hitDie })} />
      </div>
      <div>
        <AbilityChips label="Abilities" path="abilities" value={stats.abilities} max={3} join="up to three" onChange={(abilities) => setStats({ abilities })} />
      </div>
      {stats.note !== undefined ? (
        <EditableLine
          path="note"
          label="Casting note"
          controls={['note.text']}
          editor={<EditText label="Note text" path="note.text" value={stats.note} onChange={(note) => setStats({ note: note ?? '' })} />}
        >
          <strong>Note.</strong> {stats.note || 'Add a note…'}
        </EditableLine>
      ) : (
        <GhostAdd label="Casting note" openPath="note" onAdd={() => setStats({ note: '' })} />
      )}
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
  margin: SampleMargin,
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
      hitDie: 'd8',
      abilities: ['int', 'wis'],
      note: 'Requires a clear line of sight.',
      effects: [{ name: 'Ignite', text: 'Flammable objects catch fire.' }],
      modifiers: [{ kind: 'ac-bonus', value: 1 }],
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
