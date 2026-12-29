// The active filters bar (docs/site/gallery.md#gallery "Active filters"): with filters beyond a fresh list's,
// "Showing", a chip per active value that removes it, Clear all, and, while the results number
// ADD_LIMIT or fewer, Add <n> to collection. Wider screens reserve the bar even when empty.
import { useRef } from 'preact/hooks';
import type { ActiveChip } from '#site/lib/gallery/list.ts';
import { ADD_LIMIT, addAllLabel } from '#site/lib/collection/view.ts';
import PlusIcon from '#site/icons/Plus.tsx';
import Button from '../shared/Button.tsx';
import { Chip } from '../shared/Controls.tsx';

export interface ActiveFiltersProps {
  chips: ActiveChip[];
  /** Whether anything beyond a fresh list is active. */
  narrowed: boolean;
  /** How many entries the list shows. */
  count: number;
  onRemove: (chip: ActiveChip) => void;
  onClear: () => void;
  onAddAll: () => void;
}

export default function ActiveFilters({ chips, narrowed, count, onRemove, onClear, onAddAll }: ActiveFiltersProps) {
  const list = useRef<HTMLUListElement>(null);
  const remove = (chip: ActiveChip, index: number) => {
    // Keep keyboard focus in the strip until its last chip is gone.
    const buttons = list.current?.querySelectorAll('button');
    (buttons?.[index + 1] ?? buttons?.[index - 1])?.focus();
    onRemove(chip);
  };
  if (!narrowed) return <div class="active-filters" data-empty="" />;
  return (
    <div class="active-filters">
      <span class="active-filters__label" id="active-filters-label">
        Showing
      </span>
      <ul ref={list} class="active-filters__chips scroll-cue-inline" aria-labelledby="active-filters-label">
        {chips.map((chip, index) => (
          <li key={chip.key}>
            <Chip as="removable" onRemove={() => remove(chip, index)}>
              {chip.label}
            </Chip>
          </li>
        ))}
      </ul>
      <Button variant="link" class="active-filters__clear" onClick={onClear}>
        Clear all
      </Button>
      {count > 0 && count <= ADD_LIMIT && (
        <Button class="active-filters__add" aria-label={addAllLabel(count)} onClick={onAddAll}>
          <PlusIcon /> <span class="active-filters__full">{addAllLabel(count)}</span>
          <span class="active-filters__short" aria-hidden="true">Add {count}</span>
        </Button>
      )}
    </div>
  );
}
