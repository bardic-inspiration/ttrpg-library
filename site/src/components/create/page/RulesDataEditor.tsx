// Structured editor for Modifiers, Grants, and Training values of common.schema.json
// (docs/site/create.md#page-forms), used in the margin's Rules data panel or inside an editor card.
// What each modifier and grant kind holds is `rules-fields.ts`. In the margin each row is a printed line (`rules-line.ts`) whose card
// holds its fields; inside a card, where no other card can open, the fields show in place.
import type { ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';
import Button from '#site/components/shared/Button.tsx';
import { name as vocabularyName, phrases } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { EditorEnvContext } from '../editor-env.ts';
import { isTool, type EquipmentRecord } from '#site/rulesets/dnd-5e-2024/forms/equipment-groups.ts';
import { AbilityChips, ToggleChip } from './Chips.tsx';
import { PageFormContext } from './context.ts';
import DiceField from './DiceField.tsx';
import EditableLine from './EditableLine.tsx';
import EditText from './EditText.tsx';
import { Field, Fields, RemoveButton, Row } from './Field.tsx';
import GhostAdd from './GhostAdd.tsx';
import ListPick from './ListPick.tsx';
import RefPick from './RefPick.tsx';
import RefSearch from './RefSearch.tsx';
import {
  ARMOR_GROUPS,
  blankRow,
  changeKind,
  GRANT_TABLE,
  LANGUAGES,
  MODIFIER_TABLE,
  PER_WORDS,
  sideOf,
  SPEED_MODES,
  switchSide,
  WEAPON_GROUPS,
  WEAPON_WORDS,
  WHILE_WORDS,
  type RuleField,
  type RuleKind,
  type RuleRow,
} from './rules-fields.ts';
import { ruleLine, trainingLine } from './rules-line.ts';
import Scrub from './Scrub.tsx';
import SuggestText from './SuggestText.tsx';

export type ModifierRow = RuleRow;
export type GrantRow = RuleRow;

export interface TrainingData {
  weapons?: { group: 'simple-weapons' | 'martial-weapons'; properties?: { ref: string; note?: string }[] }[];
  armor?: ('light-armor' | 'medium-armor' | 'heavy-armor' | 'shields')[];
}

export type RulesDataEditorProps =
  | {
      kind: 'modifiers';
      label?: string;
      path?: string;
      value: readonly ModifierRow[] | undefined;
      onChange: (next: ModifierRow[] | undefined) => void;
    }
  | {
      kind: 'grants';
      label?: string;
      path?: string;
      value: readonly GrantRow[] | undefined;
      onChange: (next: GrantRow[] | undefined) => void;
    }
  | {
      kind: 'training';
      label?: string;
      path?: string;
      value: TrainingData | undefined;
      onChange: (next: TrainingData | undefined) => void;
    };

/** Equipment as a pick lists it: the tools, then the rest. */
export const EQUIPMENT_GROUPS = [
  { label: 'Tools', has: isTool },
  { label: 'Other equipment', has: (record: EquipmentRecord) => !isTool(record) },
];

const signedText = (n: number): string => (n < 0 ? String(n) : `+${n}`);

const vocabulary = phrases.vocabulary as Record<string, Record<string, string>>;
const SKILLS = Object.keys(vocabulary.skill ?? {});
const CATEGORIES = Object.keys(vocabulary.featCategory ?? {});
const ABILITY_IDS = Object.keys(vocabulary.ability ?? {});

const MAX_LEVEL = 20;
const MAX_SPELL_LEVEL = 9;

type RefValue = { ref: string; note?: string };
type OptionValue = { name?: string; grants?: GrantRow[]; modifiers?: ModifierRow[] };

/** The names of the rules primitives and groups whose key starts with `prefix`, for a ref the library holds no entry of. */
function useRuleNames(prefix: string): { id: string; name: string; type: string }[] {
  const names = useContext(EditorEnvContext)?.textRefs.names;
  const type = prefix.slice(0, -1);
  return [...(names ?? [])].filter(([key]) => key.startsWith(prefix)).map(([key, name]) => ({ type, id: key.slice(prefix.length), name }));
}

/** `value` with `id` turned on or off. A new pick sorts the list into the order of `all`. */
const toggled = (list: readonly string[], id: string, on: boolean, all: readonly string[]): string[] => {
  if (!on) return list.filter((item) => item !== id);
  return [...list, id].sort((a, b) => all.indexOf(a) - all.indexOf(b));
};

function ChipSet({ label, ids, words, value, onChange }: { label: string; ids: readonly string[]; words: (id: string) => string; value: readonly string[]; onChange: (next: string[]) => void }) {
  return (
    <div class="page-chip-group" role="group" aria-label={label}>
      {ids.map((id) => (
        <ToggleChip key={id} label={words(id)} value={value.includes(id)} onChange={(on) => onChange(toggled(value, id, on, ids))} />
      ))}
    </div>
  );
}

/** Chips hand back picks in click order; a new pick sorts them into the order of `all`. */
const inOrder = (next: string[], all: readonly string[]): string[] => [...next].sort((a, b) => all.indexOf(a) - all.indexOf(b));

/** A list of refs, each a picker with an optional note, and a picker that adds one. */
function RefList({ label, value, type, noted, onChange }: { label: string; value: readonly RefValue[]; type: 'equipment' | 'class' | 'spell'; noted?: boolean; onChange: (next: RefValue[]) => void }) {
  const { records } = useContext(PageFormContext);
  const rules = useRuleNames(`${type}/`);
  const own = records.filter((r) => r.type === type);
  const choices = [...own, ...rules.filter((rule) => !own.some((r) => r.id === rule.id))];
  const update = (index: number, next: RefValue) => onChange(value.map((item, i) => (i === index ? next : item)));
  // Before anything is typed: the tools, or every class. The spells are too many to list.
  const offer = type === 'equipment' ? choices.filter(isTool) : type === 'class' ? choices : [];
  const groups = type === 'equipment' ? { groups: EQUIPMENT_GROUPS } : {};
  return (
    <div class="page-rows" role="group" aria-label={label}>
      {value.map((item, index) => (
        <Row key={index} remove={`Remove ${label} ${index + 1}`} onRemove={() => onChange(value.filter((_, i) => i !== index))}>
          <RefPick label={`${label} ${index + 1}`} value={item.ref} records={choices} {...groups} onChange={(ref) => ref && update(index, { ...item, ref })} />
          {noted && (
            <EditText
              label={`${label} ${index + 1} note`}
              value={item.note}
              placeholder="note"
              onChange={(note) => {
                const { note: _note, ...rest } = item;
                update(index, note ? { ...rest, note } : rest);
              }}
            />
          )}
        </Row>
      ))}
      <RefSearch label={`Add to ${label} from the library`} records={choices} offer={offer} onRef={(ref) => onChange([...value, { ref }])} />
    </div>
  );
}

/** A map from a level to a value, one row per key, the keys kept apart and in order. */
function LevelRows<V>({
  label,
  keyWord,
  value,
  max,
  blank,
  onChange,
  render,
}: {
  label: string;
  keyWord: string;
  value: Record<string, V>;
  max: number;
  blank: (last: V | undefined) => V;
  onChange: (next: Record<string, V>) => void;
  render: (item: V, update: (next: V) => void, label: string, remove: () => void) => ComponentChildren;
}) {
  const keys = Object.keys(value).map(Number).sort((a, b) => a - b);
  const last = keys[keys.length - 1] ?? 0;
  const without = (level: number) => Object.fromEntries(Object.entries(value).filter(([key]) => Number(key) !== level));
  return (
    <div class="page-rows" role="group" aria-label={label}>
      {keys.map((level, index) => {
        const rowLabel = `${label} row ${index + 1}`;
        return (
          <Row key={index} remove={`Remove ${rowLabel}`} onRemove={() => onChange(without(level))}>
            <span>{keyWord}</span>
            <Scrub
              label={`${rowLabel} ${keyWord.toLowerCase()}`}
              value={level}
              min={(keys[index - 1] ?? 0) + 1}
              max={(keys[index + 1] ?? max + 1) - 1}
              onChange={(next) => onChange({ ...without(level), [next]: value[level]! })}
            />
            {render(value[level]!, (next) => onChange({ ...value, [level]: next }), rowLabel, () => onChange(without(level)))}
          </Row>
        );
      })}
      {last < max && <GhostAdd label={keyWord} onAdd={() => onChange({ ...value, [last + 1]: blank(value[last]) })} />}
    </div>
  );
}

/** A modifier's value: a number, the proficiency bonus, or an ability's modifier. */
function ModifierValue({ label, value, onChange }: { label: string; value: unknown; onChange: (next: unknown) => void }) {
  const source = typeof value === 'number' || value === undefined ? 'number' : String(value);
  return (
    <span class="page-inline-group">
      <ListPick
        label={`${label} from`}
        value={source}
        options={[
          { value: 'number', label: 'A number' },
          { value: 'proficiency', label: 'Proficiency bonus' },
          ...ABILITY_IDS.map((id) => ({ value: id, label: `${vocabularyName('ability', id)} modifier` })),
        ]}
        onChange={(next) => onChange(next === 'number' ? 1 : next)}
      />
      {typeof value === 'number' && <Scrub label={label} value={value} format={signedText} onChange={onChange} />}
    </span>
  );
}

/** One option of a choice: its name, and the grants and modifiers it gives. */
function OptionEditor({ label, value, onChange, onRemove }: { label: string; value: OptionValue; onChange: (next: OptionValue) => void; onRemove?: () => void }) {
  const set = (key: 'grants' | 'modifiers', rows: RuleRow[] | undefined) => {
    const next = { ...value };
    if (rows) next[key] = rows;
    else delete next[key];
    onChange(next);
  };
  return (
    <div class="page-rules-data__option" role="group" aria-label={label}>
      <Row {...(onRemove && { remove: `Remove ${label}`, onRemove })}>
        <EditText label={`${label} name`} value={value.name} placeholder="Option name" onChange={(name) => onChange({ ...value, name: name ?? '' })} />
      </Row>
      <RulesDataEditor kind="grants" label={`${label} grants`} prefix={`${label} `} value={value.grants} onChange={(rows) => set('grants', rows)} />
      <RulesDataEditor kind="modifiers" label={`${label} modifiers`} prefix={`${label} `} value={value.modifiers} onChange={(rows) => set('modifiers', rows)} />
    </div>
  );
}

/** The name of one of the class's own lists or columns, which the draft offers; any other can be typed. */
function OwnName({ label, field, value, onChange }: { label: string; field: RuleField; value: string | undefined; onChange: (next: unknown) => void }) {
  const { own } = useContext(PageFormContext);
  return <SuggestText label={label} value={value} options={own?.[field.name] ?? []} placeholder={field.label} onChange={(next) => onChange(next ?? '')} />;
}

/** What an optional field starts with when its "+ Part" adds it. */
const START: Partial<Record<RuleField['control'], unknown>> = {
  integer: 1,
  count: 1,
  per: 'class',
  option: { name: 'Option', modifiers: [{ kind: 'ac-bonus', value: 1 }] },
  levels: { '1': 1 },
  'pick-by-level': { '11': 6 },
};

/** The controls whose options hold rules data of their own, too wide to sit beside a label. */
const STACKED: readonly RuleField['control'][] = ['option', 'options'];

/** The controls that show while their field is empty, since adding to them sets it. */
const ALWAYS: readonly RuleField['control'][] = ['abilities', 'skills', 'while', 'equipment-refs', 'class-refs', 'expertise', 'with-tools'];

function FieldControl({ label, field, value, onChange }: { label: string; field: RuleField; value: unknown; onChange: (next: unknown) => void }) {
  const list = (Array.isArray(value) ? value : []) as string[];
  // An emptied list leaves an optional field out; a required one stays, so the problems name it.
  const emitList = (next: unknown[]) => onChange(next.length === 0 && field.optional ? undefined : next);
  switch (field.control) {
    case 'integer':
    case 'count':
      return (
        <Scrub
          label={label}
          value={Number(value)}
          {...(field.control === 'count' ? { min: 1 } : field.min !== undefined && { min: field.min })}
          {...(field.max !== undefined && { max: field.max })}
          onChange={onChange}
        />
      );
    case 'modifier-value':
      return <ModifierValue label={label} value={value} onChange={onChange} />;
    case 'by-level':
      return (
        <LevelRows<number>
          label={label}
          keyWord="Level"
          value={(value ?? {}) as Record<string, number>}
          max={MAX_LEVEL}
          blank={(last) => last ?? 1}
          onChange={onChange}
          render={(item, update, rowLabel) => <Scrub label={`${rowLabel} value`} value={item} onChange={update} />}
        />
      );
    case 'die':
      return <DiceField label={label} value={(value as string | undefined) ?? '1d6'} onChange={(next) => onChange(String(next))} />;
    case 'dice-by-level':
      return (
        <LevelRows<string>
          label={label}
          keyWord="Level"
          value={(value ?? {}) as Record<string, string>}
          max={MAX_LEVEL}
          blank={(last) => last ?? '1d6'}
          onChange={onChange}
          render={(item, update, rowLabel) => <DiceField label={`${rowLabel} die`} value={item} onChange={(next) => update(String(next))} />}
        />
      );
    case 'abilities':
      return <AbilityChips label={label} value={list} onChange={(next) => emitList(inOrder(next, ABILITY_IDS))} />;
    case 'abilities-or-all':
      return (
        <span class="page-inline-group">
          <ToggleChip label="All" value={value === 'all'} onChange={(on) => onChange(on ? 'all' : [ABILITY_IDS[0]])} />
          {value !== 'all' && <AbilityChips label={label} value={list} onChange={(next) => emitList(inOrder(next, ABILITY_IDS))} />}
        </span>
      );
    case 'skills':
      return <ChipSet label={label} ids={SKILLS} words={(id) => vocabularyName('skill', id)} value={list} onChange={emitList} />;
    case 'categories':
      return <ChipSet label={label} ids={CATEGORIES} words={(id) => vocabularyName('featCategory', id)} value={list} onChange={emitList} />;
    case 'modes':
      return <ChipSet label={label} ids={SPEED_MODES} words={(id) => vocabularyName('speedMode', id)} value={list} onChange={emitList} />;
    case 'while':
      return <ChipSet label={label} ids={Object.keys(WHILE_WORDS)} words={(id) => WHILE_WORDS[id]!} value={list} onChange={emitList} />;
    case 'expertise':
      return <ToggleChip label="Expertise" value={value === true} onChange={(on) => onChange(on ? true : undefined)} />;
    case 'with-tools':
      return <ToggleChip label="Tool picks count too" value={value === true} onChange={(on) => onChange(on ? true : undefined)} />;
    case 'proficiency':
      return <span>Half the proficiency bonus</span>;
    case 'weapon':
    case 'per': {
      const words = field.control === 'weapon' ? WEAPON_WORDS : PER_WORDS;
      return <ListPick label={label} value={String(value)} options={Object.entries(words).map(([id, word]) => ({ value: id, label: word }))} onChange={onChange} />;
    }
    case 'languages':
      return (
        <div class="page-rows" role="group" aria-label={label}>
          {list.map((language, index) => (
            <Row key={index} remove={`Remove ${label} ${index + 1}`} onRemove={() => onChange(list.filter((_, i) => i !== index))}>
              <SuggestText label={`${label} ${index + 1}`} value={language} options={LANGUAGES} placeholder="Language" onChange={(next) => onChange(list.map((l, i) => (i === index ? (next ?? '') : l)))} />
            </Row>
          ))}
          <GhostAdd label="Language" onAdd={() => onChange([...list, ''])} />
        </div>
      );
    case 'equipment-refs':
    case 'class-refs': {
      const refs = (Array.isArray(value) ? value : []) as RefValue[];
      const equipment = field.control === 'equipment-refs';
      return <RefList label={label} value={refs} type={equipment ? 'equipment' : 'class'} noted={equipment} onChange={emitList} />;
    }
    case 'spells-by-level':
      return (
        <LevelRows<RefValue[]>
          label={label}
          keyWord="Level"
          value={(value ?? {}) as Record<string, RefValue[]>}
          max={MAX_LEVEL}
          blank={() => []}
          onChange={onChange}
          render={(item, update, rowLabel, remove) => <RefList label={`${rowLabel} spells`} value={item} type="spell" onChange={(next) => (next.length > 0 ? update(next) : remove())} />}
        />
      );
    case 'levels':
      return (
        <LevelRows<number>
          label={label}
          keyWord="Spell level"
          value={(value ?? {}) as Record<string, number>}
          max={MAX_SPELL_LEVEL}
          blank={() => 1}
          onChange={(next) => onChange(Object.keys(next).length > 0 ? next : undefined)}
          render={(item, update, rowLabel) => <Scrub label={`${rowLabel} picks`} value={item} min={1} onChange={update} />}
        />
      );
    case 'pick-by-level':
      return (
        <LevelRows<number>
          label={label}
          keyWord="Level"
          value={(value ?? {}) as Record<string, number>}
          max={MAX_LEVEL}
          blank={(last) => last ?? 1}
          onChange={(next) => onChange(Object.keys(next).length > 0 ? next : undefined)}
          render={(item, update, rowLabel) => <Scrub label={`${rowLabel} spell level`} value={item} min={1} max={MAX_SPELL_LEVEL} onChange={update} />}
        />
      );
    case 'line':
      return <OwnName label={label} field={field} value={value as string | undefined} onChange={onChange} />;
    case 'option':
      return <OptionEditor label={label} value={(value ?? {}) as OptionValue} onChange={onChange} />;
    case 'options': {
      const options = (Array.isArray(value) ? value : []) as OptionValue[];
      return (
        <div class="page-rows" role="group" aria-label={label}>
          {options.map((option, index) => (
            <OptionEditor
              key={index}
              label={`${label} ${index + 1}`}
              value={option}
              onChange={(next) => onChange(options.map((o, i) => (i === index ? next : o)))}
              {...(options.length > 2 && { onRemove: () => onChange(options.filter((_, i) => i !== index)) })}
            />
          ))}
          <GhostAdd label="Option" onAdd={() => onChange([...options, { ...(START.option as OptionValue), name: `Option ${options.length + 1}` }])} />
        </div>
      );
    }
  }
}

/** One modifier's or grant's fields, as its kind's table lists them. */
function RowFields({ spec, row, label, onChange }: { spec: RuleKind; row: RuleRow; label: string; onChange: (next: RuleRow) => void }) {
  const side = sideOf(spec, row);
  const set = (name: string, value: unknown) => {
    const next = { ...row };
    if (value === undefined) delete next[name];
    else next[name] = value;
    onChange(next);
  };
  const hidden = new Set(spec.sides?.flatMap((s) => (s === side ? [] : s.fields.filter((name) => !side?.fields.includes(name)))) ?? []);
  const shown = spec.fields.filter((field) => !hidden.has(field.name));
  const absent = (field: RuleField) => row[field.name] === undefined && field.optional === true && !ALWAYS.includes(field.control);
  return (
    <>
      <Fields>
        {spec.sides && side && (
          <Field label="Given">
            <ListPick
              label={`${label} form`}
              value={side.label}
              options={spec.sides.map((s) => s.label)}
              onChange={(next) => onChange(switchSide(spec, row, spec.sides!.find((s) => s.label === next)!))}
            />
          </Field>
        )}
        {shown
          .filter((field) => !absent(field))
          .map((field) => {
            const fieldLabel = `${label} ${field.label.toLowerCase()}`;
            return (
              <Field key={field.name} label={field.label} {...(STACKED.includes(field.control) && { stacked: true })}>
                <FieldControl label={fieldLabel} field={field} value={row[field.name]} onChange={(next) => set(field.name, next)} />
                {field.optional && !ALWAYS.includes(field.control) && <RemoveButton label={`Remove ${fieldLabel}`} onClick={() => set(field.name, undefined)} />}
              </Field>
            );
          })}
      </Fields>
      {shown.some(absent) && (
        <div class="page-adds">
          {shown.filter(absent).map((field) => (
            <GhostAdd key={field.name} label={field.label} onAdd={() => set(field.name, structuredClone(START[field.control] ?? ''))} />
          ))}
        </div>
      )}
    </>
  );
}

/** Modifier or grant rows: each its kind, then that kind's fields. */
function Rows({ table, noun, prefix, label, path, value, onChange, start, lines }: {
  table: readonly RuleKind[];
  noun: 'Modifier' | 'Grant';
  prefix: string;
  label: string;
  path: string | undefined;
  value: readonly RuleRow[] | undefined;
  onChange: (next: RuleRow[] | undefined) => void;
  start: string;
  lines: boolean;
}) {
  const names = useContext(EditorEnvContext)?.textRefs.names;
  const rows = value ?? [];
  const emit = (next: RuleRow[]) => onChange(next.length > 0 ? next : undefined);
  const kinds = table.map((spec) => ({ value: spec.kind, label: spec.label }));
  return (
    <div class="page-rules-data" role="group" aria-label={label} data-control-path={path}>
      {rows.map((row, index) => {
        const rowLabel = `${prefix}${noun} ${index + 1}`;
        const spec = table.find((s) => s.kind === row.kind);
        const update = (next: RuleRow) => emit(rows.map((r, i) => (i === index ? next : r)));
        const remove = () => emit(rows.filter((_, i) => i !== index));
        const kind = <ListPick label={`${rowLabel} kind`} value={row.kind} options={kinds} onChange={(next) => update(changeKind(table, row, next))} />;
        const fields = spec && <RowFields spec={spec} row={row} label={rowLabel} onChange={update} />;
        if (lines) {
          return (
            <EditableLine
              key={index}
              path={`${path}.${index}`}
              label={rowLabel}
              editor={
                <div class="page-row-block" role="group" aria-label={rowLabel}>
                  <Row>{kind}</Row>
                  {fields}
                </div>
              }
              actions={
                <Button variant="ghost" onClick={remove}>
                  Remove
                </Button>
              }
            >
              {spec ? ruleLine(spec, row, names) : row.kind}
            </EditableLine>
          );
        }
        return (
          <div class="page-row-block" role="group" aria-label={rowLabel} key={index}>
            <Row remove={`Remove ${rowLabel.toLowerCase()}`} onRemove={remove}>
              {kind}
            </Row>
            {fields}
          </div>
        );
      })}
      <GhostAdd label={noun} onAdd={() => emit([...rows, blankRow(table, start)])} {...(lines && { openPath: `${path}.${rows.length}` })} />
    </div>
  );
}

type EditorProps = RulesDataEditorProps & {
  prefix?: string;
  /** Prints the label over the rows, where more than one editor sits together. */
  heading?: boolean;
  /** Each row is a printed line that opens its own card: for the margin, which has the room for no more. */
  lines?: boolean;
};

export default function RulesDataEditor({ heading, ...props }: EditorProps) {
  if (!heading) return <RulesDataRows {...props} />;
  return (
    <div>
      <span class="page-field__label" aria-hidden="true">{props.label}</span>
      <RulesDataRows {...props} />
    </div>
  );
}

function RulesDataRows(props: RulesDataEditorProps & Pick<EditorProps, 'prefix' | 'lines'>) {
  const { lines = false } = props;
  const properties = useRuleNames('weapon-property/');
  if (props.kind === 'training') {
    const training = props.value ?? {};
    const armor = training.armor ?? [];
    const weapons = training.weapons ?? [];

    const emit = (nextArmor: TrainingData['armor'], nextWeapons: TrainingData['weapons']) => {
      const out: TrainingData = {};
      if (nextArmor && nextArmor.length > 0) out.armor = nextArmor;
      if (nextWeapons && nextWeapons.length > 0) out.weapons = nextWeapons;
      props.onChange(Object.keys(out).length > 0 ? out : undefined);
    };

    const fields = (
      <div class="page-rules-data" role="group" aria-label={props.label ?? 'Training'} data-control-path={lines ? undefined : props.path}>
        <Fields>
          <Field label="Armor">
            <ChipSet
              label="Armor"
              ids={ARMOR_GROUPS.map((group) => group.id)}
              words={(id) => ARMOR_GROUPS.find((group) => group.id === id)!.label}
              value={armor}
              onChange={(next) => emit(next as TrainingData['armor'], weapons)}
            />
          </Field>
        </Fields>
        {weapons.map((weapon, index) => {
          const chosen = weapon.properties ?? [];
          const ids = properties.map((p) => `weapon-property/${p.id}`);
          const update = (next: typeof weapon) => emit(armor, weapons.map((w, i) => (i === index ? next : w)));
          return (
            <div class="page-row-block" key={index}>
              <Row remove={`Remove weapon group ${index + 1}`} onRemove={() => emit(armor, weapons.filter((_, i) => i !== index))}>
                <ListPick
                  label={`Weapon group ${index + 1}`}
                  value={weapon.group}
                  options={WEAPON_GROUPS}
                  onChange={(group) => update({ ...weapon, group: group as 'simple-weapons' | 'martial-weapons' })}
                />
              </Row>
              <Fields>
                <Field label="Only with">
                  <div class="page-chip-group" role="group" aria-label={`Weapon group ${index + 1} properties`}>
                    {[...ids, ...chosen.map((p) => p.ref).filter((ref) => !ids.includes(ref))].map((ref) => (
                      <ToggleChip
                        key={ref}
                        label={properties.find((p) => `weapon-property/${p.id}` === ref)?.name ?? ref.replace('weapon-property/', '')}
                        value={chosen.some((p) => p.ref === ref)}
                        onChange={(on) => {
                          const next = on ? [...chosen, { ref }] : chosen.filter((p) => p.ref !== ref);
                          const { properties: _properties, ...rest } = weapon;
                          update(next.length > 0 ? { ...rest, properties: next } : rest);
                        }}
                      />
                    ))}
                  </div>
                </Field>
              </Fields>
            </div>
          );
        })}
        <GhostAdd label="Weapon group" onAdd={() => emit(armor, [...weapons, { group: 'simple-weapons' }])} />
      </div>
    );
    if (!lines) return fields;
    return (
      <EditableLine path={props.path ?? 'training'} label={props.label ?? 'Training'} editor={fields}>
        {trainingLine(training, (id) => properties.find((p) => p.id === id)?.name ?? id) ?? <span class="page-placeholder">none</span>}
      </EditableLine>
    );
  }

  const modifiers = props.kind === 'modifiers';
  return (
    <Rows
      table={modifiers ? MODIFIER_TABLE : GRANT_TABLE}
      noun={modifiers ? 'Modifier' : 'Grant'}
      prefix={props.prefix ?? ''}
      label={props.label ?? (modifiers ? 'Modifiers' : 'Grants')}
      path={props.path}
      value={props.value}
      onChange={props.onChange}
      start={modifiers ? 'ac-bonus' : 'skills'}
      lines={lines}
    />
  );
}
