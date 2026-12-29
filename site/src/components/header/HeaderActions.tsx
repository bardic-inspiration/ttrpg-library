// The page header's controls (docs/site/shell.md#page-header): search, then, right-justified, the
// Collection button, whose drawer holds export. The build draws all of it, so nothing pops in on load.
// Without JavaScript, search is a form that opens a type's page with the query (`?q=`); once hydrated,
// the same field suggests (docs/site/search.md#search), and `/` or Ctrl/⌘ K focuses it on every page. The header hosts the Recent Searches modal, which a
// search field opens, and rule and entry hover/click previews (docs/site/search.md#rule-and-entry-previews).
// A landing page has its own search field, so the top bar leaves search out there.
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { collectionKey } from '#site/lib/collection/store.ts';
import { galleryConfig, NO_FACET_DATA, type FacetData, type LibraryRecord, type Registry } from '#site/lib/gallery/config.ts';
import { homeRuleset } from '#site/lib/gallery/library-url.ts';
import { keyLine } from '#site/lib/entries/key-line.ts';
import { phraseBook } from '#site/lib/data/phrases.ts';
import { typeKey } from '#site/lib/data/type-key.ts';
import { collectionTarget, setTarget, type TargetEntry } from '#site/lib/collection/selection.ts';
import { currentView, loadLibrary, onViewChange, resetLibraryLoader, type LibraryView } from '#site/lib/data/library-view.ts';
import { authFocusTarget, OPEN_AUTH_DIALOG_EVENT, type AuthDialogMode, type OpenAuthDialogDetail } from '#site/lib/auth/dialog-event.ts';
import { isSearchShortcut, OPEN_RECENT_EVENT, SEARCH_FIELD_ATTR } from '#site/lib/search/search.ts';
import AccountMenu from '../auth/AccountMenu.tsx';
import AuthDialog from '../auth/AuthDialog.tsx';
import CollectionDrawer, { type CollectionEntry } from '../collection/CollectionDrawer.tsx';
import { useCollection } from '#site/lib/collection/use-collection.ts';
import SetActions from '../export/SetActions.tsx';
import Kbd from '../shared/Kbd.tsx';
import HoverPreview from '#site/components/shell/HoverPreview.tsx';
import RecentSearches from '#site/components/search/RecentSearches.tsx';
import SearchBox from '#site/components/search/SearchBox.tsx';
import './header.css';

export interface HeaderActionsProps {
  /** The site base URL, ending in `/`, where library.json is. */
  base: string;
  /** The current page's ruleset (or the home ruleset off a ruleset's pages), for the rules index and search. */
  ruleset?: string;
  /** The type's page search opens without JavaScript: the `defaultType` page of the page's ruleset. Search is left out without it (landing page). */
  search?: string;
  /** The page is a type's page: the header reads the gallery's records. */
  library?: boolean;
  /** The gallery type identifies the search scope even when every entry is filtered out. */
  galleryType?: string;
  /** The page types, as `<ruleset>/<type>`, which have no PNG (docs/export.md#png). */
  pageTypes?: string[];
  /** Ref targets' names and groups, which key lines read (docs/site/gallery.md#key-lines). */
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
  galleryType,
  pageTypes = [],
  facetData = NO_FACET_DATA,
  ready: initial = false,
}: HeaderActionsProps) {
  const [ready, setReady] = useState(initial);
  const [view, setView] = useState<LibraryView | undefined>(() => (library ? currentView() : undefined));
  const [recentOpen, setRecentOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthDialogMode>('signin');
  const lastTrigger = useRef<HTMLElement | null>(null);
  const authTrigger = useRef<HTMLElement | null>(null);
  const collection = useCollection();

  useEffect(() => {
    setReady(true);
    if (!library) return;
    const now = currentView();
    if (now) setView(now);
    return onViewChange(setView);
  }, [library]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    // The shortcuts focus the page's search field, or leave it when it has focus.
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isSearchShortcut(event)) return;
      const field = document.querySelector<HTMLInputElement>(`[${SEARCH_FIELD_ATTR}]`);
      if (!field) return;
      event.preventDefault();
      if (document.activeElement === field) field.blur();
      else field.focus();
    };
    const onOpenRecent = (event: Event) => {
      const detail = (event as CustomEvent<{ trigger?: HTMLElement | null }>).detail;
      lastTrigger.current = detail?.trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      setRecentOpen(true);
    };
    const onOpenAuth = (event: Event) => {
      const detail = (event as CustomEvent<OpenAuthDialogDetail>).detail;
      const candidate = detail?.trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      // If opened from inside the mobile contents drawer, return focus to the menu button once closed.
      authTrigger.current = candidate?.closest('#contents')
        ? document.querySelector<HTMLElement>('.site-header__menu')
        : candidate;
      setAuthMode(detail?.mode ?? 'signin');
      setAuthOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_RECENT_EVENT, onOpenRecent);
    window.addEventListener(OPEN_AUTH_DIALOG_EVENT, onOpenAuth);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OPEN_RECENT_EVENT, onOpenRecent);
      window.removeEventListener(OPEN_AUTH_DIALOG_EVENT, onOpenAuth);
    };
  }, []);

  const records = async (): Promise<LibraryRecord[]> => (library && view?.records ? view.records : loadLibrary(base));
  // On a type's page, search suggests from the entries passing the list's filters; elsewhere, from
  // every entry and rule of the ruleset.
  const filtered = library ? view?.filtered : undefined;
  // A gallery still loading its first view must not offer rules or entries from other types.
  const loadScope = useCallback(async () => library ? filtered ?? [] : loadLibrary(base), [library, filtered, base]);
  const describe = async (keys: string[]): Promise<CollectionEntry[]> => {
    const byKey = new Map((await records()).map((r) => [collectionKey(r), r]));
    const config = galleryConfig(registry, facetData);
    return keys.flatMap((key) => {
      const r = byKey.get(key);
      const info = r && config.types.get(typeKey(r.ruleset, r.type));
      return r ? [{ key, name: r.name, url: r.url, keyLine: info ? keyLine(phraseBook(r.ruleset), info, r.facets) : typeLabel(r.ruleset, r.type) }] : [];
    });
  };
  const target = library && view?.records ? setTarget(view.records, collection) : collectionTarget(collection);
  const resolve = library ? undefined : async (keys: TargetEntry[]) => setTarget(await records(), keys.map(collectionKey)).records;

  return (
    <div class="header-actions">
      {search !== undefined && (
        <SearchBox
          id="header-search"
          class="header-search"
          action={search}
          base={base}
          ruleset={ruleset}
          registry={registry}
          loadEntries={loadScope}
          withRules={!library}
          placeholder={galleryType ? `Search ${typePlural(ruleset, galleryType).toLowerCase()}…` : 'Search…'}
          hint={<Kbd>/</Kbd>}
        />
      )}
      {/* Both are drawn by the build, so they hold their place from the first paint; what the browser stores fills in once mounted. */}
      <div class="header-actions__collection" data-pending={ready ? undefined : ''}>
        <CollectionDrawer
          collection={collection}
          describe={describe}
          plural={typePlural}
          base={base}
          foot={(cleared) => <SetActions target={target} base={base} resolve={resolve} pageTypes={pageTypes} onClear={cleared} />}
        />
      </div>
      <AccountMenu base={base} />
      {ready && (
        <>
          <AuthDialog
            open={authOpen}
            initialMode={authMode}
            onClose={() => setAuthOpen(false)}
            returnFocus={() => authFocusTarget(authTrigger.current)}
          />
          <RecentSearches
            open={recentOpen}
            onClose={() => setRecentOpen(false)}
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
