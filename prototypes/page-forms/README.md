# Page forms: prototype handoff

A clickable prototype of the "write on the page" create forms: the entry's own
page is the form. It covers the creature and nine other types: spell, magic
item, class, subclass, species, background, feat, condition, and equipment.
It is a reference for porting into the site on `dev/` branches, not code to
merge: this is a `spike/` branch and fails CI by design. The port's plan is
the spec issue that links this branch.

- Live prototype (Claude artifact): https://claude.ai/artifact/Azy1Z8hiPXJ2rGnFg6o4Z6
- Open [`index.html`](index.html) in a browser. It is one self-contained file;
  `bookshelf.svg` is a copy of `site/src/assets/bookshelf.svg` for the header.

| File | What it is |
|---|---|
| `index.html` | The page: the creature form (first script), the other nine types (second script, a copy of `generic.js`), and hot-reload glue (third) |
| `generic.js` | The nine-type engine, readable on its own: atoms, per-type views, samples, and handlers |
| `smoke/all-types.mjs` | jsdom run over every type: every line opens its editor, chips and adds work, focus survives typing, every Problems link resolves |
| `smoke/review-notes.mjs` | The owner's last round of notes: item rarity with one variant, item spell links, class spell list and subclass track |

Run a smoke test with jsdom installed anywhere on the path:
`npm i --no-save jsdom && node prototypes/page-forms/smoke/all-types.mjs`.

## The design in one paragraph

The sheet reads as the detail page does, and every printed value is edited
where it prints: a dotted underline for text, a number you drag or step with
the arrow keys, a chip you click to cycle or toggle, and a line that opens a
small editor card under itself with Done. Repeating parts (features, traits,
benefits, effects, options) are paragraphs that open the same card. A ghost
"+" adds an optional part where it would print. There is no how-to text. The
margin holds what the page doesn't print: Problems, the entry's summary,
author and description, Rules data (modifiers, grants, training), and the
nearest library entries. Each type uses its category colour from the site.

## Decisions from review

- **No schema changes.** Where the prototype once needed one, it was changed
  to fit the schema:
  - A magic item with rarity "varies" and only one variant is saved with that
    variant's rarity (the schema needs two or more variants). Its modifiers
    take one value until there are two variants.
  - An item's spells show beside its stat blocks as links to their pages,
    from the item's `spells` list; stat blocks stay creature stat blocks.
  - Custom spell slots for a class are deferred. Progression is full, half or
    pact, as the schema has it.
- The collapsed "Where every field lives" table under each sheet is a
  reference for the port, not part of the design.
- Every sample is invented homebrew, apart from SRD spell names used in the
  class spell list's stand-in library.
