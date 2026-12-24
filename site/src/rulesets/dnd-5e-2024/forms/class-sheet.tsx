// The class create form's sheet (docs/site/create.md#the-class-form): the name, the core traits as the class page's glance tiles,
// spellcasting above the class table, the table with its features, columns, and per-level counts, the features as class-feature
// components, the subclass track, starting equipment, the spell list, multiclassing, and the option lists with their class-option
// components. Rules data (grants, training) sits in the margin.
import { keepFocus } from '#site/components/shared/focus.ts';
import type { ComponentChildren } from 'preact';
import { useContext, useRef, useState } from 'preact/hooks';
import { PageFormContext } from '#site/components/create/page/context.ts';
import { move } from '#site/lib/move.ts';
import { slug } from '#lib/check/names.ts';
import { linkedLibrary, type LinkedEntry } from '#rulesets/module.ts';
import { deriveClassLinked } from '#rulesets/dnd-5e-2024/classes.ts';
import type { Ability, ClassStats, DerivedClass, Grant, StartingOption } from '#rulesets/dnd-5e-2024/types.ts';
import Button from '#site/components/shared/Button.tsx';
import { Chip } from '#site/components/shared/Controls.tsx';
import DataTable, { type StaticColumn, type StaticRow } from '#site/components/shared/DataTable.tsx';
import Facts from '#site/components/shared/Facts.tsx';
import FactsCell from '#site/components/shared/FactsCell.tsx';
import { ABILITIES, AbilityChips, AbilityJoin, ChipSet, ToggleChip } from '#site/components/create/page/Chips.tsx';
import DiePick from '#site/components/create/page/DiePick.tsx';
import EditableLine, { RemoveFromCard } from '#site/components/create/page/EditableLine.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import EntryList from '#site/components/create/page/EntryList.tsx';
import { Field, Fields, MoveButtons, RemoveButton } from '#site/components/create/page/Field.tsx';
import FeatureCard, { featureControls } from '#site/components/create/page/FeatureCard.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import LevelTrack, { type LevelTrackCell } from '#site/components/create/page/LevelTrack.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import RefSearch from '#site/components/create/page/RefSearch.tsx';
import RulesDataEditor, { type GrantRow, type TrainingData } from '#site/components/create/page/RulesDataEditor.tsx';
import OptionCard, { optionControls } from '#site/components/create/page/OptionCard.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import useKept from '#site/components/create/page/useKept.ts';
import StartingEquipmentCard from '#site/components/create/page/StartingEquipmentCard.tsx';
import PrintedText from '#site/components/create/page/PrintedText.tsx';
import StatBlock from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import { classProgressionData, classWords, featureHeading, optionLines, OPTION_REPEATABLE, type SpellRowRecord } from '#site/rulesets/dnd-5e-2024/lib/class.ts';
import { name as vocabularyName, sayText, valuesOf } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { blankFeature, featureLabel, featureRefs, firstLevel, levelNumber, type ClassFeatureDraft } from './class-feature.ts';
import { renameNamed, type NamedKind } from './class-names.ts';
import { blankOption, optionListDrafts, storeOptionLists, type ClassOptionDraft, type OptionListDraft } from './class-option.ts';
import { blankAsiFeature, blankBoonFeature, blankClass, blankColumn, blankSpellcasting, blankSubclassFeature, LEVELS, runEnd, setFirstCantrips, setRun, spellRowsOf, spellsNaming } from './class.ts';
import TrainingLines, { useRefName } from './class-training-sheet.tsx';
import { withTraining } from './class-training.ts';
import type { Draft, PageProps } from './types.ts';

const RULESET = 'dnd-5e-2024';

const SKILLS = valuesOf('skill');

const HIT_DICE = valuesOf<ClassStats['hitDie']>('hitDie');

const PROGRESSIONS = valuesOf('spellcastingProgression').map((value) => ({ value, label: sayText(`class.casterLabel.${value}`) }));

/** A full caster's cantrips known by level, where a new Cantrips column starts. */
const BLANK_CANTRIPS = [3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5];

const ABILITY_OPTIONS = ABILITIES.map((ability) => ({ value: ability.id, label: ability.name }));

/** A list with every item but the one at `index` kept, and `next` there when given. */
const replaceAt = <T,>(items: readonly T[], index: number, next?: T): T[] =>
  next === undefined ? items.filter((_, i) => i !== index) : items.map((item, i) => (i === index ? next : item));

/** The class's derived table values, when the ruleset could derive them from the draft's entry. */
const derivedClass = (derived: Record<string, unknown> | undefined): DerivedClass | undefined =>
  Array.isArray(derived?.levels) && (derived.levels as unknown[]).length === LEVELS ? (derived as unknown as DerivedClass) : undefined;

/**
 * The class table's rows through the class page's own progression data (`classProgressionData`), with the draft's features as
 * the linked library: each feature is keyed by its index, so a row's feature opens that feature's card.
 */
function progression(
  name: string,
  stats: ClassStats,
  features: readonly ClassFeatureDraft[],
  derived: DerivedClass,
  names: Map<string, string>,
) {
  const parent = slug(name) || 'untitled';
  const entries: LinkedEntry[] = features.map((f, index) => ({
    type: 'class-feature',
    id: String(index),
    name: featureLabel(f, index),
    stats: { ...f.stats, levels: f.stats.levels ?? [] },
  }));
  const indexed: ClassStats = { ...stats, features: features.map((_, index) => ({ ref: `class-feature/${index}` })) };
  const linked = deriveClassLinked(parent, indexed, linkedLibrary(entries));
  const byRef = new Map(entries.map((e) => [`class-feature/${e.id}`, { id: e.id, name: e.name, text: (e.stats as { text?: string }).text ?? '' }]));
  return classProgressionData(parent, name || 'Class', { ...derived, ...linked }, byRef, { names, ruleset: RULESET });
}

/** The highest spell level a progression's slots cast: 9 for a full caster, 5 for a half caster or Pact Magic. */
const TOP_LEVEL: Record<NonNullable<ClassStats['spellcasting']>['progression'], number> = { full: 9, half: 5, pact: 5 };

/** A spell list row as the sheet shows it: whether the class's own `spells` add it, rather than its `classes` naming the class. */
interface ListedSpell {
  row: SpellRowRecord;
  added: boolean;
}

/**
 * The class's spell list as level tabs over a table, as the class page prints it (`SpellListTabs`): spells whose `classes` name
 * the class show by themselves, and the class's own `spells` show marked as added, each with Remove. A tab's add list offers the
 * library's spells of that level not already listed. The tabs run from the cantrips (with a Cantrips column or a listed cantrip)
 * through the progression's top spell level, or further where a listed spell is higher.
 */
function SpellList({ className, classId, stats, rows, onChange }: { className: string; classId: string; stats: ClassStats; rows: readonly SpellRowRecord[]; onChange: (spells: ClassStats['spells']) => void }) {
  const own = (stats.spells ?? []).map((spell) => spell.ref);
  const ownSet = new Set(own);
  const naming = new Set(spellsNaming(rows, `class/${classId}`, false).map((row) => row.id));
  const listed: ListedSpell[] = rows
    .filter((row) => naming.has(row.id) || ownSet.has(`spell/${row.id}`))
    .map((row) => ({ row, added: !naming.has(row.id) }));
  const top = Math.max(stats.spellcasting ? TOP_LEVEL[stats.spellcasting.progression] : 0, ...listed.map((spell) => spell.row.level));
  const cantrips = stats.spellcasting?.cantrips !== undefined || listed.some((spell) => spell.row.level === 0);
  const levels = [...(cantrips ? [0] : []), ...Array.from({ length: top }, (_, i) => i + 1)];
  const [picked, setPicked] = useState<number | undefined>(undefined);
  const tab = picked !== undefined && levels.includes(picked) ? picked : levels[0];
  const words = classWords(className);

  const setSpells = (refs: string[]) => onChange(refs.length > 0 ? refs.map((ref) => ({ ref })) : undefined);
  const shown = listed.filter((spell) => spell.row.level === tab);
  const listedIds = new Set(listed.map((spell) => spell.row.id));
  const addable = rows.filter((row) => row.level === tab && !listedIds.has(row.id)).map((row) => ({ type: 'spell', id: row.id, name: row.name }));
  const levelWord = (level: number) => (level === 0 ? sayText('class.spellTabCantripSublabel') : sayText('classFeature.level', { level: String(level) }));

  const columns: StaticColumn[] = [
    { key: 'spell', label: sayText('class.spellColSpell') },
    { key: 'school', label: sayText('class.spellColSchool') },
    { key: 'castingTime', label: sayText('class.spellColCastingTime') },
    { key: 'range', label: sayText('class.spellColRange') },
    { key: 'tags', label: sayText('class.spellColTags') },
    { key: 'remove', label: <span class="visually-hidden">Remove</span> },
  ];
  const tableRows: StaticRow[] = shown.map(({ row, added }) => ({
    key: row.id,
    cells: {
      spell: (
        <>
          {row.name}
          {added && (
            <>
              {' '}
              <span class="class-sheet__added">Added</span>
            </>
          )}
        </>
      ),
      school: { kind: 'school', school: row.schoolKey, letter: row.school.slice(0, 1).toUpperCase(), text: row.school, small: true },
      castingTime: row.castingTime,
      range: row.range,
      tags: row.tags.length > 0 ? { kind: 'flags', flags: row.tags } : { kind: 'missing' },
      remove: added ? (
        <RemoveButton label={`Remove ${row.name} from the list`} onClick={() => setSpells(own.filter((ref) => ref !== `spell/${row.id}`))} />
      ) : (
        ''
      ),
    },
  }));

  return (
    <section class="statblock-section class-sheet__spells" data-control-path="spells">
      <h3 class="statblock-section__title">{words.spellList}</h3>
      <div class="page-ability-chips" role="group" aria-label={words.spellList}>
        {levels.map((level) => (
          <Chip key={level} as="toggle" tone="type" pressed={level === tab} count={listed.filter((spell) => spell.row.level === level).length} onChange={() => setPicked(level)}>
            <span class="visually-hidden">{level === 0 ? sayText('class.spellTabCantripSublabel') : sayText('class.spellTabLevelSublabel')} </span>
            {level === 0 ? sayText('class.spellTabCantripLabel') : String(level)}
          </Chip>
        ))}
      </div>
      {tab !== undefined && (
        <>
          <DataTable layout="static" density="compact" scroll zebra label={levelWord(tab)} columns={columns} rows={tableRows} />
          {addable.length > 0 && (
            <RefSearch
              label={`Add a ${tab === 0 ? 'cantrip' : `level ${tab} spell`} to the list`}
              path="spells.add"
              records={addable}
              offer={addable}
              onRef={(ref) => setSpells([...own, ref])}
            />
          )}
        </>
      )}
    </section>
  );
}

/** One option as the class page prints it: its name, its prerequisite and cost lines, its text, and its Repeatable paragraph. */
function OptionSummary({ option, index }: { option: ClassOptionDraft; index: number }) {
  return (
    <div class="class-sheet__option">
      <p>
        <strong class="page-feature__heading">{option.name || `Option ${index + 1}`}</strong>
      </p>
      {optionLines(option.stats).map((line, i) => (
        <PrintedText key={i} text={line} />
      ))}
      {option.stats.text ? <PrintedText text={option.stats.text} /> : <p class="page-placeholder">Describe this option…</p>}
      {option.stats.repeatable !== undefined && <PrintedText label={OPTION_REPEATABLE} text={option.stats.repeatable} />}
    </div>
  );
}

export default function ClassSheet({ draft, onChange, derived, library = [], focus, data, id }: PageProps) {
  const { setOpen } = useContext(PageFormContext);
  const stats = { ...blankClass(), ...(draft.stats as Partial<ClassStats>) } as ClassStats;
  const features = (draft.components?.['class-feature'] as ClassFeatureDraft[] | undefined) ?? [];
  const parentSlug = slug(draft.name) || 'untitled';
  const words = classWords(draft.name || 'Class');
  const names = new Map(library.map((record) => [`${record.type}/${record.id}`, record.name]));
  const keptCantrips = useKept(stats.spellcasting?.cantrips);

  const patch = (next: Partial<ClassStats>) => onChange({ ...draft, stats: { ...stats, ...next } });
  const setFeatures = (next: ClassFeatureDraft[]) =>
    onChange({
      ...draft,
      stats: { ...stats, features: featureRefs(next, parentSlug) },
      components: { ...draft.components, 'class-feature': next },
    });

  // Option lists: each list's heading and intro in `stats`, its options' drafts in `components['class-option']`.
  const optionLists = optionListDrafts(stats.optionLists ?? [], (draft.components?.['class-option'] as ClassOptionDraft[] | undefined) ?? []);
  const withOptionLists = (next: OptionListDraft[]): Draft => {
    const { optionLists: stored, options } = storeOptionLists(next, parentSlug);
    const { optionLists: _optionLists, ...rest } = stats;
    return {
      ...draft,
      stats: stored.length > 0 ? { ...rest, optionLists: stored } : rest,
      components: { ...draft.components, 'class-option': options },
    };
  };
  const setOptionLists = (next: OptionListDraft[]) => onChange(withOptionLists(next));
  const renameList = (i: number, name: string) => {
    const next = withOptionLists(replaceAt(optionLists, i, { ...optionLists[i]!, name }));
    onChange(renamed(next, 'list', i, optionLists[i]!.name, name, optionLists.map((list) => list.name)));
  };
  const setSpells = (spells: ClassStats['spells']) => {
    const { spells: _spells, ...rest } = stats;
    onChange({ ...draft, stats: spells ? { ...rest, spells } : rest });
  };

  /** The name being typed: the draft it started from, and the one this sheet last made of it. */
  const renaming = useRef<{ at: string; was: Draft; from: string; made: Draft } | undefined>(undefined);
  /** `next`, with the list or column at `index` renamed from `name` wherever the draft names it, unless another has that name. */
  const renamed = (next: Draft, kind: NamedKind, index: number, name: string, to: string, names: readonly string[]): Draft => {
    const at = `${kind}.${index}`;
    const held = renaming.current?.at === at && renaming.current.made === draft ? renaming.current : { at, was: draft, from: name };
    const shared = ((held.was.stats as ClassStats)[kind === 'list' ? 'optionLists' : 'columns'] ?? []).filter((item) => item.name === held.from).length > 1;
    const made = shared || names.length === 0 ? next : renameNamed(next, held.was, kind, held.from, to);
    renaming.current = { ...held, made };
    return made;
  };

  // Core traits.
  const abilities = stats.primaryAbility.abilities;
  const setPrimary = (next: string[]) => {
    const join = next.length > 1 ? (stats.primaryAbility.join ?? 'or') : undefined;
    patch({ primaryAbility: { abilities: next as Ability[], ...(join && { join }) } });
  };
  const skillsFrom = stats.skills.from ?? [];
  const setSkillsFrom = (from: string[]) => {
    const { from: _from, ...rest } = stats.skills;
    patch({ skills: from.length > 0 ? { ...rest, from } : rest });
  };
  // Table.
  const columns = stats.columns ?? [];
  const withColumns = (next: ClassStats['columns']): Draft => {
    const { columns: _columns, ...rest } = stats;
    return { ...draft, stats: next && next.length > 0 ? { ...rest, columns: next } : rest };
  };
  const setColumns = (next: ClassStats['columns']) => onChange(withColumns(next));
  const renameColumn = (i: number, name: string) => {
    const next = withColumns(replaceAt(columns, i, { ...columns[i]!, name }));
    onChange(renamed(next, 'column', i, columns[i]!.name, name, columns.map((column) => column.name)));
  };
  const moveColumn = (from: number, to: number) => {
    // Both are kept by a column's place.
    renaming.current = undefined;
    run.current = undefined;
    setColumns(move(columns, from, to));
    setOpen(`columns.${to}.heading`);
  };
  /** The run of levels the cell being edited sets, which stays the run it began with while its value is typed. */
  const run = useRef<{ cell: string; end: number } | undefined>(undefined);
  const runOf = (cell: string, values: readonly unknown[], level: number): number => {
    if (run.current?.cell !== cell) run.current = { cell, end: runEnd(values, level) };
    return run.current.end;
  };
  const setLevels = <T,>(cell: string, values: readonly T[], level: number, value: T): T[] => setRun(values, level, runOf(cell, values, level), value);
  /** Level 1's cantrips as they were before this edit, and as it left them: a value typed on the way mustn't stay in a later level. */
  const firstCantrips = useRef<{ before: readonly number[]; after: string } | undefined>(undefined);
  const setCell = (column: number, level: number, value: string | undefined) => {
    const target = columns[column]!;
    setColumns(replaceAt(columns, column, { ...target, values: setLevels(`${column}.${level}`, target.values, level, value ?? '') }));
  };
  const spellcasting = stats.spellcasting;
  const setSpellcasting = (next: ClassStats['spellcasting']) => {
    const { spellcasting: _spellcasting, ...rest } = stats;
    onChange({ ...draft, stats: next ? { ...rest, spellcasting: next } : rest });
  };
  const setCount = (key: 'cantrips' | 'prepared', level: number, value: number) => {
    if (!spellcasting) return;
    const list = spellcasting[key] ?? [];
    const cell = `${key}.${level}`;
    if (key !== 'cantrips' || level !== 0) return setSpellcasting({ ...spellcasting, [key]: setLevels(cell, list, level, value) });
    // An undo, or another cell's edit, starts the edit over.
    const last = firstCantrips.current;
    const before = last && run.current?.cell === cell && last.after === list.join() ? last.before : list;
    if (before === list) run.current = undefined;
    const next = setFirstCantrips(before, runOf(cell, before, level), value);
    firstCantrips.current = { before, after: next.join() };
    setSpellcasting({ ...spellcasting, cantrips: next });
  };

  const valid = derivedClass(derived);
  const rows = valid ? progression(draft.name, stats, features, valid, names).levels : undefined;
  const casterHead = spellcasting?.progression === 'pact' ? sayText('class.progressionPactSlots') : sayText('class.progressionSpellSlots');

  const tableColumns: StaticColumn[] = [
    { key: 'level', label: 'Level', align: 'center' },
    { key: 'pb', label: sayText('class.progressionPb'), align: 'center' },
    { key: 'features', label: 'Class Features' },
    ...columns.map((column, i): StaticColumn => ({
      key: `column-${i}`,
      align: 'center',
      label: (
        <EditableLine
          path={`columns.${i}.heading`}
          label={`Column ${i + 1}`}
          controls={[`columns.${i}.name`]}
          editor={
            <Fields>
              <Field label="Name">
                <EditText
                  label="Column name"
                  path={`columns.${i}.name`}
                  value={column.name}
                  placeholder="Column name"
                  onChange={(next) => renameColumn(i, next ?? '')}
                />
              </Field>
            </Fields>
          }
          actions={
            <>
              <MoveButtons name={(at) => `column ${at + 1}`} index={i} count={columns.length} onMove={(to) => moveColumn(i, to)} />
              <RemoveFromCard path={`columns.${i}.heading`} onRemove={() => setColumns(replaceAt(columns, i))} />
            </>
          }
        >
          {column.name || <span class="page-placeholder">Column</span>}
        </EditableLine>
      ),
    })),
    ...(spellcasting?.cantrips ? [{ key: 'cantrips', label: sayText('class.progressionCantrips'), align: 'center' as const }] : []),
    ...(spellcasting ? [{ key: 'prepared', label: sayText('class.progressionPrepared'), align: 'center' as const }] : []),
    ...(spellcasting ? [{ key: 'slots', label: casterHead, class: 'class-sheet__derived' }] : []),
  ];

  const tableRows: StaticRow[] = Array.from({ length: LEVELS }, (_, k) => {
    const level = k + 1;
    const row = rows?.[k];
    const featureCells: ComponentChildren[] = [
      ...(row?.features ?? []).map((f) => (
        <Button key={f.id} variant="link" onClick={() => focus(`features.${f.id}`)}>
          {f.name}
        </Button>
      )),
      ...(row?.subclass ? [<em key="subclass">{sayText('class.subclassFeature')}</em>] : []),
    ].map((cell, i) => (i > 0 ? [', ', cell] : cell));
    const cells: StaticRow['cells'] = {
      pb: row?.pb ?? sayText('class.noFeature'),
      features: featureCells.length > 0 ? <>{featureCells}</> : sayText('class.noFeature'),
    };
    columns.forEach((column, i) => {
      cells[`column-${i}`] = (
        <EditText
          label={`${column.name || `Column ${i + 1}`} at level ${level}`}
          path={`columns.${i}.values.${k}`}
          value={column.values[k]}
          onChange={(value) => setCell(i, k, value)}
        />
      );
    });
    if (spellcasting?.cantrips) {
      cells.cantrips = (
        <Scrub
          label={`Cantrips at level ${level}`}
          path={`spellcasting.cantrips.${k}`}
          value={spellcasting.cantrips[k] ?? 0}
          min={0}
          onChange={(value) => setCount('cantrips', k, value)}
        />
      );
    }
    if (spellcasting) {
      cells.prepared = (
        <Scrub
          label={`Prepared spells at level ${level}`}
          path={`spellcasting.prepared.${k}`}
          value={spellcasting.prepared[k] ?? 0}
          min={0}
          onChange={(value) => setCount('prepared', k, value)}
        />
      );
      cells.slots = row?.spellSlotsText ?? row?.pactSlotsText ?? sayText('class.noFeature');
    }
    return { key: String(level), header: String(level), cells };
  });

  // Features and the subclass track.
  const featureLevels = new Set(features.flatMap((f) => (f.stats.levels ?? []).map(levelNumber)));
  /** A new feature's level: the first level with no feature and no subclass feature, else the last feature's. */
  const nextLevel = (): number => {
    const later = new Set(stats.subclassLevels.slice(1));
    const open = Array.from({ length: LEVELS }, (_, i) => i + 1).find((level) => !featureLevels.has(level) && !later.has(level));
    return open ?? (features.length > 0 ? (firstLevel(features[features.length - 1]!) ?? 1) : 1);
  };
  const toggleSubclassLevel = (level: number) => {
    const on = stats.subclassLevels.includes(level);
    const next = on ? stats.subclassLevels.filter((l) => l !== level) : [...new Set([...stats.subclassLevels, level])].sort((a, b) => a - b);
    patch({ subclassLevels: next });
  };
  /** The "<Class> Subclass" feature the class still needs, which goes in at its place among the levels. */
  const subclassLevel = stats.subclassLevels[0];
  const needsSubclassFeature = subclassLevel !== undefined && rows?.[subclassLevel - 1]?.subclass === true;
  /** `feature` at its place among the levels. */
  const insertFeature = (feature: ClassFeatureDraft) => {
    const after = features.findIndex((f) => (firstLevel(f) ?? 0) > firstLevel(feature)!);
    const at = after === -1 ? features.length : after;
    setFeatures([...features.slice(0, at), feature, ...features.slice(at)]);
  };
  /** Whether the class has grown past `level` without the feature `offered`, which every class gains by then. */
  const lacks = (offered: ClassFeatureDraft, level: number) =>
    [...featureLevels].some((each) => each > level) && !features.some((f) => f.name.trim().toLowerCase() === offered.name.toLowerCase());
  const offers = [
    ...(needsSubclassFeature ? [{ label: `${blankSubclassFeature(draft.name, subclassLevel).name} feature`, make: () => blankSubclassFeature(draft.name, subclassLevel) }] : []),
    ...[{ make: blankAsiFeature, past: 4 }, { make: blankBoonFeature, past: 16 }].flatMap(({ make, past }) => (lacks(make(), past) ? [{ label: make().name, make }] : [])),
  ];
  const trackCells: LevelTrackCell[] = Array.from({ length: LEVELS }, (_, i) => {
    const level = i + 1;
    const pressed = stats.subclassLevels.includes(level);
    return {
      level,
      kind: pressed ? 'subclass' : 'neutral',
      pressed,
      marked: featureLevels.has(level),
      label: `Level ${level}${pressed ? ': subclass feature' : ''}${featureLevels.has(level) ? ' (class feature)' : ''}`,
      onSelect: () => toggleSubclassLevel(level),
    };
  });

  // Starting equipment.
  const options = stats.equipment ?? [];
  const setOptions = (next: StartingOption[]) => patch({ equipment: next });

  return (
    <StatBlock name={`${draft.name || 'Class'} class`} type="class">
      <header class="statblock-header">
        <h2 class="statblock-header__name">
          <EditText label="Name" path="name" value={draft.name} placeholder="Class name" onChange={(next) => onChange({ ...draft, name: next ?? '' })} />
        </h2>
        <div class="statblock-header__subtitle">Class</div>
      </header>

      <Facts layout="tiles" type="class" class="class-sheet__traits">
        <FactsCell label={sayText('class.glancePrimaryAbility')}>
          <AbilityChips label="Primary ability" path="primaryAbility" value={abilities} onChange={setPrimary} />
          {abilities.length > 1 && (
            <AbilityJoin label="Whether either ability is primary, or both" path="primaryAbility.join" abilities={abilities} value={stats.primaryAbility.join ?? 'or'} onChange={(join) => patch({ primaryAbility: { abilities, join } })} />
          )}
        </FactsCell>
        <FactsCell label={sayText('class.glanceSavingThrows')}>
          <AbilityChips label="Saving throws" path="savingThrows" value={stats.savingThrows} max={2} onChange={(next) => patch({ savingThrows: next as Ability[] })} />
        </FactsCell>
        <FactsCell label={sayText('class.glanceHitDie')}>
          <DiePick label="Hit die" path="hitDie" value={stats.hitDie} dice={HIT_DICE} onChange={(hitDie) => patch({ hitDie: hitDie as ClassStats['hitDie'] })} />
        </FactsCell>
        <FactsCell label={sayText('class.glanceTraining')}>
          <TrainingLines stats={stats} library={library} onChange={(next) => onChange({ ...draft, stats: next })} />
        </FactsCell>
        <FactsCell label="Skills">
          <div>
            Choose{' '}
            <Scrub label="Skills to choose" path="skills.choose" value={stats.skills.choose} min={1} max={SKILLS.length} onChange={(choose) => patch({ skills: { ...stats.skills, choose } })} />
            {' of: '}
            <EditableLine
              path="skills.from"
              label="Skills to choose from"
              inline
              editor={
                <ChipSet label="Skills to choose from" options={SKILLS.map((value) => ({ value, label: vocabularyName('skill', value) }))} value={skillsFrom} onChange={setSkillsFrom} />
              }
              actions={
                <Button variant="ghost" disabled={skillsFrom.length === 0} onClick={(event: Event) => (keepFocus((event.currentTarget as Element).parentElement), patch({ skills: { choose: stats.skills.choose } }))}>
                  Remove all
                </Button>
              }
            >
              {skillsFrom.length > 0 ? skillsFrom.map((skill) => vocabularyName('skill', skill)).join(', ') : 'any skill'}
            </EditableLine>
          </div>
        </FactsCell>
      </Facts>

      <section class="statblock-section" data-control-path="columns">
        <h3 class="statblock-section__title">{sayText('class.featuresTable', { class: draft.name || 'Class' })}</h3>
        {spellcasting ? (
          <div class="page-inline-row class-sheet__spellcasting">
            <span>{sayText('class.glanceSpellcasting')}</span>
            <ListPick label="Spellcasting ability" path="spellcasting.ability" value={spellcasting.ability} options={ABILITY_OPTIONS} onChange={(ability) => setSpellcasting({ ...spellcasting, ability: ability as Ability })} />
            <ListPick
              label="Progression"
              path="spellcasting.progression"
              value={spellcasting.progression}
              options={PROGRESSIONS}
              onChange={(progression) => setSpellcasting({ ...spellcasting, progression: progression as typeof spellcasting.progression })}
            />
            <ToggleChip
              label={sayText('class.progressionCantrips')}
              path="spellcasting.cantrips"
              value={spellcasting.cantrips !== undefined}
              onChange={(on) => {
                const { cantrips: _cantrips, ...rest } = spellcasting;
                setSpellcasting(on ? { ...rest, cantrips: keptCantrips ?? [...BLANK_CANTRIPS] } : rest);
              }}
            />
            <RemoveButton label="Remove spellcasting" onClick={() => setSpellcasting(undefined)} />
          </div>
        ) : (
          <GhostAdd label={sayText('class.glanceSpellcasting')} onAdd={() => setSpellcasting(blankSpellcasting(abilities))} />
        )}
        <DataTable layout="static" density="compact" rowHeader label={sayText('class.featuresTable', { class: draft.name || 'Class' })} columns={tableColumns} rows={tableRows} />
        <div class="page-adds">
          <GhostAdd label="Column" openPath={`columns.${columns.length}.heading`} onAdd={() => setColumns([...columns, blankColumn()])} />
          <span class="page-inline-note">for what the class counts by level: points, uses, or a die. A feature says how it's spent.</span>
        </div>
      </section>

      <section class="statblock-section">
        <h3 class="statblock-section__title">Features</h3>
        <EntryList
          path="features"
          label="Features"
          noun="feature"
          items={features}
          onChange={setFeatures}
          create={() => blankFeature(nextLevel())}
          order={firstLevel}
          controls={(index) => featureControls(`features.${index}`, features[index], index)}
          summary={(feature, index) => {
            const featureName = featureLabel(feature, index);
            return (
              <div class="class-sheet__feature">
                <p>
                  <strong class="page-feature__heading">
                    {firstLevel(feature) === undefined ? featureName : featureHeading(featureName, feature.stats)}
                  </strong>
                </p>
                {feature.stats.text ? <PrintedText text={feature.stats.text} /> : <p class="page-placeholder">Describe this feature…</p>}
              </div>
            );
          }}
          render={(feature, index, update) => <FeatureCard path={`features.${index}`} feature={feature} onChange={update} />}
          {...(offers.length > 0 && { after: offers.map(({ label, make }) => <GhostAdd key={label} label={label} onAdd={() => insertFeature(make())} />) })}
        />
      </section>

      <LevelTrack title="Subclass features" path="subclassLevels" cells={trackCells} />

      <section class="statblock-section" data-control-path="equipment">
        <h3 class="statblock-section__title">{words.startingEquipment}</h3>
        <div class="page-rows">
          {options.map((option, i) => (
            <StartingEquipmentCard
              key={i}
              index={i}
              path={`equipment.${i}`}
              option={option}
              library={library}
              canRemove={options.length > 1}
              onChange={(next) => setOptions(replaceAt(options, i, next))}
              onRemove={() => setOptions(replaceAt(options, i))}
              order={{ count: options.length, onMove: (to) => setOptions(move(options, i, to)) }}
            />
          ))}
          <GhostAdd label="Equipment option" openPath={`equipment.${options.length}`} onAdd={() => setOptions([...options, { items: [] }])} />
        </div>
      </section>

      {(spellcasting || stats.spells) && (
        <SpellList className={draft.name || 'Class'} classId={id ?? parentSlug} stats={stats} rows={spellRowsOf(data)} onChange={setSpells} />
      )}

      <section class="statblock-section">
        <h3 class="statblock-section__title">{words.multiclassSection}</h3>
        <EditText label={words.multiclassSection} hideLabel path="multiclass" value={stats.multiclass} prose="note" onChange={(multiclass) => patch({ multiclass: multiclass ?? '' })} />
      </section>

      {optionLists.map((list, i) => (
        <section key={i} class="statblock-section" data-control-path={`optionLists.${i}`}>
          <h3 class="statblock-section__title">
            <EditText
              label={`Option list ${i + 1} name`}
              path={`optionLists.${i}.name`}
              value={list.name}
              placeholder="Option list name"
              onChange={(name) => renameList(i, name ?? '')}
            />
            <RemoveButton label={`Remove ${list.name || 'option list'}`} onClick={() => setOptionLists(replaceAt(optionLists, i))} />
          </h3>
          <EditText
            label="Intro"
            path={`optionLists.${i}.text`}
            value={list.text}
            prose="lore"
            onChange={(text) => setOptionLists(replaceAt(optionLists, i, { ...list, text: text ?? '' }))}
          />
          <EntryList
            path={`optionLists.${i}.options`}
            label={list.name || `Option list ${i + 1}`}
            noun="option"
            items={list.options}
            onChange={(options) => setOptionLists(replaceAt(optionLists, i, { ...list, options }))}
            create={blankOption}
            controls={(index) => optionControls(`optionLists.${i}.options.${index}`, list.options[index], optionLists.slice(0, i).reduce((sum, before) => sum + before.options.length, index))}
            summary={(option, index) => <OptionSummary option={option} index={index} />}
            render={(option, index, update) => <OptionCard path={`optionLists.${i}.options.${index}`} option={option} onChange={update} />}
          />
        </section>
      ))}
      <GhostAdd
        label="Option list"
        openPath={`optionLists.${optionLists.length}.options.0`}
        onAdd={() => setOptionLists([...optionLists, { name: '', text: '', options: [blankOption()] }])}
      />
    </StatBlock>
  );
}

/** The margin's Rules data: the class's grants and training as the starting class and as a multiclass. */
export function ClassMargin({ draft, onChange }: PageProps) {
  const stats = { ...blankClass(), ...(draft.stats as Partial<ClassStats>) } as ClassStats;
  const nameOf = useRefName();

  const setGrants = (key: 'start' | 'multiclass', rows: GrantRow[] | undefined) => {
    const grants = { ...stats.grants };
    if (rows && rows.length > 0) grants[key] = rows as unknown as Grant[];
    else delete grants[key];
    const { grants: _grants, ...rest } = stats;
    onChange({ ...draft, stats: Object.keys(grants).length > 0 ? { ...rest, grants } : rest });
  };
  const setTraining = (key: 'start' | 'multiclass', value: TrainingData | undefined) => {
    const next = (value ?? {}) as ClassStats['training']['start'];
    // The sheet's armor and weapons lines print the starting class's training, so they follow it.
    if (key === 'start') return onChange({ ...draft, stats: withTraining(stats, next, nameOf) });
    const { multiclass: _multiclass, ...training } = stats.training;
    onChange({ ...draft, stats: { ...stats, training: { ...training, ...(Object.keys(next).length > 0 && { multiclass: next }) } } });
  };

  return (
    <div class="flow">
      <RulesDataEditor heading lines kind="grants" label="Grants as the starting class" path="grants.start" value={stats.grants?.start as unknown as GrantRow[] | undefined} onChange={(rows) => setGrants('start', rows)} />
      <RulesDataEditor heading lines kind="grants" label="Grants as a multiclass" path="grants.multiclass" value={stats.grants?.multiclass as unknown as GrantRow[] | undefined} onChange={(rows) => setGrants('multiclass', rows)} />
      <RulesDataEditor heading lines kind="training" label="Training as the starting class" path="training.start" value={stats.training.start as TrainingData} onChange={(value) => setTraining('start', value)} />
      <RulesDataEditor heading lines kind="training" label="Training as a multiclass" path="training.multiclass" value={stats.training.multiclass as TrainingData | undefined} onChange={(value) => setTraining('multiclass', value)} />
    </div>
  );
}
