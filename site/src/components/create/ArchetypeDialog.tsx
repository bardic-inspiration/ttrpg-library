// Archetype starts (docs/site/create.md#archetype-starts): choose a creature type, a role, and a challenge rating, and the draft's
// unlocked fields are filled from the library's profile of that type.
import { useState } from 'preact/hooks';
import { capitalize } from '#lib/wording/grammar.ts';
import Button from '#site/components/shared/Button.tsx';
import Dialog from '#site/components/shared/Dialog.tsx';
import ListPick from './page/ListPick.tsx';
import type { Role } from '#site/lib/create/archetype.ts';

export interface ArchetypeDialogProps {
  open: boolean;
  onClose: () => void;
  /** What takes focus once it closes, when the control that opened it is gone. */
  returnFocus?: () => HTMLElement | null | undefined;
  /** The creature types that have a profile, with the roles the library has in each. */
  choices: { type: string; roles: Role[] }[];
  /** The challenge ratings the balance targets have. */
  crs: number[];
  crLabel: (cr: number) => string;
  /** Whether the draft holds anything the start would replace, which the dialog then says. */
  replaces: boolean;
  /** Fills the draft; resolves when the donors have loaded. */
  start: (choice: { type: string; role: Role; cr: number }) => Promise<void>;
}

const word = (value: string): string => capitalize(value).replace(/-/g, ' ');

export default function ArchetypeDialog({ open, onClose, returnFocus, choices, crs, crLabel, replaces, start }: ArchetypeDialogProps) {
  const [type, setType] = useState<string>();
  const [role, setRole] = useState<Role>();
  const [cr, setCr] = useState<number>(crs.includes(1) ? 1 : crs[0]!);
  const [busy, setBusy] = useState(false);
  const chosenType = type ?? choices[0]?.type;
  const roles = choices.find((c) => c.type === chosenType)?.roles ?? [];
  const chosenRole = role && roles.includes(role) ? role : roles[0];
  return (
    <Dialog id="create-archetype" class="create-dialog" label="Start from" open={open} onClose={onClose} {...(returnFocus && { returnFocus })}>
      <div class="archetype">
        <h2>Start from a creature type</h2>
        <p>Fills the abilities, senses, immunities, and actions from the library's creatures of that type and role, with numbers placed in the challenge rating's row. Locked fields stay as they are, and everything stays editable.</p>
        {choices.length === 0 ? <p>The library has no profiles to start from.</p> : (
          <>
            <label class="create-field">
              <span class="create-field__label">Type</span>
              <ListPick label="Type" value={chosenType!} options={choices.map((c) => ({ value: c.type, label: word(c.type) }))} onChange={(value) => { setType(value); setRole(undefined); }} />
            </label>
            <label class="create-field">
              <span class="create-field__label">Role</span>
              <ListPick label="Role" value={chosenRole ?? ''} options={roles.map((value) => ({ value, label: word(value) }))} onChange={(value) => setRole(value as Role)} />
            </label>
            <label class="create-field">
              <span class="create-field__label">Challenge rating</span>
              <ListPick label="Challenge rating" value={String(cr)} options={crs.map((value) => ({ value: String(value), label: crLabel(value) }))} onChange={(value) => setCr(Number(value))} />
            </label>
          </>
        )}
        {replaces && <p>Replaces the stat block you’ve written, except locked fields. Undo brings it back.</p>}
        <div class="rescale__actions">
          <Button
            variant="primary"
            disabled={busy || !chosenType || !chosenRole}
            onClick={async () => {
              if (!chosenType || !chosenRole) return;
              setBusy(true);
              try {
                await start({ type: chosenType, role: chosenRole, cr });
                onClose();
              } finally {
                setBusy(false);
              }
            }}
          >
            Start
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Dialog>
  );
}
