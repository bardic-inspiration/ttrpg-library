// The embedded stat block editor (docs/site/create.md#the-stat-block-editor): one editor for the `StatBlock` shape, used by
// the spell and item forms' cards. The block is authored as printed, so its lines are text; only the scores are numbers. It
// is made of the page form's own controls.
import { useContext } from 'preact/hooks';
import { ACTION_LISTS, type Ability, type StatBlock, type StatBlockItem } from '#rulesets/dnd-5e-2024/types.ts';
import RulesTextBody from '#site/components/templates/parts/RulesTextBody.tsx';
import { CORE_LINES, DETAIL_LINES, LIST_TITLES } from '#site/rulesets/dnd-5e-2024/lib/stat-block.ts';
import { valuesOf } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { EditorEnvContext } from './editor-env.ts';
import EditText from './page/EditText.tsx';
import EntryList from './page/EntryList.tsx';
import { Field, Fields } from './page/Field.tsx';
import Scrub from './page/Scrub.tsx';

const ABILITIES = valuesOf<Ability>('ability');

interface EditorProps {
  /** Where its lists' control paths start. */
  id: string;
  block: StatBlock;
  onChange: (block: StatBlock) => void;
}

/** One stat block's fields. A blank text field leaves its line out; an emptied list leaves the list out. */
export function StatBlockEditor({ id, block, onChange }: EditorProps) {
  const env = useContext(EditorEnvContext);
  const set = (patch: Partial<StatBlock>) => onChange({ ...block, ...patch });
  return (
    <Fields>
      <Field label="Name">
        <EditText label="Name" value={block.name} onChange={(name) => set({ name: name ?? '' })} />
      </Field>
      <Field label="Type line">
        <EditText label="Type line" placeholder="Large Dragon, Neutral" value={block.typeLine} onChange={(typeLine) => set({ typeLine: typeLine ?? '' })} />
      </Field>
      {[...CORE_LINES, ...DETAIL_LINES].map(([line, label]) => (
        <Field key={line} label={label}>
          <EditText label={label} value={block[line]} onChange={(value) => set({ [line]: value })} />
        </Field>
      ))}
      <Field label="Ability scores" stacked>
        <div class="create-abilities" role="group" aria-label="Ability scores">
          {ABILITIES.map((ability) => (
            <span key={ability} class="page-inline-group">
              <span aria-hidden="true">{ability.toUpperCase()}</span>
              <Scrub label={ability.toUpperCase()} value={block.abilities[ability]} min={1} max={30} onChange={(score) => set({ abilities: { ...block.abilities, [ability]: score } })} />
            </span>
          ))}
        </div>
      </Field>
      {ACTION_LISTS.map((list) => (
        <Field key={list} label={LIST_TITLES[list]} stacked>
          <EntryList<StatBlockItem>
            layout="inline"
            path={`${id}.${list}`}
            label={LIST_TITLES[list]}
            noun={LIST_TITLES[list].toLowerCase().replace(/s$/, '')}
            items={block[list] ?? []}
            create={() => ({ name: '', text: '' })}
            onChange={(items) => set({ [list]: items.length ? items : undefined })}
            summary={(item) => <RulesTextBody label={item.name || 'Unnamed'} text={item.text} {...(env && { refs: env.textRefs })} />}
            render={(item, _i, update) => (
              <>
                <Field label="Name">
                  <EditText label="Name" value={item.name} onChange={(name) => update({ ...item, name: name ?? '' })} />
                </Field>
                <EditText label="Text" prose="rules" value={item.text} onChange={(text) => update({ ...item, text: text ?? '' })} />
              </>
            )}
          />
        </Field>
      ))}
    </Fields>
  );
}
