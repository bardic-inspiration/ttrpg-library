// The landing page's wide search (docs/site/landing.md#landing-page): the search field
// (docs/site/search.md#search), which without JavaScript is a form that opens the defaultType page, and which
// rests on "Look up anything:" and the official entries' names, one at a time in random order, none twice
// before the rest, fading each in and out.
import { useCallback, useEffect, useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#site/lib/gallery/config.ts';
import { shuffle } from '#site/lib/shared/card-cycle.ts';
import { loadLibrary } from '#site/lib/data/library-view.ts';
import SearchBox from '../search/SearchBox.tsx';
import './landing-search.css';

export interface LandingSearchProps {
  base: string;
  ruleset: string;
  /** The page a plain submit opens with the query, without JavaScript. */
  action: string;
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
      queue = shuffle(names);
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
      setName(names[0]);
      setVisible(true);
      return;
    }
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: ReturnType<typeof setInterval> | undefined;
    let swap: ReturnType<typeof setTimeout> | undefined;
    const fade = () => {
      const slot = document.querySelector<HTMLElement>('.landing__suggestion');
      return slot ? parseFloat(getComputedStyle(slot).transitionDuration) * 1000 || 0 : 0;
    };
    const stop = () => {
      clearInterval(timer);
      clearTimeout(swap);
    };
    const start = () => {
      stop();
      setVisible(true);
      if (motion.matches) {
        setName(names[0]);
        return;
      }
      const next = rounds(names);
      let shown = next();
      setName(shown);
      timer = setInterval(() => {
        if (document.hidden) return;
        setVisible(false);
        swap = setTimeout(() => {
          shown = next(shown);
          setName(shown);
          setVisible(true);
        }, fade());
      }, HOLD_MS);
    };
    start();
    motion.addEventListener('change', start);
    return () => {
      motion.removeEventListener('change', start);
      stop();
    };
  }, [names.join('\n')]);
  return { name, visible };
}

export default function LandingSearch({ base, ruleset, action, suggestions }: LandingSearchProps) {
  const { name, visible } = useCycle(suggestions);
  const loadEntries = useCallback(() => loadLibrary(base), [base]);

  return (
    <SearchBox
      id="landing-search"
      class="landing__search"
      action={action}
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
