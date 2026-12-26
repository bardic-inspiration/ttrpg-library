// The creature create form's sheet (docs/site/create.md#the-creature-form): the creature stat block, edited in place. Every
// printed line is the detail page's own wording (lib/creature.ts), and every stored value is edited where it prints.
import { parseSlot } from '#lib/slots.ts';
import { useContext, useEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { Action, Ability, CreatureStats, DerivedCreature, Proficiency, SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import { formatCr } from '#lib/format.ts';
import { capitalize } from '#lib/wording/grammar.ts';
import DataTable from '#site/components/shared/DataTable.tsx';
import Facts from '#site/components/shared/Facts.tsx';
import { Chip } from '#site/components/shared/Controls.tsx';
import { tables } from '#rulesets/dnd-5e-2024/index.ts';
import { namedArmor } from '#rulesets/dnd-5e-2024/armor.ts';
import { proficiencyMultiplier } from '#rulesets/dnd-5e-2024/derive.ts';
import { parseToken } from '#rulesets/dnd-5e-2024/tokens.ts';
import Heading from '#site/components/templates/parts/Heading.tsx';
import StatBlock from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import '#site/components/templates/parts/parts.css';
import Suggest from '#site/components/create/Suggest.tsx';
import LockToggle from '#site/components/create/LockToggle.tsx';
import { EditorEnvContext } from '#site/components/create/editor-env.ts';
import { SuggestContext } from '#site/components/create/suggest-env.ts';
import { LockContext } from '#site/components/create/lock-env.ts';
import { ChipSet, CycleChip, ToggleChip } from '#site/components/create/page/Chips.tsx';
import EditText, { EditList, OptionalText } from '#site/components/create/page/EditText.tsx';
import EditableLine, { RemoveFromCard } from '#site/components/create/page/EditableLine.tsx';
import EntryList from '#site/components/create/page/EntryList.tsx';
import { Field, Fields, Optional } from '#site/components/create/page/Field.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import PrintedText from '#site/components/create/page/PrintedText.tsx';
import RefList, { type RefRow } from '#site/components/create/page/RefList.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import {
  abilityRows,
  actionBlock,
  crLine,
  defenseLines,
  gearLine,
  languagesLine,
  legendaryIntro,
  sensesLine,
  shortName,
  skillsLine,
  speedLine,
  spellcastingBlock,
} from '#site/rulesets/dnd-5e-2024/lib/creature.ts';
import { renderInlineMarkdown, type TextRefs } from '#site/lib/entries/markdown.ts';
import type { PropertyLine } from '#site/lib/entries/template.ts';
import { name as word } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import ActionFields, { kindsFor } from './creature-action.tsx';
import { Adjusted } from '#site/components/create/page/Adjusted.tsx';
import { ArmorPick, DashNumber, Feet, SpellRows, ConditionChips } from './creature-fields.tsx';
import { ABILITY_IDS, ABILITY_OPTIONS, ALIGNMENT_OPTIONS, CRS, DAMAGE_OPTIONS, HIT_DIE_SIZE_OPTIONS, SIZES, SIZE_OPTIONS, SKILLS, TYPE_OPTIONS } from './creature-options.ts';
import { blankAction, spellRefs } from './creature.ts';
import { spellcastingShows } from '#rulesets/dnd-5e-2024/hints.ts';
import type { PageProps } from './types.ts';
import { SENSE_ORDER, SPEED_ORDER } from '#site/rulesets/dnd-5e-2024/lib/creature.ts';

type ListKey = 'traits' | 'actions' | 'bonusActions' | 'reactions';

/** What a proficiency chip does, which “from DEX” alone doesn't say. */
const PROFICIENCY_TITLE = 'Proficiency bonus: none, proficient, or expertise';

/** What a line prints, or nothing while the draft can't be read: a half-typed value never takes the sheet down. */
function safe<T>(print: () => T): T | undefined {
  try {
    return print();
  } catch {
    return undefined;
  }
}

/** Prose as it can print now: a value token still being typed reads as its text, rather than stopping the entry from printing. A blank
 * prints as its label. */
const settled = (text: string | undefined): string | undefined =>
  text?.replace(/\{([^{}]*)\}/g, (raw, body: string) => (body.startsWith('ref:') || parseSlot(body) || parseToken(body, tables).token ? raw : body));

const PROSE = ['text', 'onHit', 'onFailure', 'onSuccess', 'onFailureOrSuccess'] as const;
const settledAction = (action: Action): Action => ({ ...action, name: action.name || 'Unnamed', ...Object.fromEntries(PROSE.flatMap((field) => (action[field] === undefined ? [] : [[field, settled(action[field])]]))) });

const printed = (line: PropertyLine | undefined, refs: TextRefs | undefined): ComponentChildren =>
  line && (line.markdown ? <span dangerouslySetInnerHTML={{ __html: renderInlineMarkdown(line.value, refs) }} /> : line.value);

export default function CreatureSheet({ draft, onChange, derived, library = [], open, linked, load }: PageProps) {
  const env = useContext(EditorEnvContext);
  const locks = useContext(LockContext);
  const refs = env?.textRefs;
  const names = refs?.names ?? new Map<string, string>();
  const stats = draft.stats as CreatureStats;
  const d = (derived as unknown as DerivedCreature | undefined)?.abilityMods ? (derived as unknown as DerivedCreature) : undefined;
  const update = (patch: Partial<CreatureStats>) => onChange({ ...draft, stats: { ...stats, ...patch } });
  const sizes = stats.size ?? [];
  const speed = stats.speed;
  const senses = stats.senses ?? {};
  const languages = stats.languages ?? { spoken: [] };
  const legendary = stats.legendaryActions;
  const spell = stats.spellcasting;
  const records = (...types: string[]) => library.filter((r) => types.includes(r.type));
  // The list's own spelling, however the entry was capitalized.
  const alignment = ALIGNMENT_OPTIONS.find((o) => o.value === stats.alignment?.toLowerCase())?.value ?? stats.alignment ?? '';
  const locked = (path: string) => locks?.has(path) === true;
  const suggest = useContext(SuggestContext);

  /** The AC line's note, and in Gear the armor or shield just picked for it, when it isn't there. */
  const wear = (note: string | undefined, worn: string | undefined) => {
    const key = worn ? namedArmor(worn, suggest?.armor ?? [])?.key : undefined;
    const gear = stats.gear ?? [];
    const add = key !== undefined && !gear.some((item) => typeof item !== 'string' && item.ref === key);
    update({ ac: { value: stats.ac?.value ?? 10, note }, ...(add && { gear: [...gear, { ref: key }] }) });
  };

  /** A labeled line whose editor card opens under it; an optional one with nothing to print shows only while open. */
  const line = (path: string, label: string, value: ComponentChildren, editor: ComponentChildren, controls?: readonly string[]) => (
    <>
      <dt>{label}</dt>
      <dd>
        <EditableLine path={path} label={label} {...(controls && { controls })} editor={<Fields>{editor}</Fields>}>
          {value || <span class="page-placeholder">none</span>}
        </EditableLine>
      </dd>
    </>
  );
  const optional = (path: string, has: boolean) => has || open === path;

  const damageChips = (key: 'resistances' | 'vulnerabilities', label: string) => (
    <ChipSet label={label} path={key} options={DAMAGE_OPTIONS} value={stats[key]} other={`Other: ${label}`} onChange={(next) => update({ [key]: next.length ? next : undefined })} />
  );
  const defense = safe(() => defenseLines(stats)) ?? [];
  const defenseValue = (label: string) => printed(defense.find((l) => l.label === label), refs);
  const hasVulnerabilities = Boolean(stats.vulnerabilities?.length);
  const hasResistances = Boolean(stats.resistances?.length);
  const hasImmunities = Boolean(stats.immunities?.damage?.length || stats.immunities?.conditions?.length);
  const hasSkills = Boolean(stats.skills && Object.keys(stats.skills).length);
  const hasGear = Boolean(stats.gear?.length);
  const ghosts = (
    [
      ['skills', 'Skills', hasSkills],
      ['vulnerabilities', 'Vulnerabilities', hasVulnerabilities],
      ['resistances', 'Resistances', hasResistances],
      ['immunities', 'Immunities', hasImmunities],
      ['gear', 'Gear', hasGear],
    ] as const
  ).filter(([path, , has]) => !optional(path, has));

  const rows = safe(() => (d ? abilityRows(stats, d) : undefined));

  const actionItem = (action: Action, derivedAction: DerivedCreature['actions'][number] | undefined, path: string) => {
    const block = d && safe(() => actionBlock(settledAction(action), derivedAction, d));
    const empty = action.kind === 'other' && !action.text;
    return (
      <>
        <PrintedText label={block?.name ?? (action.name || 'Unnamed')} text={block?.body ?? ''} />
        {empty && <span class="page-placeholder">Describe what it does…</span>}
        {locked(path) && <span class="page-inline-note">Locked</span>}
      </>
    );
  };

  type SectionPath = ListKey | 'legendary';
  /** An attack taken as the weapon it's named for, with the weapon added to Gear in the same step. */
  const arm = (items: readonly Action[], list: (next: Action[]) => Partial<CreatureStats>, at: number, action: Action, key: string) => {
    const gear = stats.gear ?? [];
    const carried = gear.some((item) => typeof item !== 'string' && item.ref === key);
    update({ ...list(items.map((item, i) => (i === at ? action : item))), ...(!carried && { gear: [...gear, { ref: key }] }) });
  };
  const actionList = (path: SectionPath, noun: string, items: readonly Action[], listed: (items: Action[]) => Partial<CreatureStats>, derivedList: DerivedCreature['actions'] | undefined, after?: ComponentChildren) => (
    <EntryList<Action>
      path={path}
      label={noun}
      noun={noun}
      items={items}
      onChange={(next) => update(listed(next))}
      summary={(action, i) => actionItem(action, derivedList?.[i], `${path}.${i}`)}
      render={(action, i, change) => (
        <ActionFields
          key={`${path}.${i}`}
          path={`${path}.${i}`}
          list={path}
          action={action}
          derived={d}
          onChange={change}
          weapons={{ gear: stats.gear, take: (next, key) => arm(items, listed, i, next, key) }}
        />
      )}
      actions={(i) => <LockToggle path={`${path}.${i}`} label={`${noun} ${i + 1}`} />}
      {...(after && { after })}
    />
  );

  const addTo = (list: ListKey) => update({ [list]: [...(stats[list] ?? []), blankAction(kindsFor(list)[0])] });
  const sectionHeading = (title: string, add: ComponentChildren) => (
    <div class="creature-sheet__heading">
      <Heading level={3} class="statblock-heading action-list__heading">
        {title}
      </Heading>
      {add}
    </div>
  );
  /** A section that holds something: its heading, with the add at its end, over its entries. */
  const section = (list: ListKey, title: string, noun: string, after?: ComponentChildren) => {
    const items = stats[list] ?? [];
    if (!items.length && !after) return null;
    return (
      <section class="action-list">
        {sectionHeading(title, <GhostAdd label={capitalize(noun)} openPath={`${list}.${items.length}`} onAdd={() => addTo(list)} />)}
        {actionList(list, noun, items, (next) => ({ [list]: next.length ? next : undefined }), d?.[list], after)}
      </section>
    );
  };

  const setSpell = (patch: Partial<NonNullable<CreatureStats['spellcasting']>>) => update({ spellcasting: { ...spell!, ...patch } });
  /** The "Shows" chips as the spells would set them, once every one of them has loaded. */
  const shownBy = (casting: CreatureStats['spellcasting']) => {
    const found = spellRefs(casting).map((ref) => linked?.get(ref)?.stats as SpellStats | undefined);
    if (found.some((s) => s === undefined)) return undefined;
    const { save, attack } = spellcastingShows(found as SpellStats[]);
    return { noSaveDc: save ? undefined : true, includeAttack: attack ? true : undefined };
  };
  // The spellcasting before the author changed its spells, held until the old and new spells load: only a change asks for
  // them. Each chip still reading what the old spells call for follows the new ones; one the author set stays.
  const followed = useRef<CreatureStats['spellcasting']>(undefined);
  const setSpells = (patch: Partial<NonNullable<CreatureStats['spellcasting']>>) => {
    followed.current ??= spell;
    load?.([...spellRefs(followed.current), ...spellRefs({ ...spell!, ...patch })]);
    setSpell(patch);
  };
  useEffect(() => {
    const before = followed.current && shownBy(followed.current);
    const after = before && spell && shownBy(spell);
    if (!after) return;
    followed.current = undefined;
    if (locked('spellcasting')) return;
    const changed = (['noSaveDc', 'includeAttack'] as const).filter((key) => spell[key] === before[key] && after[key] !== before[key]);
    if (changed.length) setSpell(Object.fromEntries(changed.map((key) => [key, after[key]])));
  }, [spellRefs(spell).join(' '), linked]);
  const spellBlock = spell && d && safe(() => spellcastingBlock({ ...stats, spellcasting: { ...spell, note: settled(spell.note) } }, d, names, draft.name.trim() || 'creature', true));
  const spellcasting = spell && (
    <EditableLine
      path="spellcasting"
      label="Spellcasting"
      editor={
        <Fields>
          <Field label="Ability">
            <ListPick label="Spellcasting ability" path="spellcasting.ability" value={spell.ability} options={ABILITY_OPTIONS} onChange={(ability) => setSpell({ ability: ability as Ability })} />
            <Adjusted
              label="Spell save DC"
              path="spellcasting.adjust"
              derived={(d?.spellcasting?.dc ?? 8) - (spell.adjust ?? 0)}
              adjust={spell.adjust}
              format={(n) => `DC ${n}`}
              onChange={(adjust) => setSpell({ adjust })}
            />
          </Field>
          <Field label="Shows">
            <ToggleChip label="Save DC" value={spell.noSaveDc !== true} onChange={(on) => setSpell({ noSaveDc: on ? undefined : true })} />
            <ToggleChip label="Attack bonus" value={spell.includeAttack === true} onChange={(on) => setSpell({ includeAttack: on ? true : undefined })} />
          </Field>
          <Field label="Needs">
            <ListPick
              label="Components"
              path="spellcasting.noComponents"
              value={spell.noComponents ?? ''}
              placeholder="all components"
              options={[{ value: 'Material', label: 'no Material' }, { value: 'Somatic or Material', label: 'no Somatic or Material' }, { value: 'spell', label: 'no components' }]}
              onChange={(value) => setSpell({ noComponents: value || undefined })}
            />
          </Field>
          <Field label="Spells">
            <SpellRows value={spell} records={records('spell')} onChange={setSpells} />
          </Field>
          <OptionalText label="Note" path="spellcasting.note" prose="note" value={spell.note} onChange={(note) => setSpell({ note })} />
        </Fields>
      }
      actions={
        <>
          <LockToggle path="spellcasting" label="spellcasting" />
          <RemoveFromCard path="spellcasting" onRemove={() => update({ spellcasting: undefined })} />
        </>
      }
    >
      <PrintedText label="Spellcasting" text={spellBlock?.body ?? ''} />
      {locked('spellcasting') && <span class="page-inline-note">Locked</span>}
    </EditableLine>
  );
  const missing = (
    [
      ['Trait', 'traits'],
      ['Action', 'actions'],
      ['Bonus action', 'bonusActions'],
      ['Reaction', 'reactions'],
    ] as const
  ).filter(([, list]) => !stats[list]?.length && !(list === 'actions' && spell));

  const crSteps = CRS.map((value) => ({ value, label: formatCr(value) }));
  const crText = d && safe(() => crLine(stats, d).slice(formatCr(stats.cr).length));
  const hp = d?.hp;
  const bonus = hp ? hp.modifier : 0;
  const otherSpeeds = safe(() => speedLine(stats).replace(/^\d+ ft\.(, )?/, ''));

  return (
    <StatBlock name={`${draft.name || 'New creature'} stat block`} type="creature">
      <header class="statblock-header">
        <h2 class="statblock-header__name">
          <EditText name label="Name" path="name" value={draft.name} placeholder="Creature name" onChange={(name) => onChange({ ...draft, name: name ?? '' })} />
        </h2>
        <div class="statblock-header__subtitle page-inline-row">
          <ListPick label="Size" path="size" value={sizes[0] ?? 'medium'} options={HIT_DIE_SIZE_OPTIONS} onChange={(size) => update({ size: [size, ...sizes.slice(1)] as CreatureStats['size'] })} />
          {sizes[1] && <span>or {word('size', sizes[1])}</span>}
          {stats.swarm && <span>Swarm of {word('size', stats.swarm)}</span>}
          <ListPick label="Type" path="creatureType" value={stats.creatureType} options={TYPE_OPTIONS} onChange={(creatureType) => update({ creatureType: creatureType as CreatureStats['creatureType'] })} />
          <span>
            {stats.descriptors?.length ? '(' : ''}
            <EditList label="Descriptors" path="descriptors" value={stats.descriptors} placeholder="tags" onChange={(tags) => update({ descriptors: tags.length ? tags : undefined })} />
            {stats.descriptors?.length ? '),' : ','}
          </span>
          <ListPick label="Alignment" path="alignment" value={alignment} options={ALIGNMENT_OPTIONS} onChange={(next) => update({ alignment: next })} />
          <EditableLine
            path="type"
            label="Second size and swarm"
            controls={['size.1', 'swarm']}
            inline
            editor={
              <Fields>
                <Field label="Or size">
                  <Optional
                    label="Second size"
                    path="size.1"
                    present={sizes[1] !== undefined}
                    onAdd={() => update({ size: [sizes[0] ?? 'medium', sizes[0] === 'small' ? 'medium' : 'small'] as CreatureStats['size'] })}
                    onRemove={() => update({ size: [sizes[0]!] })}
                  >
                    <ListPick label="Or size" path="size.1" value={sizes[1] ?? ''} options={SIZE_OPTIONS.filter((o) => o.value !== sizes[0])} onChange={(size) => update({ size: [sizes[0]!, size] as CreatureStats['size'] })} />
                  </Optional>
                </Field>
                <Field label="Swarm of">
                  <ListPick label="Swarm of" path="swarm" value={stats.swarm ?? ''} placeholder="not a swarm" options={SIZE_OPTIONS} onChange={(swarm) => update({ swarm: (swarm || undefined) as (typeof SIZES)[number] | undefined })} />
                </Field>
              </Fields>
            }
          >
            <span class="page-line__add">+ Second size or swarm</span>
          </EditableLine>
        </div>
      </header>

      <div class="creature-sheet">
        <div class="creature-sheet__column">
          <Facts>
            <dt>AC</dt>
            <dd>
              <Scrub label="Armor Class" path="ac" value={stats.ac?.value ?? 10} min={1} max={30} onChange={(value) => update({ ac: { ...stats.ac, value } })} />
{' '}
              <ArmorPick note={stats.ac?.note} onChange={wear} />
              <LockToggle path="ac" label="Armor Class" />
              <Suggest field="armor" onApply={locked('ac') ? undefined : (value) => update({ ac: { ...stats.ac, value } })} />
            </dd>
            <dt>Initiative</dt>
            <dd>
              {d ? (
                <Adjusted
                  label="Initiative bonus"
                  path="initiative.adjust"
                  derived={d.initiative.bonus - (stats.initiative?.adjust ?? 0)}
                  adjust={stats.initiative?.adjust}
                  onChange={(adjust) => update({ initiative: { ...stats.initiative, adjust } })}
                />
              ) : (
                '—'
              )}
              {d && ` (${d.initiative.score}) `}
              <CycleChip<Proficiency | ''>
                label="Initiative proficiency"
                title={PROFICIENCY_TITLE}
                path="initiative"
                value={stats.initiative?.proficiency ?? ''}
                options={[{ value: '', label: 'from DEX' }, { value: 'proficient', label: 'Proficient' }, { value: 'expertise', label: 'Expertise' }]}
                onChange={(proficiency) => update({ initiative: { ...stats.initiative, proficiency: proficiency || undefined } })}
              />
            </dd>
            <dt>HP</dt>
            <dd>
              {hp?.average ?? '—'} (
              <Scrub label="Hit dice" path="hitDice" value={stats.hitDice ?? 1} min={1} max={99} onChange={(hitDice) => update({ hitDice })} />
              {hp && `d${hp.die}${bonus ? ` ${bonus < 0 ? '−' : '+'} ${Math.abs(bonus)}` : ''}`})
              <LockToggle path="hitDice" label="hit dice" />
            </dd>
            <dt>Speed</dt>
            <dd>
              <Scrub label="Walk (ft)" path="speed.walk" value={speed?.walk ?? 0} min={0} max={500} step={5} onChange={(walk) => update({ speed: { ...speed, walk } })} /> ft.{otherSpeeds ? ', ' : ' '}
              <EditableLine
                path="speed"
                label="Other speeds"
                inline
                editor={
                  <Fields>
                    {(SPEED_ORDER).map((mode) => (
                      <Feet
                        key={mode}
                        label={word('speedMode', mode)}
                        path={`speed.${mode}`}
                        value={speed?.[mode]}
                        // Only a creature that flies hovers.
                        onChange={(value) => update({ speed: { ...speed, [mode]: value, ...(mode === 'fly' && !value && { hover: undefined }) } })}
                      />
                    ))}
                    {/* A stray Hover stays in reach, so it can be turned off. */}
                    {(speed?.fly || speed?.hover) && <ToggleChip label="Hover" value={speed.hover === true} onChange={(on) => update({ speed: { ...speed, hover: on ? true : undefined } })} />}
                    <Field label="Note">
                      <EditText label="Speed note" value={speed?.note} placeholder="such as 40 ft. (wolf form only)" onChange={(note) => update({ speed: { ...speed, note } })} />
                    </Field>
                  </Fields>
                }
              >
                {otherSpeeds || <span class="page-line__add">+ Other speeds</span>}
              </EditableLine>
            </dd>
          </Facts>

          <div class="creature-sheet__abilities" data-control-path="saveProficiencies">
            {rows && (
              <DataTable
                layout="ability-strip"
                rows={rows.map((row, i) => {
                  const ability = ABILITY_IDS[i]!;
                  const proficient = stats.saveProficiencies?.includes(ability) ?? false;
                  return {
                    ...row,
                    score: <Scrub label={row.ability} path={`abilities.${ability}`} value={stats.abilities?.[ability] ?? 10} min={1} max={30} onChange={(value) => update({ abilities: { ...stats.abilities, [ability]: value } })} />,
                    saveControl: (
                      <Chip
                        tone="type"
                        pressed={proficient}
                        title={`Proficiency in ${row.ability} saving throws`}
                        onChange={(on) => {
                          const next = ABILITY_IDS.filter((a) => (a === ability ? on : stats.saveProficiencies?.includes(a)));
                          update({ saveProficiencies: next.length ? next : undefined });
                        }}
                      >
                        Save {row.save}
                      </Chip>
                    ),
                  };
                })}
              />
            )}
            <LockToggle path="abilities" label="ability scores" />
          </div>

          <Facts>
            {optional('skills', hasSkills) &&
              line(
                'skills',
                'Skills',
                d && safe(() => skillsLine(stats, d)),
                <div class="creature-sheet__skills">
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
                    const label = word('skill', skill);
                    const mod = d?.abilityMods[tables.skills[skill]!] ?? 0;
                    return (
                      <div key={skill} class="creature-sheet__skill" data-on={value !== undefined || undefined}>
                        <span>{label}</span>
                        <Adjusted label={`${label} bonus`} derived={mod + (d?.pb ?? 0) * proficiencyMultiplier(proficiency)} adjust={adjust} onChange={(next) => set(proficiency, next)} />
                        <CycleChip<Proficiency | ''>
                          label={label}
                          title={PROFICIENCY_TITLE}
                          value={proficiency ?? ''}
                          options={[{ value: '', label: `from ${tables.skills[skill]!.toUpperCase()}` }, { value: 'proficient', label: 'Proficient' }, { value: 'expertise', label: 'Expertise' }]}
                          onChange={(next) => set(next || undefined, adjust)}
                        />
                      </div>
                    );
                  })}
                </div>,
              )}
            {optional('vulnerabilities', hasVulnerabilities) && line('vulnerabilities', 'Vulnerabilities', defenseValue('Vulnerabilities'), damageChips('vulnerabilities', 'Vulnerabilities'))}
            {optional('resistances', hasResistances) && line('resistances', 'Resistances', defenseValue('Resistances'), damageChips('resistances', 'Resistances'))}
            {optional('immunities', hasImmunities) &&
              line(
                'immunities',
                'Immunities',
                defenseValue('Immunities'),
                <>
                  <Field label="Damage" stacked>
                    <ChipSet label="Damage immunities" path="immunities.damage" options={DAMAGE_OPTIONS} value={stats.immunities?.damage} other="Other damage immunity" onChange={(damage) => update({ immunities: { ...stats.immunities, damage: damage.length ? damage : undefined } })} />
                  </Field>
                  <Field label="Conditions" stacked>
                    <ConditionChips
                    value={stats.immunities?.conditions}
                    records={records('condition')}
                    onChange={(conditions) => update({ immunities: { ...stats.immunities, conditions } })}
                  />
                  </Field>
                </>,
              )}
            {optional('gear', hasGear) &&
              line(
                'gear',
                'Gear',
                printed(safe(() => gearLine(stats, names)), refs),
                <RefList label="Gear" path="gear.items" rows={(stats.gear ?? []) as RefRow[]} records={records('equipment', 'item')} noted count={999} text={{}} onChange={(gear) => update({ gear: gear.length ? gear : undefined })} />,
                ['gear.items'],
              )}
            {line(
              'senses',
              'Senses',
              d && safe(() => sensesLine(stats, d)),
              <>
                {(SENSE_ORDER).map((sense) => (
                  <Feet key={sense} label={word('sense', sense)} path={`senses.${sense}`} value={senses[sense]} onChange={(value) => update({ senses: { ...senses, [sense]: value } })} />
                ))}
                <Field label="Note">
                  <EditText label="Senses note" path="senses.note" value={senses.note} placeholder="such as unimpeded by magical Darkness" onChange={(note) => update({ senses: { ...senses, note } })} />
                </Field>
              </>,
            )}
            {line(
              'languages',
              'Languages',
              safe(() => languagesLine(stats)),
              <>
                <Field label="Speaks">
                  <EditList label="Languages spoken" path="languages.spoken" value={languages.spoken} placeholder="Comma-separated" onChange={(spoken) => update({ languages: { ...languages, spoken } })} />
                </Field>
                <Field label="Understands only">
                  <EditList label="Languages understood" path="languages.understood" value={languages.understood} placeholder="Comma-separated" onChange={(understood) => update({ languages: { ...languages, understood: understood.length ? understood : undefined } })} />
                </Field>
                <Field label="Telepathy">
                  <Optional label="Telepathy" path="languages.telepathy" present={languages.telepathy !== undefined} onAdd={() => update({ languages: { ...languages, telepathy: 60 } })} onRemove={() => update({ languages: { ...languages, telepathy: undefined } })}>
                    <span>
                      <Scrub label="Telepathy (ft)" path="languages.telepathy" value={languages.telepathy ?? 60} min={5} max={1000} step={5} onChange={(telepathy) => update({ languages: { ...languages, telepathy } })} /> ft.
                    </span>
                  </Optional>
                </Field>
                <Field label="Note">
                  <EditText label="Languages note" path="languages.note" value={languages.note} placeholder="none" onChange={(note) => update({ languages: { ...languages, note } })} />
                </Field>
              </>,
            )}
            <dt>CR</dt>
            <dd>
              <Scrub<number> label="Challenge rating" path="cr" value={stats.cr} steps={crSteps} onChange={(cr) => update({ cr })} />
              {crText} <ToggleChip label="Lair" path="lair" value={stats.lair === true} onChange={(on) => update({ lair: on ? true : undefined })} />
              <LockToggle path="cr" label="challenge rating" />
            </dd>
          </Facts>
          {ghosts.length > 0 && (
            <div class="page-chip-group">
              {ghosts.map(([path, label]) => (
                <GhostAdd key={path} label={label} openPath={path} onAdd={() => {}} />
              ))}
            </div>
          )}
        </div>

        <div class="creature-sheet__column">
          {section('traits', 'Traits', 'trait')}
          {section('actions', 'Actions', 'action', spellcasting)}
          {section('bonusActions', 'Bonus Actions', 'bonus action')}
          {section('reactions', 'Reactions', 'reaction')}
          {legendary ? (
            <section class="action-list">
              {sectionHeading(
                'Legendary Actions',
                <GhostAdd
                  label="Legendary action"
                  openPath={`legendary.${legendary.items?.length ?? 0}`}
                  onAdd={() => update({ legendaryActions: { ...legendary, items: [...(legendary.items ?? []), blankAction()] } })}
                />,
              )}
              <EditableLine
                path="legendary-intro"
                label="Legendary action uses"
                controls={['legendaryActions.uses', 'legendaryActions.usesInLair', 'legendaryActions.intro']}
                editor={
                  <Fields>
                    <Field label="Uses">
                      <Scrub label="Uses" path="legendaryActions.uses" value={legendary.uses} min={1} max={9} onChange={(uses) => update({ legendaryActions: { ...legendary, uses } })} />, in lair{' '}
                      <DashNumber label="Uses in lair" path="legendaryActions.usesInLair" value={legendary.usesInLair} max={9} onChange={(usesInLair) => update({ legendaryActions: { ...legendary, usesInLair } })} />
                    </Field>
                    <EditText label="Intro" path="legendaryActions.intro" prose="lore" value={legendary.intro} onChange={(intro) => update({ legendaryActions: { ...legendary, intro } })} />
                  </Fields>
                }
                actions={
                  <RemoveFromCard path="legendary.0" item={() => document.querySelector('[data-card-path="legendary.0"]')?.parentElement} onRemove={() => update({ legendaryActions: undefined })}>
                    Remove legendary actions
                  </RemoveFromCard>
                }
              >
                <PrintedText text={(d && safe(() => legendaryIntro({ ...legendary, intro: settled(legendary.intro) }, d))) || 'Legendary Action Uses'} />
              </EditableLine>
              {actionList('legendary', 'legendary action', legendary.items ?? [], (items) => ({ legendaryActions: { ...legendary, items } }), d?.legendaryActions?.items)}
            </section>
          ) : null}
          {(missing.length > 0 || !spell || !legendary) && (
            <div class="page-chip-group" role="group" aria-label="Add a section">
              {missing.map(([label, list]) => (
                <GhostAdd key={list} label={label} openPath={`${list}.0`} onAdd={() => addTo(list)} />
              ))}
              {!spell && <GhostAdd label="Spellcasting" openPath="spellcasting" onAdd={() => update({ spellcasting: { ability: 'wis' } })} />}
              {!legendary && <GhostAdd label="Legendary action" openPath="legendary.0" onAdd={() => update({ legendaryActions: { uses: 3, items: [blankAction()] } })} />}
            </div>
          )}
        </div>
      </div>

      <div class="creature-sheet__lore">
        <EditText label="Description" path="description" prose="lore" value={draft.description} onChange={(description) => onChange({ ...draft, description })} />
      </div>
    </StatBlock>
  );
}

/** The margin's Balance panel: where the draft's numbers sit among the library's creatures of its challenge rating. */
export function CreatureBalance() {
  const env = useContext(SuggestContext);
  const fields = ['ac', 'hp', 'dpr', 'attackBonus', 'saveDc'].filter((field) => {
    const found = env?.field(field);
    return found && (found.chips.length > 0 || found.percentile || found.uncounted);
  });
  if (fields.length === 0) return <p class="page-margin__empty">Nothing to compare yet.</p>;
  return (
    <>
      {fields.map((field) => (
        <Suggest key={field} field={field} />
      ))}
    </>
  );
}

/** The margin's Entry panel also names what generated prose calls the creature. */
export function CreatureEntryFields({ draft, onChange }: PageProps) {
  const stats = draft.stats as CreatureStats;
  return (
    <div class="page-margin__field">
      <span class="page-margin__label" aria-hidden="true">Text calls it the</span>
      <EditText
        label="Short name"
        title="The short name rules text calls it by"
        path="shortName"
        value={stats.shortName}
        placeholder={shortName({ ...stats, shortName: undefined }, draft.name)}
        onChange={(value) => onChange({ ...draft, stats: { ...stats, shortName: value } })}
      />
    </div>
  );
}
