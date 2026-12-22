// A least and a most as one control (docs/site/create.md#page-forms): "1 to 3". The two are the same number until the most is raised
// above the least, which is what an entry without a most stores.
import Scrub from './Scrub.tsx';

export interface RangeFieldProps {
  /** Accessible name, from its printed label. */
  label: string;
  least: number;
  /** Absent when the value doesn't vary. */
  most: number | undefined;
  min: number;
  max: number;
  onChange: (least: number, most: number | undefined) => void;
  /** Control path of the least; the most's is `mostPath`. */
  path?: string;
  mostPath?: string;
}

export default function RangeField({ label, least, most, min, max, onChange, path, mostPath }: RangeFieldProps) {
  const top = Math.max(least, most ?? least);
  const set = (nextLeast: number, nextTop: number) => onChange(nextLeast, nextTop > nextLeast ? nextTop : undefined);
  return (
    <span class="page-inline-group" role="group" aria-label={label}>
      <Scrub label={`${label}: least`} {...(path && { path })} value={least} min={min} max={max} onChange={(next) => set(next, most === undefined ? next : top)} />
      <span>to</span>
      <Scrub label={`${label}: most`} {...(mostPath && { path: mostPath })} value={top} min={least} max={max} onChange={(next) => set(least, next)} />
    </span>
  );
}
