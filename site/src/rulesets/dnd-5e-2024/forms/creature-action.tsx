// The fields of one trait, action, bonus action, reaction, or legendary action, as its editor card holds them
// (docs/site/create.md#the-creature-form). They follow the action's kind.
import type { Ability, Action } from '#rulesets/dnd-5e-2024/types.ts';
import Button from '#site/components/shared/Button.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import type { ComponentChildren } from 'preact';
import { name as word } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { ABILITY_OPTIONS, DAMAGE_OPTIONS, signedText } from './creature-options.ts';
import { blankAction } from './creature.ts';

const KINDS = [
  { value: 'melee-attack', label: 'Melee attack' },
  { value: 'ranged-attack', label: 'Ranged attack' },
  { value: 'melee-or-ranged-attack', label: 'Melee or ranged attack' },
  { value: 'save', label: 'Saving throw' },
  { value: 'other', label: 'Other' },
] as const;
const RECHARGES = ['4-6', '5-6', '6', 'short-or-long-rest', 'long-rest'] as const;

/** The action fields each kind uses; the schema forbids the rest. */
export const KIND_FIELDS: Record<Action['kind'], readonly string[]> = {
  'melee-attack': ['ability', 'adjust', 'reach', 'attackNote', 'damage', 'onHit'],
  'ranged-attack': ['ability', 'adjust', 'range', 'attackNote', 'damage', 'onHit'],
  'melee-or-ranged-attack': ['ability', 'adjust', 'reach', 'range', 'attackNote', 'damage', 'onHit'],
  save: ['ability', 'adjust', 'save', 'damage', 'onFailure', 'onSuccess', 'onFailureOrSuccess'],
  other: ['text'],
};

/** An action with its kind changed: the fields the new kind forbids go, the ones it requires start at a default. */
export function withKind(action: Action, kind: Action['kind']): Action {
  const base = blankAction(kind) as unknown as Record<string, unknown>;
  const kept = Object.fromEntries(Object.entries(action).filter(([key]) => ['name', 'recharge', 'uses'].includes(key) || KIND_FIELDS[kind].includes(key)));
  return { ...base, ...kept, kind } as unknown as Action;
}

type Damage = NonNullable<Action['damage']>[number];

/** A labeled row of a card. */
export const Field = ({ label, children }: { label: string; children: ComponentChildren }) => (
  <div class="page-card-row">
    <span class="page-card-label">{label}</span>
    <span class="page-inline-row">{children}</span>
  </div>
);

function DamageRows({ path, damage, onChange }: { path: string; damage: Damage[]; onChange: (damage: Damage[] | undefined) => void }) {
  const set = (i: number, patch: Partial<Damage>) => onChange(damage.map((d, at) => (at === i ? { ...d, ...patch } : d)));
  return (
    <div class="page-ref-rows" role="group" aria-label="Damage" data-control-path={path}>
      <span class="page-card-label">Damage</span>
      {damage.map((d, i) => {
        const name = `Damage ${i + 1}`;
        return (
          <div key={i} class="page-ref-rows__row">
            {i > 0 && <span>plus</span>}
            <EditText label={`${name} dice`} value={d.dice} placeholder="2d6" onChange={(dice) => set(i, { dice })} />
            <span class="page-inline-group">
              + <ListPick label={`${name} ability modifier`} value={d.ability ?? ''} placeholder="no modifier" options={ABILITY_OPTIONS} onChange={(a) => set(i, { ability: (a || undefined) as Ability | undefined })} />
            </span>
            <span class="page-inline-group">
              bonus <Scrub label={`${name} bonus`} value={d.bonus ?? 0} min={-20} max={20} format={signedText} onChange={(bonus) => set(i, { bonus: bonus || undefined })} />
            </span>
            <span class="page-inline-group">
              flat <Scrub label={`${name} flat amount`} value={d.amount ?? 0} min={0} max={999} format={(n) => (n ? String(n) : '—')} onChange={(amount) => set(i, { amount: amount || undefined })} />
            </span>
            <ListPick label={`${name} type`} value={d.type ?? ''} placeholder="no type" options={DAMAGE_OPTIONS} onChange={(type) => set(i, { type: (type || undefined) as Damage['type'] })} />
            <EditText label={`${name} type note`} value={d.note} placeholder="Type note" onChange={(note) => set(i, { note })} />
            {i > 0 && <EditText label={`${name} condition`} value={d.condition} placeholder="When it applies" onChange={(condition) => set(i, { condition })} />}
            <Button variant="ghost" label={`Remove ${name}`} onClick={() => onChange(damage.length > 1 ? damage.filter((_, at) => at !== i) : undefined)}>
              ×
            </Button>
          </div>
        );
      })}
      <GhostAdd label={damage.length ? 'Damage rider' : 'Damage'} onAdd={() => onChange([...damage, { dice: '1d6', type: 'slashing' } as Damage])} />
    </div>
  );
}

export default function ActionFields({ path, action, onChange }: { path: string; action: Action; onChange: (action: Action) => void }) {
  const set = (patch: Partial<Action>) => onChange({ ...action, ...patch });
  const uses = (field: string) => KIND_FIELDS[action.kind].includes(field);
  const prose = (field: 'onHit' | 'onFailure' | 'onSuccess' | 'onFailureOrSuccess', label: string) =>
    uses(field) && <EditText label={label} path={`${path}.${field}`} prose value={action[field]} onChange={(value) => set({ [field]: value })} />;
  return (
    <div class="page-card-fields page-card-fields--stretch">
      <Field label="Name">
        <EditText label="Name" path={`${path}.name`} value={action.name} placeholder="Name" onChange={(name) => set({ name: name ?? '' })} />
      </Field>
      <Field label="Kind">
        <ListPick label="Kind" path={`${path}.kind`} value={action.kind} options={KINDS} onChange={(kind) => onChange(withKind(action, kind as Action['kind']))} />
      </Field>
      <Field label="Recharge">
        <ListPick label="Recharge" path={`${path}.recharge`} value={action.recharge ?? ''} placeholder="none" options={RECHARGES.map((r) => ({ value: r, label: word('recharge', r) }))} onChange={(recharge) => set({ recharge: (recharge || undefined) as Action['recharge'] })} />
      </Field>
      <Field label="Uses">
        <EditText label="Uses" path={`${path}.uses`} value={action.uses} placeholder="such as 3/day" onChange={(value) => set({ uses: value })} />
      </Field>
      {uses('ability') && (
        <Field label={action.kind === 'save' ? 'DC ability' : 'Attack ability'}>
          <ListPick label={action.kind === 'save' ? 'DC ability' : 'Attack ability'} path={`${path}.ability`} value={action.ability ?? ''} placeholder="Choose…" options={ABILITY_OPTIONS} onChange={(ability) => set({ ability: (ability || undefined) as Ability | undefined })} />
          adjust <Scrub label="Adjust" path={`${path}.adjust`} value={action.adjust ?? 0} min={-20} max={20} format={signedText} onChange={(adjust) => set({ adjust: adjust || undefined })} />
        </Field>
      )}
      {uses('reach') && (
        <Field label="Reach">
          <Scrub label="Reach (ft)" path={`${path}.reach`} value={action.reach ?? 5} min={5} max={300} step={5} onChange={(reach) => set({ reach })} /> ft.
        </Field>
      )}
      {uses('range') && (
        <Field label="Range">
          <Scrub label="Range (ft)" path={`${path}.range`} value={action.range?.normal ?? 5} min={5} max={1000} step={5} onChange={(normal) => set({ range: { ...action.range, normal } })} /> ft., long{' '}
          <Scrub label="Long range (ft)" value={action.range?.long ?? 0} min={0} max={4000} step={5} format={(n) => (n ? String(n) : '—')} onChange={(long) => set({ range: { normal: action.range?.normal ?? 5, long: long || undefined } })} /> ft.
        </Field>
      )}
      {uses('attackNote') && (
        <Field label="Attack note">
          <EditText label="Attack note" path={`${path}.attackNote`} value={action.attackNote} placeholder="none" onChange={(attackNote) => set({ attackNote })} />
        </Field>
      )}
      {uses('save') && (
        <>
          <Field label="Save">
            <ListPick label="Save" path={`${path}.save.ability`} value={action.save?.ability ?? 'dex'} options={ABILITY_OPTIONS} onChange={(ability) => set({ save: { targets: '', ...action.save, ability: ability as Ability } })} />
          </Field>
          <Field label="Targets">
            <EditText label="Targets" path={`${path}.save.targets`} value={action.save?.targets} placeholder="such as each creature in a 15-foot Cone" onChange={(targets) => set({ save: { ability: action.save?.ability ?? 'dex', targets: targets ?? '' } })} />
          </Field>
        </>
      )}
      {uses('damage') && <DamageRows path={`${path}.damage`} damage={action.damage ?? []} onChange={(damage) => set({ damage })} />}
      {prose('onHit', 'On a hit')}
      {prose('onFailure', 'On a failure')}
      {prose('onSuccess', 'On a success')}
      {prose('onFailureOrSuccess', 'Failure or success')}
      {uses('text') && <EditText label="Text" path={`${path}.text`} prose value={action.text} onChange={(text) => set({ text: text ?? '' })} />}
    </div>
  );
}
