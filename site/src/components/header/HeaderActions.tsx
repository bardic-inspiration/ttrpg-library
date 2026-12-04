// The page header's controls (docs/site.md#page-header): search, then, right-justified, the
// Collection button, whose drawer holds export. Without JavaScript, search is a form that opens a
// type's page with the query (`?q=`). Once hydrated, it becomes a field-styled button that opens
// the search palette (docs/site.md#search-palette), which `/` or Ctrl/⌘ K also toggles on every
// page; the header also hosts rule and entry hover/click previews (docs/site.md#rule-and-entry-previews).
// A landing page has its own search button, so the top bar leaves search out there; a type's page
// keeps it, since the palette searches everything.
import { useEffect, useRef, useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { cartKey } from '../../lib/cart.ts';
import { galleryConfig, NO_FACET_DATA, type FacetData, type LibraryRecord, type Registry } from '../../lib/gallery/config.ts';
import { homeRuleset } from '../../lib/gallery/library-url.ts';
import { keyLine } from '../../lib/key-line.ts';
import { phraseBook } from '../../lib/phrases.ts';
import { typeKey } from '../../lib/type-key.ts';
import { cartTarget, setTarget, type TargetEntry } from '../../lib/gallery/selection.ts';
import { currentView, loadLibrary, onViewChange, resetLibraryLoader, type LibraryView } from '../../lib/library-view.ts';
import { isPaletteShortcut, OPEN_PALETTE_EVENT } from '../../lib/palette.ts';
import SearchIcon from '../../icons/Search.tsx';
import CollectionDrawer, { type CollectionEntry } from '../cart/CollectionDrawer.tsx';
import { useCart } from '../cart/useCart.ts';
import SetActions from '../export/SetActions.tsx';
import Button from '../shared/Button.tsx';
import Kbd from '../shared/Kbd.tsx';
import HoverPreview from './HoverPreview.tsx';
import SearchPalette from './SearchPalette.tsx';
import './header.css';

export interface HeaderActionsProps {
  /** The site base URL, ending in `/`, where library.json is. */
  base: string;
  /** The current page's ruleset (or the home ruleset off a ruleset's pages), for the rules index and palette. */
  ruleset?: string;
  /** The type's page search opens without JavaScript: the `defaultType` page of the page's ruleset. Search is left out without it (landing page). */
  search?: string;
  /** The page is a type's page: the header reads the gallery's records. */
  library?: boolean;
  /** The page types, as `<ruleset>/<type>`, which have no PNG (docs/export.md#png). */
  pageTypes?: string[];
  /** Ref targets' names and groups, which key lines read (docs/site.md#key-lines). */
  facetData?: FacetData;
  /** Renders before hydration; for tests. */
  ready?: boolean;
}

const registry = registryJson as unknown as Registry;

/** A type's plural label, by its ruleset and key, which heads its group in the drawer. */
const typePlural = (ruleset: string, type: string) => registry[ruleset]?.types[type]?.plural ?? type;
/** A type's label, which a type the gallery doesn't know reads as its key line. */
const typeLabel = (ruleset: string, type: string) => registry[ruleset]?.types[type]?.label ?? type;

/** Forgets the loaded library; for tests. */
export const resetHeaderLibrary = resetLibraryLoader;

export default function HeaderActions({
  base,
  ruleset = homeRuleset(registry),
  search,
  library = false,
  pageTypes = [],
  facetData = NO_FACET_DATA,
  ready: initial = false,
}: HeaderActionsProps) {
  const [ready, setReady] = useState(initial);
  const [view, setView] = useState<LibraryView | undefined>(() => (library ? currentView() : undefined));
  const [paletteOpen, setPaletteOpen] = useState(false);
  const lastTrigger = useRef<HTMLElement | null>(null);
  const cart = useCart();

  useEffect(() => {
    setReady(true);
    if (!library) return;
    const now = currentView();
    if (now) setView(now);
    return onViewChange(setView);
  }, [library]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isPaletteShortcut(event)) return;
      event.preventDefault();
      setPaletteOpen((was) => {
        if (!was) lastTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        return !was;
      });
    };
    const onOpenEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ trigger?: HTMLElement | null }>).detail;
      lastTrigger.current = detail?.trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      setPaletteOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_PALETTE_EVENT, onOpenEvent);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpenEvent);
    };
  }, []);

  const records = async (): Promise<LibraryRecord[]> => (library && view?.records ? view.records : loadLibrary(base));
  const describe = async (keys: string[]): Promise<CollectionEntry[]> => {
    const byKey = new Map((await records()).map((r) => [cartKey(r), r]));
    const config = galleryConfig(registry, facetData);
    return keys.flatMap((key) => {
      const r = byKey.get(key);
      const info = r && config.types.get(typeKey(r.ruleset, r.type));
      return r ? [{ key, name: r.name, url: r.url, keyLine: info ? keyLine(phraseBook(r.ruleset), info, r.facets) : typeLabel(r.ruleset, r.type) }] : [];
    });
  };
  const target = library && view?.records ? setTarget(view.records, cart) : cartTarget(cart);
  const resolve = library ? undefined : async (keys: TargetEntry[]) => setTarget(await records(), keys.map(cartKey)).records;

  return (
    <div class="header-actions">
      {search !== undefined &&
        (ready ? (
          <Button
            variant="secondary"
            class="header-search header-search--button"
            onClick={(event) => {
              lastTrigger.current = event.currentTarget;
              setPaletteOpen(true);
            }}
          >
            <SearchIcon />
            <span class="header-search__label">Search creatures, spells, items, rules…</span>
            <span class="header-search__kbd">
              <Kbd>/</Kbd>
            </span>
          </Button>
        ) : (
          <form class="header-search" role="search" action={search} method="get">
            <label for="site-q">
              <SearchIcon /> Search
            </label>
            <input id="site-q" name="q" type="search" placeholder="Name" />
          </form>
        ))}
      {ready && (
        <div class="header-actions__cart">
          <CollectionDrawer
            cart={cart}
            describe={describe}
            plural={typePlural}
            base={base}
            foot={(cleared) => <SetActions target={target} base={base} resolve={resolve} pageTypes={pageTypes} onClear={cleared} />}
          />
        </div>
      )}
      {ready && (
        <>
          <SearchPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            returnFocus={() => lastTrigger.current}
            base={base}
            ruleset={ruleset}
            registry={registry}
            facetData={facetData}
            loadRecords={records}
          />
          <HoverPreview base={base} ruleset={ruleset} registry={registry} facetData={facetData} loadRecords={records} />
        </>
      )}
    </div>
  );
}
