// The fields of one trait, action, bonus action, reaction, or legendary action, as its editor card holds them
// (docs/site/create.md#the-creature-form). They follow the action's kind, and the parts few actions have wait behind a ghost add.
import type { ComponentChildren } from 'preact';
import { useContext, useId, useState } from 'preact/hooks';
import type { Ability, Action, CreatureStats, DerivedCreature } from '#rulesets/dnd-5e-2024/types.ts';
import { namedWeapon, type WeaponRow } from '#rulesets/dnd-5e-2024/weapons.ts';
import Button from '#site/components/shared/Button.tsx';
import { keepFocus } from '#site/components/shared/focus.ts';
import { SuggestContext } from '#site/components/create/suggest-env.ts';
import { attackBonus, saveDc } from '#rulesets/dnd-5e-2024/derive.ts';
import EditText, { RemovableText } from '#site/components/create/page/EditText.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import { Field, Fields, MoveButtons, Optional, RemoveButton } from '#site/components/create/page/Field.tsx';
import DamageFields from '#site/components/create/DamageFields.tsx';
import SlotEditor from '#site/components/create/SlotEditor.tsx';
import Popover from '#site/components/shared/Popover.tsx';
import { move } from '#site/lib/move.ts';
import { targetsArea } from '#site/lib/create/slots.ts';
import { Adjusted } from '#site/components/create/page/Adjusted.tsx';
import { RechargeField, UsesField } from './creature-fields.tsx';
import { ABILITY_OPTIONS } from './creature-options.ts';
import { blankAction } from './creature.ts';

const KIND_LABELS: Record<Action['kind'], string> = {
  other: 'Description',
  'melee-attack': 'Melee attack',
  'ranged-attack': 'Ranged attack',
  'melee-or-ranged-attack': 'Melee or ranged attack',
  save: 'Saving throw',
};

type Damage = NonNullable<Action['damage']>[number];

/** One of an action's damage rolls, the damage fields as a row, and the × that takes it out. */
function ActionDamage({ name, damage, rider, mods, onChange, onRemove, order }: { name: string; damage: Damage; order: ComponentChildren; rider: boolean; mods: Record<Ability, number> | undefined; onChange: (damage: Damage) => void; onRemove: () => void }) {
  const { dice, amount, bonus, ...rest } = damage;
  return (
    <div class="page-damage-row" role="group" aria-label={name}>
      <div class="page-inline-row">
        {rider && <span>plus</span>}
        <DamageFields
          name={name}
          layout="row"
          allows={{ ability: true, adjust: true, fixed: true, words: true, condition: rider }}
          modifier={(damage.ability && mods?.[damage.ability]) || 0}
          value={{ ...rest, dice: dice ?? amount ?? 1, ...(bonus !== undefined && { adjust: bonus }) }}
          onChange={({ dice: rolled, adjust, ability, type, ...kept }) =>
            onChange({
              ...kept,
              ...(typeof rolled === 'number' ? { amount: rolled } : { dice: rolled }),
              ...(ability && { ability: ability as Ability }),
              ...(type && { type: type as NonNullable<Damage['type']> }),
              ...(adjust !== undefined && { bonus: adjust }),
            })
          }
        />
      </div>
      <span class="page-row-actions">
        {order}
        <RemoveButton label={`Remove ${name}`} onClick={onRemove} />
      </span>
    </div>
  );
}

/** What each list's entries can be. A trait describes something always true of the creature, or a save it forces; it is never an attack. */
export const LIST_KINDS: Record<string, readonly Action['kind'][]> = {
  traits: ['other', 'save'],
  actions: ['melee-attack', 'ranged-attack', 'melee-or-ranged-attack', 'save', 'other'],
};
const OTHER_KINDS: readonly Action['kind'][] = ['other', 'save', 'melee-attack', 'ranged-attack', 'melee-or-ranged-attack'];

/** The kinds list `list` offers, the first being what a new entry starts as. */
export const kindsFor = (list: string): readonly Action['kind'][] => LIST_KINDS[list] ?? OTHER_KINDS;

/** The action fields each kind uses; the schema forbids the rest. */
export const KIND_FIELDS: Record<Action['kind'], readonly string[]> = {
  'melee-attack': ['ability', 'adjust', 'reach', 'attackNote', 'damage', 'onHit'],
  'ranged-attack': ['ability', 'adjust', 'range', 'attackNote', 'damage', 'onHit'],
  'melee-or-ranged-attack': ['ability', 'adjust', 'reach', 'range', 'attackNote', 'damage', 'onHit'],
  save: ['ability', 'adjust', 'save', 'damage', 'onFailure', 'onSuccess', 'onFailureOrSuccess'],
  other: ['text'],
};

/** An action with its kind changed: what the author wrote stays where the new kind has a place for it, and the rest starts at the new kind's defaults. */
export function withKind(action: Action, kind: Action['kind']): Action {
  const untouched = blankAction(action.kind) as unknown as Record<string, unknown>;
  const kept = Object.entries(action).filter(
    ([key, value]) => ['name', 'recharge', 'uses'].includes(key) || (KIND_FIELDS[kind].includes(key) && JSON.stringify(value) !== JSON.stringify(untouched[key])),
  );
  return { ...blankAction(kind), ...Object.fromEntries(kept), kind } as Action;
}

/** An attack made with another ability: damage that added the old one adds the new one. */
export const withAbility = (action: Action, ability: Ability): Action => ({
  ...action,
  ability,
  ...(action.kind !== 'save' && action.damage && { damage: action.damage.map((d) => (d.ability !== undefined && d.ability === action.ability ? { ...d, ability } : d)) }),
});

/**
 * The attack `action` is as the weapon it's named for: the weapon's die, damage type, reach or range, and ability. The
 * number of dice stays the author's, though never fewer than the weapon rolls, and so do a longer reach, a two-handed
 * die, and everything past the first roll.
 */
export function weaponAttack(action: Action, weapon: WeaponRow, mods: Record<Ability, number> | undefined): Action {
  const kind: Action['kind'] = weapon.ranged ? 'ranged-attack' : weapon.range ? 'melee-or-ranged-attack' : 'melee-attack';
  const next = withKind(action, kind);
  // A finesse weapon takes the better of Strength and Dexterity, and Dexterity when they're even.
  const better: Ability = (mods?.str ?? 0) > (mods?.dex ?? 0) ? 'str' : 'dex';
  const ability: Ability = weapon.finesse ? better : weapon.ranged ? 'dex' : 'str';

  const [first, ...rest] = next.damage ?? [];
  const { dice, amount: _, ...roll } = first ?? {};
  const [count, die] = (weapon.damage.dice ?? '').split('d').map(Number) as [number, number];
  const [own, ownDie] = (dice ?? '').split('d').map(Number) as [number, number];
  const rolled = weapon.damage.dice
    ? { dice: `${Math.max(own || 1, count)}d${weapon.versatile === `1d${ownDie}` ? ownDie : die}` }
    : { amount: weapon.damage.flat ?? 1 };
  const damage = [{ ...roll, ...rolled, ability, type: weapon.damage.type as NonNullable<Damage['type']> }, ...rest];

  const { reach: __, range: ___, ...attack } = next;
  return {
    ...attack,
    ability,
    ...(!weapon.ranged && { reach: Math.max(action.reach ?? 5, weapon.reach ? 10 : 5) }),
    ...(weapon.range && { range: { ...weapon.range } }),
    damage,
  } as Action;
}

/** A value's JSON with its keys in order, to compare two actions by what they hold. */
const settled = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v));

type Prose = 'attackNote' | 'onHit' | 'onFailure' | 'onSuccess' | 'onFailureOrSuccess';
const PROSE_LABELS: Record<Prose, string> = { attackNote: 'Attack note', onHit: 'On a hit', onFailure: 'On a failure', onSuccess: 'On a success', onFailureOrSuccess: 'Failure or success' };

/** The area form over whom a save targets, which stay plain words. */
function TargetsArea({ targets, onChange }: { targets: string; onChange: (targets: string) => void }) {
  const id = useId();
  const { spec, values, put } = targetsArea(targets);
  return (
    <Popover id={id} label="Area" class="page-popover" buttonClass="button button--ghost" trigger={values ? 'Area' : '+ Area'}>
      {(close) => (
        <SlotEditor
          label="Area"
          spec={spec}
          {...(values && { values })}
          onFill={(area) => {
            onChange(put(area));
            close();
          }}
        />
      )}
    </Popover>
  );
}

export interface ActionFieldsProps {
  path: string;
  /** The list it's in, which decides the kinds it can be. */
  list: string;
  action: Action;
  derived: DerivedCreature | undefined;
  onChange: (action: Action) => void;
  /** The creature's gear, and how to take an attack as its weapon, which puts the weapon there. */
  weapons?: { gear: CreatureStats['gear']; take: (action: Action, key: string) => void };
}

export default function ActionFields({ path, list, action, derived, onChange, weapons }: ActionFieldsProps) {
  const rows = useContext(SuggestContext)?.weapons;

  /** Optional prose the author has asked for but not written yet. */
  const [asked, setAsked] = useState<ReadonlySet<Prose>>(new Set());
  const set = (patch: Partial<Action>) => onChange({ ...action, ...patch });
  const uses = (field: string) => KIND_FIELDS[action.kind].includes(field);
  const kinds = kindsFor(list);
  const mod = (action.ability && derived?.abilityMods[action.ability]) || 0;
  const pb = derived?.pb ?? 0;
  // A trait is never an attack.
  const weapon = weapons && kinds.includes('melee-attack') ? namedWeapon(action.name, rows ?? []) : undefined;
  const armed = weapon && weaponAttack(action, weapon, derived?.abilityMods);
  const carried = weapons?.gear?.some((item) => typeof item !== 'string' && item.ref === weapon?.key);
  const offered = weapon && armed && (!carried || settled(armed) !== settled(action));
  const damage = action.damage ?? [];
  const setDamage = (next: typeof damage) => set({ damage: next.length ? next : undefined });

  /** An emptied text stays asked for, so its box stays until its × takes it out. */
  const write = (field: Prose) => (value: string | undefined) => {
    setAsked(new Set([...asked, field]));
    set({ [field]: value });
  };
  const drop = (field: Prose) => () => {
    setAsked(new Set([...asked].filter((each) => each !== field)));
    set({ [field]: undefined });
  };
  const waiting = (Object.keys(PROSE_LABELS) as Prose[]).filter((field) => uses(field) && action[field] === undefined && !asked.has(field));
  const prose = (field: Exclude<Prose, 'attackNote'>) =>
    uses(field) && !waiting.includes(field) && <RemovableText key={field} label={PROSE_LABELS[field]} path={`${path}.${field}`} prose="rules" value={action[field]} onChange={write(field)} onRemove={drop(field)} />;

  const setTargets = (targets: string | undefined) => set({ save: { ability: action.save?.ability ?? 'dex', targets: targets ?? '' } });
  const abilityPick = (label: string) => (
    <>
      from <ListPick label={label} path={`${path}.ability`} value={action.ability ?? ''} options={ABILITY_OPTIONS} onChange={(ability) => onChange(withAbility(action, ability as Ability))} />
    </>
  );
  return (
    <Fields>
      <Field label="Name">
        <EditText label="Name" path={`${path}.name`} value={action.name} placeholder="Name" onChange={(name) => set({ name: name ?? '' })} />
        <ListPick
          label="Kind"
          path={`${path}.kind`}
          value={action.kind}
          options={(kinds.includes(action.kind) ? kinds : [action.kind, ...kinds]).map((value) => ({ value, label: KIND_LABELS[value] }))}
          onChange={(kind) => onChange(withKind(action, kind as Action['kind']))}
        />
      </Field>
      {offered && (
        <div class="page-chip-group">
          <Button onClick={(event) => (keepFocus(event.currentTarget), weapons!.take(armed, weapon.key))}>Use {weapon.name}</Button>
        </div>
      )}
      {uses('reach') || uses('range') ? (
        <Field label="Attack">
          <span class="page-inline-group">
            <Adjusted label="Attack bonus" path={`${path}.adjust`} derived={attackBonus(pb, mod)} adjust={action.adjust} onChange={(adjust) => set({ adjust })} />
            {abilityPick('Attack ability')}
          </span>
          {uses('reach') && (
            <span>
              reach <Scrub label="Reach (ft)" path={`${path}.reach`} value={action.reach ?? 5} min={5} max={300} step={5} onChange={(reach) => set({ reach })} /> ft.
            </span>
          )}
          {uses('range') && (
            <span>
              range <Scrub label="Range (ft)" path={`${path}.range`} value={action.range?.normal ?? 5} min={5} max={1000} step={5} onChange={(normal) => set({ range: { ...action.range, normal } })} />
              {action.range?.long === undefined && ' ft. '}
              <Optional
                label="Long range"
                present={action.range?.long !== undefined}
                onAdd={() => set({ range: { normal: action.range?.normal ?? 5, long: (action.range?.normal ?? 5) * 4 } })}
                onRemove={() => set({ range: { normal: action.range?.normal ?? 5 } })}
              >
                /
                <Scrub label="Long range (ft)" value={action.range?.long ?? 5} min={5} max={4000} step={5} onChange={(long) => set({ range: { normal: action.range?.normal ?? 5, long } })} /> ft.
              </Optional>
            </span>
          )}
        </Field>
      ) : null}
      {uses('save') && (
        <>
          <Field label="Save">
            <ListPick label="Save" path={`${path}.save.ability`} value={action.save?.ability ?? 'dex'} options={ABILITY_OPTIONS} onChange={(ability) => set({ save: { targets: '', ...action.save, ability: ability as Ability } })} />
            <span class="page-inline-group">
              <Adjusted label="Save DC" path={`${path}.adjust`} derived={saveDc(pb, mod)} adjust={action.adjust} format={(n) => `DC ${n}`} onChange={(adjust) => set({ adjust })} />
              {abilityPick('DC ability')}
            </span>
          </Field>
          <Field label="Targets">
            <EditText label="Targets" path={`${path}.save.targets`} value={action.save?.targets} placeholder="such as each creature in a 15-foot Cone" onChange={setTargets} />
            <TargetsArea targets={action.save?.targets ?? ''} onChange={setTargets} />
          </Field>
        </>
      )}
      {uses('damage') && damage.length > 0 && (
        <Field label="Damage">
          <div class="page-ref-rows" data-control-path={`${path}.damage`}>
            {damage.map((d, i) => (
              <ActionDamage
                key={i}
                name={`Damage ${i + 1}`}
                damage={d}
                rider={i > 0}
                order={damage.length > 1 && (
                  <MoveButtons
                    follow
                    name={(at) => `damage ${at + 1}`}
                    index={i}
                    count={damage.length}
                    // A rider's condition has no place on the first roll.
                    blocked={{ earlier: i === 1 && d.condition !== undefined, later: i === 0 && damage[1]?.condition !== undefined }}
                    onMove={(to) => setDamage(move(damage, i, to))}
                  />
                )}
                mods={derived?.abilityMods}
                onChange={(next) => setDamage(damage.map((it, at) => (at === i ? next : it)))}
                // The first roll takes no condition, so the rider that becomes it drops its own.
                onRemove={() => setDamage(damage.filter((_, at) => at !== i).map((it, at) => (at === 0 ? { ...it, condition: undefined } : it)))}
              />
            ))}
          </div>
        </Field>
      )}
      <UsesField path={`${path}.uses`} value={action.uses} onChange={(next) => set({ uses: next })} />
      <RechargeField path={`${path}.recharge`} value={action.recharge} onChange={(recharge) => set({ recharge: recharge as Action['recharge'] })} />
      {uses('attackNote') && !waiting.includes('attackNote') && (
        <Field label={PROSE_LABELS.attackNote}>
          <RemovableText label={PROSE_LABELS.attackNote} path={`${path}.attackNote`} value={action.attackNote} placeholder="such as with Advantage if…" onChange={write('attackNote')} onRemove={drop('attackNote')} />
        </Field>
      )}
      {prose('onHit')}
      {prose('onFailure')}
      {prose('onSuccess')}
      {prose('onFailureOrSuccess')}
      {uses('text') && <EditText label="Text" path={`${path}.text`} prose="rules" value={action.text} onChange={(text) => set({ text: text ?? '' })} />}
      {(uses('damage') || waiting.length > 0) && (
        <div class="page-chip-group">
          {uses('damage') && <GhostAdd label={damage.length ? 'More damage' : 'Damage'} onAdd={() => setDamage([...damage, { dice: '1d6', type: damage.at(-1)?.type ?? 'slashing' }])} />}
          {waiting.map((field) => (
            <GhostAdd key={field} label={PROSE_LABELS[field]} onAdd={() => setAsked(new Set([...asked, field]))} />
          ))}
        </div>
      )}
    </Fields>
  );
}
