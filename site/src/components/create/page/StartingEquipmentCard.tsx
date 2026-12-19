// Starting-equipment option card (docs/site/create.md#the-background-form), shared by the
// background and class page forms. Edits one lettered option's `items` and `gp` in the
// `StartingOption` shape without mutating untouched entries.
import type { StartingItem, StartingOption } from '#rulesets/dnd-5e-2024/types.ts';
import Button from '#site/components/shared/Button.tsx';
import EditText from './EditText.tsx';
import EditableLine from './EditableLine.tsx';
import GhostAdd from './GhostAdd.tsx';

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

  const updateGp = (raw: string) => {
    const next: StartingOption = { ...option };
    if (raw.trim() === '') {
      delete next.gp;
    } else {
      const parsed = Number(raw);
      if (Number.isInteger(parsed) && parsed >= 0) next.gp = parsed;
    }
    onChange(next);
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
            Remove option
          </Button>
        ) : undefined
      }
      editor={
        <div class="page-starting-equipment flow">
          <div class="page-starting-equipment__items" data-control-path={`${path}.items`}>
            {items.map((item, j) => {
              const itemPath = `${path}.items.${j}`;
              if (typeof item === 'string') {
                return (
                  <div class="page-starting-equipment__row" key={j}>
                    <EditText
                      label={`Option ${letter} item ${j + 1} text`}
                      path={itemPath}
                      value={item}
                      placeholder="Item text (e.g. 20 Arrows)"
                      onChange={(val) => updateItem(j, val ?? '')}
                    />
                    <Button variant="ghost" label={`Remove option ${letter} item ${j + 1}`} onClick={() => removeItem(j)}>
                      ×
                    </Button>
                  </div>
                );
              }
              const refInLibrary = equipment.some((r) => `equipment/${r.id}` === item.ref);
              return (
                <div class="page-starting-equipment__row" key={j}>
                  <select
                    class="page-list-pick"
                    aria-label={`Option ${letter} item ${j + 1}`}
                    data-control-path={`${itemPath}.ref`}
                    value={item.ref}
                    onChange={(event) => {
                      const ref = (event.currentTarget as HTMLSelectElement).value;
                      updateItem(j, { ...item, ref });
                    }}
                  >
                    <option value="">Choose equipment…</option>
                    {item.ref && !refInLibrary && <option value={item.ref}>{item.ref}</option>}
                    {equipment.map((r) => (
                      <option key={r.id} value={`equipment/${r.id}`}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  <label class="page-starting-equipment__count">
                    <span class="visually-hidden">{`Option ${letter} item ${j + 1} count`}</span>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      class="page-edit-text"
                      aria-label={`Option ${letter} item ${j + 1} count`}
                      data-control-path={`${itemPath}.count`}
                      placeholder="×1"
                      value={item.count ?? ''}
                      onInput={(event) => {
                        const raw = (event.currentTarget as HTMLInputElement).value;
                        const nextItem = { ...item };
                        if (raw.trim() === '') {
                          delete nextItem.count;
                        } else {
                          const parsed = Number(raw);
                          if (Number.isInteger(parsed) && parsed >= 1) nextItem.count = parsed;
                        }
                        updateItem(j, nextItem);
                      }}
                    />
                  </label>
                  <EditText
                    label={`Option ${letter} item ${j + 1} note`}
                    path={`${itemPath}.note`}
                    value={item.note ?? ''}
                    placeholder="Note"
                    onChange={(note) => {
                      const nextItem = { ...item };
                      if (note) nextItem.note = note;
                      else delete nextItem.note;
                      updateItem(j, nextItem);
                    }}
                  />
                  <Button variant="ghost" label={`Remove option ${letter} item ${j + 1}`} onClick={() => removeItem(j)}>
                    ×
                  </Button>
                </div>
              );
            })}
          </div>
          <div class="page-starting-equipment__adds">
            <GhostAdd
              label="Item"
              onAdd={() => updateItems([...items, { ref: '' }])}
            />
            <GhostAdd
              label="Text item"
              onAdd={() => updateItems([...items, ''])}
            />
          </div>
          <label class="page-starting-equipment__gp">
            <span>Gold (GP)</span>
            <input
              type="number"
              min={0}
              step={1}
              class="page-edit-text"
              aria-label={`Option ${letter} gold (GP)`}
              data-control-path={`${path}.gp`}
              placeholder="0"
              value={option.gp ?? ''}
              onInput={(event) => updateGp((event.currentTarget as HTMLInputElement).value)}
            />
          </label>
        </div>
      }
    >
      {hasContent ? summary : <span class="page-placeholder">{summary}</span>}
    </EditableLine>
  );
}
