# Create forms

The design that fixes what the five lenses of #925 found in the ten create forms, built by the plan #938. The findings, 117 after repeats, are in the [combined list](https://github.com/bardic-inspiration/ttrpg-library/issues/925#issuecomment-8002369740), and IDs such as A-1 or C-17 point to it. What is built is in [`docs/site/create.md`](../docs/site/create.md).

Building a section deletes it here and updates the docs in the same PR.

When all of it is built, an author can't lose work by typing or leaving a page, sees every problem the forms already know about, edits each kind of value one way, and gets a sound entry without knowing the rules by heart.

## How the lenses balance

The target is **8, not 10**, because the lenses pull against each other. Bugs are the exception: every one that can be fixed is. Elsewhere, when two lenses disagree, these rules decide. Each PR follows them, and a worker who meets a case they don't cover picks the choice that leaves the form simpler to use.

| Pull | Rule |
|---|---|
| One control per value, against a place that needs something else | Share the fields, their order, and how keys behave. The **layout may differ** where it makes the job faster: damage is rows in an action's card and a small form in text, from the same fields. |
| Less code, against meaning | Merge code that does the **same job**. Keep two pieces that only look alike, and name them apart. A merge that needs a flag per form is a sign to keep both. |
| Teaching the rules, against a calm page | Prefer, in this order: **start with the right value**, offer it in one click, warn, explain. A rule adds nothing to the page while it's kept. No panel gains more than one line of help, and no form gains a list of rules or SRD text. |
| A better moment in one form, against one more component | Use a component that exists, or give it a named layout ([components.md](../docs/site/components.md#reuse-extend-or-create)). A new one must serve at least two forms. |
| A complete fix, against new bugs | Leave out a finding whose fix costs more than it gives. [Left out](#left-out) says which, and why. |

## Principles applied

- **P2, fail closed:** a text that can't be stored as typed is caught by a test, not printed with stray marks.
- **P3, one source:** lists come from the ruleset, and the form, the estimates, and the page read a roll with one parser.
- **P5 and P7:** a suggestion never changes a value by itself, and the author can always break a rule on purpose.
- **P6:** the form prints a line through the page's own template helpers.
- **P11:** no new data is loaded with the page.

## Where things are

A create page is at `/dnd-5e-2024/create/<type>/`.

| Part | What it is |
|---|---|
| **Header** | The page's name, Undo, Redo, Save, More, the problem count, and links to the first problems |
| **Sheet** | The entry's page, edited in place. Pressing a line opens its **card** |
| **Card** | A small panel over the sheet with one line's or one paragraph's fields; on a phone, a dialog from the bottom |
| **Margin** | Beside the sheet, or under it on a phone: Problems, Entry, Rules data, Balance (a creature), Stat blocks, Nearest |
| **Text editor** | Every box of rules text. `/` inserts, `@` links |
| **Chip in text** | A link, a value, or a blank to fill, shown as a small pill inside the text |
| **More** | Download, Copy JSON, Parts, Fork, Compare, Start from, Rescale, Drafts |

Paths below are under `site/src/`: `c/` is `components/create/`, `f/` is `rulesets/dnd-5e-2024/forms/`.

## Every part

Each PR that builds a section below:

- starts with a failing test for each bug it fixes, and names the finding's ID in the PR, not in code
- converts every consumer it touches, and deletes what it replaced
- keeps the round trip over the library green
- reruns the evaluation aid its issue names, and gives the before and after in the PR
- leaves the ten tasks of `scripts/evaluate-create/tasks.ts` at **no more interactions in total than round 1 (315)**

## Values and their controls

A value is an object when something depends on it, it changes with the entry, or the author will want its control back.

| Value | Where | Control, to add and to reopen | Stored | Built by |
|---|---|---|---|---|
| Damage, dice | Creature text | **Damage form** | `{dmg:…}`, as today | #949 |
| Damage, dice | Any other text | The same form, opened by pressing the words | Words, as today | #949 |
| Damage | An action, a weapon | The same fields, as rows in the card | `damage[]`, `weapon.damage`, as today | #949 |
| Save DC, attack bonus, ability modifier | Creature text | An ability, the number it gives, and any adjustment; “fixed” for a DC no ability gives | `{dc:…}`, `{dc=…}`, `{atk:…}`, `{mod:…}`, as today | #950 |
| Area | Any text; whom a creature's save targets | **Area form** | Words with the shape linked, as today; `save.targets` stays plain words | #950 |
| Area | A spell's Range line | The same form | `range.area`, with **two new optional fields**, `width` (Line) and `height` (Cylinder) | #950 |
| Condition | Any text | The list of conditions | `{ref:condition/…}`, as today | #950 |
| A whole attack, a breath, an item's charges | – | Never text. Their `/` phrases go | – | #951 |
| Ability, skill, damage type, size, duration, distance, count | Any text | A word, once picked | Words, as today | – |

## Kinds of field

Built by #951, but `line`, which is #952. This settles #928.

A phrase in `skeletons.json` names the kinds it suits; the default is `rules`.

| Kind | Fields | `/` offers |
|---|---|---|
| `rules` | Features, options, traits, benefits, actions, effects | Blocks, values, and the type's phrases |
| `higher-level` | A spell's higher-level slot and cantrip upgrade boxes | Its own phrase first, then blocks and values |
| `note` | Multiclassing, Prerequisite, last-charge text, Utilize, Craft, a spellcasting note | Blocks and values |
| `lore` | Descriptions and introductions | Blocks |
| `line` | A casting trigger, a starting equipment line | Links only, on one line |

## Store text as it is shown

Built by #939.

`serialize` and `parse` in `site/src/lib/create/markdown-subset.ts`. For any document the editor can hold, `parse(serialize(doc))` is that document in its **settled** form, and nothing prints that the author didn't type.

| Case | Stored as |
|---|---|
| Line break at the end of a paragraph, list item, or cell | Nothing (A-1) |
| Marks on a space at either edge of a run | The space goes outside the marks. A run of spaces alone has none (A-5) |
| A mark's edge Markdown can't close there, such as bold ending in a period right before a letter | The edge moves off the punctuation |
| A line, at the start of a block or after a break, that would read as a list, heading, or quote | Its marker escaped as Markdown reads it: `2\.`, `1\)`, `\-`. Leading spaces go first (A-6, A-8) |
| A line break in a table cell | A space. Shift+Enter in a cell does nothing (A-7) |
| Typed `{`, `}`, `‹`, `›`, `~~` | Escaped, so they come back as typed. Check that `lib/check/text.ts` and `renderMarkdown` read the escape as a literal; where the text rules refuse one, their message stays (A-31) |
| Two paragraphs in one list item | A loose item, with its blank line |

**Settled form.** Add `settle(doc)` beside `serialize`: no blank paragraph, no trailing break, adjoining lists of one kind joined. The editor replaces its document with the settled one when focus leaves it, as one step that Undo skips (A-32).

**The sheet's first list.** A trait or action whose text starts with a list prints the name on its own line, then the list (A-22). Fix it where the name is joined to the text, so the detail page and the sheet agree.

**Paste.** The schema's marks also read `b`, `i`, and `font-weight` and `font-style` in a style attribute. A pasted cell with two paragraphs becomes one, with a space (A-26). Lines from a PDF that end without punctuation, each its own paragraph, join into one.

**Order:**

1. Move lens A's document generator (`scripts/evaluate-create/random.ts`) or a small one of its own under `tests/support/`, and write the property test. Watch it fail.
2. Rewrite `serializeInline` and `serializeBlock`, then `parse` where it must match.
3. Add `settle`, and call it on blur.
4. Fix the sheet's first list, then paste.

**Makes false:** `docs/site/create.md` “The rules-text editor”: what is settled when focus leaves.

## Make the text editor's menus and panels always open and close

Built by #940.

In `RulesTextEditor.tsx`, `rules-text-schema.ts`, and `SlotEditor.tsx`.

- **Plugin state.** The open chip and the dismissed trigger move from `useState` into one ProseMirror plugin, mapped through each transaction. A chip that is deleted closes its panel; a dismissed trigger is forgotten once its character is gone, and dismisses only itself (A-13, A-18).
- **Focus.** A panel takes focus when it opens, on its first control of any kind: today a form with no box, such as Cantrip upgrade, never does, so Escape doesn't reach it. When focus leaves a panel for anywhere but its own menus, it closes (A-13, A-14).
- **Trigger** (`menuTrigger`): after anything but a digit. After a letter, `/` stays open while the query is empty or starts a word of an item's label, so “and/or” is text (A-2).
- **The value box (E-6).** From reading the code: Enter closes the panel and moves focus without stopping the key, so the text takes the same Enter; and nothing writes the value on close. Confirm that first. Enter stops the event. Closing by Tab, Done, or a press elsewhere writes a valid value; Escape leaves the old one.
- **Typing after a value chip** puts a space first when the key is a letter or a digit. Not after a link, whose “s” is its plural (A-3).
- **Tables.** Backspace in an empty table, or at the start of the block after one, selects the table; a second press deletes it. Delete does the same from the block before (A-4). The table strip stays until the press that leaves it is over, so the button under the pointer gets it (A-19).
- **Marks.** A chip goes in with the marks in force (A-20).

**Order:**

1. Write the failing tests, E-6 first.
2. Add the plugin state, and derive the panel and the menu from it.
3. Focus and closing, then the trigger, then the rest.

**Makes false:** `docs/site/create.md` “The rules-text editor”: where `/` and `@` open.

## Never lose a draft

Built by #941.

In `c/CreatePage.tsx` and `lib/create/drafts.ts`.

- **Unnamed drafts (A-9).** Autosave drops its wait for a name. An unnamed draft is kept as `untitled`, then `untitled-2`; its first Save still moves it to the id of its name. A blank page with no edit writes nothing.
- **Address (A-15).** The first autosave or save sets `?draft=<key>` with `replaceState`, in place of `?from=`. A copy that hasn't been edited keeps `?from=`.
- **Two tabs (A-10).** The page remembers when its record last changed (`changedAt`). Before each write it compares that with the store; the storage event does the same at once. When the store is newer, this tab stops writing and shows a notice under the header: “This draft was changed in another tab.” **Load that version** reads it; **Keep both** saves this tab's as a fork. Nothing is merged.
- **Delete (A-16).** Deletes at once, with a toast: “Deleted Cinder Hound.” and **Undo**, through `showToast`'s `action`. Undo writes the whole record back: both slots, their dates, and `forkOf`.
- **Start from (A-29).** On a draft with content, the dialog says what it will replace, in one line, and that Undo brings it back.
- **Save (E-22).** The toast reads “Saved Cinder Hound” with a link to Your library. The header names the draft once it has a name.

**Order:**

1. Failing tests for each finding.
2. Autosave and the address, then the two-tab check, then Delete, Start from, and Save.

**Makes false:** `docs/site/create.md` “Drafts” and “Saving”: an unnamed draft is kept, the address, two tabs. `docs/site/user-library.md` if it says when a record is first written.

## Show every problem from the first visit, in a player's words

Built by #942.

- **All checks at once (A-11, B-20).** `runChecks` in `lib/check/index.ts` takes `{ full: true }`, which only the create page passes. It goes on past a failed envelope to the stats, and past a failed schema to the ruleset's checks. A ruleset check that can't read half-filled stats adds nothing (as `checkedLinks` does). An issue at or under a path the schema already reported is dropped, so one mistake is one problem. Without the option the result is unchanged.
- **The creature's link check (B-10).** `draftProblems` runs a type's link checks whether or not its form names `links`, and gives them a name lookup over the library, which finds nothing today. A creature's spell typed as “Fireball” is then a problem in the form too.
- **Problems and Notes (E-16).** An error is a problem: counted, in the header's links. A warning is a note: under its own heading in the panel and the dialog, with a neutral count. “No problems” means no errors.
- **Deliberate changes (E-15).** A note, worded as fine: “Rend: attack bonus is 2 above the rules' +7. Leave it if you mean it.” Nothing is stored. The same for a fixed DC and a ritual cantrip.
- **Words (B-21).** The 16 messages in `messages.naming` of `rules-round-1.json`, and the paths before them (“Sizes 1 height”, “Actions 2 adjust”), read as the sheet does: “Size: add a height”. Say what to do as well as what's wrong, for the 13 lens E lists. Reword in `problem-text.ts`, by the check's message; the validator keeps its own words, which a pull request needs.
- **The right control (A-25).** A problem's index is mapped past the blank items `prune` leaves out, so its link opens the item it names.

**Order:**

1. Failing tests: the Troll with 2.7 hit dice and no Author; a spell typed as text.
2. `full`, then the link checks, then levels, then words, then the index.

**Makes false:** `docs/site/create.md` “Problems”; `docs/content-model.md` “Validation” only if it describes the stages.

## Keep the values a form writes right (spell, item, equipment, numbers)

Built by #943.

- **Variants (A-12).** `startVariants` moves the cost, weight, and weight note into the first variant; the second starts at the same cost. Remove variants gives the first one's back to the entry.
- **Versatile (B-15).** Starts one die up from the weapon's damage, and follows the damage until the author sets it: while it equals the old step up, it moves with it.
- **Changing the group (B-15).** Armor: `dex` and `dexMax` follow the new group (Light all, Medium at most 2, Heavy none), from the group and not by hand. Weapon: a Ranged group starts Ammunition with its range, unless the weapon has Thrown; a Melee group drops Ammunition.
- **Cantrip and leveled (B-11).** Text the new level doesn't use keeps its box, marked “Not used by a cantrip” (or “by a leveled spell”), with an × and a button that moves it to the other box. It never becomes an error without a control.
- **Whole numbers (A-24).** `Scrub` rounds a typed number to its `step`. A control that takes a fraction (a weight, a cost) says so with a `decimal` prop; go through all 28 that lens A lists.
- **Off and on again (A-30).** Cantrips, M, Costs GP, and Requires attunement remember what they held while the page is open. One small hook, `useKept`, in `c/page/`, for all four.
- **+ Spells (E-8)** opens the card with its search focused, and adds no empty row.
- **Damage in a new spell (E-13)** starts at 1d10 for a cantrip, and at the level's own row of `balance.json` for a leveled spell.

**Order:**

1. A failing test for each.
2. Equipment, then spell, then item, then `Scrub`.

**Makes false:** `docs/site/create.md` “The equipment form”, which says variants clear the cost and weight, and “The spell form”.

## Keep a class's, subclass's, and species' parts in step

Built by #944.

- **Linking a new part (A-17).** `ownParts` in `CreatePage.tsx` reads the built components, which have ids, in place of the drafts, which don't until a save. When a part is renamed, `assignIds` rewrites the links to it in the draft's text too.
- **Renaming a list (B-18).** Renaming an option list, or a class table's column, renames it in every grant and option cost that names it, in the same step of Undo.
- **Changing a grant's kind (A-27)** keeps only fields that mean the same in both. `count` of skills isn't `count` of spells: `rules-fields.ts` marks what a shared name means.
- **Level order (E-11).** A new feature, and one whose level changes, goes to its place by level. Features at one level keep the author's order. Its card stays open on it.
- **Plurals (A-33).** `plural` in `lib/wording/grammar.ts` adds “es” after s, x, z, ch, and sh. This also corrects published pages.
- **Taking a part (B-19).** `takePart` swaps the source creature's short name in the text for the draft's, or for “the creature” when it has none.

**Order:**

1. A failing test for each.
2. Grammar first, then parts, then lists and grants.

**Makes false:** `docs/site/create.md` “The class form” and “The parts bin”, which says a part is copied unchanged.

## One reader and writer for every form

Built by #945.

| New | Holds | Keep the version from |
|---|---|---|
| `lib/create/pick.ts` | `pick` and `each`: copy named properties of an object, or of each in a list. A value that isn't an object gives nothing | `f/item.ts` |
| `f/envelope.ts` | `entryDraft` and `draftEntry` for an entry's own fields; `partDrafts` and `partEntries` for a component's; `envelopeControl(message)`, the lines all ten `controlOf`s share | `f/condition.ts`, `f/class-option.ts` |

- Each form passes only its stats, and **keeps its own list of properties**: that list is how the round trip finds a loss.
- Each form keeps its own `controlOf` patterns. Only the shared lines move (D-14); one table for all ten was considered and left out.
- **Panels (D-16).** `marginPanels` replaces `margin` with `marginTitle`. `SpellMargin` and `ItemStatBlocksMargin` become one.
- **Leftovers (D-17).** Remove the exports nothing uses (`AbilityId`, `isSavedDraft`, `signedText`), the props lens D lists that nothing gives, and the phrases `list.noneYet` and `class.progressionPbValue`. Leave `layout: 'page'`, exports only tests use, and `TextField`'s props, which #960 settles.

**Order:**

1. Extend the schema comparison first so the merge is guarded.
2. `pick`, then the envelope, form by form, simplest first: condition, feat, background, equipment, spell, item, creature, species, subclass, class.
3. Panels, then leftovers.

**Makes false:** `docs/site/create.md` “Form modules”: `margin` and `marginTitle` go.

## Take lists and printed words from the ruleset

Built by #946.

- **Lists (D-2).** The 34 lists in lens D's comment read `phrases.json` through `wording.ts`, `tables.json` for challenge ratings, and the rules entries for weapon properties and masteries. `SPEED_ORDER` and `SENSE_ORDER` come from the ruleset's `lib/creature.ts`.
- **Kept by hand**, because the order or the words are the form's: `WHILE_WORDS`, `WEAPON_WORDS`, `ARMOR_GROUPS`, `SPEED_MODES`, `ARMOR_WORDS`, an action's kinds, `HEIGHTS`, and `ARMOR` until #953.
- **Lines (D-5, D-6, D-7).** `formatStartingOption`, `itemSpellLine`, and the five copies of `signed` give way to `startingEquipment`, `spellLine`, and `derive.ts`'s `signed`. Text stored by a slot keeps a plain hyphen.
- **Helpers (D-13).** Merge the ones whose copies could disagree: a challenge rating's text, the dice patterns, a ref's name when none is known. A one-line helper that a merge would make harder to read stays.

**Order:**

1. A test that compares each picker's options before and after.
2. Lists, then lines, then helpers.

## Number and dice boxes that behave alike

Built by #947.

| Try | Every number |
|---|---|
| Up, Down | One step, also right after a click |
| Shift with them | Ten steps |
| Escape | The number it had. The card stays open |
| Emptied, then left | The number it had |
| Past its limit | The limit |

- `Scrub` gains the arrows while its box is open. The slot form's plain number box becomes a `Scrub`.
- `DiceField` **keeps its own box**, which takes a whole roll typed in one go, and gains Shift, Escape, and a `max` (99 dice; a flat number up to what the schema allows: today it takes 99,999 charges).
- **Keys (C-12).** Escape closes the innermost thing open and nothing else, in every surface of lens C's table. Tab and Enter stay as they are: Tab taking a choice in `/` and `@` is worth more than sameness with a search box.
- **Die menu (C-11).** `Menu` puts focus on the first item, or the one in force, when it opens from the keyboard. This is the shared component, so the header's More gains it too.
- **Feet (C-22).** A spell's range steps by 5 in feet and by 1 in miles.

**Order:**

1. A table test of the cases above over each control.
2. `Scrub`, `DiceField`, the slot form, `Menu`, then the range.

**Makes false:** `docs/site/create.md` “Page forms” (`Scrub`, `DiceField`).

## Put the cursor where the author will type next

Built by #948.

- **Adding (E-7).** A card opened by an add focuses its first box and selects a placeholder name. One opened by pressing its line or a problem link behaves as it does now. On a phone the box gets focus, not Done. `setOpen` in `PageFormContext` takes the reason. “+ On a success” and every `GhostAdd` without a card focus what they added.
- **Removing (A-23).** Focus goes to the item that took its place, then the one before, then the add. One helper in `c/page/`, used by `EntryList`, `Row`, `RemoveButton`, and `Optional`.
- **Emptying a text (C-9).** An optional text keeps its box while it has focus, however empty, and has an ×. It is left out of the entry while empty. This covers an action's texts, a spellcasting note, and a tool's Craft.
- **Focus kept (C-23)** after Escape on a suggestion, Tab out of a long list, and Escape on the selection bar, which closes.
- **Skip link (E-24).** One “Skip to content” link, first in the site's shell, for every page. Locks and saves stay in the Tab order.

**Order:**

1. Failing tests, by keyboard.
2. The reason in `setOpen`, then the removal helper, then optional texts, then the skip link.

**Makes false:** `docs/site/create.md` “Page forms” (`GhostAdd`, `EntryList`); `docs/site/components.md` for the skip link.

## One damage form, which opens again

Built by #949.

- **`DamageFields`** (new, `c/DamageFields.tsx`): how many dice, which die, what's added, and the type, in that order. It serves four places, so each passes what it allows, as data:

| Place | Layout | Also allows |
|---|---|---|
| Creature text | `form` | An ability |
| Other text | `form` | A plain bonus |
| An action's damage | `row` | An ability, an adjustment, a fixed amount, a type in words, “when it applies” |
| A weapon's damage | `row` | A fixed amount |

- **Reopening.** A slot's spec gains `read(text)`, the inverse of `text(values)`. A token's chip and a filled slot open the same form through it, and the form's button says **Insert** or **Update**.
- **Creature text.** “Damage roll” in `/` opens the form in place of inserting a fixed roll. The box of code is gone for `dmg`.
- **Other text (C-8).** The editor marks “8d6 Fire damage” and dice as values: a decoration over plain words, like a rule mention, so the text stays text. Pressing it opens the form; Update replaces the words. **One parser:** `findRolls(text)` in the ruleset's `hints.ts` gives each roll and its place, and the estimates read it too.
- **The preview** in the form says both ways of reading it: “7 (2d6) Fire damage: 2d6, 7 on average”.
- **Typed damage (E-17).** In creature text, “3 (1d6) Fire damage” becomes a value when it's finished, as “DC 15” already does, and Backspace undoes it. The “use the token” message goes for what converts by itself.

**Order:**

1. `findRolls`, with the estimates moved onto it and their results unchanged over the library.
2. `DamageFields` and `read`, in the slot form.
3. Creature text, other text, actions, weapons, in that order. Delete `DamageRow`'s own controls.

**Makes false:** `docs/site/create.md`: “Slots”, “The editor in the forms”, “The creature form”; `docs/site/components.md` if `slotEditor` changes shape.

## Reopen a DC, an attack bonus, an area, and a condition

Built by #950.

- **DC, attack bonus, modifier (C-6).** `/` offers each once and opens a form: the ability, each with the number it gives now, and the adjustment. A DC also has **Fixed**, for `{dc=…}`. Pressing the chip opens it again. `Adjusted` and its ability pick move from `f/creature-fields.tsx` to `c/page/`, and the action's card uses the same. The proficiency bonus has nothing to edit, so its chip has only its ×. `SLOT_KINDS` gains `save-dc` and `modifier`, for creatures.
- **Condition (C-14).** A link to a condition opens the list of conditions; any other link opens the search.
- **Area.** The area form opens again on its words, by the reading in #949. A creature's save targets offer it, and stay plain words.
- **Range line (C-19).** The form's fields sit on the line. `spell.schema.json`'s `range.area` gains `width` (only for a line) and `height` (only for a cylinder): optional integers, at least 1. The page prints them when given: “120 feet (60-foot Line, 5 feet wide)”. No entry changes.
- **Blanks (A-21).** The creature sheet prints an unfilled blank as “‹Ability›”, as the other forms do: `settled` in `creature-sheet.tsx` takes the braces off tokens only.
- C-5, the contract, is met once this and #949, #951, and #952 are in.

**Order:**

1. DC, attack bonus, modifier; delete the box of code (`rte-chip-edit`).
2. Condition, then area in text.
3. The schema, types, page words, exporters, and the Range line.

**Makes false:** `docs/rulesets/dnd-5e-2024.md` (the spell's range), `docs/site/create.md` “Slots”, `docs/rulesets.md` if it lists slot kinds.

## Offer each text the phrases that suit it

Built by #951.

- **Kinds of field (C-20).** `RulesField` takes `kind` (`rules`, `higher-level`, `note`, `lore`) in place of `lore`, by [Kinds of field](#kinds-of-field). A phrase in `skeletons.json` may name `fields`; without it, it is for `rules`. `snippetsFor(skeletons, type, kind)` puts the field's own phrases first.
- **Phrases that go (C-2):** `attack-with-rider`, `recharge-breath`, and `charges-and-recharge`. An action has fields for the first two, and an item has fields for the third. Searching “attack” or “breath” in a creature gives one line, not an item: “Attacks are added under Actions.”
- **Search (E-3, E-9).** Items rank by where the label matches: its start, then a word's start, then the hint, then `keywords`, a new optional list on phrases and values. “save”, “half”, “fire”, “dex”, “heal”, and “hurt” find something. With nothing found the menu stays, saying so, until a space.
- **One row lit (E-2).** The pointer moves the highlight that Enter uses. In `OptionList`, so every list gains it.
- **Starting values (B-12).** `slotSpecs` gets the draft's stats: “above” starts at the spell's level, and the die at the one the effect deals. A cantrip's upgrade phrase does the same.

**Order:**

1. `fields` and `keywords` in the skeletons and their check.
2. `kind` on every rules text of the ten forms and the stat block editor.
3. Search, the highlight, then starting values.

**Makes false:** `docs/site/create.md` (the kinds of field, and what each offers); `docs/rulesets.md` (`skeletons.json`).

## Links in one-line texts, and one list of links

Built by #952.

- **One line (C-7).** The text editor gains a `line` layout: one paragraph, links only, Enter does nothing, sized as `EditText` is. `EditText` takes `links` to use it. For a casting trigger and a starting equipment line written as text.
- **`RefList` (C-17, D-11).** Moves from `RulesDataEditor.tsx` to `c/page/RefList.tsx`: a row is a `RefPick`, a note, and an ×, over a `RefSearch`. It gains an optional count, plain-text rows, and one more control in a row (a spell's uses a day). It replaces `EquipmentRefs`, the rows of `StartingEquipmentCard`, `RefRows`, `SpellRows`' rows, and a class's tools.
- **Kept as they are:** a class's spell list by level, a spell's classes, and short fixed sets as chips.
- **Recharge (C-4).** The two controls stay apart. The item's becomes `ChargesRecharge`, and both read **when** first, then how much. See [Intentionally separate](#intentionally-separate).
- A creature's condition immunities become chips, as its damage immunities are.

**Order:**

1. The `line` layout and its two places.
2. `RefList` in its own file, then each consumer, then delete `RefRows`.
3. Recharge and condition immunities.

**Makes false:** `docs/site/create.md` “Page forms” (`RefRows` goes, `RefList` and `EditText` change) and “The item form”.

## Suggest a creature's AC, and say what its damage leaves out

Built by #953.

- **`armorAc(stats, rules)`** (new, in `rulesets/dnd-5e-2024/`): the AC from the armor and shield the AC line names, or else those in the gear, by each one's formula in the equipment rules, with DEX. Natural armor and anything unknown give nothing. Homebrew armor in the library counts.
- **The chip (B-1).** Beside AC, when the two differ: “Chain shirt and shield give 17”. Its popover says how, and **Use 17** sets it. `SuggestionChip` gains the kind `armor` and an optional value to apply, which other chips can use later. A locked AC shows no button.
- **Gear (B-4).** Picking armor or Shield beside AC adds it to Gear when it isn't there. Taking it off AC leaves Gear alone.
- **Which way (E-19).** The CR chip says it on its face: “AC 12 is below CR 1's 13”. It waits while the armor chip shows, so the page never gives two answers.
- **Rescale.** It leaves an AC that comes from armor, and says so in its list.
- **Damage per round (B-2).** One line under the number: “Not counted: Fire Aura (3d6), 4 spells.” It reads prose with `findRolls` from #949. When all of a creature's damage is in prose, the line shows in place of nothing. The estimate doesn't change. A CR 0 creature's XP counts damage in prose (`xpFor`).

**Order:**

1. `armorAc`, checked against the library.
2. The chip and its button, Gear, then Rescale.
3. The Balance line and XP.

**Makes false:** `docs/site/create.md` “Suggestions”, “The creature form”, and “Rescale”; `rulesets/dnd-5e-2024/guidelines/creature.md` only if it says how AC is chosen.

## Start creatures, spells, and items from the right values

Built by #954.

| Form | The form | Rule |
|---|---|---|
| Creature | Naming an attack for a weapon in the equipment rules offers **Use Longsword**: its die, type, reach or range, and ability, and adds it to Gear. The number of dice stays the author's | `weapon-numbers`, `attack-gear` |
| Creature | Hover goes when Fly does | `hover-fly` |
| Creature | “Shows save DC” and “Shows attack bonus” start from what the spells do | `spell-attack-shown` |
| Creature | A new saving throw starts with “Half damage.” on a success | `save-success` |
| Item | The rarity chip reads the Rules data's bonuses, then the text's. Armor has its own column in `balance.json`, `armorBonus` (+1 is Rare) | `modifier-rarity`, `armor-rarity` |
| Item | The chip speaks at **one** step off for a plain +1, +2, or +3, and at two for the rest, as today (E-14) | |
| Item | + Save DC starts from the spell's level, or from the attack bonus when there is one; and the other way around | `dc-level`, `dc-attack` |
| Item, spell | The guideline's two notes go in a chip's reason, not on the page: attunement at +2 or a level 3 spell, and Concentration for damage that repeats | `attunement-power`, `repeat-concentration` |

**Order:**

1. Check E-14's rule on the library first. If a plain bonus would show the chip on more than 5% of the SRD items that have one, keep two steps and say so in the PR.
2. The starts, then the weapon offer, then the chip.

**Makes false:** `docs/site/create.md` “Suggestions”, which gives the rarity chip's rule; `docs/rulesets.md` if it lists `balance.json`'s columns.

## Start classes, origins, and feats from the right values

Built by #955.

| Form | The form | Rule |
|---|---|---|
| Class | While a class has a feature past level 4 and no Ability Score Improvement, one faint **+ Ability Score Improvement**, like the subclass feature's add. It takes levels 4, 8, 12, and 16. **+ Epic Boon** at 19 once there is a feature past 16 | `asi`, `epic-boon` |
| Class | + Spellcasting starts from the primary ability, when that is INT, WIS, or CHA | `casting-ability` |
| Species | The height follows the size, while it is still a size's usual one. The second size leaves the first out | `species.height`, `species.sizes` |
| Background | A tool that has kinds turns on “Choose one kind” | `tool-choose` |
| Background | Beside each equipment option, faintly, what it's worth: “62.5 GP”. An item with no price gives “44 GP and a Prayer Book” | `package-worth` |
| Feat | Choosing a category sets its level, and Fighting Style its prerequisite, while the author hasn't set them | `category-level`, `fighting-style` |
| Feat | For a General feat or an Epic Boon without one, **+ Ability Score Increase** writes the benefit and its Rules data together | `feat.increase`, `increase-data` |
| All with Rules data | One line at the panel's head: “A character sheet reads these, not the text.” | `feature-data`, `trait-data` |

The two features' words come from the ruleset's phrase book, short, linking the feat. They aren't a copy of the SRD's paragraph.

**Order:**

1. A failing test for each row.
2. Species and background, then feat, then class.

**Makes false:** `docs/site/create.md`: the five forms' sections, a clause each.

## Warn when an entry contradicts itself

Built by #956.

In `rulesets/dnd-5e-2024/checks.ts` and `equipment.ts`, level `warning`. Lens B's rule list (`scripts/evaluate-create/rules.ts`) has each rule's source and test.

| Type | Warns when |
|---|---|
| Creature | AC is under 10 + DEX · Multiattack names an attack it doesn't have · a damage type is in two defense lists · extra uses in a lair, with no lair · a long range isn't over the normal one |
| Spell | “above N” isn't its own level · the text's area isn't the Range line's · Instantaneous, but “for the duration” · “within range” of Self or Touch |
| Item | A casting costs more charges than it holds · the text counts other charges than it has · armor made from no armor, or a weapon from no weapon (ammunition counts as one) · Cursed, with no curse in the text |
| Equipment | Versatile and Two-Handed · Light and Heavy · Loading without Ammunition · Nick without Light · a Ranged weapon with no Ammunition or Thrown |
| Class | Its two saves aren't one of DEX, CON, WIS and one of STR, INT, CHA · cantrips or prepared spells fall as the level rises · it lets a player choose more skills than it lists |

- Words are a player's, and say what to do: “Bites with a Multiattack of three, but has no Bite. Rename it, or add the attack.”
- Setting level 1's cantrips on a class raises the levels after it that were lower, so the form doesn't cause the fall itself.
- **Not built**, from lens B's 33: `ac-gear`, `attack-in-prose`, `recharge-name`, `swarm-size`, `components`, `consumable`, `attune-text`, `reach`, `columns-fall`, `multiclass-training`, `spell-levels`, `feat-note`. `spell-ref` is in #942.
- **Guidelines** (`guidelines/item.md`). The recharge line matches the SRD, where most items give back more than half: “usually about half to all of `max`”. Attunement at +2 or a level 3 spell reads as usual, not required.

**Order:**

1. Each warning, with a passing and a failing case.
2. Run them over the library.
3. Words in the forms, and each one's control.
4. The guideline.

**Makes false:** `docs/rulesets/dnd-5e-2024.md` “Consistency checks”.

## One set of parts for every card

Built by #957.

- **`Field` (D-3).** The creature's own goes; `c/page/Field.tsx` serves all ten. Where its cards need several controls on a line, `Field` gets a named layout, not a prop per case.
- **`ChipSet` (D-8).** One, in `Chips.tsx`, with a `max`, and picks kept in the list's order. It takes the ten groups built by hand, unless a chip there does more than turn on and off.
- **`Optional` (C-10).** For a value with one or two controls: an area, a long range, the most DEX adds, a second size, Repeatable, Craft. It gets a stacked layout for prose. **Kept:** a dash for none in Speed, Senses, and daily uses; the V, S, and M chips; empty notes. The creature's `Optional` is renamed `DashNumber`.
- **Order (C-15).** ↑ and ↓ where order is printed: an action's damage rolls, a class table's columns, starting equipment options, and variants. Not elsewhere.
- **Words (C-18).** Lens C's table, for these: **Remove** in a card and × on a line, **Delete** only for a draft; “+ Trait”, the singular thing added; full ability names in a list and STR on a chip; **Done** where edits are already in, **Cancel** where they aren't, **Close** to read.

**Order:**

1. `Field`, then `ChipSet`, then `Optional`, each with all its consumers.
2. Order, then words.

**Makes false:** `docs/site/create.md` “Page forms” and “The creature form”; the style guide's Page forms.

## Edit a class's training in one place

Built by #958.

- **Training (D-4).** The margin's Rules data drops `training.start`. The sheet's cards keep it, chips and **Printed as**. The margin keeps `training.multiclass`, built from the same part, so a group can't be there twice.
- **Features (D-15).** `FeatureList` in `c/page/`, from `subclass-sheet.tsx`'s, serves both forms, with the allowed levels and the extra add as props. `setRules` in `FeatureCard` serves a trait too. One `componentAt`, by list path and type.
- A problem at `training.start` leads to the sheet's card.

**Order:**

1. The features list, then training.

**Makes false:** `docs/site/create.md` “The class form”: training is edited on the sheet.

## One Compare, and one way to take a part

Built by #959.

- **`CompareDialog` (D-10)** opens from Nearest too, with the neighbor as its other side. `Neighbours` loses its own.
- **Drawing (A-28, E-25).** `EntryWithParts` draws a class, subclass, or species with its page template's parts, or, where that needs the build, as text with its links named and its tables drawn. No id and no Markdown shows. Names of changed fields read as names: “regains Hit Points”.
- **Parts.** Borrow in Nearest opens the parts list `PartsBin` draws, for that entry. Both say **Take**, and Take leaves the dialog open with “Taken”.
- **Challenge rating (C-21).** Rescale and Start from use one `ListPick`. The sheet keeps its number to drag.
- Start from's text and first box get the dialog's own spacing.

**Order:**

1. `EntryWithParts`, then `CompareDialog` from Nearest, then the parts list, then the rating.

**Makes false:** `docs/site/create.md` “Fork and compare”, “Suggestions” (Neighbours), and “The parts bin”; `docs/site/user-library.md` if `EntryWithParts` changes a submission's view.

## Edit an embedded stat block with the page's controls

Built by #960.

- **Controls.** `StatBlockEditor` uses `EditText` for printed lines, `Scrub` for scores, and `EntryList` for traits and actions.
- **A list inside a card** opens its item **in place**, under its line, one at a time. `EntryList` gets the layout `inline` for it; a second card would hide the first on a phone. The grant editor in a trait already works this way, so follow it.
- **`fields.tsx` goes.** `TextField`'s check for an SRD name moves to `EditText`, as `name`. `ArchetypeDialog` and `CompareDialog` use `ListPick`. `NumberField` stays for the calculator and the hex crawl. `RepeatList` is then used only by the style guide: leave it and its tests, and say so in the PR, since removing them is the owner's call.
- It still edits a printed stat block, not a whole creature.

**Order:**

1. `EntryList`'s `inline` layout.
2. The stat block editor, then the two dialogs, then delete `fields.tsx`.

**Makes false:** `docs/site/create.md` “The stat block editor” and “Page forms” (`EntryList`).

## Keep help and Save in view

Built by #961.

- **Start from (E-20).** On a blank creature, one line under the header: “Start from a type, role, and challenge rating”. It goes at the first edit, and stays in More. Parts opens on its search with a line that says what it's for.
- **Required values (E-10).** A required value that's missing reads as a prompt in the type's color (“Choose a height…”), not as a faint add.
- **Empty texts (E-21).** An empty box shows “Type / for blocks and values, @ to link” before it's pressed, not only after.
- **What a control does (E-18).** A title and an accessible description, in a few words, on the ones lens E lists: “from DEX”, a save's chip, “Prose calls it”, the locks, “Tools count too”. Where a word can be plainer, change it instead. No help icons, and no paragraph.
- **On a phone (E-23, B-22).** The header's row of buttons with the problem count stays at the top as the page scrolls. The count opens the list, and a problem leads to its control.
- **Marked controls (B-22).** A control with a problem has an error underline and `aria-invalid`, once the author has edited the entry. A value that is only missing isn't marked: it's already a prompt.

**Order:**

1. The phone's header, then marks, then the rest.

**Makes false:** `docs/site/create.md` “The create page” and “Page forms”; `docs/site/components.md` if `PageHero` gains a layout.

## Tell links from values, and tidy the type

Built by #962.

- **Links and values (C-13).** On a create sheet, a link looks as it does on the entry's page. A value has the dotted underline, in `--create-accent`. A line that opens a card shows its edge faintly at rest on a touch screen, and on hover or focus elsewhere. In tokens (`--create-*` in `tokens/components.css`), not per form. Values the editor marks inside text (#949) use the same underline.
- **Trait names (E-4).** `Base.astro` loads `@fontsource/alegreya/700-italic.css`, so the browser stops faking it. It's a file more only on pages that print bold italic; say in the PR what it weighs.
- **Skills (E-5).** “Animal Handling” and “Sleight of Hand” fit on one line at 1440px.
- **Level track (E-26).** At 390px a cut cell or a fade at the edge shows that it scrolls, and it opens scrolled to the class's next empty level.

**Order:**

1. The underline tokens, checked in both themes; then the rest.

**Makes false:** `docs/styling.md` if it describes links on a create sheet.

## Round 2 of the five lenses

Built by #963.

- Use agent-kit's `evaluate` skill with [`docs/evaluation.md`](../docs/evaluation.md), set 1, and the scripts of round 1, on the built integration branch. Five lenses in one session is too much: score one, post it, push its results, and hand over to a fresh session for the next.
- Scores read `was → now`. A score moves only with new evidence.
- **Judge the ★ conditions first**, then the scores by the [balance rules](#how-the-lenses-balance): each criterion averages 8, and nothing is under 7.
- **Balance.** Beside the scores, report what the changes cost: the ten tasks' interactions (315 in round 1), the height of each blank form, the lines of code in the create folders, the number of components, and the share of SRD entries that show a chip or a note. A lens that gained by making one of these worse is a finding.
- Leave approved exceptions out of lens C's 95%.
- Where an aid pinned a bug or a control that's gone, update the aid. Fix nothing else.

**Order:**

1. Rebuild and rerun each lens's scripts. Write `tests/fixtures/create/<lens>-round-2.json`.
2. Score, then post.
3. Tick the plan's Done when, or list what fails with its number.

**Makes false:** `scripts/evaluate-create/README.md`, for any aid that changed.

## Intentionally separate

| What stays | Why |
|---|---|
| A creature's recharge and an item's | One is a d6 range or a rest, the other an amount and a time. They share a label and the order they read in. Lens C's contract named one control; two are clearer than one with a mode |
| Speeds, senses, and daily uses, with a dash for none | Several small numbers in one card. Typing over a dash is quicker than adding each one |
| Damage as rows in an action's card | An action often has two or three rolls, and rows show them together |
| `DiceField`'s box | It takes “8d6 + 2” typed in one go, which a scrubbed number can't |
| The V, S, and M chips, and a CR you drag on the sheet | They print as the page does |
| The two `CostField`s | A price in coins, and a count of what a class spends. The class's is renamed `OptionCostField` |
| `RefSearch` beside `Combobox` | It also offers a short set before typing, and takes plain text (M-16) |
| Each form's list of its properties | It's how the round trip finds a loss |
| Item modifiers and the Rules data editor | Two shapes in the schema |

## Left out

| What | Why |
|---|---|
| B-9: balance chips show on 13.1% of SRD creatures | The library's targets differ from the SRD's on purpose. A chip is advice, and #953 makes it say which way |
| E-12: `@` doesn't offer a creature's own actions | They have no page to link to, and the menu's title says it searches the library |
| E-27: five lines open a link when pressed on a link | Documented: a line's links are links |
| M-15: one table for every form's problem links | The forms differ. Only the part all ten share is merged (#945) |
| M-16, M-18 | See [Intentionally separate](#intentionally-separate) |
| 12 of lens B's 33 warnings | Each is rare, plain to see on the sheet, or prevented by a better start. They are named in #956 |
| Offers read from text: a material's cost, an item's charges and cast spells, bonuses for Rules data, a subclass's spell table; and hints for a weapon's dice and a background's tool | A chip each, on sheets that already have several |
| Reordering for every list | Added only where order changes what's printed (#957) |

## Not changing

- **Entries.** No file under `content/` changes. The one schema change is two optional fields.
- **Tokens, entry ids, and the validator's result.** `npm run validate` reports the same errors for every entry; #956 adds warnings, which the validator skips on SRD entries; its PR lists any homebrew entry they name.
- **`layout: 'page'`, and exports only tests use.** Removing them would remove tests.
- **The estimates' targets** in `balance.json`, apart from one new column for armor (#954).
