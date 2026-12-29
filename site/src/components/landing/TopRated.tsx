// Top rated (docs/site/landing.md#landing-page): the ruleset's best-reviewed homebrew entries, ranked by the
// weighted rating (docs/site/reviews.md#the-formula), with a type menu. Ratings are browser data, so this is
// an island: the server renders the heading and a note, and the list appears once the reviews load.
import { useEffect, useState } from 'preact/hooks';
import { TOP_RATED, type RatedCandidate } from '#site/lib/landing/landing.ts';
import { rankedEntries } from '#site/lib/reviews/summary.ts';
import { useReviews } from '#site/lib/reviews/use-reviews.ts';
import { sectionHeadingClasses } from '#site/lib/shared/section-heading.ts';
import ChevronDownIcon from '#site/icons/ChevronDown.tsx';
import Count from '../shared/Count.tsx';
import EntryRow from '../shared/EntryRow.tsx';
import Popover from '../shared/Popover.tsx';
import { Radio } from '../shared/Controls.tsx';
import './top-rated.css';

/** Where the chosen type is kept for the session. */
export const TOP_RATED_TYPE_KEY = 'ttrpg-library:top-rated-type';

export interface TopRatedProps {
  /** The site base, under which entry paths sit. */
  base: string;
  candidates: RatedCandidate[];
  /** The plural label of each type among the candidates. */
  types: Record<string, string>;
  /** Renders the list before hydration; for tests. */
  ready?: boolean;
}

const read = (): string => {
  try {
    return window.sessionStorage.getItem(TOP_RATED_TYPE_KEY) ?? '';
  } catch {
    return '';
  }
};
const write = (type: string): void => {
  try {
    if (type) window.sessionStorage.setItem(TOP_RATED_TYPE_KEY, type);
    else window.sessionStorage.removeItem(TOP_RATED_TYPE_KEY);
  } catch {
    // The choice just isn't kept.
  }
};

export default function TopRated({ base, candidates, types, ready: initial = false }: TopRatedProps) {
  const [ready, setReady] = useState(initial);
  const [chosen, setChosen] = useState('');
  const reviews = useReviews();
  useEffect(() => {
    setChosen(read());
    setReady(true);
  }, []);

  const classes = sectionHeadingClasses('page');
  const byKey = new Map(candidates.map((c) => [c.key, c]));
  const nameOf = (key: string) => byKey.get(key)?.name ?? key;
  // Only reviews of the ruleset's reviewable entries count, as the prior is their mean.
  const own = reviews.filter((r) => byKey.has(r.entryKey));
  const ranked = rankedEntries(own, { nameOf });
  const counts = new Map<string, number>();
  for (const e of ranked) {
    const type = byKey.get(e.entryKey)!.type;
    counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  const typeIds = [...counts.keys()].sort((a, b) => (types[a] ?? a).localeCompare(types[b] ?? b, 'en'));
  const type = counts.has(chosen) ? chosen : '';
  const shown = (type ? ranked.filter((e) => byKey.get(e.entryKey)!.type === type) : ranked).slice(0, TOP_RATED);

  const trigger = (
    <>
      {type ? (types[type] ?? type) : 'All types'}
      <ChevronDownIcon />
    </>
  );
  const choose = (next: string) => {
    setChosen(next);
    write(next);
  };

  return (
    <>
      <div class={classes.wrapper}>
        <h2 class={classes.title} id="top-rated">
          Top rated
        </h2>
        <span class="section-heading__description">by reviews</span>
        {ready && typeIds.length > 0 && (
          <Popover id="top-rated-type" label="Type" class="filter top-rated__type" buttonClass="filter-button" active={type !== ''} trigger={trigger}>
            <ul class="menu__values" role="radiogroup" aria-label="Type">
              <li class="menu__value">
                <Radio id="top-rated-type-all" name="top-rated-type" checked={type === ''} onChange={() => choose('')}>
                  All types <Count variant="plain" value={ranked.length} hint={ranked.length === 1 ? 'entry' : 'entries'} />
                </Radio>
              </li>
              {typeIds.map((id) => (
                <li key={id} class="menu__value">
                  <Radio id={`top-rated-type-${id}`} name="top-rated-type" checked={type === id} onChange={() => choose(id)}>
                    {types[id] ?? id} <Count variant="plain" value={counts.get(id)!} hint={counts.get(id) === 1 ? 'entry' : 'entries'} />
                  </Radio>
                </li>
              ))}
            </ul>
          </Popover>
        )}
      </div>
      {!ready ? (
        <p class="top-rated__note">Top rated needs JavaScript.</p>
      ) : shown.length === 0 ? (
        <p class="top-rated__note">{type ? `No rated ${(types[type] ?? type).toLowerCase()} yet.` : 'No entries have enough reviews yet.'}</p>
      ) : (
        <ol class="entry-rows top-rated__list">
          {shown.map((e, i) => {
            const c = byKey.get(e.entryKey)!;
            return (
              <EntryRow
                key={e.entryKey}
                rank={i + 1}
                href={`${base}${c.path}`}
                name={c.name}
                keyLine={c.keyLine}
                line={c.line}
                type={c.type}
                rating={{ mean: e.mean, count: e.count }}
              />
            );
          })}
        </ol>
      )}
    </>
  );
}
