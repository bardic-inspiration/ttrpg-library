// The spell create form's sheet and margin Stat blocks panel (docs/site/create.md#the-spell-form).
import type { SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import Button from '#site/components/shared/Button.tsx';
import Facts from '#site/components/shared/Facts.tsx';
import Suggest from '#site/components/create/Suggest.tsx';
import { ToggleChip } from '#site/components/create/page/Chips.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import EditableLine from '#site/components/create/page/EditableLine.tsx';
import { RemoveButton } from '#site/components/create/page/Field.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import useKept from '#site/components/create/page/useKept.ts';
import StatBlocksPanel from '#site/components/create/page/StatBlocksPanel.tsx';
import StatBlockView from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import { cantripUpgradeLabel, higherLevelsLabel } from '#site/rulesets/dnd-5e-2024/lib/spell.ts';
import type { PageProps } from './types.ts';

const LEVEL_STEPS = [
  { value: 0, label: 'Cantrip' },
  { value: 1, label: 'Level 1' },
  { value: 2, label: 'Level 2' },
  { value: 3, label: 'Level 3' },
  { value: 4, label: 'Level 4' },
  { value: 5, label: 'Level 5' },
  { value: 6, label: 'Level 6' },
  { value: 7, label: 'Level 7' },
  { value: 8, label: 'Level 8' },
  { value: 9, label: 'Level 9' },
] as const;

const SCHOOLS = [
  { value: 'abjuration', label: 'Abjuration' },
  { value: 'conjuration', label: 'Conjuration' },
  { value: 'divination', label: 'Divination' },
  { value: 'enchantment', label: 'Enchantment' },
  { value: 'evocation', label: 'Evocation' },
  { value: 'illusion', label: 'Illusion' },
  { value: 'necromancy', label: 'Necromancy' },
  { value: 'transmutation', label: 'Transmutation' },
] as const;

const CASTING_UNITS = [
  { value: 'action', label: 'Action' },
  { value: 'bonus-action', label: 'Bonus Action' },
  { value: 'reaction', label: 'Reaction' },
  { value: 'minute', label: 'minute' },
  { value: 'hour', label: 'hour' },
] as const;

const RANGE_OPTIONS = [
  { value: 'feet', label: 'feet' },
  { value: 'miles', label: 'miles' },
  { value: 'self', label: 'Self' },
  { value: 'touch', label: 'Touch' },
  { value: 'sight', label: 'Sight' },
  { value: 'unlimited', label: 'Unlimited' },
  { value: 'special', label: 'Special' },
] as const;

const AREA_SHAPES = [
  { value: 'cone', label: 'Cone' },
  { value: 'cube', label: 'Cube' },
  { value: 'cylinder', label: 'Cylinder' },
  { value: 'emanation', label: 'Emanation' },
  { value: 'line', label: 'Line' },
  { value: 'sphere', label: 'Sphere' },
] as const;

const DURATION_UNITS = new Set(['round', 'minute', 'hour', 'day']);

/** A list of units reading as its amount does: "1 minute", "10 minutes". */
const counted = (options: readonly { value: string; label: string }[], amount: number) =>
  options.map((option) => (amount !== 1 && ['round', 'minute', 'hour', 'day'].includes(option.value) ? { ...option, label: `${option.label}s` } : option));

const DURATION_OPTIONS = [
  { value: 'instantaneous', label: 'Instantaneous' },
  { value: 'round', label: 'round' },
  { value: 'minute', label: 'minute' },
  { value: 'hour', label: 'hour' },
  { value: 'day', label: 'day' },
  { value: 'until-dispelled', label: 'Until dispelled' },
  { value: 'until-dispelled-or-triggered', label: 'Until dispelled or triggered' },
  { value: 'special', label: 'Special' },
] as const;

type Range = SpellStats['range'];
type Duration = SpellStats['duration'];
type CastingUnit = SpellStats['castingTime']['unit'];
type DurationUnit = NonNullable<Duration['unit']>;
type AreaShape = NonNullable<Range['area']>['shape'];

/** A range with its distance fields following its kind: only a distance range has feet or miles. */
export function withRangeKind(range: Range, kind: Range['kind']): Range {
  return {
    kind,
    ...(kind === 'distance' && { feet: range.feet ?? range.miles ?? 60 }),
    ...(range.area && { area: range.area }),
  };
}

/** A duration with its fields following its kind: only a timed one has an amount, unit, and upTo. */
export function withDurationKind(duration: Duration, kind: Duration['kind']): Duration {
  return {
    kind,
    concentration: duration.concentration,
    ...(kind === 'timed' && { amount: duration.amount ?? 1, unit: duration.unit ?? 'minute' }),
  };
}

export default function SpellSheet({ draft, onChange, library = [] }: PageProps) {
  const stats = draft.stats as SpellStats;
  const update = (patch: Partial<SpellStats>) => onChange({ ...draft, stats: { ...stats, ...patch } });
  const { castingTime, range, components, duration } = stats;

  const updateMaterial = (patch: Partial<NonNullable<typeof components.m>>) => update({ components: { ...components, m: { ...components.m!, ...patch } } });

  const keptMaterial = useKept(components.m);
  const keptCost = useKept(components.m?.costGp);

  const classIds = stats.classes.map((c) => c.ref.replace(/^class\//, ''));
  const classNamesById = new Map(library.filter((r) => r.type === 'class').map((r) => [r.id, r.name]));
  const classOptions = [...new Set([...classNamesById.keys(), ...classIds])].sort();
  const classLabel = (id: string) => classNamesById.get(id) ?? id.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  const toggleClass = (id: string, on: boolean) => {
    const next = on ? [...new Set([...classIds, id])] : classIds.filter((c) => c !== id);
    update({ classes: next.map((c) => ({ ref: `class/${c}` })) });
  };

  const showCastAmount = castingTime.unit === 'minute' || castingTime.unit === 'hour' || castingTime.amount > 1;
  const showTrigger = castingTime.unit === 'reaction' || castingTime.unit === 'bonus-action' || Boolean(castingTime.trigger);

  const rangeSelectValue = range.kind === 'distance' ? (range.miles !== undefined ? 'miles' : 'feet') : range.kind;
  const distanceUnit = range.miles !== undefined ? 'miles' : 'feet';

  // The level picks which of the two boxes it uses; text in the other one keeps its box until it is moved or removed.
  const boxes = [
    { key: 'higherLevels' as const, label: higherLevelsLabel(), used: stats.level > 0 },
    { key: 'cantripUpgrade' as const, label: cantripUpgradeLabel(), used: stats.level === 0 },
  ];

  const onRangeSelect = (next: string) => {
    if (next === 'feet' || next === 'miles') {
      update({
        range: {
          kind: 'distance',
          [next]: range.feet ?? range.miles ?? 60,
          ...(range.area && { area: range.area }),
        },
      });
    } else {
      update({ range: withRangeKind(range, next as Range['kind']) });
    }
  };

  const durationSelectValue = duration.kind === 'timed' ? (duration.unit ?? 'minute') : duration.kind;

  const onDurationSelect = (next: string) => {
    if (DURATION_UNITS.has(next)) {
      update({
        duration: {
          kind: 'timed',
          concentration: duration.concentration,
          amount: duration.amount ?? 1,
          unit: next as DurationUnit,
          ...(duration.upTo && { upTo: true }),
        },
      });
    } else {
      update({ duration: withDurationKind(duration, next as Duration['kind']) });
    }
  };

  return (
    <StatBlockView name={`${draft.name || 'Spell'} spell`} type="spell">
      <header class="statblock-header">
        <h2 class="statblock-header__name">
          <EditText
            label="Name"
            path="name"
            value={draft.name}
            placeholder="Spell name"
            onChange={(name) => onChange({ ...draft, name: name ?? '' })}
          />
        </h2>
        <div class="statblock-header__subtitle">
          <Scrub<number>
            label="Level"
            path="level"
            value={stats.level}
            steps={LEVEL_STEPS}
            onChange={(level) => update({ level })}
          />
          <Suggest field="level" only="chips" />
          {' '}
          <ListPick
            label="School"
            path="school"
            value={stats.school}
            options={SCHOOLS}
            onChange={(school) => update({ school: school as SpellStats['school'] })}
          />
          {' '}
          <EditableLine
            path="classes"
            inline
            label="Classes"
            editor={
              <div class="page-chip-group" role="group" aria-label="Classes">
                {classOptions.map((id) => (
                  <ToggleChip
                    key={id}
                    label={classLabel(id)}
                    value={classIds.includes(id)}
                    onChange={(on) => toggleClass(id, on)}
                  />
                ))}
              </div>
            }
          >
            ({classIds.length > 0 ? classIds.map(classLabel).join(', ') : <span class="page-placeholder">classes</span>})
          </EditableLine>
        </div>
      </header>

      <Facts>
        <>
          <dt>Casting Time</dt>
          <dd class="page-inline-row">
            {showCastAmount && (
              <Scrub
                label="Casting time amount"
                path="castingTime.amount"
                value={castingTime.amount}
                min={1}
                max={99}
                onChange={(amount) => update({ castingTime: { ...castingTime, amount } })}
              />
            )}
            <ListPick
              label="Casting time unit"
              path="castingTime.unit"
              value={castingTime.unit}
              options={counted(CASTING_UNITS, castingTime.amount)}
              onChange={(unit) => {
                const nextUnit = unit as CastingUnit;
                const amount = nextUnit === 'minute' || nextUnit === 'hour' ? castingTime.amount : 1;
                update({ castingTime: { ...castingTime, unit: nextUnit, amount } });
              }}
            />
            {showTrigger && (
              <>
                <EditText
                  label="Trigger"
                  wrap
                  path="castingTime.trigger"
                  value={castingTime.trigger}
                  placeholder="which you take when…"
                  onChange={(trigger) => update({ castingTime: { ...castingTime, trigger } })}
                />
              </>
            )}
            <EditText
              label="Casting time note"
              wrap
              path="castingTime.note"
              value={castingTime.note}
              placeholder="note"
              onChange={(note) => update({ castingTime: { ...castingTime, note } })}
            />
            <ToggleChip
              label="or Ritual"
              path="ritual"
              value={stats.ritual}
              onChange={(ritual) => update({ ritual })}
            />
          </dd>
        </>

        <>
          <dt>Range</dt>
          <dd class="page-inline-row">
            {range.kind === 'distance' && (
              <Scrub
                label="Range distance"
                path="range.distance"
                value={range.miles ?? range.feet ?? 60}
                min={1}
                max={9999}
                onChange={(value) => update({ range: { ...range, [distanceUnit]: value } })}
              />
            )}
            <ListPick
              label="Range"
              path="range"
              value={rangeSelectValue}
              options={RANGE_OPTIONS}
              onChange={onRangeSelect}
            />
            <ToggleChip
              label="Area"
              path="range.area"
              value={range.area !== undefined}
              onChange={(on) =>
                update({
                  range: {
                    ...range,
                    area: on ? { shape: 'sphere', size: 20 } : undefined,
                  },
                })
              }
            />
            {range.area && (
              <span class="page-inline-group">
                <Scrub
                  label="Area size (feet)"
                  path="range.area.size"
                  value={range.area.size}
                  min={5}
                  max={9999}
                  step={5}
                  format={(n) => `${n}-foot`}
                  onChange={(size) => update({ range: { ...range, area: { ...range.area!, size } } })}
                />
                <ListPick
                  label="Area shape"
                  path="range.area.shape"
                  value={range.area.shape}
                  options={AREA_SHAPES}
                  onChange={(shape) => update({ range: { ...range, area: { ...range.area!, shape: shape as AreaShape } } })}
                />
              </span>
            )}
          </dd>
        </>

        <>
          <dt>Components</dt>
          <dd class="page-inline-row">
            <ToggleChip
              label="V"
              path="components.v"
              value={components.v}
              onChange={(v) => update({ components: { ...components, v } })}
            />
            <ToggleChip
              label="S"
              path="components.s"
              value={components.s}
              onChange={(s) => update({ components: { ...components, s } })}
            />
            <ToggleChip
              label="M"
              path="components.m"
              value={components.m !== undefined}
              onChange={(on) =>
                update({
                  components: {
                    v: components.v,
                    s: components.s,
                    ...(on && { m: keptMaterial ?? { text: '' } }),
                  },
                })
              }
            />
            {components.m && (
              <>
                <EditText
                  label="Material component"
                  wrap
                  path="components.m.text"
                  value={components.m.text}
                  placeholder="material, with any cost as printed"
                  onChange={(text) => updateMaterial({ text: text ?? '' })}
                />
                <span class="page-inline-group">
                  <ToggleChip label="Costs GP" path="components.m.costs" value={components.m.costGp !== undefined} onChange={(on) => updateMaterial({ costGp: on ? (keptCost ?? 50) : undefined })} />
                  {components.m.costGp !== undefined && (
                    <Scrub
                      label="Cost in GP"
                      path="components.m.costGp"
                      value={components.m.costGp}
                      min={0.01}
                      max={999999}
                      decimal
                      format={(n) => `${n} GP`}
                      onChange={(costGp) => updateMaterial({ costGp })}
                    />
                  )}
                  <ToggleChip label="Consumed" path="components.m.consumed" value={components.m.consumed === true} onChange={(on) => updateMaterial({ consumed: on ? true : undefined })} />
                </span>
              </>
            )}
          </dd>
        </>

        <>
          <dt>Duration</dt>
          <dd class="page-inline-row">
            <ToggleChip
              label="Concentration"
              path="duration.concentration"
              value={duration.concentration}
              onChange={(concentration) => update({ duration: { ...duration, concentration } })}
            />
            {duration.kind === 'timed' && (
              <>
                <ToggleChip
                  label="Up to"
                  path="duration.upTo"
                  value={duration.upTo === true}
                  onChange={(on) => update({ duration: { ...duration, upTo: on ? true : undefined } })}
                />
                <Scrub
                  label="Duration amount"
                  path="duration.amount"
                  value={duration.amount ?? 1}
                  min={1}
                  max={999}
                  onChange={(amount) => update({ duration: { ...duration, amount } })}
                />
              </>
            )}
            <ListPick
              label="Duration"
              path="duration"
              value={durationSelectValue}
              options={counted(DURATION_OPTIONS, duration.amount ?? 1)}
              onChange={onDurationSelect}
            />
          </dd>
        </>
      </Facts>

      <div class="flow">
        <EditText
          label="Effect"
          path="effect"
          prose
          value={stats.effect}
          onChange={(effect) => update({ effect: effect ?? '' })}
        />
        <Suggest field="level" only="percentile" />

        {boxes.map(({ key, label, used }) => {
          const text = stats[key];
          if (!used && text === undefined) return null;
          const other = boxes.find((box) => box.key !== key)!;
          return (
            <section key={key} class="callout" aria-label={label}>
              <h3 class="callout__title">{label}</h3>
              {!used && (
                <div class="page-adds">
                  <span class="page-inline-note">{stats.level === 0 ? 'Not used by a cantrip' : 'Not used by a leveled spell'}</span>
                  <Button variant="ghost" onClick={() => update({ [key]: undefined, [other.key]: [stats[other.key], text].filter(Boolean).join('\n\n') })}>
                    Move to {other.label}
                  </Button>
                  <RemoveButton label={`Remove ${label}`} onClick={() => update({ [key]: undefined })} />
                </div>
              )}
              <EditText label={label} hideLabel path={key} prose value={text} onChange={(next) => update({ [key]: next })} />
            </section>
          );
        })}
      </div>
    </StatBlockView>
  );
}

export function SpellMargin({ draft, onChange }: PageProps) {
  const stats = draft.stats as SpellStats;
  return <StatBlocksPanel blocks={stats.statBlocks} onChange={(statBlocks) => onChange({ ...draft, stats: { ...stats, statBlocks } })} />;
}
