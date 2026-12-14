# Changelog

Notable changes to the library, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and version numbers
take [Semantic Versioning](https://semver.org/)'s form as
[Releases](docs/workflow.md#releases) reads it.

## [1.3.0] - 2026-12-14

### Added

- A sourcebook redesign of the site: a contents sidebar, a top bar with a
  bookshelf, the Library 5e logo, and a landing page whose chapters and rules
  pages stand as books on a shelf, with a quick reference of tag chips
  (#552, #555, #581, #583, #632, #633, #743, #747).
- Source pages with a source band, entry rows, and a cycling card gallery
  (#556, #676).
- The Library's type tables, with toolbar filters, an active filters bar, a
  preview pane, keyboard navigation, and a Table | Cards choice kept
  site-wide (#593, #594, #738).
- Detail pages with a sheet, hero, screen stat block, margin with similar
  entries and a tabbed Referenced by, and a pager that walks the list or
  source the entry was opened from, by key or swipe (#600, #603, #604, #620,
  #621).
- A Collection button, drawer, and bookmark, with Export inside the drawer
  (#589, #590).
- Search suggestions in a dropdown, a Recent Searches modal, rule results
  and previews, and hover previews drawn as Library cards (#610, #631, #739).
- Class pages with a hero strip, progression explorer, subclasses,
  equipment, tabbed spells with level chips and school medals, and a
  compact feature timeline; subclass pages with their class, siblings, and a
  level track; the character page on the same parts (#622, #623, #624,
  #634, #704, #741).
- Rules pages with table, list, and accordion views; Weapons with Weapon
  Masteries folded in, and Tools and Adventuring Gear, as collapsible lists
  with previews (#627, #649, #650, #677, #678, #679, #680).
- Encounters and modules built from flexible parts, with `:::component`
  directives in their text, a difficulty rating per part, creature cards,
  and party size and level fields in the difficulty calculator (#636, #638,
  #681, #696, #697, #699).
- A `:::rules-list` directive for tables of named rules (#701).
- Layout and interaction components: Slider, Tabs, SegmentedControl,
  Callout, toasts, keyboard hints, and number fields that scrub by dragging
  (#585, #619, #698, #702).
- A Homebrew checkbox in the Sources filters, on by default, and source,
  author, and official or homebrew chips on detail pages (#528, #531, #636).
- Rules data and homebrew extensions link official entries, and SRD
  mentions in rules text link their entries (#675).
- 250 new entries (#522, #526, #598, #639).
- `LICENSE` (MIT) for the code and `LICENSE-CONTENT` (CC BY 4.0) for the
  content (#706).

### Changed

- The header is one row, a single top bar on phones, and search in it
  submits to the Library (#529, #537, #746).
- Each ruleset's Library lists its rules pages; the Rulesets page is gone
  (#530).
- Cards name their type and show a subtext: CR for creatures, hit die for
  classes; rarity reads as colored text in the table (#703, #705, #707).
- The Library's equipment and conditions list only custom entries; SRD
  ones are on the rules pages (#751).
- Page titles read "<page> - Library 5e" (#742).
- Item cards link the spells they name, and 16 magic items link spell names
  in their effects (#644, #646).
- Tables draw a die column header as its die icon (#640).
- Popovers open without moving focus and drop down; Sort and Type are
  popovers (#648).
- Code, tests, and docs reorganized by subsystem (#736).

### Fixed

- Pager, set, drawer, and Reset bugs on detail pages (#607), saving throw
  proficiency and filter data on detail pages (#613), and anchors scrolling
  under the sticky top bar (#612).
- Swiping a subclass's level track no longer pages to the next entry
  (#750).
- Horizontal overflow on phones on the landing page (#629), and wide tables
  inside timeline cards (#637).
- `:::rules-list` names with apostrophes or ampersands, and authors that
  differ from a reserved filter value only by case (#753).

## [1.2.0] - 2026-11-27

### Added

- Characters: a character profile page and card, built from a class, species,
  background, and feats, with checks for a legal build, and Library facets
  (#477, #482, #487). Features, traits, feats, and items declare the modifiers
  and grants they give a character, and the SRD's do (#478, #480, #489, #491,
  #493).
- Maps: a map page with its zone diagram, and a card; entries can point to a
  map's zones (#496, #497, #498).
- Encounters: an encounter type built from a shared kit, with a page, a card,
  Library facets for XP span and creature type, and a difficulty calculator
  with budgets and an environment multiplier (#502, #504, #505, #506, #507).
- Modules: a structured document that contains encounters and other modules,
  with a page, a card, and a structured summary; contained entries show the
  modules they're part of (#511, #512).
- Content requests for characters, maps, encounters, and modules, which the
  routines fulfil with the new entries they need in one batch (#492, #499,
  #508, #513).
- A print cart that collects entries from the Library for printing or
  downloading together (#465).
- Shared interaction components and a style guide for text roles, spacing,
  and underlines (#455, #458).
- A preview site built from `main`, with a notice saying it isn't the
  release (#447, #449).

### Changed

- The Library is one page per ruleset, with Sources and Types filters (#471).
- Search filters the Library by name (#453).
- Search and the set export sit in the page header (#466).
- Cards show filter chips from each type's fields, chips name their field,
  range filters keep their inputs, and a card's source sits on its own line
  below its summary (#462, #463, #464).
- SRD equipment and conditions show as Library cards (#468).
- Rules pages read as text with a structured summary, and the class page
  fits its Features table (#473).
- Reference lists collapse, list each reference once, and entry pages no
  longer link to issues (#469).
- Production deploys from the latest release tag instead of `main` (#449).

### Removed

- Tags, including the `source: SRD` tag; the Sources filter replaces it
  (#452, #471).

### Fixed

- Stat block section headings and the current navigation link's underline
  (#461), and heading sizes in print (#460).
- The Filters toggle stays hidden on desktop (#474).

## [1.1.0] - 2026-11-22

### Added

- The full SRD 5.2 rules base, as linked data that custom entries build on:
  glossary terms, conditions, and equipment (with weapon and mastery
  properties) as rules pages, and feats, backgrounds, species, classes, and
  subclasses, with their features and options, alongside spells, items, and
  creatures.
- Custom conditions and equipment, which extend the ruleset's own.
- Class, subclass, and species pages as accordions with a table of contents
  (#294).
- One Library page with a nested filter tree built from each type's fields, in
  a sidebar on desktop and a collapsible panel on phones and tablets, including
  weapon property and mastery filters (#292, #324), and a Rulesets page (#293).
- Print and Download controls with a format menu (#308), and print layouts
  chosen by printed page width (#307).
- Import and export with Open5e: creatures, spells, magic items, conditions,
  and equipment download as Open5e records, and Open5e files import through
  `import` issues (#311, #314), from allowlisted sources with attribution
  (#313).
- A Homebrew section on SRD pages, listing the custom entries that link to
  them (#355).
- An SRD filter: every SRD entry that takes tags is tagged `source: SRD`
  (#343).
- Validation rejects a creature spell written as text when the library has
  that spell as an entry (#363).

### Changed

- The `magic-item` type is now `item`. Every ID is kept, and the old URLs
  redirect.
- A spell's classes link to the class pages (#283).
- The separate galleries are replaced by the Library page, and their URLs
  redirect to it (#293).
- Filters keep their URL form, so bookmarked views still work.

### Fixed

- Class pages and pages with long slash-separated names fit a 320px phone
  screen (#300, #301).
- Screen readers read filter values as a list (#304).
- Filter tree nodes open and close only from their own disclosure controls
  (#347).
- An Open5e export of a tool, mount, or vehicle says it won't import back
  (#361).

## [1.0.0] - 2026-11-04

### Added

- A browsable library of D&D 5e creatures, spells, and magic items on the
  SRD 5.2, with SRD entries reproduced as published and original entries
  alongside.
- Stat blocks and spell cards rendered as the SRD 5.2 prints them, with
  derived values computed from each entry's inputs.
- A gallery per type with search, sort, and filters kept in the URL, and a
  list that works without JavaScript.
- Export as JSON, PNG, and print, for one entry or a filtered set.
- Content requests and revisions through GitHub issues, fulfilled by
  scheduled routines as reviewed pull requests.

[1.3.0]: https://github.com/bardic-inspiration/ttrpg-library/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/bardic-inspiration/ttrpg-library/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/bardic-inspiration/ttrpg-library/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/bardic-inspiration/ttrpg-library/releases/tag/v1.0.0
