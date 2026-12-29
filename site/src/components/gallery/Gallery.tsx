// A type's list island (docs/site.md#pages-and-navigation, docs/site/gallery.md#gallery). It loads
// library.json once, then filters, searches, and sorts the type's entries in memory, keeping the
// view in the query string. Top to bottom, on one sheet: the page's hero with the count, the Table |
// Cards switch, and Create; the toolbar (name field, Sort, filter buttons), which is the hero's foot; the active filters bar; and the results, as a table or cards,
// with the preview pane beside them or over them, so opening it never moves what's above them. The logic lives in lib/gallery/; this file is the view.
import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { fetchFresh } from '#site/lib/data/fetch-fresh.ts';
import { TYPE, activeType, galleryConfig, isScopePath, sortChoices, typeKey, validSort, type FacetData, type LibraryRecord, type ListView, type Registry } from '#site/lib/gallery/config.ts';
import { isActive, isDefaultScope, parseQuery, toQuery, typeConfig, typeValue, withoutType, type FilterValue, type GalleryState } from '#site/lib/gallery/state.ts';
import { readViewMode, writeViewMode } from '#site/lib/gallery/view-mode.ts';
import { libraryMenu } from '#site/lib/gallery/menu.ts';
import { applyFilters, computeView, matchedFilters } from '#site/lib/gallery/view.ts';
import { activeChips, clearAll, countLine, narrowed, sourceNames } from '#site/lib/gallery/list.ts';
import { rulesetRegistry } from '#site/lib/gallery/library-url.ts';
import { PANE_QUERY, PREVIEW_QUERY, activation, listSet, onControl, saveQuery, saveSet, step } from '#site/lib/gallery/preview.ts';
import type { SourceBandData } from '#site/lib/shared/source-band.ts';
import { keyLine } from '#site/lib/entries/key-line.ts';
import { phraseBook } from '#site/lib/data/phrases.ts';
import PageHero from '../shared/PageHero.tsx';
import GalleryPlaceholder from './GalleryPlaceholder.tsx';
import SearchField from '../shared/SearchField.tsx';
import TableIcon from '#site/icons/Table.tsx';
import CardsIcon from '#site/icons/Cards.tsx';
import { collectionKey, pruneCollection } from '#site/lib/collection/store.ts';
import { collect, collectAll } from '#site/lib/collection/view.ts';
import { publishView } from '#site/lib/data/library-view.ts';
import { useReviews } from '#site/lib/reviews/use-reviews.ts';
import { withRatings } from '#site/lib/gallery/ratings.ts';
import { useCollection } from '#site/lib/collection/use-collection.ts';
import Button, { LinkButton } from '../shared/Button.tsx';
import { Segmented } from '../shared/Controls.tsx';
import ActiveFilters from './ActiveFilters.tsx';
import Card from '../shared/Card.tsx';
import CardGallery from '../shared/CardGallery.tsx';
import { libraryCardSubtitle } from '#site/lib/gallery/card-subtitle.ts';
import { FilterButtons, SortMenu, TypeSelect } from './Filters.tsx';
import PreviewPane from './PreviewPane.tsx';
import DataTable, { type RowHandlers } from '../shared/DataTable.tsx';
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
  /** Ref targets' names and grouped types' groups, from the build (docs/site/gallery.md#gallery "Filters"). */
  facetData?: FacetData;
  /** The ruleset whose Library this is; every ruleset's entries when it's left out, as in the style guide. */
  ruleset?: string;
  /** The chapter the sidebar lists the type under, the hero's eyebrow; with `type`, the list opens with the page's hero. */
  chapter?: string;
  /** The type whose page this is: the list shows it alone, with no Type dropdown, and leaves it out of the URL. */
  type?: string;
  /** Each entry's subtitle by URL, from the build (docs/site/gallery.md#gallery "The table"). */
  subtitles?: Record<string, string>;
  /** Subtitles for the table view, when they differ from the cards'. */
  tableSubtitles?: Record<string, string>;
  /** Each entry's source band by URL, from the build, for the preview pane's head. */
  bands?: Record<string, SourceBandData>;
  /** The type's create page, when its registry entry has a `form`: a Create button in the hero links to it. */
  createHref?: string;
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
const noSubtitles: Record<string, string> = {};
const onCollect = (record: LibraryRecord, on: boolean) => collect(collectionKey(record), record.name, on);

export default function Gallery({ indexUrl, base, records: given, initialQuery, facetData, ruleset, type: fixed, subtitles = noSubtitles, tableSubtitles = subtitles, bands = {}, chapter, createHref, media }: GalleryProps) {
  const own = useMemo(() => rulesetRegistry(registry, ruleset), [ruleset]);
  const config = useMemo(() => {
    const library = galleryConfig(own, facetData);
    return fixed !== undefined && ruleset !== undefined ? typeConfig(library, typeKey(ruleset, fixed)) : library;
  }, [own, facetData, ruleset, fixed]);
  // A type page reads and writes its query without the type, which its route names.
  const pageQuery = (query: string) => (fixed === undefined ? query : withoutType(query));
  // Every ruleset's records, which the Collection reads; the list shows only its ruleset's.
  const [all, setRecords] = useState<LibraryRecord[] | undefined>(given);
  // Ratings are browser data, joined onto the records as they change (docs/site/reviews.md#lists).
  const reviews = useReviews();
  const rated = useMemo(() => (all ? withRatings(all, reviews) : undefined), [all, reviews]);
  const records = useMemo(() => rated?.filter((r) => Object.hasOwn(own, r.ruleset)), [rated, own]);
  const [failed, setFailed] = useState(false);
  const [state, setState] = useState<GalleryState>(() =>
    parseQuery(pageQuery(initialQuery ?? (typeof window === 'undefined' ? '' : window.location.search)), config),
  );
  const info = activeType(config, state.filters);
  // The reader's saved choice wins over the type's `view`, which is only the default. It's read after
  // mount so the first render matches the built page.
  const [view, setViewState] = useState<ListView>(info?.view ?? 'table');
  const setView = (to: ListView) => {
    setViewState(to);
    writeViewMode(to);
  };
  useEffect(() => {
    const saved = readViewMode();
    if (saved) setViewState(saved);
  }, []);
  const collection = useCollection();
  const sheet = useRef<HTMLDivElement>(null);
  const query = useRef<HTMLInputElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const results = useRef<HTMLElement>(null);
  // The previewed entry's URL, and the row that takes Tab focus (docs/site/gallery.md#gallery "Keyboard").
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
  }, [all, info]);

  useEffect(() => {
    if (given) return;
    fetchFresh(indexUrl)
      .then((response) => (response.ok ? (response.json() as Promise<LibraryRecord[]>) : Promise.reject(response.status)))
      .then(setRecords)
      .catch(() => setFailed(true));
  }, [indexUrl, given]);

  // An entry the library no longer has drops out of the Collection once the library loads.
  useEffect(() => {
    if (all && !given) pruneCollection(new Set(all.map(collectionKey)));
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
  // Counts depend on the query and filters, independently of sort, row focus and preview.
  const menu = useMemo(() => records && libraryMenu(config, state, records), [records, config, state.filters, state.q]);
  const chips = useMemo(() => info ? activeChips(config, info.filters, state, ofType) : [], [config, info, state.filters, state.q, ofType]);
  const choices = useMemo(() => sortChoices(config, state.filters), [config, state.filters]);
  const countText = useMemo(() => info && countLine(info.label, info.plural, shown.length, ofType, own), [info, shown.length, ofType, own]);
  const collected = useMemo(() => new Set(collection), [collection]);
  const book = useMemo(() => info && phraseBook(info.ruleset), [info]);
  const cards = useMemo(() => view === 'cards' && info ? shown.map((record) => ({
    record,
    subtitle: libraryCardSubtitle(book, info, record, subtitles[record.url]),
    toggle: (on: boolean) => onCollect(record, on),
  })) : [], [view, info, shown, book, subtitles]);

  const preview = canPreview && previewed !== undefined ? shown.find((r) => r.url === previewed) : undefined;
  const showPane = pane && preview !== undefined;
  useEffect(() => {
    if (!preview) setPreviewed(undefined);
  }, [preview]);

  // The row or card of an entry, to move focus to it.
  const rowOf = (url: string) => {
    const record = shown.find((r) => r.url === url);
    return record ? results.current?.querySelector<HTMLElement>(`[data-key="${collectionKey(record)}"]`) : undefined;
  };

  // A resize can remove a focused preview control. Leave focus in any
  // surviving control, and let an opening modal take focus itself.
  useLayoutEffect(() => {
    if (previewed && (pane || !canPreview) && document.activeElement === document.body) rowOf(previewed)?.focus();
  }, [pane, canPreview]);

  // Opening or closing the pane can reflow the grid without changing focus.
  useLayoutEffect(() => {
    results.current?.querySelector('[data-key]:focus')?.scrollIntoView({ block: 'nearest' });
  }, [showPane]);

  useEffect(() => {
    if (refocus.current === undefined) return;
    results.current?.querySelector<HTMLElement>(`[data-key="${refocus.current}"]`)?.focus();
    refocus.current = undefined;
  });

  // A type's list saves its query, so a detail page opened from elsewhere reads its filters
  // (docs/site/gallery.md#gallery "Opening an entry").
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
  // from the entries passing the list's filters (docs/site/search.md#search).
  const filtered = useMemo(() => (records ? applyFilters(records, matchedFilters(config, state.filters)) : undefined), [records, config, state.filters]);
  useEffect(() => {
    publishView(all ? { records: all, filtered } : {});
  }, [all, filtered]);

  // A type's page opens with its hero, drawn by the build before the library loads.
  const page = fixed !== undefined && ruleset !== undefined ? own[ruleset]?.types[fixed] : undefined;
  const hero = (summary: ComponentChildren, corner?: ComponentChildren) =>
    page && <PageHero size="tool" class="type-list__hero" eyebrow={chapter} name={page.plural} summary={summary} corner={corner} />;
  if (failed) {
    return (
      <div class="gallery type-list" data-type={fixed}>
        {hero(<>&nbsp;</>)}
        <p class="gallery__status">The library couldn’t be loaded. Try reloading the page.</p>
      </div>
    );
  }
  const isNarrowed = narrowed(state);
  if (!menu || !info) return <GalleryPlaceholder type={fixed} hero={hero} narrowed={isNarrowed} />;

  const update = (change: (next: GalleryState) => GalleryState | void) =>
    setState((current) => {
      const draft = { ...current };
      const next = change(draft) ?? draft;
      return { ...next, sort: validSort(config, next.sort, next.filters) };
    });
  const setFilter = (path: string, value: FilterValue) =>
    update((next) => {
      next.filters = new Map(next.filters);
      if (isActive(value)) next.filters.set(path, value);
      else next.filters.delete(path);
    });

  // In the style guide's gallery, changing type clears the filters of the type it leaves, keeps the
  // search and Sources, and returns the sort to the new type's default (docs/site/gallery.md#gallery "Changing type").
  const changeType = (key: string) =>
    update((next) => {
      next.filters = new Map([...next.filters].filter(([path]) => isScopePath(path)));
      next.filters.set(TYPE, typeValue(key));
      const to = activeType(config, next.filters);
      next.sort = to?.defaultSort ?? config.defaultSort;
      if (to && readViewMode() === undefined) setViewState(to.view);
    });
  const plural = info.plural;
  const reset = () => {
    update(clearAll);
    query.current?.focus();
  };
  const nameId = 'gallery-q';

  const openPage = (record: LibraryRecord) => {
    handOff();
    window.location.assign(record.url);
  };
  const closePreview = () => {
    const record = shown.find((r) => r.url === previewed);
    if (record) refocus.current = collectionKey(record);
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
    onFollow: handOff,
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

  const count = (
    <span role="status" class="type-list__count">
      {countText}
    </span>
  );
  // Beside Create where there's room, and beside Sort on a phone; only one shows (tokens/components.css).
  const layout = (place: 'wide' | 'narrow') => {
    const word = (text: string) => (place === 'narrow' ? <span class="visually-hidden">{text}</span> : text);
    return (
      <Segmented<ListView>
        label="Layout"
        class={`type-list__layout--${place}`}
        value={view}
        onChange={setView}
        options={[
          { value: 'table', children: <><TableIcon /> {word('Table')}</> },
          { value: 'cards', children: <><CardsIcon /> {word('Cards')}</> },
        ]}
      />
    );
  };
  const create = createHref !== undefined && (
    <LinkButton variant="primary" class="type-list__create" href={createHref}>
      Create
    </LinkButton>
  );
  const legend = view === 'cards' && info.card?.abilityStrip && (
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
  );

  return (
    <div class="gallery type-list" data-type={info.type}>
      <div ref={sheet} class="type-list__sheet" data-view={view}>
        {hero(count, <><div class="page-hero__buttons">{layout('wide')}{create}</div>{legend}</>) ?? (
          <div class="type-list__bar">{count}{layout('wide')}</div>
        )}
        <div ref={toolbar} class="toolbar">
          <SearchField
            class="toolbar__name"
            landmark
            id={nameId}
            inputRef={query}
            label={`Filter ${plural.toLowerCase()} by name`}
            placeholder={canPreview ? `Filter ${plural.toLowerCase()} by name` : 'Name'}
            value={state.q}
            onInput={(q) => setState((current) => (current.q === q ? current : { ...current, q }))}
          />
          <div class="toolbar__sort">
            <SortMenu
              choices={choices}
              value={state.sort.path}
              onChange={(path) =>
                update((next) => {
                  next.sort = { ...next.sort, path };
                })
              }
            />
            <Button
              variant="icon"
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
            {layout('narrow')}
          </div>
          <div class="toolbar__filters scroll-cue-inline">
            {fixed === undefined && <TypeSelect types={menu.types} onChange={changeType} />}
            <FilterButtons
              menu={menu}
              filters={state.filters}
              sourcesActive={!isDefaultScope(state.filters)}
              onEnum={(path, values) => setFilter(path, { kind: 'enum', values })}
              onRange={(path, min, max) => setFilter(path, { kind: 'range', ...(min !== undefined && { min }), ...(max !== undefined && { max }) })}
            />
          </div>
        </div>

        <ActiveFilters
          chips={chips}
          narrowed={isNarrowed}
          count={shown.length}
          onRemove={(chip) => {
            update(chip.remove);
            if (chips.length === 1) query.current?.focus();
          }}
          onClear={reset}
          onAddAll={() => collectAll(shown.map(collectionKey))}
        />

        <div class="type-list__body" data-preview={showPane ? 'pane' : undefined}>
          <section ref={results} class="type-list__results" aria-label="Results">
            {shown.length === 0 ? (
              <div class="no-results">
                <p class="no-results__title">
                  No {plural.toLowerCase()} match{state.q.trim() && !narrowed({ ...state, q: '' }) ? ` “${state.q.trim()}”` : ''}
                </p>
                <Button onClick={reset}>Clear all</Button>
              </div>
            ) : view === 'table' ? (
              <DataTable
                layout="list"
                records={shown}
                columns={info.columns}
                subtitles={tableSubtitles}
                sources={sources}
                sort={state.sort}
                groupBy={info.groupBy}
                groupNoun={info}
                onSort={(sort) => update((next) => ({ ...next, sort }))}
                collected={collected}
                onCollect={onCollect}
                rows={rows}
              />
            ) : (
              <CardGallery>
                {cards.map(({ record, subtitle, toggle }, index) => (
                  <li key={record.url}>
                    <Card
                      record={record}
                      keyLine={info.label}
                      subtitle={subtitle}
                      source={sources.get(record.url) ?? ''}
                      imageSrc={record.image ? `${base}${record.image}` : undefined}
                      collected={collected.has(collectionKey(record))}
                      onCollect={toggle}
                      rows={rows}
                      first={index === 0}
                      card={info.card}
                      book={book}
                    />
                  </li>
                ))}
              </CardGallery>
            )}
          </section>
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
    </div>
  );
}
