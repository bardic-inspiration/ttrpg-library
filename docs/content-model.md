# Content model

## Purpose

What an entry is, in every ruleset: the file it lives in, its fixed keys, how
it links to other entries, which of its fields display, how SRD entries differ
from custom ones, and what validation checks. Rules specific to a ruleset, such
as the `stats` of a creature, are in [rulesets.md](rulesets.md).

## Behavior

### Entry envelope

Every entry is one JSON file at `content/<ruleset>/<type>/<id>.json`, and the
path must match the entry's `ruleset`, `type`, and `id`. Every entry, in every
ruleset, has the same envelope, written in this order: `ruleset`, `source`
(optional), `author`, `type`, `id`, `name`, `summary`, `description`
(optional), `stats`, and `meta`, plus an optional `image` and optional `requires`
(`[{ ref: "variant-rule/<id>", note? }]`, variant rules the entry depends on).
Unknown top-level keys are rejected, `tags` among them: organization comes
from typed fields, not free-form tags.

The envelope has three zones:

- **`source` and `author`** place the entry within its ruleset
  ([Source and author](#source-and-author)).
- **`stats`** holds the rules data, validated strictly by the ruleset's schema
  for the type. Unknown keys fail. It holds inputs only, never a value the
  ruleset derives ([rulesets.md](rulesets.md#inputs-and-derived-values)).
- **`meta`** holds provenance ([Meta](#meta)).

`ruleset` must name a folder in `rulesets/` and a ruleset in
`config/types.json`; `type` must be listed in the ruleset's `ruleset.json`,
with a schema file and a registry entry. Anything else fails as unknown.

### IDs and names

- The ID is the slug of the name at creation: lowercase, ASCII-folded,
  apostrophes dropped, other non-alphanumerics collapsed to `-`: "Hunter's
  Mark" is `hunters-mark`. It equals the file name. Five items made before
  this was written down keep `-s-` ids, such as `cantor-s-chain-mail`, since
  an ID never changes.
- IDs and names are unique within a type, not across the library. Entries of
  different types are different things even when they share a name: the Giant
  Insect spell and a Giant Insect creature can both exist. Everything that
  identifies an entry carries its type: a ref is `<type>/<id>`, a page URL is
  `/<ruleset>/<type>/<id>/`, and the print view takes `<type>/<id>` keys.
- An ID never changes after merge. A rename changes `name` and keeps the ID.
- On a name or ID collision, the generator picks a different name; it never
  appends a numeric suffix.
- The validator warns on near-duplicate names within a type (normalized edit
  distance of 2 or less), so a reviewer can catch "Frost Lance" beside "Frost
  Lances". It skips a pair when both are SRD entries, since neither name can
  change: "Fireball" and "Fire Bolt" are both canonical.

### Source and author

Each ruleset is a published foundation with extensions. Its `ruleset.json`
names its `publisher` ([rulesets.md](rulesets.md#the-ruleset-module)), and
every entry says where it sits within the ruleset:

- **`source`**: the sourcebook, collection, or other work the entry belongs
  to, such as `"SRD 5.2"`. Optional: an entry that belongs to no work omits it.
- **`author`**: who wrote the entry. Required. `"publisher"` means the
  ruleset's publisher; anyone else is named as credited
  (`"bardic-inspiration"`). The publisher is never written by name, so the
  validator fails an `author` equal to the ruleset's `publisher`. `"homebrew"`
  is reserved for the Library's Homebrew filter, so the validator fails it too.
  The filters match authors without regard to case, so it also fails any other
  casing of `"homebrew"` or `"publisher"`.

**Official content** is an entry whose `author` is `"publisher"`; every other
entry is **homebrew**. `isOfficial` in `rulesets/module.ts` is the one place
the two are told apart, and the validator, the ruleset modules, SRD
coverage, and the site all call it. Official content is published on the site
only where it is licensed to be, so official and licensed are the same line:
for `dnd-5e-2024`, the only official content is the SRD, each entry with
`source: "SRD 5.2"` ([SRD and custom entries](#srd-and-custom-entries)).
Other rulesets settle their licensing case by case.

- A component takes its parent's `source` and `author`
  ([Components](#components)); the validator fails one that differs.
- An imported entry's `source` is the work's title and its `author` the work's
  author, the same as its license block's ([Meta](#meta)).
- An extension of a rules type is always homebrew
  ([rulesets.md](rulesets.md#rules-data)).

### Meta

`meta` records when an entry was created and revised, and where it came from:
the source kind (`routine`, `revise`, `manual`, `import`, or `user`, for an entry made in the app's create forms), the issues it
fulfilled, and the gap bucket that produced it ([generation.md](generation.md#gap-buckets)). It shows on the detail page as a provenance line and
`meta.createdAt` is sortable.

An imported entry ([Imports](generation.md#imports)) has
`meta.source.kind: import` and a `meta.source.license` block: `id`, the
license's id in `config/licenses.json`; `author`; and `url`, where the work is
published. The block is required on an import and allowed nowhere else, and
the validator fails an `id` the [source allowlist](licensing.md#source-allowlist)
doesn't accept for imports. An imported entry is homebrew: its `author` is
the license block's `author`, never `"publisher"`. Its provenance line credits the author, linked to the
source, and the license by name, linked to its legal code.

### Text fields

`description` and the rules-text fields inside `stats` take a markdown subset:
paragraphs, `**bold**`, `*italic*`, bulleted and numbered lists, line breaks,
and pipe tables ([Tables in text](#tables-in-text)). No headings, links
(including bare URLs, which render as links), HTML, or images. In a type that
allows them, `stats` text may also hold directives ([Directives](#directives)).

- The validator lexes text with the same `marked` lexer the site renders with,
  so the check and the site read the same structure.
- A schema marks these fields with the `markdownSubset: true` keyword: the
  envelope's `description` and the ruleset's `Text` definition. A field that
  uses `Text` gets the check with no code change.
- A brace that is text, not part of a token, is written `&#123;` or `&#125;`
  ([What is stored](site/create.md#what-is-stored)).
- Rendering is sanitized ([site.md](site/templates.md#templates)).
- A ruleset may define tokens that render derived values inside text
  ([rulesets.md](rulesets.md#text-tokens)), and any text may link to another
  entry with a `{ref:<type>/<id>}` token ([References](#references)).
- A `{slot:<kind>:<label>}` token stands for a value the create forms' author
  still owes ([Slots](site/create.md#slots)). Only a draft holds one: the
  validator refuses it.

### Tables in text

A table is a GitHub-style pipe table inside the text, at the point where it
reads, so an SRD entry keeps its text in order. Any markdown-subset field may
hold one, in SRD and custom entries alike. It has a header row, a delimiter row
(`|---|---|`, with `:` for alignment), and at least one body row, and sits
between paragraphs:

```text
The type of giant determines the score (see the table below).

| Belt | Str. | Rarity |
|---|---|---|
| Belt of Giant Strength (hill) | 21 | Rare |
```

**Dice.** A header cell that is only a die (`d4`, `d6`, `d8`, `d10`, `d12`,
`d20`, or `1d8` for one) renders as that die's icon, so a roll table's first
column reads as the die the DM rolls. Body cells stay text unless a template
enables table-cell dice icons (such as `variant-rule-page`,
[Templates](site/templates.md#templates)).

**Titles.** A paragraph that is only one bold run, directly above a table, is
the table's title, rendered as its caption. The title is plain text only, with
no italic, links, or tokens, since it also labels the table. Text that names
the table ("the Omens table") stays in the paragraph before it. A bold
paragraph anywhere else is an ordinary paragraph, and so is a bold run with
more text on its line ("**First Roar.** …").

```text
The GM chooses the omen from the Omens table.

**Omens**

| Omen | For Results That Will Be … |
|---|---|
| Weal | Good |
```

Cells hold only inline text: bold, italic, and tokens where the ruleset allows
them. A `|` inside a cell is escaped as `\|`. The validator rejects a malformed
table: a row with a different number of cells than the header, an empty header
cell, no body rows, a line that starts with `|` but doesn't parse as a table
(usually a missing or mismatched delimiter row), and a title with anything but
plain text.

### Directives

A directive is a block inside a text field for a component markdown has no
element for:

```
:::timeline numbers
1. The bell rings; everyone draws.
2. Each player bids.
:::
```

- **Syntax.** An opening line `:::<name>` at the start of a line, then zero or
  more options separated by spaces: a bare flag (`numbers`) or `key="value"`.
  The closing line is exactly `:::`. The body between them is the markdown
  subset ([Text fields](#text-fields)); `{ref:…}` and other tokens work in it.
  Directives don't nest. Text outside directives is ordinary markdown.
- **Registry.** `config/directives.json` names each directive, its options (a
  `flag` or `text`), and its body (`list`: exactly one list, or `markdown`).
  `timeline` (`numbers`) is a list shown as a timeline; `callout` (`title`) is
  a note box; `preview-list` (`noun`, the singular for what a row is, default
  "item") is a pipe table shown as a selectable list with a preview: each row is
  an item, its first cell the name, its second cell's first sentence the summary,
  and its other cells the preview, each under its column header. Its `body` is
  `list` (exactly one list), `table` (exactly one table), or `markdown`. `lib/directives/parse.ts` is the one parser, used by the
  validator and the site.
- **Per-type permission.** A type entry in `config/types.json` may have
  `"textDirectives": { "allow": [...], "lists": [...] }`. `allow` names the
  directives the type's `stats` text may use, and `lists` the part types whose
  text gets the list default: a top-level list of two or more items shows as a
  timeline, as if written `:::timeline`. Encounters and modules have both;
  variant rules configure `allow` without `lists`.
  In an arrangement's parts, only the `text` of a `prose`, `dm-guide`, or
  `hook` part takes them (`DIRECTIVE_PARTS` in `lib/directives/registry.ts`),
  not a `description` part or a sequence's fields. Directives are never
  allowed in `name`, `summary`, or `description`, nor in a type without
  `textDirectives`.
- **Fallbacks.** Print and image capture show a timeline as a plain list (an
  `<ol>` with `numbers`, else a `<ul>`) and a callout as its bold title, then its body.
- **Validation.** An unknown directive, a directive the type doesn't allow, an
  unknown option, a flag given a value (or the reverse), an unclosed or nested
  `:::`, an empty body, and a `timeline` body that isn't one list, and a `preview-list` body that isn't one table are errors,
  each naming the field. An unknown name in `textDirectives` fails too.
- **Exception to P6.** A type that allows directives holds component names
  (`timeline`, `callout`, `preview-list`) in its text, since a text field has no other way to
  place them.

### Images

- `image` is optional: a repo-relative path,
  `assets/images/<ruleset>/<type>/<id>.(png|jpg|webp)`, to a file that must
  exist. Validation warns above 500 KB and fails above 2 MB.
- The build copies `assets/images/` into the site output.
- Art shows only when `image` is set. Without it, the gallery card, detail
  page, and PNG and print exports render no art, no container, and no
  placeholder; the layout closes up.
- Committed art must be something we have the rights to publish, credited in
  `ATTRIBUTION.md`.
- A map's diagram isn't art and isn't `image` ([Map diagrams](#map-diagrams)).

### Map diagrams

A map ([Maps](rulesets/dnd-5e-2024.md#maps)) has a diagram: a simple SVG with named
zones, made with the entry by the `generate` skill. It's an original
diagram, not art, so the rule against generated art doesn't apply to it,
and it needs no `ATTRIBUTION.md` credit. Its path is derived from the id,
`assets/images/<ruleset>/map/<id>.svg`, and never stored. The validator reads
it as data and checks it, so nothing in it is trusted; every check is an
error but the size warning.

- **Required:** every map has its diagram, with the image size warning above
  500 KB and limit of 2 MB.
- **An `<svg>` root with a `viewBox`,** so the diagram scales to any width.
- **Allowed elements:** shapes (`<rect>`, `<circle>`, `<ellipse>`,
  `<line>`, `<polyline>`, `<polygon>`), `<path>`, `<text>` and `<tspan>`,
  groups (`<g>`), and `<title>`. Any other element fails, `<style>` and
  `<use>` included.
- **Rejected:** `<script>`, `<foreignObject>`, `<image>`, event handler
  attributes (`on…`), an `href` or `url(…)` that points outside the file (a
  fragment, `#id`, stays inside it), and inline `style` or color attributes
  (`fill`, `stroke`, `color`, `stop-color`, `flood-color`, `lighting-color`).
- **Styled by the site:** an element's classes come from a fixed set,
  `zone`, `wall`, `door`, `feature`, and `label`, and the site's CSS colors
  them from the palette ([Palette](styling.md#palette)), with the `--map-*`
  tokens (`site/src/styles/diagram.css`), on the map's page and its card. A
  `label` is centered on its `x`, with its baseline at its `y`. A class outside the set fails.
- **Zones:** each zone in `stats.zones` has exactly one element with
  `id="zone-<id>"`, and no other id starts `zone-`. No id is on two elements.
- **Readable:** the file is plain XML: elements with quoted attributes, text,
  comments, an optional `<?xml …?>` declaration, and the five predefined
  entities and character references. A doctype, CDATA section, processing
  instruction, or anything else the validator can't read fails, so nothing
  it skips can reach the page.

The checks are ruleset-independent, in `lib/diagram/check.ts`, and run
for every entry of type `map` once its `stats` pass their schema, since they
read its zones. The site checks a diagram again before it shows it, on the
map's page and its card (`lib/diagram/markup.ts`), and the build fails on one that
doesn't pass.

### References

A reference takes one of two forms, both keyed by `<type>/<id>`, since the ID
never changes and is unique within its type:

- **A ref object**, `{ "ref": "<type>/<id>" }`, valid only inside `stats` at
  fields the schema declares as `RefOrText` (or `CountedRefOrText`, creature
  gear, which may add a `count`). It may add a `note`, a qualifier
  printed in parentheses after the name wherever the ref renders:
  `{ "ref": "spell/fireball", "note": "level 5 version" }` reads "Fireball
  (level 5 version)". A ref in an arrangement's part may add `show`
  ([Arrangements](#arrangements)).
- **A text token**, `{ref:<type>/<id>}`, valid in any markdown-subset field in
  every ruleset and type. It is the one way text links to another entry.
- **Envelope `requires`**, an optional array of `{ "ref": "variant-rule/<id>",
  "note"?: "…" }` objects on the entry envelope itself, declaring variant rules
  the entry depends on. Its refs resolve only to `variant-rule` entries in the
  same ruleset, with no self- or circular dependencies, and feed back-references
  ("Requires" / "Required by") and Source-page dependency tracking.

**A map's zones.** A ref may point into a map ([Maps](rulesets/dnd-5e-2024.md#maps)) by
naming one of its zones: a ref object adds a `zone`,
`{ "ref": "map/<id>", "zone": "<zone-id>" }`, where its field takes a
`MapZoneRef` (a map's `within`), and a token adds `#` and the zone id,
`{ref:map/<id>#<zone-id>}`. Either renders "Map › Zone", "Sunken Cistern ›
Drowned Shrine", linked to the zone's anchor, `#zone-<id>`, on the map's page.
A zone the map doesn't have fails like a missing ref, as does a zone named on
a target that isn't a map:
`ref "map/sunken-cistern#gatehouse" does not resolve: map/sunken-cistern has no zone "gatehouse"; name one of its zones (…)`.
Population points into a map, never out of it: a map holds its diagram and
zones only, and what's set in a zone references it.

The site shows the target's current name, so a rename updates every link. A
token may instead carry display text after a space, `{ref:<type>/<id> <text>}`,
only where the SRD names a target differently in context: "{ref:equipment/clothes-travelers
Traveler's Clothes}" reads "Traveler's Clothes", linked to the primitive
"Clothes, Traveler's". A `|` separator, as first designed, would split a table
cell. Templates compose such links too, for a group's qualifier in a base item
("Melee") and a counted item's plural ("Javelins"). A token
renders as that name linked to the target's detail page. It takes inline markup around it: a spell name is written
`*{ref:spell/cure-wounds}*`, as SRD text italicizes spell names. Because the
token renders the name, SRD text keeps its words when a mention becomes a
link: "becomes a {ref:creature/zombie}" reads "becomes a Zombie". A token
anywhere else (`name`, `summary`, a plain-string `stats` field) is a validation
error, as is a malformed one such as `{ref:zombie}`.

- **Mentions of rules.** A mention of a condition, equipment (or an
  equipment group), or glossary term in SRD text is a token only where the
  target's name reproduces the text exactly, case included: "the Poisoned
  condition" and "has Advantage" link, while "an attack roll" and "2 Daggers"
  stay plain. Conditions and equipment link at every mention; a glossary term
  at its first mention in each text field, so rules text isn't carpeted with
  links to "Advantage". A capitalized word that starts a sentence or a table
  cell, a name inside a longer capitalized name ("Total Cover", "Opportunity
  Attack", "Cube of Force Faces"), the name of a table or column ("the Armor
  table"), a section of a chapter in a cross-reference ("Playing the Game"
  ("Damage and Healing")), and a creature's mention of its own action
  ("two Javelin attacks") stay plain. "Acid" names the damage type and
  "Ammunition" the weapon property, so neither links to the equipment. Rules
  data follows the same rule ([Rules data](rulesets.md#rules-data)).
- A `RefOrText` field takes a ref or a plain string. A plain string names SRD
  content not in the library ("Fireball", or "Lightning Bolt (level 5
  version)"). Once the entry is in the library, new entries ref it. Text
  follows the same rule. A ruleset may check it: `dnd-5e-2024` rejects a
  creature spell written as text that names a library spell
  ([Consistency checks](rulesets/dnd-5e-2024.md#consistency-checks)).
- Every ref must resolve to an entry of its type, in the same ruleset, or to
  a ruleset primitive or group of its type ([Rules data](rulesets.md#rules-data)),
  which renders as its name linked to its anchor on its rules page. An entry
  that fails its own `stats` schema can still be a target, but its own refs
  aren't checked until its schema passes. Deleting an entry that others
  reference fails CI until those refs are removed or replaced.
- The validator and the build compute back-references. Each entry's `refs`
  (forward) and `refBy` (back) are lists of `{ path, key }`: `path` is where
  the ref sits in the referring entry (`stats.spells[0].spell`, or
  `stats.effect` for a token), and `key` is the other end. A link that names a
  map's zone adds its `zone` on both lists, so a map's back-references group
  by zone, in the map's zone order. Only resolved refs are listed, in document
  order.
- Detail pages show forward links ("Casts: Frost Lance") and back-links ("Cast
  by: Cinder Witch"), each target once per label. The ruleset names each
  relation from the field the ref sits in
  ([rulesets.md](rulesets.md#the-ruleset-module)).
- A batch may add its own dependencies, such as a creature plus the new spell
  it casts.

### Components

A **page type** is shown as a page assembled from **components**: hidden
sub-entries, each its own file, read only on their parent's page. A class's
features and a species' traits are components.

- **Registered in `ruleset.json`** under `components`, each with the types
  that may list it: `"components": [{ "type": "class-feature", "parents":
  ["class", "subclass"] }]`. A component type has a schema and no registry
  entry, so it has no card, gallery, facets, guideline, or gap buckets
  ([rulesets.md](rulesets.md#the-ruleset-module)).
- **Stored like an entry**, at `content/<ruleset>/<type>/<id>.json`, with the
  component envelope (`schemas/component.schema.json`): `ruleset`,
  `author`, `type`, `id`, `name`, `stats`, and `meta`, with `source` when its
  parent has one, and no `summary`, `description`, or `image`. The validator picks the envelope by whether the ruleset lists
  the type under `components`.
- **The parent lists its components**, in order, by `{ "ref": … }` objects
  in its `stats`, and a component doesn't name its parent: its parent is the
  one entry of a type that may list it whose stats hold a ref object to it.
  A `{ref:…}` token is a mention, not a listing, and so is a ref object from
  any other type, such as a character's to its class's options: a link.
  Each component is listed by exactly one entry, and only once; one that only
  other types reference is listed by no parent (errors).
- **Its id starts with its parent's id and a hyphen**, then the slug of its
  name: `class-feature/barbarian-rage`. Names repeat across parents ("Extra
  Attack"), so a component's name is unique within its parent instead of its
  type, and the near-duplicate warning skips it. A name the parent prints
  again at a later level adds the level to the first one's id:
  `barbarian-improved-brutal-strike-17` (error otherwise).
- **Hidden from the library:** no `library.json` record, gallery card, search
  result, detail page, raw data file, or print key of its own
  ([site.md](site.md#index-build)). Search reads names only, so a search for
  a feature doesn't find its class ([Gallery](site/gallery.md#gallery) "Search").
- **On its parent's page,** after the parent's template, each component is a
  section with its name as a heading, anchored at `#<type>-<id>`
  ([site.md](site/detail.md#detail-page)).
- **Linked like an entry,** by its own `<type>/<id>` key, from a ref object or
  a `{ref:…}` token. The link renders its name, linked to its anchor on its
  parent's page, and a link to a missing component fails like any other. In
  a page's Links and in back-links elsewhere, a component reads "Parent ›
  Component", "Barbarian › Rage", since many parents share component names.
- **Its links are its parent page's.** A page's Links list its own links and
  its components', except the links among the page's own parts: the parent's
  list of its components, and a component's link to its parent or a sibling.

### Arrangements

Content is organized by type. An **arrangement** is an entry that puts typed
entries together for play, rather than a new kind of content: an encounter
([Encounters](rulesets/dnd-5e-2024.md#encounters)) and a module
([Modules](rulesets/dnd-5e-2024.md#modules)) are arrangements. Content never lives
inside an arrangement; every piece is a standalone entry that a DM may lift
out and adapt.

| Layer | Holds | Refs mean |
|---|---|---|
| **Ruleset** | How things work: derivations, rules data, rules pages | n/a |
| **Content** | Typed entries: creatures, items, spells, characters… | Rules: "casts", "grants", "requires" |
| **Arrangements** | Encounters, modules | Inventory: what's included, where it is, how it shows |

- **Parts.** An arrangement's `stats.parts` is an ordered list of
  parts, each `{ "part": "<kind>", … }`, rendered in order, so every
  arrangement reads alike. The parts are a ruleset's shared definitions,
  and each arrangement type's schema allows its own subset.
- **Inventory, not rules.** A ref in a part, a ref object or a `{ref:…}`
  token in its text, says what's included. Its detail-page label is
  "Includes", and the target's back-reference reads "Appears in", apart
  from rules refs.
- **Each ref object says how it shows:** `"show": "link"` (the default)
  prints its name linked; `"card"` embeds the target's card; `"thumbnail"`
  embeds a small form (a map's diagram, an entry's art). How the parts are
  assembled is the entry's design choice. `show` is a ref key, as `count`
  and `zone` are, allowed only where a part's schema puts it.
- **Room to grow.** A ref in a part is an object, so a further key, such as
  a dependency strength, needs no migration.
- **Containment is listed by the container only.** An arrangement that
  holds another lists it; the one held doesn't name its container, and its
  page shows the container as a back-reference, "Part of" for a module's
  ([Modules](rulesets/dnd-5e-2024.md#modules)).

### Situational fields

Many `stats` fields apply to some entries and not others: a spell's material
cost, an item's `cursed` flag, a creature's `lair`. One rule decides
whether a field displays, and it lives in the type's schema, not in templates
or the registry:

- **Required fields always display**, including `0` or `false`. A cantrip's
  `level: 0` and a spell's `ritual: false` are facts. How a value reads is the
  template's formatting (level 0 reads "Cantrip"), not a display decision.
- **Optional fields display only when present**, and a present optional field
  always displays.
- **Omission is the only way to say "doesn't apply".** The schema rejects every
  other "none" value for an optional field, so presence and applicability can't
  disagree:

| Optional shape | Schema constraint | Rejected stand-ins |
|---|---|---|
| Number | A minimum that excludes the "none" value, or `not: { const: 0 }` for a signed number | `0` |
| Boolean flag | `const: true` | `false` |
| String | `minLength: 1` | `""` |
| Array | `minItems: 1` | `[]` |
| Object | `minProperties: 1`, or required keys | `{}` |

An optional number whose `0` is a real value, such as an item's
`attackBonus` of +0, keeps `0` valid and displays it when present. A facet on
an optional flag reads an omitted key as `false`. A derived value always
exists, so a line that shows one displays even when its optional inputs are
omitted: the Senses line still shows Passive Perception.

**DCs.** A DC displays only when there is one, by one rule for every type. An
authored DC, such as an item's `spells[].saveDc`, is omitted when there is
none; `0` is never a stand-in. A derived DC, which always exists, is switched
off by an optional flag on the input that derives it, such as a creature's
`spellcasting.noSaveDc`.

Because the schema holds the rule, it needs no display annotation. Every
template, including the generic fallback, decides from presence alone, through
one shared helper ([site.md](site/templates.md#templates)), never by testing a value
against `0`, `false`, or emptiness.

### Display

A field's schema can say how its value reads on the Library: with
`"display": "chip"`, it reads as a chip, and a field without the keyword reads
as text. This is how a value reads, not whether it displays (the rule above
decides that). The keyword sits in the type's schema beside the field, or in
a shared definition the field refers to, so it serves any ruleset and a field
shared through `common.schema.json` carries it once.

- **Cards:** a chip field shows its label and value as a badge,
  `<label>: <value>` ("Level: 3", "CR: 1/8"), one badge per value of an
  array. A text field shows its label and value
  ([Gallery](site/gallery.md#gallery) "Cards").
- **Filters:** an enum facet on a chip field lists its values as chips
  rather than checkboxes ([Gallery](site/gallery.md#gallery) "Filters"), without the
  label, which the facet's node already shows. A range facet keeps its min
  and max inputs, which accept fractions and decimals.
- **Validation:** `display` takes only `chip`, and only on a field a facet
  could read: a string, number, boolean, or array of strings, by its `type`
  or the values its `enum` or `const` allows. Anything else fails, naming
  the schema file and the JSON pointer of the node
  (`rulesets/<ruleset>/schemas/<type>.schema.json: /properties/size: …`).

`dnd-5e-2024` marks spell level and school, a creature's CR, feat category,
item category, and a class's Hit Point Die.

### SRD and custom entries

Every entry is either an **SRD entry**, reproduced from SRD 5.2, or a **custom
entry**, original to this library. SRD text is transcribed from the reference
copy in the repo, `docs/SRD_CC_v5.2.pdf`, never from memory.

**SRD entries are reproduced faithfully.** The site is a web reference built
on the SRD, not a facsimile of the printed book. An SRD entry keeps the SRD's
rules and meaning: every number, die, range, duration, condition, rules term,
and name, and the effect of every sentence. Its presentation follows the
site's house style ([Wording](site.md#wording)). The test for any difference:
would a player at the table play it differently? If not, it's style, and it's
allowed without a note.

- **Allowed adaptations:** form (capitalization of labels, list punctuation
  with a serial comma and a conjunction, quote marks and dashes, run-in heads,
  a two-up table as one table, bullets for printed columns); connective
  wording the templates compose from fields (intros, "Choose A or B", plurals,
  articles, one wording where the SRD's chapters differ only in style); print
  cross-references such as "(see “Monsters” for its stat block)", which become
  links or are dropped where a link already takes the reader there; and link
  display text where the SRD names a target differently in context.
- **Not allowed:** changing a number, a die, a range, a duration, a
  condition, a rules term, who or what an effect applies to, or a name; or
  dropping or adding a rules sentence. A change of meaning makes a custom
  entry, never an SRD entry. Transcription starts from the SRD's words; the
  adaptations are what the house style does to them, not a license to
  paraphrase.
- `name` is the SRD name exactly. `stats` reproduce the SRD stat block, so every
  number the template renders, derived or not, matches the SRD. Rules text is
  transcribed from the SRD, with derived numbers written as tokens that render
  the same values.
- An SRD entry carries both the data and the rule as written. It fills every
  structured field its type defines (an item's `charges` and `spells`, with
  their costs and DCs), and its rules text still keeps every sentence, even
  where both state the same thing. An SRD wand's `effect` keeps "This wand has
  7 charges", its spell's save DC, and its "Regaining Charges" paragraph, while
  `charges` holds the maximum, recharge, and depletion. The rule that item text
  doesn't restate structured fields is for custom entries only.
- Where the ruleset's derivation can't reach an SRD number from inputs, an
  `adjust` or damage `bonus` matches it, with "matches SRD" as its reason. A
  printed number that contradicts the entry's own stats is a misprint: the
  entry keeps the derived value, and the misprint is recorded in the PR.
- SRD content is literal, so the ruleset's consistency warnings are skipped on
  official content. Its errors still apply ([Validation](#validation)).
- Only what the SRD doesn't provide is authored: a required one-line factual
  `summary`. `description` is omitted, since SRD stat blocks carry no lore. The
  guidelines' tone, naming, and balance targets don't apply.

**Formatting.** An SRD entry matches the SRD's words, numbers, and order, and
the templates print them in SRD 5.2 form. Typography beyond that isn't matched
entry by entry: line wrapping, hanging indents, column layout, the place of
Spellcasting among a creature's actions (after the others), and the italics the
PDF puts on names inside plain-string fields all come from the templates, never
from per-entry workarounds. A printed detail the structured fields can't express
goes, as printed, in the nearest free-text field the schema offers: a
form-limited speed in `speed.note`, a qualifier in a ref's `note` or a plain
string. A new field is added only when a detail recurs across many entries and
has a fixed shape.

**How SRD entries enter and change.**

- An SRD entry is official content: `source: "SRD 5.2"` and
  `author: "publisher"` ([Source and author](#source-and-author)). It is added only by a request that
  asks for SRD content or by an SRD import stage
  ([generation.md](generation.md#srd-import)); gap fill never adds one.
- Each SRD entry enters once; the uniqueness rules enforce it. If an SRD name
  collides with an existing custom entry of the same type, the SRD entry isn't
  added, and the run reports the collision so the custom entry can be renamed
  through a `revise` issue.
- A revision of an SRD entry only brings it closer to the SRD, such as a
  transcription fix. A variant of an SRD entry is a new custom entry.

**Custom entries stay clear of SRD content,** whether or not the SRD entry is
in the library: no SRD entry's exact name, of any type; no SRD proper noun (a
specific person, place, or thing named in the SRD); and no concept that
duplicates an SRD entry. A custom name may build on the common words in SRD
names: "Fire Zombie" and "Ice Troll" are fine beside the SRD's Zombie and Troll.
A custom entry is homebrew: its `author` is never `"publisher"`. The blocklist keeps non-SRD proper
nouns out of every entry ([licensing.md](licensing.md#blocklist)).

### SRD manifest and coverage

`rulesets/<ruleset>/srd-manifest.json` lists every SRD entry of the ruleset's
types, transcribed from the reference PDF, each once by type and exact name.
Where the PDF misprints a heading, the manifest uses the entry's correct name
(the Knight's stat block is headed "Iron Golem"). Each record has a tier:
`complex` if the SRD entry has any of the following, `simple` otherwise:

- creature: legendary actions, a lair, a Spellcasting action, reactions, or a
  Shape-Shift action;
- item: a table, a stat block, variants under one name ("+1, +2, or +3",
  a rarity of "Varies", or versions such as giant types), several spells cast
  for charges, or a variable charge cost;
- spell: a table, a stat block, or a Reaction casting time with a trigger.

Feats and backgrounds are always `simple`, and species, classes, and
subclasses always `complex`.

The manifest's `components` list holds the page types' components: each by
component type, exact name, and its parent's key (`{"type": "class-feature",
"name": "Rage", "parent": "class/barbarian"}`), without tiers. A name the
parent prints twice, as the Barbarian's Improved Brutal Strike, is listed
twice.

The manifest's `rules` list holds the ruleset's rules data the same way
([Rules data](rulesets.md#rules-data)): every primitive by rules type and exact
name, and every group with `"group": true`, transcribed from the PDF where the
SRD prints it (the groups are the ruleset's own list). Rules records have no
tier.

`npm run srd-coverage` matches SRD entries to manifest records by type and exact
name. It prints, per type and tier, the count missing and their names, then any
SRD entry that isn't in the manifest (usually a name that doesn't match
exactly). It then matches the rules data's primitives and groups to the
`rules` records by type, name, and kind, and prints the same report for them.
Between the two, it matches SRD components to the `components` records by
type, name, and parent (the entry that lists the component), counting
repeats, and prints the missing ones as "Parent › Name" and any SRD component
the manifest lacks. `--type` (a type, a component type, or a rules type),
`--tier`, and `--ruleset` narrow it; `--tier` leaves the component and rules
records out. It reads the library through the validator, as the build does,
so a component's parent and the rules data are the validator's, and the
ruleset's rules and component types come from its module. While validation
has errors it fails and reports nothing, since an entry that fails validation
would read as missing. A test checks that the manifest is valid, that its
per-type counts are the expected ones, that every SRD entry and component in
the library is in it, and that the rules data holds every rules record and no
other.

### Validation

`npm run validate` checks every entry: the envelope and `stats` schemas, then
consistency checks a schema can't express. **Errors** fail CI; **warnings**
appear in local output and the PR's job summary but don't block. Derived values
are never checked, because they are never stored. Each error and warning
names its file by its path from the repo root, the content root's parent:
`content/<ruleset>/<type>/<id>.json` for an entry, and
`rulesets/<ruleset>/rules/…` for rules data
([Rules data](rulesets.md#rules-data)).

Checks for every type and ruleset:

| Check | Level |
|---|---|
| File path matches `ruleset`, `type`, `id` | error |
| ID unique within its type; name unique within its type, ignoring case (a component's within its parent) | error |
| A component is listed by exactly one parent of an allowed type, its id starts with the parent's, and its `source` and `author` are the parent's | error |
| `author` isn't the ruleset's `publisher` by name or `"homebrew"`; an import's `author` is its license's | error |
| Near-duplicate names, unless both entries are official | warning |
| A custom entry's name isn't an SRD name of any type in the ruleset's `srd-manifest.json`, ignoring case ([SRD and custom entries](#srd-and-custom-entries)) | error |
| Every ref resolves and its type matches | error |
| Envelope `requires` targets only `variant-rule` entries, with no self- or circular dependencies | error |
| Text fields use only the markdown subset | error |
| No text field holds an unfilled `{slot:…}` ([Text fields](#text-fields)) | error |
| Blocklist match in any text-bearing field ([licensing.md](licensing.md#blocklist)) | error |
| Placeholder text in any text-bearing field: `TODO`, `TBD`, `FIXME`, or `XXX` as a whole word in capitals, or "lorem ipsum" in any case | error |
| `image` path valid and file exists; size limits | error / warning |
| A map's diagram exists within the size limits and passes the [Map diagrams](#map-diagrams) checks | error / warning |
| A schema's `display` is `chip`, on a string, number, boolean, or string-array field ([Display](#display)) | error |

Each ruleset adds its own checks ([rulesets.md](rulesets/dnd-5e-2024.md#consistency-checks)).

The checks that read one entry alone (the schemas, the text and table rules, the
blocklist, the SRD-name rule, names against a given set, and the ruleset's own
`check`) are `checkEntry` in `lib/check/`, which has no Node imports, so the
create forms run the same checks in the browser. `scripts/validate/` reads the
files and runs the checks that span entries or files (paths, images, refs,
components, rules data).
The validator skips a ruleset's warnings on official content, whose numbers and
text are literal; errors still apply. The build fails if validation fails, so
nothing invalid reaches the site.

## Where the rules live

- `schemas/envelope.schema.json`: the envelope, meta, and image, with a
  description of each field. `schemas/component.schema.json`: the component
  envelope.
- `scripts/validate/`: the CLI, the schema stage, the checks for every type,
  the text checks (`text.ts`), and ref resolution and back-references
  (`refs.ts`). `refs.ts` also holds the one `{ref:…}` token parser, which the
  index, the site's renderer, and the translators read tokens through.
- `lib/text.ts`: name normalization and the blocklist matcher.
  `lib/table-title.ts`: what counts as a table title, shared by the validator
  and the renderer.
- `rulesets/<ruleset>/srd-manifest.json` and `scripts/srd-coverage/`.
- `docs/SRD_CC_v5.2.pdf`: the SRD reference copy.

## Extending

| To add | Touch |
|---|---|
| A collection or author | The entry's `source` and `author` ([Source and author](#source-and-author)) |
| A field a schema validates | The type's schema, plus the template if it displays |
| Art for an entry | Commit the file under `assets/images/` and set `image` |
| A check for every type | `scripts/validate/`, with a fixture for its error |
