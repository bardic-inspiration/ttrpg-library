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
form and writes it back: `name`, `summary`, `description`, and `stats` come back equal, and no value is lost. Each form's part keeps the test green as it takes over fields.
