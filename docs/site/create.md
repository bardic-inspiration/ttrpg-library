# Create page

The create page opens an entry in a form, shows its stat block as the detail page does, and checks it with the
validator's own rules. Nothing runs on a server: a draft is an entry file in the browser's storage, and Download and Copy
JSON hand the author the file. It is built for the types whose registry entry has a [`form`](../site.md#type-registry): condition, creature, feat, spell,
item, background, equipment, species, subclass, and class, at `<ruleset>/create/<type>/`.

## Entry points

Both links render only for a type whose registry entry has a `form`, and `createPath` (`lib/gallery/library-url.ts`) builds them:

- a type's page: a primary **Create** button at the end of the toolbar, linking to `<ruleset>/create/<type>/`;
- a detail page: **Make a copy** in the entry's actions ([Detail page](detail.md#detail-page)), linking to `<ruleset>/create/<type>/?from=<id>`.

## The create page

`site/src/pages/[ruleset]/create/[type].astro` builds one page per such type and mounts
`components/create/CreatePage.tsx`, which is a hero over a [page form](#page-forms):

- **Hero** (a `tool` [PageHero](components.md#component-reference)): "Create", with the draft's name once it has one; "New" and the type's name; in its corner Undo, Redo, Save, and a More [menu](components.md#component-reference) holding Download, Copy JSON, Parts (when the module takes parts), Rescale on a creature ([Tools](#tools)), Fork and Compare ([Fork and compare](#fork-and-compare)), Start from on a new creature ([Archetype starts](#archetype-starts)), and Drafts, which opens a dialog listing the saved drafts; and across its foot the problems count (opens a dialog with the entry's JSON and its problems, each a button that closes it and leads to the problem's control) and, on one line that scrolls, a link to the control of each of the first five fields with one.
- **On a phone** the buttons and the count leave the hero for a row of their own, which stays under the top bar as the page scrolls; what the page scrolls to clears it. Where the row is too narrow for both, the count takes a second row.
- **Where to start**: under a blank creature's hero, until the first edit, a line opens [Start from](#archetype-starts).
- **Sheet and margin**: the **sheet** (the entry's page, edited in place) beside the **margin** (Problems, Entry, Rules data, Nearest). On a phone (820px and below), the margin follows the sheet and an open editor card rises as a bottom [Dialog](components.md#component-reference).

Ctrl/Cmd+Z and Shift+Z step through the last 50 states of the draft, as the header's Undo and Redo do
(`lib/create/history.ts`); edits within a moment of each other are one step. Inside a text field the key is the field's own.

The page loads its own data, so no other page pays for it: the form module, the ruleset module, `data/<ruleset>/lookups.json`
(rules names the stat block reads), `data/<ruleset>/check.json`, `library.json` (for names), and the build outputs a page module's
`data` names, such as the class form's `data/<ruleset>/spell-rows.json`.

`?from=<id>` fetches `data/<ruleset>/<type>/<id>.json` and opens it as a new draft: the id gets a `-copy` suffix (until its first Save, [Saving](#saving)), the name is
unchanged, and `meta.source` becomes `{ "kind": "user" }`. The copy keeps the original's `source` (an SRD entry's "SRD 5.2")
until its draft differs from the one the original opens as; then the `source` is dropped, as on a blank draft. A page module's
`copy` can change the draft a copy opens as (a class copy's spells, [The class form](#the-class-form)); that draft is the one the
copy's `source` is compared with. `?draft=<key>` opens a saved draft. With neither, the page is blank.

## Form modules

A form module is the default export of `site/src/rulesets/<ruleset>/forms/<name>.ts`, where `<name>` is the registry's `form` key; the create page loads that file alone, and the folder's `index.ts` collects every module by key for the tests and scripts. It holds two pure functions, `toDraft(entry)` and `toEntry(draft, meta)`, and the page form: `layout: 'page'`; `Sheet` (taking `PageProps`: `FormProps` plus `focus(path)`, the currently `open` card path, and `linked`); optional `marginPanels` (the form's own titled panels in the margin, such as an item's Rules data and Stat blocks); optional `entryFields` (the module's own fields in the Entry panel) and `descriptionOnSheet` (the sheet edits the description, so the margin doesn't); optional `controlOf(message)` (returning the control path a problem's message concerns); optional `target(entry)` (the paths of the stat block's lines, which [Compare](#fork-and-compare) marks); optional `own(draft)` (the names the draft gives its own parts, which a rules-data field offers: a class's option lists and columns); optional `links(draft)` (the `<type>/<id>` keys of library entries the draft reads, such as a subclass's class: the page loads each from its raw data file, with its `<id>.components.json` when its type owns components (`lib/create/linked.ts`), and hands them to the sheet as `linked`); optional `data` (file names of build outputs under `data/<ruleset>/` the page loads for this form alone, handed to the sheet as `PageProps.data` by file name); optional `copy(draft, original, data)` (the draft a copy opens as); and optional `takesParts`. `PageProps` also carries `id`, the id a save writes. A parent module's `componentAt(open, components, entry)` returns the component whose card is open, for Copy JSON.

A module may give `blank()`, a new entry's draft when it is more than empty stats, and a parent type gives `components`, one spec
per component type it owns (`toDraft` and `toEntries` for that type's drafts in `draft.components`).

A draft holds the fields a form edits and carries every other content field of the entry through unchanged, so a form never drops a value it doesn't yet edit.

What every form does the same way is in `forms/envelope.ts`: `entryDraft` and `draftEntry` read and write an entry's own fields around
the stats, `partDrafts` and `partEntries` a component's, and `envelopeControl` is where each `controlOf` finds those fields. A form
copies its stats by name (`pick` and `each`, `lib/create/pick.ts`) from property lists it keeps and exports as `*_FIELDS`, and a test
compares every list with its schema.

## Page forms

Page-layout primitives live in `site/src/components/create/page/` and are demonstrated in `/styleguide/` under **Page forms**. They take
their colours, spacing, and type from tokens (`--create-*` in `tokens/components.css`); `--create-accent` is the type's category colour,
read from the page form's `data-type`, and marks the sheet's rule, the chips, an open line, and a value's underline.

**Where a value is edited.** A value that takes one or two controls is edited where it prints: a material, an area, a weapon's
damage. A list, or a part with several fields, prints as a line that opens a card, and the card is a popover, so opening one
never moves the page. A value an entry may leave out is a faint add where it would print, and has an × once it's there; one it must have, such as a size's height, is a prompt in the type's color while it's missing ("Choose a height…"); a dash stands for none only in Speed, Senses, and daily uses. A list whose order prints has ↑ and ↓.

**The ruleset's lists and words.** A picker's choices are read from the ruleset: the phrase book's vocabularies (`valuesOf` and
`optionsOf` in `lib/wording.ts`), the CR table, and the weapon rules' entries; a form keeps a list of its own only where the words
or the order are its own. A line the detail page also words, such as starting equipment or an item's spell, is worded by the page's
own composer.

Links, values, and plain text are told apart on every sheet. A link looks as it does on the entry's page. A value to edit, in the sheet or marked in a text, has the value underline (`--create-value-underline`, in `--create-accent`); a [problem's](#problems) is solid. A line that opens a card shows its edge on hover and focus, and at rest too on a touch screen (`--create-line-rest-edge`).

- **`PageForm`** (`PageForm.tsx`): renders the sheet (the shared `Sheet`, with its rule in the type's accent) and the `Margin`, owns the single open editor card, and routes `focus(path)` (including margin problem links via `controlOf`, falling back to the sheet's top when no control matches). When a card closes, focus goes back to the line it opened from, on a phone too, also when a ghost add, a move, or a problem link opened it; a card closed by a press outside it leaves focus where the press put it.
- **Focus after an add or a remove** (`shared/focus.ts`): an add puts the cursor in the first box of what it added, its card's where it
  opens one, with a text box's words selected; so does pressing a line that prints only what's missing (`empty`, such as "Choose a tool").
  It looks only in the add's card and its part of the form (the sheet, or its margin panel), so an add that draws no box leaves
  focus on what it added, never on a control the edit enabled elsewhere, such as Undo.
  A remove moves focus to the item that took its place, else the one before, else the list's add or whatever stands around the list.
- **`Field`, `Fields`, `Row`, `RemoveButton`, `Optional`** (`Field.tsx`): what every card is laid out with. `Fields` lines up labels beside their controls, with a `stacked` field (prose, a list) across both; a label is printed for the eye alone, and the control inside carries the name; `Row` is one item of a list, its controls and × lined up with the rows around it (`.page-rows`); `RemoveButton` is the one × that takes out a row, a part, or a value; `Optional` is a value an entry may leave out, `stacked` for prose; `MoveButtons` is ↑ and ↓.
- **`useKept`** (`useKept.ts`): what a part held before it was turned off (a class's cantrips, a spell's material and its cost, who may attune), given back when it's turned on again. Held while the sheet is open.
- **`EditText`** (`EditText.tsx`): inline printed text with the value underline, as wide as its text (`wrap` lets a long line wrap, still as one line of text); with `prose`, mounts `RulesField` (the shared rules-text editor) under its label, or with `hideLabel` where a heading already names it; with `links`, for a one-line text that can hold a link (a casting trigger, a starting equipment line), mounts it as a [`line` field](#the-editor-in-the-forms). With `name`, for an entry's own name, it says under the box when the name is an SRD name or on the blocklist. `EditList` is a printed list typed as one comma-separated line. A text an entry may leave out (an action's notes and outcomes, a spellcasting note, a tool's Craft) is a `RemovableText` or `OptionalText`: however empty it gets, its box stays until its × takes it out, and an empty one isn't in the entry.
- **`SuggestText`** (`SuggestText.tsx`): printed text with its usual wordings to pick from, such as who may attune, a weapon's ammunition, or a language; anything else can be typed.
- **`Scrub`** (`Scrub.tsx`): scrubbable number or stepped list (`steps`) printed in the sheet's text. It drags up and down as the [Number field](components.md#component-reference) does, by the same gesture (`shared/use-scrub.ts`), steps with ArrowUp/ArrowDown (Shift for 10), on the number or in its open box, and takes a typed value once pressed, held to its limits and rounded to its step unless it is marked `decimal`, for a value that takes a fraction. Escape closes only the box, and it, or leaving the box empty, gives back the number it had. A slot form's numbers are `Scrub`s too.
- **`DiceField`** (`DiceField.tsx`): a roll as how many dice, which die (`DiePick`, the dice drawn to choose from), and (with `bonus`) what's added; a whole roll can be typed into its first box. Its boxes answer the same keys as `Scrub`, and hold at most 99 dice and 999 as a flat number or an addition; Escape in an unchanged box is for the card around it. With `flat`, a plain number is one of its dice, for a value that may be either (an item's charges, a weapon's damage).
- **`RangeField`** (`RangeField.tsx`): a least and a most as one control, "1 to 3". The most is stored only when it's above the least.
- **`ToggleChip`, `CycleChip`, `ChipSet`** (`Chips.tsx`): built on the shared `Chip`, filled in the type's accent while on (`AbilityJoin` prints two or more picks as "Strength or Wisdom", its "or" a choice of "or" and "and"); `ToggleChip` uses `aria-pressed`, `CycleChip` steps through two or three values (a longer list is a `ListPick`) and announces its new value in a polite status region, and `ChipSet` is a toggle per option, its picks kept in the options' order, with an optional `max` and a box for a value they don't list. Every set of on-and-off chips is one; `AbilityChips` is the six abilities as one, each cut short on its chip, with an optional `join` label.
- **`ListPick`** (`ListPick.tsx`): printed vocabulary selector, as wide as the choice in force, optionally under headings; a value the list doesn't hold stays a choice under its own text.
- **`RefPick`** (`RefPick.tsx`): a library ref (`<type>/<id>`) picked by typing its name in a [Combobox](components.md#component-reference), optionally under headings (a background's origin feats first, a tool pick's tools); a ref the library doesn't hold stays the choice under its own text, and `onText` takes a name the library doesn't hold where an entry may give one. The sheets' records are the library's entries and the rules data's primitives and groups it has no entry for, such as the SRD's equipment (`pickRecords`).
- **`RefSearch`** (`RefSearch.tsx`): the **From Library** search that adds an entry to a list by name (a leading `@` is ignored). It can offer a short set to choose from before anything is typed, such as the tools or a spell level's spells. Where the list takes plain text, what was typed can be added as text when the library has nothing by that name.
- **`RefList`** (`RefList.tsx`): every list of links but a class's spell list by level, a spell's classes, and short fixed sets as chips. A row each: its link as a `RefPick`, changed in place with its note and count kept, or a name in plain words where the list takes one; then, as the list asks, a count, one more control (a spell's casts per day), and a note, and under a `RefSearch` that adds one.
- **`EditableLine` and `EditorCard`** (`EditableLine.tsx`): clicking or pressing Enter on a line opens its card beside it, as a [Floating](components.md#component-reference) popover that never moves the sheet (or in a bottom `Dialog` on a phone); only one card is open at a time. Done or Escape closes it, and so does a press outside it, which leaves focus where the reader pressed. A line off the screen is scrolled to as its card opens. The line wraps as the sheet's text does, with an outline on hover and the accent while its card is open. Its button lies under its text, so the refs it prints are links, each opening in a new tab. With `inline`, a line inside running text (a type line) reads inline, as its own button, and prints no links.
- **`EntryList`** (`EntryList.tsx`): repeating `EditableLine` items with earlier/later reorder and remove actions inside the card (and any the caller adds), plus a `GhostAdd` button when it's given `create`. Every card's Remove is a `RemoveFromCard` (`EditableLine.tsx`), which closes the card and keeps focus by where the line was. With `layout="inline"`, for a list that is itself inside a card, an item opens in place under its line, one at a time, so no second card hides the first: its line or Escape closes it, and moving or removing one leaves the card open.
- **`GhostAdd`** (`GhostAdd.tsx`): faint `+ Part` button that adds an optional part, can open its editor card, and puts the cursor in what it added.
- **`Margin`** (`Margin.tsx`): four panels — Problems (each a button linking to its control, in a box of one height that scrolls, so the page never moves as they come and go), Entry (summary, author, description), Rules data (or the module's `marginPanels`), and Nearest.
- **`StatBlocksPanel`** (`StatBlocksPanel.tsx`): the margin's Stat blocks panel of the spell and item forms: each embedded stat block a line that opens [its editor](#the-stat-block-editor).
- **`RulesDataEditor`** (`RulesDataEditor.tsx`): row editor for `Modifiers`, `Grants`, and `training` values of `common.schema.json`. What each modifier and grant kind holds is one table (`rules-fields.ts`), which the editor renders from and a test compares with the schema. Changing a row's kind keeps only the fields that mean the same in both. In the margin (`lines`) each row is a printed line (`rules-line.ts`) with a card of its own; inside a card its fields show in place.
- **`StartingEquipmentCard`** (`StartingEquipmentCard.tsx`): one lettered starting-equipment option (A, B…) as a line whose card edits its items (a `RefList` of equipment refs with count and note, or text items) and its gold; the background and class forms share it.
- **`FeatureList`** (`FeatureList.tsx`): a class's or a subclass's features as an `EntryList` in level order, with the levels a feature may
  be gained at and any more adds as props.
- **`FeatureCard`** (`FeatureCard.tsx`): the editor card's fields for one class feature: its name, its `levels` (each a level `Scrub`, kept ascending and to the `allowed` levels when given, with an optional note), its `text`, and its `modifiers` and `grants`. Its `PartRules`, the modifiers and grants, serves a species trait's card too.
- **`ArmorField`, `WeaponFields`** (`TrainingFields.tsx`): armor and weapon training as chips, so a group is there once, with the weapon
  properties each chosen weapon group may be held to. The class sheet's cards and `RulesDataEditor`'s `training` use them.
- **`OptionCard`** (`OptionCard.tsx`): the editor card's fields for one class option: its name, `prerequisite`, `cost` (`OptionCostField`: a number of what one of the class table's columns counts, or of anything typed), `text`, and `repeatable`, an `Optional`.
- **`LevelTrack`** (`LevelTrack.tsx`): a class's 20-level track in the level-badge cells' tints; a cell holding a feature opens that feature's card, and a cell marked `stray` holds a feature at a level the track doesn't give one. A cell with `pressed` is a toggle (`aria-pressed`), and one with `marked` carries a dot. Where the track is wider than its box, it fades at each edge with more levels past it, and it opens with `openAt`, the next level without a feature, in view.

### What a value is stored as

A value is an object, with a control that opens it again, when something depends on it, it changes with the entry, or the author will want
its control back: a roll, a DC, an attack bonus, a modifier, an area, a condition. In a creature's prose the first four are tokens.
Elsewhere they are words, and only a roll opens its form again. An area is words with its shape linked, which open their form in any
prose, and a condition is a link. An ability, a skill, a damage type, a size, a duration, a distance, or a count in text
is a word once it's picked. A whole attack, a breath, and an item's charges are never written as text: each has its own fields.

### Controls kept apart

Some controls look alike and do different jobs, so each stays its own:

| What | Why |
|---|---|
| A creature's recharge and an item's | One is a d6 range or a rest, the other an amount and a time. They share a label and the order they read in |
| The two cost fields, `CostField` and `OptionCostField` | One is a price in coins, the other a count of what a class spends |
| An item's modifiers and the Rules data editor | Two shapes in the schema |
| `RefSearch` and the shared `Combobox` | One adds an entry to a list, the other holds a field's one value |

In the sheet's tables (a class's table, its spell list), a value typed into a cell is narrow and centred, and a wide table scrolls in its
own box with its first column kept in view. No form module under `site/src/rulesets/*/forms/` imports `RepeatList`
(`tests/site/create/page-form-imports.test.ts`).

## The condition form

`forms/condition.ts` holds the model and `forms/condition-sheet.tsx` the sheet, in the page layout (`layout: 'page'`). As with the other models,
the draft's `stats` copy each property of `condition.schema.json` by name (`CONDITION_FIELDS`, `CONDITION_EFFECT_FIELDS`), so a property the model
doesn't list is lost and the round-trip test over every library condition says so. A blank draft starts with one empty effect. The sheet renders
the condition detail template's parts in editing mode: the heading as `EditText`, the opening sentence from `conditionIntro`, and `effects` as an
`EntryList` whose card edits each effect's name (no final period) and rules text. `summary`, `description`, and author live in the margin's Entry
panel, and `controlOf` routes each schema problem to its control.

## The feat form

`forms/feat.ts` holds the model and `forms/feat-sheet.tsx` the sheet and margin panel, in the page layout (`layout: 'page'`). The draft's `stats`
copy each property of `feat.schema.json` by name (`FEAT_FIELDS`, `FEAT_BENEFIT_FIELDS`, `FEAT_REQUIRES_FIELDS`), so a property the model doesn't
list is lost and the round-trip test over every library feat says so. A blank draft starts as a general feat with empty body text. The sheet edits
`category` as a `ListPick` on the type line beside the prerequisite, which prints as the page prints it (`level`, then the `prerequisite` text) and
opens one card: `level`, the ability scores (`requires`: chips, "or" or "and", and the score), and the printed text. The text follows
`requires` until the author writes their own. A category chosen brings its level (4 for General, 19 for an Epic Boon, else none), and Fighting
Style its prerequisite, while the author hasn't set their own. A General feat or Epic Boon that raises no ability score offers
"+ Ability Score Increase", which writes the benefit and its `ability-bonus` modifier together (to 20, or 30). The body is `text`, or titled `benefits` (`EntryList` after "You gain the following benefits."); "+ Named
benefit" moves the text into the first. `repeatable` is an `Optional` (removing it drops
the key; an added one keeps its empty text, so the schema flags it until written). `modifiers` and `grants` live in the margin's Rules data panel via
`RulesDataEditor`, and `controlOf` routes each schema problem to its control.

## The background form

`forms/background.ts` holds the model and `forms/background-sheet.tsx` the sheet, in the page layout (`layout: 'page'`). The draft's `stats`
copy each property of `background.schema.json` by name (`BACKGROUND_FIELDS`, `BACKGROUND_FEAT_FIELDS`, `BACKGROUND_TOOL_FIELDS`,
`STARTING_OPTION_FIELDS`, `STARTING_ITEM_FIELDS`), so a property the model doesn't list is lost and the round-trip test over every library
background says so. A blank draft starts with empty picks and two starting-equipment options. The sheet edits `abilities` with `AbilityChips`
(at most three), `feat` in an editor card (origin feats first, with optional note), `skills` in an editor card (at most two), `tool` in an
editor card (equipment ref with the tools first, optional note, and a "Choose one kind" `ToggleChip`, turned on by a tool the rules data
gives several kinds, or by a group), `equipment` as lettered options via the reusable
`StartingEquipmentCard` (`components/create/page/StartingEquipmentCard.tsx`), each with items saying beside it what it's worth, then what has
no price by name (`forms/equipment-facts.ts`, from the rules data and the library index the page holds), and `description` as body text on the sheet. `controlOf` routes
each schema problem to its control.

## The equipment form

`forms/equipment.ts` holds the model and `forms/equipment-sheet.tsx` the sheet, in the page layout (`layout: 'page'`). The draft's `stats`
copy each property of `equipment.schema.json` by name (`EQUIPMENT_FIELDS` and the field lists for `cost`, `variants`, `weapon`, `armor`,
`tool`, `mount`, and `vehicle`), so a property the model doesn't list is lost and the round-trip test over every library equipment entry says
so. A blank draft starts as Adventuring Gear with a 1 GP cost. The type line's `ListPick` chooses from the leaf groups of
`rules/equipment-groups.json`; changing the group calls `blockForGroup` from `rulesets/dnd-5e-2024/equipment.ts` to drop any category block
the new group can't hold and start the one it needs (`weapon`, `armor`, `tool`, `mount`, or `vehicle`). A move to or from Shields starts `armor` again, since a shield's AC is a bonus and armor's is a base. Armor's `dex` and `dexMax` follow the group (all of the modifier for light, at most 2 for medium, none for heavy), a Ranged weapon group starts Ammunition unless the weapon has Thrown, and a Melee one drops it. Versatile damage starts one die up from the weapon's damage, and follows it while it is still that step. A weapon's damage is a `DiceField`, flat or rolled. `GhostAdd` "+ Variant" starts a
two-row variants table: the cost and weight move into the first variant, and the second starts at the same cost. Taking the variants out gives the first one's back to the entry, with the weight note, which a variant doesn't hold. `controlOf` routes each schema problem to its control.

## The creature form

`forms/creature.ts` holds the model and `forms/creature-sheet.tsx` the [page form](#page-forms) sheet. The draft's `stats` are the
creature's stored stats, each property of `creature.schema.json` and of its `Action` copied by name (`CREATURE_FIELDS`,
`ACTION_FIELDS`), so the model passes nothing through: a property it doesn't list is lost, and the round-trip test over every
creature in the library says so. A blank draft is `blankStats()`. `toEntry` leaves out what the form left empty (blank text, an
empty list or object), which the schema rejects; `languages.spoken` may stay empty.

The sheet is the creature stat block, its wording from `lib/creature.ts`, in two columns where the detail page takes two:

- the name, and the type line: size, type, and alignment as `ListPick`, descriptors as text, with a card for a second size and a
  swarm;
- AC with its armor (a list of the equipment rules' armor, a Shield chip, and a box for anything else, stored as the one `note`;
  picking armor or Shield there also adds it to Gear, and taking it off leaves Gear),
  initiative and its proficiency, hit dice, and Speed (walk in place, the other speeds in a card);
- the ability strip (`DataTable`), each score a `Scrub` and each save a chip that turns its proficiency on;
- Skills, Vulnerabilities, Resistances, Immunities, Gear, Senses, and Languages, each a line that opens its card; an empty line but
  Senses and Languages is a ghost add. The damage types and condition immunities are chips, and **+ note** qualifies a condition;
- CR as a `Scrub` with its XP and PB derived, and the Lair chip;
- Traits, Actions, Bonus Actions, Reactions, and Legendary Actions, each an `EntryList` whose card holds the fields of the action's
  kind (`creature-action.tsx`): changing the kind drops the fields the new kind forbids and starts the ones it requires, and a trait
  is only a description or a saving throw. A section's heading carries its add, named for one entry ("+ Trait"), and the sections a creature lacks are such adds under
  the ones it has. Spellcasting is a card under Actions, and the legendary uses and intro are a card under their heading;
- the description, at the foot.

The controls in the cards (`creature-fields.tsx`) hold one stored value each:

- a derived number (initiative, a skill, an attack bonus, a save DC, a damage modifier) prints as it reads, and typing or dragging it
  to another stores the difference as its `adjust` or `bonus`, which underlines it in the accent;
- damage is the [damage fields](#damage) as a row. **Fixed** in place of a die, from the site's [dice](../styling.md#styling-system), is an amount with no roll
  (`amount`, as in "1 Piercing damage");
- a recharge is a d6 range set by its lowest roll, or a rest; uses are a number per day, with another in a lair;
- the spells are one `RefList`, each at will or with its own number of casts per day, stored as `atWill` and `perDay`.

Some values start from what the creature already says, and stay the author's to change:

- an attack named for a weapon of the equipment rules offers **Use <weapon>**, which sets the kind, damage die and type, reach or range,
  and ability (`weaponAttack`) and adds the weapon to Gear. The number of dice stays the author's, though never fewer than the weapon
  rolls, and so do a longer reach and a two-handed die. The weapons come with the creature's calibration file;
- while the spells are changed, **Shows** follows what they do, one chip at a time, until the author sets it: the attack bonus when a
  spell makes a spell attack, and the save DC unless the spells only attack. Opening a creature reads no spell: the page reads them from the library
  once the author changes the list;
- a new saving throw starts with “Half damage.” on a success, and Hover goes when the Fly speed does.

Every entry prints in full from the moment it's added. A value token still being typed reads as its text, and dice the ruleset can't
read (in a draft saved half-typed) print as 0 (`derivable`), so one unfinished value never blanks the rest of the sheet.

The margin's Entry panel adds the short name prose uses, and its Balance panel holds the [suggestions](#suggestions). Lock toggles sit beside AC, hit dice, the ability scores, and CR, and in
each action's and Spellcasting's card; a locked line says so. `controlOf` routes each
problem to its control or card.

## The spell form

`forms/spell.ts` holds the model and `forms/spell-sheet.tsx` the sheet and margin panel, using the [page form](#page-forms) layout.
The draft's `stats` copy each property of `spell.schema.json` by name (`SPELL_FIELDS`), so a property the model doesn't list is lost
and the round-trip test over every library spell says so. The sheet edits the name, the type line (level scrub from Cantrip to Level 9,
school `ListPick`, and classes in an editor card), Casting Time (amount for minutes and hours, unit, trigger for a Reaction, note,
and the `or Ritual` chip), Range (distance, in steps of 5 feet or 1 mile, and unit list, plus a faint add for an area, its size and shape beside it, and for a Line a faint add for its width or for a Cylinder its height), Components (V, S, and M chips; M adds
the material's text, a faint add for its GP cost, and the consumed toggle on the line), Duration (Concentration, Up to, amount, and unit/kind list), Effect (the
rules-text editor), and the higher-level slot box or cantrip upgrade box following the level. A box the level doesn't use stays while it holds text, says so, and can move its text to the other box or remove it. Changing the range or duration kind drops the
fields the new kind forbids and starts the ones it requires. The margin's **Stat blocks** panel lists each embedded stat block by name and
opens `StatBlockEditor` in a card, and More › Parts still takes stat blocks.

## The item form

`forms/item.ts` holds the model and `forms/item-sheet.tsx` the [page form](#page-forms) sheet and margin panels. The draft's `stats` copy
each property of `item.schema.json` by name, and of its parts (`ITEM_FIELDS`, `CHARGES_FIELDS`, `ITEM_SPELL_FIELDS`, `MODIFIER_FIELDS`, and
the rest), so a property the model doesn't list is lost and the round-trip test over every library item says so. The sheet is the item page:
the name, the type line (`category`, `baseItem` in brackets for a weapon or armor, `rarity` with its suggestion chip, attunement toggle with its chip and
requirement, and cursed toggle), **By variant** when `rarity` is `varies`, **Charges** (with percentiles below), **Spells**, and **Effect**.
The base item's card picks whether the item is one of a list of equipment or any of some groups or items (with exceptions), each a `RefList`. The charges card holds the count as a `DiceField`, flat or rolled, the recharge as a time of day, then dice (or all of them), or in
the author's own words, and the text for the last charge spent. The spells card is a `RefList` of library spells, or names the
library doesn't hold, each with its charges per casting as a `RangeField`, save DC, and attack bonus, each added by a ghost add and removed by its ×.
A save DC added starts from the attack bonus when there is one, and an attack bonus from the save DC (DC − 8); otherwise both
start from the spell's level, by the SRD's Spell Scroll table (`scrollNumbers`).
"+ Spells" opens the card with its library search focused, and adds no spell until one is chosen.
While `rarity` is `varies` and the draft has exactly one variant, the type line reads "<Rarity> when saved", By variant notes "one variant:
saved as <Rarity>", and modifiers take a single value; `toEntry` writes `rarity` as that variant's rarity, writes no `rarityVariants`, and
writes each modifier's single `value`. With two or more variants, modifiers take `byVariant`, which the draft holds as rows (`variantValues`): a renamed
variant keeps its value, a removed one's goes, a new one starts at the last value, and going from two to one keeps the remaining variant's.
Two variants with one name are a problem. The margin's **Rules data** panel edits `modifiers`, and its **Stat blocks** panel lists embedded creature stat
blocks in `StatBlockEditor` cards; More › Parts still takes stat blocks and spells.

## The species form

`forms/species.ts` holds the model and `forms/species-sheet.tsx` the [page form](#page-forms) sheet. The draft's `stats` copy each property
of `species.schema.json` by name (`SPECIES_FIELDS`, `SPECIES_SIZE_FIELDS`, `SPECIES_TRAIT_REF_FIELDS`), and its `components['species-trait']`
holds each trait component's draft (`SPECIES_TRAIT_FIELDS`). The sheet is the species page: the name, **Creature Type** (`ListPick`),
**Size** (one size `ListPick` with its height, "about 4 to 7 feet tall" as a `RangeField` or in the author's own words; "+ Second size" adds one, up to two; neither size offers the other, and a size's usual height follows a change of size), **Speed** (`Scrub` in 5-foot steps), the optional
`intro` line under the facts, and **Special traits** as an `EntryList` where each trait is a `species-trait` component entry. Each trait's
card edits its name, `text`, `modifiers`, and `grants` with `RulesDataEditor` (under the line that a character sheet reads these, not the text,
which heads Rules data in every panel and card); component ids follow the parent's id, so a trait card has no
id field. Adding, renaming, moving, or removing a trait keeps the parent's `traits` refs and the component list in step, `controlOf` routes
a trait's problem message to its card, and `componentAt` returns the open trait for Copy JSON.

## The subclass form

`forms/subclass.ts` holds the model and `forms/subclass-sheet.tsx` the [page form](#page-forms) sheet. The draft's `stats` copy each property
of `subclass.schema.json` by name (`SUBCLASS_FIELDS`), and its `components['class-feature']` holds each feature component's draft
(`forms/class-feature.ts`, `CLASS_FEATURE_FIELDS`, which the class form shares). The sheet is the subclass page: the name, the type line with
the class (`ListPick` over the author's own classes, a draft listed but not to be picked until its first save fixes its id, and the library's) and "Subclass", the `tagline` line under it, the intro (`text`), the class's level track
(`LevelTrack`, from `subclassTrackData` over the class `links` loads), and the features as a `FeatureList` of `class-feature` component
entries, each headed by its levels ("Level 3: Name", "Levels 3, 7: Name") and edited in a `FeatureCard`, which offers only the class's subclass
levels. A new feature takes the first of them without a feature. Adding, renaming, moving, or removing a feature keeps the parent's `features` refs and the component list in step;
component ids follow the parent's id, with `-<level>` for a repeated name. With the class loaded, the ruleset's link checks name a feature at a
level outside the class's `subclassLevels`, and a subclass level with no feature; `controlOf` routes `stats.features[n]` to that feature's card,
and a problem reported against a feature by name to its card too. `componentAt` returns the open feature for Copy JSON.

## The class form

`forms/class.ts` holds the model and `forms/class-sheet.tsx` the [page form](#page-forms) sheet. The draft's `stats` copy each property of
`class.schema.json` by name (`CLASS_FIELDS`, with the nested ones by name too), and its `components['class-feature']` holds each feature
component's draft (`forms/class-feature.ts`, shared with the subclass form), and its `components['class-option']` each option component's draft
(`forms/class-option.ts`, `CLASS_OPTION_FIELDS`), in the order the option lists name them; each list's run of drafts is as long as the list's
`options`. The sheet is the class page:

- the name, and the core traits as the page's glance tiles: the primary ability (`AbilityChips`; with two or more, an `AbilityJoin` prints
  them with their `join`), the saving throws (`AbilityChips`, two at most), the hit die (`DiePick`), the training cell, and the skills on one line
  ("Choose N of:", the number a `Scrub`; the list opens a card of skill chips with a Remove all, and no list reads "any skill");
- the training cell's Armor, Weapons, and Tools lines (`class-training-sheet.tsx`), each a card that builds its words from their parts
  (`class-training.ts`): any mix of armor; Simple and Martial weapons, each held to some weapon properties; the tools it names (a `RefList`) and how many
  to choose among some kinds. These cards alone edit the starting class's training: armor and weapons also write `training.start`, and the
  words follow it until the author writes their own under **Printed as**. A problem at `training.start` leads to them;
- spellcasting above the table (added with the first primary ability that is INT, WIS, or CHA, else Intelligence): the ability and the progression (full, half, pact) as `ListPick`s, a chip that turns the Cantrips column on
  or off, and an × that removes it, or "+ Spellcasting" without it;
- the class table, through the class page's own `classProgressionData` over the draft's features: Level, the proficiency bonus, the Class
  Features column (each feature opens its card; subclass levels read "Subclass feature", the first until the class has its own "<Class> Subclass" feature), the class's columns (each heading opens a card
  that renames or removes it, each cell is `EditText`, and "+ Column" adds one with a dash at every level), the Cantrips and Prepared columns as
  per-level `Scrub` cells, and the slots the ruleset derives from the progression, read-only and never saved. A value set at a level, in
  any column, holds for the levels after it that had the same (`setRun`) (setting level 1's cantrips also raises the later levels that had fewer);
- renaming an option list or a column renames it in every `options` grant and option cost that names it, in the same step of Undo
  (`class-names.ts`); a name that two lists or columns share renames nothing;
- the features as a `FeatureList`, as on the subclass sheet; while the
  first subclass level lacks one, "+ <Class> Subclass feature" adds it at its place, worded as the SRD words it. Here and in the
  subclass form, a new feature, and one whose first level changes, goes to its place by level with its card still open (`EntryList`'s
  `order`); features at one level keep the author's order. A class with a feature past level 4 and no "Ability Score Improvement" offers it (at
  levels 4, 8, 12, and 16), and one past level 16 with no "Epic Boon" offers that (19), each in the phrase book's words with its feat grant;
- the subclass track: a `LevelTrack` whose 20 cells toggle `subclassLevels`, kept ascending without repeats, with a dot at each level that
  holds a class feature;
- the starting equipment as `StartingEquipmentCard` options;
- the spell list, with spellcasting or `spells`: level tabs (chips with each level's count) over a table with Spell, School, Casting time,
  Range, and Tags, as `SpellListTabs` prints it, from the rows of `data/<ruleset>/spell-rows.json` (the module's `data`). Spells whose
  `classes` name the class's id show by themselves; spells in `spells` show marked Added, each with a button that removes it. A tab's
  add is a `RefSearch` that offers the library's spells of that level not already listed. The tabs run from C (with a Cantrips column or a
  listed cantrip) through level 9 for a full caster and 5 for a half caster or Pact Magic, or further where a listed spell is higher;
- the multiclassing text;
- each option list as a section: the heading and the intro edit in place, and its options are an `EntryList` of `class-option` components,
  each edited in an `OptionCard` (name, prerequisite, cost, text, and its Repeatable paragraph). A section's
  Remove takes the list and its options out, and "+ Option list" adds a section with one option, its card open.

The margin's Rules data edits `grants`, as the starting class and as a multiclass, and the multiclass's `training`. A column's emptied cell saves as `""` in
place, so the later levels keep theirs. `links` names no entries, so the ruleset's link checks run on the draft's own set: features in level
order, a feature at the first subclass level, and the warnings for an empty level. `controlOf` routes each problem to its control (a table cell, a
column's heading card, a feature's card, an option list's heading, intro, or option, an option's card, the track, the spell list), and
`componentAt` returns the open feature or option for Copy JSON. Option refs follow the parent id, as feature refs do. A part added in the form has an id of its own until a save
(`newPartId`), one no name makes and no other visit repeats, so text can link it at once; `assignIds` gives it the id its name makes and rewrites the links, here and in the
subclass and species forms. A link left to a part that was removed is a problem on the text that holds it.

Make a copy of a class (`copy`) starts the copy's `spells` with every spell whose `classes` names the original, beside any the original lists,
so the copy's list prints as the original's does: the copy has a new id, which no spell names. An official class's list holds only official
spells, so its copy takes only those.

## The stat block editor

`components/create/StatBlockEditor.tsx` edits the `StatBlock` shape of `common.schema.json`, as printed: the name and type line, each
printed line (AC, Initiative, HP, Speed, Skills, the damage lines, Gear, Senses, Languages, CR) as an `EditText`, the six ability scores
as `Scrub`s, and Traits, Actions, Bonus Actions, and Reactions as `inline` `EntryList`s whose line is the item's own rendering. It edits
a printed stat block, not a whole creature. `forms/stat-block.ts` copies each property by name (`STAT_BLOCK_FIELDS`). The spell and item forms open it in an editor card
from the margin's Stat blocks panel, one card per stat block.

## The rules-text editor

`components/shared/RulesTextEditor.tsx` is the one editor for prose. It shows the text as the detail page renders it, and stores the
[markdown subset](../content-model.md#text-fields) (`lib/create/markdown-subset.ts`). There is no toolbar:

- **On a selection:** Bold, Italic, Run-in heading (bold and italic together, the house style for a sub-section), and Link, which swaps the
  selection for a library ref.
- **At `/`, after anything but a digit:** blocks (bulleted and numbered lists, a table, a run-in heading), and what the caller offers: phrases, slots,
  and tokens, each token with a hint, which for the proficiency bonus is its current value. A search ranks an item by where it matches: the start of its name, the start of a word of it, its
  hint, its keywords, then inside a word of the name. With nothing found the menu says so until a space is typed. One row is lit, the one Enter
  takes, and the pointer moves it, as in every list. **At `@`:** a search over the library, inserting a `{ref:…}`. Right after a
  letter, either menu stays open only while nothing is typed or it starts a word of an item's name, so "and/or" is text. Escape closes a
  menu until its `/` or `@` is deleted, and closes the selection bar by letting go of the words.
- **Chips:** a token shows its value through `renderToken`, a ref its name (or its own display text), and a [slot](#slots) what it asks for. Each has an × that
  takes it out. Clicking a chip's words, or Enter once the arrow keys reach it, opens what made it: a slot its control, a token the form of its
  [value](#slots), a link to a condition the list of conditions, and any other link the search. A token with nothing to edit, the proficiency
  bonus, has only its ×, and no chip shows token syntax. In creature prose, typing
  "DC 15" and a space makes the fixed-DC token, and a damage phrase in full ("3 (1d6) Fire damage" and what ends it) makes the damage token where an
  ability, or none, gives its numbers; Backspace undoes either.
  A chip's panel takes focus as it opens and closes when focus leaves it, its chip is deleted, or a press lands elsewhere; what was changed
  in its form is kept unless Escape closed it. A letter typed against a value or a blank starts a new word; against a link it joins it.
  A chip goes in with the bold and italic in force.
- **An empty line** with the caret, and an empty box before it has the caret, shows a faint hint of `/` and `@`.
- **On a phone**, a menu is placed against the visual viewport, so the on-screen keyboard is never under it; it flips above the caret when there is more room there. Menu items are at least 24px tall, a wide table scrolls inside its field, and the caret's line scrolls back into view when the keyboard opens.
- **Shift+Enter** breaks a line, except in a table cell, which is one line.
- **A paste** keeps bold and italic however its source writes them; a table cell's paragraphs, and lines that stop mid-sentence (as a PDF's do), are joined.
- **Tables** are grids. While the caret is in one, a strip under the box adds and removes rows and columns, names the first header a die, picked by its icon, and adds or removes the table's title (a bold paragraph above it).
  Backspace in an empty table, or after one, selects it, and again removes it; Delete does the same from before. At a cell's edge either key
  steps to the next cell.

### What is stored

Nothing typed comes back changed or prints a mark nobody typed. `serialize(doc)` writes the **settled** form of a document (`settle`), and
`parse` reads it back as that form, a test over random documents; `serialize(parse(text))` is `text` for every prose field in the library, a test
too.

- **Settled:** no blank paragraph, no space or break at a line's end, adjoining lists of one kind joined, and each bold or italic mark moved off
  the spaces and punctuation where Markdown can't open or close it. When focus leaves the editor, its document is replaced with the settled one,
  as a step Undo skips.
- **Escaped:** what Markdown would read as markup, including a marker that would start a list, heading, quote, or table. Braces and `‹` are
  written as character references (`&#123;`), so neither the tokens nor the slots read them.

### Slots

A slot, `{slot:<kind>:<label>}`, stands for a value a phrase still needs. It is a chip with a dashed edge, and the editor counts the ones left at its
corner ("2 to fill"). Clicking one, or Tab, opens the control its kind takes; Enter puts the value in and opens the next. An unfilled slot is an error in the text rules
([Text fields](../content-model.md#text-fields)), so an entry can't be submitted with one.

`SLOT_KINDS` in `lib/slots.ts` lists the kinds, and `slotSpecs` in `lib/create/slots.ts` gives each its control for a type's prose:

| Control | Kinds |
|---|---|
| A list to pick from by typing, or words of the author's own | `ability`, `condition` (a link), `damage-type`, `duration`, `creature-size`, `attack`, `time-of-day` |
| A few fields, and the words they make | `damage` (the [damage form](#damage)), `area` (the [area form](#areas)), `dice`, `cantrip-scaling`, `feet`, `count`, `spell-level`, `attack-bonus`, `save-dc`, `modifier` |
| Typed over in place | `text` |

What a slot writes follows the prose it is in: a creature's `damage`, `dice`, `attack-bonus`, `save-dc`, and `modifier` are tokens its sheet
derives, and any other type's are plain text. A creature's DC, attack bonus, and modifier forms list each ability with the number it gives now;
the DC and attack bonus take an adjustment, typed over the number, and the DC also has **Fixed**, for `{dc=…}`. A spell's `damage` starts at
its level's dice from `balance.json`, the `area` ones when the spell has an area and else the one-target ones, and elsewhere outside creature prose at 8d6.

A form pairs `text(values)` with `read(text)`, its inverse, so what it wrote opens it again, with **Update** in place of **Insert**.

### Areas

The area form asks for a size and a shape, then a Line's width or a Cylinder's height, and writes "a 20-foot-radius Sphere" with the shape linked. In
any text the editor underlines an area it can read, and pressing it, or Enter with the caret inside it, opens the form, which keeps the article and whether the shape was linked. The
shape's own link opens the search, as any link does. A creature's save targets offer the form beside their box (**+ Area**, then **Area**), and stay plain words.

### Damage

Damage has one set of fields, `DamageFields` (`components/create/DamageFields.tsx`), in one order: how many dice, which die, what's added, and the type. It is
a small form in text and a row in a card, and each place says what it allows:

| Place | Also allows |
|---|---|
| A creature's text | An ability, or no type |
| Any other text | A plain bonus |
| An action's damage | An ability, an adjustment, a fixed amount, a type in words, and when it applies |
| A weapon's damage | A fixed amount |

Under the fields it says the damage both ways, "7 (2d6) Fire damage: 2d6, 7 on average".
In a text with no tokens, the editor underlines the rolls `findRolls` (the ruleset's `hints.ts`, which the [suggestions](#suggestions) read too) finds:
damage of one type opens the damage form, and other dice the dice form, on a press or on Enter with the caret inside the roll. Update replaces the words, and the text stays plain words.

## The editor in the forms

Every prose field of the forms, and of the stat block editor, is the rules-text editor; the name and the summary stay one plain line. The
create page builds one environment (`components/create/editor-env.ts`) from the ruleset, the library, and the draft's derived values, and
`components/create/RulesField.tsx` reads it:

- **`@`** searches the library's entries and the ruleset's rules by name (`refChoices` in `lib/create/editor-support.ts`) and inserts a
  `{ref:<type>/<id>}`. Text that names SRD content missing from the library stays plain.
- **`/`** offers what suits the field's kind (`TextKind` in `lib/create/skeletons.ts`). The values that go in as a [slot](#slots) are damage, dice, an
  area, an ability, a condition, a damage type, and a duration; in creature prose, tokens for an attack bonus, a save DC, a damage roll, an ability
  modifier, and the proficiency bonus stand in for damage and dice. All but the proficiency bonus go in as a slot, which opens its form. The chips
  follow the draft a beat behind the typing, from `derive`.

  | Kind | Fields | `/` offers |
  |---|---|---|
  | `rules` | Features, options, traits, benefits, actions, effects, rules text | Blocks, values, and the type's phrases |
  | `higher-level` | A spell's higher-level slot box | Its own phrase first, then blocks and values |
  | `cantrip-upgrade` | A spell's cantrip upgrade box | Its own phrase first, then blocks and values |
  | `note` | Multiclassing, Printed as, Prerequisite, Repeatable, last-charge text, Utilize, Craft, a spellcasting note | Blocks and values |
  | `lore` | Descriptions and introductions | Blocks |
  | `line` | A casting trigger, a starting equipment line written as text | Links only, on one line |

  A `line` field is one paragraph, sized and underlined as a plain line: Enter does nothing, a paste joins its lines, and its selection offers
  only italics and a link. It and a `lore` field have no tokens and no literal-number check. In creature rules text, a search for “attack” or “breath” also says that attacks are
  added under Actions.
- **Rule mentions:** a condition, equipment, or glossary name written exactly as the rules spell it is underlined, and one click links it, by the rules
  of [References](../content-model.md#references): a name that starts a sentence or sits inside a longer capitalized name stays plain, and a glossary term
  links at its first mention.
- **Literal numbers:** in creature prose, text the ruleset's `LITERALS` check rejects ("DC 15") shows the validator's message under the field, with
  **Make it a value** when a token reads the same.
- **Originality:** the blocklist's message shows under any field that matches, and the SRD-name rule's under the name.
- **Skeletons:** `rulesets/<ruleset>/skeletons.json` ([Rulesets](../rulesets.md#the-ruleset-module)) lists phrases with `{slot:<kind>:<label>}`s; `/` inserts
  one and opens its first [slot](#slots).
- **Starting values:** in a spell, “above level” starts at the spell's level, and a die (a cantrip's upgrade too) at the die of the first roll its
  effect makes.

## Suggestions

The page reads `data/<ruleset>/calibration/<type>.json` (an item's also the spells', for their levels) and the ruleset's
`balance.json`, and `lib/create/suggestions.ts` turns them into these. None changes a value unless a chip's button is pressed; each can be ignored.

- **Chips**, beside the field they concern (a creature's in the margin's **Balance** panel), in the `suggestion` [Chip](components.md#component-reference) tone. A creature's chip
  shows only for a column `estimateCr` flags (AC, HP, damage per round, attack bonus, save DC), and says which side of the CR's row
  the number is on. A spell's shows when the level its damage
  reads as differs from the chosen level by more than 1, and an item's when the rarity its numbers read as is more than 1 step from the
  chosen one. An item's flat bonus is the Rules data's, or else the text's, and on armor other than a shield it counts a rarity higher.
  That chip is silent at one step off, so attunement has a chip of its own beside its toggle: an item with a +2 bonus or a level 3
  spell that requires no attunement, other than a potion or a scroll, says it usually does. A spell chip's reason also says when repeating damage takes no
  Concentration. Clicking a chip shows the target range and why in a popover; Dismiss hides it until the page is reloaded. A chip's popover gives focus back to the chip on Escape.
- **Armor**, beside a creature's AC: a chip when AC isn't what its armor makes. `armorAc` (`rulesets/dnd-5e-2024/armor.ts`) reads
  the armor and shield the AC note names, or else those in Gear, each by its formula in the equipment rules or the library's homebrew
  armor, with DEX; a note naming natural armor or anything unknown gives nothing. The popover's **Use** button sets AC, unless AC is
  locked. While the chip shows, the Balance panel's AC chip waits. The armor's formulas come with the creature's calibration file.
- **Uncounted damage**, a line under a creature's damage per round in the Balance panel: the traits and actions with damage written in
  prose (`proseDamage`, which reads with `findRolls`), and how many spells it casts. The estimate counts neither.
- **Percentiles**, a dot strip under the number (under the effect on a spell, and in the Balance panel on a creature): among the library's entries at the same CR (creature),
  level (spell, by average damage), or rarity (item, by charges), such as "HP 94 · 30th percentile at CR 5". A group of fewer than 3 shows
  none. The entry the draft was opened from, and the draft itself, aren't counted.
- **Neighbours**, the margin's **Nearest** panel: the 3 nearest rows by CR
  then HP (creature), level then school (spell), or category then rarity (item), with the numbers that differ from the draft's marked.
  Compare opens [Compare](#fork-and-compare) with the neighbour as its other side. Take lists the neighbour's parts the draft can hold,
  as the [parts bin](#the-parts-bin) does (`PartsList.tsx`).

The damage dice, area, save, and riders a spell or item reads as come from its prose through `hints.ts`, the same parser the calibration
rows use.

## Tools

Three tools act on a draft, and none is required: every field stays editable by hand.

### Locks

A **Lock** toggle sits on a creature's challenge rating, Armor Class, hit dice, ability scores, and spellcasting, and in the card of every
action (`<field>.<index>`, such as `actions.1`; a legendary action is `legendary.0`). The locks are the draft's `locks`
list (`lib/create/tools.ts`): they live with the draft on the page, are never written to the entry, and are lost on reload. A tool's change goes
through `keepLocked`, which puts every locked field and item back as it was. A lock follows its item when the item is moved, goes with it when it is removed, and
stays at its place when the item is edited (`remapLocks`).

### The parts bin

**Parts** opens a dialog (a drawer on a desktop, a bottom sheet on a phone) that says in a line what it takes, with the cursor in a search over every entry of the library by name. An entry picked shows
its stat block and the parts of it the draft can hold, each with a **Take** button: a creature's traits, actions, bonus actions, reactions, legendary actions, and
spellcasting; an item's spells; and the stat blocks of a spell or an item. Taking leaves the list open and says what was taken. A creature draft takes the creature kinds, a spell draft stat blocks, and an item draft stat
blocks and spells. Take copies the part into the end of the draft's list (`takePart`). In a part taken from a
creature, the text calls it by the draft's short name, or "the creature" while the draft has no name. A draft that already has spellcasting, or has it locked, can't take
another; the button says why. A part from an SRD entry is checked like anything the author types: a proper noun it carries shows in the problems count, as the
[originality checks](#the-editor-in-the-forms) report it.

### Rescale

**Rescale** (a creature) moves the draft toward the row, picked from a list, of another challenge rating in `balance.json` (`lib/create/rescale.ts`). It changes inputs only: the
ability scores that drive the main attack and save, Armor Class, hit dice, and the dice of the damage rolls that always apply, each stepped by a die more or fewer or one
size up or down toward the middle of the row's damage per round. A value already inside its row stays. So does an AC that comes from armor (`armorAc` reads it), and the dialog says so. A Multiattack's text isn't rewritten. The dialog lists each change
with its value now and after, and says what challenge rating `estimateCr` reads the result as; Apply writes it and Cancel changes nothing. A locked field or item is left as it is, and a
locked challenge rating keeps Rescale from running.

## Fork and compare

**Fork** saves the draft, then opens a copy of it as a draft of its own: the id gets `-fork` (then `-fork-2`, and so on), and the draft store
keeps `forkOf`, the key of the draft it came from, beside the entry (`forkDraft` in `lib/create/drafts.ts`). `forkOf` is never in the entry. The
two edit independently, and the Drafts dialog lists each draft with its forks under it.

**Compare** opens two stat blocks side by side, stacked with a Left | Right toggle on a phone. Each side is this draft, a saved draft, or a
library entry of the type. Where the form module names `target`, as the creature's does, the lines that read differently on the
two sides, or that one side lacks, are marked (`lib/create/compare.ts` matches them by their `data-field` path, from
`forms/targets.ts`; the detail page passes no target, so its HTML carries none). Otherwise a line above the two names the fields
and components that differ (`lib/create/changes.ts`). The submission view's Changes since uses the same helpers
([user-library.md](user-library.md#reading-a-submission)). `EntryWithParts` draws each side, with links as their names: a class,
subclass, or species with `PageEntry`, its page template's lines, texts, and tables as far as the entry and its own components give them
(a class's spell list and subclasses need the library, so they aren't drawn); any other type as its stat block, with each component as a
generic block.

## Archetype starts

**Start from**, on a creature draft that is neither a copy nor saved, opens a dialog: a creature type, a role, and a challenge rating.
On a draft whose stat block has been written in, the dialog says it will be replaced and that Undo brings it back. It fills the draft's unlocked fields
from `calibration/creature.json` (`lib/create/archetype.ts`): the type's profile gives the median ability scores and the senses and immunities
at least half of its creatures have, the nearest library creature of the type and role (by challenge rating) gives its size, alignment,
speed, and actions, and `rescale` places the numbers in the target row of `balance.json`. Nothing is written by hand: a role is read from each
calibration row, as caster (it has spellcasting), controller (its damage comes from saves), brute (its damage per round is further above its
row than its Armor Class is), or skirmisher. A type with no creature of a role doesn't offer it.

## Drafts

A draft is a record in the active profile's [user library](user-library.md), keyed `<ruleset>/<type>/<id>`. `lib/create/drafts.ts`
keeps the create page's names for it (`listDrafts`, `loadDraft`, `autosaveDraft`, `saveDraft`, `forkDraft`, `freeId`, `groupForks`,
`deleteDraft`, `restoreDraft`) over the user-library provider; each reads a record's working copy, else its saved one. **More › Drafts** lists the
profile's records of the type, so two profiles never see each other's. **Delete** there closes the dialog and deletes at once, with a
toast whose **Undo** puts the whole record back (under a free id if another draft has taken its key since). A draft's first write never replaces another record: when its
id is taken, it gets `-2`, then `-3`, and so on. For a class, subclass, or species, the record's copy also holds `components`, the
component entries the parent lists, in order; whenever the draft's id changes (a first save, a fork, a move), their ids and the
parent's refs follow it, and so do the `{ref:…}` tokens in the text that name the parent's own components.

## Saving

Every edit autosaves into the record's working copy two seconds after the last one, and the header says "Autosaved" for a moment.
A page's first edit is written at once.
**Save** autosaves and then moves the working copy into the saved slot, and its toast links Your library. The first autosave or save
sets the address to `?draft=<key>` in place of `?from=`, so a reload opens the draft, however soon after the first edit; reopening shows the working copy, else the saved
one. The envelope comes from `lib/create/meta.ts`: the `id` is fixed at the first **Save**, which moves the draft to the free id of its
name then ([User library](user-library.md#the-record)). Until then it keeps the key its first autosave gave it; a draft whose name is
still too short for an id is `untitled`, then `untitled-2`. A page with no edit, or only an author, writes nothing. A page writes only into the profile it was opened under (a guest who signs in is
followed), and an edit still waiting when the page is left is written then.

A draft open in two tabs is never overwritten by the older one. A page remembers when its record last changed, and checks that before
each write and whenever the library changes; once another tab has written, it stops writing and says "This draft was changed in another
tab." **Load that version** reads that one (Undo brings this tab's back), and **Keep both** keeps this tab's as a fork. Nothing is merged.
A page left while it says so keeps what it changed since as a fork too, and one with nothing changed writes none.
`author` is the Author field, `createdAt` is the date of the first write, and
`meta.source.kind` is `user`. Signed in, the Author field (`AuthorField`, in a page form's margin too) is the account's username,
read-only, with "Your username"; a guest types one, remembered in local storage. For a parent with components, autosave and Save
write them with the entry: `assignIds` (`lib/create/components.ts`) recomputes every component's id from the parent's id
(`<parentId>-<slug>`, adding `-<level>` when a name repeats at a later level), aligns each component's `author` and `source` with
the parent, and rewrites the parent's `{ ref }` objects in the same pass.

Download writes `<id>.json` when there are no components, or a store-only zip (`exporters/zip.ts`) named `<id>.zip` laid out as
`content/<ruleset>/<type>/<id>.json` for the parent and each component. Copy JSON copies the parent's two-space JSON with a final
newline, or the component's when its editor card is open.

## Problems

The page runs every check from the first edit. It asks `runChecks` for `full` ([content-model.md](../content-model.md#validation) has the
validator's stages): the checks go on past a failed envelope to the stats, and past a failed schema to the ruleset's checks. A later
issue at or under a path a schema reported is dropped, so one mistake is one problem, and a ruleset check that can't read half-filled
stats adds nothing.

An error is a **problem**: the header counts them and links to the first ones. A warning is a **note**, listed under its own heading in
the margin and the Problems dialog with a neutral count. "No problems" means no errors. A note about a value set by hand says how far it
is from the rules' number.

Once the author has edited the entry, the control each problem leads to, and the line of the card that holds it, has an
error underline and `aria-invalid`, and is described by the problem (`components/create/page/useMarks.ts`). A value that is
only missing isn't marked (`missing.ts`): the form already prompts for it.

The page words each message by its field, as the sheet names it, and by what to do about it (`components/create/problem-text.ts`); the
validator keeps its own words. A path's list numbers count the blank items a save leaves out, so a problem's link opens the item it names.

The checks are the validator's `checkEntry` run on the draft's entry
(and on each component, prefixed with the component's name) with a context compiled in the browser from `check.json` (`lib/check/bundle.ts`):
the schemas, the ruleset module's checks with the rules data's primitives and groups they read (an item's base item, for one), the text rules,
the blocklist, the SRD-name rule, and the uniqueness of the name among the library's other entries of the type. For a parent with components,
`draftProblems` also runs the component listing rules on the set (each component listed once by this parent, id starting with `<parentId>-`,
matching `source` and `author`, and repeated names adding `-<level>`). The ruleset module's `checkLinks` (the checks that read a ref's
target, such as a subclass's features against its class's subclass levels, and a creature's spell typed as text that the library holds)
also runs on the entry and its components, resolving refs to the linked entries the form's `links` names,
their components, and the draft's own set, and names to the library's entries. A linked entry the library lacks is read from the author's
[user library](user-library.md), and a
note says it must be published first. A component without a name is called by its place ("Feature 2"), and a message's refs read as names.

For a draft opened from an entry (and its `<id>.components.json` when the form declares `components`), **round-trip loss** is also a problem:
any value of the original or its components that `toEntry(toDraft(original))` drops is listed by its path. The count never reads clean while the
form loses data.

## Round trip

`tests/fixtures/create/set-1.json` lists the set-1 fixtures by type. `tests/site/create/roundtrip.test.ts` opens each through its
form and writes it back: `name`, `summary`, `description`, and `stats` come back equal, and no value is lost. Every library entry of each
implemented type in `content/` is also run through its form, and `roundTripWithComponents` opens a library parent together with its listed
components and writes the set back equal. Each form's part keeps the test green as it takes over fields.
