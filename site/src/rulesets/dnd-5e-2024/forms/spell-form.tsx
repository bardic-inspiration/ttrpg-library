// The spell form's fields (docs/site/create.md#the-spell-form): one section per rail entry, each property of the spell
// schema a control.
import Suggest from '#site/components/create/Suggest.tsx';
import type { ComponentChildren } from 'preact';
import type { SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import { ChipList, OptionalNumber, SelectField, TextField } from '#site/components/create/fields.tsx';
import { StatBlockList } from '#site/components/create/StatBlockEditor.tsx';
import { Checkbox, Toggle } from '#site/components/shared/Controls.tsx';
import NumberField from '#site/components/shared/NumberField.tsx';
import type { FormProps } from './types.ts';

const SCHOOLS = ['abjuration', 'conjuration', 'divination', 'enchantment', 'evocation', 'illusion', 'necromancy', 'transmutation'] as const;
const UNITS = ['action', 'bonus-action', 'reaction', 'minute', 'hour'] as const;
const RANGES = ['self', 'touch', 'distance', 'sight', 'unlimited', 'special'] as const;
const SHAPES = ['cone', 'cube', 'cylinder', 'emanation', 'line', 'sphere'] as const;
const DURATIONS = ['instantaneous', 'timed', 'until-dispelled', 'until-dispelled-or-triggered', 'special'] as const;
const DURATION_UNITS = ['round', 'minute', 'hour', 'day'] as const;

type Range = SpellStats['range'];
type Duration = SpellStats['duration'];

function Section({ id, title, children }: { id: string; title: string; children: ComponentChildren }) {
  return (
    <section class="create-section" id={`create-${id}`}>
      <h2 class="create-section__title">{title}</h2>
      <div class="create-fields">{children}</div>
    </section>
  );
}

/** A range with its distance fields following its kind: only a distance range has feet or miles. */
function withRangeKind(range: Range, kind: Range['kind']): Range {
  return { kind, ...(kind === 'distance' && { feet: range.feet ?? range.miles ?? 60 }), ...(range.area && { area: range.area }) };
}

/** A duration with its fields following its kind: only a timed one has an amount and unit. */
function withDurationKind(duration: Duration, kind: Duration['kind']): Duration {
  return { kind, concentration: duration.concentration, ...(kind === 'timed' && { amount: duration.amount ?? 1, unit: duration.unit ?? 'minute' }) };
}

export default function SpellForm({ draft, onChange, library = [] }: FormProps) {
  const stats = draft.stats as SpellStats;
  const update = (patch: Partial<SpellStats>) => onChange({ ...draft, stats: { ...stats, ...patch } });
  const { castingTime, range, components, duration } = stats;
  const classIds = stats.classes.map((c) => c.ref.replace(/^class\//, ''));
  const classOptions = [...new Set([...library.filter((r) => r.type === 'class').map((r) => r.id), ...classIds])].sort();
  const distance = range.miles !== undefined ? 'miles' : 'feet';
  const reaction = castingTime.unit === 'reaction' || castingTime.unit === 'bonus-action';

  return (
    <>
      <Section id="basics" title="Basics">
        <TextField label="Name" isName maxLength={80} value={draft.name} onChange={(name) => onChange({ ...draft, name: name ?? '' })} />
        <TextField label="Summary" maxLength={160} value={draft.summary} onChange={(summary) => onChange({ ...draft, summary: summary ?? '' })} />
        <NumberField id="create-level" label="Level (0 is a cantrip)" value={stats.level} min={0} max={9} onChange={(level) => update({ level })} />
        <Suggest field="level" />
        <SelectField label="School" value={stats.school} options={SCHOOLS} onChange={(school) => school && update({ school })} />
        <ChipList
          label="Classes"
          values={classIds}
          options={classOptions}
          strict
          onChange={(ids) => update({ classes: (ids ?? []).map((id) => ({ ref: `class/${id}` })) })}
        />
      </Section>

      <Section id="casting" title="Casting">
        <NumberField id="create-cast-amount" label="Casting time amount" value={castingTime.amount} min={1} max={99} onChange={(amount) => update({ castingTime: { ...castingTime, amount } })} />
        <SelectField label="Casting time unit" value={castingTime.unit} options={UNITS} onChange={(unit) => unit && update({ castingTime: { ...castingTime, unit } })} />
        {reaction && <TextField label="Trigger" hint="What the spell responds to; rules text" value={castingTime.trigger} onChange={(trigger) => update({ castingTime: { ...castingTime, trigger } })} />}
        <TextField label="Casting time note" hint="Printed as written after the unit" value={castingTime.note} onChange={(note) => update({ castingTime: { ...castingTime, note } })} />
        <Toggle checked={stats.ritual} onChange={(ritual) => update({ ritual })}>Can be cast as a ritual</Toggle>

        <SelectField label="Range" value={range.kind} options={RANGES} onChange={(kind) => kind && update({ range: withRangeKind(range, kind) })} />
        {range.kind === 'distance' && (
          <>
            <SelectField label="Distance in" value={distance} options={['feet', 'miles'] as const} onChange={(unit) => unit && update({ range: { kind: 'distance', [unit]: range.feet ?? range.miles ?? 60, ...(range.area && { area: range.area }) } })} />
            <NumberField id="create-range" label="Distance" value={range.feet ?? range.miles ?? 60} min={1} max={9999} onChange={(value) => update({ range: { ...range, [distance]: value } })} />
          </>
        )}
        <div class="create-optional">
          <Checkbox id="create-area-on" checked={range.area !== undefined} onChange={(on) => update({ range: { ...range, area: on ? { shape: 'sphere', size: 20 } : undefined } })}>
            Has an area of effect
          </Checkbox>
        </div>
        {range.area && (
          <>
            <SelectField label="Area shape" value={range.area.shape} options={SHAPES} onChange={(shape) => shape && update({ range: { ...range, area: { ...range.area!, shape } } })} />
            <NumberField id="create-area-size" label="Area size (feet)" value={range.area.size} min={1} max={9999} onChange={(size) => update({ range: { ...range, area: { ...range.area!, size } } })} />
          </>
        )}

        <Toggle checked={components.v} onChange={(v) => update({ components: { ...components, v } })}>Verbal</Toggle>
        <Toggle checked={components.s} onChange={(s) => update({ components: { ...components, s } })}>Somatic</Toggle>
        <div class="create-optional">
          <Checkbox id="create-material-on" checked={components.m !== undefined} onChange={(on) => update({ components: { v: components.v, s: components.s, ...(on && { m: { text: '' } }) } })}>
            Material
          </Checkbox>
        </div>
        {components.m && (
          <>
            <TextField label="Material component" hint="As printed, including any cost wording" value={components.m.text} onChange={(text) => update({ components: { ...components, m: { ...components.m!, text: text ?? '' } } })} />
            <OptionalNumber id="create-cost" label="Cost in GP" value={components.m.costGp} min={1} max={999999} start={50} onChange={(costGp) => update({ components: { ...components, m: { ...components.m!, costGp } } })} />
            <Toggle checked={components.m.consumed === true} onChange={(on) => update({ components: { ...components, m: { ...components.m!, consumed: on ? true : undefined } } })}>The spell consumes it</Toggle>
          </>
        )}

        <SelectField label="Duration" value={duration.kind} options={DURATIONS} onChange={(kind) => kind && update({ duration: withDurationKind(duration, kind) })} />
        {duration.kind === 'timed' && (
          <>
            <NumberField id="create-duration" label="Duration amount" value={duration.amount ?? 1} min={1} max={999} onChange={(amount) => update({ duration: { ...duration, amount } })} />
            <SelectField label="Duration unit" value={duration.unit} options={DURATION_UNITS} onChange={(unit) => unit && update({ duration: { ...duration, unit } })} />
            <Toggle checked={duration.upTo === true} onChange={(on) => update({ duration: { ...duration, upTo: on ? true : undefined } })}>Printed as “Up to”</Toggle>
          </>
        )}
        <Toggle checked={duration.concentration} onChange={(concentration) => update({ duration: { ...duration, concentration } })}>Concentration</Toggle>
      </Section>

      <Section id="effect" title="Effect">
        <TextField label="Effect" rows={8} value={stats.effect} onChange={(effect) => update({ effect: effect ?? '' })} />
        {stats.level > 0 && <TextField label="Using a higher-level spell slot" rows={3} value={stats.higherLevels} onChange={(higherLevels) => update({ higherLevels })} />}
        {stats.level === 0 && <TextField label="Cantrip upgrade" rows={3} value={stats.cantripUpgrade} onChange={(cantripUpgrade) => update({ cantripUpgrade })} />}
      </Section>

      <Section id="statBlocks" title="Stat blocks">
        <StatBlockList id="create-stat-block" blocks={stats.statBlocks} onChange={(statBlocks) => update({ statBlocks })} />
      </Section>

      <Section id="description" title="Description">
        <TextField label="Description" lore rows={5} value={draft.description} onChange={(description) => onChange({ ...draft, description })} />
      </Section>
    </>
  );
}
