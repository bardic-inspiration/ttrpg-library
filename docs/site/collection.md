# Collection

## Purpose

The drawer of saved entries, and the print and export actions it opens. Export formats are in [export.md](../export.md).

## Behavior

### The Collection

The **Collection** gathers entries to print or download. It's the
print and export set (`site/src/lib/collection/store.ts`, with its
wording, grouping, and toggle in `site/src/lib/collection/view.ts`). Its storage
key keeps its original value, `ttrpg-library:cart`, so a saved Collection survives.

- **Storage.** The Collection lives in the browser's local storage as a list of
  `<ruleset>/<type>/<id>` keys in the order they were added, so it survives page
  changes and reloads in that browser, and every open tab follows it. Signed-out
  readers keep the legacy key `ttrpg-library:cart`; signed-in profiles are
  partitioned under `ttrpg-library:user:<userId>:cart` and swap live when the
  active profile changes ([Partitioned storage](auth.md#partitioned-storage)).
  Every read and write is wrapped: with storage blocked or unreadable, it lasts
  only for the page. It isn't in the URL. Its controls need JavaScript, so they
  show only once their island runs.
- When the Library loads `library.json`, or the header loads it on another
  page, entries it no longer has drop out of the Collection. A detail page's
  count can include them until then.
- **The bookmark** (`components/shared/Bookmark.tsx`) sits on each list row and
  card: a
  square Ghost icon button (`aria-pressed`) at `--bookmark-size`, named "Add
  <name> to collection", or "Remove <name> from collection" while pressed. It
  shows an outlined bookmark in the muted ink while the entry is out and a
  filled one in the accent red while it's in; hovered, it reads in ink on the
  sheet with a strong-rule border.
- **A detail page's button** (`components/collection/CollectButton.tsx`) is the primary
  button "Add to collection" with a plus, which reads "In collection" with a
  check, on the confirm green, while pressed
  ([Components](components.md#component-reference) "Buttons").
- Toggling either adds the entry to the end of the Collection or removes it,
  and the toast says so ([Components](components.md#component-reference)
  "Toast"): "Added Aboleth to your collection", or "Removed Aboleth".
- **The Collection button**
  (`components/collection/CollectionDrawer.tsx`), in the top bar, is a secondary
  button (`aria-haspopup="dialog"`, named "Collection,
  3 entries") showing a bookmark, the word Collection from `56rem`, and the
  count as its count badge. It opens **the drawer**, the shared Dialog
  ([Components](components.md#component-reference) "Dialog"):
  - **Head:** "Your prep" as a muted eyebrow over "Collection", an `h2` in the
    display face at `--collection-title-size`, which names the dialog, and a
    Ghost Close button (an ×).
  - **Body:** the entries grouped by type, the types in the order they were
    first added among the entries now in it, each group under its `plural`
    and count ("Creatures · 3") as an eyebrow in the type's accent. Each entry
    is an entry row in one column, its name linking to its page and its key
    line ([Key lines](gallery.md#key-lines)), then a Remove icon button (an ×, "Remove
    <name>"). An empty Collection reads "Nothing collected yet" in the display
    face and "Use the bookmark on any row, card, or page to gather entries for
    your next session."
  - **Remove** takes the entry out at once; the drawer stays open, and focus
    moves to the next row's Remove in the drawer's order, else to Close.
    Escape, Close, and the scrim close the drawer and return focus to the
    Collection button. A removal shows no toast: the toast sits behind the
    modal drawer.
  - **Foot** (`components/export/SetActions.tsx`), shown while the Collection
    holds entries: "Export 3 entries" as a muted eyebrow, naming a group of
    one button per format ([Controls](../export.md#controls)), then **Clear
    collection**, a link button, then the export status and report.
    Clear empties the Collection at once, with no toast; the foot leaves with
    the entries, and focus moves to Close.
- **Export** acts on the Collection alone: its entries in the order they were
  added, whatever the filters show. The Library's filtered results are no
  longer an export scope; a reader collects entries to export them, and a
  single entry is exported the same way.
- An export whose exporter reads entries in full, such as Open5e, first
  fetches the export bundles of its entries. If any fails to load, nothing
  runs, and a polite status region says so. Print, JSON, and PNG read only
  the entries' keys, so they fetch no bundles
  ([Exporter interface](../export.md#exporter-interface)).



## Where the rules live

- `site/src/components/collection/`: the drawer and the collect button.
- `site/src/components/export/` and `site/src/components/print/`: set actions, the export report, and print.
- `site/src/lib/collection/`: the store and its view.
