// A lock on one field or item (docs/site/create.md#locks): while locked, no tool changes it. Without a create page around it, nothing shows.
import { useContext } from 'preact/hooks';
import Button from '#site/components/shared/Button.tsx';
import LockIcon from '#site/icons/Lock.tsx';
import { LockContext } from './lock-env.ts';

export default function LockToggle({ path, label }: { path: string; label: string }) {
  const env = useContext(LockContext);
  if (!env) return null;
  const on = env.has(path);
  return (
    <Button variant="ghost" class="create-lock" label={`${on ? 'Unlock' : 'Lock'} ${label}`} title={on ? `Unlock ${label}` : `Lock ${label}: Rescale, Start from, and Parts keep it`} aria-pressed={on} onClick={() => env.toggle(path)}>
      <LockIcon open={!on} />
    </Button>
  );
}
