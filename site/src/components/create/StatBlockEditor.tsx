// The embedded stat block editor (docs/site/create.md#the-stat-block-editor): one editor for the `StatBlock` shape, used by
// the spell and item forms. The block is authored as printed, so its lines are text; only the scores are numbers.
import type { Ability, StatBlock, StatBlockItem } from '#rulesets/dnd-5e-2024/types.ts';
import { TextField } from '#site/components/create/fields.tsx';
import NumberField from '#site/components/shared/NumberField.tsx';
import { lockItem } from './LockToggle.tsx';
import RepeatList from '#site/components/shared/RepeatList.tsx';
import RulesTextBody from '#site/components/templates/parts/RulesTextBody.tsx';
import { STAT_BLOCK_LINES, STAT_BLOCK_LISTS, blankStatBlock } from '#site/rulesets/dnd-5e-2024/forms/stat-block.ts';

const ABILITIES: readonly Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

const LINE_LABELS: Record<(typeof STAT_BLOCK_LINES)[number], string> = {
  ac: 'AC',
  initiative: 'Initiative',
  hp: 'HP',
  speed: 'Speed',
  skills: 'Skills',
  vulnerabilities: 'Vulnerabilities',
  resistances: 'Resistances',
  immunities: 'Immunities',
  gear: 'Gear',
  senses: 'Senses',
  languages: 'Languages',
  cr: 'CR',
};

const LIST_LABELS: Record<(typeof STAT_BLOCK_LISTS)[number], string> = { traits: 'Traits', actions: 'Actions', bonusActions: 'Bonus actions', reactions: 'Reactions' };

interface EditorProps {
  id: string;
  block: StatBlock;
  onChange: (block: StatBlock) => void;
}

/** One stat block's fields. A blank text field leaves its line out; an emptied list leaves the list out. */
export function StatBlockEditor({ id, block, onChange }: EditorProps) {
  const set = (patch: Partial<StatBlock>) => onChange({ ...block, ...patch });
  return (
    <div class="create-fields">
      <TextField label="Name" value={block.name} onChange={(name) => set({ name: name ?? '' })} />
      <TextField label="Type line" hint="Size, type, and alignment, such as “Large Dragon, Neutral”" value={block.typeLine} onChange={(typeLine) => set({ typeLine: typeLine ?? '' })} />
      {STAT_BLOCK_LINES.map((line) => (
        <TextField key={line} label={LINE_LABELS[line]} value={block[line]} onChange={(value) => set({ [line]: value })} />
      ))}
      <div class="create-abilities" role="group" aria-label="Ability scores">
        {ABILITIES.map((ability) => (
          <NumberField
            key={ability}
            id={`${id}-${ability}`}
            label={ability.toUpperCase()}
            value={block.abilities[ability]}
            min={1}
            max={30}
            onChange={(score) => set({ abilities: { ...block.abilities, [ability]: score } })}
          />
        ))}
      </div>
      {STAT_BLOCK_LISTS.map((list) => (
        <RepeatList<StatBlockItem>
          key={list}
          label={LIST_LABELS[list]}
          noun={LIST_LABELS[list].toLowerCase().replace(/s$/, '')}
          items={block[list] ?? []}
          create={() => ({ name: '', text: '' })}
          onChange={(items) => set({ [list]: items.length ? items : undefined })}
          summary={(item) => <RulesTextBody label={item.name || 'Unnamed'} text={item.text} />}
          render={(item, i) => (
            <>
              <TextField label="Name" value={item.name} onChange={(name) => set({ [list]: (block[list] ?? []).map((it, at) => (at === i ? { ...it, name: name ?? '' } : it)) })} />
              <TextField label="Text" rows={4} value={item.text} onChange={(text) => set({ [list]: (block[list] ?? []).map((it, at) => (at === i ? { ...it, text: text ?? '' } : it)) })} />
            </>
          )}
        />
      ))}
    </div>
  );
}

interface ListProps {
  id: string;
  blocks: StatBlock[] | undefined;
  onChange: (blocks: StatBlock[] | undefined) => void;
}

/** The stat blocks a spell or item prints, as a list of editors. */
export function StatBlockList({ id, blocks, onChange }: ListProps) {
  return (
    <RepeatList<StatBlock>
      label="Stat blocks"
      field="statBlocks"
      lock={lockItem('statBlocks', 'stat block')}
      noun="stat block"
      items={blocks ?? []}
      create={blankStatBlock}
      onChange={(items) => onChange(items.length ? items : undefined)}
      summary={(block) => (
        <>
          {block.name || 'Unnamed'}
          {block.typeLine ? `, ${block.typeLine}` : ''}
        </>
      )}
      render={(block, i) => <StatBlockEditor id={`${id}-${i}`} block={block} onChange={(next) => onChange((blocks ?? []).map((b, at) => (at === i ? next : b)))} />}
    />
  );
}
