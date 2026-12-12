// The landing page's wide search field (docs/site/landing.md#landing-page): once hydrated, it replaces the
// page's search form (which opens the defaultType page without JavaScript) with the search field
// (docs/site/search.md#search), which rests on "Look up anything:" and the official entries' names, one at
// a time in random order, none twice before the rest, fading each in and out.
import { useCallback, useEffect, useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#site/lib/gallery/config.ts';
import { loadLibrary } from '#site/lib/data/library-view.ts';
import SearchBox from '../search/SearchBox.tsx';
import './landing-search.css';

export interface LandingSearchProps {
  base: string;
  ruleset: string;
  /** Official entries' names the resting field cycles through. */
  suggestions: string[];
}

const registry = registryJson as unknown as Registry;
const HOLD_MS = 3000;

/** The next name of a shuffled round, never the one just shown first in a new round. */
function rounds(names: string[]): (shown?: string) => string {
  let queue: string[] = [];
  return (shown) => {
    if (queue.length === 0) {
      queue = [...names];
      for (let i = queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [queue[i], queue[j]] = [queue[j]!, queue[i]!];
      }
      if (queue[queue.length - 1] === shown) queue.unshift(queue.pop()!);
    }
    return queue.pop()!;
  };
}

function useCycle(names: string[]): { name: string | undefined; visible: boolean } {
  const [name, setName] = useState<string | undefined>(names[0]);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (names.length < 2) {
      setVisible(true);
      return;
    }
    const next = rounds(names);
    let shown = next();
    setName(shown);
    setVisible(true);
    let swap: ReturnType<typeof setTimeout> | undefined;
    const fade = () => {
      const slot = document.querySelector<HTMLElement>('.landing__suggestion');
      return slot ? parseFloat(getComputedStyle(slot).transitionDuration) * 1000 || 0 : 0;
    };
    const timer = setInterval(() => {
      if (document.hidden) return;
      setVisible(false);
      swap = setTimeout(() => {
        shown = next(shown);
        setName(shown);
        setVisible(true);
      }, fade());
    }, HOLD_MS);
    return () => {
      clearInterval(timer);
      clearTimeout(swap);
    };
  }, [names.join('\n')]);
  return { name, visible };
}

export default function LandingSearch({ base, ruleset, suggestions }: LandingSearchProps) {
  const { name, visible } = useCycle(suggestions);
  const [ready, setReady] = useState(false);
  const loadEntries = useCallback(() => loadLibrary(base), [base]);

  // The form serves readers without JavaScript; once hydrated, the field takes its place.
  useEffect(() => {
    const form = document.querySelector<HTMLFormElement>('[data-landing-form]');
    if (form) form.hidden = true;
    setReady(true);
  }, []);

  if (!ready) return null;

  return (
    <SearchBox
      id="landing-search"
      class="landing__search"
      base={base}
      ruleset={ruleset}
      registry={registry}
      loadEntries={loadEntries}
      withRules
      placeholder="Search creatures, spells, items, rules…"
      idle={
        <>
          Look up anything:
          {name && (
            <span class="landing__suggestion" data-visible={visible ? 'true' : 'false'}>
              {' '}
              {name}
            </span>
          )}
        </>
      }
    />
  );
}
