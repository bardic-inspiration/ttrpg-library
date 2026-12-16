// The creature form's fields (docs/site/create.md#the-creature-form): one section per rail entry, each property of the
// creature schema a control. The draft's stats are edited in place of a copy, so what the form shows is what is written.
import type { ComponentChildren } from 'preact';
import type { Action, Ability, CreatureStats, DerivedCreature, Proficiency, RefOrText } from '#rulesets/dnd-5e-2024/types.ts';
import { ChipList, OptionalNumber, RefField, SelectField, TextField, cap, type LibraryRecord, type RefValue } from '#site/components/create/fields.tsx';
import { Chip, Toggle } from '#site/components/shared/Controls.tsx';
import NumberField from '#site/components/shared/NumberField.tsx';
import RepeatList from '#site/components/shared/RepeatList.tsx';
import Slider from '#site/components/shared/Slider.tsx';
import RulesTextBody from '#site/components/templates/parts/RulesTextBody.tsx';
import Suggest from '#site/components/create/Suggest.tsx';
import LockToggle, { lockItem } from '#site/components/create/LockToggle.tsx';
import { actionBlock } from '../lib/creature.ts';
import { blankAction } from './creature.ts';
import type { FormProps } from './types.ts';

const SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'] as const;
const TYPES = ['aberration', 'beast', 'celestial', 'construct', 'dragon', 'elemental', 'fey', 'fiend', 'giant', 'humanoid', 'monstrosity', 'ooze', 'plant', 'undead'] as const;
const ABILITIES: readonly Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const DAMAGE_TYPES = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'] as const;
const SKILLS = ['acrobatics', 'animal-handling', 'arcana', 'athletics', 'deception', 'history', 'insight', 'intimidation', 'investigation', 'medicine', 'nature', 'perception', 'performance', 'persuasion', 'religion', 'sleight-of-hand', 'stealth', 'survival'] as const;
const KINDS = ['melee-attack', 'ranged-attack', 'melee-or-ranged-attack', 'save', 'other'] as const;
const RECHARGES = ['4-6', '5-6', '6', 'short-or-long-rest', 'long-rest'] as const;
const CRS = [0, 0.125, 0.25, 0.5, ...Array.from({ length: 30 }, (_, i) => i + 1)];
const CR_LABELS: Record<number, string> = { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' };
const crLabel = (cr: number) => CR_LABELS[cr] ?? String(cr);
const abilityName = (ability: string) => ability.toUpperCase();

/** The action fields each kind uses; the schema forbids the rest. */
const KIND_FIELDS: Record<Action['kind'], readonly string[]> = {
  'melee-attack': ['ability', 'adjust', 'reach', 'attackNote', 'damage', 'onHit'],
  'ranged-attack': ['ability', 'adjust', 'range', 'attackNote', 'damage', 'onHit'],
  'melee-or-ranged-attack': ['ability', 'adjust', 'reach', 'range', 'attackNote', 'damage', 'onHit'],
  save: ['ability', 'adjust', 'save', 'damage', 'onFailure', 'onSuccess', 'onFailureOrSuccess'],
  other: ['text'],
};

/** An action with its kind changed: the fields the new kind forbids go, the ones it requires start at a default. */
function withKind(action: Action, kind: Action['kind']): Action {
  const base = blankAction(kind) as unknown as Record<string, unknown>;
  const kept = Object.fromEntries(Object.entries(action).filter(([key]) => ['name', 'recharge', 'uses'].includes(key) || KIND_FIELDS[kind].includes(key)));
  return { ...base, ...kept, kind } as unknown as Action;
}

interface Ctx {
  library: LibraryRecord[];
  derived: DerivedCreature | undefined;
}

type Damage = NonNullable<Action['damage']>[number];

function DamageRows({ id, damage, onChange }: { id: string; damage: Damage[]; onChange: (damage: Damage[] | undefined) => void }) {
  const set = (i: number, patch: Partial<Damage>) => onChange(damage.map((d, at) => (at === i ? { ...d, ...patch } : d)));
  return (
    <RepeatList
      label="Damage"
      noun="damage"
      items={damage}
      create={() => ({ dice: '1d6', type: 'slashing' }) as Damage}
      onChange={(next) => onChange(next.length ? next : undefined)}
      summary={(d, i) => `${i === 0 ? '' : 'plus '}${d.dice ?? d.amount ?? ''} ${d.type ?? d.note ?? ''}${d.condition ? ` ${d.condition}` : ''}`}
      render={(d, i) => (
        <>
          <TextField label="Dice" hint="Such as 2d6" value={d.dice} onChange={(dice) => set(i, { dice })} />
          <OptionalNumber id={`${id}-d${i}-amount`} label="Flat amount" value={d.amount} min={1} max={999} start={1} onChange={(amount) => set(i, { amount })} />
          <SelectField label="Ability modifier" value={d.ability} options={ABILITIES} none="None" format={abilityName} onChange={(ability) => set(i, { ability })} />
          <OptionalNumber id={`${id}-d${i}-bonus`} label="Bonus" value={d.bonus} min={-20} max={20} start={1} onChange={(bonus) => set(i, { bonus: bonus === 0 ? undefined : bonus })} />
          <SelectField label="Type" value={d.type} options={DAMAGE_TYPES} none="None" onChange={(type) => set(i, { type })} />
          <TextField label="Type note" hint="In place of a type" value={d.note} onChange={(note) => set(i, { note })} />
          {i > 0 && <TextField label="Condition" hint="When the rider applies" value={d.condition} onChange={(condition) => set(i, { condition })} />}
        </>
      )}
    />
  );
}

function ActionFields({ id, action, onChange }: { id: string; action: Action; onChange: (action: Action) => void }) {
  const set = (patch: Partial<Action>) => onChange({ ...action, ...patch });
  const uses = (field: string) => KIND_FIELDS[action.kind].includes(field);
  return (
    <>
      <TextField label="Name" value={action.name} onChange={(name) => set({ name: name ?? '' })} />
      <SelectField label="Kind" value={action.kind} options={KINDS} onChange={(kind) => kind && onChange(withKind(action, kind))} />
      <SelectField label="Recharge" value={action.recharge} options={RECHARGES} none="None" format={(r) => r.replace(/-/g, ' ')} onChange={(recharge) => set({ recharge })} />
      <TextField label="Uses" hint="Such as 3/day" value={action.uses} onChange={(value) => set({ uses: value })} />
      {uses('ability') && <SelectField label={action.kind === 'save' ? 'DC ability' : 'Attack ability'} value={action.ability} options={ABILITIES} format={abilityName} onChange={(ability) => set({ ability })} />}
      {uses('adjust') && <OptionalNumber id={`${id}-adjust`} label="Adjust" value={action.adjust} min={-20} max={20} start={1} onChange={(adjust) => set({ adjust: adjust === 0 ? undefined : adjust })} />}
      {uses('reach') && <NumberField id={`${id}-reach`} label="Reach (ft)" value={action.reach ?? 5} min={5} max={300} onChange={(reach) => set({ reach })} />}
      {uses('range') && (
        <>
          <NumberField id={`${id}-range`} label="Range (ft)" value={action.range?.normal ?? 5} min={5} max={1000} onChange={(normal) => set({ range: { ...action.range, normal } })} />
          <OptionalNumber id={`${id}-long`} label="Long range (ft)" value={action.range?.long} min={5} max={4000} start={(action.range?.normal ?? 5) * 4} onChange={(long) => set({ range: { normal: action.range?.normal ?? 5, long } })} />
        </>
      )}
      {uses('attackNote') && <TextField label="Attack note" value={action.attackNote} onChange={(attackNote) => set({ attackNote })} />}
      {uses('save') && (
        <>
          <SelectField label="Save" value={action.save?.ability} options={ABILITIES} format={abilityName} onChange={(ability) => ability && set({ save: { targets: '', ...action.save, ability } })} />
          <TextField label="Targets" hint="Such as each creature in a 15-foot Cone" value={action.save?.targets} onChange={(targets) => set({ save: { ability: action.save?.ability ?? 'dex', targets: targets ?? '' } })} />
        </>
      )}
      {uses('damage') && <DamageRows id={id} damage={action.damage ?? []} onChange={(damage) => set({ damage })} />}
      {uses('onHit') && <TextField label="On a hit" rows={2} value={action.onHit} onChange={(onHit) => set({ onHit })} />}
      {uses('onFailure') && <TextField label="On a failure" rows={2} value={action.onFailure} onChange={(onFailure) => set({ onFailure })} />}
      {uses('onSuccess') && <TextField label="On a success" rows={2} value={action.onSuccess} onChange={(onSuccess) => set({ onSuccess })} />}
      {uses('onFailureOrSuccess') && <TextField label="Failure or success" rows={2} value={action.onFailureOrSuccess} onChange={(onFailureOrSuccess) => set({ onFailureOrSuccess })} />}
      {uses('text') && <TextField label="Text" rows={4} value={action.text} onChange={(text) => set({ text: text ?? '' })} />}
    </>
  );
}

/** An action's printed line, as the stat block prints it. */
function ActionLine({ action, derived, index, list }: { action: Action; derived: DerivedCreature | undefined; index: number; list: 'traits' | 'actions' | 'bonusActions' | 'reactions' | 'legendary' }) {
  if (!derived) return <>{action.name || 'Unnamed'}</>;
  try {
    const derivedAction = list === 'legendary' ? derived.legendaryActions?.items[index] : derived[list]?.[index];
    const block = actionBlock(action, derivedAction, derived);
    return <RulesTextBody label={block.name || 'Unnamed'} text={block.body} />;
  } catch {
    return <>{action.name || 'Unnamed'}</>;
  }
}

function ActionSection({ id, title, list, stats, ctx, update }: { id: string; title: string; list: 'traits' | 'actions' | 'bonusActions' | 'reactions'; stats: CreatureStats; ctx: Ctx; update: (patch: Partial<CreatureStats>) => void }) {
  return (
    <Section id={id} title={title}>
      <RepeatList
        label={title}
        field={list}
        lock={lockItem(list, title.toLowerCase().replace(/s$/, ''))}
        noun={title.toLowerCase().replace(/s$/, '')}
        items={stats[list] ?? []}
        create={() => blankAction(list === 'traits' ? 'other' : 'melee-attack')}
        onChange={(items) => update({ [list]: items.length ? items : undefined })}
        summary={(action, i) => <ActionLine action={action} derived={ctx.derived} index={i} list={list} />}
        render={(action, i) => (
          <ActionFields id={`${id}-${i}`} action={action} onChange={(next) => update({ [list]: (stats[list] ?? []).map((a, at) => (at === i ? next : a)) })} />
        )}
      />
    </Section>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ComponentChildren }) {
  return (
    <section class="create-section" id={`create-${id}`}>
      <h2 class="create-section__title">{title}</h2>
      <div class="create-fields">{children}</div>
    </section>
  );
}

const refText = (value: RefOrText): string | RefValue => value as string | RefValue;

function SpellList({ id, label, spells, library, onChange }: { id: string; label: string; spells: RefOrText[] | undefined; library: LibraryRecord[]; onChange: (spells: RefOrText[] | undefined) => void }) {
  return (
    <RepeatList
      label={label}
      noun="spell"
      items={spells ?? []}
      create={() => ''}
      onChange={(next) => onChange(next.length ? next : undefined)}
      summary={(spell) => (typeof spell === 'string' ? spell || 'Unnamed' : (library.find((r) => `${r.type}/${r.id}` === spell.ref)?.name ?? spell.ref))}
      render={(spell, i) => (
        <RefField id={`${id}-${i}`} label="Spell" value={refText(spell)} types={['spell']} library={library} text onChange={(next) => onChange((spells ?? []).map((s, at) => (at === i ? (next as RefOrText) : s)))} />
      )}
    />
  );
}

export default function CreatureForm({ draft, onChange, derived, library = [] }: FormProps) {
  const stats = draft.stats as CreatureStats;
  const d = derived as DerivedCreature | undefined;
  const ctx: Ctx = { library, derived: d?.abilityMods ? d : undefined };
  const update = (patch: Partial<CreatureStats>) => onChange({ ...draft, stats: { ...stats, ...patch } });
  const sizes = stats.size ?? [];
  const speed = stats.speed;
  const senses = stats.senses ?? {};
  const languages = stats.languages;
  const legendary = stats.legendaryActions;
  const spell = stats.spellcasting;
  const crIndex = Math.max(0, CRS.indexOf(stats.cr));

  return (
    <>
      <Section id="basics" title="Basics">
        <TextField label="Name" isName maxLength={80} value={draft.name} onChange={(name) => onChange({ ...draft, name: name ?? '' })} />
        <TextField label="Summary" maxLength={160} value={draft.summary} onChange={(summary) => onChange({ ...draft, summary: summary ?? '' })} />
        <SelectField label="Size" value={sizes[0]} options={SIZES} onChange={(size) => size && update({ size: [size, ...sizes.slice(1)] })} />
        <SelectField label="Or size" value={sizes[1]} options={SIZES.filter((s) => s !== sizes[0])} none="None" onChange={(size) => update({ size: size ? [sizes[0]!, size] : [sizes[0]!] })} />
        <SelectField label="Type" value={stats.creatureType} options={TYPES} onChange={(creatureType) => creatureType && update({ creatureType })} />
        <ChipList label="Descriptors" values={stats.descriptors} onChange={(descriptors) => update({ descriptors })} />
        <SelectField label="Swarm of" value={stats.swarm} options={SIZES} none="Not a swarm" onChange={(swarm) => update({ swarm })} />
        <TextField label="Alignment" value={stats.alignment} onChange={(alignment) => update({ alignment: alignment ?? '' })} />
        <TextField label="Short name" hint="What prose calls it after “The”" value={stats.shortName} onChange={(shortName) => update({ shortName })} />
        <Slider id="create-cr" label="Challenge rating" min={0} max={CRS.length - 1} value={crIndex} valueText={crLabel(stats.cr)} onChange={(i) => update({ cr: CRS[i]! })} />
        <LockToggle path="cr" label="challenge rating" />
        <Suggest field="dpr" />
        <Suggest field="attackBonus" />
        <Suggest field="saveDc" />
        <Toggle checked={stats.lair === true} onChange={(on) => update({ lair: on ? true : undefined })}>Has a lair</Toggle>
      </Section>

      <Section id="defense" title="Defense">
        <NumberField id="create-ac" label="Armor Class" value={stats.ac?.value ?? 10} min={1} max={30} onChange={(value) => update({ ac: { ...stats.ac, value } })} />
        <LockToggle path="ac" label="Armor Class" />
        <Suggest field="ac" />
        <TextField label="Armor note" hint="Such as natural armor" value={stats.ac?.note} onChange={(note) => update({ ac: { value: stats.ac?.value ?? 10, note } })} />
        <NumberField id="create-hd" label="Hit dice" value={stats.hitDice ?? 1} min={1} max={99} onChange={(hitDice) => update({ hitDice })} />
        <LockToggle path="hitDice" label="hit dice" />
        <Suggest field="hp" />
        <SelectField label="Initiative proficiency" value={stats.initiative?.proficiency} options={['proficient', 'expertise'] as Proficiency[]} none="None" onChange={(proficiency) => update({ initiative: { ...stats.initiative, proficiency } })} />
        <OptionalNumber id="create-init-adjust" label="Initiative adjust" value={stats.initiative?.adjust} min={-20} max={20} start={1} onChange={(adjust) => update({ initiative: { ...stats.initiative, adjust: adjust === 0 ? undefined : adjust } })} />
        <ChipList label="Resistances" values={stats.resistances} options={DAMAGE_TYPES} onChange={(resistances) => update({ resistances })} />
        <ChipList label="Vulnerabilities" values={stats.vulnerabilities} options={DAMAGE_TYPES} onChange={(vulnerabilities) => update({ vulnerabilities })} />
        <ChipList label="Damage immunities" values={stats.immunities?.damage} options={DAMAGE_TYPES} onChange={(damage) => update({ immunities: { ...stats.immunities, damage } })} />
        <RepeatList
          label="Condition immunities"
          noun="condition"
          items={stats.immunities?.conditions ?? []}
          create={() => ({ ref: 'condition/charmed' })}
          onChange={(conditions) => update({ immunities: { ...stats.immunities, conditions: conditions.length ? conditions : undefined } })}
          summary={(c) => library.find((r) => `${r.type}/${r.id}` === c.ref)?.name ?? c.ref}
          render={(c, i) => (
            <RefField id={`create-cond-${i}`} label="Condition" value={c} types={['condition']} library={library} onChange={(next) => update({ immunities: { ...stats.immunities, conditions: (stats.immunities?.conditions ?? []).map((x, at) => (at === i ? (next as RefValue) : x)) } })} />
          )}
        />
      </Section>

      <Section id="speed" title="Speed">
        <NumberField id="create-walk" label="Walk (ft)" value={speed?.walk ?? 0} min={0} max={500} onChange={(walk) => update({ speed: { ...speed, walk } })} />
        {(['fly', 'swim', 'climb', 'burrow'] as const).map((mode) => (
          <OptionalNumber key={mode} id={`create-${mode}`} label={`${cap(mode)} (ft)`} value={speed?.[mode]} min={5} max={500} start={30} onChange={(value) => update({ speed: { ...speed, [mode]: value } })} />
        ))}
        <Toggle checked={speed?.hover === true} onChange={(on) => update({ speed: { ...speed, hover: on ? true : undefined } })}>Hover</Toggle>
        <TextField label="Speed note" value={speed?.note} onChange={(note) => update({ speed: { ...speed, note } })} />
      </Section>

      <Section id="abilities" title="Abilities and saves">
        <LockToggle path="abilities" label="ability scores" />
        {ABILITIES.map((ability) => (
          <NumberField key={ability} id={`create-${ability}`} label={abilityName(ability)} value={stats.abilities?.[ability] ?? 10} min={1} max={30} onChange={(value) => update({ abilities: { ...stats.abilities, [ability]: value } })} />
        ))}
        <div class="create-chips" role="group" aria-label="Proficient saves">
          {ABILITIES.map((ability) => {
            const on = stats.saveProficiencies?.includes(ability) ?? false;
            return (
              <Chip key={ability} pressed={on} tone="type" text={`${abilityName(ability)} save`} onChange={(pressed) => {
                const next = ABILITIES.filter((a) => (a === ability ? pressed : stats.saveProficiencies?.includes(a)));
                update({ saveProficiencies: next.length ? next : undefined });
              }} />
            );
          })}
        </div>
      </Section>

      <Section id="skills" title="Skills">
        {SKILLS.map((skill) => {
          const value = stats.skills?.[skill];
          const proficiency = typeof value === 'string' ? value : value?.proficiency;
          const adjust = typeof value === 'object' ? value.adjust : undefined;
          const set = (nextProficiency: Proficiency | undefined, nextAdjust: number | undefined) => {
            const skills = { ...stats.skills };
            if (nextAdjust) skills[skill] = { ...(nextProficiency && { proficiency: nextProficiency }), adjust: nextAdjust };
            else if (nextProficiency) skills[skill] = nextProficiency;
            else delete skills[skill];
            update({ skills: Object.keys(skills).length ? skills : undefined });
          };
          return (
            <div key={skill} class="create-skill">
              <SelectField label={cap(skill)} value={proficiency} options={['proficient', 'expertise'] as Proficiency[]} none="None" onChange={(next) => set(next, adjust)} />
              <OptionalNumber id={`create-skill-${skill}`} label="Adjust" value={adjust} min={-20} max={20} start={1} onChange={(next) => set(proficiency, next === 0 ? undefined : next)} />
            </div>
          );
        })}
      </Section>

      <Section id="senses" title="Senses and languages">
        {(['darkvision', 'blindsight', 'tremorsense', 'truesight'] as const).map((sense) => (
          <OptionalNumber key={sense} id={`create-${sense}`} label={`${cap(sense)} (ft)`} value={senses[sense]} min={1} max={500} start={60} onChange={(value) => update({ senses: { ...senses, [sense]: value } })} />
        ))}
        <TextField label="Senses note" value={senses.note} onChange={(note) => update({ senses: { ...senses, note } })} />
        <ChipList label="Languages spoken" values={languages?.spoken} onChange={(spoken) => update({ languages: { ...languages, spoken: spoken ?? [] } })} />
        <ChipList label="Languages understood" values={languages?.understood} onChange={(understood) => update({ languages: { ...languages, spoken: languages?.spoken ?? [], understood } })} />
        <OptionalNumber id="create-telepathy" label="Telepathy (ft)" value={languages?.telepathy} min={1} max={1000} start={60} onChange={(telepathy) => update({ languages: { ...languages, spoken: languages?.spoken ?? [], telepathy } })} />
        <TextField label="Languages note" value={languages?.note} onChange={(note) => update({ languages: { ...languages, spoken: languages?.spoken ?? [], note } })} />
      </Section>

      <Section id="gear" title="Gear">
        <RepeatList
          label="Gear"
          noun="item"
          items={stats.gear ?? []}
          create={() => ''}
          onChange={(gear) => update({ gear: gear.length ? gear : undefined })}
          summary={(g) => (typeof g === 'string' ? g || 'Unnamed' : `${library.find((r) => `${r.type}/${r.id}` === g.ref)?.name ?? g.ref}${g.count ? ` (${g.count})` : ''}`)}
          render={(g, i) => (
            <RefField id={`create-gear-${i}`} label="Item" value={g} types={['equipment', 'item']} library={library} text count onChange={(next) => update({ gear: (stats.gear ?? []).map((x, at) => (at === i ? next : x)) })} />
          )}
        />
      </Section>

      <ActionSection id="traits" title="Traits" list="traits" stats={stats} ctx={ctx} update={update} />
      <ActionSection id="actions" title="Actions" list="actions" stats={stats} ctx={ctx} update={update} />
      <ActionSection id="bonusActions" title="Bonus actions" list="bonusActions" stats={stats} ctx={ctx} update={update} />
      <ActionSection id="reactions" title="Reactions" list="reactions" stats={stats} ctx={ctx} update={update} />

      <Section id="legendary" title="Legendary actions">
        <Toggle checked={legendary !== undefined} onChange={(on) => update({ legendaryActions: on ? { uses: 3, items: [blankAction()] } : undefined })}>Has legendary actions</Toggle>
        {legendary && (
          <>
            <NumberField id="create-leg-uses" label="Uses" value={legendary.uses} min={1} max={9} onChange={(uses) => update({ legendaryActions: { ...legendary, uses } })} />
            <OptionalNumber id="create-leg-lair" label="Uses in lair" value={legendary.usesInLair} min={1} max={9} start={legendary.uses + 1} onChange={(usesInLair) => update({ legendaryActions: { ...legendary, usesInLair } })} />
            <TextField label="Intro" rows={3} value={legendary.intro} onChange={(intro) => update({ legendaryActions: { ...legendary, intro } })} />
            <RepeatList
              label="Legendary actions"
              field="legendary"
              lock={lockItem('legendary', 'legendary action')}
              noun="legendary action"
              items={legendary.items}
              create={() => blankAction()}
              onChange={(items) => update({ legendaryActions: { ...legendary, items } })}
              summary={(action, i) => <ActionLine action={action} derived={ctx.derived} index={i} list="legendary" />}
              render={(action, i) => <ActionFields id={`create-leg-${i}`} action={action} onChange={(next) => update({ legendaryActions: { ...legendary, items: legendary.items.map((a, at) => (at === i ? next : a)) } })} />}
            />
          </>
        )}
      </Section>

      <Section id="spellcasting" title="Spellcasting">
        <Toggle checked={spell !== undefined} onChange={(on) => update({ spellcasting: on ? { ability: 'wis' } : undefined })}>Casts spells</Toggle>
        <LockToggle path="spellcasting" label="spellcasting" />
        {spell && (
          <>
            <SelectField label="Spellcasting ability" value={spell.ability} options={ABILITIES} format={abilityName} onChange={(ability) => ability && update({ spellcasting: { ...spell, ability } })} />
            <Toggle checked={spell.noSaveDc === true} onChange={(on) => update({ spellcasting: { ...spell, noSaveDc: on ? true : undefined } })}>No spell save DC</Toggle>
            <Toggle checked={spell.includeAttack === true} onChange={(on) => update({ spellcasting: { ...spell, includeAttack: on ? true : undefined } })}>Show spell attack bonus</Toggle>
            <TextField label="No components" hint="Material, Somatic or Material, or spell" value={spell.noComponents} onChange={(noComponents) => update({ spellcasting: { ...spell, noComponents } })} />
            <OptionalNumber id="create-cast-adjust" label="Adjust" value={spell.adjust} min={-20} max={20} start={1} onChange={(adjust) => update({ spellcasting: { ...spell, adjust: adjust === 0 ? undefined : adjust } })} />
            <SpellList id="create-atwill" label="At will" spells={spell.atWill} library={library} onChange={(atWill) => update({ spellcasting: { ...spell, atWill } })} />
            {(['1', '2', '3'] as const).map((tier) => (
              <SpellList key={tier} id={`create-day${tier}`} label={`${tier}/day each`} spells={spell.perDay?.[tier]} library={library} onChange={(spells) => update({ spellcasting: { ...spell, perDay: { ...spell.perDay, [tier]: spells } } })} />
            ))}
            <TextField label="Note" rows={2} value={spell.note} onChange={(note) => update({ spellcasting: { ...spell, note } })} />
          </>
        )}
      </Section>

      <Section id="description" title="Description">
        <TextField label="Description" lore rows={6} value={draft.description} onChange={(description) => onChange({ ...draft, description })} />
      </Section>
    </>
  );
}
