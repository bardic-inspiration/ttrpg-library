// A lock on one field or item (docs/site/create.md#locks): while locked, no tool changes it. Without a create page around it, nothing shows.
import { useContext } from 'preact/hooks';
import Button from '#site/components/shared/Button.tsx';
import { LockContext } from './lock-env.ts';

export default function LockToggle({ path, label }: { path: string; label: string }) {
  const env = useContext(LockContext);
  if (!env) return null;
  const on = env.has(path);
  return (
    <Button variant="ghost" class="create-lock" aria-pressed={on} aria-label={`${on ? 'Unlock' : 'Lock'} ${label}`} onClick={() => env.toggle(path)}>
      {on ? 'Locked' : 'Lock'}
    </Button>
  );
}

/** A RepeatList's `lock`: one toggle per item, at `<field>.<index>`. */
export const lockItem = (field: string, noun: string) => (_item: unknown, index: number) => <LockToggle path={`${field}.${index}`} label={`${noun} ${index + 1}`} />;
