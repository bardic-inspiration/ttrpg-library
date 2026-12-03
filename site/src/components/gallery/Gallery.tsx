// A type's list island (docs/site.md#pages-and-navigation, docs/site.md#gallery). It loads
// library.json once, then filters, searches, and sorts the type's entries in memory, keeping the
// view in the query string. Top to bottom: the count line and the Table | Cards switch; the toolbar
// (name field, filter buttons, Sort); the active filters bar; and the results, as a table or cards.
// The logic lives in lib/gallery/; this file is the view.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { fetchFresh } from '../../lib/fetch-fresh.ts';
import { TYPE, activeType, galleryConfig, isScopePath, sortChoices, typeKey, validSort, type FacetData, type LibraryRecord, type ListView, type Registry } from '../../lib/gallery/config.ts';
import { isActive, isDefaultScope, parseQuery, toQuery, typeConfig, typeValue, withoutType, type FilterValue, type GalleryState } from '../../lib/gallery/state.ts';
import { libraryMenu } from '../../lib/gallery/menu.ts';
import { computeView } from '../../lib/gallery/view.ts';
import { activeChips, clearAll, countLine, narrowed, sourceNames } from '../../lib/gallery/list.ts';
import { rulesetRegistry } from '../../lib/gallery/library-url.ts';
import { keyLine } from '../../lib/key-line.ts';
import { phraseBook } from '../../lib/phrases.ts';
import SearchIcon from '../../icons/Search.tsx';
import SortIcon from '../../icons/Sort.tsx';
import TableIcon from '../../icons/Table.tsx';
import CardsIcon from '../../icons/Cards.tsx';
import { cartKey, pruneCart } from '../../lib/cart.ts';
import { collect, collectAll } from '../../lib/collection.ts';
import { publishView } from '../../lib/library-view.ts';
import { useCart } from '../cart/useCart.ts';
import Button from '../shared/Button.tsx';
import { Segmented } from '../shared/Controls.tsx';
import ActiveFilters from './ActiveFilters.tsx';
import Card, { cardSubtitle } from './Card.tsx';
import { FilterButtons, TypeSelect } from './Filters.tsx';
import Table from './Table.tsx';
import './gallery.css';

export interface GalleryProps {
  /** Where library.json is served, under the site base. */
  indexUrl: string;
  /** The site base, for art paths (docs/content-model.md#images). */
  base: string;
  /** Records to show without fetching, for the style guide and tests. */
  records?: LibraryRecord[];
  /** The query string to start from; defaults to the page's. */
  initialQuery?: string;
  /** Ref targets' names and grouped types' groups, from the build (docs/site.md#gallery "Filters"). */
  facetData?: FacetData;
  /** The ruleset whose Library this is; every ruleset's entries when it's left out, as in the style guide. */
  ruleset?: string;
  /** The type whose page this is: the list shows it alone, with no Type dropdown, and leaves it out of the URL. */
  type?: string;
  /** Each entry's subtitle by URL, from the build (docs/site.md#gallery "The table"). */
  subtitles?: Record<string, string>;
}

const registry = registryJson as unknown as Registry;

export default function Gallery({ indexUrl, base, records: given, initialQuery, facetData, ruleset, type: fixed, subtitles = {} }: GalleryProps) {
  const own = useMemo(() => rulesetRegistry(registry, ruleset), [ruleset]);
  const config = useMemo(() => {
    const library = galleryConfig(own, facetData);
    return fixed !== undefined && ruleset !== undefined ? typeConfig(library, typeKey(ruleset, fixed)) : library;
  }, [own, facetData, ruleset, fixed]);
  // A type page reads and writes its query without the type, which its route names.
  const pageQuery = (query: string) => (fixed === undefined ? query : withoutType(query));
  // Every ruleset's records, which the Collection reads; the list shows only its ruleset's.
  const [all, setRecords] = useState<LibraryRecord[] | undefined>(given);
  const records = useMemo(() => all?.filter((r) => Object.hasOwn(own, r.ruleset)), [all, own]);
  const [failed, setFailed] = useState(false);
  const [state, setState] = useState<GalleryState>(() =>
    parseQuery(pageQuery(initialQuery ?? (typeof window === 'undefined' ? '' : window.location.search)), config),
  );
  const info = activeType(config, state.filters);
  const [view, setView] = useState<ListView>(info?.view ?? 'table');
  const cart = useCart();
  const sheet = useRef<HTMLDivElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);

  // The table's header row sticks under the toolbar, whose height changes as its buttons wrap.
  useEffect(() => {
    const bar = toolbar.current;
    if (!bar || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => sheet.current?.style.setProperty('--toolbar-block-size', `${bar.offsetHeight}px`));
    observer.observe(bar);
    return () => observer.disconnect();
  });

  useEffect(() => {
    if (given) return;
    fetchFresh(indexUrl)
      .then((response) => (response.ok ? (response.json() as Promise<LibraryRecord[]>) : Promise.reject(response.status)))
      .then(setRecords)
      .catch(() => setFailed(true));
  }, [indexUrl, given]);

  // An entry the library no longer has drops out of the Collection once the library loads.
  useEffect(() => {
    if (all && !given) pruneCart(new Set(all.map(cartKey)));
  }, [all, given]);

  // Keep the URL in step with the view, without adding a history entry per keystroke.
  useEffect(() => {
    if (initialQuery !== undefined || typeof window === 'undefined') return;
    const query = pageQuery(toQuery(state, config));
    if (query !== window.location.search) window.history.replaceState(null, '', `${window.location.pathname}${query}${window.location.hash}`);
  }, [state, config, initialQuery, fixed]);

  const results = useMemo(() => computeView(records ?? [], config, state).results, [records, config, state]);
  const ofType = useMemo(() => (records ?? []).filter((r) => info !== undefined && r.ruleset === info.ruleset && r.type === info.type), [records, info]);
  const sources = useMemo(() => sourceNames(ofType, own), [ofType, own]);

  // The header's Collection and Export read the records the list loaded.
  useEffect(() => {
    publishView(all ? { records: all } : {});
  }, [all]);

  if (failed) return <p class="gallery__status">The library couldn’t be loaded. Try reloading the page.</p>;
  if (!records || !info) return <p class="gallery__status">Loading the library…</p>;

  const update = (change: (next: GalleryState) => GalleryState | void) =>
    setState((current) => {
      const draft = { ...current, filters: new Map(current.filters) };
      const next = change(draft) ?? draft;
      return { ...next, sort: validSort(config, next.sort, next.filters) };
    });
  const setFilter = (path: string, value: FilterValue) =>
    update((next) => {
      if (isActive(value)) next.filters.set(path, value);
      else next.filters.delete(path);
    });

  const menu = libraryMenu(config, state, records);
  // In the style guide's gallery, changing type clears the filters of the type it leaves, keeps the
  // search and Sources, and returns the sort to the new type's default (docs/site.md#gallery "Changing type").
  const changeType = (key: string) =>
    update((next) => {
      next.filters = new Map([...next.filters].filter(([path]) => isScopePath(path)));
      next.filters.set(TYPE, typeValue(key));
      const to = activeType(config, next.filters);
      next.sort = to?.defaultSort ?? config.defaultSort;
      if (to) setView(to.view);
    });
  const inCart = new Set(cart);
  const choices = sortChoices(config, state.filters);
  const book = phraseBook(info.ruleset);
  const plural = info.plural;
  const isNarrowed = narrowed(state);
  const chips = activeChips(config, info.filters, state, ofType);
  const onCart = (record: LibraryRecord, on: boolean) => collect(cartKey(record), record.name, on);
  const nameId = 'gallery-q';

  return (
    <div class="gallery type-list" data-type={info.type}>
      <div class="type-list__bar">
        <p role="status" class="type-list__count">
          {countLine(info.label, plural, results.length, ofType, own)}
        </p>
        <Segmented<ListView>
          label="Layout"
          value={view}
          onChange={setView}
          options={[
            { value: 'table', children: <><TableIcon /> Table</> },
            { value: 'cards', children: <><CardsIcon /> Cards</> },
          ]}
        />
      </div>

      <div ref={sheet} class="type-list__sheet" data-view={view}>
        <div ref={toolbar} class="toolbar">
          <div class="toolbar__name" role="search">
            <SearchIcon />
            <label for={nameId} class="visually-hidden">
              Filter {plural.toLowerCase()} by name
            </label>
            <input
              id={nameId}
              type="search"
              placeholder={`Filter ${plural.toLowerCase()} by name`}
              value={state.q}
              onInput={(e) => {
                const q = (e.currentTarget as HTMLInputElement).value;
                setState((current) => (current.q === q ? current : { ...current, q }));
              }}
            />
          </div>
          <div class="toolbar__filters">
            {fixed === undefined && <TypeSelect types={menu.types} onChange={changeType} />}
            <FilterButtons
              menu={menu}
              filters={state.filters}
              sourcesActive={!isDefaultScope(state.filters)}
              onEnum={(path, values) => setFilter(path, { kind: 'enum', values })}
              onRange={(path, min, max) => setFilter(path, { kind: 'range', ...(min !== undefined && { min }), ...(max !== undefined && { max }) })}
            />
          </div>
          <div class="toolbar__sort">
            <label for="gallery-sort">
              <SortIcon /> Sort
            </label>
            <select
              id="gallery-sort"
              value={state.sort.path}
              onChange={(e) => {
                const path = (e.currentTarget as HTMLSelectElement).value;
                update((next) => {
                  next.sort = { ...next.sort, path };
                });
              }}
            >
              {choices.map((c) => (
                <option key={c.path} value={c.path}>
                  {c.label}
                </option>
              ))}
            </select>
            <Button
              variant="ghost"
              class="toolbar__direction"
              label={state.sort.dir === 'asc' ? 'Sorted ascending; sort descending' : 'Sorted descending; sort ascending'}
              onClick={() =>
                update((next) => {
                  next.sort = { ...next.sort, dir: next.sort.dir === 'asc' ? 'desc' : 'asc' };
                })
              }
            >
              <span aria-hidden="true">{state.sort.dir === 'asc' ? '↑' : '↓'}</span>
            </Button>
          </div>
        </div>

        <ActiveFilters
          chips={chips}
          narrowed={isNarrowed}
          count={results.length}
          onRemove={(chip) => update((next) => chip.remove(next))}
          onClear={() => update((next) => clearAll(next))}
          onAddAll={() => collectAll(results.map(cartKey))}
        />

        <section class="type-list__results" aria-label="Results">
          {results.length === 0 ? (
            <div class="no-results">
              <p class="no-results__title">No {plural.toLowerCase()} match</p>
              <p>Try removing a filter.</p>
              <Button onClick={() => update((next) => clearAll(next))}>Clear filters</Button>
            </div>
          ) : view === 'table' ? (
            <Table
              records={results}
              columns={info.columns}
              subtitles={subtitles}
              sources={sources}
              sort={state.sort}
              onSort={(sort) => update((next) => ({ ...next, sort }))}
              inCart={inCart}
              onCart={onCart}
            />
          ) : (
            <ul class="gallery__grid">
              {results.map((record) => (
                <li key={record.url}>
                  <Card
                    record={record}
                    keyLine={keyLine(book, info, record.facets)}
                    subtitle={cardSubtitle(subtitles[record.url], info.label, record.summary)}
                    source={sources.get(record.url) ?? ''}
                    imageSrc={record.image ? `${base}${record.image}` : undefined}
                    inCart={inCart.has(cartKey(record))}
                    onCart={(on) => onCart(record, on)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
