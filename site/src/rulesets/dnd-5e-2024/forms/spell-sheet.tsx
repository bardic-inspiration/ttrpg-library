// The spell create form's sheet and margin Stat blocks panel (docs/site/create.md#the-spell-form).
import type { SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import Button from '#site/components/shared/Button.tsx';
import Facts from '#site/components/shared/Facts.tsx';
import Suggest from '#site/components/create/Suggest.tsx';
import { AREA_FIELDS } from '#site/lib/create/slots.ts';
import { ChipSet, ToggleChip } from '#site/components/create/page/Chips.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import EditableLine from '#site/components/create/page/EditableLine.tsx';
import { Optional, RemoveButton } from '#site/components/create/page/Field.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import useKept from '#site/components/create/page/useKept.ts';
import StatBlockView from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import { keepFocus } from '#site/components/shared/focus.ts';
import { cantripUpgradeLabel, higherLevelsLabel } from '#site/rulesets/dnd-5e-2024/lib/spell.ts';
import type { PageProps } from './types.ts';
import { optionsOf, valuesOf } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { refName } from '#site/lib/create/ref-name.ts';

const LEVEL_STEPS = Array.from({ length: 10 }, (_, value) => ({ value, label: value === 0 ? 'Cantrip' : `Level ${value}` }));

const SCHOOLS = optionsOf('school');

const CASTING_UNITS = optionsOf<CastingUnit>('castingUnit');

// A distance in either measure, then the kinds of range that are words.
const RANGE_OPTIONS = [{ value: 'feet', label: 'feet' }, { value: 'miles', label: 'miles' }, ...optionsOf('rangeKind')];

const AREA_SHAPES = optionsOf<AreaShape>('areaShape');

const DURATION_UNITS = new Set(valuesOf('durationUnit'));

/** A list of units reading as its amount does: "1 minute", "10 minutes". */
const counted = (options: readonly { value: string; label: string }[], amount: number) =>
  options.map((option) => (amount !== 1 && DURATION_UNITS.has(option.value) ? { ...option, label: `${option.label}s` } : option));

// The timed kind reads as its unit, and stands after the first of the others.
const [INSTANTANEOUS, ...LASTING] = optionsOf('durationKind');
const DURATION_OPTIONS = [INSTANTANEOUS!, ...optionsOf('durationUnit'), ...LASTING];

type Range = SpellStats['range'];
type Duration = SpellStats['duration'];
type CastingUnit = SpellStats['castingTime']['unit'];
type DurationUnit = NonNullable<Duration['unit']>;
type AreaShape = NonNullable<Range['area']>['shape'];

type Area = NonNullable<Range['area']>;

/** The second measure a shape may give, which the line leaves out until asked for. */
const AREA_EXTRAS = [
  { key: 'width', shape: 'line', field: AREA_FIELDS[2], words: 'wide', start: 5 },
  { key: 'height', shape: 'cylinder', field: AREA_FIELDS[3], words: 'high', start: 40 },
] as const;

/** An area with its shape changed: only a Line keeps a width, and only a Cylinder a height. */
export function withShape(area: Area, shape: AreaShape): Area {
  const extra = AREA_EXTRAS.find((each) => each.shape === shape);
  const kept = extra && area[extra.key];
  return { shape, size: area.size, ...(extra && kept !== undefined && { [extra.key]: kept }) };
}

/** A range with its distance fields following its kind: only a distance range has feet or miles. */
/** The distance a range starts at in each unit. */
const RANGE_START = { feet: 60, miles: 1 } as const;

/** A distance range in `unit`. A number of feet isn't that many miles, so a change of unit starts the distance again. */
export function withRangeUnit(range: Range, unit: 'feet' | 'miles'): Range {
  return { kind: 'distance', [unit]: range[unit] ?? RANGE_START[unit], ...(range.area && { area: range.area }) };
}

export function withRangeKind(range: Range, kind: Range['kind']): Range {
  return {
    kind,
    ...(kind === 'distance' && { feet: range.feet ?? RANGE_START.feet }),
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
  const classLabel = (id: string) => refName(id, classNamesById);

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
      update({ range: withRangeUnit(range, next) });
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
            name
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
              <ChipSet
                label="Classes"
                options={classOptions.map((id) => ({ value: id, label: classLabel(id) }))}
                value={classIds}
                onChange={(next) => update({ classes: next.map((id) => ({ ref: `class/${id}` })) })}
              />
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
                  links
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
                value={range.miles ?? range.feet ?? RANGE_START.feet}
                min={distanceUnit === 'feet' ? 5 : 1}
                max={9999}
                step={distanceUnit === 'feet' ? 5 : 1}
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
            <Optional
              label="Area"
              path="range.area"
              present={range.area !== undefined}
              onAdd={() => update({ range: { ...range, area: { shape: 'sphere', size: 20 } } })}
              onRemove={() => update({ range: { ...range, area: undefined } })}
            >
              {range.area && (
              <span class="page-inline-group" data-control-path="range.area">
                <Scrub
                  label="Area size (feet)"
                  path="range.area.size"
                  value={range.area.size}
                  min={AREA_FIELDS[0].min}
                  max={AREA_FIELDS[0].max}
                  step={AREA_FIELDS[0].step}
                  format={(n) => `${n}-foot`}
                  onChange={(size) => update({ range: { ...range, area: { ...range.area!, size } } })}
                />
                <ListPick
                  label="Area shape"
                  path="range.area.shape"
                  value={range.area.shape}
                  options={AREA_SHAPES}
                  onChange={(shape) => update({ range: { ...range, area: withShape(range.area!, shape as AreaShape) } })}
                />
                {AREA_EXTRAS.filter((extra) => extra.shape === range.area!.shape).map(({ key, field, words, start }) => (
                  <Optional
                    key={key}
                    label={field.label}
                    present={range.area![key] !== undefined}
                    onAdd={() => update({ range: { ...range, area: { ...range.area!, [key]: start } } })}
                    onRemove={() => update({ range: { ...range, area: { ...range.area!, [key]: undefined } } })}
                  >
                    <Scrub
                      label={`Area ${key} (feet)`}
                      path={`range.area.${key}`}
                      value={range.area![key] ?? start}
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      format={(n) => `${n} feet ${words}`}
                      onChange={(value) => update({ range: { ...range, area: { ...range.area!, [key]: value } } })}
                    />
                  </Optional>
                ))}
              </span>
            )}
            </Optional>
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
          prose="rules"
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
                  <Button variant="ghost" onClick={(event: Event) => (keepFocus((event.currentTarget as Element).closest('section')), update({ [key]: undefined, [other.key]: [stats[other.key], text].filter(Boolean).join('\n\n') }))}>
                    Move to {other.label}
                  </Button>
                  <RemoveButton label={`Remove ${label}`} onClick={() => update({ [key]: undefined })} />
                </div>
              )}
              <EditText label={label} hideLabel path={key} prose={key === 'cantripUpgrade' ? 'cantrip-upgrade' : 'higher-level'} value={text} onChange={(next) => update({ [key]: next })} />
            </section>
          );
        })}
      </div>
    </StatBlockView>
  );
}
