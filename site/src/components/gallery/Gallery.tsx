// A type's list island (docs/site.md#pages-and-navigation, docs/site.md#gallery). It loads
// library.json once, then filters, searches, and sorts the type's entries in memory, keeping the
// view in the query string. Top to bottom: the count line and the Table | Cards switch; the toolbar
// (name field, filter buttons, Sort); the active filters bar; and the results, as a table or cards,
// with the preview pane beside them or over them. The logic lives in lib/gallery/; this file is the view.
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { fetchFresh } from '../../lib/fetch-fresh.ts';
import { TYPE, activeType, galleryConfig, isScopePath, sortChoices, typeKey, validSort, type FacetData, type LibraryRecord, type ListView, type Registry } from '../../lib/gallery/config.ts';
import { isActive, isDefaultScope, parseQuery, toQuery, typeConfig, typeValue, withoutType, type FilterValue, type GalleryState } from '../../lib/gallery/state.ts';
import { libraryMenu } from '../../lib/gallery/menu.ts';
import { applyFilters, computeView, matchedFilters } from '../../lib/gallery/view.ts';
import { activeChips, clearAll, countLine, narrowed, sourceNames } from '../../lib/gallery/list.ts';
import { rulesetRegistry } from '../../lib/gallery/library-url.ts';
import { PANE_QUERY, PREVIEW_QUERY, activation, listSet, onControl, saveQuery, saveSet, step } from '../../lib/gallery/preview.ts';
import type { SourceBandData } from '../../lib/source-band.ts';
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
import Card from './Card.tsx';
import { cardSubtitle } from '../../lib/subtitle.ts';
import { FilterButtons, TypeSelect } from './Filters.tsx';
import PreviewPane from './PreviewPane.tsx';
import Table, { type RowHandlers } from './Table.tsx';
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
  /** Each entry's source band by URL, from the build, for the preview pane's head. */
  bands?: Record<string, SourceBandData>;
  /** The screen's width as the preview reads it, for tests; else read from the browser. */
  media?: Media;
}

/** Whether the screen is wide enough for the preview at all, and for the pane beside the results. */
export interface Media {
  preview: boolean;
  pane: boolean;
}

/** Whether a media query matches, following it as the window resizes; false where there's no window. */
function useMatches(query: string, given: boolean | undefined): boolean {
  const list = () => (typeof window === 'undefined' || typeof window.matchMedia !== 'function' ? undefined : window.matchMedia(query));
  const [matches, setMatches] = useState(() => given ?? list()?.matches ?? false);
  useEffect(() => {
    if (given !== undefined) return;
    const media = list();
    if (!media) return;
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query, given]);
  return given ?? matches;
}

const registry = registryJson as unknown as Registry;

export default function Gallery({ indexUrl, base, records: given, initialQuery, facetData, ruleset, type: fixed, subtitles = {}, bands = {}, media }: GalleryProps) {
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
  const results = useRef<HTMLElement>(null);
  // The previewed entry's URL, and the row that takes Tab focus (docs/site.md#gallery "Keyboard").
  const [previewed, setPreviewed] = useState<string>();
  const [current, setCurrent] = useState<string>();
  // The row that takes focus once the preview has closed: a modal sheet's page is inert until then.
  const refocus = useRef<string | undefined>(undefined);
  const canPreview = useMatches(PREVIEW_QUERY, media?.preview);
  const pane = useMatches(PANE_QUERY, media?.pane);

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

  const shown = useMemo(() => computeView(records ?? [], config, state).results, [records, config, state]);
  const ofType = useMemo(() => (records ?? []).filter((r) => info !== undefined && r.ruleset === info.ruleset && r.type === info.type), [records, info]);
  const sources = useMemo(() => sourceNames(ofType, own), [ofType, own]);

  useEffect(() => {
    if (refocus.current === undefined) return;
    results.current?.querySelector<HTMLElement>(`[data-key="${refocus.current}"]`)?.focus();
    refocus.current = undefined;
  });

  // A type's list saves its query, so a detail page opened from elsewhere reads its filters
  // (docs/site.md#gallery "Opening an entry").
  useEffect(() => {
    if (initialQuery !== undefined || fixed === undefined || ruleset === undefined) return;
    saveQuery(ruleset, fixed, pageQuery(toQuery(state, config)));
  }, [state, config, initialQuery, fixed, ruleset]);

  // Opening an entry hands the list's results to its page as its set.
  const handOff = useCallback(() => {
    if (typeof window === 'undefined' || !info) return;
    saveSet(listSet(shown, `${window.location.pathname}${window.location.search}`, info.plural));
  }, [shown, info]);

  // The header's Collection and Export read the records the list loaded, and its search suggests
  // from the entries passing the list's filters (docs/site.md#search).
  const filtered = useMemo(() => (records ? applyFilters(records, matchedFilters(config, state.filters)) : undefined), [records, config, state.filters]);
  useEffect(() => {
    publishView(all ? { records: all, filtered } : {});
  }, [all, filtered]);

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

  // The row or card of an entry, to move focus to it.
  const rowOf = (url: string) => {
    const record = shown.find((r) => r.url === url);
    return record ? results.current?.querySelector<HTMLElement>(`[data-key="${cartKey(record)}"]`) : undefined;
  };
  const openPage = (record: LibraryRecord) => {
    handOff();
    window.location.assign(record.url);
  };
  const closePreview = () => {
    const record = shown.find((r) => r.url === previewed);
    if (record) refocus.current = cartKey(record);
    setPreviewed(undefined);
  };
  const rows: RowHandlers = {
    selected: canPreview ? previewed : undefined,
    current: current !== undefined && shown.some((r) => r.url === current) ? current : undefined,
    onClick: (record, event) => {
      if (onControl(event.target)) return;
      if (!canPreview) return openPage(record);
      setCurrent(record.url);
      setPreviewed(record.url);
    },
    onDblClick: (record, event) => {
      if (!onControl(event.target)) openPage(record);
    },
    onFocus: (record) => setCurrent(record.url),
    onFollow: () => handOff(),
    onKeyDown: (record, event) => {
      if (event.target !== event.currentTarget) return;
      const index = shown.findIndex((r) => r.url === record.url);
      const to = step(index, event.key, shown.length);
      if (to !== undefined) {
        event.preventDefault();
        const next = shown[to]!;
        setCurrent(next.url);
        if (previewed !== undefined && canPreview) setPreviewed(next.url);
        rowOf(next.url)?.focus();
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (activation(record.url, canPreview ? previewed : undefined, canPreview) === 'page') openPage(record);
        else setPreviewed(record.url);
      } else if (event.key === 'Escape' && previewed !== undefined) {
        event.preventDefault();
        closePreview();
      }
    },
  };
  const preview = canPreview && previewed !== undefined ? records.find((r) => r.url === previewed) : undefined;

  return (
    <div class="gallery type-list" data-type={info.type}>
      <div class="type-list__bar">
        <p role="status" class="type-list__count">
          {countLine(info.label, plural, shown.length, ofType, own)}
        </p>
        {view === 'cards' && info.card?.abilityStrip && (
          <div class="ability-legend" aria-hidden="true">
            <span class="ability-legend__item">
              <span class="ability-legend__swatch" />
              Primary ability
            </span>
            <span class="ability-legend__item">
              <span class="ability-legend__dot" />
              Saving throw
            </span>
          </div>
        )}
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

      <div class="type-list__body" data-preview={preview && pane ? 'pane' : undefined}>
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
          count={shown.length}
          onRemove={(chip) => update((next) => chip.remove(next))}
          onClear={() => update((next) => clearAll(next))}
          onAddAll={() => collectAll(shown.map(cartKey))}
        />

        <section ref={results} class="type-list__results" aria-label="Results">
          {shown.length === 0 ? (
            <div class="no-results">
              <p class="no-results__title">No {plural.toLowerCase()} match</p>
              <p>Try removing a filter.</p>
              <Button onClick={() => update((next) => clearAll(next))}>Clear filters</Button>
            </div>
          ) : view === 'table' ? (
            <Table
              records={shown}
              columns={info.columns}
              subtitles={subtitles}
              sources={sources}
              sort={state.sort}
              groupBy={info.groupBy}
              groupNoun={{ label: info.label, plural: info.plural }}
              onSort={(sort) => update((next) => ({ ...next, sort }))}
              inCart={inCart}
              onCart={onCart}
              rows={rows}
            />
          ) : (
            <ul class="gallery__grid card-grid">
              {shown.map((record, index) => (
                <li key={record.url}>
                  <Card
                    record={record}
                    keyLine={keyLine(book, info, record.facets)}
                    subtitle={cardSubtitle(subtitles[record.url], info.label, record.summary)}
                    source={sources.get(record.url) ?? ''}
                    imageSrc={record.image ? `${base}${record.image}` : undefined}
                    inCart={inCart.has(cartKey(record))}
                    onCart={(on) => onCart(record, on)}
                    rows={rows}
                    first={index === 0}
                    card={info.card}
                    book={book}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {preview && (
        <PreviewPane
          record={preview}
          base={base}
          keyLine={keyLine(book, info, preview.facets)}
          subtitle={subtitles[preview.url]}
          band={bands[preview.url]}
          source={sources.get(preview.url) ?? ''}
          modal={!pane}
          onClose={closePreview}
          onOpen={handOff}
        />
      )}
      </div>
    </div>
  );
}
