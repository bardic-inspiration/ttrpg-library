// Faint "+ Part" button for page forms (docs/site/create.md#page-forms): sits where an optional
// part would print, adds the part, and optionally opens its editor card.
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
  class?: string;
}

export default function GhostAdd({ label, name, onAdd, openPath, path, class: extra }: GhostAddProps) {
  const { setOpen } = useContext(PageFormContext);
  return (
    <Button
      variant="ghost"
      class={['page-ghost-add', extra].filter(Boolean).join(' ')}
      data-control-path={path}
      aria-label={name}
      onClick={() => {
        onAdd();
        if (openPath) setOpen(openPath);
      }}
    >
      + {label}
    </Button>
  );
}
