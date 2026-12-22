// Starting-equipment option card (docs/site/create.md#the-background-form), shared by the
// background and class page forms. Edits one lettered option's `items` and `gp` in the
// `StartingOption` shape without mutating untouched entries.
import type { StartingItem, StartingOption } from '#rulesets/dnd-5e-2024/types.ts';
import Button from '#site/components/shared/Button.tsx';
import EditText from './EditText.tsx';
import EditableLine from './EditableLine.tsx';
import { Field, Fields, Optional, Row } from './Field.tsx';
import RefPick from './RefPick.tsx';
import RefSearch from './RefSearch.tsx';
import Scrub from './Scrub.tsx';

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
}

function optionLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

/** Formats `{ref:equipment/id Label}` tokens as plain text for the printed summary line. */
function cleanText(text: string, names: Map<string, string>): string {
  return text.replace(/\{ref:([^\s}]+)(?:\s+([^}]+))?\}/g, (_match, ref: string, label?: string) => {
    if (label) return label;
    return names.get(ref) ?? ref.replace(/^equipment\//, '');
  });
}

function formatItem(item: StartingItem, names: Map<string, string>): string {
  if (typeof item === 'string') return cleanText(item, names);
  const base = names.get(item.ref) ?? (item.ref ? item.ref.replace(/^equipment\//, '') : 'Item');
  const counted = item.count !== undefined ? `${item.count} ${base}` : base;
  return item.note ? `${counted} (${item.note})` : counted;
}

export function formatStartingOption(option: StartingOption, index: number, names: Map<string, string> = new Map()): string {
  const parts = [
    ...(option.items ?? []).map((item) => formatItem(item, names)),
    ...(option.gp !== undefined ? [`${option.gp} GP`] : []),
  ];
  const letter = optionLetter(index);
  if (parts.length === 0) return `(${letter}) Empty option`;
  const list =
    parts.length === 1
      ? parts[0]!
      : parts.length === 2
        ? `${parts[0]} and ${parts[1]}`
        : `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`;
  return `(${letter}) ${list}`;
}

export default function StartingEquipmentCard({
  index,
  path,
  option,
  library = [],
  onChange,
  onRemove,
  canRemove = false,
}: StartingEquipmentCardProps) {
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

  const updateItem = (j: number, item: StartingItem) => {
    const nextItems = items.slice();
    nextItems[j] = item;
    updateItems(nextItems);
  };

  const removeItem = (j: number) => {
    updateItems(items.filter((_, idx) => idx !== j));
  };

  const setGp = (gp: number | undefined) => {
    const { gp: _gp, ...rest } = option;
    onChange(gp === undefined ? rest : { ...rest, gp });
  };

  const summary = formatStartingOption(option, index, names);
  const hasContent = items.length > 0 || option.gp !== undefined;

  return (
    <EditableLine
      path={path}
      label={`Equipment option ${letter}`}
      controls={controls}
      actions={
        canRemove && onRemove ? (
          <Button variant="ghost" onClick={onRemove}>
            Remove
          </Button>
        ) : undefined
      }
      editor={
        <Fields>
          <Field label="Items" stacked>
            <div class="page-rows" data-control-path={`${path}.items`}>
              {items.map((item, j) => {
                const itemPath = `${path}.items.${j}`;
                const name = `Option ${letter} item ${j + 1}`;
                const text = typeof item === 'string';
                return (
                  <Row key={j} remove={`Remove option ${letter} item ${j + 1}`} onRemove={() => removeItem(j)}>
                    {text ? (
                      <span class="page-row__words">
                        <EditText label={`${name} text`} path={itemPath} value={item} placeholder="as printed, such as 20 Arrows" onChange={(val) => updateItem(j, val ?? '')} />
                      </span>
                    ) : (
                      <>
                        <RefPick label={name} path={`${itemPath}.ref`} value={item.ref} records={equipment} placeholder="Choose equipment…" onChange={(ref) => updateItem(j, { ...item, ref })} />
                        <Scrub
                          label={`${name} count`}
                          path={`${itemPath}.count`}
                          value={item.count ?? 1}
                          min={1}
                          max={999}
                          format={(n) => `× ${n}`}
                          onChange={(count) => {
                            const { count: _count, ...rest } = item;
                            updateItem(j, count === 1 ? rest : { ...rest, count });
                          }}
                        />
                        <EditText
                          label={`${name} note`}
                          path={`${itemPath}.note`}
                          value={item.note ?? ''}
                          placeholder="note"
                          onChange={(note) => {
                            const { note: _note, ...rest } = item;
                            updateItem(j, note ? { ...rest, note } : rest);
                          }}
                        />
                      </>
                    )}
                  </Row>
                );
              })}
              <RefSearch
                label={`Add to option ${letter} from the library`}
                records={equipment}
                onRef={(ref) => updateItems([...items, { ref }])}
                onText={(typed) => updateItems([...items, typed])}
              />
            </div>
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
