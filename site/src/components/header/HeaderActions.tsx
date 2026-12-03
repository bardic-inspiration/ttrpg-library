// The page header's controls (docs/site.md#page-header): search, then, right-justified, the
// Collection button, whose drawer holds export. Search is a form that opens a type's page with the query (`?q=`) when the
// reader submits it, so it works without JavaScript; a landing page and a type's page have their
// own search, so the header leaves it out there. The Collection and its export act on the print
// cart alone, on every page; they need JavaScript, so they render only once the island hydrates. Off a type's
// page, they load library.json when they first need the cart's entries, and entries it no longer
// has drop out of the cart; on a type's page, the gallery publishes the records it loaded.
import { useEffect, useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { fetchFresh } from '../../lib/fetch-fresh.ts';
import { cartKey, pruneCart } from '../../lib/cart.ts';
import { galleryConfig, NO_FACET_DATA, type FacetData, type LibraryRecord, type Registry } from '../../lib/gallery/config.ts';
import { keyLine } from '../../lib/key-line.ts';
import { phraseBook } from '../../lib/phrases.ts';
import { typeKey } from '../../lib/type-key.ts';
import { cartTarget, setTarget, type TargetEntry } from '../../lib/gallery/selection.ts';
import { currentView, onViewChange, type LibraryView } from '../../lib/library-view.ts';
import SearchIcon from '../../icons/Search.tsx';
import CollectionDrawer, { type CollectionEntry } from '../cart/CollectionDrawer.tsx';
import { useCart } from '../cart/useCart.ts';
import SetActions from '../export/SetActions.tsx';
import './header.css';

export interface HeaderActionsProps {
  /** The site base URL, ending in `/`, where library.json is. */
  base: string;
  /** The type's page search opens: the `defaultType` page of the page's ruleset, or of the home ruleset. Search is left out without it. */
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

// Off the Library, library.json loads once per page, when the Collection or its export first needs it.
let loading: Promise<LibraryRecord[]> | undefined;
async function loadLibrary(base: string): Promise<LibraryRecord[]> {
  loading ??= fetchFresh(`${base}library.json`).then((response) => {
    if (!response.ok) throw new Error(`Fetching library.json failed with status ${response.status}`);
    return response.json() as Promise<LibraryRecord[]>;
  });
  try {
    const all = await loading;
    pruneCart(new Set(all.map(cartKey)));
    return all;
  } catch (error) {
    loading = undefined;
    throw error;
  }
}

/** Forgets the loaded library; for tests. */
export const resetHeaderLibrary = () => {
  loading = undefined;
};

export default function HeaderActions({ base, search, library = false, pageTypes = [], facetData = NO_FACET_DATA, ready: initial = false }: HeaderActionsProps) {
  const [ready, setReady] = useState(initial);
  const [view, setView] = useState<LibraryView | undefined>(() => (library ? currentView() : undefined));
  const cart = useCart();

  useEffect(() => {
    setReady(true);
    if (!library) return;
    const now = currentView();
    if (now) setView(now);
    return onViewChange(setView);
  }, [library]);

  const records = async (): Promise<LibraryRecord[]> => (library ? (view?.records ?? []) : loadLibrary(base));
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
      {search !== undefined && (
        <form class="header-search" role="search" action={search} method="get">
          <label for="site-q">
            <SearchIcon /> Search
          </label>
          <input id="site-q" name="q" type="search" placeholder="Name" />
        </form>
      )}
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
    </div>
  );
}
