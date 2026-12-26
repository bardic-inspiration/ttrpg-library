// Faint "+ Part" button for page forms (docs/site/create.md#page-forms): sits where an optional
// part would print, adds the part, and optionally opens its editor card.
import { article } from '#lib/wording/grammar.ts';
import { focusAdded } from '#site/components/shared/focus.ts';
import { useContext } from 'preact/hooks';
import Button from '#site/components/shared/Button.tsx';
import { PageFormContext } from './context.ts';

export interface GhostAddProps {
  /** Label shown after "+ " (e.g. "Add effect", "Prerequisite"). */
  label: string;
  onAdd: () => void;
  /** Optional editor card path to open after adding. */
  openPath?: string;
  /** Control path of what it adds, so a problem that it's missing leads here. */
  path?: string;
  /** The entry needs what it adds, so it reads as a prompt for it (“Choose a height…”) in place of a faint add. */
  required?: boolean;
  /** What the prompt asks for when the entry needs it: `add` for an item of a list, where there is nothing to choose from. */
  prompt?: 'choose' | 'add';
}

export default function GhostAdd({ label, onAdd, openPath, path, required, prompt = 'choose' }: GhostAddProps) {
  const { setOpen } = useContext(PageFormContext);
  return (
    <Button
      variant="ghost"
      class={required ? 'page-ghost-add page-ghost-add--required' : 'page-ghost-add'}
      data-control-path={path}
      onClick={(event: Event) => {
        focusAdded(event.currentTarget as Element);
        onAdd();
        if (openPath) setOpen(openPath);
      }}
    >
      {required ? `${prompt === 'add' ? 'Add' : 'Choose'} ${article(label)} ${label.toLowerCase()}…` : `+ ${label}`}
    </Button>
  );
}
