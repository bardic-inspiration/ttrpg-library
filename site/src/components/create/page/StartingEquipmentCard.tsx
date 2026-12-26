// Starting-equipment option card (docs/site/create.md#the-background-form), shared by the
// background and class page forms. Edits one lettered option's `items` and `gp` in the
// `StartingOption` shape without mutating untouched entries.
import { useContext } from 'preact/hooks';
import { textRefs } from '#lib/refs.ts';
import { EditorEnvContext } from '../editor-env.ts';
import { PageFormContext } from './context.ts';
import type { StartingItem, StartingOption } from '#rulesets/dnd-5e-2024/types.ts';
import EditableLine, { RemoveFromCard } from './EditableLine.tsx';
import { Field, Fields, MoveButtons, Optional } from './Field.tsx';
import RefList from './RefList.tsx';
import Scrub from './Scrub.tsx';
import { refName } from '#site/lib/create/ref-name.ts';
import { startingOption } from '#site/rulesets/dnd-5e-2024/lib/starting-equipment.ts';
import { toMarkdown } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { renderInlineMarkdown } from '#site/lib/entries/markdown.ts';

export interface StartingEquipmentCardProps {
  /** Zero-based option index (0 → A, 1 → B, …). */
  index: number;
  /** Control path prefix (e.g. `equipment.0`). */
  path: string;
  /** The option being edited. */
  option: StartingOption;
  /** Library records for picking equipment refs by name. */
  library?: { type: string; id: string; name: string }[];
  onChange: (next: StartingOption) => void;
  /** Called to remove this option when `canRemove` is true. */
  onRemove?: () => void;
  canRemove?: boolean;
  /** How many options there are, and how to take this one to another place, which is its letter. */
  order?: { count: number; onMove: (to: number) => void };
  /** What the option is worth, as markdown, printed faintly beside it. */
  worth?: string;
}

const RULESET = 'dnd-5e-2024';

function optionLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

export default function StartingEquipmentCard({
  index,
  path,
  option,
  library = [],
  onChange,
  onRemove,
  canRemove = false,
  order,
  worth,
}: StartingEquipmentCardProps) {
  const { setOpen } = useContext(PageFormContext);
  const letter = optionLetter(index);
  const equipment = library
    .filter((r) => r.type === 'equipment')
    .sort((a, b) => a.name.localeCompare(b.name));
  // The box's search offers the whole library, so a link in a text line may be to anything in it.
  const names = useContext(EditorEnvContext)?.textRefs.names ?? new Map(library.map((r) => [`${r.type}/${r.id}`, r.name]));
  const items = option.items ?? [];

  const controls = [
    `${path}.items`,
    `${path}.gp`,
    ...items.flatMap((_, j) => [
      `${path}.items.${j}`,
      `${path}.items.${j}.ref`,
      `${path}.items.${j}.count`,
      `${path}.items.${j}.note`,
    ]),
  ];

  const updateItems = (nextItems: StartingItem[]) => {
    const next: StartingOption = { ...option };
    if (nextItems.length > 0) next.items = nextItems;
    else delete next.items;
    onChange(next);
  };

  const setGp = (gp: number | undefined) => {
    const { gp: _gp, ...rest } = option;
    onChange(gp === undefined ? rest : { ...rest, gp });
  };

  const hasContent = items.length > 0 || option.gp !== undefined;
  // A ref the library doesn't hold reads as its id's words.
  const known = new Map(items.flatMap((item) => (typeof item === 'string' ? textRefs(item, path).refs.map(({ ref }) => ref) : [item.ref])).map((ref) => [ref, refName(ref, names)]));
  // The page's own markdown, so a line written in the text editor reads as typed; its links read as names.
  const print = (line: string) => <span dangerouslySetInnerHTML={{ __html: renderInlineMarkdown(line, { names: known, ruleset: RULESET, plain: true }) }} />;

  return (
    <EditableLine
      path={path}
      empty={!hasContent}
      label={`Equipment option ${letter}`}
      controls={controls}
      {...(worth && { aside: print(worth) })}
      actions={
        <>
          {order && (
            <MoveButtons
              name={(at) => `equipment option ${optionLetter(at)}`}
              index={index}
              count={order.count}
              onMove={(to) => {
                order.onMove(to);
                setOpen(path.replace(/\d+$/, String(to)));
              }}
            />
          )}
          {canRemove && onRemove && <RemoveFromCard path={path} onRemove={onRemove} />}
        </>
      }
      editor={
        <Fields>
          <Field label="Items" stacked>
            <RefList<StartingItem>
              label={`Option ${letter} items`}
              row={`Option ${letter} item`}
              path={`${path}.items`}
              keys={{ link: 'ref' }}
              add={`Add to option ${letter} from the library`}
              rows={items}
              onChange={updateItems}
              records={equipment}
              noted
              count={999}
              text={{ links: true, placeholder: 'as printed, such as 20 Arrows' }}
            />
          </Field>
          <Field label="Gold">
            <Optional label="Gold" present={option.gp !== undefined} onAdd={() => setGp(10)} onRemove={() => setGp(undefined)}>
              <Scrub label={`Option ${letter} gold (GP)`} path={`${path}.gp`} value={option.gp ?? 10} min={0} format={(n) => `${n} GP`} onChange={setGp} />
            </Optional>
          </Field>
        </Fields>
      }
    >
      {hasContent ? print(toMarkdown(startingOption(option, letter, known))) : <span class="page-placeholder">({letter}) Empty option</span>}
    </EditableLine>
  );
}
