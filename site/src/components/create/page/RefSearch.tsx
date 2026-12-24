// Search for a library entry to add to a page form's list (docs/site/create.md#page-forms), such as a creature's gear or spells:
// a search field whose matches drop under it. Choosing one adds its ref; where the list takes plain text, what was typed can be added
// as written when the library has nothing by that name.
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import Floating from '#site/components/shared/Floating.tsx';
import EntryRow from '#site/components/shared/EntryRow.tsx';
import { ComboboxInput } from '#site/components/shared/ComboboxInput.tsx';
import SearchIcon from '#site/icons/Search.tsx';
import { fold } from '#lib/text.ts';
import { refChoices, refHit } from '#site/lib/create/editor-support.ts';
import type { RefHit } from '#site/components/shared/RulesTextEditor.tsx';
import type { RefRecord } from './RefPick.tsx';

export interface RefSearchProps {
  /** Accessible name, such as "Add gear from the library". */
  label: string;
  records: readonly RefRecord[];
  /** Adds the ref chosen, `<type>/<id>`. */
  onRef: (ref: string) => void;
  /** Adds what was typed as plain text; without it only a library entry can be added. */
  onText?: (text: string) => void;
  /** The entries listed before anything is typed, where they're few enough to choose from by eye. */
  offer?: readonly RefRecord[];
  path?: string;
  /** Takes focus as it appears, in a card opened to add to an empty list. */
  autoFocus?: boolean;
}

interface Choice {
  key: string;
  label: string;
  kind: string;
  /** The entry's type, for its accent. */
  type?: string;
  take: () => void;
}

export default function RefSearch({ label, records, onRef, onText, offer = [], path, autoFocus }: RefSearchProps) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  /** The match in hand: the first of what was typed, and none of the entries offered until an arrow key reaches one. */
  const [active, setActive] = useState(-1);
  // Before the card around it takes focus, which it leaves to a control that already has it.
  useLayoutEffect(() => {
    if (autoFocus) box.current?.querySelector('input')?.focus();
  }, []);
  // The `@` that links an entry in prose works here too.
  const text = query.trim().replace(/^@/, '').trim();

  const hits: RefHit[] = text ? refChoices(text, [...records], []) : offer.map((record) => refHit(record));
  const exact = hits.some((hit) => fold(hit.label) === fold(text));
  const choices: Choice[] = [
    ...hits.map((hit) => ({ key: hit.body, label: hit.label, kind: hit.kind ?? '', type: hit.body.slice('ref:'.length).split('/')[0]!, take: () => onRef(hit.body.slice('ref:'.length)) })),
    ...(onText && text && !exact ? [{ key: 'text', label: `Add “${text}” as text`, kind: 'No link', take: () => onText(text) }] : []),
  ];
  const at = Math.min(active, choices.length - 1);
  const shown = open && (text !== '' || offer.length > 0);
  const take = (choice: Choice | undefined) => {
    if (!choice) return;
    choice.take();
    setQuery('');
    setActive(-1);
  };

  return (
    <div class="search-field ref-search" ref={box} data-control-path={path}>
      <SearchIcon />
      <ComboboxInput
        label={label}
        placeholder="From Library…"
        controls={`${id}-list`}
        expanded={shown}
        {...(shown && at >= 0 && { activeDescendant: `${id}-${at}` })}
        value={query}
        onInput={(value) => {
          setQuery(value);
          setActive(value.trim() ? 0 : -1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
        onKeyDown={(event) => {
          if (!shown) return;
          const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
          if (step !== undefined && choices.length > 0) {
            event.preventDefault();
            const next = at < 0 && step < 0 ? choices.length - 1 : (at + step + choices.length) % choices.length;
            setActive(next);
            document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
          } else if (event.key === 'Enter') {
            event.preventDefault();
            take(choices[at]);
          } else if (event.key === 'Escape') {
            // The first Escape closes the matches; the next one, the card.
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {shown && (
        <Floating anchor={box} open label={label} trigger="click" placement="auto" topLayer focus={false} class="ref-search__list" onClose={() => setOpen(false)}>
          {choices.length === 0 ? (
            <p class="ref-search__none">Nothing in the library by that name</p>
          ) : (
            <div id={`${id}-list`} role="listbox" aria-label={label}>
              {choices.map((choice, i) => (
                <EntryRow
                  key={choice.key}
                  variant="option"
                  id={`${id}-${i}`}
                  name={choice.label}
                  keyLine={choice.kind}
                  {...(choice.type && { type: choice.type, query: text })}
                  active={i === at}
                  // Before the field's blur, which closes the list.
                  onMouseDown={(event) => {
                    event.preventDefault();
                    take(choice);
                  }}
                />
              ))}
            </div>
          )}
        </Floating>
      )}
    </div>
  );
}
