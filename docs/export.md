# Export

## Purpose

Getting entries out of the library: JSON as the native data, PNG for Discord
and VTTs, print-ready pages for PDF, and format translators that move entries
to and from other platforms' formats, starting with Open5e. Exporters are
pluggable, so a translator is added without gallery changes.

There is no dynamic API. The data lane is file downloads; the static per-entry
files (`data/<ruleset>/<type>/<id>.json`) and `library.json` stay published at
stable URLs, an informal read-only feed for anything that fetches by URL.

## Behavior

### Exporter interface

Each exporter is a module in `site/src/exporters/` and is listed in
`config/export.json`:

```ts
interface Exporter {
  id: string;                         // "json", "png", "print"
  kind: "print" | "download";         // Print, or a download format in the Collection's foot
  label: string;                      // "Print", or the format's name: "PNG", "JSON"
  scopes: Array<"entry" | "set">;     // a single entry, the Collection, or both
  types?: string[];                   // the <ruleset>/<type> keys it covers; all when absent
  keysOnly?: boolean;                 // true: it reads only each entry's ruleset, type, and id
  cardsOnly?: boolean;                // true: it exports card entries only (PNG)
  run(items: Array<{ entry: Entry; derived: Derived; names?: Names }>, options: ExportOptions): Promise<ExportReport | void>;
  // a keysOnly exporter's items are Array<{ entry: { ruleset; type; id } }>
}

interface ExportReport {
  downloaded: boolean;                // false when nothing in the scope exported
  skipped: Skip[];                    // what the format left out (Translators)
}
```

- `ExportOptions` carries the scope and the site base URL (ending in `/`), plus
  optional injected
  browser IO (fetch, download, clock, capture, open a page), so exporters are
  testable without a DOM.
- The registry (`site/src/exporters/index.ts`) maps the ids in
  `config/export.json` to modules, in config order; an id without a module is a
  build error.
- The Collection's export ([Controls](#controls)) lists the exporters that offer
  the set scope (`configuredChoices` in the registry), since it acts on the
  Collection. The site has no entry-scope control; the exporters keep their entry
  scope for a single entry's file names. An exporter's `types` are
  `<ruleset>/<type>` keys, as the type filter's are ([site.md](site/gallery.md#gallery)),
  so a type of another ruleset with the same id, such as a fixture ruleset's
  `creature`, isn't covered; Open5e reports the rest itself. Export fetches
  each entry's export bundle ([site.md](site.md#index-build)), so an exporter
  that reads entries receives real items (`runSetExport` in
  `site/src/exporters/io.ts`).
- **Keys only.** An exporter that reads nothing of an entry but its ruleset,
  type, and id declares `keysOnly: true`, and Export runs it on the Collection's
  keys with no bundle fetched. Print (which only builds the print view's
  URL), JSON (which fetches the raw files itself), and PNG (which fetches the
  capture fragments itself) are keys-only; Open5e reads entries in full.
- **Cards only.** An exporter that exports card entries only declares
  `cardsOnly: true`: Export offers it while the Collection holds a card entry, and
  skips a page type's entries before it runs, listing each in the export
  report ("A page type has no image."). PNG is one.
- A failed export does nothing and says so in a polite status region:
  "PNG failed. Try again.", or, when it failed on one entry (an exporter
  throws an `EntryError` naming it), "PNG failed on Lich. Nothing
  downloaded." An exporter that resolves with a report gets a status line
  saying how many things didn't carry over, or that nothing in the scope
  exports, and the report below it ([Controls](#controls)).

### Controls

The one export control is the foot of the Collection's drawer, on every page
([The Collection](site/collection.md#the-collection);
`components/export/SetActions.tsx`). It acts on the Collection, and only the
Collection, and shows only while the Collection holds entries.

- **"Export 3 entries"**, a muted eyebrow, names a group (`role="group"`) of
  one button per format: **Print** first, as the primary button, then the
  `download` exporters that offer the set scope, in config order, as
  secondary buttons: Print, PNG, JSON, Open5e. They sit two per row, each
  centered in its cell. PNG shows while the Collection holds a card entry.
  Pressing one runs it; the formats are disabled while one runs.
- **Clear collection**, a link button under them, empties the Collection
  ([The Collection](site/collection.md#the-collection)).
- **Detail pages** have no export controls of their own, only the Collection
  button ([Detail page](site/detail.md#detail-page)); a single entry is exported
  by collecting it.
- **Rules pages** have no export: they're for reference on the web
  ([Rules pages](site/rules.md#rules-pages)). Their sections open for the browser's
  own print ([Accordion pages](site/rules.md#accordion-pages)).
- **A page type** is a type that lists components
  ([content-model.md](content-model.md#components); `isPageType` in
  `site/src/lib/data/library.ts`). It has no capture fragment, so PNG skips it
  ([PNG](#png)). The print view renders it in `print` mode, with every
  section open.
- **The export report.** After a download that left something out, the status
  line says "Downloaded Open5e. 12 things didn't carry over." and a closed
  disclosure, "What didn't carry over" (`components/export/ExportReport.tsx`),
  lists each skip under its entry's name: the field's path, then the reason.
  When nothing in the scope exports, nothing downloads, and the status says
  "Nothing here exports as Open5e." with the same list. The status and the
  report sit at the foot's end, under Clear collection.
- Export needs JavaScript: it renders once the header's island hydrates, and
  it doesn't print.

Format translators are further exporters that map an entry and its derived
values to the target format ([Translators](#translators)). Most targets store
computed numbers, so translators read `derived` rather than recomputing.

### JSON

- Entry scope downloads the entry's raw file as `<id>.json`: inputs only, no
  derived values.
- Set scope fetches each entry's raw file and downloads one array as
  `library-<YYYYMMDD>.json`, dated by the reader's clock. If any file fails to
  fetch, nothing downloads.
- Raw files come from `data/<ruleset>/<type>/<id>.json` under the site base.
  A primitive with a gallery card downloads its rules file as it's stored
  ([Index build](site.md#index-build)).

### PNG

- Renders the type template in `capture` mode at a fixed CSS width, off-screen,
  and captures it with `html-to-image` at the configured scale, one card entry
  at a time, in Collection order.
- **Files.** One entry downloads as `<id>.png`. Several download as one zip,
  `library-<YYYYMMDD>.png.zip` dated by the reader's clock, holding
  `<type>-<id>.png` per entry, in Collection order. The zip is written by
  `site/src/exporters/zip.ts`, which stores each image as is, since a PNG is already
  compressed. If any fragment fails to load or any capture fails, nothing
  downloads, and the status names the entry.
- **Scope.** PNG is among the Collection's export formats while it holds a card entry. A
  page type (class, subclass, species) has no capture fragment, so it's
  skipped and listed in the export report ([Controls](#controls)).
- **Capture fragments.** The build emits each card entry's capture source at
  `capture/<ruleset>/<type>/<id>/`, as it emits print fragments
  ([Print](#print)): bare markup (`components/detail/CaptureSource.astro`)
  holding the art when present, the template in `capture` mode, and the short
  SRD attribution as a footer. A primitive with a gallery card has one too. At
  export, `site/src/exporters/capture.ts` fetches only the Collection's fragments, puts
  each in an off-screen, inert host, waits for fonts and art, captures it,
  and removes the host; `html-to-image` loads only then. Every page carries
  the fragments' styles (`layouts/Base.astro` imports the capture source), so
  Export captures them anywhere.
- `html-to-image` clones an `<svg>` whole and copies only its root's
  computed style, and the page's stylesheet doesn't reach the image. So
  before capture, `inlineDiagramStyles` writes each map diagram shape's
  computed colors and label font onto the clone, inline, and a map's
  diagram and a thumbnail capture as they show on screen
  ([Map diagrams](content-model.md#map-diagrams)).
- A creature with legendary actions or more than six actions captures at the
  wide width, with the stat block in two columns and no section split across
  them: its fragment is marked `data-wide`.
- Fonts are self-hosted and embedded, so the capture matches the screen.

### Print

- `/print/?ids=spell/a,creature/b` or `/print/?<gallery query>` renders
  entries in `print` mode. It takes no page size; the reader picks the paper in
  the print dialog ([Print layout](#print-layout)). `ids`
  lists `<type>/<id>` keys and prints them in the given order, ignoring repeats.
  Without `ids`, the query is read as the Library's, with the gallery's own
  parsing and filtering, so `f.type` narrows by type (`<ruleset>/<type>`), and results print in the
  gallery's order. The page is given the build's facet data, as the Library's
  island is (`libraryFacetData` in `site/src/lib/gallery/facet-data.ts`), so
  a group filter matches every group in it and a ref facet sorts by its
  targets' names ([site.md](site/gallery.md#gallery)).
- **Print fragments.** The build emits each entry's print fragment at
  `print/<ruleset>/<type>/<id>/`: the template in `print` mode
  (`components/print/PrintEntry.astro`) as bare markup. A primitive with a
  gallery card ([site.md](site/gallery.md#gallery)) has one too, in its type's
  template, as a custom one of its type prints (`fragmentEntries` in
  `site/src/lib/rules/data.ts`). A type list's preview fragments, in `screen`
  mode, are emitted for the same entries ([Gallery](site/gallery.md#gallery) "The
  preview pane"). The print view
  (`components/print/PrintView.tsx`, logic in `site/src/lib/print/urls.ts` and
  `print-run.ts`) resolves its entries against `library.json`, fetches only
  their fragments, and inserts them. Page weight follows the selection, not the
  library. If an id names no entry, a fragment fails to load, or nothing
  matches, the page shows a message and the print dialog doesn't open.
- The print view injects the `@page` footer rule at runtime. It sets no page
  size, so the paper chosen in the dialog holds. Its Print button opens the
  dialog again.
- Entries stack, one after another, packed onto as few pages as they fill.
  Long stat blocks flow onto following pages with `break-inside: avoid` on
  actions and traits, so no action is split.
- Each page's footer, in the `@page` bottom margin, carries the short SRD
  attribution only; it names no entry. The print view carries the full
  statement itself, after the last entry, and it prints there. The contents
  sidebar, the top bar, and the print controls don't print, and print has no art.
- The reader saves as PDF from the browser's print dialog, which opens once the
  entries are in and fonts load.
- The print exporter (entry and set scope) opens the print view in a new tab
  with `?ids=…`, or in the same tab if the browser blocks it.

### Print layout

The layout follows the printed page's width, which the reader sets by picking
the paper in the print dialog. `tokens/print.css` holds both layouts and the
one breakpoint between them, `@media print and (width < 6.5in)`:

| Layout | Pages | Stat block | Body type | Margin |
|---|---|---|---|---|
| Wide | 6.5in and wider: US Letter, A4 | Two columns | 9.5pt | 0.5in |
| Narrow | Under 6.5in: US Half-Letter, a 4 × 6 in card | One column | 8pt | 0.3in |

- The breakpoint sits between the widest narrow page (Half-Letter, 5.5in) and
  the narrowest wide page's printable width (A4 inside its margins, about
  7.3in), so a page lands on the same side whether a browser measures the page
  or the area inside its margins. Chromium measures the page.
- The `@page` margins are in `tokens/print.css` beside the breakpoint, since a
  narrow card wants a narrower margin. A media query can't read a custom
  property, so the breakpoint is written once, as that `@media` rule.
- On screen the print view shows the wide layout. The style guide previews
  each layout by setting `data-print-layout` on a preview.
- `PrintEntry.astro` maps the text roles to the print sizes: body, small, and
  `h5` and `h6` to the body size, `h4` to the section size, `h3` to the
  heading size. It also declares again each component size token that
  `tokens/components.css` builds on a text role (`--statblock-title-size`,
  `--statblock-heading-size`, `--card-title-size`, …), with the same role. A
  custom property resolves where it's declared, so without that the token
  keeps the `:root` screen size. `tests/site/print.test.ts` checks every such
  token, so a new one needs its line in `PrintEntry.astro`.

### Translators

A translator is one module for one target format, in
`lib/translators/<target>/`, with two sides (`Translator` in
`lib/translators/types.ts`):

- **Export** maps entries, their derived values, and the names of what they
  link to into one file in the target format. It's offered as a `download`
  exporter in `site/src/exporters/`, for card entries and sets, and only on
  the entry types it covers. The exporter loads the translator only when a
  download runs.
- **Import** maps a file in the target format to library entries, inputs
  only, without `summary` or `meta`: the import script writes those, and a
  routine opens the content PR ([Imports](generation.md#imports)). Names in structured fields resolve against the target
  ruleset's entries and rules (`ImportContext`).

**What doesn't translate** is skipped and reported, never guessed. Each side
returns a list of skips, each `{ entry, path, reason }`: the entry
(`<type>/<id>`, or on import the record's name), where in it (empty for the
whole entry), and why.

- Export lists everything the file leaves out or changes: a field the target
  has no place for, a link that became plain text, an entry type it doesn't
  cover, and anything that won't read back the same. The site shows the list
  after the download ([Controls](#controls)).
- Import lists everything it skipped: a record it can't read, a name that
  matches no entry, and a number that disagrees with what the ruleset derives
  from the imported inputs. The ruleset wins: import writes no `adjust`.

**Tests, in CI** (`tests/lib/translators/`):

- **Round trip.** For every library entry a translator covers, export then
  import returns the same name, text fields, and `stats`, except where the
  export reported a skip: every difference must sit at, inside, or around a
  reported path.
- **Target schema.** Every exported record validates against the target's
  published schema, vendored beside the translator.
- **Field names.** Every field the export writes appears in a record taken
  from the target by hand (`tests/fixtures/<target>/`), or is named by its
  schema.
- Loading exported files into each target by hand is a Testing backlog issue.

### Open5e

The first translator (`lib/translators/open5e/`) maps `dnd-5e-2024`
entries to and from records of the [Open5e API](https://api.open5e.com/v2/).

- **Types:** creature to `Creature`, spell to `Spell`, item to `MagicItem`,
  condition to `Condition`, and equipment to `Item`, with its weapon and
  armor summaries, all in `dnd-5e-2024`. Page types, rules pages, every
  other type, and every other ruleset's types aren't covered: an export of the Collection skips and lists them.
- **The file** is one object of record lists keyed by Open5e endpoint:
  `{ "creatures": […], "spells": […], "magicitems": […], "conditions": […],
  "items": […] }`, with only the lists that have records. Entry scope
  downloads `<id>.open5e.json`, set scope `library-<YYYYMMDD>.open5e.json`.
  Import also takes a single record, a list of records, or a page of API
  results (`{ "results": […] }`), telling a lone record's type by its fields.
- **The document.** Every record names the library as its Open5e document,
  `ttrpg-library`, and is keyed `ttrpg-library_<id>`, as Open5e keys a
  document's records. On import, a record keyed that way keeps that id, so an
  exported entry comes back as itself; any other record's id is its name's
  slug ([IDs and names](content-model.md#ids-and-names)).
- **Links, on export:** a `{ref:…}` token in text becomes its display text
  or its target's name, and each is reported. A structured ref becomes the
  name in Open5e's field for it: a spell's classes, a creature's condition
  immunities, the spells in a creature's Spellcasting, a weapon's
  properties and mastery. A ref with no Open5e field (gear, an item's spells
  and base item) is reported.
- **Links, on import:** a name in a structured field becomes a ref when it
  exactly matches the name of one entry or rule of that type in the ruleset.
  Names in prose stay plain text. Each unresolved name is listed; a
  Spellcasting spell keeps its name as text.
- **Derived values, on export:** export reads `derived` for AC, hit points
  and the hit dice formula, save and skill bonuses, initiative, passive
  Perception, proficiency bonus, CR and XP, and each attack's bonus and
  damage. Traits and actions are their SRD 5.2 stat block text, as the site
  composes it (`actionBlock`, `spellcastingBlock`), with tokens rendered as
  numbers; attacks also fill Open5e's structured `attacks`.
- **Derived values, on import:** import writes inputs only. A hit dice
  string becomes `hitDice`; a save, skill, or initiative bonus becomes a
  proficiency or expertise, worked out from the ability modifier and PB. An
  action's text becomes a structured attack or save when it parses and,
  rendered again, reproduces its source; otherwise it stays as text and is
  listed. An attack's ability is the one whose modifier and PB give its
  bonus, and a save's the one that gives its DC; when several do, Strength
  for a melee attack, Dexterity for a ranged one, Constitution for a save,
  then table order. In a creature's prose, a damage roll whose average
  matches becomes `{dmg:…}`, and a DC becomes `{dc:<ability>}`, except an
  escape DC or an ability check's, which stay `{dc=<n>}`
  ([Text tokens](rulesets.md#text-tokens)).
- **Not carried:** `summary`, `description`, and `image`; a
  creature's extra sizes, swarm, descriptors, gear, lair, speed and senses
  notes, condition immunity notes, and legendary action uses and intro (so
  its legendary actions don't import); an item whose rarity varies (not
  exported), its base item, charges, spells, curse, and modifiers; a weapon property's
  note ("unless mounted"); embedded stat blocks; and any `adjust`. Each is reported where it occurs.
- **Equipment groups.** Open5e gives an item a category, not a group, so
  import reads a group only from a weapon's or armor's summary or the
  Adventuring Gear category. Other equipment (tools, mounts, vehicles)
  exports under its category, reported as an entry that doesn't import back;
  an Open5e record in any other category isn't imported.
- **Defaults Open5e requires:** an item without a size exports Open5e's
  default, Tiny, and a magic item a weight of `0.000`, as Open5e gives its
  SRD items.
- **Schema** (`open5e.schema.json`, `schema.ts`): Open5e's OpenAPI component
  schemas for these records, copied from `https://api.open5e.com/schema/`.
  Where the live API and the schema disagree, the export follows the live
  API, and the check applies a listed correction (`CORRECTIONS`), each backed
  by a fixture in `tests/fixtures/open5e/`: nulls for related records a
  record lacks, integer speeds listing only the creature's, a skill list of
  only proficient skills, an action's cross-references as an object, and
  readOnly fields the live records leave out (`is_magic_item`, a weapon's
  `is_melee`, a condition's `crossreferences`), which the export still writes.

### Export config

`config/export.json` holds the PNG settings (`scale`, `width`, and `wideWidth`), and `exporters`,
the exporter ids: Print, PNG, JSON, and Open5e. Their order is the order of the Collection's export formats, Print first ([Controls](#controls)). An id joins the list in the PR that adds its
module.

## Where the rules live

- `config/export.json`.
- `site/src/exporters/`: the interface (`types.ts`), registry, IO, and one
  module per exporter.
- `lib/translators/`: the translator interface (`types.ts`) and one
  folder per target; `site/src/components/export/ExportReport.tsx`.
- `site/src/exporters/capture.ts`, `zip.ts`, `print.ts`, `print-run.ts`;
  `site/src/components/export/` (Export and the report),
  `site/src/components/detail/CaptureSource.astro`, `site/src/components/print/`,
  and the fragment pages under `site/src/pages/print/` and
  `site/src/pages/capture/`.

## Extending

| To add | Touch |
|---|---|
| A print density, margin, or breakpoint | `tokens/print.css` ([Print layout](#print-layout)) |
| An export format | One `download` exporter module, listed in `config/export.json`; it joins the Collection's export formats when it offers the set scope |
| A translator | A folder in `lib/translators/` with its export and import sides, its schema, and fixtures from the target in `tests/fixtures/<target>/`; an exporter that wraps it, with `types` as `<ruleset>/<type>` keys; its round-trip, schema, and field-name tests ([Translators](#translators)) |
