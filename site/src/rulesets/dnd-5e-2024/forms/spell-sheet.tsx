// The spell create form's sheet and margin Stat blocks panel (docs/site/create.md#the-spell-form).
import type { SpellStats, StatBlock } from '#rulesets/dnd-5e-2024/types.ts';
import Button from '#site/components/shared/Button.tsx';
import Suggest from '#site/components/create/Suggest.tsx';
import { StatBlockEditor } from '#site/components/create/StatBlockEditor.tsx';
import { ToggleChip } from '#site/components/create/page/Chips.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import EditableLine from '#site/components/create/page/EditableLine.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import StatBlockView from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import { cantripUpgradeLabel, higherLevelsLabel } from '#site/rulesets/dnd-5e-2024/lib/spell.ts';
import { blankStatBlock } from './stat-block.ts';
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
  { value: 'minute', label: 'minutes' },
  { value: 'hour', label: 'hours' },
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

const SHAPE_LABEL = new Map<string, string>(AREA_SHAPES.map((s) => [s.value, s.label]));

const DURATION_UNITS = new Set(['round', 'minute', 'hour', 'day']);

const DURATION_OPTIONS = [
  { value: 'instantaneous', label: 'Instantaneous' },
  { value: 'round', label: 'round(s)' },
  { value: 'minute', label: 'minute(s)' },
  { value: 'hour', label: 'hour(s)' },
  { value: 'day', label: 'day(s)' },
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
          {' ('}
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
            {classIds.length > 0 ? classIds.map(classLabel).join(', ') : 'Classes'}
          </EditableLine>
          {')'}
        </div>
      </header>

      <dl class="property-list">
        <div class="property-list__item">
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
              options={CASTING_UNITS}
              onChange={(unit) => {
                const nextUnit = unit as CastingUnit;
                const amount = nextUnit === 'minute' || nextUnit === 'hour' ? castingTime.amount : 1;
                update({ castingTime: { ...castingTime, unit: nextUnit, amount } });
              }}
            />
            {showTrigger && (
              <>
                {', '}
                <EditText
                  label="Trigger"
                  path="castingTime.trigger"
                  value={castingTime.trigger}
                  placeholder="which you take when…"
                  onChange={(trigger) => update({ castingTime: { ...castingTime, trigger } })}
                />
              </>
            )}
            <EditableLine
              path="castingTime.note"
              label="Casting time note"
              editor={
                <EditText
                  label="Casting time note"
                  path="castingTime.note"
                  value={castingTime.note}
                  placeholder="Printed as written after the unit"
                  onChange={(note) => update({ castingTime: { ...castingTime, note } })}
                />
              }
            >
              {castingTime.note || 'Note'}
            </EditableLine>
            <ToggleChip
              label="or Ritual"
              path="ritual"
              value={stats.ritual}
              onChange={(ritual) => update({ ritual })}
            />
          </dd>
        </div>

        <div class="property-list__item">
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
              <EditableLine
                path="range.area.detail"
                label="Area of effect"
                controls={['range.area.size', 'range.area.shape']}
                editor={
                  <div class="page-inline-row">
                    <Scrub
                      label="Area size (feet)"
                      path="range.area.size"
                      value={range.area.size}
                      min={1}
                      max={9999}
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
                  </div>
                }
              >
                ({range.area.size}-foot {SHAPE_LABEL.get(range.area.shape) ?? range.area.shape})
              </EditableLine>
            )}
          </dd>
        </div>

        <div class="property-list__item">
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
                    ...(on && { m: { text: '' } }),
                  },
                })
              }
            />
            {components.m && (
              <>
                {'('}
                <EditableLine
                  path="components.m.detail"
                  label="Material component"
                  controls={['components.m.text', 'components.m.costGp', 'components.m.consumed']}
                  editor={
                    <div class="page-margin__fields">
                      <div class="page-margin__field">
                        <span class="page-margin__label">Material</span>
                        <EditText
                          label="Material component"
                          path="components.m.text"
                          value={components.m.text}
                          placeholder="As printed, including any cost wording"
                          onChange={(text) =>
                            update({ components: { ...components, m: { ...components.m!, text: text ?? '' } } })
                          }
                        />
                      </div>
                      <div class="page-inline-row">
                        <ToggleChip
                          label="Cost in GP"
                          path="components.m.costGp"
                          value={components.m.costGp !== undefined}
                          onChange={(on) =>
                            update({
                              components: {
                                ...components,
                                m: { ...components.m!, costGp: on ? 50 : undefined },
                              },
                            })
                          }
                        />
                        {components.m.costGp !== undefined && (
                          <Scrub
                            label="Cost in GP"
                            path="components.m.costGp"
                            value={components.m.costGp}
                            min={1}
                            max={999999}
                            format={(n) => `${n} GP`}
                            onChange={(costGp) =>
                              update({ components: { ...components, m: { ...components.m!, costGp } } })
                            }
                          />
                        )}
                        <ToggleChip
                          label="Consumed"
                          path="components.m.consumed"
                          value={components.m.consumed === true}
                          onChange={(on) =>
                            update({
                              components: {
                                ...components,
                                m: { ...components.m!, consumed: on ? true : undefined },
                              },
                            })
                          }
                        />
                      </div>
                    </div>
                  }
                >
                  {components.m.text || 'material…'}
                </EditableLine>
                {')'}
              </>
            )}
          </dd>
        </div>

        <div class="property-list__item">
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
              options={DURATION_OPTIONS}
              onChange={onDurationSelect}
            />
          </dd>
        </div>
      </dl>

      <div class="flow">
        <EditText
          label="Effect"
          path="effect"
          prose
          value={stats.effect}
          onChange={(effect) => update({ effect: effect ?? '' })}
        />
        <Suggest field="level" only="percentile" />

        {stats.level > 0 && (
          <section class="callout" aria-label={higherLevelsLabel()}>
            <h3 class="callout__title">{higherLevelsLabel()}</h3>
            <EditText
              label="Using a higher-level spell slot"
              path="higherLevels"
              prose
              value={stats.higherLevels}
              onChange={(higherLevels) => update({ higherLevels })}
            />
          </section>
        )}

        {stats.level === 0 && (
          <section class="callout" aria-label={cantripUpgradeLabel()}>
            <h3 class="callout__title">{cantripUpgradeLabel()}</h3>
            <EditText
              label="Cantrip upgrade"
              path="cantripUpgrade"
              prose
              value={stats.cantripUpgrade}
              onChange={(cantripUpgrade) => update({ cantripUpgrade })}
            />
          </section>
        )}
      </div>
    </StatBlockView>
  );
}

export function SpellMargin({ draft, onChange, focus }: PageProps) {
  const stats = draft.stats as SpellStats;
  const blocks = stats.statBlocks ?? [];

  const setBlocks = (next: StatBlock[]) => {
    onChange({
      ...draft,
      stats: { ...stats, statBlocks: next.length > 0 ? next : undefined },
    });
  };

  const addBlock = () => {
    const nextIndex = blocks.length;
    setBlocks([...blocks, blankStatBlock()]);
    focus(`statBlocks.${nextIndex}`);
  };

  return (
    <div class="page-margin__fields">
      {blocks.map((block, i) => (
        <EditableLine
          key={i}
          path={`statBlocks.${i}`}
          label={block.name || `Stat block ${i + 1}`}
          editor={
            <StatBlockEditor
              id={`create-stat-block-${i}`}
              block={block}
              onChange={(next) => setBlocks(blocks.map((b, at) => (at === i ? next : b)))}
            />
          }
          actions={
            <Button variant="ghost" onClick={() => setBlocks(blocks.filter((_, at) => at !== i))}>
              Remove
            </Button>
          }
        >
          {block.name || 'Unnamed'}
          {block.typeLine ? `, ${block.typeLine}` : ''}
        </EditableLine>
      ))}
      <GhostAdd label="Stat block" onAdd={addBlock} openPath={`statBlocks.${blocks.length}`} />
    </div>
  );
}
