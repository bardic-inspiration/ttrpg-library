# Site

## Purpose

The static gallery on GitHub Pages: the type registry that configures it, the
index the build writes, and the pages and navigation around them. Each area of
the site (the frame, search, the gallery, the detail page, the templates) has
its own file in [`site/`](site/shell.md). The standard UI components are in
[site/components.md](site/components.md); styling and accessibility in
[styling.md](styling.md); exports in [export.md](export.md).

## Behavior

### Type registry

`config/types.json` holds display and generation defaults per ruleset and type.
Validation reads it only to confirm a ruleset and type are registered, and it
never decides whether a field displays; the schema does
([content-model.md](content-model.md#situational-fields)).

Per ruleset: a `label`, its display name in its landing page's title and in
the redirects from its old pages; an optional `edition`, the ruleset's
edition (`dnd-5e-2024`'s is "2024 rules"); an optional `defaultType`, the type whose
page search opens and an old Library link with no type goes to
(`dnd-5e-2024`'s is `creature`), else the ruleset's first type; an optional
`chapters`, the contents sidebar's and the landing page's groups of types, in
order, each `{ "label": …, "types": […] }`
([Contents sidebar](site/shell.md#contents-sidebar)); an optional `quickReference`,
the landing page's groups of bookmarks, in order, each
`{ "label": …, "type": … }`, every primitive of a rules type by name, or
`{ "label": …, "refs": [ "glossary/dash", … ] }`, the named primitives and
groups in order ([Landing page](site/landing.md#landing-page)); and an optional
`sources`, by a source's name in the sidebar, each `{ "description": … }`, what its
page says of it ([Source pages](site/landing.md#source-pages)). `dnd-5e-2024`'s are
Conditions (`type: condition`), Actions in combat, and Often looked up;
`tests/site/landing.test.ts` checks that every rules type and ref a
`quickReference` names exists. Per type:

| Key | Purpose |
|---|---|
| `label`, `plural` | Display names |
| `template` | Card and print component; a missing template falls back to the generic layout |
| `guideline` | The type's guideline file ([generation.md](generation.md#guidelines)) |
| `facets` | The `stats.*` and `derived.*` paths lifted into `library.json` and offered as filters and sorts; a facet with `"cardOnly": true` is lifted for display alone (a column, a key line), offered as neither |
| `defaultSort` | `<path>:<asc|desc>`: the sort the type's page opens on, and the style guide's gallery returns to when the reader changes to the type ([Gallery](site/gallery.md#gallery) "Changing type") |
| `groupBy` | Optional facet path: groups the table's rows by this facet when sorted by it |
| `filters` | The filters the type's toolbar shows, in order ([Gallery](site/gallery.md#gallery) "Filters"): each a `path` naming one of its `facets`, an optional `label` (else the facet's), a `control`, and for a range, optional `presets` (below). A facet left out is still lifted, sorted by, and shown in columns |
| `columns` | The table's columns after the name, in order ([Gallery](site/gallery.md#gallery) "The table"): each `{ "path": …, "label"?: …, "priority"?: 1 \| 2, "abbr"?: … }`, a path naming one of its `facets`, or `"flags"`, the type's toggle filters as lettered badges, labeled by their letters ("C · R"). Priority 2 columns hide first as the table narrows, then priority 1; a column without one never hides. A label left out is the facet's, and optional `abbr` names a phrase book vocabulary of abbreviations (`classAbbr` for Spell's Classes column) |
| `view` | `"table"` or `"cards"`: the layout the type's list opens in until the reader chooses one ([Gallery](site/gallery.md#gallery) "The page"). Default `"table"` |
| `summaryField` | The key stat shown in PR bodies and job summaries (CR, rarity, spell level, feat category); omitted for a rules extension type and a request-only content type (background, campaign, character, encounter, map, module, species, class, subclass), which have none |
| `gapBuckets` | How gap fill partitions the type ([generation.md](generation.md#gap-buckets)) |
| `similar` | `{ "match"?: [paths], "prefer"?: [paths], "near"?: path }`: how a detail page ranks similar entries of the type ([Detail page](site/detail.md#detail-page)); each path names one of the type's `facets` (`near` a `range` facet). A type without it falls back to entries from the same source, by name |
| `textDirectives` | Optional `{ "allow": [names], "lists": [part types] }`: the directives the type's `stats` text may use, and the part types whose lists show as a timeline ([content-model.md](content-model.md#directives)). Names are checked against `config/directives.json` |
| `form` | Optional: `"creature"`, `"spell"`, or `"item"`, naming a form module of the ruleset's `forms/` folder ([Create page](site/create.md#form-modules)). A type with it gets a create page at `<ruleset>/create/<type>/`; an unknown name fails the registry test |
| `spine` | Optional: the type's book on its landing page's shelf ([The shelf](site/landing.md#the-shelf)): a `width` (`xs`, `s`, `m`, `l`, or `xl`; else `m`), and optional `series` and `number`, words in place of its chapter group's label and its volume number. An unknown width fails the build |
| `digest` | Optional `{ "range": path, "common"?: path }`: what a source page says of its entries of the type as a set ([Source pages](site/landing.md#source-pages)): the least and greatest value of `range`, then the values of `common` most of them share. Each path names one of the type's `facets`; another fails the build |
| `card` | Optional card layout: `abilityStrip` (`primary` and `saves` facet paths for a 6-cell ability strip) and `footer` (facet paths shown in the card's metadata footer) |
| `formerly` | The type's earlier keys, whose URLs redirect ([Redirects](#redirects)) |

A facet's `kind` is `range` (numbers) or `enum` (strings, string arrays,
booleans); an omitted optional flag reads as `false`. A range facet's value
may be a **span**, stored as `{ "min": …, "max": … }`, for an entry whose
value runs between two bounds: it matches a range filter it overlaps, sorts
by its minimum, widens the filter's bounds to its own, and reads as its
bounds, "75–675", or one number when they're equal. Any type may use one; an
encounter's `derived.xp` ([Encounter difficulty](rulesets/dnd-5e-2024.md#encounter-difficulty)) and a
module's `stats.levels` ([Modules](rulesets/dnd-5e-2024.md#modules)) are spans. A path through an
array of objects reads the rest of the path in each item: a character's
`stats.classes.class` is every class it has, nested arrays flatten, each
value is kept once in first-seen order, and the facet is left out when no
item has a value. Ordered enums (rarity,
size) declare `"order": [...]`, so sorting is semantic. A facet's
`vocabulary` names a phrase book vocabulary ([Wording](#wording)), and each
value reads by its display name there, the same name its page shows:
`"vocabulary": "skill"` reads `sleight-of-hand` as "Sleight of Hand", and a
`rarity` facet also shows as a badge on cards. Otherwise `format` is an
optional display formatter:

- `cr` reads fractions ("1/8");
- `spell-level` reads 0 as "Cantrip" and any other level as its number;
- `title` reads a slug with no vocabulary, such as an equipment group's id,
  in title case ("Hand Tools").

Without either, a value reads as stored, which keeps free text as written. A
format reads the value alone, never the field's label: where a value needs
naming, the display adds the label once ("Level: 3", "CR: 1/8").

A filter's `control` is one of:

| Control | For | Shows |
|---|---|---|
| `chips` | A short enum or a short ordered scale | In its popover, a wrapping row of chips (`aria-pressed`), each with its count |
| `checkboxes` | An enum whose values need their full names | In its popover, a vertical list of checkboxes, each with its count at its right, with a Find field above more than eight; a `groups` facet's groups sit indented under their parents, always open |
| `range` | A long numeric scale | In its popover, Min and Max inputs, then its `presets` as chips |
| `toggle` | A boolean | A pressed button in the toolbar itself, named for the filter, that filters to `true` |
| `combobox` | A long enum | In its popover, checkboxes as for `checkboxes`, always with the Find field |
| `segmented` | A short exclusive enum | An inline segmented control in the toolbar with "Any" and each value |

A range filter's optional `presets` is a list of `[min, max]` pairs, `null`
for an open end; each is a chip in its popover that sets the range, pressed
while the filter holds it, and reads "5–10", or "17+" open at the top.
`dnd-5e-2024`'s creature CR has 0–1, 2–4, 5–10, 11–16, and 17+.
`tests/scripts/build-index.test.ts` checks every column's path and every preset pair.

A range facet under `chips`, such as a spell's level, filters by its numbers
as values (`f.stats.level=3`) rather than by a range.

Two flags change what a facet's values are:

- **`ref`:** the values are refs ([References](content-model.md#references)).
  The index lifts each as its key (`condition/poisoned`), and the gallery
  reads it by its target's name and sorts by that name, in values and in
  sorted records. A creature's `stats.immunities.conditions`, a spell's
  `stats.classes`, a background's `stats.feat`, a subclass's
  `stats.class`, a character's `stats.classes.class`, `stats.species`, and
  `stats.background`, and equipment's `stats.weapon.properties` and
  `stats.weapon.mastery` are ref facets.
- **`groups`:** the values are the type's leaf groups
  ([Rules groups](rulesets.md#rules-groups)), offered nested as the groups
  file nests them. Choosing a group matches every leaf group in it, and a
  union group its parts' leaves, so `f.stats.group=martial-weapons` matches a
  `martial-melee-weapons` entry. Equipment's `stats.group` is one, so its
  category is the filter's top level rather than a facet of its own.

### Index build

1. `scripts/build-index/` reads every file under `content/`, runs the validator
   (the build fails if validation fails), computes each entry's derived values
   with its ruleset module, resolves refs, and computes back-references. It
   never computes a rules value itself.
2. It writes `site/public/library.json`, the index, copies each entry's raw
   JSON to `site/public/data/<ruleset>/<type>/<id>.json` for export (another
   library's own folder for another library; [Library root](#library-root)),
   writes each entry's export bundle `<id>.export.json` beside it (`{ "entry": …, "derived": …, "names": … }`, as an exporter receives it,
   [export.md](export.md#exporter-interface); `names` holds the name of each
   entry and rule the entry links to, by `<type>/<id>`), and writes
   `<id>.components.json` beside every class, subclass, and species (the array of
   component entries the parent lists, in order, read by `?from=` on the create
   page). For each type whose
   ruleset module implements `calibrate`, it writes
   `data/<ruleset>/calibration/<type>.json`: `{ "rows": [...], "profiles": {...} }`,
   the per-entry numbers and group profiles the create forms read.
3. Astro builds static pages, reading the full entries and derived values at
   build time. Its endpoint `site/src/pages/data/[ruleset]/rules.json.ts`
   writes each ruleset's rules index to `data/<ruleset>/rules.json`: for every
   primitive, group, and titled top-level prose section on a rules page, its
   anchor `id`, `page`, `pageTitle`, `title`, and its rules text as HTML
   markup (`html`) without its link lists (`site/src/lib/search/rules-index.ts`). Its
   endpoint `site/src/pages/data/[ruleset]/lookups.json.ts` writes the names, qualifiers,
   category nouns, top equipment group (`root`), and page anchors of the ruleset's primitives and groups to `data/<ruleset>/lookups.json`, which
   a stat block rendered in the browser reads. Its endpoint `check.json.ts` writes
   `data/<ruleset>/check.json`, the schemas, blocklist, SRD names, and rules primitives and
   groups the create page compiles into the validator's checks. Only the create pages fetch either. Its endpoint
   `spell-rows.json.ts` writes `data/<ruleset>/spell-rows.json` for a ruleset with spells: one row per library spell, as a class's spell
   list prints it (`spellRow` in `site/src/rulesets/dnd-5e-2024/lib/class.ts`, which the class page's spell list uses too), with its `id`,
   `level`, the `classes` it names, and whether it is `official`. Only the class create page fetches it.

Each `library.json` record holds the entry's `id`, `ruleset`, `source` (or
`null`), `author`, `type`, `name`, `summary`, `url` (the detail page under the site base), `image` (the stored
path, or `null`), `diagram`, `facets`, `createdAt`, `refs`, and `refBy`. `diagram`
is a map's diagram as its card's thumbnail, or `null` for any other type
(`thumbnailDiagram` in `lib/diagram/markup.ts`): the build reads it from its derived
path, checks it ([Map diagrams](content-model.md#map-diagrams)), and leaves out
its `<title>`, ids, comments, and declaration, so the card can place it
inline, where the site's CSS colors it. `facets` holds
the registry's facet paths in registry order, read from `stats` and the
derived values, the ones a derivation that reads other entries adds
(`deriveLinked`, [The ruleset module](rulesets.md#the-ruleset-module))
included: the build makes each ruleset's linked library once, as the site
does. The export bundle's `derived` is the entry's own. A facet whose optional value is omitted is left out, except
an optional flag, which reads as `false`.

A component ([content-model.md](content-model.md#components)) has no record,
raw file, or export bundle.

A rules primitive, such as an SRD condition or piece of equipment, has no
record either, even of a type that takes extensions: it lives on its rules
page, and search finds it through the rules index. A type that takes
extensions lists only its extensions in the Library.

Records are sorted by ruleset, type, then `id`, and the file is written without
timestamps, so two builds of the same content are byte-identical. The index
stays lean: full entries and derived values are fetched only for export, from
the export bundles. `library.json` and `data/` are built in CI and git-ignored,
so PRs contain only entry files.

### Library root

The site and `build:index` read one library: a folder holding `content/`,
`rulesets/`, and `config/types.json`. It's the repo itself unless
`LIBRARY_ROOT` names another folder, relative to the repo root.
`lib/library-root.ts` resolves it, and `site/astro.config.mjs` maps the
`@library` import alias to it, which every glob of entries, ruleset modules,
rules files, and phrase books, and every registry import, goes through. Site
code that's specific to `dnd-5e-2024` imports that ruleset directly.

Each library has its own folders, so another build never overwrites the
library's:

| Library | Index and data | Built site |
|---|---|---|
| The repo | `site/public/` | `site/dist/` |
| Any other, by its folder's name | `site/public-<name>/` | `site/dist-<name>/` |

The fixture rulesets ([Fixture rulesets](rulesets.md#fixture-rulesets)) are
the other library. `npm run build:originals` builds their site into
`site/dist-originals/`, and `npm run dev:originals` indexes them and serves
it. Both set `LIBRARY_ROOT` through `scripts/with-library/`, so they work in
any shell. That site has the same pages as the library's, without the style guide,
which renders the repo's example fixtures
([styling.md](styling.md#refinement-workflow)). It's never deployed: the
`originals` CI job uploads it as an artifact for 7 days
([CI checks](workflow.md#ci-checks)).

### Fresh data

`library.json`, `data/<ruleset>/rules.json`, the raw files, the export bundles,
and print/preview fragments live at fixed URLs, and GitHub Pages lets browsers
cache them for several minutes. Every data fetch goes through `fetchFresh`
(`site/src/lib/data/fetch-fresh.ts`), which requests with `cache: "no-cache"`: the
browser revalidates its copy before using it, so a deploy shows on the next
load, and an unchanged file costs only a `304`. A test fails if site code calls
`fetch` directly.

### Pages and navigation

| Route | Content |
|---|---|
| `/` | Redirects to the home ruleset's landing page ([Redirects](#redirects)) |
| `/<ruleset>/` | The ruleset's landing page ([Landing page](site/landing.md#landing-page)) |
| `/<ruleset>/<type>/` | The type's page: the ruleset's gallery fixed to the type ([Gallery](site/gallery.md#gallery)) |
| `/<ruleset>/<type>/<id>/` | Detail page |
| `/rulesets/` | Redirects to the Rules section of the home ruleset's landing page ([Redirects](#redirects)) |
| `/<ruleset>/rules/<page>/` | A rules page ([Rules pages](site/rules.md#rules-pages)) |
| `/<ruleset>/sources/<source>/` | A source's page ([Source pages](site/landing.md#source-pages)) |
| `/print/` | Print view for one or many entries ([export.md](export.md#print)) |
| `/about/` | Redirects to the README's Attribution section on GitHub ([Redirects](#redirects)) |
| `/styleguide/` | The style guide, not linked in navigation ([styling.md](styling.md#refinement-workflow)); only the repo's library has it ([Library root](#library-root)) |

Every page but the print and capture fragments sits in the frame
([The frame](site/shell.md#the-frame)): the contents sidebar, which names every chapter,
rules page, and source, beside a main column with a sticky top bar and the
page. Every page below a ruleset's landing page opens with a breadcrumb
([Breadcrumbs](site/shell.md#breadcrumbs)). The logo, at the head of the sidebar, opens the ruleset's landing page;
off a ruleset's pages, the sidebar shows the home ruleset, the registry's first
(`homeRuleset` in `site/src/lib/gallery/library-url.ts`): `dnd-5e-2024`, the
library's only one. There is no site footer: the sidebar's foot holds its two
small links, **Attribution**, to the Attribution section of the repository's
`README.md` on GitHub, which holds the SRD 5.2 statement and the licenses
([SRD attribution](licensing.md#srd-attribution)), and **GitHub**, to the
repository. The site is
served at the root of its domain, base `/`
([architecture.md](architecture.md#technology)); a next build's pages
also carry a next notice above the frame ([Deploy](workflow.md#deploy)).

### Redirects

Old URLs keep working (P9). A redirect page has a `noindex` tag, a canonical
link to the new page, a meta refresh for readers without JavaScript, and a
script that sends the reader on with their own query added after the target's,
so a parameter they brought wins, and the fragment kept
(`redirectScript` in `site/src/lib/data/redirects.ts`).

**The home URL.** `/` is a redirect page to the home ruleset's landing page
([Pages and navigation](#pages-and-navigation)). Its script (`homeScript` in
`site/src/lib/gallery/library-url.ts`) reads an old Library link's
`f.ruleset`: when its first value is a registered ruleset, the reader goes to
that ruleset's landing page instead. The query and fragment come along, and
the landing page sends the link on to a type's page ("Old Library links"
below), so `/?f.ruleset=dnd-5e-2024&f.type=dnd-5e-2024/spell` opens
`/dnd-5e-2024/spell/?f.ruleset=dnd-5e-2024`, showing every spell, homebrew
included, as it did.

**Old Library links.** The ruleset's Library was one gallery at
`/<ruleset>/`, which is now the landing page. The landing page's head script
(`landingScript` in `site/src/lib/gallery/library-url.ts`) sends a link whose
query names `q`, `sort`, or any filter (`f.…`) to a type's page, with the rest
of the query and the fragment:

- **With `f.type`**, to the first type it names that the ruleset has: bare,
  with the ruleset, in any case, encoded, or by a former key. So
  `/dnd-5e-2024/?f.type=dnd-5e-2024/spell&f.stats.level=3` opens
  `/dnd-5e-2024/spell/?f.stats.level=3`, the spells on level 3.
- **Without one it knows**, such as `?q=frost`, to the ruleset's
  `defaultType` page.

A landing URL with none of those parameters, bare or with a fragment, stays.

**The old Rulesets page.** `/rulesets/` is a redirect page to the Rules
section of the home ruleset's landing page, `/<ruleset>/#rules`. Its script
goes there without the reader's query or fragment.

**The old About page.** `/about/` is a redirect page to the README's
Attribution section on GitHub (`ATTRIBUTION_URL` in `lib/site.ts`), which
holds what the page did: what the library is, the SRD statement, and the
licenses. Its script goes there without the reader's query or fragment, which
mean nothing on GitHub.

**Renamed types.** The registry lists a type's earlier keys under `formerly`,
such as `item`'s `["magic-item"]`, and from them:

- **The old pages** are built as redirect pages:
  `/<ruleset>/<old>/<id>/` sends the reader to the same page under the
  current key, and `/<ruleset>/<old>/` to the current type's page.
- **Print and gallery queries** read an old key as the current one: an
  `ids` key such as `magic-item/wand-of-wonder`, and an old value of the
  `type` filter, bare or with its ruleset (`f.type=magic-item`,
  `f.type=dnd-5e-2024/magic-item`).

Entries, refs, and `library.json` use only current keys; the validator
rejects an old type like any unknown one. `site/src/lib/data/redirects.ts` reads
the registry's former keys for the pages, print, and the gallery.

### Wording

Every string a reader sees is **stored text**, written in an entry (rules text
and lines kept as printed), or **composed text**, built by a template from
structured fields: a subtitle, a labeled line, an intro sentence, a list of
links. Stored text is rendered, never rewritten. Composed text is built only
through the wording layer, for SRD and custom entries alike, so both read in
one house style ([SRD and custom entries](content-model.md#srd-and-custom-entries)).

- **`lib/wording/`** is ruleset-independent English, shared by the site, the
  exporters, and the build:
  - a **phrase** is composed text as a list of parts: plain text, markdown
    already written (a `Text` field placed in a line), or a link by key with
    optional display text. A part can be
    tagged with the field it states, so a view that shows that field on its
    own (a table column) drops it from the line with `omitFields`. `toMarkdown` renders it for templates, links as
    `{ref:…}` tokens; `toPlain` reads it as plain text for subtitles and exports.
  - **grammar:** one `titleCase` (minor words lowercase but first),
    `capitalize`, `label` (a key as a sentence-case label), `list` ("A, B, and
    C", or "or"), `plural` and `counted` ("y" to "ies", else "s", with the
    phrase book's irregular ones), and `article` ("a" or "an" by first letter
    or by a number as it's said, with exceptions).
- **`rulesets/<ruleset>/phrases.json`**, the phrase book, holds the ruleset's
  wording as data: each fixed sentence by key with `{slot}` holes
  (`"condition.intro": "While you have the {name} condition, you experience
  the following {effects}."`), the display name of each enum value by
  vocabulary (`ability`, `skill`, `creatureType`, `rarity`, …), and its
  irregular plurals and articles. `sentence` fails when a slot is missing or
  unused, and a vocabulary lookup fails on an unknown value, so the book and
  its callers can't drift. A slot written `{slot:lower}` reads its value in
  lower case: `"{rarity} {category:lower}"` is "Rare armor". The ruleset
  module exports it as `phrases`.
- **Composers** (`site/src/rulesets/<ruleset>/lib/<type>.ts`, through `site/src/rulesets/dnd-5e-2024/lib/wording.ts`)
  only compose: they pick fields, fill sentences, and look up names.
  `tests/repo/wording-layer.test.ts` fails when a module in `site/src/lib/` or a
  template or rules component defines its own casing, list, plural, or
  article helper, or holds a fixed sentence (four lowercase words in a row
  in a string). Static page copy, such as a redirect page's, is written, not
  composed, and isn't checked.

## Where the rules live

Each area of the site has its own file, with its own code folders:
[shell](site/shell.md), [landing and source pages](site/landing.md),
[rules pages](site/rules.md), [search](site/search.md),
[gallery](site/gallery.md), [the Collection](site/collection.md),
[detail page](site/detail.md), [templates](site/templates.md), and the
[standard components](site/components.md).

- `config/types.json`: the registry.
- `lib/wording/` and `rulesets/<ruleset>/phrases.json`: the wording layer.
- `scripts/build-index/`: the index builder.
- `site/src/pages/`: routes. `site/src/components/`: the landing page, gallery, detail,
  print, and generic template components. `site/src/rulesets/<ruleset>/`: a
  ruleset's presentation (`lib/` composers, `templates/`, `arrangement/`,
  `encounter/`, `previews/`). `site/src/lib/`: their logic, including
  `gallery/`, `display.ts`, `markdown.ts`, `format.ts`, and `fetch-fresh.ts`.

## Extending

| To add | Touch |
|---|---|
| A filter or sort on a `stats` field | A facet in the registry |
| A template for a type | A component in `site/src/rulesets/<ruleset>/templates/`, named in the registry, and a composer in `site/src/rulesets/<ruleset>/lib/` |
| Wording for a type | Its sentences and vocabulary in `rulesets/<ruleset>/phrases.json` |
| A filter that reads display names | `vocabulary` on its facet in the registry |
| Data storage outside the repo | `scripts/build-index/`; the site keeps reading the same `library.json` shape |
