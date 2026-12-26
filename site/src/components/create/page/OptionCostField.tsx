// What a class option costs (docs/site/create.md#the-class-form): a number of something the class counts, "2 Sorcery Points". The
// something is suggested from the class table's own columns, and any other can be typed.
import { useContext } from 'preact/hooks';
import { nounFor } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { PageFormContext } from './context.ts';
import { Optional } from './Field.tsx';
import EditText from './EditText.tsx';
import Scrub from './Scrub.tsx';
import SuggestText from './SuggestText.tsx';

/** A plural's singular, by its last word: "Sorcery Points" is "Sorcery Point". */
const singular = (words: string): string => (/(?:ss|x|ch|sh)es$/i.test(words) ? words.slice(0, -2) : /[^us]s$/i.test(words) ? words.slice(0, -1) : words);

/** `n` of `words`, whichever number the words came in: "1 Sorcery Point", "2 Sorcery Points". */
export function costText(n: number, words: string): string {
  return `${n} ${nounFor(n, singular(words))}`;
}

export function OptionCostField({ path, value, onChange }: { path: string; value: string | undefined; onChange: (value: string | undefined) => void }) {
  const columns = useContext(PageFormContext).own?.column ?? [];
  const read = value === undefined ? undefined : /^(\d+) (.*)$/s.exec(value);
  const count = Number(read?.[1] ?? 1);
  const unit = read?.[2] ?? '';
  return (
    <>
      <Optional label="Cost" present={value !== undefined} onAdd={() => onChange(costText(1, columns[0] ?? 'Points'))} onRemove={() => onChange(undefined)}>
        {read ? (
          <>
            <Scrub label="Cost" path={path} value={count} min={1} max={99} onChange={(n) => onChange(costText(n, unit))} />
            <SuggestText label="What it costs" path={`${path}.unit`} value={unit} options={[...new Set(columns.map((name) => costText(count, name).replace(/^\d+ /, '')))]} placeholder="Points" onChange={(words) => onChange(`${count} ${words ?? ''}`)} />
          </>
        ) : (
          // A cost in other words, from an entry written elsewhere.
          <EditText label="Cost" path={path} value={value} onChange={onChange} />
        )}
      </Optional>
      {value !== undefined && columns.length === 0 && <span class="page-inline-note">A column in the class table can count these by level.</span>}
    </>
  );
}
