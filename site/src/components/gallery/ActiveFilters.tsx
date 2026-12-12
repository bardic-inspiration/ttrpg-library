// The active filters bar (docs/site/gallery.md#gallery "Active filters"): with filters beyond a fresh list's,
// "Showing", a chip per active value that removes it, Clear all, and, while the results number
// ADD_LIMIT or fewer, Add <n> to collection; otherwise a short hint with keyboard hints.
import type { ActiveChip } from '#site/lib/gallery/list.ts';
import { ADD_LIMIT, addAllLabel } from '#site/lib/collection/view.ts';
import PlusIcon from '#site/icons/Plus.tsx';
import Button from '../shared/Button.tsx';
import Kbd from '../shared/Kbd.tsx';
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
  if (!narrowed) {
    return (
      <div class="active-filters" data-hint="">
        <p class="active-filters__hint">
          Click a row to preview it. Open the name for the full page. <Kbd>↑</Kbd> <Kbd>↓</Kbd> step through.
        </p>
      </div>
    );
  }
  return (
    <div class="active-filters">
      <span class="active-filters__label" id="active-filters-label">
        Showing
      </span>
      <ul class="active-filters__chips" aria-labelledby="active-filters-label">
        {chips.map((chip) => (
          <li key={chip.key}>
            <Chip as="removable" onRemove={() => onRemove(chip)}>
              {chip.label}
            </Chip>
          </li>
        ))}
      </ul>
      <Button variant="link" class="active-filters__clear" onClick={onClear}>
        Clear all
      </Button>
      {count > 0 && count <= ADD_LIMIT && (
        <Button class="active-filters__add" onClick={onAddAll}>
          <PlusIcon /> {addAllLabel(count)}
        </Button>
      )}
    </div>
  );
}
