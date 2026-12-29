# Templates

## Purpose

The templates that render every entry, their parts, and the difficulty calculator. The overview is [site.md](../site.md).

## Behavior

### Templates

- Nine page templates have a component of their own: `campaign-page`, `character-profile`, `class-page`,
  `encounter-page`, `map-page`, `module-page`, `species-page`, `subclass-page`, and
  `variant-rule-page`. Every other
  type's sheet is one `StatBlockTemplate`, which renders `StatBlockView`, driven by a config in `site/src/rulesets/dnd-5e-2024/lib/stat-block-configs.ts` keyed by
  the registry's `template` name (`background-card`, `condition-card`, `creature-stat-block`,
  `equipment-card`, `feat-card`, `item-card`, `spell-card`), plus a `generic` fallback that renders
  the fixed keys, `stats` and then the ruleset's derived values as one definition list. A derived
  value is labeled as a stored one is, from its key, and listed in the order the ruleset's module
  returns it. Each text in `stats` renders the ruleset's text tokens through its module's
  `renderTokens` ([Text tokens](../rulesets.md#text-tokens)); a template's `module` prop supplies the
  module where the library's own isn't the entry's, as in tests. `EntryTemplate` picks the component
  from the registry's `template`, falling back to `generic`. The generic lines render a ref as its
  target's name, linked to its page or rules anchor; a rules page renders a primitive's `stats` with
  the same lines.
- The `map-page` template fits the checked diagram to the sheet and available
  height. Enlarge map uses that same diagram in a focusable scrolling region,
  including without JavaScript. Its key lists the marks the map uses. A plan
  of unlabeled rectangular zones has numbered centers and links to the zone
  names. Each shape still links to its own zone. Print, capture and card
  thumbnails keep their original scale and omit the controls.
- The `campaign-page` template shows the campaign's facts, then page `Tabs` with hashes:
  **Overview** (the setting's first paragraph, the objectives on a compact timeline, the world
  map), **Chapters** (every chapter on a timeline: title, modules and levels, objective, its
  modules), with a second row of **Chapter 1…N** (the chapter's objective, its modules on a compact
  timeline with their section links, threads, the characters in it, its maps, a button into the
  hex crawl on each overland map it uses, and the setting's second paragraph between chapters),
  **Characters** and **Lore** (`PreviewList`s grouped by role and by kind, a character with its
  chapter marks), **Maps** (a `PreviewList` in tree order, each with its chapter marks; the preview
  shows its diagram, scale and parent, and links to its page), and **Variants**, one tab per
  variant rule the campaign requires and configures (`campaignVariants` in
  `lib/campaign-variants.ts`). `#travel` opens the 3D6 Hex Crawl tab. A map with `hexTerrain` shows
  its D6 table on its own page. Below `56rem` only the primary tabs stay pinned.
  The 3D6 Hex Crawl tab (`HexCrawl.tsx`) has a setup panel (searchable map choice, pace
  and mounted, exhaustion, each label above its control), three dice to step or roll beside
  **Enter hex** and **Roll** (under them where there is no room), the pace's effect, and a hex card: Terrain as the variant's spatial
  relationship with the map's scenery, Risk on a meter from Safe to Dangerous, Chaos in its luck
  band, and a line for each die on a streak with the variant's tier, encounter and combat. The
  journey lists each hex, and a row reopens it. The card shows that hex's
  recorded pace when it differs from the current setup. A reference column holds the selected map's diagram
  (its route distances) linking to its page, its Terrain table with the last face marked, the
  variant's combinations, and the campaign's travel notes. A chapter's travel button selects its
  map (`campaign:travel`). Print, capture and previews show every panel in order under its label,
  with the travel notes, a Terrain table per overland map, the combinations, and no controls.
- **A config** gives a stat block's label and `type` (and an item's rarity), its `subtitle`, and an
  ordered list of `parts`. Each part names a part and a `props` function of the entry, its derived
  values, and its refs; `props` may return a list to render the part once per item, `when` hides it,
  and consecutive parts with the same `group` share one `.flow` wrapper. The parts are `facts`,
  `paragraph`, `rules-text`, `ability-strip`, `actions`, `callout`, `embedded-stat-block`,
  `condition-effects`, `equipment-body`, and `ref-list`, mapped to components in
  `StatBlockParts.tsx`. The whole stat block is Preact, rendered statically and runnable with no
  Astro runtime: the frame and header (`StatBlock`, `StatBlockHeader`), the leaf parts (`Facts`,
  `Paragraph`, `AbilityTable`, `ActionList`, `CalloutText`, `RefList`, `RulesTextBody`), the parts of
  the ruleset (`ConditionEffects`, `EquipmentBody`, `EmbeddedStatBlock`), and `StatBlockView`, which
  assembles them from `{ template, entry, derived, refs, lookups, mode, level, module }`. It reads
  the rules data only through `lookups` (`lib/rules/lookups.ts`): an item's base item names and an
  equipment card's group. The build derives them from the rules data; the browser fetches
  `data/<ruleset>/lookups.json` (`lib/create/lookups.ts`). Nothing `StatBlockView` imports reaches
  `node:` or the library loader. To add a simple type's template, add a config entry and name it in the
  registry; to add a part, add it to that map. An embedded stat block (a spell's or a magic item's)
  renders the creature's part names one level down through `embeddedParts`.
- **Magic items** show charge and curse facts before the effect. When that
  effect links every spell in the item's spell list, a screen disclosure
  holds the list, including attack bonuses, save DCs and notes. A list with
  missing links stays open. Print and capture always render every row.
- **Character profile** (`character-profile`). On its detail page, a character is laid out on
  the class page's parts; embedded (a preview), in print, and in capture it keeps the framed stat
  block ([Characters](../rulesets/dnd-5e-2024.md#characters)). The page loads the entries it shows
  with it (`shown`, from its module's `shownRefs`: its classes, subclasses, species, background,
  feats, spells, and equipped entries), and its equipped primitives from the rules data. Top to
  bottom:
  - the hero's `character-glance` strip, its six combat lines, and a "Lore ↓" link ending the
    summary ([Detail page](detail.md#detail-page));
  - **Abilities & skills:** `AbilityTable` in its `skills` layout, each box holding its score,
    modifier, save, and the skills that use it, with the saving throws line dropped;
  - **Progression:** a `ClassProgression` per class, 1 to 20, its features linking to the class
    page, the character's subclass alone on the timeline, and the character's level marked with its
    first name. A button restores that level. Without script the page
    lists features by source.
  - **Spellcasting**, only when it casts: its casting lines, then the class page's spell tabs
    (`SpellListTabs`) of its own spells, a Cantrip tab when it has cantrips and a tab per spell
    level, each with a dot per slot it has at that level. In a narrow sheet,
    flags follow the spell name and the table grows to its full height.
  - **Attacks:** a line per equipped weapon;
  - **Equipment:** a closed `Accordion` holding a `RulesTable` of the equipped items, each linked, a
    magic item shown with its base item's statistics;
  - **Proficiencies:** Armor, Weapons, Tools, and Languages, and any multiclass text;
  - **Character options:** its species, background, and subclasses as the Library's cards in one
    row (`CardGallery` `narrow`), then its feats as a carousel of cards, each subtitled with its
    category and where it came from ("Origin Feat · from Soldier"), its note joining its name, and
    any class options as a line.
  The detail page adds the Lore and the "Added" line, as for every type.
- **Variant rule page** (`variant-rule-page`, `VariantRulePage.astro` in
  `site/src/rulesets/dnd-5e-2024/templates/`): renders `VariantRuleGlanceStrip` in
  `hero-footer` on screen (and `Facts` in print, capture, and embedded mode),
  then ordered sections anchored at `#section-<id>` on screen. Each section
  renders through `RulesText` with directives and `tableDice` enabled (pipe-table
  cells draw dice icons via `withDice`, capped at two repeated icons so `3d6`
  renders as `3` plus the d6 icon, while body prose stays plain text), followed
  by optional `section.entries` as ref rows or embedded cards. A card's
  screen stat block has the frame of an embedded stat block. In print and
  capture, `LoreBlock` renders `description`.
- **`LoreBlock`** is the description a page type shows as italic, muted lore in print and capture
  (characters, encounters, modules, maps); the detail page shows the description itself. `.flow`
  is the utility that spaces a container's children.
- The same component renders on the detail page, in the preview pane, in PNG
  capture, and in print, with a `mode` prop (`screen`, `capture`, `print`) that
  adjusts presentation, spacing, columns, and interactive elements.
- **Screen look.** In `screen` mode, a stat block sits directly on its sheet or
  preview pane with thin rules between property groups; property labels read in
  small caps in the accent in a two-column grid with their values; section
  headings read in small caps at `1.3rem` in the accent over a rule of the
  accent at 35%, and nested headings a step smaller (`1.1rem`) with no rule;
  trait and action names read in bold italic ink; ability scores read as the
  six-box strip (`AbilityTable`); markdown tables sit in a thin-ruled box with
  their header row on the raised sheet in the table head recipe (Label `sm`), and alternate
  rows faintly tinted; a read-aloud box sits on the raised sheet with a `3px`
  accent bar on its start edge and italic text; and an embedded stat block sits
  in a raised box. Print and capture keep their framed stat-block look, ability
  table, and print table styles.
- Each template is built from small parts with one job each (`StatBlockHeader`,
  `AbilityTable`, `Facts`, `ActionList`, …), so refining one
  part never means editing a large file. Markup is semantic: the entry name is a
  heading, section labels are subheadings, property lines and ability scores are
  definition lists or tables, and action names are inline headings.
- Each template renders the entry name as a heading at a `level` its page
  chooses (2 by default; the detail page renders at `1` with the header removed
  so sections sit directly under the hero's `h1`), with sections one level
  below.
- Templates receive the entry and its derived values and render tokens through
  the ruleset's `tokens.ts`; they never compute rules values. A template that
  lists the entry's back-links itself gets them as `refBy`, as `map-page` does
  by zone; the detail page, print, and PNG capture pass them.
- Every template shows a `stats` field by the situational-field rule, through
  one helper (`present` and `whenPresent` in `site/src/lib/entries/display.ts`).
- Rules text and `description` render through one sanitizing markdown helper
  (`site/src/lib/entries/markdown.ts`): raw HTML is escaped, and links, images, and
  headings read as plain text. In every `Text` field, tokens render first, then
  markdown, and each `{ref:…}` token renders as its target's name linked to its
  page. Fields that aren't `Text` (action names, save targets, plain-string
  spells) are escaped before they join generated markdown, so a `*` displays as
  typed.
- Every inline heading prints bold italic, as SRD 5.2 prints them: the ones a
  template adds (action and trait names, the items of an embedded stat block)
  and the ones rules text writes itself, written `***Regaining Charges.***`.
  On spell cards, higher-level slot scaling and cantrip upgrades sit in a
  `Callout` titled with the phrase book's heading ("Using a Higher-Level Spell
  Slot", "Cantrip Upgrade").
- A pipe table renders as a `<table>` with `scope="col"` header cells, inside a
  `.md-table` box that scrolls sideways on its own when the table is wider than
  its column; the page never does. A titled table puts its title in a
  `<caption>` above the headers, in the heading font and bold. When the
  caption matches a variant rule section or feature heading, it is visually
  hidden on screen. It still names the table for assistive technology and
  stays visible in print and capture. The box is focusable and labeled
  "Table: " plus the title, or the column headers when there's none.
  One style in `base.css` serves every template and mode: on
  screen, a thin-ruled box with a raised uppercase header and faint striping;
  in print and capture, headers in the heading font over an accent rule, thin
  rules between rows, no striping, and wrapping cell text, except that a
  one-word cell such as `9–10` stays on one line. Its knobs are the
  `--table-*` tokens; print and capture take their size from the surrounding
  text.
- A spell or item's embedded stat blocks render after its rules text, inside its
  card, with the creature stat block's parts (`EmbeddedStatBlock`): the block's
  name one heading level below the entry's, its type line, the AC, Initiative,
  HP, and Speed lines, the ability strip on screen or ability table in print
  and capture, the remaining lines, then its Traits, Actions, Bonus Actions,
  and Reactions. Lines display as written; the ability modifiers and saves come
  from the derived values.
- Template tests render components with Astro's container API.

### Parts

An arrangement's page renders its parts
([Arrangements](../content-model.md#arrangements)) in the order its
`stats.parts` lists them, each by its shared component in
`site/src/rulesets/dnd-5e-2024/arrangement/`, so every arrangement reads alike. The
`encounter-page` template is the encounter's name and summary, then its
parts (`Parts`). The `module-page` template is the module's name and
summary, its lines, its structured summary, then its parts (below), on
screen down a timeline. Each
part is a section under its heading, one level below the entry's name:
Description, Running the Encounter or Running the Module (`dm-guide`),
Creatures (a roster or spawn table: its `title`, else "Creatures", numbered when there are several), Sequence, Loot, Map, and Hook; a `prose`
part under its `title`, or none (a titled table is a `prose` part, its `text`
a pipe table); and an `arrangement` under its contained entry's name.
Headings and other composed text come from the phrase book's `part.`
sentences and its `coin` vocabulary, through `site/src/rulesets/dnd-5e-2024/lib/arrangement.ts`.

Text parts render through `RulesText`, which splits the text into directive segments (below) and
plain markdown; a text with no directives is `RulesTextBody`, a Preact component that every plain
rules-text field renders through, `ActionList` included. Where the arrangement's type allows
directives (`textDirectives`, [Directives](../content-model.md#directives)), a
`:::timeline` is a compact `Timeline` of dots, or of plain numbers (no medal) with
`numbers`, a `:::callout` is a note `Callout` with its title, and a `:::preview-list`
is a `PreviewList` ([Rules pages](rules.md#rules-pages) "List view") of its table's rows,
without the A–Z rail, and the table itself in print and capture and in an
embedded template (a preview fragment or a card), where a list would open its
own preview inside the one it sits in. A `dm-guide`
also shows each list of two or more items as a dot timeline. In print and
capture, a timeline is its list (an ordered one with `numbers`, else a
bulleted one) and a callout is its bold title then its body. Only `prose`,
`dm-guide`, and `hook` text takes directives; a `description` and a
sequence's fields never do.

- **Refs.** Each ref object reads as a line, a ref row
  ([Components](components.md#component-reference) "Entry row"): its count
  and its name linked (`2 × Bandit`, `1d4+1 × Bandit`), or its name alone when
  it has no count.
  As its `show` says, `link` is the line alone; `thumbnail` puts the target's
  small form before the line, a map's diagram (`thumbnailDiagram`, with a
  named zone's shape marked `data-target`) or an entry's art, or nothing for
  a target with neither; and `card` embeds the target's type template after
  the part, one heading level below its heading, once per target in the order
  the part first lists it. The detail page, print, and PNG capture load the
  entries an arrangement shows with it, and the entry of each `arrangement`
  part (`shown` on a loaded entry, from `shownKeys` in
  `site/src/lib/data/library.ts`).
- **The Library's cards.** On a module's or an encounter's page on screen, a ref shown as a
  card or a thumbnail shows instead as the Library's card
  ([Gallery](gallery.md#gallery) "Cards", `partGallery` and
  `entryCard` in `site/src/lib/gallery/entry-card.ts`) after the part, its name one
  heading level below the part's: one card in a card grid, two or more in a
  carousel's row ([Components](components.md#component-reference)
  "Carousel") named by their type's plural, as a hook's preset characters
  are. In a list (a roster, a
  hook, a map part), such a ref has no line unless the line says more than
  the card, a count or a note (`listedRef` in `site/src/rulesets/dnd-5e-2024/lib/arrangement.ts`); a
  table's lines stay. The page's own copy runs the cards as an island
  (`CardGallery.tsx`), so each bookmark keeps the Collection; a preview
  fragment's have no bookmarks. A contained arrangement shown as a link or a
  thumbnail is its target's Library card in place of its heading, the name at
  the part's heading level, and on a module's timeline it stands in place of
  the item's card, as wide; one shown as a card is still its target's
  template.
- **Text parts** (`prose`, `description`, `dm-guide`) render as rules text;
  a description, read aloud, is a read-aloud `Callout`.
- **Roster** lists each creature's count. On screen the count sits with its
  Library card, including repeated lines for the same card. Link-only
  creatures keep their own list. On paper the lines precede the cards.
- **Spawn table:** a table of its rows, low to high: when it has a `roll`,
  the die as the first column's header and each row's range on it ("1–2",
  or "6"); then the difficulty and the row's creature lines; then its cards.
- **Sequence:** structured, the trigger, then each stage (its name as a
  heading, its turn loop, and its transition; on screen, a numbered step of a
  `Timeline`: a medal on an encounter's own page, a plain number when nested in a card), then the victory condition,
  each label an inline heading ("***Trigger.***"). A title's leading
  number and period drop out only when the number matches the displayed
  step. An example runs as one prose text. Every node renders its `{ref:…}` tokens as links.
- **Table:** its text as a table in text renders, with its `title` as the
  caption ([Templates](#templates)).
- **Loot:** its rows, low to high, each its difficulty, then its coins
  ("3d6 SP", "4d6 × 10 GP") and its item lines; then its cards.
- **Map:** the map, or its zone, as a line linked to the map's page or the
  zone's anchor, with its thumbnail or its card as its `show` says. `setIn`
  alone shows nothing in the template; the detail page lists it under "Set
  in".
- **Hook:** its text, then each entry it brings in as a line, its name
  linked and its note after it in parentheses ("Guard Captain (the party's
  contact)"); then its cards.
- **Arrangement:** a contained encounter or module. Shown as a link, its
  heading is its name linked to its page, after its art as a thumbnail when
  `show` is `thumbnail` and it has art; shown as a card, it embeds the
  target's type template, the name at the part's heading level, with the
  target's own parts and cards below it.
- **The module page** (`ModulePage.astro`, `site/src/rulesets/dnd-5e-2024/lib/module.ts`):
  - **Lines:** Length (the phrase book's `moduleLength` vocabulary), Levels
    ("2–4", or Level "3" for one level), and the counts it derives, Encounters and
    Maps, each left out at zero ([Modules](../rulesets/dnd-5e-2024.md#modules)).
  - **The structured summary** (`Contents`,
    [Accordion pages](rules.md#accordion-pages)) lists its parts in order, each
    linked to its section: by its heading, a table by its title, and an
    arrangement by its contained entry's name; a `prose` part without a
    title isn't listed. A map includes its name. A hook names its target
    when there is just one. Otherwise the hook is numbered in story order.
    The campaign's chapter links use those same labels. Section anchors keep
    the original heading's slug, with `-2`, `-3`… after a repeated heading
    (`#section-hook-2`, `#section-map`). Under a contained module, the arrangements it
    contains are listed in story order, through its own, each linked to its
    page.
  - **Front matter and the timeline:** on screen, the parts before its
    first map or contained arrangement (its background, description, hooks,
    and DM guide) are its front matter, each a section as above
    (`timelineStart`). From there, each part is a card on a compact
    `Timeline` (`Timeline.astro`, `TimelineItem.astro`, the rail
    `FeatureTimeline` uses), its heading set as a feature card's title. A
    contained encounter's medal numbers it among the module's encounters,
    "Enc" over its number, and a map part's among its maps, "Map" over its
    number, each read as "Encounter 3" or "Map 1" (`partMedals`, the phrase
    book's `module.medal` sentences); any other part's medal is empty and
    outlined.
  - **Embedded** as a card in another module, it shows no summary and
    carries no anchors, which are the outer page's.
- **Print and capture** follow the page: a card prints as the target's card,
  in the same mode, and a link reads as its name, in the text's color with no
  underline. The entry's description, which the detail page shows as lore,
  follows the parts. A module prints no summary, as an accordion page
  doesn't, no anchors, and no timeline, and a card or thumbnail prints as its
  `show` says rather than as the Library's card.

### Difficulty calculator

An encounter's page has a Difficulty section after its template
(`EncounterDifficulty.astro` in `site/src/rulesets/dnd-5e-2024/encounter/`, passed in
the detail page's default slot), comparing the reader's party against the
encounter ([Encounter difficulty](../rulesets/dnd-5e-2024.md#encounter-difficulty)). It
formats the derived values; it computes none of them but the party's budgets,
through the ruleset's `difficulty.ts`.

- **Without JavaScript,** it shows the encounter's total XP ("1,875 XP", or a
  span, "75–675 XP"), its Base XP when it has one, and E ("×1.25 (note)")
  when it has an `environment`, composed in `site/src/rulesets/dnd-5e-2024/lib/encounter.ts`.
- **The calculator** (`DifficultyCalculator.tsx`) is a Preact island that
  renders once it hydrates. Its result replaces the static total and
  environment while Base XP stays visible. It has three parts in order.
  - **The result,** in a polite live region and featured: the encounter's
    total XP large (a span when a spawn table's rows differ), E beside it, and
    what the total reads for the party. An encounter with several creature
    parts, or a spawn table, adds a closed disclosure below ("Breakdown") holding a small numbered timeline of plain numbers: one step for
    each creature part, labeled as its heading is (`creaturePartLabels`), with
    its XP and what it reads; a spawn table's step lists its rows, low to
    high, each with its average XP, its minimum to maximum, and what the
    average reads. With one part and no spawn table there is no disclosure.
  - **Party budget:** the party's Low, Moderate, and High budgets, g(Party).
  - **Your party:** a Party size number field (1–10), then one number field
    for each member's level (1–20), labeled "Character N". A value below the
    range counts as its minimum and one above it as its maximum; the box keeps
    what was typed until focus leaves it, then shows the value in force. A
    larger party adds members at the last member's level; a smaller one drops
    members from the end. Where the library has characters, each member's line
    leads with a button named "Character N" that opens a popover, titled
    "Characters library", listing them by name with their total level. It
    can open above the button when there is more room. The level box
    follows it, with native steppers and scrubbing. Choosing one sets the member's level to the
    character's and puts its name on the button, closing the popover with
    focus back on the button; Clear, in the popover, or changing the level to
    another number, drops the name. The names are not stored.
- **XP shows whole,** rounded, with thousands separators; it's compared
  unrounded, so 112.5 XP reads above a Low budget of 112. Difficulties show
  by the phrase book's `difficulty` vocabulary: Low, Moderate, High, and
  Beyond High.
- **The party** (`site/src/rulesets/dnd-5e-2024/lib/party.ts`) is kept in local storage under
  `ttrpg-library:party` as a list of levels, wrapped as the Collection is
  ([The Collection](collection.md#the-collection)), at most ten of them: with storage blocked it lasts
  only for the page. A stored value that isn't a level is dropped, a party
  with none left falls back to four characters of level 1, and an
  unreadable one keeps the page's copy. It carries
  to the next encounter, and follows a change made in another tab.


## Where the rules live

- `site/src/components/templates/`: the generic templates and `parts/`.
- `site/src/rulesets/<ruleset>/`: a ruleset's templates, composers, arrangement, and encounter components.
- `site/src/lib/entries/`: display, markdown, and template logic.
