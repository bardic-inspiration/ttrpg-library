# Rulesets

## Purpose

Everything specific to a ruleset: its schemas, rules tables, derived values,
text tokens, consistency checks, and how its types print. The library's one
ruleset is `dnd-5e-2024`, aligned with SRD 5.2 (CC-BY-4.0); two fixture
rulesets test the generic code ([Fixture rulesets](#fixture-rulesets)). Its content, rules, and
component types are listed in
[`ruleset.json`](../rulesets/dnd-5e-2024/ruleset.json). What every entry
shares is in [content-model.md](content-model.md).

## Behavior

### Inputs and derived values

An entry stores only the values an author chooses. A value the ruleset defines
by fixed formula or table is never stored. The ruleset module computes it at
build time from the stored inputs.

- **No mismatches.** A derived value can't disagree with its inputs, because it
  is never written down.
- **No arithmetic in generation.** Routines write choices (ability scores, CR,
  hit dice, proficiencies), not computed numbers.
- **One place per rule.** A correction to a table or formula is a one-file
  change in the ruleset, and every entry picks it up on the next build.

**Deviations.** An entry that legitimately departs from a formula, such as a
creature with a +1 weapon, records an explicit non-zero `adjust` on that value,
or a `bonus` on a damage roll. The formula stays authoritative, the adjustment
is visible in the diff, and every adjustment is listed as a warning in the job
summary for the reviewer to confirm.

**Authored values stay stored.** Numbers the rules leave to the author are
inputs: a creature's AC, a spell's damage dice, an item's stated spell
save DC.

### The ruleset module

Everything specific to a ruleset lives in one folder, `rulesets/<ruleset>/`, so
adding a ruleset is adding a folder:

| File | Purpose |
|---|---|
| `ruleset.json` | ID, `publisher` ([Source and author](content-model.md#source-and-author)), list of types, the `rules` types ([Rules data](#rules-data)), and the `components` types with their parent types ([Components](content-model.md#components)) |
| `tables.json` | Rules tables (CR to XP and PB, size to hit die, skill to ability, point-buy costs, XP budgets by level) and the enums the schemas share |
| `balance.json` | The library's own balance targets: creature stats by CR, spell damage by level, and item power by rarity, checked against `schemas/balance.schema.json`. The guidelines link it; the generate routine reads it through them |
| `balance.ts` | `balance.json`'s types, and the estimators over it ([Balance](#balance)) |
| `skeletons.json` | Phrase skeletons the create forms' editor inserts at `/`: `id`, `label`, the `types` that offer it, the `fields` (kinds of text field, rules text without it), the `keywords` a search also finds it by, and `text` in the markdown subset with `{slot:<kind>:<label>}` [slots](site/create.md#slots), checked against `schemas/skeletons.schema.json` |
| `hints.ts` | `spellHints(stats)` and `itemHints(stats)`: the damage dice, area, save, riders, bonus, and extra damage read from a spell's or item's prose (plain dice or a `{dmg:...}` token), which feed `estimateSpellLevel` and `estimateRarity`. The calibration rows and the create page both read them |
| `calibrate.ts` | `calibrate(type, entries, rules)`: for creature, spell, and item, a row of numbers per library entry (a spell's and an item's carry the hints `hints.ts` reads from their prose) and, for creatures, a profile per creature type of 3 or more creatures and the armor `armorRows` and weapons `weaponRows` list. The index build writes them to `data/<ruleset>/calibration/<type>.json`; a ruleset without `calibrate` writes none |
| `phrases.json` | The phrase book: the fixed sentences templates fill, the display name of each enum value, and irregular plurals and articles ([Wording](site.md#wording)) |
| `derive.ts` | Pure functions, one per type, computing derived values from `stats` (equipment's in `equipment.ts`, classes' in `classes.ts`, characters' in `characters.ts`) |
| `armor.ts` | `armorAc(stats, rows)`: the AC a creature's armor and shield make, which the create page offers; nothing is derived from it |
| `tokens.ts` | Text tokens that render derived values inside prose |
| `checks.ts` | Consistency checks a schema can't express (equipment's and classes' beside their derivations) |
| `refs.ts` | `refLabels(type, path)`: how detail pages name a ref from each end |
| `index.ts` | Exports the module, meeting the `RulesetModule` contract in `rulesets/module.ts` |
| `types.ts` | TypeScript shapes of `stats` and derived values, mirroring the schemas |
| `schemas/` | `common.schema.json` and one `<type>.schema.json` per type |
| `guidelines/<type>.md` | Generation guidance ([generation.md](generation.md#guidelines)) |
| `srd-manifest.json` | Every SRD entry of the ruleset ([content-model.md](content-model.md#srd-manifest-and-coverage)) |
| `rules/` | The ruleset's primitives, groups, and rules pages ([Rules data](#rules-data)) |

`publisher` names who publishes the ruleset: `dnd-5e-2024` is published by
Wizards of the Coast. The validator fails a ruleset without one.

The validator, the index builder, the site templates, and the exporters all
import this module, so each derived value is computed in exactly one place. The
validator loads a ruleset by folder name, so an entry whose `ruleset` has no
folder or registry entry fails as unknown. A type with no formulas derives `{}`.
`derive` and `check` also receive the ruleset's rules data, for values and
checks that read it: equipment's category comes from its group, and an
item's base item is checked against the equipment groups. An optional
`checkLinks` runs once every ref resolves, with a lookup of each target's type
and stats, a lookup of an entry's key by its type and exact name in the
same ruleset, and the entry's own key, for checks that read another entry: a
background's feat must be an origin feat, and a map's parents never lead back
to it. `check` also receives whether the entry is official content,
for a rule that depends on it. An optional `deriveLinked` computes values that read
other entries, given the entry's key and its ruleset's linked library
(`LinkedLibrary` in `rulesets/module.ts`): every entry and component, each
with its `author` so it can tell official content (`isOfficial`), a lookup
that resolves any ref to its entry, component, or primitive, and the rules
data. The build makes it once per ruleset, before deriving, and the site
merges the values into the entry's derived values. A derivation reads the
entries its refs name, as a character reads its classes and species
([Characters](rulesets/dnd-5e-2024.md#characters)), or the entries that name it, as a class's spell
list is the spells that name it ([Classes](rulesets/dnd-5e-2024.md#classes)). An optional `renderTokens` renders the
ruleset's text tokens in one text of an entry, from the entry's derived
values ([Text tokens](#text-tokens)). An optional `shownRefs` names the
entries an entry's page shows from other entries, beyond an arrangement's
cards and thumbnails, as a character's page shows its class's progression
and its feats as cards; the site loads them onto the entry (`shown`) for its
template.

`dnd-5e-2024` ref labels: spell lists (a creature's `spellcasting`, an
item's `spells[].spell`) are "Casts" / "Cast by"; a background's `feat` is
"Grants" / "Granted by", its `tool` "Tool proficiency" / "Backgrounds", and
its equipment "Starting equipment" / "Starting equipment of", as a class's
is; a class's `spells` are "Spells" / "Classes", and a spell's `classes`
"Classes" / "Spells"; a subclass's `class` is
"Subclass of" / "Subclasses"; creature `gear` is "Gear" /
"Carried by"; a creature's condition immunities are "Immune to" / "Immune
creatures"; an item's `baseItem` is "Base item" / "Base of"; a weapon's
`properties` and `mastery` are "Properties" / "Weapons" and "Mastery" /
"Weapons"; a map's `within` is "Within" / "Child maps"; an encounter's
parts, a `{ref:…}` token in them included, are "Includes" / "Appears in",
and its `setIn` "Set in" / "Set here"; a module's contained arrangements
are "Contains" / "Part of", and its parts' other refs "Includes" / "Appears
in"; envelope `requires` is "Requires" / "Required by"; a variant rule's
`affects` is "Affects" / "Affected by", and its `sections[].entries` is
"Includes" / "Appears in"; any other field, including a `{ref:…}` token in text, is
"References" / "Referenced by". These are the ruleset's generic labels
(`generic` in `RefLabels`): a target listed under a specific label isn't
listed again under them, so Acid Arrow lists the dragons that cast it, and
name it in their text, once, under "Cast by" (`groupRefs` in
`site/src/lib/entries/ref-groups.ts`).

### Balance

`balance.ts` holds pure estimators over `balance.json`. They suggest, and nothing
in validation depends on them:

- `creatureDpr` is the damage of a routine round: the Multiattack as its text
  counts it, or the best action; plus the best bonus action and the best
  legendary action. Recharge and limited-use actions and conditional riders are
  left out.
- `estimateCr` places HP and damage per round among the rows' low ends, shifts
  each by AC or by the attack bonus or save DC, and averages the two to a
  challenge rating. Its `flags` name the columns that disagree, only when the
  composite is more than one step from the chosen CR.
- `estimateSpellLevel` finds the level whose damage target is nearest the dice
  written, adding a level for each rider and weighing repeating damage up.
- `estimateRarity` takes the highest rarity any stated number reaches (charges,
  spell levels, save DCs, and bonuses: the Rules data's flat bonus, or else the text's, read from `armorBonus` on
  armor other than a shield). An item with none gets the middle row,
  marked `fallback`.

`tests/rulesets/dnd-5e-2024/balance-corpus.test.ts` runs them over the SRD
entries at fixed thresholds.

### Rules data

A ruleset splits into rules, its definitions, and content, the authorable
library. A **rules type** is listed in `ruleset.json` under `rules`, separate
from `types`, with whether it takes extensions:
`"rules": [{ "type": "condition", "extensions": true }]`.

- **Primitives** are the SRD's rules, kept with the ruleset: one file per
  primitive at `rules/<type>/<id>.json`, holding `type`, `id`, `name`, and
  `stats` (`schemas/primitive.schema.json`). The path must match, and a
  primitive has no `summary`, `meta`, `description`, or `image`: it
  is an SRD rule, reproduced faithfully ([SRD and custom entries](content-model.md#srd-and-custom-entries)).
- **Extensions** are custom rules: ordinary entries under
  `content/<ruleset>/<type>/`, whose `stats` validate against the same type
  schema as a primitive's. Only a type that takes extensions may have them,
  it needs a registry entry for their cards, and an extension is always
  homebrew, so an extension whose `author` is `"publisher"` is an error.
- **One key space per type.** A key (`<type>/<id>`) is unique across a
  type's primitives, groups, and extensions, and so is a name, ignoring case.
- **Validated like entries:** the type schema, the markdown subset, refs and
  `{ref:…}` tokens, the blocklist, and placeholders; the ruleset's checks run
  with their warnings skipped, as for an SRD entry. A primitive's and a
  group's links count for back-references. Every registered ruleset's rules
  data is validated, whether or not an entry uses it.
- **Link targets.** A primitive or group is linked like an entry, by a ref
  object or a `{ref:…}` token, and the link renders as its name, linked to
  its anchor on its rules page ([References](content-model.md#references)).
- **Links stay inside what ships.** Rules data links only to rules data and
  official entries, and extension data links only to rules data, official
  entries, and entries that share its `source`. A link to anything else is an
  error, since the ruleset would depend on content it doesn't ship; a mention
  of such an entry stays plain text. A page's links must resolve.

The SRD manifest lists every primitive and group, so `npm run srd-coverage`
proves the rules data complete ([SRD manifest and coverage](content-model.md#srd-manifest-and-coverage)).

`lib/rules.ts` places rules data on pages and is shared by the validator
(`scripts/validate/rules.ts`) and the site (`site/src/lib/rules/data.ts`).

### Rules groups

A rules type may group its primitives in `rules/<type>-groups.json`
(`schemas/rules-groups.schema.json`): a list, in page order, of groups with
an `id`, a `name`, and optionally a `qualifier` (a short form), a `noun` (a
category's singular noun), a `parent`, a `heading` (its heading on its page
when that reads shorter than its name under its parent: "Melee" under Simple
Weapons), a `note` printed in parentheses after the heading, `text`, prose
that opens the group's section, and `sortBy`,
paths into each member's stats and derived values that order its members
(by name otherwise). A group's key is `<type>/<id>`, a link target
like a primitive's.

- A group with no `parent` is a category. Parents must exist and never loop.
- A primitive or extension of a grouped type names its **leaf group**, one
  with no groups in it, in `stats.group`, and belongs to that group and every
  ancestor.
- A **union** group lists other groups in `union` and has no members or
  groups of its own. Its members are theirs. It names a group of groups, for
  filters and for an item's base ("Any Melee Weapon"), and has no section on
  its page: a link to it lands on its `parent`'s section. It may have a
  `parent`, which places it in that tree.
- Groups are closed: extensions add members, not groups.

### Rules pages

`rules/pages.json` (`schemas/rules-pages.schema.json`) lists the ruleset's
rules pages in order. Each has an `id`, its URL segment, a `title`, an optional
`layout` (`"sections"` default, or `"list"` for a selectable list with preview),
and `blocks` in order:

| Block | Shows |
|---|---|
| `{ "kind": "prose", "title", "text", "sections", "display" }` | SRD chapter text that isn't a primitive, transcribed faithfully, with nested sections; text that opens a page has no title |
| `{ "kind": "primitives", "type", "title", "text", "crossList", "view" }` | Every primitive of a type that has no groups, by name; with `crossList`, other rules types' primitives sit among them as "Name [Type]", linked to their own page, without being placed here; a `title` and `text` head the list |
| `{ "kind": "group", "group": "<type>/<id>", "view" }` | A group's tree: its section, then its members (a leaf) or the groups nested in it; a union group has no section |

`view` is `"sections"` (default) or `"table"`: with `"table"`, a block's members
read as one table, a row each, rather than a section each. A group block's
`"combined"` reads every leaf group in the tree as one table, a delineator
row naming each group. A page with
`layout: "list"` shows its primitives block as a selectable list; the block's
`rail: "alpha"` adds an A–Z rail. A group block's `"list"` view (list-layout
pages only) shows the group's members as that list: the Weapons page lists its
weapons so.

A prose section's `display` is `"collapsible"` (closed under its title),
`"timeline"` (its nested sections on a timeline of dots), or `"steps"` (on a
timeline of numbered steps). A markdown bullet list in a rules page's text
reads as a throughline list, so the lead-in terms of a list ("***Category.***
…") are list items.

Every primitive and group appears on exactly one page, and the validator
names any that appear on none or on several.

### Text tokens

A text token shows a derived value inside prose, so the number is never
written down. Each ruleset defines its own: its module's `renderTokens`
replaces the tokens in one text of an entry of a given type from the entry's
derived values, leaving `{ref:…}` alone, and throws on a bad token. Its
`check` reports bad tokens, so validation catches them before a build. A
ruleset with no tokens leaves `renderTokens` out, and its text shows as
written. The generic template renders every text in an entry's `stats`
through it ([Templates](site/templates.md#templates)); a ruleset's own templates call
its tokens where they place its prose.

`dnd-5e-2024`'s tokens are in `tokens.ts`, for creatures only.
Creature prose (`text`, `onHit`, `onFailure`, `onSuccess`, `onFailureOrSuccess`,
`spellcasting.note`, `legendaryActions.intro`) may show a derived value only
through a token. `tokens.ts` renders tokens from the same derivations as the
stat block.

| Token | Renders | Example |
|---|---|---|
| `{mod:<ability>}` | Ability modifier | `+2` |
| `{pb}` | Proficiency bonus | `+2` |
| `{atk:<ability>[:<adjust>]}` | PB + modifier (+ adjust) | `+4` |
| `{dc:<ability>[:<adjust>]}` | 8 + PB + modifier (+ adjust) | `DC 12` |
| `{dc=<n>}` | An authored DC, as written | `DC 5` |
| `{dmg:<dice>[+<ability>][:<type>]}` | Average, dice, and type | `7 (2d6) Fire damage` |

- An unknown token, ability, or damage type is a validation error.
- A literal number that looks derived in creature prose is an error, and the
  message names the token to use. The patterns caught are `DC <n>`,
  `+<n> to hit`, and `<n> (<dice>)`.
- A DC the rules leave to the author, such as an ability check's ("a
  {dc=12} Strength (Athletics) check") or a base in a formula ("({dc=5} plus
  the damage taken)"), uses `{dc=<n>}`, which marks the number as authored so
  the literal check stays strict. A save DC from one of the creature's
  abilities always uses `{dc:<ability>}`. An authored DC for a saving throw
  that equals one of those is listed as a warning for the reviewer.
- `{ref:…}` is not a ruleset token; the token parser leaves it alone
  ([content-model.md](content-model.md#references)).
- Spell and item text is exempt, because its numbers are authored. A
  custom item's text must still not restate `saveDc` or `attackBonus`, since
  the template renders them (warning). An SRD item's text is verbatim and may.

### Fixture rulesets

Two original rulesets in `tests/fixtures/originals/` test the ruleset-generic
code against rulesets that share nothing with `dnd-5e-2024`. Each is a full
ruleset module, with rules primitives and a rules page, and a small library
of official and homebrew content. They aren't in `config/types.json`, so
they're never on the library's site. The folder is a library root of its own,
laid out as the repo is, so it has a site of its own, built and served apart
([Library root](site.md#library-root)). Its registry is its own
`config/types.json`, and every type uses the generic template.

```
tests/fixtures/originals/
  config/types.json          the fixtures' registry
  config/                    the other config files the site imports
  rulesets/<ruleset>/        ruleset.json, tables.json, phrases.json, types.ts, index.ts, schemas/, rules/
  content/<ruleset>/<type>/  entries
```

- **Starships & Galaxies** (`starships-and-galaxies`): a crew runs a ship's
  stations, and travel is a run of d100 checks. A check's target is the crew
  member's skill plus the ship system's rating (each 0 to 10), times 5, plus
  the hazard's difficulty (0 to -30); a roll at or under it succeeds, and a
  failure costs the hazard's damage in d10s of hull. Its primitives are the
  five `station`s, each running one ship system.
  - `creature`: a crew member's skill at each station and upkeep. Derived: the
    stations it's best at.
  - `ship`: a size and a rating per system. Derived from the size: crew and
    hull. Checks: the ratings fit the size's system points.
  - `item`: an upgrade that raises a system, or a trade good. Derived: resale
    value, half the value rounded down to 10 credits.
  - `celestial-body`: a star, planet, moon, or asteroid field, with what it
    orbits, its services (trade, refuel, discovery), and its hazards, each
    environmental (testing a station) or a hostile ship. Derived: whether a
    ship can dock, the worst hazard, and the span of damage its hazards
    deal (a span facet, [Type registry](site.md#type-registry)). Checks: a star has no services or
    orbit, anything else orbits, and a moon orbits a planet, anything else a
    star (a link check).
- **Elementals** (`elementals`): a card game whose colors are fire, water,
  earth, and wind. A card costs chips of one or two colors, drawn from a
  shared pool, and its colors set its element: one of the four, or the blend
  of two. Water beats fire, fire beats wind, wind beats earth, and earth beats
  water; a blend beats what either part beats. Key numbers are powers of 4:
  64 life, a 64-card deck, a hand of 4, 16 chips per color. Its primitives
  are the ten `element`s, the blends naming their two parts.
  - `creature`, `invocation` (a one-time effect), and `ward` (a lasting one,
    with optional upkeep). Derived for each: its element, read from the rules
    data, its total cost, and the base elements it beats and is beaten by.
    Text token: `{cost}`, the card's total cost, in its `text`.
    Checks: some element blends its colors, and a card's text uses no other
    token. A creature's power and toughness
    go in steps of 4, and their sum over 8 per chip is a warning.

Tests run in two places:

- `tests/site/originals.test.ts`, part of `npm test`, runs the generic behavior
  against both: validation, rules placement, the index build, the gallery's
  filters and sorts, and loading and rendering every entry and rules page.
- `tests/originals/`, the rulesets' own derived values, checks, and ref
  labels, runs only in `npm run test:originals`, so work on `dnd-5e-2024`
  never runs it. CI runs it in the `originals` job on a dev PR that changes
  the fixtures or these tests
  ([CI checks](workflow.md#ci-checks)).

`tests/originals/fixture.ts` validates, indexes, and loads the fixtures, or a
temporary copy with a file changed to break one thing.

## Where the rules live

How each `dnd-5e-2024` type derives and prints is in
[rulesets/dnd-5e-2024.md](rulesets/dnd-5e-2024.md).

- `rulesets/module.ts`: the contract every ruleset module meets.
- `rulesets/dnd-5e-2024/`: the files in the table above.
- `site/src/rulesets/dnd-5e-2024/lib/creature.ts`, `spell.ts`, `item.ts`, `stat-block.ts`:
  how each type's lines are worded.
- `tests/fixtures/library/valid/dnd-5e-2024/`: example entries, including the
  Cinder Hound, Frost Lance, and Wand of Frost Lances, with their rendered
  numbers checked in `tests/rulesets/dnd-5e-2024/`.
- `tests/fixtures/originals/`: the fixture rulesets
  ([Fixture rulesets](#fixture-rulesets)).

## Extending

| To add or change | Touch |
|---|---|
| A content type | In `rulesets/<ruleset>/`: a schema, its sentences and vocabulary in `phrases.json`, a `derive` function if it has formulas, checks if needed, a guideline, and the type in `ruleset.json`. Plus a registry entry and the request form's dropdown; a template only if the generic layout doesn't fit (a config in `site/src/rulesets/dnd-5e-2024/lib/stat-block-configs.ts`, [Templates](site/templates.md#templates)) |
| A component type | In `rulesets/<ruleset>/`: a schema, the type under `components` in `ruleset.json` with its parent types, and a typed ref to it in each parent's schema ([Components](content-model.md#components)) |
| A rules type | In `rulesets/<ruleset>/`: a schema, the type under `rules` in `ruleset.json`, its primitives under `rules/<type>/`, groups if it has them, and its place in `rules/pages.json`. A type that takes extensions also gets a registry entry and a guideline |
| A ruleset | A new `rulesets/<ruleset>/` folder, registry entries (its display `label` among them), an attribution statement, and a licensing review ([licensing.md](licensing.md#new-rulesets)) |
| A rules formula or table | `tables.json` or `derive.ts`; every entry picks it up on the next build |
