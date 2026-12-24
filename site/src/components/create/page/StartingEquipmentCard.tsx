// Starting-equipment option card (docs/site/create.md#the-background-form), shared by the
// background and class page forms. Edits one lettered option's `items` and `gp` in the
// `StartingOption` shape without mutating untouched entries.
import { useContext } from 'preact/hooks';
import { PageFormContext } from './context.ts';
import type { StartingItem, StartingOption } from '#rulesets/dnd-5e-2024/types.ts';
import Button from '#site/components/shared/Button.tsx';
import EditableLine, { RemoveFromCard } from './EditableLine.tsx';
import { Field, Fields, MoveButtons, Optional } from './Field.tsx';
import RefList from './RefList.tsx';
import Scrub from './Scrub.tsx';
import { refName } from '#site/lib/create/ref-name.ts';
import { startingOption } from '#site/rulesets/dnd-5e-2024/lib/starting-equipment.ts';
import { toPlain } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';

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
  /** What the option is worth, printed faintly beside it. */
  worth?: string;
}

function optionLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

/** Formats `{ref:equipment/id Label}` tokens as plain text for the printed summary line. */
function cleanText(text: string, names: Map<string, string>): string {
  return text.replace(/\{ref:([^\s}]+)(?:\s+([^}]+))?\}/g, (_match, ref: string, label?: string) => {
    if (label) return label;
    return refName(ref, names);
  });
}

/** The option as the detail page words it, in plain text. */
export function printedOption(option: StartingOption, index: number, names: Map<string, string> = new Map()): string {
  const letter = optionLetter(index);
  if (!option.items?.length && option.gp === undefined) return `(${letter}) Empty option`;
  // A ref the library doesn't hold reads as its id's words.
  const refs = (option.items ?? []).flatMap((item) => (typeof item === 'string' ? [] : [item.ref]));
  const known = new Map([...refs.map((ref) => [ref, refName(ref)] as const), ...names]);
  return toPlain(startingOption(option, letter, known), known, (text) => cleanText(text, known));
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
  const names = new Map(equipment.map((r) => [`equipment/${r.id}`, r.name]));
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

  const summary = printedOption(option, index, names);
  const hasContent = items.length > 0 || option.gp !== undefined;

  return (
    <EditableLine
      path={path}
      empty={!hasContent}
      label={`Equipment option ${letter}`}
      controls={controls}
      {...(worth && { aside: worth })}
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
      {hasContent ? summary : <span class="page-placeholder">{summary}</span>}
    </EditableLine>
  );
}
