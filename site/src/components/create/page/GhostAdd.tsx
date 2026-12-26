// Faint "+ Part" button for page forms (docs/site/create.md#page-forms): sits where an optional
// part would print, adds the part, and optionally opens its editor card.
import { focusAdded } from '#site/components/shared/focus.ts';
import { useContext } from 'preact/hooks';
import Button from '#site/components/shared/Button.tsx';
import { PageFormContext } from './context.ts';

export interface GhostAddProps {
  /** Label shown after "+ " (e.g. "Add effect", "Prerequisite"). */
  label: string;
  onAdd: () => void;
  /** Its accessible name, where the label alone doesn't say what it adds, such as a section heading's "Add". */
  name?: string;
  /** Optional editor card path to open after adding. */
  openPath?: string;
  /** Control path of what it adds, so a problem that it's missing leads here. */
  path?: string;
  /** The entry needs what it adds, so it reads as a prompt for it (“Choose a height…”) in place of a faint add. */
  required?: boolean;
}

export default function GhostAdd({ label, name, onAdd, openPath, path, required }: GhostAddProps) {
  const { setOpen } = useContext(PageFormContext);
  return (
    <Button
      variant="ghost"
      class={required ? 'page-ghost-add page-ghost-add--required' : 'page-ghost-add'}
      data-control-path={path}
      aria-label={name}
      onClick={(event: Event) => {
        focusAdded(event.currentTarget as Element);
        onAdd();
        if (openPath) setOpen(openPath);
      }}
    >
      {required ? `Choose a ${label.toLowerCase()}…` : `+ ${label}`}
    </Button>
  );
}
