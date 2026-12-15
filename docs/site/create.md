# Create page

The create page opens an entry in a form, shows its stat block as the detail page does, and checks it with the
validator's own rules. Nothing runs on a server: a draft is an entry file in the browser's storage, and Download and Copy
JSON hand the author the file. It is built for the types whose registry entry has a [`form`](../site.md#type-registry): creature, spell,
and item, at `<ruleset>/create/<type>/`.

## The create page

`site/src/pages/[ruleset]/create/[type].astro` builds one page per such type and mounts
`components/create/CreatePage.tsx`. The page has:

- a **header**: the draft's name, the problems count (opens a dialog with the entry's JSON and its problems), Save, Download, Copy JSON, and a Drafts menu;
- a **section rail** from the form module's section list;
- the **form column**: an Author field, then the form module's fields;
- the **preview**: `StatBlockView` ([Templates](templates.md#templates)) rendered from the draft's entry, with `derived` from the ruleset module.

At 820px and below, the Form | Preview bar shows one at a time.

The page loads its own data, so no other page pays for it: the form module, the ruleset module, `data/<ruleset>/lookups.json`
(rules names the stat block reads), `data/<ruleset>/check.json`, and `library.json` (for names).

`?from=<id>` fetches `data/<ruleset>/<type>/<id>.json` and opens it as a new draft: the id gets a `-copy` suffix, the name is
unchanged, and `meta.source` becomes `{ "kind": "user" }`. `?draft=<key>` opens a saved draft. With neither, the page is blank.

## Form modules

A form module in `site/src/rulesets/<ruleset>/forms/<name>.ts`, collected by that folder's `index.ts`, holds the section list,
the form's fields, and two pure functions: `toDraft(entry)` and `toEntry(draft, meta)`. A draft holds the fields a form edits and
carries every other content field of the entry through unchanged, so a form never drops a value it doesn't yet edit.

## The creature form

`forms/creature.ts` holds the model and `forms/creature-form.tsx` the fields. The draft's `stats` are the creature's stored stats,
each property of `creature.schema.json` and of its `Action` copied by name (`CREATURE_FIELDS`, `ACTION_FIELDS`), so the model passes nothing
through: a property it doesn't list is lost, and the round-trip test over every creature in the library says so. A blank draft is
`blankStats()`. `toEntry` leaves out what the form left empty (blank text, an empty list or object), which the schema rejects;
`languages.spoken` may stay empty.

The sections, in rail order: Basics (name, summary, size, type, descriptors, swarm, alignment, short name, CR, lair), Defense (AC and
its note, hit dice, initiative, resistances, vulnerabilities, immunities), Speed, Abilities and saves, Skills, Senses and languages,
Gear, Traits, Actions, Bonus actions, Reactions, Legendary actions, Spellcasting, and Description. An action's fields follow its
kind: changing the kind drops the fields the new kind forbids and starts the ones it requires. Each list is a
[RepeatList](components.md#component-reference) whose collapsed line is the stat block's own rendering of the action. A ref field
picks from the library by name, and a field that allows plain text takes it. Prose fields are plain text areas.

## The spell form

`forms/spell.ts` holds the model and `forms/spell-form.tsx` the fields. As with the creature, the draft's `stats` copy each property of
`spell.schema.json` by name (`SPELL_FIELDS`), so a property the model doesn't list is lost and the round-trip test over every library
spell says so. The sections, in rail order: Basics (name, summary, level, school, classes), Casting (casting time and its trigger and
note, ritual, range and its area, components with the material's cost and consumption, duration), Effect (effect, and the higher-level
text for a leveled spell or the cantrip upgrade for a cantrip), Stat blocks, and Description. Changing the range or duration kind drops the
fields the new kind forbids and starts the ones it requires.

## The item form

`forms/item.ts` holds the model and `forms/item-form.tsx` the fields. The draft's `stats` copy each property of `item.schema.json` by name,
and of its parts (`ITEM_FIELDS`, `CHARGES_FIELDS`, `ITEM_SPELL_FIELDS`, `MODIFIER_FIELDS`, and the rest), so a property the model doesn't list
is lost and the round-trip test over every library item says so. The sections, in rail order: Basics (name, summary, category, base item,
cursed), Rarity and attunement, Charges, Spells, Effect, Modifiers, Stat blocks, and Description. The base item is a list of equipment
refs or an `any` list with an `except` list. Choosing the `varies` rarity starts two rarity variants, a RepeatList whose line reads "Rare (+2)"; any other rarity
writes none. A rolled charge count is text as printed. A spell is a library ref or plain text, with its charge cost, most charges,
save DC, and attack bonus. A modifier is one effect: a single value or one per variant, with the ability, weapon, and conditions its kind uses.
The Stat blocks section is the [stat block editor](#the-stat-block-editor).

## The stat block editor

`components/create/StatBlockEditor.tsx` edits the `StatBlock` shape of `common.schema.json`, as printed: the name and type line, each
printed line (AC, Initiative, HP, Speed, Skills, the damage lines, Gear, Senses, Languages, CR) as text, the six ability scores as numbers,
and Traits, Actions, Bonus actions, and Reactions as [RepeatLists](components.md#component-reference) whose collapsed line is the item's
own rendering. `forms/stat-block.ts` copies each property by name (`STAT_BLOCK_FIELDS`). Spells use it for their Stat blocks section, and the
item form will. The preview is the stat block's own `EmbeddedStatBlock` part, rendered with the rest of the entry.

## The rules-text editor

`components/shared/RulesTextEditor.tsx` is the one editor for prose. It shows the text as the detail page renders it, and stores the
[markdown subset](../content-model.md#text-fields) (`lib/create/markdown-subset.ts`; `serialize(parse(text))` is `text` for every prose field
in the library, a test). There is no toolbar:

- **On a selection:** Bold, Italic, Run-in heading (bold and italic together, the house style for a sub-section), and Link, which swaps the
  selection for a library ref.
- **At `/` at a line start or after a space:** blocks (bulleted and numbered lists, a table, a run-in heading) and the ruleset's tokens, each
  with its current value. **At `@`:** a search over the library, inserting a `{ref:…}`.
- **Chips:** a token shows its value through `renderToken`, a ref its name. Clicking one edits a token's value, checked as the ruleset
  reads it, or removes either. Typing "DC 15" and a space makes the fixed-DC token; Backspace undoes it.
- **Dice:** a roll such as "2d6" is drawn as the site draws it, one icon per die, and shows its text while the caret is in it.
- **An empty line** shows a faint hint of `/` and `@`.
- **Tables** are grids. While the caret is in one, a strip under the box adds and removes rows and columns, names the first header a die (icons), and adds or removes the table's title (a bold paragraph above it).

## Drafts

`lib/create/drafts.ts` keeps `{ [key]: { entry, updatedAt } }` under the local storage key `ttrpg-library:drafts`, keyed
`<ruleset>/<type>/<id>`, as the [Collection's store](collection.md#the-collection) does: every read and write is wrapped, storage
that is blocked leaves drafts for the page only, and a store that can't be read is reset to none.

## Saving

Save writes the entry to the draft store. The envelope comes from `lib/create/meta.ts`: the `id` is the slug of the name at the first
save and fixed after, `author` is the Author field (remembered in local storage), `createdAt` is the date of the first save, and
`meta.source.kind` is `user`. Download writes `<id>.json` and Copy JSON copies the same text: two-space JSON with a final newline.

## Problems

The count in the header is the validator's `checkEntry` ([content-model.md](../content-model.md#validation)) run on the draft's entry
with a context compiled in the browser from `check.json` (`lib/check/bundle.ts`): the schemas, the ruleset module's checks, the text rules, the
blocklist, the SRD-name rule, and the uniqueness of the name among the library's other entries of the type. A rules data lookup the ruleset's checks
may read isn't loaded in the browser.

For a draft opened from an entry, **round-trip loss** is also a problem: any value of the original that
`toEntry(toDraft(original))` drops is listed by its path. The count never reads clean while the form loses data.

## Round trip

`tests/fixtures/create/set-1.json` lists the set-1 fixtures by type. `tests/site/create/roundtrip.test.ts` opens each through its
form and writes it back: `name`, `summary`, `description`, and `stats` come back equal, and no value is lost. The creature, spell, and item forms are also run over every creature, spell, and item in `content/`. Each form's part keeps the test green as it takes over fields.
