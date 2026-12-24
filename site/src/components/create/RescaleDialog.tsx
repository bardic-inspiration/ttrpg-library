// Rescale's dialog (docs/site/create.md#rescale): pick a challenge rating, see what would change, then Apply or Cancel.
// Nothing changes until Apply.
import { useState } from 'preact/hooks';
import Button from '#site/components/shared/Button.tsx';
import Dialog from '#site/components/shared/Dialog.tsx';
import { Chip } from '#site/components/shared/Controls.tsx';
import type { Rescaled } from '#site/lib/create/rescale.ts';

export interface RescaleDialogProps {
  open: boolean;
  onClose: () => void;
  /** The challenge ratings the balance targets have, in order. */
  crs: number[];
  current: number;
  /** Whether the draft's challenge rating is locked, which keeps Rescale from running. */
  locked: boolean;
  /** What moving to `cr` would do. */
  preview: (cr: number) => Rescaled;
  apply: (result: Rescaled) => void;
  label: (cr: number) => string;
}

export default function RescaleDialog({ open, onClose, crs, current, locked, preview, apply, label }: RescaleDialogProps) {
  const [target, setTarget] = useState<number>();
  const result = target !== undefined && target !== current && !locked ? preview(target) : undefined;
  const close = () => {
    setTarget(undefined);
    onClose();
  };
  return (
    <Dialog id="create-rescale" class="create-dialog" label="Rescale" open={open} onClose={close}>
      <div class="rescale">
        <h2>Rescale to another challenge rating</h2>
        {locked ? <p>The challenge rating is locked. Unlock it to rescale.</p> : (
          <>
            <p>Moves ability scores, Armor Class, hit dice, and damage dice toward the library's targets. Locked fields stay as they are.</p>
            <div class="create-chips" role="group" aria-label="Target challenge rating">
              {crs.filter((cr) => cr !== current).map((cr) => (
                <Chip key={cr} pressed={target === cr} tone="type" text={label(cr)} onChange={() => setTarget(cr)} />
              ))}
            </div>
          </>
        )}
        {result && (
          <div role="status">
            {result.changes.length === 0 ? <p>Nothing else needs to change.</p> : (
              <ul class="rescale__changes" aria-label="Changes">
                {result.changes.map((change) => (
                  <li key={change.label}>
                    <strong>{change.label}</strong>: {change.from} to {change.to}
                  </li>
                ))}
              </ul>
            )}
            {result.kept && (
              <p>
                Armor Class stays {result.kept.ac}, from {result.kept.armor.join(' and ')}
                {result.kept.gives !== result.kept.ac && `, which would give ${result.kept.gives}`}.
              </p>
            )}
            <p>The result reads as challenge rating {label(result.estimate.cr)}.</p>
          </div>
        )}
        <div class="rescale__actions">
          {result && (
            <Button
              variant="primary"
              onClick={() => {
                apply(result);
                close();
              }}
            >
              Apply
            </Button>
          )}
          <Button onClick={close}>Cancel</Button>
        </div>
      </div>
    </Dialog>
  );
}
