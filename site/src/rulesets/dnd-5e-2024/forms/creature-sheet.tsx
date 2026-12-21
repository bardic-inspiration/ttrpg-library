// The creature create form's sheet (docs/site/create.md#the-creature-form): the creature stat block, edited in place. Every
// printed line is the detail page's own wording (lib/creature.ts), and every stored value is edited where it prints.
import { useContext } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { Action, Ability, CreatureStats, DerivedCreature, Proficiency } from '#rulesets/dnd-5e-2024/types.ts';
import { formatCr } from '#lib/format.ts';
import Button from '#site/components/shared/Button.tsx';
import DataTable from '#site/components/shared/DataTable.tsx';
import Facts from '#site/components/shared/Facts.tsx';
import { Chip } from '#site/components/shared/Controls.tsx';
import Heading from '#site/components/templates/parts/Heading.tsx';
import StatBlock from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import '#site/components/templates/parts/parts.css';
import Suggest from '#site/components/create/Suggest.tsx';
import LockToggle from '#site/components/create/LockToggle.tsx';
import { EditorEnvContext } from '#site/components/create/editor-env.ts';
import { LockContext } from '#site/components/create/lock-env.ts';
import { ChipSet, CycleChip, ToggleChip } from '#site/components/create/page/Chips.tsx';
import EditText, { EditList } from '#site/components/create/page/EditText.tsx';
import EditableLine from '#site/components/create/page/EditableLine.tsx';
import EntryList from '#site/components/create/page/EntryList.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import PrintedText from '#site/components/create/page/PrintedText.tsx';
import RefRows, { type RefRow } from '#site/components/create/page/RefRows.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import {
  abilityRows,
  actionBlock,
  crLine,
  defenseLines,
  gearLine,
  initiativeLine,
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
import ActionFields, { Field } from './creature-action.tsx';
import { ABILITY_IDS, ABILITY_OPTIONS, CRS, DAMAGE_OPTIONS, SIZES, SIZE_OPTIONS, SKILLS, TYPE_OPTIONS, signedText } from './creature-options.ts';
import { blankAction } from './creature.ts';
import type { PageProps } from './types.ts';

type ListKey = 'traits' | 'actions' | 'bonusActions' | 'reactions';

/** What a line prints, or nothing while the draft can't be read: a half-typed value never takes the sheet down. */
function safe<T>(print: () => T): T | undefined {
  try {
    return print();
  } catch {
    return undefined;
  }
}

/** An optional distance: 0 is none. */
const Feet = ({ label, value, path, onChange }: { label: string; value: number | undefined; path?: string; onChange: (value: number | undefined) => void }) => (
  <Field label={label}>
    <Scrub label={`${label} (ft)`} {...(path && { path })} value={value ?? 0} min={0} max={1000} step={5} format={(n) => (n ? String(n) : '—')} onChange={(next) => onChange(next || undefined)} /> ft.
  </Field>
);

const printed = (line: PropertyLine | undefined, refs: TextRefs | undefined): ComponentChildren =>
  line && (line.markdown ? <span dangerouslySetInnerHTML={{ __html: renderInlineMarkdown(line.value, refs) }} /> : line.value);

export default function CreatureSheet({ draft, onChange, derived, library = [], open }: PageProps) {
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
  const locked = (path: string) => locks?.has(path) === true;

  /** A labeled line whose editor card opens under it; an optional one with nothing to print shows only while open. */
  const line = (path: string, label: string, value: ComponentChildren, editor: ComponentChildren, controls?: readonly string[]) => (
    <>
      <dt>{label}</dt>
      <dd>
        <EditableLine path={path} label={label} {...(controls && { controls })} editor={<div class="page-card-fields page-card-fields--stretch">{editor}</div>}>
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
    const block = d && safe(() => actionBlock(action, derivedAction, d));
    return (
      <>
        {block ? <PrintedText label={block.name || 'Unnamed'} text={block.body} /> : <span>{action.name || 'Unnamed'}</span>}
        {locked(path) && <span class="page-inline-note">Locked</span>}
      </>
    );
  };

  const actionList = (path: ListKey | 'legendary', noun: string, items: readonly Action[], setItems: (items: Action[]) => void, derivedList: DerivedCreature['actions'] | undefined, after?: ComponentChildren) => (
    <EntryList<Action>
      path={path}
      label={noun}
      noun={noun}
      items={items}
      onChange={setItems}
      create={() => blankAction(path === 'traits' ? 'other' : 'melee-attack')}
      summary={(action, i) => actionItem(action, derivedList?.[i], `${path}.${i}`)}
      render={(action, i, change) => <ActionFields path={`${path}.${i}`} action={action} onChange={change} />}
      actions={(i) => <LockToggle path={`${path}.${i}`} label={`${noun} ${i + 1}`} />}
      {...(after && { after })}
    />
  );

  const sectionHeading = (title: string) => (
    <Heading level={3} class="statblock-heading action-list__heading">
      {title}
    </Heading>
  );
  const section = (list: ListKey, title: string, noun: string, after?: ComponentChildren) => (
    <section class="action-list">
      {(Boolean(stats[list]?.length) || Boolean(after)) && sectionHeading(title)}
      {actionList(list, noun, stats[list] ?? [], (items) => update({ [list]: items.length ? items : undefined }), d?.[list], after)}
    </section>
  );

  const setSpell = (patch: Partial<NonNullable<CreatureStats['spellcasting']>>) => update({ spellcasting: { ...spell!, ...patch } });
  const spellRows = (path: string, label: string, spells: RefRow[] | undefined, set: (next: RefRow[] | undefined) => void) => (
    <RefRows label={label} noun="spell" path={path} items={spells ?? []} records={records('spell')} text onChange={(next) => set(next.length ? next : undefined)} />
  );
  const spellBlock = spell && d && safe(() => spellcastingBlock(stats, d, names, draft.name));
  const spellcasting = spell && (
    <EditableLine
      path="spellcasting"
      label="Spellcasting"
      editor={
        <div class="page-card-fields page-card-fields--stretch">
          <Field label="Ability">
            <ListPick label="Spellcasting ability" path="spellcasting.ability" value={spell.ability} options={ABILITY_OPTIONS} onChange={(ability) => setSpell({ ability: ability as Ability })} />
            adjust <Scrub label="Adjust" path="spellcasting.adjust" value={spell.adjust ?? 0} min={-20} max={20} format={signedText} onChange={(adjust) => setSpell({ adjust: adjust || undefined })} />
          </Field>
          <div class="page-chip-group">
            <ToggleChip label="No spell save DC" value={spell.noSaveDc === true} onChange={(on) => setSpell({ noSaveDc: on ? true : undefined })} />
            <ToggleChip label="Show spell attack bonus" value={spell.includeAttack === true} onChange={(on) => setSpell({ includeAttack: on ? true : undefined })} />
          </div>
          <Field label="No components">
            <EditText label="No components" path="spellcasting.noComponents" value={spell.noComponents} placeholder="such as Material" onChange={(noComponents) => setSpell({ noComponents })} />
          </Field>
          {spellRows('spellcasting.atWill', 'At will', spell.atWill as RefRow[] | undefined, (atWill) => setSpell({ atWill }))}
          {(['1', '2', '3'] as const).map((tier) => (
            spellRows(`spellcasting.perDay.${tier}`, `${tier}/day each`, spell.perDay?.[tier] as RefRow[] | undefined, (next) => setSpell({ perDay: { ...spell.perDay, [tier]: next } }))
          ))}
          <EditText label="Note" path="spellcasting.note" prose value={spell.note} onChange={(note) => setSpell({ note })} />
        </div>
      }
      actions={
        <>
          <LockToggle path="spellcasting" label="spellcasting" />
          <Button variant="ghost" onClick={() => update({ spellcasting: undefined })}>
            Remove
          </Button>
        </>
      }
    >
      {spellBlock ? <PrintedText label={spellBlock.name} text={spellBlock.body} /> : <span>Spellcasting</span>}
      {locked('spellcasting') && <span class="page-inline-note">Locked</span>}
    </EditableLine>
  );

  const crSteps = CRS.map((value) => ({ value, label: formatCr(value) }));
  const crText = d && safe(() => crLine(stats, d).slice(formatCr(stats.cr).length));
  const hp = d?.hp;
  const bonus = hp ? hp.modifier : 0;
  const otherSpeeds = safe(() => speedLine(stats).replace(/^\d+ ft\.(, )?/, ''));

  return (
    <StatBlock name={`${draft.name || 'New creature'} stat block`} type="creature">
      <header class="statblock-header">
        <h2 class="statblock-header__name">
          <EditText label="Name" path="name" value={draft.name} placeholder="Creature name" onChange={(name) => onChange({ ...draft, name: name ?? '' })} />
        </h2>
        <div class="statblock-header__subtitle page-inline-row">
          <ListPick label="Size" path="size" value={sizes[0] ?? 'medium'} options={SIZE_OPTIONS} onChange={(size) => update({ size: [size, ...sizes.slice(1)] as CreatureStats['size'] })} />
          {sizes[1] && <span>or {word('size', sizes[1])}</span>}
          {stats.swarm && <span>Swarm of {word('size', stats.swarm)}</span>}
          <ListPick label="Type" path="creatureType" value={stats.creatureType} options={TYPE_OPTIONS} onChange={(creatureType) => update({ creatureType: creatureType as CreatureStats['creatureType'] })} />
          <span class="page-inline-group">
            (<EditList label="Descriptors" path="descriptors" value={stats.descriptors} placeholder="tags" onChange={(tags) => update({ descriptors: tags.length ? tags : undefined })} />),
          </span>
          <EditText label="Alignment" path="alignment" value={stats.alignment} placeholder="alignment" onChange={(alignment) => update({ alignment: alignment ?? '' })} />
          <EditableLine
            path="type"
            label="Second size and swarm"
            controls={['size.1', 'swarm']}
            inline
            editor={
              <div class="page-card-fields">
                <Field label="Or size">
                  <ListPick label="Or size" path="size.1" value={sizes[1] ?? ''} placeholder="none" options={SIZE_OPTIONS.filter((o) => o.value !== sizes[0])} onChange={(size) => update({ size: (size ? [sizes[0]!, size] : [sizes[0]!]) as CreatureStats['size'] })} />
                </Field>
                <Field label="Swarm of">
                  <ListPick label="Swarm of" path="swarm" value={stats.swarm ?? ''} placeholder="not a swarm" options={SIZE_OPTIONS} onChange={(swarm) => update({ swarm: (swarm || undefined) as (typeof SIZES)[number] | undefined })} />
                </Field>
              </div>
            }
          >
            <span class="page-inline-note">Second size, swarm…</span>
          </EditableLine>
        </div>
      </header>

      <div class="creature-sheet">
        <div class="creature-sheet__column">
          <Facts>
            <dt>AC</dt>
            <dd>
              <Scrub label="Armor Class" path="ac" value={stats.ac?.value ?? 10} min={1} max={30} onChange={(value) => update({ ac: { ...stats.ac, value } })} />
              {' ('}
              <EditText label="Armor note" path="ac.note" value={stats.ac?.note} placeholder="armor note" onChange={(note) => update({ ac: { value: stats.ac?.value ?? 10, note } })} />
              {') '}
              <LockToggle path="ac" label="Armor Class" />
              <Suggest field="ac" />
            </dd>
            <dt>Initiative</dt>
            <dd>
              {(d && safe(() => initiativeLine(d))) ?? '—'}{' '}
              <CycleChip<Proficiency | ''>
                label="Initiative proficiency"
                path="initiative"
                value={stats.initiative?.proficiency ?? ''}
                options={[{ value: '', label: 'from DEX' }, { value: 'proficient', label: 'Proficient' }, { value: 'expertise', label: 'Expertise' }]}
                onChange={(proficiency) => update({ initiative: { ...stats.initiative, proficiency: proficiency || undefined } })}
              />{' '}
              adjust <Scrub label="Initiative adjust" value={stats.initiative?.adjust ?? 0} min={-20} max={20} format={signedText} onChange={(adjust) => update({ initiative: { ...stats.initiative, adjust: adjust || undefined } })} />
            </dd>
            <dt>HP</dt>
            <dd>
              {hp?.average ?? '—'} (
              <Scrub label="Hit dice" path="hitDice" value={stats.hitDice ?? 1} min={1} max={99} onChange={(hitDice) => update({ hitDice })} />
              {hp && `d${hp.die}${bonus ? ` ${bonus < 0 ? '−' : '+'} ${Math.abs(bonus)}` : ''}`}) <LockToggle path="hitDice" label="hit dice" />
              <Suggest field="hp" />
            </dd>
            <dt>Speed</dt>
            <dd>
              <Scrub label="Walk (ft)" path="speed.walk" value={speed?.walk ?? 0} min={0} max={500} step={5} onChange={(walk) => update({ speed: { ...speed, walk } })} /> ft.{otherSpeeds ? ', ' : ' '}
              <EditableLine
                path="speed"
                label="Other speeds"
                inline
                editor={
                  <div class="page-card-fields">
                    {(['fly', 'swim', 'climb', 'burrow'] as const).map((mode) => (
                      <Feet key={mode} label={word('speedMode', mode)} path={`speed.${mode}`} value={speed?.[mode]} onChange={(value) => update({ speed: { ...speed, [mode]: value } })} />
                    ))}
                    <ToggleChip label="Hover" value={speed?.hover === true} onChange={(on) => update({ speed: { ...speed, hover: on ? true : undefined } })} />
                    <Field label="Note">
                      <EditText label="Speed note" value={speed?.note} placeholder="such as 40 ft. (wolf form only)" onChange={(note) => update({ speed: { ...speed, note } })} />
                    </Field>
                  </div>
                }
              >
                {otherSpeeds || <span class="page-inline-note">+ other speeds</span>}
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
                        title={`Proficient in ${row.ability} saves`}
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
                <>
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
                    return (
                      <div key={skill} class="creature-sheet__skill">
                        <span>{label}</span>
                        <CycleChip<Proficiency | ''>
                          label={label}
                          value={proficiency ?? ''}
                          options={[{ value: '', label: 'none' }, { value: 'proficient', label: 'Proficient' }, { value: 'expertise', label: 'Expertise' }]}
                          onChange={(next) => set(next || undefined, adjust)}
                        />
                        <span>
                          adjust <Scrub label={`${label} adjust`} value={adjust ?? 0} min={-20} max={20} format={signedText} onChange={(next) => set(proficiency, next || undefined)} />
                        </span>
                      </div>
                    );
                  })}
                </>,
              )}
            {optional('vulnerabilities', hasVulnerabilities) && line('vulnerabilities', 'Vulnerabilities', defenseValue('Vulnerabilities'), damageChips('vulnerabilities', 'Vulnerabilities'))}
            {optional('resistances', hasResistances) && line('resistances', 'Resistances', defenseValue('Resistances'), damageChips('resistances', 'Resistances'))}
            {optional('immunities', hasImmunities) &&
              line(
                'immunities',
                'Immunities',
                defenseValue('Immunities'),
                <>
                  <span class="page-card-label">Damage</span>
                  <ChipSet label="Damage immunities" path="immunities.damage" options={DAMAGE_OPTIONS} value={stats.immunities?.damage} other="Other damage immunity" onChange={(damage) => update({ immunities: { ...stats.immunities, damage: damage.length ? damage : undefined } })} />
                  <RefRows
                    label="Conditions"
                    noun="condition"
                    path="immunities.conditions"
                    items={stats.immunities?.conditions ?? []}
                    records={records('condition')}
                    onChange={(next) => update({ immunities: { ...stats.immunities, conditions: next.length ? (next as { ref: string; note?: string }[]) : undefined } })}
                  />
                </>,
              )}
            {optional('gear', hasGear) &&
              line(
                'gear',
                'Gear',
                printed(safe(() => gearLine(stats, names)), refs),
                <RefRows label="Gear" noun="item" path="gear.items" items={(stats.gear ?? []) as RefRow[]} records={records('equipment', 'item')} text count onChange={(gear) => update({ gear: gear.length ? gear : undefined })} />,
                ['gear.items'],
              )}
            {line(
              'senses',
              'Senses',
              d && safe(() => sensesLine(stats, d)),
              <>
                {(['darkvision', 'blindsight', 'tremorsense', 'truesight'] as const).map((sense) => (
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
                <Feet label="Telepathy" path="languages.telepathy" value={languages.telepathy} onChange={(telepathy) => update({ languages: { ...languages, telepathy } })} />
                <Field label="Note">
                  <EditText label="Languages note" path="languages.note" value={languages.note} placeholder="none" onChange={(note) => update({ languages: { ...languages, note } })} />
                </Field>
              </>,
            )}
            <dt>CR</dt>
            <dd>
              <Scrub<number> label="Challenge rating" path="cr" value={stats.cr} steps={crSteps} onChange={(cr) => update({ cr })} />
              {crText} <ToggleChip label="Lair" path="lair" value={stats.lair === true} onChange={(on) => update({ lair: on ? true : undefined })} /> <LockToggle path="cr" label="challenge rating" />
              <Suggest field="dpr" />
              <Suggest field="attackBonus" />
              <Suggest field="saveDc" />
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
          {!spell && (
            <div class="page-chip-group">
              <GhostAdd label="Spellcasting" openPath="spellcasting" onAdd={() => update({ spellcasting: { ability: 'wis' } })} />
              <LockToggle path="spellcasting" label="spellcasting" />
            </div>
          )}
          {section('bonusActions', 'Bonus Actions', 'bonus action')}
          {section('reactions', 'Reactions', 'reaction')}
          {legendary ? (
            <section class="action-list">
              {sectionHeading('Legendary Actions')}
              <EditableLine
                path="legendary-intro"
                label="Legendary action uses"
                controls={['legendaryActions.uses', 'legendaryActions.usesInLair', 'legendaryActions.intro']}
                editor={
                  <div class="page-card-fields page-card-fields--stretch">
                    <Field label="Uses">
                      <Scrub label="Uses" path="legendaryActions.uses" value={legendary.uses} min={1} max={9} onChange={(uses) => update({ legendaryActions: { ...legendary, uses } })} />, in lair{' '}
                      <Scrub label="Uses in lair" path="legendaryActions.usesInLair" value={legendary.usesInLair ?? 0} min={0} max={9} format={(n) => (n ? String(n) : '—')} onChange={(n) => update({ legendaryActions: { ...legendary, usesInLair: n || undefined } })} />
                    </Field>
                    <EditText label="Intro" path="legendaryActions.intro" prose value={legendary.intro} onChange={(intro) => update({ legendaryActions: { ...legendary, intro } })} />
                  </div>
                }
                actions={
                  <Button variant="ghost" onClick={() => update({ legendaryActions: undefined })}>
                    Remove legendary actions
                  </Button>
                }
              >
                <PrintedText text={(d && safe(() => legendaryIntro(legendary, d))) || 'Legendary Action Uses'} />
              </EditableLine>
              {actionList('legendary', 'legendary action', legendary.items ?? [], (items) => update({ legendaryActions: { ...legendary, items } }), d?.legendaryActions?.items)}
            </section>
          ) : (
            <GhostAdd label="Legendary actions" onAdd={() => update({ legendaryActions: { uses: 3, items: [blankAction()] } })} />
          )}
        </div>
      </div>

      <div class="creature-sheet__lore">
        <EditText label="Description" path="description" prose lore value={draft.description} onChange={(description) => onChange({ ...draft, description })} />
      </div>
    </StatBlock>
  );
}

/** The margin's Entry panel also names what generated prose calls the creature. */
export function CreatureEntryFields({ draft, onChange }: PageProps) {
  const stats = draft.stats as CreatureStats;
  return (
    <div class="page-margin__field">
      <span class="page-margin__label">Prose calls it the</span>
      <EditText
        label="Short name"
        path="shortName"
        value={stats.shortName}
        placeholder={shortName({ ...stats, shortName: undefined }, draft.name)}
        onChange={(value) => onChange({ ...draft, stats: { ...stats, shortName: value } })}
      />
    </div>
  );
}
