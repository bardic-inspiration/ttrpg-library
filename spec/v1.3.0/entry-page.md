---
issue: 532
depends: []
---

# Entry pages

## Goal

Make a detail page a beautiful, full representation of its entry, and keep a
DM inside the set they were browsing. The stat block becomes a full sheet,
with its name once; the margin beside it holds what the entry links to and
what's like it; a band at the top says whether it's official or homebrew and
where it's from, so a phone reader never mistakes one for the other; and
previous and next step through the list or source the reader came from, never
into content their filters left out. It serves P5 (official and custom
content kept distinct), P6, and P9.

## Current

- [Detail page](../../docs/site.md#detail-page): the chips line, the stat
  block, Links and Homebrew links, the type link, provenance, and "In cart".
- [Templates](../../docs/site.md#templates) and
  [Accordion pages](../../docs/site.md#accordion-pages): the stat blocks and
  page types.
- [Hierarchy and standards](../../docs/styling.md#hierarchy-and-standards):
  headings, stat-block sections, and underlines.
- Code: `site/src/components/detail/EntryDetail.astro`,
  `components/templates/`, `components/cart/EntryCart.tsx`,
  `site/src/lib/refs.ts`, `pages/[ruleset]/[type]/[id].astro`.

## Design

### Layout

From `74rem`, two columns: the **sheet** (the entry) and the **margin**
(17.5rem), which sticks under the top bar and scrolls on its own. Below
`74rem`, the margin follows the sheet, its sections flowing in as many columns
as fit. Above both: the breadcrumb and the pager ("The set").

### The sheet

The sheet (`--color-sheet`, with a thin border and a soft shadow, on the desk)
opens with the hero, then the entry's body. The stat block's section headings
read the type's accent.

**The hero**, in order:

1. **The source band** ([Shared components](../../docs/styling.md#shared-components)
   "Source band"), moved up from under the name and the type, where the
   detail page shows it now ([Detail page](../../docs/site.md#detail-page)).
2. **An eyebrow** in the type's accent: the type's label and its key line
   ([Key lines](../../docs/site.md#key-lines)), "Creature · Challenge 14 · Dragon".
3. **The name**, the page's `h1`, set large.
4. **The subtitle** (the stat block's header subtitle), in italics.
5. **The summary**, in a larger text size.
6. **Actions:** the Collection button ([The Collection](../../docs/site.md#the-collection)) and
   **Copy link**, a Ghost button with a link icon, which copies the page's URL
   and says so in the toast ([Shared components](../../docs/styling.md#shared-components)): "Link
   copied", or "Copying isn't allowed here" when the browser refuses. On
   phones they share the row's width.

**Look.** The name is in the display face at the detail size
([Visual direction](../../docs/styling.md#visual-direction)); the subtitle in italics at `1.15rem` in the secondary ink;
the summary at `1.12rem` in the secondary ink, up to `44rem` wide. The hero
ends in a strong rule with a `4.5rem` by `3px` bar in the type's accent at its
start. The sheet is padded `clamp(1.25rem, 3.5vw, 2.75rem)` above and
`clamp(1.1rem, 4vw, 3.25rem)` at the sides.

**The body** is the type's template in `screen` mode, with its own name header
left out (the hero names it): the stat block's name is not repeated. Then:

- **Creatures:** when the sheet is at least `42rem` wide, the stat block flows
  in two columns with a rule between them, no trait or action split across
  columns.
- **Ability scores** read as a strip of six boxes, each with the ability, its
  score, its modifier, and its save under them ("Save +7"), a proficient save
  in the accent and bold; three across in two-column mode and on narrow sheets.
  This replaces the ability table on screen; print and capture keep theirs.
- **Lore** (`description`) opens with a drop cap in the type's accent, three
  lines deep in the display face, under a thin rule, in the secondary ink.
- **The stat block's look** on screen: property labels (AC, HP, Speed, Skills)
  in small caps in the accent, in a two-column grid with their values;
  property groups separated by thin rules; section headings (Traits, Actions)
  in small caps at `1.3rem` in the accent over a rule of the accent at 35%; a
  nested heading a step smaller with no rule; a trait's or action's name in
  bold italic ink. An ability box is the raised sheet with a thin-rule border
  and a `5px` radius: the ability in small caps at `0.82rem` in the accent,
  the score bold at `1.15rem`, the modifier at `0.85rem` beside it, and the
  save at `0.76rem` under them. A markdown table has its header row on the
  raised sheet, uppercase at `0.78rem`, and alternate rows faintly tinted; a
  read-aloud box has a `3px` accent bar on its start edge and italic text; an
  embedded stat block sits in a raised box. Print and capture keep their
  own look.
- **Page types** keep their accordion sections and contents
  ([Accordion pages](../../docs/site.md#accordion-pages)).
- **The provenance line** (created and updated dates, and the adaptation note)
  sits at the foot of the sheet, under a rule.

### The margin

The margin's sections, each under a small uppercase label, in order, each left
out when empty:

1. **On this page:** links to the body's top-level section headings (Traits,
   Actions, Legendary Actions; a class's sections), when there are two or more.
2. **Each label's links** ([Detail page](../../docs/site.md#detail-page)
   "Forward refs and back-refs"), under the ruleset's labels:
   - Links to rules (glossary terms, conditions, equipment) as chips linking
     to the rule's section, which [lookup.md](lookup.md) "Rule and entry
     previews" makes open in place; "Rules referenced" for the generic
     references label.
   - Links to entries as rows: name and key line, "Mentions" for the generic
     references label, with its count. The first eight show, then "Show all
     <n>".
3. **Similar <plural>:** up to six entries like this one ("Similar entries").

**Look.** Each label is Alegreya Sans 700 at `0.74rem`, uppercase, tracked
`0.12em`, in the muted ink, over a strong rule; a list's count follows it
("Casts · 5"). On this page is a list of links with a `2px` strong rule on
its start edge, which takes the type's accent on the hovered link. Rule links
are term chips ([Shared components](../../docs/styling.md#shared-components)), and entry links are
entry rows with their key lines. "Show all <n>" is a link button.

**One list per label.** The Homebrew section after Links goes. A label's
links are one list: the page's own source's entries first, then the others.
An entry from a different source than the page's reads in that source's
color (green for official, brown for homebrew), with a second line holding an
"Official" or "Homebrew" tag and the source's name.

### Similar entries

Each type may declare `similar` in the registry:
`{ "match": [paths], "prefer": [paths], "near": path }`. Candidates are the
type's other entries whose `match` facets equal this one's; those whose
`prefer` facets also match come first, then by distance on `near`, then by
name. The build computes the first six per entry. A type without `similar`
lists entries from the same source, by name.

| Type | match | prefer | near |
|---|---|---|---|
| creature | creature type | | CR |
| spell | level | school | |
| item | category | rarity | |
| subclass | class | | |

### The set

A detail page steps through a **set**: the list it was opened from.

- **From a type's list:** its results in their order, under its filters
  ([Gallery](../../docs/site.md#gallery) "Opening an entry").
- **From a source page:** that source's entries of the type, by name.
- **From a detail page in the set**, by previous or next: the same set. The
  set lasts while the reader moves between detail pages; any other page ends
  it.
- **From anywhere else** (search, a margin link, a recent list, a direct
  visit): the type's list under its current filters (the session's saved
  query for the type, else the defaults).

The set is kept in session storage (`ttrpg-library:set`): its keys, the href
of its list or source page, and its label. Every page that isn't a detail page
clears it on load. It needs JavaScript; without it the page has no pager.

**The pager**, beside the breadcrumb: **previous** and **next** buttons, each
with a chevron and the neighbor's name, ellipsized, titled "Previous: <name>"
or "Next: <name>"; a button is left out at either end. Each is a small
bordered button on the sheet, up to `14rem` wide. From `40rem` they sit at the breadcrumb's right; below `40rem`
they take a row of two equal columns filling the width, a lone button keeping
its own column (next on the right).

**The set line**, on its own line under the breadcrumb, wrapping, in Alegreya
Sans at `0.92rem` in the muted ink: a link back to the set, underlined in the
secondary ink, "27 of 45 creatures · SRD 5.2, Dragon" for a list (its active
filters, the first two then "+n") or "2 of 73 creatures in Bardic's
Compendium of Test Fixtures" for a source.

**Outside the set.** When the entry isn't in the type's current filters, the
page has no pager, and the set line reads "Not in your current filters (<the
filters>)" with a **Reset filters** button. Reset clears the type's saved
filters to the defaults; if the entry is still outside (a homebrew entry under
the official-only default), Sources also take the entry's source, so the set
holds it. The page then shows its pager in the new set, the toast says
"Creatures filters reset", and focus moves to the set line's link. The
"Not in your current filters" text is italic, and Reset filters is a small
secondary button.

**Swipe and keys.** On a detail page, a quick horizontal swipe (over 70px,
twice as far as it moves vertically, within 0.7s, not starting in a table
that scrolls sideways) goes to the next entry leftward and the previous
rightward. ← and → do the same, unless focus is in a field or an overlay is
open.

### Breadcrumb

As in [Breadcrumbs](../../docs/site.md#breadcrumbs), with the set as its middle item:
Library › Creatures › Adult Black Dragon from a list, Library › Bardic's
Compendium of Test Fixtures › Creatures › Blindclaw Crayfish from a source.
Every item but the entry is a link.

## Cases

- `creature/adult-black-dragon`: two-column stat block; ability strip with DEX
  and WIS saves marked; margin lists On this page (Traits, Actions, Legendary
  Actions), Rules referenced (Disadvantage, Concentration, Speed), Casts (five
  spells), and Similar creatures (dragons nearest CR 14).
- `item/adamantine-armor`: official band; Similar items lists homebrew armors
  in brown with Homebrew tags.
- `item/cantor-s-chain-mail`: homebrew band naming Bardic's Compendium of Test
  Fixtures, linking to its source page.
- `creature/blindclaw-crayfish` opened from its source page: "2 of 73 creatures
  in Bardic's Compendium of Test Fixtures"; next is the third creature by name.
- `creature/scree-pika` opened from search with the creature list on official
  only: "Not in your current filters (Official)"; Reset filters gives it a set
  with Official and its source.
- `item/arrow-catching-shield` on a phone: previous and next fill the width in
  two equal columns.
- `class/wizard`: its contents and accordion sections stay; On this page lists
  its top-level sections.

## Done when

- Tests cover the set: its choice by where the page was opened, its kept and
  cleared states, the outside case, and Reset filters adding the entry's
  source.
- Tests cover `similar` for each declared type, and the fallback.
- A test checks a label's links list the page's source first and tag the rest.
- Detail pages have one `h1`, and no stat block repeats the name on screen.
- `npm run a11y` passes on the first detail page of each type.

## Out of scope

- Art in the hero: the Images track (#316).
- Export from a detail page: an open question in v2.0.0's Spec
  Considerations issue (#370).
